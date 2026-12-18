import "server-only";

import { after, connection } from "next/server";

import {
  getConfigHealth,
  type ConfigHealth,
} from "@/modules/configuration/domain/config-health";
import {
  attributeTransfer,
  PROCESS_INSTANCE_ID,
  runtimeDatabaseBytesRead,
} from "@/server/db/transfer-meter";
import { recordDatabaseTransfer } from "@/server/transfer/record-database-transfer";

let loggedBytes = 0;

/**
 * Deja, después de responder, cuántos bytes bajó este request de la base
 * (`F10-08`, ADR 0090). El log de runtime de Vercel ya trae la ruta; la
 * línea trae los bytes y la instancia. Sin lectura no escribe nada.
 *
 * Desde `F15-05` los mismos bytes se suman al día en
 * `database_transfer_days`: el log de Vercel dura horas y el mes se mide en
 * semanas. Lo que esa escritura baja se atribuye a la respuesta siguiente,
 * así la suma de las líneas sigue siendo exactamente lo leído.
 */
function logDatabaseTransferAfterResponse(): void {
  const startedAt = runtimeDatabaseBytesRead();
  after(async () => {
    const { bytes, logged } = attributeTransfer({
      startedAt,
      total: runtimeDatabaseBytesRead(),
      alreadyLogged: loggedBytes,
    });
    loggedBytes = logged;
    if (bytes <= 0) return;
    console.info(`db-transfer bytes=${bytes} instance=${PROCESS_INSTANCE_ID}`);
    await recordDatabaseTransfer("runtime", bytes);
  });
}

/**
 * Único lector del modo efectivo desde una superficie
 * ([ADR 0005](../../../docs/architecture/adr/0005-request-time-runtime-boundary.md)).
 *
 * `connection()` declara que lo que sigue depende del runtime y no del build. Sin
 * él, Cache Components prerenderiza la ruta durante `next build` y hornea en el
 * HTML el modo de la máquina que compiló: el artefacto seguiría sirviendo la
 * corrida aunque el runtime que lo sirve esté trabado. El modo es una frontera de
 * seguridad (ADR 0004), así que se evalúa cuando llega el request.
 *
 * Es la única forma de preguntar por el modo a propósito. No existe una variante
 * síncrona: una segunda puerta sin `connection()` volvería a ser horneable, y el
 * error no se vería hasta leer el artefacto.
 */
export async function getRequestConfigHealth(): Promise<ConfigHealth> {
  await connection();
  logDatabaseTransferAfterResponse();

  return getConfigHealth(process.env);
}
