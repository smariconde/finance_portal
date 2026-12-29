import { createHash } from "node:crypto";

import type { SavingsMovement } from "./savings-history";

/**
 * Cómo entra una ventana de movimientos en lo guardado (`savings-movement-merge-1.0.0`,
 * `F17-03`). Balanz no da un número de movimiento: la identidad es su contenido más su
 * orden entre las filas iguales. Así dos ventanas superpuestas lo cuentan una vez, y
 * dos compras idénticas del mismo día siguen siendo dos.
 */
export const MOVEMENT_MERGE_VERSION = "savings-movement-merge-1.0.0";

export type KeyedMovement = {
  /** SHA-256 en hex. */
  readonly key: string;
  readonly movement: SavingsMovement;
};
export type StoredMovement = KeyedMovement & { readonly withdrawn: boolean };

export function keyMovements(
  rows: readonly SavingsMovement[],
): KeyedMovement[] {
  const seen = new Map<string, number>();
  return rows.map((movement) => {
    const content = JSON.stringify([
      movement.tradedOn,
      movement.settledOn,
      movement.text,
      movement.ticker,
      movement.instrumentType,
      movement.quantity,
      movement.price,
      movement.currency,
      movement.amount,
    ]);
    const ordinal = (seen.get(content) ?? 0) + 1;
    seen.set(content, ordinal);
    return {
      key: createHash("sha256")
        .update(`${MOVEMENT_MERGE_VERSION}\n${content}\n${String(ordinal)}`)
        .digest("hex"),
      movement,
    };
  });
}

/** Con menos de esto no se habla de un cambio masivo. */
const FEW_ROWS = 3;

export type MovementMerge =
  | {
      readonly ok: true;
      /** Nuevos, o que habían dejado de venir y volvieron. */
      readonly add: readonly KeyedMovement[];
      readonly withdraw: readonly string[];
    }
  | { readonly ok: false };

/**
 * Un movimiento guardado que cae entero en la ventana y no vino se retira. Balanz no
 * dice con cuál de las dos fechas filtra, así que se exigen las dos adentro. Si se
 * retirara más de un cuarto, no se escribe nada.
 */
export function mergeMovements(
  stored: readonly StoredMovement[],
  window: {
    readonly from: string;
    readonly to: string;
    readonly rows: readonly SavingsMovement[];
  },
): MovementMerge {
  const live = stored.filter(({ withdrawn }) => !withdrawn);
  const liveKeys = new Set(live.map(({ key }) => key));
  const incoming = keyMovements(window.rows);
  const keys = new Set(incoming.map(({ key }) => key));
  const inside = live.filter(({ movement: { tradedOn, settledOn } }) =>
    [tradedOn, settledOn].every((on) => on >= window.from && on <= window.to),
  );
  const withdraw = inside.flatMap(({ key }) => (keys.has(key) ? [] : [key]));
  if (withdraw.length >= FEW_ROWS && withdraw.length * 4 > inside.length)
    return { ok: false };
  return {
    ok: true,
    add: incoming.filter(({ key }) => !liveKeys.has(key)),
    withdraw,
  };
}

type Window = { readonly from: string; readonly to: string };

/**
 * Los días seguidos que ya se leyeron. Una ventana que no toca a la anterior la
 * reemplaza: en el medio no se sabe qué hubo.
 */
export function mergeCoverage(
  stored: Window | null,
  read: Window,
  dayAfter: (day: string) => string,
): Window {
  if (
    stored === null ||
    read.from > dayAfter(stored.to) ||
    stored.from > dayAfter(read.to)
  )
    return stored !== null && read.to < stored.from ? stored : read;
  return {
    from: read.from < stored.from ? read.from : stored.from,
    to: read.to > stored.to ? read.to : stored.to,
  };
}
