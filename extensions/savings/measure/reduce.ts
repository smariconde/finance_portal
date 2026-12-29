/**
 * Qué se guarda de cada respuesta de Balanz (`balanz-measure-1.0.0`, `F17-01`).
 *
 * - El ingreso, la sesión y los datos de la persona **no se leen**: la
 *   respuesta ni se copia.
 * - Las de cartera guardan sus valores, sin los campos personales y sin el
 *   número de cuenta.
 * - Cualquier otra guarda su forma —nombres de campo y tipos—, nunca un valor:
 *   así se descubre cómo se llama lo que falta sin guardar lo que no se pidió.
 */
export const BALANZ_MEASURE_VERSION = "balanz-measure-1.0.0";

export type ReadMode = "ignored" | "values" | "shape";

const IGNORED =
  /auth|login|logout|sesi[oó]n|session|token|avatar|clave|password|usuario|persona|perfil|user|device|dispositivo|biometr|onboarding|domicilio|contacto|cbu|bancaria/iu;

const PORTFOLIO =
  /estadodecuenta|evoluciondecartera|flujoproyectado|movimiento|resultado|rendimiento|boleto|dividendo|tenencia|cartera/iu;

const PERSONAL_KEY =
  /^(nombre|apellido|titular(es)?|user|usuario|cuit|cuil|documento|dni|avatar|nonce)$|raz[oó]n_?social|nombre_?(completo|cuenta|titular)|mail|telefono|celular|domicilio|direccion|sesi[oó]n|session|token|password|clave|^pass|cbu|cvu|alias|id_?persona|id_?cuenta|n(ro|um|umero)_?(de_?)?cuenta|^cuenta$|comitente/iu;

export const PERSONAL = "[personal]";
export const ACCOUNT = "[cuenta]";
const MAX_DEPTH = 12;

export function readModeOf(url: URL): ReadMode {
  if (url.hostname !== "balanz.com" && !url.hostname.endsWith(".balanz.com"))
    return "ignored";
  if (IGNORED.test(url.pathname)) return "ignored";
  return PORTFOLIO.test(url.pathname) ? "values" : "shape";
}

/** Los tramos largos con números de la ruta: ahí viaja el número de cuenta. */
export function accountTokensOf(url: URL): string[] {
  return url.pathname.split("/").filter((part) => /^\d{4,}$/u.test(part));
}

/** La ruta sin identificadores: `/api/v1/estadodecuenta/#?Fecha=20251229`. */
export function maskedPath(url: URL): string {
  const path = url.pathname
    .split("/")
    .map((part) => (/\d{3,}/u.test(part) ? "#" : part))
    .join("/");
  const query = [...url.searchParams].map(
    ([key, value]) =>
      `${key}=${/^(\d{1,2}|(19|20)\d{6}|true|false)$/u.test(value) ? value : "#"}`,
  );
  return query.length === 0 ? path : `${path}?${query.join("&")}`;
}

function hidden(text: string, accounts: readonly string[]): string {
  let result = text
    .replace(/[^\s@"<>,;]+@[^\s@"<>,;]+/gu, PERSONAL)
    .replace(/\b\d{2}-?\d{8}-?\d\b/gu, PERSONAL);
  for (const account of accounts) result = result.replaceAll(account, ACCOUNT);
  return result;
}

/** Los valores, sin campos personales ni número de cuenta. */
export function withoutPersonal(
  value: unknown,
  accounts: readonly string[],
  depth = 0,
): unknown {
  if (depth > MAX_DEPTH) return "[profundo]";
  if (Array.isArray(value))
    return value.map((item) => withoutPersonal(item, accounts, depth + 1));
  if (typeof value === "object" && value !== null)
    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => [
        hidden(key, accounts),
        PERSONAL_KEY.test(key) && item !== null
          ? PERSONAL
          : withoutPersonal(item, accounts, depth + 1),
      ]),
    );
  if (typeof value === "string") return hidden(value, accounts);
  if (typeof value === "number" && accounts.includes(String(value)))
    return ACCOUNT;
  return value;
}

function textShape(text: string): string {
  if (text === "") return "texto vacío";
  if (/^\d{4}-\d{2}-\d{2}|^\d{1,2}\/\d{1,2}\/\d{4}/u.test(text))
    return "texto: fecha";
  return /^-?[\d.,]+%?$/u.test(text) ? "texto: número" : "texto";
}

/** Sólo nombres de campo y tipos. Una lista se describe por su primera fila. */
export function shapeOf(value: unknown, depth = 0): unknown {
  if (depth > MAX_DEPTH) return "[profundo]";
  if (value === null) return "null";
  if (Array.isArray(value))
    return value.length === 0
      ? "lista vacía"
      : { filas: value.length, fila: shapeOf(value[0], depth + 1) };
  if (typeof value === "object")
    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => [
        // Un objeto con clave por cuenta o por mail diría de quién es.
        /\d{3,}|@/u.test(key) ? "#" : key,
        shapeOf(item, depth + 1),
      ]),
    );
  if (typeof value === "string") return textShape(value);
  return typeof value === "number" ? "número" : typeof value;
}
