import { LISTING_PHOTO_PREFIXES } from "../../modules/real-estate/domain/listing-capture";

type SecurityHeaderOptions = {
  development?: boolean;
};

export function createSecurityHeaders({
  development = false,
}: SecurityHeaderOptions = {}) {
  const scriptSources = [
    "'self'",
    "'unsafe-inline'",
    ...(development ? ["'unsafe-eval'"] : []),
  ].join(" ");
  const contentSecurityPolicy = [
    "default-src 'self'",
    `script-src ${scriptSources}`,
    "style-src 'self' 'unsafe-inline'",
    // Todo lo propio (ADR 0077) y la foto de un aviso, que el navegador carga
    // desde la CDN de su portal (`F13-18`): sólo esa ruta, sólo imágenes.
    `img-src 'self' data: ${LISTING_PHOTO_PREFIXES.join(" ")}`,
    "font-src 'self'",
    "connect-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join("; ");

  return [
    { key: "Content-Security-Policy", value: contentSecurityPolicy },
    { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
    { key: "X-Content-Type-Options", value: "nosniff" },
    { key: "X-Frame-Options", value: "DENY" },
    {
      key: "Permissions-Policy",
      value: "camera=(), microphone=(), geolocation=(), browsing-topics=()",
    },
  ];
}
