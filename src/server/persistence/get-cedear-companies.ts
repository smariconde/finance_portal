import "server-only";

import type { CedearCompany } from "@/modules/wealth/domain/cedear-company";
import { readCedearCompanies } from "@/server/db/postgres-cedear-company-reader";
import { getRuntimeDatabase } from "@/server/db/runtime-client";

/** La página ya comprobó el modo: sin él no hay cartera que cruzar. */
export function getCedearCompanies(
  symbols: readonly string[],
  now: string,
): Promise<CedearCompany[]> {
  return readCedearCompanies(getRuntimeDatabase(), symbols, now);
}
