import { SAVINGS_EXTENSION_PUBLIC_KEY } from "../../src/modules/savings/domain/savings-reading";

import { TORII_ORIGINS } from "./capture/torii";

/** Las únicas páginas donde corre. */
export const BALANZ_MATCHES = ["https://clientes.balanz.com/*"];

/**
 * Los únicos hosts son los de Torii: a Balanz se le pide desde su propia página, así
 * que la extensión no necesita permiso sobre ese sitio. La `key` fija el ID, que el
 * endpoint exige como `Origin`.
 */
export const SAVINGS_MANIFEST = {
  name: "Torii Financiero · Ahorros",
  version: "1.1.0",
  description:
    "Lee la cartera y la historia de la cuenta de Balanz del owner para su Torii.",
  key: SAVINGS_EXTENSION_PUBLIC_KEY,
  permissions: ["storage", "alarms"],
  host_permissions: [...TORII_ORIGINS],
  content_security_policy: {
    extension_pages:
      "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; connect-src https://finance-portal-flame.vercel.app http://127.0.0.1:* http://localhost:*",
  },
  action: { default_title: "Ahorros" },
};
