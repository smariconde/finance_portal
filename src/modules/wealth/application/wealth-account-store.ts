import type { IolAccountDay } from "@/modules/wealth/domain/iol-account";
import type {
  QuoteBoard,
  StoredQuote,
} from "@/modules/wealth/domain/fixed-income-catalog";
import type { IolInstrumentSheet } from "@/modules/wealth/domain/iol-instrument-sheet";
import type { StoredMovement } from "@/modules/wealth/domain/iol-movements";
import type {
  PartAttempt,
  WealthPart,
} from "@/modules/wealth/domain/wealth-freshness";
import type { FundQuote } from "@/modules/wealth/domain/cafci-funds";
import type { CnvStatement } from "@/modules/wealth/domain/cnv-statements";
import type { IssuerRating } from "@/modules/wealth/domain/fix-rating";
import type { RepoRate } from "@/modules/wealth/domain/idle-cash";
import type { HoldingHistory } from "@/modules/wealth/domain/holding-history";
import type { AccountSnapshot } from "@/modules/wealth/domain/wealth-portfolio";

/**
 * Lo leído de cada cuenta en la base de las cuentas (ADR 0093, sección 3): una
 * foto por titular y día, la historia diaria que publica IOL, los movimientos
 * como cadenas de revisiones y las fichas, que no son de nadie. Todo lo de un
 * titular se va con él.
 */
export type WealthSyncRun = PartAttempt & {
  readonly runId: string;
  readonly part: WealthPart;
  readonly startedAt: string;
  readonly requests: number;
  /** Código cerrado de la falla; `null` si salió bien. */
  readonly code: string | null;
  readonly parserVersion: string;
};

export type StoredSheet = {
  readonly symbol: string;
  /** `null` si IOL no publica ficha para ese símbolo. */
  readonly sheet: IolInstrumentSheet | null;
  readonly checkedAt: string;
  /** La leyó otra versión del parser: hay que volver a pedirla. */
  readonly outdated: boolean;
};

/** La última lectura de un emisor (`F16-06`). */
export type IssuerCheck = {
  readonly cuit: string;
  readonly checkedAt: string;
  /** La primera cosa que no se pudo leer; `null` si salió todo. */
  readonly code: string | null;
  /** Balances presentados con una fecha de cierre imposible. */
  readonly misdated: number;
  /** La leyó otra versión de los parsers. */
  readonly outdated: boolean;
};

export type StoredIssuer = {
  readonly check: IssuerCheck;
  /** La presentación vigente de cada cierre; ascendente. */
  readonly statements: readonly CnvStatement[];
  /** Cada calificación leída; ascendente. */
  readonly ratings: readonly IssuerRating[];
};

export type WealthAccountState = {
  readonly snapshot: AccountSnapshot | null;
  readonly lastDay: IolAccountDay | null;
  /** El último intento de cada parte. */
  readonly attempts: Readonly<
    Partial<Record<WealthPart, PartAttempt & { readonly code: string | null }>>
  >;
};

/** Qué escribe una corrida que salió bien. */
export type WealthWrite =
  | { readonly part: "account"; readonly snapshot: AccountSnapshot }
  | { readonly part: "history"; readonly days: readonly IolAccountDay[] }
  | {
      readonly part: "movements";
      readonly revisions: readonly StoredMovement[];
      readonly historyFrom: string;
      readonly checkedThrough: string;
    }
  | { readonly part: "sheets"; readonly sheets: readonly StoredSheet[] }
  /** Precios del mercado: tampoco son de nadie. */
  | { readonly part: "panel"; readonly quotes: readonly StoredQuote[] }
  | { readonly part: "funds"; readonly funds: readonly FundQuote[] }
  | { readonly part: "repos"; readonly rates: readonly RepoRate[] }
  | {
      readonly part: "issuers";
      readonly check: Omit<IssuerCheck, "outdated">;
      readonly statements: readonly CnvStatement[];
      readonly rating: IssuerRating | null;
    };

export interface WealthAccountStore {
  readState(holderId: string): Promise<WealthAccountState>;
  /**
   * Reclama la cuenta hasta `until` en una sentencia; `false` si otro pedido la
   * está leyendo o si el titular ya no está. No retiene la base mientras se
   * llama a IOL.
   */
  claim(holderId: string, now: string, until: string): Promise<boolean>;
  /**
   * Escribe y registra la corrida en una transacción y suelta el reclamo.
   * `false`, sin escribir nada, si el reclamo ya no es de quien llama.
   */
  complete(
    holderId: string,
    claimedUntil: string,
    run: WealthSyncRun,
    write: WealthWrite,
  ): Promise<boolean>;
  /** Registra una corrida que no escribió datos y suelta el reclamo. */
  fail(
    holderId: string,
    claimedUntil: string,
    run: WealthSyncRun,
  ): Promise<void>;
  /** El valor y los ingresos de cada día, ascendente. */
  listDays(holderId: string): Promise<IolAccountDay[]>;
  /** Hasta dónde están verificados los movimientos; `null` antes de la primera carga. */
  readMovementWindow(holderId: string): Promise<{
    readonly historyFrom: string;
    readonly checkedThrough: string;
  } | null>;
  /** Las revisiones vigentes desde un día, también las `withdrawn`. */
  listMovements(holderId: string, from: string): Promise<StoredMovement[]>;
  /** Qué se tuvo en cada foto desde un día, en tramos de igual cantidad. */
  readHoldingHistory(holderId: string, from: string): Promise<HoldingHistory>;
  listSheets(symbols: readonly string[]): Promise<StoredSheet[]>;
  /**
   * La última rueda guardada y cuánto operó cada especie desde `from`. Vacío si
   * nunca se leyó un panel.
   */
  readQuoteBoard(from: string): Promise<QuoteBoard>;
  /** Las cuotapartes desde un día, por código y fecha. */
  listFundQuotes(from: string): Promise<FundQuote[]>;
  /** Las tasas de caución con vencimiento desde un día. */
  listRepoRates(from: string): Promise<RepoRate[]>;
  listIssuers(): Promise<StoredIssuer[]>;
}
