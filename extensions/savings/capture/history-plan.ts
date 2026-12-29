import { MOVEMENT_WINDOW_DAYS } from "../../../src/modules/savings/domain/savings-history";
import { subtractDays } from "../../../src/modules/temporal/domain/calendar-date";

import { evolutionFrom, type BalanzRead } from "./balanz-routes";

/**
 * Qué falta de la historia (`savings-history-plan-1.0.0`, `F17-03`). Una vez por día:
 * el valor de cada cierre y los últimos movimientos. La primera vez, además, ventanas
 * hacia atrás hasta que se abrió la cuenta, de a una.
 *
 * El avance vive acá, en el navegador: si se pierde se vuelve a leer, y Torii no cuenta
 * dos veces lo que ya tiene.
 */
/** Días que se vuelven a leer: una corrección puede llegar tarde. */
const OVERLAP_DAYS = 14;
/** Un aporte puede concertarse unos días antes de que la cuenta valga algo. */
const BEFORE_OPENING_DAYS = 7;

export type HistoryProgress = {
  /** El último día en que se entregó cada parte. */
  readonly evolutionOn: string | null;
  readonly movementsOn: string | null;
  /** El primer día con valor. */
  readonly openedOn: string | null;
  /** Los movimientos ya entregados, sin huecos. */
  readonly from: string | null;
  readonly to: string | null;
};
export const NO_HISTORY: HistoryProgress = {
  evolutionOn: null,
  movementsOn: null,
  openedOn: null,
  from: null,
  to: null,
};

const latest = (a: string, b: string) => (a > b ? a : b);
const earliest = (a: string, b: string) => (a < b ? a : b);
const SPAN = MOVEMENT_WINDOW_DAYS - 1;

const firstDayOf = ({ openedOn }: HistoryProgress) =>
  openedOn === null ? null : subtractDays(openedOn, BEFORE_OPENING_DAYS);

export function nextHistoryRead(
  progress: HistoryProgress,
  today: string,
): BalanzRead | null {
  const { evolutionOn, movementsOn, from, to } = progress;
  if (evolutionOn !== today)
    return { kind: "evolution", from: evolutionFrom(today), to: today };
  if (from === null || to === null)
    return { kind: "movements", from: subtractDays(today, SPAN), to: today };
  if (movementsOn !== today) {
    const start = subtractDays(to, OVERLAP_DAYS);
    return {
      kind: "movements",
      from: start,
      to: earliest(subtractDays(start, -SPAN), today),
    };
  }
  const first = firstDayOf(progress);
  if (first === null || from <= first) return null;
  const end = subtractDays(from, 1);
  return {
    kind: "movements",
    from: latest(subtractDays(end, SPAN), first),
    to: end,
  };
}

/** Lo que cambia cuando Torii recibió una parte. `on`: el día en que se leyó. */
export function historyDelivered(
  progress: HistoryProgress,
  part:
    | { readonly part: "evolution"; readonly openedOn: string }
    | {
        readonly part: "movements";
        readonly from: string;
        readonly to: string;
      },
  on: string,
): HistoryProgress {
  if (part.part === "evolution")
    return { ...progress, evolutionOn: on, openedOn: part.openedOn };
  return {
    ...progress,
    from: earliest(progress.from ?? part.from, part.from),
    to: latest(progress.to ?? part.to, part.to),
    movementsOn: part.to === on ? on : progress.movementsOn,
  };
}

export const historyIsComplete = (progress: HistoryProgress): boolean => {
  const first = firstDayOf(progress);
  return first !== null && progress.from !== null && progress.from <= first;
};
