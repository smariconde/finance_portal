import { randomUUID } from "node:crypto";

import { eq, isNull, sql } from "drizzle-orm";
import { drizzle, type PostgresJsDatabase } from "drizzle-orm/postgres-js";
import postgres, { type Sql } from "postgres";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import {
  resolveDepositaryRatio,
  resolveIdentity,
  resolveReportingIssuer,
} from "@/modules/identity/domain/resolve-identity";
import {
  DEFAULT_SOURCE_POLICY_VERSION,
  pointInTimeQuerySchema,
  type PointInTimeQueryInput,
} from "@/modules/temporal/domain/point-in-time-query";
import { constituteUniverse } from "@/modules/universe/application/constitute-universe";
import {
  FIXTURE_CONSTITUENT_CLAIMS,
  FIXTURE_INDEX_ID,
  FIXTURE_TICKER_ASSIGNMENTS,
  FIXTURE_UNIVERSE_DOCUMENT,
  FIXTURE_UNIVERSE_SOURCE_ID,
} from "@/modules/universe/infrastructure/fixture-universe-source";
import { resolvePositionIdentity } from "@/modules/trading/domain/position-context";
import { JPMORGAN_ADR_DEPOSITARY } from "@/modules/universe/domain/declared-foreign-filers";
import { planUniverseConstitution } from "@/modules/universe/domain/plan-universe-constitution";
import { resolveConstituents } from "@/modules/universe/domain/resolve-constituents";
import { createPostgresCedearRegistryRepository } from "@/server/db/postgres-cedear-registry-repository";
import { createPostgresSubjectGraphReader } from "@/server/db/postgres-subject-graph-reader";
import { createPostgresSymbolResolutionReader } from "@/server/db/postgres-symbol-resolution-reader";
import { createPostgresUniverseRepository } from "@/server/db/postgres-universe-repository";
import * as schema from "@/server/db/schema";

const databaseTestUrl = process.env.DATABASE_TEST_URL!.trim();

const AVAILABLE_AT = "2026-01-01T12:00:00.000Z";
const EFFECTIVE_AT = "2026-01-02T00:00:00.000Z";
const RECORDED_AT = "2026-01-03T00:00:00.000Z";
const LATER_AVAILABLE_AT = "2026-03-20T12:00:00.000Z";
const LATER_EFFECTIVE_AT = "2026-04-01T00:00:00.000Z";

type PostgresErrorShape = { code?: string; constraint_name?: string };

async function expectConstraintViolation(
  operation: () => Promise<unknown>,
  constraintName: string,
): Promise<void> {
  try {
    await operation();
  } catch (error) {
    const cause = ((error as { cause?: unknown }).cause ??
      error) as PostgresErrorShape;
    expect(cause.constraint_name).toBe(constraintName);
    return;
  }

  throw new Error(`Expected ${constraintName} to reject the statement.`);
}

function query(overrides: Partial<PointInTimeQueryInput> = {}) {
  return pointInTimeQuerySchema.parse({
    effectiveAt: "2026-02-01T00:00:00.000Z",
    revisionPolicy: "as_known",
    knownAt: "2026-02-01T00:00:00.000Z",
    sourcePolicyVersion: DEFAULT_SOURCE_POLICY_VERSION,
    ...overrides,
  } as PointInTimeQueryInput);
}

describe("universo S&P 500 sobre PostgreSQL", () => {
  let client: Sql;
  let database: PostgresJsDatabase<typeof schema>;
  let repository: ReturnType<typeof createPostgresUniverseRepository>;

  async function constitute(
    overrides: {
      effectiveAt?: string;
      availableAt?: string;
      claims?: typeof FIXTURE_CONSTITUENT_CLAIMS;
      assignments?: typeof FIXTURE_TICKER_ASSIGNMENTS;
    } = {},
  ) {
    return constituteUniverse(
      {
        indexId: FIXTURE_INDEX_ID,
        effectiveAt: overrides.effectiveAt ?? EFFECTIVE_AT,
        availableAt: overrides.availableAt ?? AVAILABLE_AT,
        sourceId: FIXTURE_UNIVERSE_SOURCE_ID,
        sourceDocumentId: FIXTURE_UNIVERSE_DOCUMENT,
        claims: [...(overrides.claims ?? FIXTURE_CONSTITUENT_CLAIMS)],
        assignments: [...(overrides.assignments ?? FIXTURE_TICKER_ASSIGNMENTS)],
      },
      { repository, now: () => RECORDED_AT, newId: () => randomUUID() },
    );
  }

  async function countRows(): Promise<Record<string, number>> {
    const [row] = await database.execute<Record<string, string>>(sql`
      select
        (select count(*) from legal_entity_versions) as entities,
        (select count(*) from security_versions) as securities,
        (select count(*) from listing_versions) as listings,
        (select count(*) from listing_symbols) as symbols,
        (select count(*) from identifier_assignments) as assignments,
        (select count(*) from index_memberships) as memberships
    `);

    return Object.fromEntries(
      Object.entries(row!).map(([key, value]) => [key, Number(value)]),
    );
  }

  beforeAll(async () => {
    client = postgres(databaseTestUrl, {
      max: 1,
      prepare: false,
      connect_timeout: 10,
      idle_timeout: 20,
    });
    database = drizzle(client, { schema });
    repository = createPostgresUniverseRepository(database);

    // Estado conocido: el archivo constituye su propio universo desde cero. Los
    // vínculos de sucesión y el registro CEDEAR referencian entidades legales y
    // securities, así que salen primero.
    await database.delete(schema.depositaryRatios);
    await database.delete(schema.depositaryProgramVersions);
    await database.delete(schema.depositaryPrograms);
    await database.delete(schema.legalEntityRelationships);
    await database.delete(schema.corporateActions);
    await database.delete(schema.indexMemberships);
    await database.delete(schema.identifierAssignments);
    await database.delete(schema.listingSymbols);
    await database.delete(schema.listingVersions);
    await database.delete(schema.listings);
    await database.delete(schema.securityVersions);
    await database.delete(schema.legalEntityVersions);
    await database.delete(schema.securities);
    await database.delete(schema.legalEntities);
  });

  afterAll(async () => {
    await client?.end();
  });

  it("constituye identidad completa y la deja resoluble por ticker y venue", async () => {
    const { summary } = await constitute();

    expect(summary.members).toBe(4);
    expect(summary.applied).toMatchObject({
      legalEntities: 3,
      securities: 4,
      listings: 4,
      listingSymbols: 4,
      identifierAssignments: 3,
      memberships: 4,
      closures: 0,
    });

    const state = await repository.loadState({ indexId: FIXTURE_INDEX_ID });
    const resolution = resolveIdentity(
      state.graph,
      { symbol: "NWNDA", mic: "XNAS" },
      query(),
    );

    expect(resolution.status).toBe("resolved");

    // Los cuatro niveles viajan separados desde la base: el CIK identifica al
    // filer y el ticker apenas alcanza al listing.
    const [entityRow] = await database
      .select()
      .from(schema.legalEntityVersions)
      .where(
        eq(schema.legalEntityVersions.legalEntityId, resolution.legalEntityId!),
      );

    expect(entityRow?.legalName).toBe("Northwind Synthetic Inc");

    const [cikRow] = await database
      .select()
      .from(schema.identifierAssignments)
      .where(
        eq(schema.identifierAssignments.subjectId, resolution.legalEntityId!),
      );

    expect(cikRow).toMatchObject({
      identifierType: "cik",
      subjectType: "legal_entity",
      normalizedValue: "0009900002",
      confidence: "authoritative",
    });

    // Dos clases del mismo emisor: dos securities, un solo CIK.
    const issuerSecurities = await database
      .select()
      .from(schema.securityVersions)
      .where(
        eq(
          schema.securityVersions.issuerLegalEntityId,
          resolution.legalEntityId!,
        ),
      );

    expect(issuerSecurities).toHaveLength(2);
  });

  it("no escribe una fila más al repetir la misma constitución", async () => {
    const before = await countRows();
    const { summary } = await constitute();

    expect(summary.applied).toMatchObject({
      legalEntities: 0,
      securities: 0,
      memberships: 0,
      closures: 0,
    });
    expect(summary.members).toBe(4);
    expect(await countRows()).toEqual(before);
  });

  it("historiza un renombre sin reescribir la versión anterior", async () => {
    await constitute({
      effectiveAt: LATER_EFFECTIVE_AT,
      availableAt: LATER_AVAILABLE_AT,
      assignments: FIXTURE_TICKER_ASSIGNMENTS.map((assignment) =>
        assignment.ticker === "ANDES"
          ? { ...assignment, name: "Andes Synthetic Holdings" }
          : assignment,
      ),
    });

    const versions = await database
      .select()
      .from(schema.legalEntityVersions)
      .where(eq(schema.legalEntityVersions.legalName, "Andes Synthetic Corp"));

    expect(versions).toHaveLength(1);
    // La fila histórica conserva su nombre y recibe un fin de vigencia.
    expect(versions[0]!.validTo?.toISOString()).toBe(LATER_EFFECTIVE_AT);

    const current = await database
      .select()
      .from(schema.legalEntityVersions)
      .where(
        eq(
          schema.legalEntityVersions.legalEntityId,
          versions[0]!.legalEntityId,
        ),
      );

    expect(current).toHaveLength(2);
    expect(current.filter((version) => version.validTo === null)).toHaveLength(
      1,
    );
  });

  it("lee el nombre histórico sólo cuando se pide la historia completa", async () => {
    // El planner compara contra lo vigente; una lectura a un corte pasado
    // necesita también lo cerrado, o etiquetaría el pasado con el nombre de hoy.
    await constitute({
      effectiveAt: LATER_EFFECTIVE_AT,
      availableAt: LATER_AVAILABLE_AT,
      assignments: FIXTURE_TICKER_ASSIGNMENTS.map((assignment) =>
        assignment.ticker === "ANDES"
          ? { ...assignment, name: "Andes Synthetic Holdings" }
          : assignment,
      ),
    });

    const names = async (versions: "open" | "all") =>
      (
        await repository.loadState({ indexId: FIXTURE_INDEX_ID, versions })
      ).graph.legalEntities
        .map((entity) => entity.legalName)
        .filter((name) => name.startsWith("Andes"))
        .sort();

    expect(await names("open")).toEqual(["Andes Synthetic Holdings"]);
    expect(await names("all")).toEqual([
      "Andes Synthetic Corp",
      "Andes Synthetic Holdings",
    ]);
  });

  it("resuelve cada símbolo con la lectura liviana igual que con el grafo entero (F10-15)", async () => {
    // Un renombre deja versiones cerradas: la lectura liviana trae la historia
    // y el corte decide en memoria, como con `versions: "all"`.
    await constitute({
      effectiveAt: LATER_EFFECTIVE_AT,
      availableAt: LATER_AVAILABLE_AT,
      assignments: FIXTURE_TICKER_ASSIGNMENTS.map((assignment) =>
        assignment.ticker === "ANDES"
          ? { ...assignment, name: "Andes Synthetic Holdings" }
          : assignment,
      ),
    });

    const { graph } = await repository.loadState({
      indexId: FIXTURE_INDEX_ID,
      versions: "all",
    });
    const slim =
      await createPostgresSymbolResolutionReader(database).readSymbolGraph();
    const symbols = [...graph.listingSymbols.map((row) => row.symbol), "NOPE"];

    expect(symbols.length).toBeGreaterThan(1);
    for (const at of [
      "2025-12-01T00:00:00.000Z",
      "2026-02-01T00:00:00.000Z",
      "2026-05-01T00:00:00.000Z",
    ]) {
      const cutoff = query({ effectiveAt: at, knownAt: at });
      for (const symbol of symbols) {
        expect(resolvePositionIdentity(slim, symbol, cutoff)).toEqual(
          resolvePositionIdentity(graph, symbol, cutoff),
        );
      }
    }
    expect(
      symbols.filter(
        (symbol) =>
          resolvePositionIdentity(slim, symbol, query()).status === "resolved",
      ).length,
    ).toBeGreaterThan(0);
  });

  it("nombra a los sujetos pedidos igual que el grafo entero, y sólo a ellos (F15-27)", async () => {
    await constitute({
      effectiveAt: LATER_EFFECTIVE_AT,
      availableAt: LATER_AVAILABLE_AT,
      assignments: FIXTURE_TICKER_ASSIGNMENTS.map((assignment) =>
        assignment.ticker === "ANDES"
          ? { ...assignment, name: "Andes Synthetic Holdings" }
          : assignment,
      ),
    });
    const { graph } = await repository.loadState({
      indexId: FIXTURE_INDEX_ID,
      versions: "all",
    });
    const symbol = graph.listingSymbols.find((row) => row.symbol === "ANDES")!;
    const listing = graph.listings.find(
      (row) => row.listingId === symbol.listingId,
    )!;
    const security = graph.securities.find(
      (row) => row.securityId === listing.securityId,
    )!;
    const subject = {
      legalEntityId: security.issuerLegalEntityId,
      listingId: listing.listingId,
    };
    const reader = createPostgresSubjectGraphReader(database);
    const slim = await reader.readSubjects([subject, subject]);
    const byStart = <T extends { validFrom: string; recordedAt: string }>(
      rows: readonly T[],
    ) =>
      [...rows].sort((left, right) =>
        `${left.validFrom}${left.recordedAt}`.localeCompare(
          `${right.validFrom}${right.recordedAt}`,
        ),
      );

    // El renombre deja una versión cerrada: las dos tienen que venir.
    expect(slim.legalEntities.length).toBeGreaterThan(1);
    expect(byStart(slim.legalEntities)).toEqual(
      byStart(
        graph.legalEntities.filter(
          (row) => row.legalEntityId === subject.legalEntityId,
        ),
      ),
    );
    expect(byStart(slim.listings)).toEqual(
      byStart(
        graph.listings.filter((row) => row.listingId === subject.listingId),
      ),
    );
    expect(byStart(slim.listingSymbols)).toEqual(
      byStart(
        graph.listingSymbols.filter(
          (row) => row.listingId === subject.listingId,
        ),
      ),
    );
    expect(slim.identifierAssignments.length).toBeGreaterThan(0);
    expect(
      slim.identifierAssignments.every(
        (row) => row.subjectId === subject.legalEntityId,
      ),
    ).toBe(true);
    expect(await reader.readSubjects([])).toEqual({
      legalEntities: [],
      listings: [],
      listingSymbols: [],
      identifierAssignments: [],
    });
  });

  it("se niega a truncar el estado cuando supera su techo", async () => {
    await constitute({});

    await expect(
      repository.loadState({ indexId: FIXTURE_INDEX_ID, limit: 1 }),
    ).rejects.toThrow(/exceeded its limit/u);
  });

  it("cierra la membresía de quien sale del índice sin borrar la fila", async () => {
    await constitute({
      effectiveAt: "2026-07-01T00:00:00.000Z",
      availableAt: "2026-06-20T00:00:00.000Z",
      claims: FIXTURE_CONSTITUENT_CLAIMS.filter(
        (claim) => claim.symbol !== "ANDES",
      ),
    });

    const memberships = await database.select().from(schema.indexMemberships);
    const closed = memberships.filter(
      (membership) => membership.validTo !== null,
    );

    expect(memberships).toHaveLength(4);
    expect(closed).toHaveLength(1);
    expect(closed[0]!.validTo?.toISOString()).toBe("2026-07-01T00:00:00.000Z");

    // Salir del índice no deslista el instrumento.
    const listings = await database
      .select()
      .from(schema.listingVersions)
      .where(eq(schema.listingVersions.securityId, closed[0]!.securityId));

    expect(listings[0]?.status).toBe("active");
    expect(listings[0]?.validTo).toBeNull();
  });

  it("PostgreSQL rechaza dos versiones vigentes del mismo emisor", async () => {
    const [existing] = await database
      .select()
      .from(schema.legalEntityVersions)
      // Una versión vigente: copiar una ya cerrada probaría el check de
      // intervalo, no la invariante de "una sola versión abierta".
      .where(isNull(schema.legalEntityVersions.validTo))
      .limit(1);

    await expectConstraintViolation(
      () =>
        database.insert(schema.legalEntityVersions).values({
          ...existing!,
          validFrom: new Date("2027-01-01T00:00:00.000Z"),
        }),
      "legal_entity_versions_open_uidx",
    );
  });

  it("PostgreSQL rechaza el mismo identificador autoritativo para dos sujetos", async () => {
    const [existing] = await database
      .select()
      .from(schema.identifierAssignments)
      .limit(1);

    await expectConstraintViolation(
      () =>
        database.insert(schema.identifierAssignments).values({
          ...existing!,
          identifierAssignmentId: randomUUID(),
          subjectId: randomUUID(),
          validFrom: new Date("2027-01-01T00:00:00.000Z"),
        }),
      "identifier_assignments_authoritative_uidx",
    );
  });

  it("PostgreSQL rechaza una versión sin hash de contenido válido", async () => {
    const [existing] = await database
      .select()
      .from(schema.indexMemberships)
      .limit(1);

    await expectConstraintViolation(
      () =>
        database.insert(schema.indexMemberships).values({
          ...existing!,
          indexMembershipId: randomUUID(),
          securityId: existing!.securityId,
          validFrom: new Date("2027-01-01T00:00:00.000Z"),
          validTo: new Date("2027-02-01T00:00:00.000Z"),
          contentHash: "no-es-un-hash",
        }),
      "index_memberships_content_hash_check",
    );
  });

  it("escribe el ADS, su programa y su razón, y el registro CEDEAR no los lee", async () => {
    const instant = "2026-05-01T00:00:00.000Z";
    const plan = planUniverseConstitution({
      indexId: "owner-followed",
      effectiveAt: instant,
      availableAt: instant,
      recordedAt: instant,
      sourceId: FIXTURE_UNIVERSE_SOURCE_ID,
      sourceDocumentId: FIXTURE_UNIVERSE_DOCUMENT,
      resolution: resolveConstituents(
        [{ symbol: "NRDC", name: "Nordic Synthetic A/S", sector: null }],
        [
          {
            cik: "9900042",
            name: "Nordic Synthetic A/S",
            ticker: "NRDC",
            exchange: "NYSE",
          },
        ],
      ),
      state: await repository.loadState({ indexId: "owner-followed" }),
      newId: () => randomUUID(),
      membershipPolicy: "additive",
      depositaryReceiptOf: () => ({
        kind: "depositary_receipt",
        depositary: JPMORGAN_ADR_DEPOSITARY,
        underlyingShareClass: "B",
        depositaryUnits: "1",
        underlyingUnits: "5",
        sourceDocumentId: "9900042-26-000001",
        quote: "Each ADS represents five class B shares",
      }),
    });
    await repository.applyConstitution(plan);

    const { graph } = await repository.loadState({
      indexId: "owner-followed",
      versions: "all",
    });
    const cutoff = query({ effectiveAt: instant, knownAt: instant });
    const issuer = plan.identifierAssignments[0]!.subjectId;
    const resolution = resolveReportingIssuer(
      graph,
      resolveIdentity(graph, { symbol: "NRDC" }, cutoff),
      cutoff,
    );

    expect(resolution.legalEntityId).toBe(issuer);
    expect(
      resolveDepositaryRatio(graph, resolution.depositaryProgramId!, cutoff),
    ).toMatchObject({ depositaryUnits: "1", underlyingUnits: "5" });
    expect(
      resolvePositionIdentity(
        await createPostgresSymbolResolutionReader(database).readSymbolGraph(),
        "NRDC",
        cutoff,
      ),
    ).toMatchObject({ status: "resolved", legalEntityId: issuer });
    expect(
      await createPostgresCedearRegistryRepository(database).loadRegistry({}),
    ).toEqual({ programs: [], ratios: [] });
  });
});
