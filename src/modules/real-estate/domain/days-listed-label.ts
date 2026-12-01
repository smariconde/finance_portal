/**
 * Los días publicados como se leen (`listing-age-1.0.0`): «≥ N» cuando el
 * alta no tiene cota inferior —un aviso de antes del barrido—, «N» cuando
 * las dos cotas coinciden y «N–M» cuando el alta cae entre dos días barridos.
 */
export function daysListedLabel(days: {
  readonly daysListed: number;
  readonly daysListedAtMost: number | null;
}): string {
  if (days.daysListedAtMost === null) return `≥ ${days.daysListed}`;
  if (days.daysListedAtMost <= days.daysListed) return `${days.daysListed}`;
  return `${days.daysListed}–${days.daysListedAtMost}`;
}
