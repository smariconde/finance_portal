/**
 * Páginas inventadas con la forma de las de la CNV y FIX SCR (`F16-06`). Ninguna
 * página real está en el repositorio.
 */
const page = (html: string) => new TextEncoder().encode(html);

export const filingId = (number: number) =>
  `00000000-0000-4000-8000-${String(number).padStart(12, "0")}`;

type IndexRow = {
  readonly number: number;
  readonly closedOn: string;
  readonly period?: string;
  readonly scope?: string;
  readonly title?: string;
};

export const syntheticCnvIndex = (cuit: string, rows: readonly IndexRow[]) =>
  page(
    `<h1>CUIT ${cuit.slice(0, 2)}-${cuit.slice(2, 10)}-${cuit.slice(10)}</h1><table>${rows
      .map(
        ({
          number,
          closedOn,
          period = "ANUAL",
          scope = "CONSOLIDADO",
          title,
        }) =>
          `<tr class="r"><td>01/01/2026</td><td class="h">10:00</td><td>${
            title ??
            `NORMA CONTABLE: NIIF - TIPO BALANCE: ${scope} - PERIODICIDAD: ${period} - FECHA CIERRE: ${closedOn} - ESTADOS CONTABLES - NIIF`
          }</td><td>${number}</td><td><a href="https://aif2.cnv.gov.ar/presentations/publicview/${filingId(number)}">Ver</a></td></tr>`,
      )
      .join("")}</table>`,
  );

/** Deuda 1.000, caja 100, EBITDA 300, operativo 240 y costos 100, en millones. */
export const SYNTHETIC_ACCOUNTS: Readonly<Record<string, string>> = {
  "1999999": "50000.00",
  "2399999": "30000.00",
  "2299999": "20000.00",
  "1122500": "100.00",
  "2322200": "200.00",
  "2312300": "800.00",
  "3019999": "240.00",
  "8000004": "300.00",
  "3021500": "-100.00",
};

export const syntheticCnvStatement = (
  number: number,
  closedOn: string,
  accounts: Readonly<Record<string, string>> = {},
  fields: Readonly<Record<string, string>> = {},
  repeated: readonly (readonly [code: string, amount: string])[] = [],
) => {
  const header = {
    FechaCierre: `${closedOn}T00:00:00`,
    NormasContablesAplicadas: "NIIF",
    UnidadMedida: "MILLONES DE $",
    ...fields,
  };
  return page(
    `<script>var presentationIdGlobal = '${number}'; var presentation ='<modeloDatos>${Object.entries(
      header,
    )
      .map(([id, value]) => `<propiedad id="${id}" t="s">${value}</propiedad>`)
      .join("")}${[
      ...Object.entries({ ...SYNTHETIC_ACCOUNTS, ...accounts }),
      ...repeated,
    ]
      .map(
        ([code, amount]) =>
          `<fila n="1"><propiedad id="Nro" t="s">${code}</propiedad><propiedad id="Rubro" t="s">Rubro</propiedad><propiedad id="Monto" t="s">${amount}</propiedad></fila>`,
      )
      .join("")}</modeloDatos>'</script>`,
  );
};

type RatingRow = {
  readonly date?: string;
  readonly term?: string;
  readonly rating?: string;
  readonly outlook?: string;
};

export const syntheticFixPage = (
  name: string,
  rows: readonly RatingRow[] = [{}],
) =>
  page(
    `<h1 class="name-entidad">${name}</h1><h2>Calificación Nacional</h2><div class="Rtable">${rows
      .map(
        ({
          date = "23-dic-26",
          term = "Largo Plazo",
          rating = "AA-(arg)",
          outlook = "Perspectiva Estable",
        }) =>
          `<div class="Rtable-row">${[
            ["Fecha", date],
            ["Plazo", term],
            ["Rating", rating],
            ["Perspectiva", outlook],
          ]
            .map(
              ([heading, value]) =>
                `<div class="Rtable-cell"><div class="Rtable-cell--heading">${heading}</div><div>${value}</div></div>`,
            )
            .join("")}</div>`,
      )
      .join("")}</div><h2>Emisiones</h2>`,
  );
