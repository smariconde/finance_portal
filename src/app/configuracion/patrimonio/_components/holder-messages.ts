import type { IolAuthorizationOutcome } from "@/modules/wealth/application/iol-connection-service";

import type {
  AuthorizeHolderResult,
  ConnectHolderResult,
  HolderActionResult,
  SaveHolderResult,
} from "../actions";

type Failure = Exclude<
  | AuthorizeHolderResult
  | ConnectHolderResult
  | HolderActionResult
  | SaveHolderResult,
  { state: "connected" | "saved" | "done" | "redirect" }
>;

const COPY: Record<Failure["state"], string> = {
  invalid: "Revisá los datos.",
  unavailable: "La conexión no está configurada en este entorno.",
  error: "No se pudo guardar. Probá de nuevo.",
  duplicate_name: "Ya hay un titular con ese nombre.",
  limit: "No entran más titulares.",
  not_found: "Eso ya no está. Recargá la página.",
  rejected:
    "IOL no aceptó el ingreso. Revisá usuario y contraseña. Si tu cuenta pide un segundo factor, puede ser eso.",
  failed: "IOL no respondió como se esperaba. Probá de nuevo en un rato.",
  account_mismatch:
    "Este titular ya tiene otra cuenta de IOL. Usá el mismo usuario que la primera vez.",
  account_taken: "Esa cuenta de IOL ya es de otro titular.",
  rights_blocked: "Los permisos de la fuente están pendientes.",
};

/** Qué pasó y qué hacer, con el código que se busca en el registro. */
export function failureMessage(result: Failure): {
  readonly text: string;
  readonly detail: string | null;
} {
  return {
    text: COPY[result.state],
    detail:
      "reference" in result
        ? result.reference
        : "code" in result
          ? result.code
          : null,
  };
}

const RETURN_COPY: Record<
  IolAuthorizationOutcome | "unavailable" | "error",
  string
> = {
  connected: "Cuenta conectada. Torii la lee al abrir Patrimonio.",
  denied: "No se autorizó el acceso en IOL.",
  state_invalid: "La autorización venció o ya se usó. Empezá de nuevo.",
  code_invalid: "IOL no devolvió un código válido. Empezá de nuevo.",
  rights_blocked: COPY.rights_blocked,
  exchange_failed: "IOL no completó la conexión. Probá de nuevo en un rato.",
  access_mode_refused:
    "El acceso quedó en «Automático» o IOL no dijo en qué modo está, así que no se guardó. En IOL elegí «Sólo lectura» o «Confirmar operaciones» y probá de nuevo.",
  identity_unavailable:
    "No se pudo comprobar de quién es la cuenta, así que no se guardó. Probá de nuevo en un rato.",
  account_mismatch:
    "Se autorizó otra cuenta, no la de este titular. Cerrá la sesión de IOL en este navegador y probá de nuevo.",
  account_taken:
    "Esa cuenta ya es de otro titular. Cerrá la sesión de IOL en este navegador y probá de nuevo.",
  not_found: COPY.not_found,
  unavailable: COPY.unavailable,
  error: "No se pudo guardar la conexión. Probá de nuevo.",
};

/** Lo que trajo la vuelta de IOL en la URL; un valor ajeno no dice nada. */
export function returnMessage(
  outcome: unknown,
  reference: unknown,
): {
  readonly connected: boolean;
  readonly text: string;
  readonly reference: string | null;
} | null {
  if (typeof outcome !== "string" || !Object.hasOwn(RETURN_COPY, outcome)) {
    return null;
  }
  return {
    connected: outcome === "connected",
    text: RETURN_COPY[outcome as keyof typeof RETURN_COPY],
    reference:
      typeof reference === "string" && /^[0-9a-f-]{36}$/u.test(reference)
        ? reference
        : null,
  };
}
