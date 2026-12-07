import type {
  NegotiationCase,
  NegotiationOutcome,
  NegotiationParty,
} from "@/modules/real-estate/domain/negotiation-log";

const usd = new Intl.NumberFormat("es-AR", { maximumFractionDigits: 0 });

export const money = (value: number) => `USD ${usd.format(value)}`;

export const CASE_LABELS: Readonly<Record<NegotiationCase, string>> = {
  livein: "Vivir",
  flip: "Flip",
  develop: "Desarrollo",
  expand: "Ampliar",
  parking: "Cochera",
};

export const OUTCOME_LABELS: Readonly<Record<NegotiationOutcome, string>> = {
  open: "Abierta",
  accepted: "Aceptada",
  rejected: "Rechazada",
  withdrawn: "Me retiré",
};

export const PARTY_LABELS: Readonly<Record<NegotiationParty, string>> = {
  owner: "Mi oferta",
  seller: "Contraoferta",
};

/**
 * Un monto como lo escribe el owner, al decimal canónico que acepta la
 * acción: «95.000» y «95.000,50» con punto de miles, «95000.5» con punto
 * decimal. `null` si no es un número positivo con hasta dos decimales.
 */
export function typedAmount(text: string): string | null {
  const compact = text.replace(/\s/gu, "");
  let canonical: string;
  if (compact.includes(",")) {
    if (!/^\d{1,3}(\.\d{3})*,\d{1,2}$|^\d+,\d{1,2}$/u.test(compact))
      return null;
    canonical = compact.replace(/\./gu, "").replace(",", ".");
  } else if (/^\d{1,3}(\.\d{3})+$/u.test(compact)) {
    canonical = compact.replace(/\./gu, "");
  } else if (/^\d+(\.\d{1,2})?$/u.test(compact)) {
    canonical = compact;
  } else return null;
  canonical = canonical.replace(/^0+(?=\d)/u, "");
  return Number(canonical) > 0 ? canonical : null;
}
