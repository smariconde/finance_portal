import {
  buildZip,
  workbookParts,
  type CellFixture,
} from "@/modules/reference-data/infrastructure/fixture-xlsx";

/** La planilla de CAFCI con la forma medida el 2026-12-26 y fondos inventados. */
type Cells = Readonly<Record<string, string>>;

const indexOf = (column: string) =>
  [...column].reduce((sum, c) => sum * 26 + c.charCodeAt(0) - 64, 0) - 1;
const rowOf = (cells: Cells): CellFixture[] => {
  const row: CellFixture[] = Array.from({ length: 47 }, () => ({ inline: "" }));
  for (const [column, value] of Object.entries(cells)) {
    row[indexOf(column)] = { inline: value };
  }
  return row;
};

export const cafciHeader: Cells = {
  A: "Fondo",
  E: "Fecha",
  F: "Valor (mil cuotapartes)",
  J: "Variacion cuotaparte %",
  T: "Calificación",
  U: "Código CAFCI",
  AD: "Comision Ingreso",
  AE: "Honorarios Adm. SG",
  AF: "Honorarios Adm. SD",
  AG: "Gastos Ord Gestion",
  AH: "Comision Rescate",
  AK: "Moneda Fondo",
  AL: "Plazo Liq.",
  AR: "Mínimo de Inversión",
};

export const cafciFund = (code: string, overrides: Cells = {}): Cells => ({
  A: `Fondo ${code} - Clase A`,
  E: "24/12/26",
  F: "20063.870",
  J: "1.346",
  T: "AAf.ar",
  U: code,
  AD: "0.0000",
  AE: "2.8200",
  AF: "0.1210",
  AG: "0.0200",
  AH: "0.0000",
  AK: "ARS",
  AL: "0",
  AR: "1.0000",
  ...overrides,
});

export function syntheticCafciSheet(
  sections: Readonly<Record<string, readonly Cells[]>>,
  header: Cells = cafciHeader,
): Uint8Array {
  const parts = workbookParts([
    {
      name: "Sheet 1",
      rows: [
        [{ inline: "CAMARA ARGENTINA DE FONDOS COMUNES DE INVERSION" }],
        rowOf(header),
        rowOf({ F: "Actual", G: "23/12/26", J: "30/11/26" }),
        ...Object.entries(sections).flatMap(([section, funds]) => [
          [{ inline: section }],
          ...funds.map(rowOf),
        ]),
      ],
    },
  ]);
  return buildZip([...parts].map(([name, data]) => ({ name, data })));
}
