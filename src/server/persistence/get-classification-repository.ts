import "server-only";

import {
  selectClassificationRepository,
  type ClassificationRepository,
} from "@/modules/classification/application/classification-repository";
import { getConfigHealth } from "@/modules/configuration/domain/config-health";
import { createPostgresClassificationRepository } from "@/server/db/postgres-classification-repository";
import { getRuntimeDatabase } from "@/server/db/runtime-client";
import { cachedClassificationRepository } from "@/server/read-cache/cached-repositories";
import { getRuntimeReadCache } from "@/server/read-cache/runtime-read-cache";

let repository: ClassificationRepository | undefined;

export function getClassificationRepository(): ClassificationRepository {
  if (repository) {
    return repository;
  }

  const effectiveMode = getConfigHealth(process.env).mode;
  repository = selectClassificationRepository(effectiveMode, {
    personal: () =>
      cachedClassificationRepository(
        createPostgresClassificationRepository(getRuntimeDatabase()),
        getRuntimeReadCache(),
      ),
  });

  return repository;
}
