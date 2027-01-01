import "server-only";

import { after } from "next/server";

import { flushDatabaseTransfer } from "./record-database-transfer";

/**
 * Corre un trabajo después de responder y anota lo que bajó de la base
 * (`F15-29`, ADR 0090). La respuesta anota lo suyo enseguida; sin esto, lo que
 * el trabajo lee después quedaba sin contar si la instancia no volvía a
 * atender. Todo trabajo que lea la base personal va por acá, no por `after`.
 */
export function afterResponse(task: () => unknown): void {
  after(async () => {
    try {
      await task();
    } finally {
      await flushDatabaseTransfer();
    }
  });
}
