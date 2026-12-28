import { describeWealthProjectionStoreContract } from "@/modules/wealth/application/wealth-projection-store.contract";

import { createInMemoryWealthProjectionStore } from "./in-memory-wealth-projection-store";

describeWealthProjectionStoreContract(
  "in memory",
  createInMemoryWealthProjectionStore,
);
