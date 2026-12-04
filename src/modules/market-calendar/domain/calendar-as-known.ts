import type { CalendarEvent, CalendarRevision } from "./calendar-publication";

/**
 * Una revisión guardada del calendario con los instantes de su corrida
 * (`calendar-as-known-1.0.0`, `F10-14`, ADR 0090). La historia entera de un
 * dataset se lee una vez y se guarda en la caché por versión; el corte del
 * request se aplica acá, en memoria, con la misma regla que antes cortaba en
 * SQL: una revisión se conoce si su corrida se registró **y** terminó a más
 * tardar en el corte.
 */
export type CalendarHistoryRevision = {
  readonly key: string;
  readonly revision: number;
  readonly event: CalendarEvent;
  readonly recordedAt: string;
  readonly finishedAt: string | null;
};

const knownBy = (cutoff: number) => (row: CalendarHistoryRevision) =>
  row.finishedAt !== null &&
  Date.parse(row.recordedAt) <= cutoff &&
  Date.parse(row.finishedAt) <= cutoff;

/**
 * La última revisión conocida de cada evento al corte, con la anterior
 * conocida como `previous` y el fin de su corrida como `observedAt`.
 */
export function calendarAsKnown(
  history: readonly CalendarHistoryRevision[],
  knownAt: string,
): CalendarRevision[] {
  const cutoff = Date.parse(knownAt);
  if (!Number.isFinite(cutoff))
    throw new RangeError(`calendar cutoff is not an instant: ${knownAt}`);
  const known = knownBy(cutoff);
  const byKey = new Map<string, CalendarHistoryRevision[]>();
  for (const row of history) {
    if (!known(row)) continue;
    const rows = byKey.get(row.key);
    if (rows === undefined) byKey.set(row.key, [row]);
    else rows.push(row);
  }
  return [...byKey.values()].map((rows) => {
    const [latest, previous] = [...rows].sort(
      (a, b) => b.revision - a.revision,
    );
    return {
      key: latest!.key,
      event: latest!.event,
      previous: previous?.event ?? null,
      observedAt: latest!.finishedAt!,
    };
  });
}
