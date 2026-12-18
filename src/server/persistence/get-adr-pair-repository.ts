import "server-only";

import { getConfigHealth } from "@/modules/configuration/domain/config-health";
import {
  selectAdrPairRepository,
  type AdrPairRepository,
} from "@/modules/implied-fx/application/adr-pair-repository";
import {
  createPostgresAdrPairRepository,
  createPostgresAdrPairTailSource,
} from "@/server/db/postgres-adr-pair-repository";
import { getRuntimeDatabase } from "@/server/db/runtime-client";
import { cachedAdrPairRepository } from "@/server/read-cache/cached-repositories";
import { getRuntimeReadCache } from "@/server/read-cache/runtime-read-cache";

let repository: AdrPairRepository | undefined;

export function getAdrPairRepository(): AdrPairRepository {
  if (repository) {
    return repository;
  }

  const effectiveMode = getConfigHealth(process.env).mode;
  repository = selectAdrPairRepository(effectiveMode, {
    personal: () =>
      cachedAdrPairRepository(
        createPostgresAdrPairRepository(getRuntimeDatabase()),
        getRuntimeReadCache(),
        (fromOn) =>
          createPostgresAdrPairTailSource(getRuntimeDatabase(), fromOn),
      ),
  });

  return repository;
}
