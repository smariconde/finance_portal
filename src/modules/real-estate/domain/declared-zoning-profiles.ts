/**
 * Los perfiles edificables de la Ord. 8256/86 (`zoning-profiles-8256-1.0.0`,
 * `F15-12`), transcriptos a mano de sus gráficos como la densidad de
 * viviendas. Un perfil es el corte de lo que se puede levantar: cuánto sobre
 * la línea de edificación, desde dónde se retira el resto y hasta qué altura
 * «no superable».
 *
 * Los gráficos son PDF de la Secretaría de Desarrollo Urbano que la capa de
 * IDECOR nombra en `enlace_grafico` y guarda en su almacenamiento
 * (`ZONING_GRAPHICS_BASE`, medido el 2026-12-19: los 51 archivos responden).
 * Sólo las zonas centrales y de renovación tienen gráfico: G1, F3, H1 y las
 * otras residenciales levantan una caja (FOS, FOT y altura) y su retiro de
 * frente es «según Art. 9°», o sea el de la calle, que no está en la capa.
 *
 * Un retiro se mide desde la línea de edificación o desde el **eje de calle**
 * (A, A1, C2 y E: «a 12 m del eje»); el segundo depende del ancho de la calle,
 * que nada guardado dice, así que se nombra y no se convierte. Varias zonas
 * ofrecen dos variantes (B, C1, C2): la escalonada o la caja, a elección.
 * El plano a 45° (A, B) arranca del borde de la fachada de frente y de fondo
 * a la altura máxima; lo que entra debajo de él lo regula el Art. 16° bis.
 *
 * Las cotas de 2,70 m y 2,50 m de cada gráfico (la saliente sobre la vereda)
 * no son superficie edificable y no se transcriben.
 */
export const ZONING_PROFILES_VERSION = "zoning-profiles-8256-1.0.0";

export const ZONING_GRAPHICS_BASE =
  "https://obs-idecor-mapas-docs.obs.sa-argentina-1.myhuaweicloud.com/muni_cba/ord_8256/";

export const ZONING_PROFILES_SOURCE = {
  name: "Ord. 8256/86, gráficos de perfiles",
  publisher: "Secretaría de Desarrollo Urbano, Municipalidad de Córdoba",
  transcribedOn: "2026-12-19",
} as const;

/** Desde dónde se mide un retiro. */
export type SetbackBasis = "building_line" | "street_axis";

/** Un escalón del perfil: hasta qué altura, a partir de qué retiro. */
export type ProfileTier = {
  /** Metros desde la base del retiro; 0 es sobre la línea. */
  readonly setbackM: number;
  readonly setbackBasis: SetbackBasis;
  readonly heightM: number;
  /** Plantas totales, planta baja incluida («PB + 3» son 4). */
  readonly floors: number;
};

export type ProfileVariant = {
  /** De abajo hacia arriba: el primero va sobre la línea de edificación. */
  readonly tiers: readonly ProfileTier[];
  /**
   * El plano límite a 45°: desde el borde de la fachada de frente con la
   * altura de la línea hasta la máxima (`from_line_top`), o sobre las fachadas
   * de frente y fondo a la altura máxima (`over_facades`).
   */
  readonly plane45: "none" | "from_line_top" | "over_facades";
  /** Una torre con retiros laterales y de fondo de un quinto de su altura. */
  readonly freePerimeter?: true;
};

export type DeclaredZoningProfile = {
  /** El número del gráfico en la ordenanza. */
  readonly graphic: number;
  /** El perfil en números romanos, como lo escribe el gráfico. */
  readonly profile: string | null;
  readonly file: string;
  readonly variants: readonly ProfileVariant[];
};

const onLine = (heightM: number, floors: number): ProfileTier => ({
  setbackM: 0,
  setbackBasis: "building_line",
  heightM,
  floors,
});

const back = (
  setbackM: number,
  setbackBasis: SetbackBasis,
  heightM: number,
  floors: number,
): ProfileTier => ({ setbackM, setbackBasis, heightM, floors });

/** Por zona de la Ord. 8256 (la parte después de «8256-»). */
const PROFILES: Readonly<Record<string, DeclaredZoningProfile>> = {
  A: {
    graphic: 13,
    profile: "XX",
    file: "G13_ZonaA_PXX.pdf",
    variants: [
      {
        tiers: [onLine(10.5, 3), back(12, "street_axis", 23.5, 8)],
        plane45: "over_facades",
      },
    ],
  },
  A1: {
    graphic: 14,
    profile: "XXI",
    file: "G14_ZonaA1_PXXI.pdf",
    variants: [
      {
        tiers: [onLine(10.5, 3), back(12, "street_axis", 15, 5)],
        plane45: "none",
      },
    ],
  },
  B: {
    graphic: 15,
    profile: "XXII",
    file: "G15_ZonaB_PXXII.pdf",
    variants: [
      { tiers: [onLine(23.5, 8)], plane45: "over_facades" },
      { tiers: [onLine(38.5, 13)], plane45: "none", freePerimeter: true },
    ],
  },
  C1: {
    graphic: 16,
    profile: "XXIII",
    file: "G16_ZonaC1_PXXIII.pdf",
    variants: [
      {
        tiers: [onLine(12, 4), back(0, "building_line", 23.5, 8)],
        plane45: "from_line_top",
      },
      { tiers: [onLine(23.5, 8)], plane45: "none" },
    ],
  },
  C2: {
    graphic: 17,
    profile: "XXIV",
    file: "G17_ZonaC2_PXXIV.pdf",
    variants: [
      {
        tiers: [onLine(8, 2), back(12, "street_axis", 23.5, 8)],
        plane45: "none",
      },
      { tiers: [onLine(23.5, 8)], plane45: "none" },
    ],
  },
  C3: {
    graphic: 18,
    profile: "XXV",
    file: "G18_ZonaC3_PXXV.pdf",
    variants: [
      {
        tiers: [onLine(12, 4), back(6, "building_line", 18, 6)],
        plane45: "none",
      },
    ],
  },
  C4: {
    graphic: 19,
    profile: "XXVI",
    file: "G19_ZonaC4_PXXVI.pdf",
    variants: [{ tiers: [onLine(21, 7)], plane45: "none" }],
  },
  C5: {
    graphic: 20,
    profile: "XXVII",
    file: "G20_ZonaC5_PXXVII.pdf",
    variants: [
      {
        tiers: [onLine(15, 5), back(3, "building_line", 18, 6)],
        plane45: "none",
      },
    ],
  },
  APH1: {
    graphic: 21,
    profile: "XXVIII",
    file: "G21_ZonaAPH1_PXXVIII.pdf",
    variants: [
      {
        tiers: [onLine(12, 4), back(7, "building_line", 15, 5)],
        plane45: "none",
      },
    ],
  },
  APH2: {
    graphic: 22,
    profile: "XXIX",
    file: "G22_ZonaAPH2_PXXIX.pdf",
    variants: [{ tiers: [onLine(5.5, 2)], plane45: "none" }],
  },
  D: {
    graphic: 23,
    profile: null,
    file: "G23_ZonaD.pdf",
    variants: [
      {
        tiers: [onLine(12, 4), back(3, "building_line", 15, 5)],
        plane45: "none",
      },
    ],
  },
  E: {
    graphic: 24,
    profile: null,
    file: "G24_ZonaE.pdf",
    variants: [
      {
        tiers: [onLine(8, 2), back(12, "street_axis", 12, 4)],
        plane45: "none",
      },
    ],
  },
};

/**
 * Los gráficos de otros patrones de la capa, sin transcribir: se enlazan tal
 * cual. Un patrón con más de un gráfico (las áreas especiales de la 8057) no
 * entra, porque el gráfico depende del polígono.
 */
const OTHER_GRAPHICS: Readonly<Record<string, string>> = {
  "10006-EO": "GRAFICO_6_PERFIL_I.pdf",
  "10006-EP": "GRAFICO_7_PERFIL_II.pdf",
  "10006-EQ": "Area_Especial_Duarte_Quiros.pdf",
  "10006-ES": "GRAFICO_8_PERFIL_III.pdf",
  "10006-ET": "GRAFICO_8_PERFIL_III.pdf",
  "10006-EU": "Area_Especial_Fuerza_Aerea.pdf",
  "10006-EÑ": "Area_Especial_Duarte_Quiros.pdf",
  "10998-PA1": "PA_1_GRAFICO_13.pdf",
  "10998-PA2": "PA_2_GRAFICO_14.pdf",
  "10998-PA4": "PA_4_GRAFICO_16.pdf",
  "10998-PA5": "PA_5_GRAFICO_17.pdf",
  "10998-PA6": "PA_6_GRAFICO_18.pdf",
  "10998-PA7": "PA_7_GRAFICO_19.pdf",
  "10998-PA8": "PA_8_GRAFICO_20.pdf",
  "10998-PA9": "PA_9_GRAFICO_21.pdf",
  "10998-PA10": "PA_10_GRAFICO_22.pdf",
  "10998-PA11": "PA_11_GRAFICO_23.pdf",
  "10998-PA12": "PA_12_GRAFICO_24.pdf",
  "8057-PERFIL I": "PERFIL_I.pdf",
  "8057-PERFIL II": "PERFIL_II.pdf",
  "8057-PERFIL III": "PERFIL_III.pdf",
  "8057-PERFIL IV": "PERFIL_IV.pdf",
  "8057-PERFIL V": "PERFIL_V.pdf",
  "8057-PERFIL VI": "PERFIL_VI.pdf",
  "8057-PERFIL VII": "PERFIL_VII.pdf",
  "8057-PERFIL VIII": "PERFIL_VIII.pdf",
  "8057-PERFIL IX": "PERFIL_IX.pdf",
  "8057-PERFIL X": "PERFIL_X.pdf",
  "8057-PERFIL XXV": "PERFIL_XXV.pdf",
};

/** La zona de la 8256 de un patrón («8256-C3» → «C3»); otra ordenanza, `null`. */
function zoneOf8256(pattern: string): string | null {
  const match = /^8256-([A-Z0-9]+)$/u.exec(pattern.trim().toUpperCase());
  return match === null ? null : match[1]!;
}

export function declaredZoningProfileOf(
  pattern: string,
): DeclaredZoningProfile | null {
  const zone = zoneOf8256(pattern);
  return zone === null ? null : (PROFILES[zone] ?? null);
}

/** El PDF oficial del patrón, transcripto o no; `null` si no tiene uno solo. */
export function zoningGraphicUrlOf(pattern: string): string | null {
  const file =
    declaredZoningProfileOf(pattern)?.file ??
    OTHER_GRAPHICS[pattern.trim()] ??
    null;
  return file === null ? null : `${ZONING_GRAPHICS_BASE}${encodeURI(file)}`;
}

export const declaredZoningProfiles = (): readonly [
  string,
  DeclaredZoningProfile,
][] => Object.entries(PROFILES);
