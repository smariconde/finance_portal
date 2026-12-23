import type {
  ConnectHolderResult,
  HolderActionResult,
  SaveHolderResult,
} from "../actions";

type Failure = Exclude<
  ConnectHolderResult | HolderActionResult | SaveHolderResult,
  { state: "connected" | "saved" | "done" }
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
