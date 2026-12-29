import { getRequestConfigHealth } from "@/server/config/app-environment";
import { serveSavingsReading } from "@/server/savings/savings-reading";

/**
 * La cartera de Balanz que manda la extensión de Ahorros (`F17-02`,
 * [ADR 0094](../../../../../docs/architecture/adr/0094-personal-savings-balanz-extension.md)).
 * El modo se resuelve en el request (ADR 0005) y nada se cachea (`TM-04`).
 */
async function handle(request: Request): Promise<Response> {
  return serveSavingsReading(request, await getRequestConfigHealth());
}

export {
  handle as GET,
  handle as POST,
  handle as PUT,
  handle as PATCH,
  handle as DELETE,
};
