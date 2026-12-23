/**
 * Los parsers de Schwab leen con las piezas comunes a las cuentas de broker
 * (`account-security/domain/exact-response.ts`, ADR 0093); acá quedan sus nombres.
 */
export {
  exactDecimalSchema,
  exactIntegerSchema,
  failure,
  issuePath,
  readExactJson,
  type AccountParseFailure as SchwabParseFailure,
  type AccountParseResult as SchwabParseResult,
} from "@/modules/account-security/domain/exact-response";
