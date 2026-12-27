import { cnvFilingUrl } from "./cnv-statements";

/**
 * Los emisores que Torii sigue como deudores (`declared-issuers-1.0.0`, `F16-06`):
 * los que más operan de energía e infraestructura y los demás del panel que no son
 * una entidad financiera, medidos el 2026-12-26. Sumar uno es un cambio revisable.
 *
 * El CUIT y el número de FIX se buscaron uno por uno; nada se cruza por parecido de
 * nombre. Un banco no está: su deuda son depósitos y estas relaciones no le sirven.
 */
export const DECLARED_ISSUERS_VERSION = "declared-issuers-1.0.0";

export type IssuerGroup = {
  readonly name: string;
  readonly source: string;
  readonly url: string;
};

export type DeclaredIssuer = {
  readonly cuit: string;
  readonly name: string;
  readonly sector: string;
  /** De dónde sale el sector: la lista de FIX o la ficha de IOL. */
  readonly sectorSource: "FIX" | "IOL";
  /** Sólo si otro emisor declarado es del mismo grupo; `null` no dice «sin grupo». */
  readonly group: IssuerGroup | null;
  /** `null` si FIX no la califica. */
  readonly fix: { readonly id: string; readonly name: string } | null;
  /** Cómo la escribe IOL, además de `name`. */
  readonly aliases: readonly string[];
};

const YPF_GROUP: IssuerGroup = {
  name: "YPF",
  source: "YPF ante la CNV: 75,01 % de los votos de YPF Luz al 30/09/2026",
  url: cnvFilingUrl("8ae55bfa-e960-4524-9fce-0d43902394db"),
};
const CRESUD_GROUP: IssuerGroup = {
  name: "Cresud",
  source: "Resultados de Cresud al 30/06/2026: consolida a IRSA",
  url: "https://finviz.com/news/389703/cresud-sacif-y-a-announces-its-results-for-the-fiscal-year-2026-ended-june-30-2026",
};
const MSU_GROUP: IssuerGroup = {
  name: "MSU",
  source: "EconoJournal, 27/01/2026",
  url: "https://econojournal.com.ar/renovables-te/fix-mejora-la-calificacion-crediticia-de-msu-energy-y-msu-green-energy-tras-sumar-a-el-chocon-a-su-portfolio/",
};

const issuer = (
  cuit: string,
  name: string,
  fix: readonly [id: string, name: string] | null,
  rest: Partial<
    Pick<DeclaredIssuer, "sector" | "sectorSource" | "group" | "aliases">
  > = {},
): DeclaredIssuer => ({
  cuit,
  name,
  sector: "Energía",
  sectorSource: fix === null ? "IOL" : "FIX",
  group: null,
  aliases: [],
  ...rest,
  fix: fix === null ? null : { id: fix[0], name: fix[1] },
});

export const DECLARED_ISSUERS: readonly DeclaredIssuer[] = [
  issuer("30546689979", "YPF S.A.", ["644", "YPF S.A."], { group: YPF_GROUP }),
  issuer(
    "33515950899",
    "Vista Energy Argentina S.A.U.",
    ["3823", "Vista Energy Argentina S.A.U."],
    { aliases: ["Vista Energy S.A.U."] },
  ),
  issuer(
    "30639453738",
    "Telecom Argentina S.A.",
    ["619", "Telecom Argentina S.A."],
    { sector: "Telecomunicaciones" },
  ),
  issuer("33650305499", "Central Puerto S.A.", ["168", "Central Puerto S.A."]),
  issuer(
    "30525322749",
    "IRSA Inversiones y Representaciones S.A.",
    ["1746", "IRSA Inversiones y Representaciones S.A."],
    { sector: "Inmobiliario", group: CRESUD_GROUP },
  ),
  issuer("30655116202", "Edenor S.A.", ["234", "Edenor S.A."]),
  issuer("30592665472", "Tecpetrol S.A.", ["2049", "Tecpetrol S.A."], {
    aliases: ["Tecpetrol"],
  }),
  issuer("30526552659", "Pampa Energía S.A.", ["1754", "Pampa Energia S.A."]),
  issuer("30678224010", "Pluspetrol S.A.", ["4393", "Pluspetrol S.A."]),
  issuer("30657862068", "Transportadora de Gas del Sur S.A.", null, {
    aliases: ["Transportadora de Gas del Sur S.A. (TGS)"],
  }),
  issuer(
    "30509300700",
    "Cresud S.A.C.I.F. y A.",
    ["218", "Cresud S.A.C.I.F. y A."],
    { sector: "Inmobiliario", group: CRESUD_GROUP },
  ),
  issuer(
    "30654424698",
    "Pecom Servicios Energía S.A.U.",
    ["4607", "PECOM Servicios Energía SAU"],
    { aliases: ["Pecom Servicios Energía S.A."] },
  ),
  issuer(
    "30695542476",
    "Pan American Energy S.L., Sucursal Argentina",
    ["537", "Pan American Energy S.L. - Sucursal Argentina (PAME)"],
    { aliases: ["Pan American Energy", "Pan American Energy S.L."] },
  ),
  issuer("30714378402", "MSU Energy S.A.", ["1830", "MSU Energy S.A."], {
    group: MSU_GROUP,
  }),
  issuer(
    "30714155128",
    "MSU Green Energy S.A.U.",
    ["4487", "MSU Green Energy S.A."],
    // FIX la lista como «Empresas», que no es un sector.
    { sectorSource: "IOL", group: MSU_GROUP },
  ),
  issuer(
    "30500530851",
    "Loma Negra C.I.A.S.A.",
    ["3940", "Loma Negra C.I.A.S.A."],
    { sector: "Construcción" },
  ),
  issuer("30502793175", "Arcor S.A.I.C.", ["35", "Arcor S.A.I.C."], {
    sector: "Alimentos y bebidas",
  }),
  issuer("30665234114", "Genneia S.A.", null),
  issuer(
    "30714128309",
    "YPF Energía Eléctrica S.A.",
    ["3965", "YPF Energía Eléctrica S.A."],
    { group: YPF_GROUP },
  ),
  issuer("30657863056", "Transportadora de Gas del Norte S.A.", [
    "636",
    "Transportadora de Gas del Norte S.A. (TGN)",
  ]),
  issuer("30696139888", "Compañía Mega S.A.", ["4297", "Compañía Mega S.A."]),
  issuer("30629827060", "Capex S.A.", ["158", "CAPEX S.A."]),
  issuer(
    "30506733932",
    "Compañía General de Combustibles S.A.",
    ["2032", "Compañía General de Combustibles S.A. - (CGC)"],
    { aliases: ["Compañía General de Combustibles"] },
  ),
  issuer(
    "30696170580",
    "Aeropuertos Argentina 2000 S.A.",
    ["954", "Aeropuertos Argentina 2000"],
    { sector: "Infraestructura", sectorSource: "IOL" },
  ),
  issuer(
    "30682434720",
    "Generación Mediterránea S.A.",
    ["397", "Generación Mediterránea S.A."],
    { aliases: ["Generación Mediterránea S.A. (Grupo Albanesi)"] },
  ),
];

/** Mayúsculas, tildes, puntos y espacios no distinguen a dos empresas; una palabra, sí. */
const spelling = (name: string) =>
  name
    .normalize("NFD")
    .replace(/[\u0300-\u036f.,]/gu, "")
    .replace(/\s+/gu, " ")
    .trim()
    .toLowerCase();

const BY_NAME = new Map(
  DECLARED_ISSUERS.flatMap((row) =>
    [row.name, ...row.aliases].map((name) => [spelling(name), row] as const),
  ),
);

/** El emisor declarado con ese nombre de IOL, o `null`. */
export const declaredIssuerOf = (name: string | null): DeclaredIssuer | null =>
  name === null ? null : (BY_NAME.get(spelling(name)) ?? null);
