import type {
  SavingsOutcome,
  SavingsPortfolioReading,
} from "../domain/savings-reading";

/**
 * La última foto de cada día de la cuenta de Balanz (ADR 0094). Una sola cuenta: la
 * primera que llega queda, y una lectura de otra no escribe nada.
 */
export type SavingsStore = {
  /** Guarda si es más nueva que lo que hay de ese día. */
  readonly record: (input: {
    readonly accountKey: string;
    readonly reading: SavingsPortfolioReading;
    readonly recordedAt: string;
  }) => Promise<SavingsOutcome>;
  readonly latest: () => Promise<SavingsPortfolioReading | null>;
};
