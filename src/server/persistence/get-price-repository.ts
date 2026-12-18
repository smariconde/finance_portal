import "server-only";

import { getConfigHealth } from "@/modules/configuration/domain/config-health";
import {
  selectPriceRepository,
  type PriceRepository,
} from "@/modules/prices/application/price-repository";
import {
  createPostgresPriceRepository,
  createPostgresPriceTailSources,
} from "@/server/db/postgres-price-repository";
import { getRuntimeDatabase } from "@/server/db/runtime-client";
import { cachedPriceRepository } from "@/server/read-cache/cached-repositories";
import { getRuntimeReadCache } from "@/server/read-cache/runtime-read-cache";

let repository: PriceRepository | undefined;

export function getPriceRepository(): PriceRepository {
  if (repository) {
    return repository;
  }

  const effectiveMode = getConfigHealth(process.env).mode;
  repository = selectPriceRepository(effectiveMode, {
    personal: () =>
      cachedPriceRepository(
        createPostgresPriceRepository(getRuntimeDatabase()),
        getRuntimeReadCache(),
        createPostgresPriceTailSources(getRuntimeDatabase()),
      ),
  });

  return repository;
}
