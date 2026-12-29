/** Las únicas páginas donde corre. */
export const BALANZ_MATCHES = ["https://clientes.balanz.com/*"];

/**
 * Sin permisos y sin hosts: la medición no tiene adónde mandar nada. Lo único
 * que sale es el archivo que el owner guarda en su computadora.
 */
export const SAVINGS_MEASURE_MANIFEST = {
  name: "Torii Financiero · Ahorros (medición)",
  version: "0.1.0",
  description:
    "Guarda en un archivo local qué cartera recibió la página de Balanz.",
  permissions: [] as string[],
  host_permissions: [] as string[],
  content_security_policy: {
    extension_pages:
      "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; connect-src 'none'",
  },
  action: { default_title: "Ahorros: medición" },
};
