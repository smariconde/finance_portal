import { describeWealthAlertStoreContract } from "@/modules/wealth/application/wealth-alert-store.contract";

import { createInMemoryWealthAlertStore } from "./in-memory-wealth-alert-store";

describeWealthAlertStoreContract("in memory", createInMemoryWealthAlertStore);
