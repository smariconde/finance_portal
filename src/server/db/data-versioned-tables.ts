/**
 * Las tablas cuya versión de datos lleva `data_versions` (`F10-10`,
 * [ADR 0090](../../../docs/architecture/adr/0090-database-transfer-budget.md)):
 * las que las superficies releen enteras en cada render. Cada una tiene un
 * trigger `<tabla>_data_version` creado por migración; una prueba de
 * integración exige que esta lista y los triggers de la base coincidan.
 * Sumar una tabla es una migración nueva con su trigger.
 */
export const DATA_VERSIONED_TABLES = [
  // Precios (`/sectores`, valuación).
  "security_prices",
  "benchmark_prices",
  "price_events",
  // Argentina (`/argentina`).
  "adr_pair_closes",
  "macro_series_definitions",
  "macro_series_observations",
  "argentina_indicator_definitions",
  "argentina_indicator_observations",
  // Valuación (contexto de pares y lista).
  "valuation_runs",
  // Inmuebles (cada página de `/inmuebles` y las directivas del barrido).
  "re_listings",
  "re_listing_revisions",
  "re_listing_photo_fingerprints",
  "re_listing_match_decisions",
  "re_listing_exclusions",
  "re_listing_locations",
  "re_address_geocodes",
  "re_point_parcel_lookups",
  "re_point_land_value_lookups",
  "re_zoning_queries",
  "re_geo_layer_releases",
  "re_geo_layer_features",
  "re_portfolio",
  "re_negotiation",
  "re_theses",
  // La evaluación de inmuebles (`F15-03`, migración `0083`): lo que leen la
  // lista, el mapa, el barrido y el MCP, y los números del owner que la mueven.
  "re_evaluation_runs",
  "re_unit_evaluations",
  "re_deal_settings",
  // Grafo de identidad y clasificaciones (`F10-13`, migración `0072`): cada
  // matriz sectorial y cada sondeo de su descarga lo leían entero (~2 MB).
  "legal_entity_versions",
  "security_versions",
  "listing_versions",
  "listing_symbols",
  "identifier_assignments",
  "index_memberships",
  "depositary_program_versions",
  "depositary_ratios",
  "classification_assignments",
  // Calendario (`F10-14`, migración `0073`): Inicio, `/cuenta`, `/plan` y
  // `/calendario` leían las revisiones de earnings en cada render.
  "calendar_event_revisions",
] as const;

export type DataVersionedTable = (typeof DATA_VERSIONED_TABLES)[number];
