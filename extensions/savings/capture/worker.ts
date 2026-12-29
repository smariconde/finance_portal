import {
  parseBalanzEvolution,
  parseBalanzMovements,
} from "../../../src/modules/savings/domain/balanz-history";
import { parseBalanzPortfolio } from "../../../src/modules/savings/domain/balanz-portfolio";
import {
  SAVINGS_HISTORY_VERSION,
  type SavingsHistoryReading,
} from "../../../src/modules/savings/domain/savings-history";
import { SAVINGS_READING_VERSION } from "../../../src/modules/savings/domain/savings-reading";

import type { BalanzRead } from "./balanz-routes";
import {
  historyDelivered,
  nextHistoryRead,
  NO_HISTORY,
  type HistoryProgress,
} from "./history-plan";
import type { BalanzAnswer } from "./messages";
import {
  FINAL_FAILURES,
  isConfigured,
  sendReading,
  type SendFailure,
  type ToriiRequest,
  type ToriiSettings,
} from "./torii";

/**
 * Cuándo se lee y cuándo se manda (`savings-capture-cadence-1.1.0`, ADR 0094). Sólo con
 * Balanz abierto: la cartera una vez por hora como mucho, y la historia una vez por día.
 * De a una consulta, y la siguiente recién cuando Torii recibió la anterior. Si Balanz
 * dice que no, se deja de pedir seis horas; ni el botón lo saltea.
 */
export const READ_EVERY_MS = 60 * 60_000;
export const RETRY_AFTER_MS = 30 * 60_000;
export const REFUSED_PAUSE_MS = 6 * 60 * 60_000;
/** Una parte de la historia que no se pudo leer o guardar espera esto. */
export const HISTORY_PAUSE_MS = 6 * 60 * 60_000;
/** Lo que se espera una respuesta de la página antes de darla por perdida. */
export const ATTEMPT_MS = 60_000;

export type ReadFailure =
  "balanz_refused" | "session_expired" | "balanz_unavailable" | "not_readable";

export type SavingsState = {
  /** La consulta en curso: su instante fecha lo que conteste. */
  readonly attempt: { readonly at: string; readonly read: BalanzRead } | null;
  readonly lastReadAt: string | null;
  readonly lastSentAt: string | null;
  readonly notBefore: string | null;
  /** Leída y todavía no entregada; la próxima la reemplaza. */
  readonly pending: ToriiRequest | null;
  readonly history: HistoryProgress;
  readonly historyNotBefore: string | null;
  readonly failure: {
    readonly code: ReadFailure | SendFailure;
    /** Qué campo cambió en la respuesta de Balanz. Nunca un valor. */
    readonly detail: string | null;
    readonly at: string;
  } | null;
};

export const EMPTY_STATE: SavingsState = {
  attempt: null,
  lastReadAt: null,
  lastSentAt: null,
  notBefore: null,
  pending: null,
  history: NO_HISTORY,
  historyNotBefore: null,
  failure: null,
};

export type SavingsWorkerDependencies = {
  readonly loadState: () => Promise<SavingsState>;
  readonly saveState: (state: SavingsState) => Promise<void>;
  readonly loadSettings: () => Promise<ToriiSettings | null>;
  readonly fetch: typeof fetch;
  readonly now: () => Date;
};

function buenosAiresDay(at: Date): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Argentina/Buenos_Aires",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(at);
}

const after = (at: Date, ms: number) =>
  new Date(at.getTime() + ms).toISOString();
const waits = (until: string | null, now: Date) =>
  until !== null && Date.parse(until) > now.getTime();
const passed = (instant: string | null, ms: number, now: Date) =>
  instant === null || now.getTime() - Date.parse(instant) >= ms;

/** El avance que deja una entrega; la cartera no mueve la historia. */
function progressOf(
  progress: HistoryProgress,
  request: ToriiRequest,
): HistoryProgress {
  if (request.contract !== SAVINGS_HISTORY_VERSION) return progress;
  const { reading } = request;
  return historyDelivered(
    progress,
    reading.part === "evolution"
      ? { part: "evolution", openedOn: reading.days[0]!.on }
      : reading,
    buenosAiresDay(new Date(reading.capturedAt)),
  );
}

function parseAnswer(
  read: BalanzRead,
  capturedAt: string,
  { account, body }: Pick<BalanzAnswer, "account" | "body">,
):
  | { readonly ok: true; readonly request: ToriiRequest }
  | {
      readonly ok: false;
      readonly code: string;
      readonly path: string | null;
    } {
  if (read.kind === "portfolio") {
    const parsed = parseBalanzPortfolio(body, { capturedAt, on: read.on });
    return parsed.ok
      ? {
          ok: true,
          request: {
            contract: SAVINGS_READING_VERSION,
            account,
            reading: parsed.value,
          },
        }
      : parsed;
  }
  const { from, to } = read;
  const parsed =
    read.kind === "evolution"
      ? parseBalanzEvolution(body, capturedAt)
      : parseBalanzMovements(body, { capturedAt, from, to });
  if (!parsed.ok) return parsed;
  const reading: SavingsHistoryReading = parsed.value;
  return {
    ok: true,
    request: { contract: SAVINGS_HISTORY_VERSION, account, reading },
  };
}

export function createSavingsWorker(dependencies: SavingsWorkerDependencies) {
  const { loadState, saveState, loadSettings, now } = dependencies;

  /** Las pestañas hablan a la vez y el estado es uno solo: de a uno. */
  let queue: Promise<unknown> = Promise.resolve();
  function inOrder<T>(work: () => Promise<T>): Promise<T> {
    const next = queue.then(work, work);
    queue = next.catch(() => undefined);
    return next;
  }

  async function deliver(state: SavingsState): Promise<void> {
    const settings = await loadSettings();
    if (state.pending === null || !isConfigured(settings)) return;
    const result = await sendReading(
      dependencies.fetch,
      settings,
      state.pending,
    );
    const at = now().toISOString();
    if (result.kind === "sent") {
      await saveState({
        ...state,
        pending: null,
        history: progressOf(state.history, state.pending),
        failure: null,
        lastSentAt: at,
      });
      return;
    }
    const final = FINAL_FAILURES.has(result.failure);
    await saveState({
      ...state,
      pending: final ? null : state.pending,
      historyNotBefore:
        final && state.pending.contract === SAVINGS_HISTORY_VERSION
          ? after(now(), HISTORY_PAUSE_MS)
          : state.historyNotBefore,
      failure: { code: result.failure, detail: null, at },
    });
  }

  return {
    /** ¿Qué toca leer? Sin conexión con Torii no se le pide nada a Balanz. */
    readingDue: (forced: boolean): Promise<BalanzRead | null> =>
      inOrder(async () => {
        const state = await loadState();
        const at = now();
        if (
          !isConfigured(await loadSettings()) ||
          !passed(state.attempt?.at ?? null, ATTEMPT_MS, at)
        )
          return null;
        const refused = state.failure?.code === "balanz_refused";
        if (waits(state.notBefore, at) && (refused || !forced)) return null;
        const today = buenosAiresDay(at);
        const read: BalanzRead | null =
          forced || passed(state.lastReadAt, READ_EVERY_MS, at)
            ? { kind: "portfolio", on: today }
            : // Lo que todavía no llegó a Torii va antes que seguir leyendo.
              state.pending !== null || waits(state.historyNotBefore, at)
              ? null
              : nextHistoryRead(state.history, today);
        if (read === null) return null;
        await saveState({
          ...state,
          attempt: { at: at.toISOString(), read },
          // El botón también vuelve a intentar la historia.
          historyNotBefore: forced ? null : state.historyNotBefore,
        });
        return read;
      }),

    /** Lo que contestó Balanz. Sin esa consulta en curso, no se mira. */
    balanzAnswered: (answer: BalanzAnswer): Promise<void> =>
      inOrder(async () => {
        const current = await loadState();
        const { attempt } = current;
        if (attempt?.read?.kind !== answer.read) return;
        const at = now();
        const state = { ...current, attempt: null };
        const isPortfolio = answer.read === "portfolio";
        const fail = (code: ReadFailure, detail: string | null = null) =>
          saveState({
            ...state,
            // Lo que falla de la historia no frena a la cartera, salvo un rechazo.
            ...(code === "balanz_refused"
              ? { notBefore: after(at, REFUSED_PAUSE_MS) }
              : isPortfolio
                ? { notBefore: after(at, RETRY_AFTER_MS) }
                : { historyNotBefore: after(at, HISTORY_PAUSE_MS) }),
            failure: { code, detail, at: at.toISOString() },
          });
        if (answer.status === 403 || answer.status === 429)
          return fail("balanz_refused");
        if (answer.status === 401) return fail("session_expired");
        if (answer.status !== 200) return fail("balanz_unavailable");
        const parsed = parseAnswer(attempt.read, attempt.at, answer);
        if (!parsed.ok)
          return fail(
            "not_readable",
            [parsed.code, parsed.path].filter(Boolean).join(" · "),
          );
        const read: SavingsState = {
          ...state,
          ...(isPortfolio
            ? { lastReadAt: at.toISOString(), notBefore: null }
            : {}),
          failure: null,
          pending: parsed.request,
        };
        // Primero se guarda: si el service worker se duerme, la lectura no se pierde.
        await saveState(read);
        await deliver(read);
      }),

    /**
     * La conexión puede llevar a otro Torii, sin nada guardado: la historia se vuelve a
     * traer. Lo que ese Torii ya tenga no se duplica.
     */
    connectionSaved: (): Promise<void> =>
      inOrder(async () => {
        const state = {
          ...(await loadState()),
          history: NO_HISTORY,
          historyNotBefore: null,
        };
        await saveState(state);
        await deliver(state);
      }),

    sendPending: (): Promise<void> =>
      inOrder(async () => deliver(await loadState())),
  };
}
