import { defineConfig } from "wxt";

import { SAVINGS_MEASURE_MANIFEST } from "./manifest";

/**
 * La extensión de Ahorros (`F17-01`), por ahora sólo en modo medición: MV3,
 * cargada desempaquetada, nunca en una tienda. Aparte de la de inmuebles, para
 * que ninguna de las dos pueda leer las páginas de la otra.
 *
 * Sin auto-imports, como `extensions/listings`: cada archivo importa de
 * `wxt/*` lo que usa y el `tsc`, el ESLint y el Vitest del repositorio la cubren.
 */
export default defineConfig({
  imports: false,
  manifest: SAVINGS_MEASURE_MANIFEST,
});
