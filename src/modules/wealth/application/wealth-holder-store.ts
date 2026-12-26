import type { IolDoor } from "@/modules/wealth/domain/iol-door";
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
  /** Si ya se sabe qué cuenta de IOL es la suya por el MCP. */
  readonly accountBound: boolean;
  /** Lo que se puede mostrar de cada conexión; los sobres no salen de acá. */
  readonly connections: Readonly<Record<IolDoor, IolConnectionSummary | null>>;
};

export type IolConnectionSummary = {
  readonly authorizedAt: string;
  /** Nulo por el MCP: IOL no dice cuándo vence. */
  readonly refreshExpiresAt: string | null;
  readonly rejectedAt: string | null;
};

export type StoredIolTokens = {
  readonly accessEnvelope: Buffer;
  readonly accessExpiresAt: string;
  readonly refreshEnvelope: Buffer;
  readonly refreshExpiresAt: string | null;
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
  /** El cliente OAuth con el que se autorizó; nulo por la API. */
  readonly clientId: string | null;
};

/** Una autorización a medio hacer: vive diez minutos y sirve una vez. */
export type IolAuthorization = {
  readonly holderId: string;
  readonly clientId: string;
  /** El verificador de PKCE, sellado. */
  readonly verifierEnvelope: Buffer;
  readonly assistantAllowed: boolean;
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

  /** `false` si el titular ya no está. Limpia las vencidas. */
  issueAuthorization(
    authorization: IolAuthorization & {
      readonly stateHash: Buffer;
      readonly createdAt: string;
      readonly expiresAt: string;
    },
  ): Promise<boolean>;
  /** La borra y la devuelve en una sentencia; `null` si no existe o venció. */
  consumeAuthorization(
    stateHash: Buffer,
    now: string,
  ): Promise<IolAuthorization | null>;

  /** Se pregunta antes de guardar y se vuelve a exigir al hacerlo. */
  checkAccount(
    holderId: string,
    door: IolDoor,
    accountKey: string,
  ): Promise<AccountFit>;
  /** Un ingreso: ata la cuenta y reemplaza los tokens de esa puerta. */
  saveLogin(login: {
    readonly holderId: string;
    readonly door: IolDoor;
    readonly clientId: string | null;
    readonly accountKey: string;
    /** `null` deja el permiso como estaba. */
    readonly assistantAllowed: boolean | null;
    readonly authorizedAt: string;
    readonly tokens: StoredIolTokens;
  }): Promise<AccountFit>;
  readConnection(
    holderId: string,
    door: IolDoor,
  ): Promise<StoredIolConnection | null>;
  /** Borra los tokens de las dos puertas; el titular y su cuenta quedan. */
  deleteConnections(holderId: string): Promise<boolean>;
  /**
   * Reclama la renovación hasta `until` en una sola sentencia; `null` si otro la
   * tiene o si no hay qué renovar. No retiene la base mientras se llama a IOL.
   */
  claimRefresh(
    holderId: string,
    door: IolDoor,
    now: string,
    until: string,
  ): Promise<StoredIolConnection | null>;
  /**
   * Escribe los tokens renovados sólo si la fila sigue en `fromVersion`, aunque
   * el reclamo haya vencido: descartarlos perdería la sesión. `false` si hubo
   * otro ingreso, otra renovación o un borrado.
   */
  completeRefresh(
    holderId: string,
    door: IolDoor,
    fromVersion: string,
    tokens: StoredIolTokens,
  ): Promise<boolean>;
  releaseRefresh(
    holderId: string,
    door: IolDoor,
    claimedUntil: string,
  ): Promise<void>;
  /** IOL ya no acepta esos tokens; `false` si la fila ya tiene otros. */
  rejectRefresh(
    holderId: string,
    door: IolDoor,
    fromVersion: string,
    now: string,
  ): Promise<boolean>;
  /** Sin titular no escribe nada: un evento tardío no revive lo borrado. */
  recordEvent(holderId: string, event: WealthConnectionEvent): Promise<void>;
  listEvents(holderId: string, limit: number): Promise<WealthConnectionEvent[]>;
}
