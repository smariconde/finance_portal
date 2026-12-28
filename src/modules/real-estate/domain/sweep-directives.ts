import type { RealEstatePortal } from "./listing-capture";
import type { ListingRevision } from "./listing-revisions";
import {
  foldPortfolio,
  type PortfolioEntry,
  type PortfolioStage,
} from "./listing-portfolio";
import {
  MAX_DIRECTED_VISITS,
  SWEEP_DIRECTIVES_VERSION,
  type DirectedReason,
  type DirectedVisit,
  type SweepDirectives,
} from "./sweep-directives-contract";

export {
  MAX_DIRECTED_VISITS,
  SWEEP_DIRECTIVES_VERSION,
  type DirectedReason,
  type DirectedVisit,
  type SweepDirectives,
};

/**
 * Lo que el portal le pide al barrido de la extensión (`F13-16`,
 * `listing-sweep-directives-1.0.0`): las fichas que conviene ver hoy, para
 * que las 25 páginas diarias vayan a la decisión y no sólo a la rotación.
 *
 * 1. **Cartera**: cada aviso activo que el owner sigue, visitó o negocia,
 *    todos los días —un precio que se mueve o una baja confirmada por la
 *    ficha es lo primero que tiene que saber—. Lo comprado o descartado no.
 * 2. **Verificar** (`F13-17`): lo que pasa o casi pasa en una tesis del owner
 *    y nunca se vio en ficha (`thesis-today-1.0.0`), en el orden de «Hoy».
 *    Viaja con el motivo `candidate_without_detail`: la extensión cargada
 *    valida un conjunto cerrado de motivos y uno nuevo la haría descartar
 *    toda la respuesta.
 * 3. **Revisar sin ficha** (`F15-01`): lo que pasaría o casi pasaría pero
 *    está en «Revisar» sólo por un percentil ≤ 5 sin ficha
 *    (`listing-quality-1.0.0`). No es un candidato: la ficha es lo único que
 *    lo saca de «Revisar» o lo deja ahí, y enterarse antes es la meta.
 * 4. **Candidatos sin ficha**: los avisos de las unidades mejor ubicadas en
 *    su banda cuya ficha nunca se leyó, en el orden del ranking: la tarjeta
 *    no trae cocheras, descripción ni la huella de la descripción, y la ficha
 *    confirma que siguen publicados. Entre los que pasan o se negocian y los
 *    que no, van los que no se pudieron valuar porque les falta la ficha
 *    (`pending-details-1.0.0`, `F15-22`), lo que menos pide primero.
 *
 * Nunca más que `MAX_DIRECTED_VISITS`: el barrido también tiene que ver las
 * primeras páginas y rotar. La extensión descarta lo que no sea una ficha
 * del portal según su adapter, así que una URL rara no navega a ningún lado.
 */
/** Etapas de la cartera que el barrido mira todos los días. */
const WATCHED_STAGES: ReadonlySet<PortfolioStage> = new Set([
  "following",
  "visited",
  "negotiating",
]);

export type DirectiveListing = {
  readonly source: RealEstatePortal;
  readonly canonicalUrl: string;
  readonly latest: Pick<ListingRevision, "status" | "detailSeen">;
};

export function sweepDirectives(input: {
  readonly source: RealEstatePortal;
  /** Los avisos por clave (`portal.id`). */
  readonly listings: ReadonlyMap<string, DirectiveListing>;
  readonly portfolio: ReadonlyMap<string, readonly PortfolioEntry[]>;
  /** Las unidades en el orden del ranking, cada una con sus avisos. */
  readonly rankedUnits: readonly (readonly string[])[];
  /** Los avisos de las tesis que piden su ficha, en el orden de «Hoy». */
  readonly verify?: readonly string[];
  /** Las unidades en «Revisar» que la ficha resuelve, en el orden del ranking. */
  readonly resolve?: readonly (readonly string[])[];
}): SweepDirectives {
  const visits: DirectedVisit[] = [];
  const seen = new Set<string>();
  const push = (key: string, reason: DirectedReason) => {
    if (visits.length >= MAX_DIRECTED_VISITS) return;
    const listing = input.listings.get(key);
    if (listing === undefined || listing.source !== input.source) return;
    if (listing.latest.status !== "active") return;
    if (seen.has(listing.canonicalUrl)) return;
    seen.add(listing.canonicalUrl);
    visits.push({ url: listing.canonicalUrl, reason });
  };

  const watched = [...input.portfolio]
    .map(([key, entries]) => ({ key, state: foldPortfolio(entries) }))
    .filter(
      ({ state }) => state.stage !== null && WATCHED_STAGES.has(state.stage),
    )
    // Lo que está en juego primero: negociando, visitado, siguiendo.
    .sort(
      (a, b) =>
        stageOrder(a.state.stage!) - stageOrder(b.state.stage!) ||
        a.key.localeCompare(b.key),
    );
  for (const { key } of watched) push(key, "portfolio");

  for (const key of input.verify ?? []) {
    const listing = input.listings.get(key);
    if (listing !== undefined && !listing.latest.detailSeen)
      push(key, "candidate_without_detail");
  }

  for (const members of [...(input.resolve ?? []), ...input.rankedUnits]) {
    for (const key of members) {
      const listing = input.listings.get(key);
      if (listing !== undefined && !listing.latest.detailSeen)
        push(key, "candidate_without_detail");
    }
  }

  return { contract: SWEEP_DIRECTIVES_VERSION, source: input.source, visits };
}

function stageOrder(stage: PortfolioStage): number {
  return stage === "negotiating" ? 0 : stage === "visited" ? 1 : 2;
}
