import { describeWealthHolderStoreContract } from "@/modules/wealth/application/wealth-holder-store.contract";

import { createInMemoryWealthHolderStore } from "./in-memory-wealth-holder-store";

describeWealthHolderStoreContract("in memory", createInMemoryWealthHolderStore);
