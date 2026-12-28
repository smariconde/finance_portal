import "server-only";

import type { WealthHolder } from "@/modules/wealth/application/wealth-holder-store";
import { getWealthHolderStore } from "@/server/persistence/trading/get-wealth-holder-store";

/**
 * Qué titulares entran en una lectura y con qué nombre (`F16-10`). `null` es la
 * página: todos, con el suyo. Para el asistente trae sólo a quienes dieron permiso,
 * como «Titular A»: el resto no se lee, así ninguna suma los incluye.
 */
export type HolderScope = ReadonlyMap<string, string> | null;

export async function scopedHolders(
  scope: HolderScope,
): Promise<readonly WealthHolder[]> {
  const holders = await getWealthHolderStore().listHolders();
  return scope === null
    ? holders
    : holders.flatMap((holder) => {
        const name = scope.get(holder.holderId);
        return name === undefined ? [] : [{ ...holder, name }];
      });
}
