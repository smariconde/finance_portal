import { randomUUID } from "node:crypto";

import { describe, expect, it, vi } from "vitest";

import { runIngestionJob } from "@/modules/ingestion/application/run-ingestion-job";
import { createInMemoryIngestionJobStore } from "@/modules/ingestion/infrastructure/in-memory-ingestion-job-store";
import { createInMemorySourceBudgetStore } from "@/modules/ingestion/infrastructure/in-memory-source-budget-store";

import { parseBarriosKml } from "../domain/cordoba-barrios";
import {
  parseApartmentBuildings,
  parseZoningLayer,
  type ParcelAtPoint,
} from "../domain/idecor-wfs";
import { LAND_VALUE_LAYER, landValueIndexes } from "../domain/land-value";
import type { LocationListing } from "../domain/listing-location";
import { createInMemoryLocationStore } from "../infrastructure/in-memory-location-store";
import {
  syntheticApartments,
  syntheticBarriosKml,
  syntheticZoningLayer,
} from "../infrastructure/synthetic-location";
import {
  LOCATION_REFRESH_DATASETS,
  createLocationExecutor,
  createLocationRecorder,
  ensureLocationRefresh,
  openLocationJobsInOrder,
  resolveStaleLocations,
} from "./listing-location-refresh";
import {
  LocationSourceError,
  type LocationSources,
} from "./live-location-sources";

const NOW = "2026-11-28T12:00:00.000Z";

const listing = (overrides: Partial<LocationListing>): LocationListing => ({
  revision: 1,
  propertyType: "house",
  addressDeclared: "Rondeau 500",
  neighborhood: null,
  latitude: "-31.428",
  longitude: "-64.188",
  landAreaM2: "300",
  ...overrides,
});

function setup(options: { failParcels?: boolean; failLand?: boolean } = {}) {
  const listings: { listingId: string; listing: LocationListing }[] = [
    { listingId: "a", listing: listing({}) },
    {
      listingId: "b",
      listing: listing({
        propertyType: "apartment",
        addressDeclared: "Roma 1300",
        latitude: "-31.425",
        longitude: "-64.175",
        landAreaM2: null,
      }),
    },
  ];
  const store = createInMemoryLocationStore(listings);
  const jobs = createInMemoryIngestionJobStore({ newId: randomUUID });
  const budgets = createInMemorySourceBudgetStore();
  const calls: string[] = [];
  const sources: LocationSources = {
    async geocode(queries) {
      calls.push(`georef:${queries.length}`);
      return {
        observedAt: NOW,
        results: queries.map(() => ({ status: "not_found" as const })),
      };
    },
    async zoningLayer() {
      calls.push("zoning");
      return {
        observedAt: NOW,
        features: parseZoningLayer(syntheticZoningLayer()),
      };
    },
    async barrios() {
      calls.push("barrios");
      return {
        observedAt: NOW,
        features: parseBarriosKml(syntheticBarriosKml()),
      };
    },
    async apartmentBuildings() {
      calls.push("apartments");
      return {
        observedAt: NOW,
        features: parseApartmentBuildings(syntheticApartments()),
      };
    },
    async parcelsAt(point) {
      calls.push(`parcel:${point.latitude}`);
      if (options.failParcels)
        throw new LocationSourceError(
          "schema_changed",
          "idecor-geoserver",
          "wfs_truncated",
        );
      const parcels: ParcelAtPoint[] = [
        {
          nomenclature: "1101010409014065",
          landAreaM2: "310",
          state: "EDIFICADO NoPH",
          parcelType: "URBANO",
        },
      ];
      return { observedAt: NOW, parcels };
    },
    async landValuesNear(point) {
      calls.push(`land:${point.latitude}`);
      if (options.failLand)
        throw new LocationSourceError(
          "schema_changed",
          "idecor-geoserver",
          "wfs_body_invalid",
        );
      return {
        observedAt: NOW,
        layer: LAND_VALUE_LAYER,
        parcels: [
          { nomenclature: "1101010409014065", arsPerM2: 200_000 },
          { nomenclature: "1101010409014066", arsPerM2: 240_000 },
          { nomenclature: "1101010409014067", arsPerM2: null },
        ],
      };
    },
  };
  const dependencies = { jobs, store, budgets, now: () => NOW };

  async function runOpen() {
    for (const job of await openLocationJobsInOrder(jobs))
      await runIngestionJob(
        { jobId: job.jobId, holder: "test-worker" },
        {
          store: jobs,
          execute: createLocationExecutor({
            record: createLocationRecorder({
              store,
              sources,
              now: () => NOW,
              newId: randomUUID,
            }),
            takeSignal: () => null,
          }),
          now: () => NOW,
          sleep: async () => {},
          newLeaseToken: randomUUID,
          startHeartbeat: () => () => {},
        },
      );
    await resolveStaleLocations({ store, now: () => NOW });
  }

  const ensure = (retryFailures = false) =>
    ensureLocationRefresh(
      { retryFailures },
      { ...dependencies, workerActive: () => false },
    );

  return { store, jobs, budgets, calls, runOpen, ensure, listings };
}

describe("listing-location-refresh-1.0.0", () => {
  it("plans what is missing, runs layers before Georef before IDECOR, then is fresh", async () => {
    const { store, calls, runOpen, ensure } = setup();
    const first = await ensure();
    expect(first.status).toEqual({ state: "running", pending: 8, done: 0 });
    expect(first.runWorker).toBe(true);

    await runOpen();
    expect(calls).toEqual([
      "barrios",
      "zoning",
      "apartments",
      "georef:2",
      "parcel:-31.425",
      "parcel:-31.428",
      "land:-31.425",
      "land:-31.428",
    ]);
    // El valor de la tierra de cada punto: la mediana de las parcelas con valor.
    expect(
      landValueIndexes(await store.listLandValueLookups()).get(
        "-31.4280000,-64.1880000",
      ),
    ).toBe(220_000);
    expect(store.readings.get("a")?.reading).toMatchObject({
      precision: "portal_pin",
      parcel: { status: "matched" },
      zoning: { confidence: "official_map", pattern: "8256-G1" },
      barrio: { name: "BARRIO SINTÉTICO" },
    });
    expect(store.readings.get("b")?.reading).toMatchObject({
      parcel: { status: "building_parcel" },
      zoning: { pattern: "8057-PERFIL X" },
    });

    // Todo respondido: nada que pedir ni que releer.
    expect((await ensure()).status).toEqual({ state: "fresh" });
    await runOpen();
    expect(calls).toHaveLength(8);
  });

  it("plans and reports without reading a layer's polygons (F10-09)", async () => {
    const { store, runOpen, ensure } = setup();
    await ensure();
    await runOpen();
    const polygonReads = vi.spyOn(store, "readLayer");
    expect((await ensure()).status).toEqual({ state: "fresh" });
    expect(polygonReads).not.toHaveBeenCalled();
  });

  it("reports an open job instead of planning another", async () => {
    const { ensure } = setup();
    await ensure();
    expect((await ensure()).status).toMatchObject({
      state: "running",
      pending: 8,
    });
  });

  it("an open job whose source spent its day says so and when it resumes", async () => {
    const { budgets, ensure } = setup();
    await ensure();
    for (let index = 0; index < 600; index += 1)
      await budgets.consume("idecor-geoserver", NOW);
    expect(await ensure()).toEqual({
      status: {
        state: "blocked",
        reason: "daily_budget_exhausted",
        label: "Ocupación del Suelo (IDECOR)",
        resumesAt: "2026-11-29T00:00:00.000Z",
        pending: 8,
        done: 0,
      },
      runWorker: false,
    });
  });

  it("does not replan a failed subject until the owner retries", async () => {
    const { calls, runOpen, ensure } = setup({ failParcels: true });
    await ensure();
    await runOpen();
    expect((await ensure()).status).toEqual({
      state: "failed",
      failed: 2,
      labels: ["Parcelas (IDECOR)"],
    });
    const asked = calls.length;
    const retry = await ensure(true);
    expect(retry.status).toMatchObject({ state: "running", pending: 2 });
    await runOpen();
    expect(calls.length).toBeGreaterThan(asked);
  });

  it("remembers a failure past the last job: failures split across two jobs never loop", async () => {
    const { calls, runOpen, ensure, listings } = setup({ failParcels: true });
    await ensure();
    await runOpen();
    // Otro punto que también falla entra después: su job es el último.
    listings.push({
      listingId: "c",
      listing: listing({
        addressDeclared: "Colón 900",
        latitude: "-31.410",
        longitude: "-64.200",
      }),
    });
    await ensure();
    await runOpen();
    const asked = calls.filter((call) => call.startsWith("parcel:")).length;
    for (let round = 0; round < 3; round += 1) {
      const step = await ensure();
      expect(step.status).toMatchObject({ state: "failed", failed: 3 });
      await runOpen();
    }
    expect(calls.filter((call) => call.startsWith("parcel:"))).toHaveLength(
      asked,
    );
  });

  it("forgets a failure recorded under another parser version: a fixed parser frees what it rejected", async () => {
    const land = LOCATION_REFRESH_DATASETS.find(
      (dataset) => dataset.datasetId === "idecor.valor-tierra-urbana-2025",
    )!;
    const points = ["-31.4250000,-64.1750000", "-31.4280000,-64.1880000"];
    const failOnce = async (parserVersion: string) => {
      const { jobs, runOpen, ensure } = setup({ failLand: true });
      await jobs.createJob(
        {
          kind: "real_estate_location_refresh",
          sourceId: land.sourceId,
          datasetId: land.datasetId,
          parserVersion,
          selectionVersion: null,
          subjects: points,
          maxAttempts: 2,
        },
        { now: NOW },
      );
      await runOpen();
      return ensure();
    };
    // Rechazados por esta versión: no se vuelven a pedir solos.
    expect((await failOnce(land.parserVersion)).status).toEqual({
      state: "running",
      pending: 6,
      done: 0,
    });
    // Rechazados por la versión anterior: se piden de nuevo.
    expect((await failOnce("idecor-wfs-geojson-1.0.0")).status).toEqual({
      state: "running",
      pending: 8,
      done: 0,
    });
  });
});
