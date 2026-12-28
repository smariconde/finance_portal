import "server-only";

import type {
  WealthHolderAccess,
  WealthReaders,
} from "@/modules/owner-mcp/application/wealth-datasets";
import type { OrderAccount } from "@/modules/owner-mcp/application/wealth-orders";
import type { WealthHolder } from "@/modules/wealth/application/wealth-holder-store";
import { iolConnectionStatus } from "@/modules/wealth/domain/iol-connection-status";
import { getWealthHolderStore } from "@/server/persistence/trading/get-wealth-holder-store";

import { loadFixedIncomeView } from "./fixed-income";
import { loadScopedFlows } from "./flows";
import type { HolderScope } from "./holder-scope";
import { loadIdleCash } from "./idle-cash";
import { loadPlanView, routeStored } from "./plan";
import { loadScopedReturns } from "./returns";
import { loadWealthView } from "./wealth-portfolio";

/** `Titular A`, por orden de alta: apagar un permiso no corre las letras. */
const labelOf = (index: number) => `Titular ${String.fromCharCode(65 + index)}`;

/** Los titulares como los ve el asistente, con el identificador que no sale. */
export const labelledHolders = (
  holders: readonly WealthHolder[],
  now: string,
): readonly OrderAccount[] =>
  holders.map((holder, index) => ({
    holderId: holder.holderId,
    label: labelOf(index),
    allowed: holder.assistantAllowed,
    connection: iolConnectionStatus(holder.connections.mcp, now),
  }));

/**
 * El patrimonio como lo lee el asistente (`F16-10`): las funciones de las páginas
 * sobre los titulares que dieron permiso, sin sus nombres. Una por pedido.
 */
export function assistantWealthReaders(): WealthReaders {
  const now = new Date().toISOString();
  let access: Promise<{
    holders: readonly WealthHolderAccess[];
    scope: NonNullable<HolderScope>;
  }> | null = null;
  const read = () =>
    (access ??= getWealthHolderStore()
      .listHolders()
      .then((holders) => {
        const labelled = labelledHolders(holders, now);
        return {
          holders: labelled.map(({ label, allowed, connection }) => ({
            label,
            allowed,
            connection,
          })),
          scope: new Map(
            labelled.flatMap(({ holderId, label, allowed }) =>
              allowed ? [[holderId, label] as const] : [],
            ),
          ),
        };
      }));
  const scoped = async <T>(
    load: (scope: NonNullable<HolderScope>) => Promise<T>,
  ) => load((await read()).scope);
  return {
    holders: async () => (await read()).holders,
    portfolio: () =>
      scoped(
        async (scope) => (await loadWealthView(null, now, { scope })).portfolio,
      ),
    flows: () => scoped((scope) => loadScopedFlows(now, scope)),
    returns: (currency) =>
      scoped((scope) => loadScopedReturns(currency, now, scope)),
    bonds: () =>
      scoped(async (scope) => (await loadFixedIncomeView(now, scope)).catalog),
    idleCash: () => scoped((scope) => loadIdleCash(null, now, scope)),
    plan: () =>
      scoped(async (scope) => {
        const { revisions, status } = await loadPlanView(now, scope);
        const [current] = revisions;
        return current === undefined || status === null
          ? null
          : {
              revision: current.revision,
              recordedAt: current.recordedAt,
              policy: current.policy,
              status,
            };
      }),
    route: (contribution) =>
      scoped((scope) => routeStored(contribution, now, scope)),
  };
}
