import "server-only";

import { getConfigHealth } from "@/modules/configuration/domain/config-health";
import { RuntimeLockedError } from "@/modules/configuration/domain/runtime-lock";
import {
  createPostgresCalendarRepository,
  readCalendarAsKnown,
  type CalendarReader,
  type CalendarSnapshot,
} from "@/server/db/postgres-calendar-repository";
import { getRuntimeDatabase } from "@/server/db/runtime-client";
import { cachedCalendarReader } from "@/server/read-cache/cached-repositories";
import { getRuntimeReadCache } from "@/server/read-cache/runtime-read-cache";

let reader: CalendarReader | undefined;

/**
 * El calendario guardado tal como se conocía al corte (`F10-14`, ADR 0090):
 * la historia del dataset sale de la caché por versión y el corte se aplica en
 * memoria. Sólo en modo `personal`; un runtime trabado se niega antes de abrir
 * la base.
 */
export function readStoredCalendar(
  datasetId: string,
  knownAt: string,
): Promise<CalendarSnapshot> {
  if (getConfigHealth(process.env).mode !== "personal")
    return Promise.reject(new RuntimeLockedError("calendar"));
  reader ??= cachedCalendarReader(
    createPostgresCalendarRepository(getRuntimeDatabase()),
    getRuntimeReadCache(),
  );
  return readCalendarAsKnown(reader, datasetId, knownAt);
}
