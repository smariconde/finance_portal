import { describeWealthPolicyStoreContract } from "@/modules/wealth/application/wealth-policy-store.contract";

import { createInMemoryWealthPolicyStore } from "./in-memory-wealth-policy-store";

describeWealthPolicyStoreContract("in memory", createInMemoryWealthPolicyStore);
