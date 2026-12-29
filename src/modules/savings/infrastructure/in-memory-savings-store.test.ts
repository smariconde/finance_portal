import { describeSavingsStoreContract } from "../application/savings-store.contract";

import { createInMemorySavingsStore } from "./in-memory-savings-store";

describeSavingsStoreContract("in memory", createInMemorySavingsStore);
