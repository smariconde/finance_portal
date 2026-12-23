import { describeWealthAccountStoreContract } from "@/modules/wealth/application/wealth-account-store.contract";

import { createInMemoryWealthAccountStore } from "./in-memory-wealth-account-store";

describeWealthAccountStoreContract("memory", createInMemoryWealthAccountStore);
