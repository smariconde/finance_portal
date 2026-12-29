import { parseBalanzPortfolio } from "../../../src/modules/savings/domain/balanz-portfolio";
import {
  SAVINGS_READING_VERSION,
  type SavingsReadingRequest,
} from "../../../src/modules/savings/domain/savings-reading";

import type { ReadingDue } from "./messages";
import {
  FINAL_FAILURES,
  isConfigured,
  sendReading,
  type SendFailure,
  type ToriiSettings,
} from "./torii";

/**
 * Cuándo se lee y cuándo se manda (`savings-capture-cadence-1.0.0`, ADR 0094). Una
 * lectura por hora como mucho, sólo con Balanz abierto. Si Balanz dice que no, se deja
 * de pedir seis horas; ni el botón lo saltea.
 */
export const READ_EVERY_MS = 60 * 60_000;
export const RETRY_AFTER_MS = 30 * 60_000;
export const REFUSED_PAUSE_MS = 6 * 60 * 60_000;
/** Lo que se espera una respuesta de la página antes de darla por perdida. */
export const ATTEMPT_MS = 60_000;

export type ReadFailure =
  "balanz_refused" | "session_expired" | "balanz_unavailable" | "not_readable";

export type SavingsState = {
  /** El pedido en curso: con qué día e instante se fecha lo que conteste. */
  readonly attempt: { readonly at: string; readonly on: string } | null;
  readonly lastReadAt: string | null;
  readonly lastSentAt: string | null;
  readonly notBefore: string | null;
  /** Leída y todavía no entregada; la próxima la reemplaza. */
  readonly pending: SavingsReadingRequest | null;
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
const passed = (instant: string | null, ms: number, now: Date) =>
  instant === null || now.getTime() - Date.parse(instant) >= ms;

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
        failure: null,
        lastSentAt: at,
      });
      return;
    }
    await saveState({
      ...state,
      pending: FINAL_FAILURES.has(result.failure) ? null : state.pending,
      failure: { code: result.failure, detail: null, at },
    });
  }

  return {
    /** ¿Toca leer? Sin conexión con Torii no se le pide nada a Balanz. */
    readingDue: (forced: boolean): Promise<ReadingDue> =>
      inOrder(async () => {
        const state = await loadState();
        const at = now();
        if (
          !isConfigured(await loadSettings()) ||
          !passed(state.attempt?.at ?? null, ATTEMPT_MS, at)
        )
          return null;
        const paused =
          state.notBefore !== null &&
          Date.parse(state.notBefore) > at.getTime();
        const refused = state.failure?.code === "balanz_refused";
        if (paused && (refused || !forced)) return null;
        if (!forced && !passed(state.lastReadAt, READ_EVERY_MS, at))
          return null;
        const on = buenosAiresDay(at);
        await saveState({ ...state, attempt: { at: at.toISOString(), on } });
        return { on };
      }),

    /** Lo que contestó Balanz. Sin un pedido en curso, no se mira. */
    portfolioRead: (answer: {
      readonly account: string;
      readonly status: number;
      readonly body: string;
    }): Promise<void> =>
      inOrder(async () => {
        const current = await loadState();
        const { attempt } = current;
        if (attempt === null) return;
        const at = now();
        const state = { ...current, attempt: null };
        const fail = (code: ReadFailure, detail: string | null = null) =>
          saveState({
            ...state,
            notBefore: after(
              at,
              code === "balanz_refused" ? REFUSED_PAUSE_MS : RETRY_AFTER_MS,
            ),
            failure: { code, detail, at: at.toISOString() },
          });
        if (answer.status === 403 || answer.status === 429)
          return fail("balanz_refused");
        if (answer.status === 401) return fail("session_expired");
        if (answer.status !== 200) return fail("balanz_unavailable");
        const parsed = parseBalanzPortfolio(answer.body, {
          capturedAt: attempt.at,
          on: attempt.on,
        });
        if (!parsed.ok)
          return fail(
            "not_readable",
            [parsed.code, parsed.path].filter(Boolean).join(" · "),
          );
        const read: SavingsState = {
          ...state,
          lastReadAt: at.toISOString(),
          notBefore: null,
          failure: null,
          pending: {
            contract: SAVINGS_READING_VERSION,
            account: answer.account,
            reading: parsed.value,
          },
        };
        // Primero se guarda: si el service worker se duerme, la lectura no se pierde.
        await saveState(read);
        await deliver(read);
      }),

    sendPending: (): Promise<void> =>
      inOrder(async () => deliver(await loadState())),
  };
}
