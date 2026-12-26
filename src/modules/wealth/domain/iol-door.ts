/**
 * Las dos puertas de IOL (ADR 0093, enmienda del 2026-12-25). `mcp` lee la cuenta
 * de un titular, en sólo lectura y con su autorización en la página de IOL. `api`
 * lee el panel y las fichas de renta fija, con usuario y contraseña y una sesión
 * de veinte minutos.
 */
export const IOL_DOORS = ["mcp", "api"] as const;
export type IolDoor = (typeof IOL_DOORS)[number];
