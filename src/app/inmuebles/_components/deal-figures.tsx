import { InfoTip } from "@/app/_components/info-tip";
import { StatTile } from "@/app/_components/stat-tile";
import { cn } from "@/lib/utils";
import type { IndexBestUse } from "@/modules/real-estate/domain/best-use";
import {
  annualReturn,
  baseFigures,
  dealFigures,
  returnOnInvested,
  type DealFigures,
} from "@/modules/real-estate/domain/deal-figures";
import type { DealKind } from "@/modules/real-estate/domain/deal-kinds";
import type { DealLedger } from "@/modules/real-estate/domain/deal-ledger";

/**
 * Capital, ganancia, ROI y plazo de un negocio (`F15-18`), en el escenario que
 * decide el veredicto: un renglón en la tarjeta y cuatro cifras en la ficha.
 */

const integer = new Intl.NumberFormat("es-AR", { maximumFractionDigits: 0 });
const oneDecimal = new Intl.NumberFormat("es-AR", { maximumFractionDigits: 1 });
const money = (value: number) => `USD ${integer.format(Math.abs(value))}`;
const signedMoney = (value: number) =>
  `${value > 0 ? "+" : value < 0 ? "−" : ""}${money(value)}`;
const percent = (fraction: number | null) =>
  fraction === null
    ? "—"
    : `${fraction < 0 ? "−" : ""}${oneDecimal.format(Math.abs(fraction) * 100)} %`;

/** Verde o rojo sólo con el signo escrito al lado: nunca el color solo. */
const toneOf = (value: number) =>
  value > 0 ? "text-positive" : value < 0 ? "text-negative" : "";

/** Las cifras de un negocio entre las opciones de una casa, si se guardaron. */
export function figuresOf(
  use: {
    readonly options: readonly (IndexBestUse["options"][number] & {
      readonly figures?: DealFigures;
    })[];
  },
  kind: DealKind,
): DealFigures | null {
  return use.options.find((option) => option.kind === kind)?.figures ?? null;
}

function partsOf(figures: DealFigures): {
  readonly gain: string;
  readonly roi: string;
  readonly capital: string;
} {
  const roi = `ROI ${percent(returnOnInvested(figures))}`;
  const capital = `capital ${money(figures.investedUsd)}`;
  return "profitUsd" in figures
    ? {
        gain: `${figures.profitUsd < 0 ? "Perdés" : "Ganás"} ${money(figures.profitUsd)}`,
        roi: `${roi} en ${figures.months} meses`,
        capital,
      }
    : { gain: `Quedan ${money(figures.netYearUsd)} por año`, roi, capital };
}

/** «Ganás USD 23.400 · ROI 14 % en 6 meses · capital USD 167.000». */
export function figuresText(figures: DealFigures): string {
  const { gain, roi, capital } = partsOf(figures);
  return `${gain} · ${roi} · ${capital}`;
}

/** En la tarjeta: lo que deja el negocio, sin partir ninguna cifra. */
export function FiguresLine({
  figures,
}: {
  readonly figures: DealFigures | null;
}) {
  if (figures === null) return null;
  const { gain, roi, capital } = partsOf(figures);
  return (
    <p className="numeric flex flex-wrap justify-between gap-x-3 text-xs leading-5 whitespace-nowrap">
      <span className="font-medium">{gain}</span>
      <span>{roi}</span>
      <span className="text-muted-foreground">con {capital}</span>
    </p>
  );
}

/** En la ficha: las mismas cifras con su detalle y lo que da la obra al costo. */
export function FiguresTiles({
  ledger,
  className,
}: {
  readonly ledger: DealLedger;
  readonly className?: string;
}) {
  const figures = dealFigures(ledger);
  if (figures === null) return null;
  const sells = "profitUsd" in figures;
  const { strict } = ledger;
  const base = strict.worksFactor === 1 ? null : baseFigures(ledger);
  const roi = returnOnInvested(figures);
  const tip = (
    <InfoTip title="Ganancia" className="-my-1">
      Vendida al valor medio de las parecidas y con la obra más cara que lo
      presupuestado: el escenario que decide el veredicto. No incluye impuestos
      ni gastos mientras la tenés.
    </InfoTip>
  );
  return (
    <div
      className={cn(
        "grid grid-cols-2 gap-2",
        sells ? "lg:grid-cols-4" : "lg:grid-cols-3",
        className,
      )}
    >
      {sells ? (
        <>
          <StatTile
            variant="inset"
            size="sm"
            label="Ganancia"
            labelAside={tip}
            value={
              <span className={toneOf(figures.profitUsd)}>
                {signedMoney(figures.profitUsd)}
              </span>
            }
            detail={
              base !== null && "profitUsd" in base
                ? `${signedMoney(base.profitUsd)} con la obra al costo`
                : undefined
            }
          />
          <StatTile
            variant="inset"
            size="sm"
            label="ROI"
            value={percent(roi)}
            detail={
              roi === null
                ? undefined
                : `${percent(annualReturn(roi, figures.months))} por año`
            }
          />
          <StatTile
            variant="inset"
            size="sm"
            label="Plazo"
            value={`${integer.format(figures.months)} meses`}
            detail="de la compra a la venta"
          />
        </>
      ) : (
        <>
          <StatTile
            variant="inset"
            size="sm"
            label="Queda por año"
            value={money(figures.netYearUsd)}
            detail="ya sin gastos ni meses vacíos"
          />
          <StatTile
            variant="inset"
            size="sm"
            label="ROI"
            value={percent(roi)}
            detail="por año"
          />
        </>
      )}
      <StatTile
        variant="inset"
        size="sm"
        className={sells ? undefined : "max-lg:col-span-2"}
        label="Capital"
        value={money(figures.investedUsd)}
        detail={`compra ${money(strict.purchaseUsd)} · obra ${money(strict.worksUsd)}`}
      />
    </div>
  );
}
