import type {
  SavingsHistoryOutcome,
  SavingsMovement,
  SavingsMovementsReading,
} from "../domain/savings-history";
import type { SavingsCoverage } from "../domain/savings-operations";
import type {
  SavingsOutcome,
  SavingsPortfolioReading,
} from "../domain/savings-reading";
import type { SavingsDay } from "../domain/savings-returns";

export type SavingsHistory = {
  /** Cada día cerrado, ascendente. */
  readonly days: readonly SavingsDay[];
  readonly movements: readonly SavingsMovement[];
  /** Desde y hasta cuándo se leyeron los movimientos; `null` si nunca. */
  readonly coverage: SavingsCoverage | null;
};

/**
 * La cuenta de Balanz (ADR 0094): la última foto de cada día, el valor de cada cierre y
 * los movimientos. Una sola cuenta: la primera que llega queda, y una lectura de otra
 * no escribe nada.
 */
export type SavingsStore = {
  /** Guarda si es más nueva que lo que hay de ese día. */
  readonly record: (input: {
    readonly accountKey: string;
    readonly reading: SavingsPortfolioReading;
    readonly recordedAt: string;
  }) => Promise<SavingsOutcome>;
  readonly latest: () => Promise<SavingsPortfolioReading | null>;
  /** Un aporte que esta lectura no conoce no borra el que ya se sabía. */
  readonly recordDays: (input: {
    readonly accountKey: string;
    readonly days: readonly SavingsDay[];
    readonly recordedAt: string;
  }) => Promise<Exclude<SavingsHistoryOutcome, "mass_change">>;
  readonly recordMovements: (input: {
    readonly accountKey: string;
    readonly window: SavingsMovementsReading;
    readonly recordedAt: string;
  }) => Promise<SavingsHistoryOutcome>;
  readonly readHistory: () => Promise<SavingsHistory>;
};
