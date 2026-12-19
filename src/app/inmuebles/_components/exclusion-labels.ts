import {
  OTHER_LOCALITIES,
  type NotPropertyReason,
} from "@/modules/real-estate/domain/sale-object";

/** Qué cree la regla que se vende en realidad (`F13-26`). */
export const EXCLUSION_REASON_LABELS: Readonly<
  Record<NotPropertyReason, string>
> = {
  business_goodwill: "Fondo de comercio",
  partial_price: "Plan o precio parcial",
  rights_transfer: "Cesión de derechos",
  bare_ownership: "Nuda propiedad",
  fractional_share: "Cuota parte",
  other_locality: "Otra localidad",
};

/** La frase de `sale-object-1.0.0` que disparó la propuesta. */
export const SALE_OBJECT_PHRASE_LABELS: Readonly<Record<string, string>> = {
  fondo_de_comercio: "«fondo de comercio»",
  valor_llave: "«valor llave»",
  venta_de_negocio: "«venta de negocio»",
  negocio_funcionando: "«negocio funcionando»",
  cuotas_restantes: "cuotas por pagar",
  plan_de_ahorro: "«plan de ahorro»",
  cuotas_pagas: "«cuotas pagas»",
  cesion: "«cesión»",
  venta_de_derechos: "«venta de derechos»",
  nuda_propiedad: "«nuda propiedad»",
  usufructo: "«usufructo»",
  cuota_parte: "«cuota parte»",
  indiviso: "«indiviso»",
  // `sale-object-1.1.0`: la localidad que nombra el título.
  ...Object.fromEntries(
    Object.entries(OTHER_LOCALITIES).map(([phrase, name]) => [
      phrase,
      `«${name}»`,
    ]),
  ),
};
