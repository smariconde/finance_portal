import type {
  HolderFields,
  OperatingCurrency,
} from "@/modules/wealth/domain/wealth-holder";

/**
 * Titulares y sus conexiones con IOL en la base de las cuentas (ADR 0093). Los
 * sobres llegan sellados: el almacén nunca ve un token, un usuario ni una
 * contraseña. Toda operación nombra a su titular; no hay una que lea la
 * conexión «actual».
 */
export type WealthHolder = {
  readonly holderId: string;
  readonly name: string;
  readonly currency: OperatingCurrency;
  readonly assistantAllowed: boolean;
  readonly createdAt: string;
  /** Lo que se puede mostrar de la conexión; los sobres no salen de acá. */
  readonly connection: {
    readonly authorizedAt: string;
    readonly refreshExpiresAt: string;
    readonly rejectedAt: string | null;
  } | null;
};

export type StoredIolTokens = {
  readonly accessEnvelope: Buffer;
  readonly accessExpiresAt: string;
  readonly refreshEnvelope: Buffer;
  readonly refreshExpiresAt: string;
  readonly envelopeVersion: string;
  /**
   * Cambia en cada escritura de tokens. IOL rota el refresh en cada uso, así
   * que quien renueva escribe sólo si nadie escribió desde que leyó.
   */
  readonly tokenVersion: string;
  readonly updatedAt: string;
};

export type StoredIolConnection = StoredIolTokens & {
  readonly authorizedAt: string;
  readonly rejectedAt: string | null;
};

export type WealthConnectionEventKind =
  | "connected"
  | "login_failed"
  | "access_refreshed"
  | "refresh_failed"
  | "disconnected"
  | "assistant_revoked";

export type WealthConnectionEvent = {
  readonly eventId: string;
  readonly kind: WealthConnectionEventKind;
  /** Código cerrado: `[a-z0-9_:.-]`, nunca texto de la fuente. */
  readonly code: string;
  readonly occurredAt: string;
};

/** Si una cuenta de IOL puede quedar en un titular. */
export type AccountFit = "ok" | "mismatch" | "taken" | "not_found";

export interface WealthHolderStore {
  listHolders(): Promise<WealthHolder[]>;
  createHolder(
    holder: HolderFields & {
      readonly holderId: string;
      readonly now: string;
    },
  ): Promise<"saved" | "duplicate_name" | "limit">;
  updateHolder(
    holder: HolderFields & {
      readonly holderId: string;
      readonly now: string;
    },
  ): Promise<"saved" | "duplicate_name" | "not_found">;
  /** Apaga el permiso; prenderlo es parte de conectar. */
  revokeAssistant(holderId: string, now: string): Promise<boolean>;
  /**
   * Borra al titular con todo lo suyo en una transacción y deja una constancia
   * que no dice de quién era. `false` si no existía.
   */
  deleteHolder(
    holderId: string,
    record: { readonly deletionId: string; readonly now: string },
  ): Promise<boolean>;

  /** Se pregunta antes de mandar la contraseña y se vuelve a exigir al guardar. */
  checkAccount(holderId: string, accountKey: string): Promise<AccountFit>;
  /** Un login: ata la cuenta, reemplaza los tokens y fija el permiso. */
  saveLogin(login: {
    readonly holderId: string;
    readonly accountKey: string;
    readonly assistantAllowed: boolean;
    readonly authorizedAt: string;
    readonly tokens: StoredIolTokens;
  }): Promise<AccountFit>;
  readConnection(holderId: string): Promise<StoredIolConnection | null>;
  /** Borra los tokens; el titular y su cuenta quedan. */
  deleteConnection(holderId: string): Promise<boolean>;
  /**
   * Reclama la renovación hasta `until` en una sola sentencia; `null` si otro la
   * tiene o si no hay qué renovar. No retiene la base mientras se llama a IOL.
   */
  claimRefresh(
    holderId: string,
    now: string,
    until: string,
  ): Promise<StoredIolConnection | null>;
  /**
   * Escribe los tokens renovados sólo si la fila sigue en `fromVersion`, aunque
   * el reclamo haya vencido: descartarlos perdería la sesión. `false` si hubo
   * otro login, otra renovación o un borrado.
   */
  completeRefresh(
    holderId: string,
    fromVersion: string,
    tokens: StoredIolTokens,
  ): Promise<boolean>;
  releaseRefresh(holderId: string, claimedUntil: string): Promise<void>;
  /** IOL ya no acepta esos tokens; `false` si la fila ya tiene otros. */
  rejectRefresh(
    holderId: string,
    fromVersion: string,
    now: string,
  ): Promise<boolean>;
  /** Sin titular no escribe nada: un evento tardío no revive lo borrado. */
  recordEvent(holderId: string, event: WealthConnectionEvent): Promise<void>;
  listEvents(holderId: string, limit: number): Promise<WealthConnectionEvent[]>;
}
