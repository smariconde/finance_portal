import { getRequestConfigHealth } from "@/server/config/app-environment";
import { serveSweepDirectives } from "@/server/real-estate/sweep-directives";

/**
 * Las fichas que el portal le pide al barrido de la extensión (`F13-16`,
 * [ADR 0089](../../../../../docs/architecture/adr/0089-real-estate-intelligence-cordoba.md)).
 * El modo se resuelve en el request (ADR 0005) y nada se cachea (`TM-04`).
 */
export async function GET(request: Request): Promise<Response> {
  return serveSweepDirectives(request, await getRequestConfigHealth());
}

async function notAllowed(request: Request): Promise<Response> {
  return serveSweepDirectives(request, await getRequestConfigHealth());
}

export {
  notAllowed as POST,
  notAllowed as DELETE,
  notAllowed as PUT,
  notAllowed as PATCH,
};
