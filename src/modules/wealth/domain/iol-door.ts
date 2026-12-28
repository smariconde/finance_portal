/**
 * Las dos puertas de IOL (ADR 0093, enmienda del 2026-12-25). `mcp` lee la cuenta
 * de un titular, con su autorización en la página de IOL, y valida las órdenes que
 * pide el agente del owner (`F16-13`). `api` lee el panel y las fichas de renta fija, con usuario y contraseña y una sesión
 * de veinte minutos.
 */
export const IOL_DOORS = ["mcp", "api"] as const;
export type IolDoor = (typeof IOL_DOORS)[number];
