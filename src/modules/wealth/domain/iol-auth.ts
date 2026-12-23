import { z } from "zod";

/**
 * Autenticación de la API REST de IOL (ADR 0093), sin red: arma el pedido y lee
 * la respuesta. La contraseña entra acá, va al cuerpo del pedido y no sale: no
 * hay un tipo que la guarde.
 */
export const IOL_AUTH_VERSION = "iol-auth-1.0.0";

export const IOL_TOKEN_URL = "https://api.iolinversiones.com/auth/token";

/**
 * IOL documenta que un refresh token vive 30 días, y cada renovación entrega
 * otro: el plazo corre desde el último. No se midió si además hay un máximo
 * desde el login; un rechazo de IOL manda siempre sobre esta fecha.
 */
export const IOL_REFRESH_LIFETIME_VERSION = "iol-refresh-lifetime-1.0.0";
export const IOL_REFRESH_LIFETIME_MS = 30 * 24 * 60 * 60 * 1000;

/** Se renueva el access token, que dura 15 minutos, cuando le queda menos. */
export const IOL_ACCESS_REFRESH_MARGIN_MS = 60 * 1000;

/** Los máximos que publica IOL. */
export const iolCredentialsSchema = z
  .object({
    username: z.string().trim().min(1).max(100),
    password: z.string().min(1).max(100),
  })
  .strict();
export type IolCredentials = z.infer<typeof iolCredentialsSchema>;

function json(value: unknown): Uint8Array {
  return new TextEncoder().encode(JSON.stringify(value));
}

export function passwordGrantBody(credentials: IolCredentials): Uint8Array {
  return json({
    grant_type: "password",
    username: credentials.username,
    password: credentials.password,
  });
}

export function refreshGrantBody(refreshToken: string): Uint8Array {
  return json({ grant_type: "refresh_token", refresh_token: refreshToken });
}

const tokenValueSchema = z
  .string()
  .min(8)
  .max(4096)
  .regex(/^[\x21-\x7e]+$/u);

/**
 * Exige lo que se usa y tolera campos nuevos, al revés que los parsers de datos:
 * cuando llega esta respuesta, IOL ya invalidó el refresh token anterior.
 * Rechazarla por un campo de más perdería la sesión.
 */
const tokenResponseSchema = z.object({
  data: z.object({
    access_token: tokenValueSchema,
    refresh_token: tokenValueSchema,
    token_type: z.string().regex(/^bearer$/iu),
    expires_in: z.number().min(60).max(86_400),
  }),
});

export type IolTokenGrant = {
  readonly accessToken: string;
  readonly refreshToken: string;
  readonly accessExpiresAt: string;
  readonly refreshExpiresAt: string;
};

export class IolTokenResponseError extends Error {
  readonly code: "token_not_json" | "token_unexpected_shape";

  constructor(
    code: "token_not_json" | "token_unexpected_shape",
    detail?: string,
  ) {
    // `detail` es la ruta del campo, nunca su valor.
    super(
      `IOL token response rejected (${code})${detail === undefined ? "" : `: ${detail}`}.`,
    );
    this.name = "IolTokenResponseError";
    this.code = code;
  }
}

function parseJson(body: Uint8Array): unknown {
  try {
    return JSON.parse(new TextDecoder().decode(body));
  } catch {
    throw new IolTokenResponseError("token_not_json");
  }
}

export function parseIolTokenResponse(
  body: Uint8Array,
  receivedAt: string,
): IolTokenGrant {
  const parsed = tokenResponseSchema.safeParse(parseJson(body));

  if (!parsed.success) {
    throw new IolTokenResponseError(
      "token_unexpected_shape",
      parsed.error.issues.map((issue) => issue.path.join(".")).join("; "),
    );
  }

  const { data } = parsed.data;
  const at = Date.parse(receivedAt);

  return {
    accessToken: data.access_token,
    refreshToken: data.refresh_token,
    accessExpiresAt: new Date(at + data.expires_in * 1000).toISOString(),
    refreshExpiresAt: new Date(at + IOL_REFRESH_LIFETIME_MS).toISOString(),
  };
}

const errorResponseSchema = z.object({
  error: z.object({ code: z.union([z.string(), z.number()]) }),
});

/**
 * Código cerrado de un rechazo: el estado HTTP y, si tiene forma de código, el
 * de IOL. El mensaje nunca, porque podría repetir el usuario (`TM-02`).
 */
export function iolRejectionCode(status: number, body: Uint8Array): string {
  const base = `http_${status}`;
  let parsed;
  try {
    parsed = errorResponseSchema.safeParse(parseJson(body));
  } catch {
    return base;
  }
  if (!parsed.success) return base;
  const code = String(parsed.data.error.code).toLowerCase();
  return /^[a-z][a-z0-9_]{1,39}$/u.test(code) ? `${base}:${code}` : base;
}

/** Sólo esto dice que la credencial no sirve; el resto es una falla pasajera. */
export function isIolCredentialRejection(status: number): boolean {
  return status === 400 || status === 401;
}

export function iolAccessNeedsRefresh(
  accessExpiresAt: string,
  now: string,
): boolean {
  return (
    Date.parse(accessExpiresAt) - Date.parse(now) < IOL_ACCESS_REFRESH_MARGIN_MS
  );
}
