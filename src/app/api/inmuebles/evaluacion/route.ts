import { getRequestConfigHealth } from "@/server/config/app-environment";
import { serveSweepEnd } from "@/server/real-estate/sweep-end";

/**
 * La extensión avisa que terminó su barrido (`F15-04`,
 * [ADR 0092](../../../../../docs/architecture/adr/0092-real-estate-telegram-alerts.md)).
 * El modo se resuelve en el request (ADR 0005) y nada se cachea (`TM-04`).
 */
export async function POST(request: Request): Promise<Response> {
  return serveSweepEnd(request, await getRequestConfigHealth());
}

async function notAllowed(request: Request): Promise<Response> {
  return serveSweepEnd(request, await getRequestConfigHealth());
}

export {
  notAllowed as GET,
  notAllowed as DELETE,
  notAllowed as PUT,
  notAllowed as PATCH,
};
