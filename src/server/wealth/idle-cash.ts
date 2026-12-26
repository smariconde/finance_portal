import "server-only";

import { subtractDays } from "@/modules/temporal/domain/calendar-date";
import {
  idleCash,
  STALE_DAYS,
  type IdleCash,
} from "@/modules/wealth/domain/idle-cash";
import { buenosAiresDay } from "@/modules/wealth/domain/wealth-freshness";
import { getWealthAccountStore } from "@/server/persistence/trading/get-wealth-account-store";
import { getWealthHolderStore } from "@/server/persistence/trading/get-wealth-holder-store";

/** Alcanza para una ventana de un mes y medio entre dos cuotapartes. */
const FUND_DAYS = 60;

/** La plata sin invertir de cada cuenta (`F16-08`), de lo guardado. */
export async function loadIdleCash(
  selected: string | null,
  now: string,
): Promise<IdleCash> {
  const store = getWealthAccountStore();
  const today = buenosAiresDay(now);
  const holders = (await getWealthHolderStore().listHolders()).filter(
    ({ holderId }) => selected === null || holderId === selected,
  );
  const [accounts, funds, rates] = await Promise.all([
    Promise.all(
      holders.map(async ({ holderId, name }) => {
        const { snapshot } = await store.readState(holderId);
        return {
          holderId,
          name,
          balances: snapshot?.balances ?? null,
          readAt: snapshot?.capturedAt ?? null,
        };
      }),
    ),
    store.listFundQuotes(subtractDays(today, FUND_DAYS)),
    store.listRepoRates(subtractDays(today, STALE_DAYS)),
  ]);
  return idleCash({ accounts, funds, rates, now });
}
