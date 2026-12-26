import { computeContentHash } from "@/modules/ingestion/domain/content-hash";

/**
 * Movimientos y operaciones de una cuenta de IOL (`iol-movements-1.1.0`). El
 * movimiento trae la plata y ningún símbolo; la operación trae el símbolo. Se
 * guardan los dos. Las filas que vinieron por la API traen además boleto en las
 * dos y comisión en el movimiento; por el MCP, la operación no trae boleto y no
 * hay comisión. Un tipo que no se conoce se guarda como vino.
 *
 * El ID de IOL no alcanza para identificar una fila: en una cuenta real se
 * repite con contenidos distintos. La identidad es ID y día, y un ordinal si
 * ese día se repite.
 */
export const IOL_MOVEMENT_IDENTITY_VERSION = "iol-movements-1.1.0";

export type IolMovement = {
  readonly kind: "activity" | "operation";
  readonly externalId: string;
  readonly ticketId: string | null;
  readonly on: string;
  readonly settlesOn: string | null;
  readonly type: string;
  readonly status: string;
  readonly currency: string;
  readonly accountType: string | null;
  readonly symbol: string | null;
  readonly description: string | null;
  /**
   * Nulo si IOL no lo informa. En una operación leída por el MCP son lo que se
   * pidió —un monto o una cantidad—; lo que pasó de verdad está en el movimiento.
   */
  readonly quantity: string | null;
  readonly price: string | null;
  readonly amount: string | null;
  readonly fees: {
    readonly commission: string;
    readonly vat: string;
    readonly other: string;
  } | null;
};

/** Lo que no cambia al liquidar: ordena las filas que comparten ID y día. */
const stableOrder = (row: IolMovement) =>
  [
    row.type,
    row.currency,
    row.accountType ?? "",
    row.symbol ?? "",
    row.ticketId ?? "",
    row.quantity,
    row.price,
    row.amount,
  ].join("|");

/**
 * Le da identidad a cada fila. El día va siempre, no sólo si el ID se repite: así
 * una ventana más corta, que ve una sola de las filas, llega a la misma clave.
 * Dos copias idénticas son una, salvo que el ID sea puro cero y no diga nada.
 */
export function identified(
  parsed: readonly IolMovement[],
): readonly IolMovement[] {
  const groups = new Map<string, IolMovement[]>();
  for (const row of parsed) {
    const key = `${row.externalId}@${row.on}`;
    const group = groups.get(key) ?? [];
    group.push(row);
    groups.set(key, group);
  }
  return [...groups].flatMap(([key, group]) => {
    const seen = new Set<string>();
    return group
      .filter((row) => {
        if (/^0+$/u.test(row.externalId)) return true;
        const hash = movementHash(row);
        if (seen.has(hash)) return false;
        seen.add(hash);
        return true;
      })
      .map((row) => ({ row, order: stableOrder(row) }))
      .sort((a, b) => (a.order < b.order ? -1 : a.order > b.order ? 1 : 0))
      .map(({ row }, index) => ({
        ...row,
        externalId: index === 0 ? key : `${key}:${index + 1}`,
      }));
  });
}

export function movementHash(movement: IolMovement): string {
  return computeContentHash({
    version: IOL_MOVEMENT_IDENTITY_VERSION,
    movement,
  });
}
export const movementKey = (row: {
  readonly kind: string;
  readonly externalId: string;
}) => `${row.kind}:${row.externalId}`;

export type StoredMovement = {
  readonly movement: IolMovement;
  readonly revision: number;
  readonly state: "recorded" | "withdrawn";
  readonly contentHash: string;
};

export type MovementPlan = {
  readonly revisions: readonly StoredMovement[];
  readonly inserted: number;
  readonly revised: number;
  readonly withdrawn: number;
  readonly unchanged: number;
  /** Más de un décimo de lo comparado dejó de venir: no se escribe nada. */
  readonly massWithdrawal: boolean;
};

/**
 * Qué escribir (`wealth-movement-revisions-1.0.0`). Un contenido distinto es una
 * revisión nueva; lo que deja de venir dentro de la ventana queda `withdrawn`.
 * Que muchos cambien es normal —liquidan juntos—, así que sólo las bajas en masa
 * frenan la corrida.
 */
export const MOVEMENT_REVISIONS_VERSION = "wealth-movement-revisions-1.0.0";

export function planMovementRevisions(input: {
  readonly stored: readonly StoredMovement[];
  readonly fetched: readonly IolMovement[];
  readonly from: string;
  readonly to: string;
}): MovementPlan {
  const current = new Map(
    input.stored.map((row) => [movementKey(row.movement), row]),
  );
  const seen = new Set<string>();
  const revisions: StoredMovement[] = [];
  let inserted = 0;
  let revised = 0;
  let unchanged = 0;

  for (const movement of input.fetched) {
    const key = movementKey(movement);
    if (seen.has(key)) continue;
    seen.add(key);
    const contentHash = movementHash(movement);
    const previous = current.get(key);
    if (
      previous !== undefined &&
      previous.state === "recorded" &&
      previous.contentHash === contentHash
    ) {
      unchanged += 1;
      continue;
    }
    if (previous === undefined) inserted += 1;
    else revised += 1;
    revisions.push({
      movement,
      revision: (previous?.revision ?? 0) + 1,
      state: "recorded",
      contentHash,
    });
  }

  let compared = 0;
  let withdrawn = 0;
  for (const row of input.stored) {
    if (
      row.state !== "recorded" ||
      row.movement.on < input.from ||
      row.movement.on > input.to
    ) {
      continue;
    }
    compared += 1;
    if (seen.has(movementKey(row.movement))) continue;
    withdrawn += 1;
    revisions.push({ ...row, revision: row.revision + 1, state: "withdrawn" });
  }

  return {
    revisions,
    inserted,
    revised,
    withdrawn,
    unchanged,
    massWithdrawal: compared >= 10 && withdrawn * 10 > compared,
  };
}
