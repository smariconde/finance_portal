import "server-only";

import {
  selectCedearRegistryRepository,
  type CedearRegistryRepository,
} from "@/modules/cedears/application/cedear-registry-repository";
import { getConfigHealth } from "@/modules/configuration/domain/config-health";
import { createPostgresCedearRegistryRepository } from "@/server/db/postgres-cedear-registry-repository";
import { getRuntimeDatabase } from "@/server/db/runtime-client";
import { cachedCedearRegistryRepository } from "@/server/read-cache/cached-repositories";
import { getRuntimeReadCache } from "@/server/read-cache/runtime-read-cache";

let repository: CedearRegistryRepository | undefined;

export function getCedearRegistryRepository(): CedearRegistryRepository {
  if (repository) {
    return repository;
  }

  const effectiveMode = getConfigHealth(process.env).mode;
  repository = selectCedearRegistryRepository(effectiveMode, {
    personal: () =>
      cachedCedearRegistryRepository(
        createPostgresCedearRegistryRepository(getRuntimeDatabase()),
        getRuntimeReadCache(),
      ),
  });

  return repository;
}
