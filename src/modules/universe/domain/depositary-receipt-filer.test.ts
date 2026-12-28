import { describe, expect, it } from "vitest";

import { createGraphIdentityResolver } from "@/modules/identity/application/identity-resolver";
import {
  resolveDepositaryRatio,
  resolveIdentity,
  resolveReportingIssuer,
} from "@/modules/identity/domain/resolve-identity";
import { pointInTimeQuerySchema } from "@/modules/temporal/domain/point-in-time-query";
import { resolvePositionIdentity } from "@/modules/trading/domain/position-context";

import { createInMemoryUniverseRepository } from "../infrastructure/in-memory-universe-repository";
import {
  DECLARED_FOREIGN_FILERS,
  declaredDepositaryReceipt,
  JPMORGAN_ADR_DEPOSITARY,
  type ListedDepositaryReceipt,
} from "./declared-foreign-filers";
import { planUniverseConstitution } from "./plan-universe-constitution";
import { resolveConstituents } from "./resolve-constituents";

const INDEX = "owner-followed";
const DAY_ONE = "2026-12-01T12:00:00.000Z";
const DAY_TWO = "2026-12-02T12:00:00.000Z";
const RECEIPT: ListedDepositaryReceipt = {
  kind: "depositary_receipt",
  depositary: JPMORGAN_ADR_DEPOSITARY,
  underlyingShareClass: "B",
  depositaryUnits: "1",
  underlyingUnits: "5",
  sourceDocumentId: "0000000042-26-000001",
  quote: "Each ADS represents five deposited class B shares",
};

let counter = 0;
const newId = () => {
  counter += 1;
  return `0a1b7c40-3f21-4d8e-9a01-${String(counter).padStart(12, "0")}`;
};

function at(instant: string) {
  return pointInTimeQuerySchema.parse({
    effectiveAt: instant,
    knownAt: instant,
    revisionPolicy: "as_known",
    sourcePolicyVersion: "source-policy-1.0.0",
  });
}

async function constitute(
  repository: ReturnType<typeof createInMemoryUniverseRepository>,
  company: { cik: string; name: string; ticker: string },
  instant: string,
) {
  const plan = planUniverseConstitution({
    indexId: INDEX,
    effectiveAt: instant,
    availableAt: instant,
    recordedAt: instant,
    sourceId: "sec-edgar",
    sourceDocumentId: "synthetic",
    resolution: resolveConstituents(
      [{ symbol: company.ticker, name: company.name, sector: null }],
      [{ ...company, exchange: "NYSE" }],
    ),
    state: await repository.loadState({ indexId: INDEX }),
    newId,
    membershipPolicy: "additive",
    depositaryReceiptOf: () => RECEIPT,
  });
  await repository.applyConstitution(plan);
  return plan;
}

const NORDIC = { cik: "42", name: "Nordic Synthetic A/S", ticker: "NRDC" };

describe("un emisor que cotiza por un ADS (F6-58)", () => {
  it("separa el recibo del depositario de la acción del emisor", async () => {
    const repository = createInMemoryUniverseRepository();
    const plan = await constitute(repository, NORDIC, DAY_ONE);

    expect(plan.rejections).toEqual([]);
    const receipt = plan.securities.find(
      (row) => row.securityType === "depositary_receipt",
    )!;
    const share = plan.securities.find(
      (row) => row.securityType === "common_equity",
    )!;
    const issuer = plan.legalEntities.find(
      (row) => row.legalName === NORDIC.name,
    )!;
    expect(receipt.issuerLegalEntityId).toBe(
      JPMORGAN_ADR_DEPOSITARY.legalEntityId,
    );
    expect(share).toMatchObject({
      issuerLegalEntityId: issuer.legalEntityId,
      shareClass: "B",
    });
    // Cotiza el recibo; la acción no tiene un listing que nadie observó.
    expect(plan.listings.map((row) => row.securityId)).toEqual([
      receipt.securityId,
    ]);
    expect(plan.memberships.map((row) => row.securityId)).toEqual([
      receipt.securityId,
    ]);
    expect(plan.depositaryPrograms).toMatchObject([
      {
        programType: "adr",
        depositarySecurityId: receipt.securityId,
        underlyingSecurityId: share.securityId,
        sourceDocumentId: RECEIPT.sourceDocumentId,
      },
    ]);
  });

  it("llega del ticker al emisor de los estados y conserva el recibo", async () => {
    const repository = createInMemoryUniverseRepository();
    const plan = await constitute(repository, NORDIC, DAY_ONE);
    const { graph } = await repository.loadState({
      indexId: INDEX,
      versions: "all",
    });
    const query = at(DAY_TWO);
    const raw = resolveIdentity(graph, { symbol: "NRDC" }, query);
    const issuer = plan.identifierAssignments[0]!.subjectId;

    // La regla de identidad no cambia: el emisor del ADS es el depositario.
    expect(raw.legalEntityId).toBe(JPMORGAN_ADR_DEPOSITARY.legalEntityId);
    const reporting = resolveReportingIssuer(graph, raw, query);
    expect(reporting).toMatchObject({
      legalEntityId: issuer,
      securityId: raw.securityId,
      listingId: raw.listingId,
      resolutionRuleVersion: "reporting-issuer-1.0.0",
    });
    expect(
      resolveDepositaryRatio(graph, reporting.depositaryProgramId!, query),
    ).toMatchObject({ depositaryUnits: "1", underlyingUnits: "5" });
    await expect(
      createGraphIdentityResolver(() => graph).resolve(
        { symbol: "NRDC" },
        query,
      ),
    ).resolves.toMatchObject({ legalEntityId: issuer });
    expect(resolvePositionIdentity(graph, "NRDC", query)).toEqual({
      status: "resolved",
      securityId: raw.securityId,
      legalEntityId: issuer,
    });
  });

  it("repetida no abre nada, y un segundo ADS no duplica al depositario", async () => {
    const repository = createInMemoryUniverseRepository();
    await constitute(repository, NORDIC, DAY_ONE);
    const again = await constitute(repository, NORDIC, DAY_TWO);

    expect(again.rejections).toEqual([]);
    expect(again.securities).toEqual([]);
    expect(again.depositaryPrograms).toEqual([]);

    const other = await constitute(
      repository,
      { cik: "43", name: "Other Synthetic A/S", ticker: "OTHR" },
      DAY_TWO,
    );
    expect(other.rejections).toEqual([]);
    expect(other.legalEntities.map((row) => row.legalName)).toEqual([
      "Other Synthetic A/S",
    ]);
    expect(other.depositaryPrograms).toHaveLength(1);
  });

  it("declara a Novo Nordisk en coronas y a Spotify sin recibo", () => {
    expect(declaredDepositaryReceipt("0000353278")).toMatchObject({
      underlyingShareClass: "B",
      depositaryUnits: "1",
      underlyingUnits: "1",
    });
    expect(declaredDepositaryReceipt("0001639920")).toBeNull();
    expect(declaredDepositaryReceipt("0000000042")).toBeNull();
    expect(
      DECLARED_FOREIGN_FILERS.map((item) => item.reportingCurrency),
    ).toEqual(["EUR", "DKK", "EUR"]);
  });
});
