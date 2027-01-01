"use server";

import { revalidatePath } from "next/cache";
import { afterResponse } from "@/server/transfer/after-response";
import { z } from "zod";

import { servesRealData } from "@/modules/configuration/domain/config-health";
import type { LocationRefreshStatus } from "@/modules/real-estate/application/listing-location-refresh";
import { loadBarrioCatalog } from "@/modules/real-estate/application/barrio-neighbors";
import { readListingDeals } from "@/modules/real-estate/application/listing-deals";
import { caseOption } from "@/modules/real-estate/application/listing-negotiation";
import {
  portfolioRequestSchema,
  type PortfolioEntryInput,
} from "@/modules/real-estate/domain/listing-portfolio";
import { parseListingSlug } from "@/modules/real-estate/domain/listing-view";
import {
  definitionOf,
  thesisRequestSchema,
} from "@/modules/real-estate/domain/real-estate-thesis";
import {
  negotiationRequestSchema,
  type NegotiationEntryInput,
} from "@/modules/real-estate/domain/negotiation-log";
import { getRequestConfigHealth } from "@/server/config/app-environment";
import { getListingStore } from "@/server/persistence/get-listing-store";
import { getLocationStore } from "@/server/persistence/get-location-store";
import { getNegotiationStore } from "@/server/persistence/get-negotiation-store";
import { getPortfolioStore } from "@/server/persistence/get-portfolio-store";
import { getThesisStore } from "@/server/persistence/get-thesis-store";
import { getSurfaceVisitRepository } from "@/server/persistence/get-surface-visit-repository";
import { ensureLocationRefreshForRequest } from "@/server/jobs/listing-location-refresh";
import {
  requestEvaluationWhenLocated,
  startLocatedEvaluation,
} from "@/server/jobs/located-evaluation";
import {
  hasCurrentEvaluation,
  requestEvaluation,
} from "@/server/jobs/real-estate-evaluation";
import type { LocatedEvaluationStatus } from "@/modules/real-estate/application/located-evaluation";
import { loadRealEstate } from "@/server/real-estate/load-real-estate";

const refreshRequestSchema = z.object({ retryFailures: z.boolean() }).strict();

export type LocationRefreshResult =
  | LocationRefreshStatus
  /** Runtime trabado, pedido inválido o base caída: sin detalle (`TM-02`). */
  | { readonly state: "unavailable" };

/**
 * Pone al día la ubicación y la zonificación de los avisos (`F13-06`, patrón
 * de las ADR 0030 y 0070). Se trata como un endpoint público aunque sólo lo
 * llame la página (`TM-03`):
 *
 * - el modo se resuelve en el pedido y un runtime trabado no abre la base;
 * - la entrada es un booleano con esquema cerrado: ni una dirección, ni un
 *   punto, ni una URL; qué preguntar lo decide el servidor con lo guardado;
 * - cada pedido sale por el egress medido con su cuota y su kill switch
 *   (ADR 0020), y el lease de cada fuente separa dos actualizaciones;
 * - la respuesta son conteos, etiquetas y códigos; ningún mensaje de error.
 */
export async function refreshListingLocations(
  input: unknown,
): Promise<LocationRefreshResult> {
  const health = await getRequestConfigHealth();
  if (!servesRealData(health)) return { state: "unavailable" };

  const request = refreshRequestSchema.safeParse(input);
  if (!request.success) return { state: "unavailable" };

  try {
    const result = await ensureLocationRefreshForRequest(request.data);
    // Después de responder: la página no espera la descarga, vuelve a
    // preguntar con esta misma acción. Al quedar al día se evalúa
    // (`located-evaluation-1.0.0`).
    if (result.runWorker)
      afterResponse(() => startLocatedEvaluation("surface_open"));
    return result.status;
  } catch (error) {
    // Sólo el tipo: el mensaje puede traer un host, un puerto o SQL (`TM-02`).
    console.error(
      "location refresh failed",
      error instanceof Error ? error.name : typeof error,
    );
    return { state: "unavailable" };
  }
}

export type EvaluationRefreshResult =
  /** `waiting_locations`: se evalúa cuando la ubicación queda al día. */
  | LocatedEvaluationStatus
  /** Runtime trabado o base caída: sin detalle (`TM-02`). */
  | { readonly state: "unavailable" };

/**
 * Pone al día la evaluación de inmuebles al abrir una superficie (`F15-03`,
 * enmienda del 2026-12-16 de la ADR 0089). Sin entrada: qué evaluar lo decide
 * el servidor comparando la versión de cada tabla con la de la última corrida.
 * Si ya hay una corrida de esta versión que mostrar, espera a que la ubicación
 * quede al día (`located-evaluation-1.0.0`, `F15-11`): sin cuota, hasta que
 * vuelva. Y espera a que el barrido quede quieto. La corrida va después de la
 * respuesta, bajo el lease, el tope diario y el kill switch de
 * `inmuebles-evaluacion`; la respuesta es un estado.
 */
export async function refreshEvaluation(): Promise<EvaluationRefreshResult> {
  const health = await getRequestConfigHealth();
  if (!servesRealData(health)) return { state: "unavailable" };
  try {
    const schedule = (task: () => Promise<void>) => afterResponse(task);
    // Sin corrida que mostrar se evalúa ya: una página vacía no espera.
    if (!(await hasCurrentEvaluation()))
      return await requestEvaluation("surface_open", schedule);
    return await requestEvaluationWhenLocated("surface_open", schedule);
  } catch (error) {
    console.error(
      "evaluation refresh failed",
      error instanceof Error ? error.name : typeof error,
    );
    return { state: "unavailable" };
  }
}

/** Una decisión del owner que mueve la evaluación encola otra enseguida. */
async function reevaluate(): Promise<void> {
  await requestEvaluation("owner_change", (task) => afterResponse(task));
}

const matchDecisionSchema = z
  .object({
    a: z.string().max(96),
    b: z.string().max(96),
    decision: z.enum(["confirmed", "dismissed"]),
  })
  .strict();

export type MatchDecisionResult =
  "recorded" | "unchanged" | "unknown_listing" | "unavailable";

/**
 * El owner dice si dos avisos son la misma casa (`F13-05`,
 * `listing-units-1.0.0`). Entrada cerrada: dos claves de aviso
 * (`portal.id`, las mismas de la URL de la ficha) y la decisión; nunca una
 * URL ni un precio. Escribe una revisión append-only del par y no abre red.
 */
export async function decideListingMatch(
  input: unknown,
): Promise<MatchDecisionResult> {
  const health = await getRequestConfigHealth();
  if (!servesRealData(health)) return "unavailable";

  const request = matchDecisionSchema.safeParse(input);
  if (!request.success) return "unavailable";
  const a = parseListingSlug(request.data.a);
  const b = parseListingSlug(request.data.b);
  if (a === null || b === null) return "unavailable";

  try {
    const result = await getListingStore().recordMatchDecision({
      a,
      b,
      decision: request.data.decision,
      decidedAt: new Date().toISOString(),
    });
    if (result === "recorded") {
      revalidatePath("/inmuebles", "layout");
      await reevaluate();
    }
    return result;
  } catch (error) {
    console.error(
      "match decision failed",
      error instanceof Error ? error.name : typeof error,
    );
    return "unavailable";
  }
}

const exclusionSchema = z
  .object({
    listing: z.string().max(96),
    decision: z.enum(["exclude", "include"]),
  })
  .strict();

export type ExclusionResult =
  "recorded" | "unchanged" | "unknown_listing" | "unavailable";

/**
 * El owner dice que un aviso no es una venta de propiedad, o que sí lo es
 * (`F13-26`, `listing-exclusion-1.0.0`). Entrada cerrada: la clave del aviso
 * (`portal.id`) y la decisión; nunca un motivo, texto libre, una URL ni un
 * precio. Escribe una revisión append-only y
 * no abre red.
 */
export async function recordListingExclusion(
  input: unknown,
): Promise<ExclusionResult> {
  const health = await getRequestConfigHealth();
  if (!servesRealData(health)) return "unavailable";

  const request = exclusionSchema.safeParse(input);
  if (!request.success) return "unavailable";
  const listing = parseListingSlug(request.data.listing);
  if (listing === null) return "unavailable";
  const decidedAt = new Date().toISOString();

  try {
    const result = await getListingStore().recordExclusion({
      listing,
      entry: { basis: "owner", decision: request.data.decision, decidedAt },
    });
    if (result === "recorded") {
      revalidatePath("/inmuebles", "layout");
      await reevaluate();
    }
    return result;
  } catch (error) {
    console.error(
      "listing exclusion failed",
      error instanceof Error ? error.name : typeof error,
    );
    return "unavailable";
  }
}

const listingStatusSchema = z
  .object({
    listing: z.string().max(96),
    status: z.enum(["removed", "active"]),
  })
  .strict();

export type ListingStatusResult =
  "recorded" | "unchanged" | "unknown_listing" | "unavailable";

/**
 * El owner entró al portal y el aviso ya no está, o sigue publicado
 * (`F13-33`, `listing-removal-1.0.0`). Entrada cerrada: la clave del aviso y
 * el estado; el instante es del servidor. Escribe una revisión append-only
 * —nada se borra— y no abre red.
 */
export async function recordListingStatus(
  input: unknown,
): Promise<ListingStatusResult> {
  const health = await getRequestConfigHealth();
  if (!servesRealData(health)) return "unavailable";

  const request = listingStatusSchema.safeParse(input);
  if (!request.success) return "unavailable";
  const listing = parseListingSlug(request.data.listing);
  if (listing === null) return "unavailable";

  try {
    const result = await getListingStore().recordOwnerStatus({
      listing,
      status: request.data.status,
      decidedAt: new Date().toISOString(),
    });
    if (result === "recorded") {
      revalidatePath("/inmuebles", "layout");
      await reevaluate();
    }
    return result;
  } catch (error) {
    console.error(
      "listing status failed",
      error instanceof Error ? error.name : typeof error,
    );
    return "unavailable";
  }
}

/**
 * Anota la vista de `/inmuebles` después de mostrarse (`F13-11`, ADR 0079),
 * así la sesión siguiente marca sólo lo que llegó después de ésta. Endpoint
 * público (`TM-03`): sin entrada —la superficie y el instante son del
 * servidor—, una fila bajo un lock, y responde sólo si la escribió.
 */
export async function recordRealEstateVisit(
  input?: unknown,
): Promise<{ readonly recorded: boolean }> {
  if (input !== undefined) return { recorded: false };
  const health = await getRequestConfigHealth();
  if (!servesRealData(health)) return { recorded: false };

  try {
    await getSurfaceVisitRepository().record(
      "inmuebles",
      new Date().toISOString(),
    );
    return { recorded: true };
  } catch (error) {
    console.error(
      "real estate visit record failed",
      error instanceof Error ? error.name : typeof error,
    );
    return { recorded: false };
  }
}

export type NegotiationEntryResult =
  | "recorded"
  | "unchanged"
  | "unknown_listing"
  /** El caso elegido no se puede calcular hoy con lo guardado. */
  | "case_unavailable"
  /** Una fecha posterior a hoy en Buenos Aires. */
  | "future_date"
  | "unavailable";

/** La fecha de hoy en Buenos Aires, para no anotar ofertas del futuro. */
function todayInBuenosAires(now: Date): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Argentina/Buenos_Aires",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

/**
 * Anota una entrada del registro de negociación del owner (`F13-09`,
 * `negotiation-log-1.0.0`). Endpoint público (`TM-03`): esquema cerrado por
 * clase —un caso viaja como código y su cifra la calcula el servidor con lo
 * guardado; una oferta trae parte, monto canónico, moneda, fecha y
 * condiciones en texto plano—. Escribe una fila append-only, no abre red y no
 * contacta a nadie; responde sólo un código.
 */
export async function recordNegotiationEntry(
  input: unknown,
): Promise<NegotiationEntryResult> {
  const health = await getRequestConfigHealth();
  if (!servesRealData(health)) return "unavailable";

  const request = negotiationRequestSchema.safeParse(input);
  if (!request.success) return "unavailable";
  const ref = parseListingSlug(request.data.listing);
  if (ref === null) return "unavailable";
  const now = new Date();
  if (
    request.data.kind !== "case" &&
    request.data.occurredOn > todayInBuenosAires(now)
  )
    return "future_date";

  try {
    let entry: NegotiationEntryInput;
    if (request.data.kind === "case") {
      // Lo mismo que lee la ficha, visitas y parámetros incluidos: la cifra que
      // se congela es la que el owner está viendo.
      const data = await loadRealEstate(now.toISOString());
      if (!data.market.listings.has(request.data.listing))
        return "unknown_listing";
      const deals = readListingDeals({
        ...data,
        listingKey: request.data.listing,
      });
      const option = caseOption(deals, request.data.dealCase);
      if (option.status !== "computed") return "case_unavailable";
      entry = { kind: "case", frozen: option.frozen };
    } else if (request.data.kind === "offer") {
      const { party, amount, currency, occurredOn, conditions } = request.data;
      entry = {
        kind: "offer",
        party,
        amount,
        currency,
        occurredOn,
        conditions,
      };
    } else {
      const { outcome, occurredOn } = request.data;
      entry = { kind: "outcome", outcome, occurredOn };
    }
    const result = await getNegotiationStore().append(
      ref,
      entry,
      now.toISOString(),
    );
    if (result === "recorded")
      revalidatePath(`/inmuebles/${request.data.listing}`);
    return result;
  } catch (error) {
    console.error(
      "negotiation entry failed",
      error instanceof Error ? error.name : typeof error,
    );
    return "unavailable";
  }
}

export type PortfolioEntryResult =
  | "recorded"
  | "unchanged"
  | "unknown_listing"
  /** Una visita con fecha posterior a hoy en Buenos Aires. */
  | "future_date"
  | "unavailable";

/**
 * Anota una etapa de la cartera o una visita del owner (`F13-10`,
 * `listing-portfolio-1.0.0`). Endpoint público (`TM-03`): esquema cerrado
 * por clase —una etapa es un código; una visita, rubros de conjuntos
 * cerrados, un alcance opcional y notas en texto plano; una obra elegida sin
 * visita, un código o `null` (`F15-19`)—, nunca una URL ni un precio. Escribe una fila append-only, no abre red y responde un código.
 */
export async function recordPortfolioEntry(
  input: unknown,
): Promise<PortfolioEntryResult> {
  const health = await getRequestConfigHealth();
  if (!servesRealData(health)) return "unavailable";

  const request = portfolioRequestSchema.safeParse(input);
  if (!request.success) return "unavailable";
  const ref = parseListingSlug(request.data.listing);
  if (ref === null) return "unavailable";
  const now = new Date();
  if (
    request.data.kind === "visit" &&
    request.data.visitedOn > todayInBuenosAires(now)
  )
    return "future_date";

  try {
    const data = request.data;
    const entry: PortfolioEntryInput =
      data.kind === "stage"
        ? {
            kind: "stage",
            stage: data.stage,
            discardReason: data.discardReason,
          }
        : data.kind === "scope"
          ? { kind: "scope", chosenScope: data.chosenScope }
          : {
              kind: "visit",
              visitedOn: data.visitedOn,
              humidity: data.humidity,
              structure: data.structure,
              installations: data.installations,
              orientation: data.orientation,
              noise: data.noise,
              chosenScope: data.chosenScope,
              notes: data.notes,
            };
    const result = await getPortfolioStore().append(
      ref,
      entry,
      now.toISOString(),
    );
    if (result === "recorded") {
      revalidatePath("/inmuebles", "layout");
      await reevaluate();
    }
    return result;
  } catch (error) {
    console.error(
      "portfolio entry failed",
      error instanceof Error ? error.name : typeof error,
    );
    return "unavailable";
  }
}

export type ThesisSaveResult =
  | "recorded"
  | "unchanged"
  | "invalid"
  | "unknown_barrio"
  | "unknown_thesis"
  | "unavailable";

/**
 * Guarda una tesis del owner (`F13-17`, `real-estate-thesis-1.0.0`). Endpoint
 * público (`TM-03`): esquema cerrado —caso, barrios, tipos, rango, umbral y
 * archivada—, el id lo da el servidor en una tesis nueva, y cada barrio tiene
 * que existir en la última release de la capa municipal. Escribe una
 * revisión append-only, no abre red y responde un código.
 */
export async function saveThesis(input: unknown): Promise<ThesisSaveResult> {
  const health = await getRequestConfigHealth();
  if (!servesRealData(health)) return "unavailable";

  const request = thesisRequestSchema.safeParse(input);
  if (!request.success) return "invalid";

  try {
    const catalog = await loadBarrioCatalog(getLocationStore());
    const known = new Set(catalog.map((entry) => entry.barrioKey));
    if (request.data.barrios.some((barrio) => !known.has(barrio)))
      return "unknown_barrio";
    const saved = await getThesisStore().append(
      request.data.thesisId,
      definitionOf(request.data),
      new Date().toISOString(),
    );
    if (saved.result === "recorded") {
      revalidatePath("/inmuebles", "layout");
      await reevaluate();
    }
    // Sin `baseRevision` la página no compite: `conflict` no llega acá.
    return saved.result === "conflict" ? "unavailable" : saved.result;
  } catch (error) {
    console.error(
      "thesis save failed",
      error instanceof Error ? error.name : typeof error,
    );
    return "unavailable";
  }
}
