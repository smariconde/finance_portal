/**
 * Lo único que la extensión le puede pedir a Balanz (`balanz-routes-1.0.0`, ADR 0094,
 * Decisión 1): `GET`, y sólo estas rutas de consulta. Un test fija la lista; sumar una
 * es una decisión revisable.
 */
export const BALANZ_READ_ROUTES = ["estadodecuenta"] as const;

/**
 * Las consultas de la propia página de las que se toma la sesión y el número de cuenta.
 * No se piden: sólo se reconocen cuando la página las hace.
 */
export const BALANZ_SESSION_ROUTES = [
  "estadodecuenta",
  "rendimiento",
  "evoluciondecartera",
  "movimientos",
  "boletos",
] as const;

const PATH = /^\/api\/v1\/([a-z]+)\/(\d{3,12})$/u;

/** La cuenta de una consulta de la página, o `null` si no es una de las declaradas. */
export function sessionAccountOf(url: URL, method: string): string | null {
  if (method.toUpperCase() !== "GET") return null;
  const match = PATH.exec(url.pathname);
  return match !== null &&
    (BALANZ_SESSION_ROUTES as readonly string[]).includes(match[1]!)
    ? match[2]!
    : null;
}

/** La cartera de un día, en la vista en pesos: es la que la página pide al abrirla. */
export function portfolioPath(account: string, on: string): string {
  if (!/^\d{3,12}$/u.test(account)) throw new Error("account_invalid");
  if (!/^\d{4}-\d{2}-\d{2}$/u.test(on)) throw new Error("date_invalid");
  return `/api/v1/${BALANZ_READ_ROUTES[0]}/${account}?Fecha=${on.replaceAll("-", "")}&ta=1&idMoneda=1`;
}
