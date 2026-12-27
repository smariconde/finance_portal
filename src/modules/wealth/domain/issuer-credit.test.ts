import { describe, expect, it } from "vitest";

import type { AccountParseResult } from "@/modules/account-security/domain/exact-response";
import {
  filingId,
  syntheticCnvIndex,
  syntheticCnvStatement,
  syntheticFixPage,
} from "@/modules/wealth/infrastructure/synthetic-issuer-pages";

import {
  filingsToKeep,
  parseCnvIndex,
  parseCnvStatement,
  type CnvFiling,
  type CnvStatement,
} from "./cnv-statements";
import { DECLARED_ISSUERS, declaredIssuerOf } from "./declared-issuers";
import { parseFixRating, ratingExpired } from "./fix-rating";
import { creditHistory, creditPoint } from "./issuer-credit";

const CUIT = "30546689979";
const filing = (
  number: number,
  closedOn: string,
  annual = true,
): CnvFiling => ({
  id: filingId(number),
  number,
  closedOn,
  scope: "consolidated",
  annual,
});
const parsed = (
  accounts: Readonly<Record<string, string>> = {},
  fields: Readonly<Record<string, string>> = {},
) =>
  parseCnvStatement(
    syntheticCnvStatement(7, "2025-12-31", accounts, fields),
    filing(7, "2025-12-31"),
  );
const statement = (accounts?: Readonly<Record<string, string>>) => {
  const result = parsed(accounts);
  if (!result.ok) throw new Error(result.code);
  return result.value;
};
const codeOf = (result: AccountParseResult<unknown>) =>
  result.ok
    ? null
    : [result.code, result.path].filter((part) => part !== null).join(":");

describe("cnv index", () => {
  const index = (rows: Parameters<typeof syntheticCnvIndex>[1]) =>
    parseCnvIndex(syntheticCnvIndex(CUIT, rows), CUIT);

  it("reads the statements, skips other filings and counts impossible dates", () => {
    expect(
      index([
        { number: 1, closedOn: "2025-12-31" },
        { number: 2, closedOn: "2026-09-30", period: "TRIMESTRAL" },
        { number: 3, closedOn: "2026-11-12", period: "TRIMESTRAL" },
        { number: 4, closedOn: "2026-02-30" },
        { number: 5, closedOn: "", title: "HECHO RELEVANTE" },
      ]),
    ).toEqual({
      ok: true,
      value: {
        filings: [filing(1, "2025-12-31"), filing(2, "2026-09-30", false)],
        misdated: 2,
      },
    });
  });

  it("refuses another company and an index whose titles changed", () => {
    expect(
      codeOf(parseCnvIndex(syntheticCnvIndex(CUIT, []), "30500000009")),
    ).toBe("other_issuer");
    expect(
      codeOf(
        index([
          {
            number: 1,
            closedOn: "2025-12-31",
            title: "Balance - ESTADOS CONTABLES - NIIF",
          },
        ]),
      ),
    ).toBe("schema_changed:titles");
  });

  it("keeps five years and the later quarter, the latest filing of each, in one scope", () => {
    const years = [2019, 2020, 2021, 2022, 2023, 2024, 2025].map((year, at) =>
      filing(at + 1, `${year}-12-31`),
    );
    const kept = filingsToKeep([
      ...years,
      filing(20, "2025-12-31"),
      { ...filing(21, "2025-12-31"), scope: "individual" },
      filing(22, "2026-06-30", false),
      filing(23, "2026-09-30", false),
      { ...filing(24, "2026-09-30", false), scope: "individual" },
    ]);
    expect(kept.map(({ number }) => number)).toEqual([23, 20, 6, 5, 4, 3]);
    // Un trimestre anterior al último ejercicio no agrega nada.
    expect(
      filingsToKeep([
        filing(1, "2025-12-31"),
        filing(2, "2025-09-30", false),
      ]).map(({ number }) => number),
    ).toEqual([1]);
    expect(filingsToKeep([filing(2, "2025-09-30", false)])).toEqual([]);
  });
});

describe("cnv statement", () => {
  it("reads the accounts, with costs in positive", () => {
    expect(parsed()).toEqual({
      ok: true,
      value: {
        ...filing(7, "2025-12-31"),
        unit: 1_000_000,
        assets: "50000.00",
        equity: "20000.00",
        cash: "100.00",
        debtShort: "200.00",
        debtLong: "800.00",
        operatingResult: "240.00",
        ebitda: "300.00",
        financialCosts: "100.00",
      },
    });
  });

  it("reads dotted numbers, negatives in parentheses and an empty account", () => {
    expect(
      statement({
        "1999999": "5.000.000.000",
        "2399999": "3.000.000.000",
        "2299999": "2.000.000.000",
        "3021500": "(1.500.000)",
        "1122500": "-",
        "2322200": "20.000.000",
        "2312300": "80.000.000",
        "3019999": "3.000.000",
        "8000004": "4.000.000",
      }),
    ).toMatchObject({
      assets: "5000000000.00",
      financialCosts: "1500000.00",
      cash: null,
    });
  });

  it("is not confused by another account written with dots", () => {
    expect(statement({ "3240000": "1.234.567" }).assets).toBe("50000.00");
  });

  it("drops an EBITDA below the operating result and a unit that cannot be", () => {
    expect(statement({ "8000004": "239.00" }).ebitda).toBeNull();
    const small = parsed({}, { UnidadMedida: "$" });
    expect(small.ok && small.value.unit).toBeNull();
  });

  it.each([
    ["does_not_balance", { "2399999": "30003.00" }, {}],
    ["totals_missing", { "2299999": "-" }, {}],
    ["schema_changed:account_1122500", { "1122500": "1.234" }, {}],
    ["schema_changed:unit", {}, { UnidadMedida: "USD" }],
    ["schema_changed:standard", {}, { NormasContablesAplicadas: "RT" }],
    ["closing_date_differs", {}, { FechaCierre: "2025-11-12" }],
  ])("refuses it as %s", (code, accounts, fields) => {
    expect(
      codeOf(
        parsed(
          accounts as Record<string, string>,
          fields as Record<string, string>,
        ),
      ),
    ).toBe(code);
  });

  it("reads a grid loaded twice only when the accounts it uses agree", () => {
    const read = (repeated: Parameters<typeof syntheticCnvStatement>[4]) =>
      codeOf(
        parseCnvStatement(
          syntheticCnvStatement(
            7,
            "2025-12-31",
            { "3240000": "418713612.00" },
            {},
            repeated,
          ),
          filing(7, "2025-12-31"),
        ),
      );
    expect(
      read([
        ["1122500", "100.00"],
        ["3240000", "-189175.00"],
      ]),
    ).toBeNull();
    expect(read([["1122500", " -"]])).toBeNull();
    expect(read([["1122500", "101.00"]])).toBe(
      "schema_changed:account_1122500",
    );
  });

  it("drops an EBITDA declared twice with two values, not the statement", () => {
    const result = parseCnvStatement(
      syntheticCnvStatement(7, "2025-12-31", {}, {}, [["8000004", "310.00"]]),
      filing(7, "2025-12-31"),
    );
    expect(result).toMatchObject({
      ok: true,
      value: { ebitda: null, operatingResult: "240.00" },
    });
  });

  it("refuses the page of another filing", () => {
    expect(
      codeOf(
        parseCnvStatement(
          syntheticCnvStatement(8, "2025-12-31"),
          filing(7, "2025-12-31"),
        ),
      ),
    ).toBe("other_filing");
  });
});

describe("issuer credit", () => {
  it("computes each ratio from one statement", () => {
    // (200 + 800 − 100) / 300; 240 / 100; 200 / 1.000; 100 / 200.
    expect(creditPoint(statement(), null)).toEqual({
      closedOn: "2025-12-31",
      filingId: filingId(7),
      months: 12,
      netDebtArs: "900000000",
      leverage: { value: "3.00", gap: null },
      coverage: { value: "2.40", gap: null },
      dueWithinYear: { value: "20.00", gap: null },
      cashOverDue: { value: "0.50", gap: null },
    });
  });

  it("brings a quarter to a year, never adding statements, newest first", () => {
    const interim: CnvStatement = {
      ...statement(),
      closedOn: "2026-09-30",
      annual: false,
      ebitda: "270.00",
    };
    const [latest, year] = creditHistory([statement(), interim]);
    // 270 en nueve meses son 360 al año: 900 / 360.
    expect(latest).toMatchObject({
      months: 9,
      leverage: { value: "2.50" },
      coverage: { value: "2.40" },
    });
    expect(year!.months).toBe(12);
    // Falta el último ejercicio: el cierre anterior dice lo mismo.
    expect(
      creditHistory([interim, { ...statement(), closedOn: "2024-12-31" }])[0]!
        .months,
    ).toBe(9);
    expect(creditHistory([interim])[0]!.leverage.gap).toBe("period_unknown");
  });

  it("names what cannot be computed, never as zero", () => {
    const of = (accounts: Record<string, string>) =>
      creditPoint(statement(accounts), null);
    expect(of({ "8000004": "-5.00", "3019999": "-9.00" }).leverage).toEqual({
      value: null,
      gap: "negative_result",
    });
    expect(of({ "8000004": "-" }).leverage.gap).toBe("not_reported");
    expect(of({ "3021500": "0" }).coverage.gap).toBe("no_costs");
    expect(of({ "3021500": "-" }).coverage.gap).toBe("not_reported");
    expect(of({ "2322200": "-" })).toMatchObject({
      netDebtArs: null,
      leverage: { gap: "not_reported" },
      dueWithinYear: { gap: "not_reported" },
      cashOverDue: { gap: "not_reported" },
    });
    expect(of({ "2322200": "0", "2312300": "0" })).toMatchObject({
      leverage: { gap: "no_debt" },
      dueWithinYear: { gap: "no_debt" },
    });
    // Más caja que deuda queda negativo; un resultado negativo no cubre nada.
    expect(of({ "1122500": "1600.00" }).leverage.value).toBe("-2.00");
    expect(of({ "3019999": "-50.00" }).coverage.value).toBe("-0.50");
  });
});

describe("fix rating", () => {
  const read = (rows?: Parameters<typeof syntheticFixPage>[1]) =>
    parseFixRating(syntheticFixPage("Emisor S.A.", rows), "Emisor S.A.");

  it("reads the long-term rating with its date", () => {
    expect(
      read([
        { term: "Corto Plazo", rating: "A1+(arg)" },
        { date: "16-sept-26", rating: "BB-(arg)", outlook: "" },
      ]),
    ).toEqual({
      ok: true,
      value: { on: "2026-09-16", rating: "BB-(arg)", outlook: null },
    });
    expect(read([])).toEqual({ ok: true, value: null });
  });

  it("refuses another company, another format and two ratings", () => {
    expect(
      codeOf(parseFixRating(syntheticFixPage("MSU S.A."), "MSU Energy S.A.")),
    ).toBe("other_issuer");
    expect(codeOf(read([{ date: "31-feb-26" }]))).toBe("schema_changed:date");
    expect(codeOf(read([{ rating: "Buena" }]))).toBe("schema_changed:rating");
    expect(codeOf(read([{}, {}]))).toBe("schema_changed:repeated");
  });

  it("expires after a year", () => {
    const rating = { on: "2025-12-26", rating: "AA(arg)", outlook: null };
    expect(ratingExpired(rating, "2026-12-26")).toBe(false);
    expect(ratingExpired(rating, "2026-12-27")).toBe(true);
  });
});

describe("declared issuers", () => {
  it("has valid, unrepeated tax ids and names", () => {
    for (const { cuit } of DECLARED_ISSUERS) {
      const digits = [...cuit].map(Number);
      const sum = [5, 4, 3, 2, 7, 6, 5, 4, 3, 2].reduce(
        (total, weight, at) => total + weight * digits[at]!,
        0,
      );
      expect((11 - (sum % 11)) % 11, cuit).toBe(digits[10]);
    }
    const names = DECLARED_ISSUERS.flatMap((row) => [row.name, ...row.aliases]);
    for (const row of DECLARED_ISSUERS) {
      expect(declaredIssuerOf(row.name)).toBe(row);
    }
    expect(new Set(names).size).toBe(names.length);
    expect(new Set(DECLARED_ISSUERS.map(({ cuit }) => cuit)).size).toBe(25);
  });

  it("matches spelling, never a similar name", () => {
    expect(declaredIssuerOf("PAMPA ENERGIA SA")?.cuit).toBe("30526552659");
    expect(declaredIssuerOf("MSU S.A.")).toBeNull();
    expect(declaredIssuerOf(null)).toBeNull();
  });

  it("names a group only when another declared issuer shares it", () => {
    for (const { group } of DECLARED_ISSUERS) {
      if (group === null) continue;
      expect(group.url).toMatch(/^https:\/\//u);
      expect(
        DECLARED_ISSUERS.filter((row) => row.group?.name === group.name).length,
      ).toBeGreaterThan(1);
    }
  });
});
