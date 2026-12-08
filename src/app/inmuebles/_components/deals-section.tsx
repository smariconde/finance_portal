import { ChevronDown } from "lucide-react";

import { Fold } from "@/app/_components/fold";
import { StatTile } from "@/app/_components/stat-tile";
import { cn } from "@/lib/utils";
import type { ListingDeals } from "@/modules/real-estate/application/listing-deals";
import { stressVerdict } from "@/modules/real-estate/domain/best-use-verdict";
import type {
  DevelopCase,
  FlipCase,
  LiveInCase,
  ScopeBasis,
} from "@/modules/real-estate/domain/deal-cases";
import type { ExpandCase } from "@/modules/real-estate/domain/deal-expand";
import {
  DEAL_KINDS,
  type DealKind,
} from "@/modules/real-estate/domain/deal-kinds";
import type { ParkingCase } from "@/modules/real-estate/domain/deal-parking";
import type { RentCase } from "@/modules/real-estate/domain/deal-rent";
import {
  BUSINESS_TERMS,
  DEAL_PARAMETERS_VERSION,
  DECLARED_ICC_CORDOBA,
  DEMOLITION,
  DEVELOPMENT,
  EXPANSION,
  FLIP,
  PARKING,
  RENTAL,
  REMODEL_SCOPE,
  RESALE_VALUE,
  TRANSACTION_COSTS,
  type ParameterSource,
} from "@/modules/real-estate/domain/deal-parameters";

import { DEAL_KIND_LABELS, SCOPE_LABELS } from "./portfolio-labels";
import { ScenarioTable, VERDICT_STYLE } from "./verdict-card";
import { DEAL_KIND_ICONS, gapLabel } from "./verdict-labels";

const integer = new Intl.NumberFormat("es-AR", { maximumFractionDigits: 0 });
const oneDecimal = new Intl.NumberFormat("es-AR", {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});
const money = (value: number) =>
  `${value < 0 ? "−" : ""}USD ${integer.format(Math.abs(value))}`;
const signedMoney = (value: number) =>
  `${value > 0 ? "+" : value < 0 ? "−" : ""}USD ${integer.format(Math.abs(value))}`;
const percent = (fraction: number) =>
  `${fraction < 0 ? "−" : ""}${oneDecimal.format(Math.abs(fraction) * 100)} %`;
const upToTwo = new Intl.NumberFormat("es-AR", { maximumFractionDigits: 2 });
const factor = (value: number) => `${upToTwo.format(value)}×`;
const exactPercent = (fraction: number) =>
  `${upToTwo.format(fraction * 100)} %`;
const plainPercent = (fraction: number) =>
  `${integer.format(Math.round(fraction * 100))} %`;

const lowerFirst = (text: string) =>
  text.charAt(0).toLowerCase() + text.slice(1);

/** De dónde sale el alcance que usan vivir y remodelar (`F13-10`). */
const SCOPE_BASIS_TAG: Readonly<Record<ScopeBasis, string>> = {
  published_condition: "sugerido",
  visit_rule: "por la visita",
  owner: "elegido",
};

/** Verde o rojo sólo con el signo escrito al lado: nunca el color solo. */
function toneOf(value: number): string {
  return value > 0 ? "text-positive" : value < 0 ? "text-negative" : "";
}

function Provenance({
  version,
  hash,
}: {
  readonly version: string;
  readonly hash: string;
}) {
  return (
    <p className="text-xs text-muted-foreground">
      <code className="font-mono">{version}</code> · entradas{" "}
      <code className="font-mono" title={hash}>
        {hash.slice(0, 12)}
      </code>
    </p>
  );
}

type Computed<T> = Extract<T, { status: "computed" }>;

function LiveIn({ result }: { readonly result: Computed<LiveInCase> }) {
  return (
    <>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
        {result.scopes.map((scope) => (
          <StatTile
            key={scope.scope}
            variant="inset"
            size="sm"
            label={
              <>
                {SCOPE_LABELS[scope.scope]}
                {scope.scope === result.defaultScope
                  ? ` · ${SCOPE_BASIS_TAG[result.scopeBasis]}`
                  : ""}
              </>
            }
            value={money(scope.ownCostUsd)}
            detail={`obra ${money(scope.remodelUsd)} · ya hecha ${money(scope.alternativeUsd)}`}
          />
        ))}
      </div>
    </>
  );
}

function Flip({ result }: { readonly result: Computed<FlipCase> }) {
  return (
    <>
      <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
        <StatTile
          variant="inset"
          size="sm"
          label="Ganancia"
          value={
            <span className={toneOf(result.profitUsd)}>
              {signedMoney(result.profitUsd)}
            </span>
          }
          detail={`vendida a ${money(result.resaleUsd)}`}
        />
        <StatTile
          variant="inset"
          size="sm"
          label="Margen anual"
          value={
            result.annualMargin === null ? (
              "—"
            ) : (
              <span className={toneOf(result.annualMargin)}>
                {percent(result.annualMargin)}
              </span>
            )
          }
          detail={`${percent(result.margin)} en ${result.months} meses`}
        />
        <StatTile
          variant="inset"
          size="sm"
          label="Equilibrio"
          value={money(result.breakEvenUsd)}
          detail={`${integer.format(result.breakEvenUsdPerM2)} USD/m²`}
        />
        <StatTile
          variant="inset"
          size="sm"
          label="Costo total"
          value={money(result.totalCostUsd)}
          detail={`obra ${money(result.remodelUsd)} · ${SCOPE_LABELS[result.scope].toLowerCase()} (${SCOPE_BASIS_TAG[result.scopeBasis]})`}
        />
      </div>
    </>
  );
}

function Develop({ result }: { readonly result: Computed<DevelopCase> }) {
  return (
    <>
      <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
        <StatTile
          variant="inset"
          size="sm"
          label="Construible"
          value={`${integer.format(result.buildableM2)} m²`}
          detail={`${integer.format(result.sellableM2)} m² vendibles${result.cappedAtUnits === null ? "" : ` · la zona admite ${result.cappedAtUnits} unidades`}`}
        />
        <StatTile
          variant="inset"
          size="sm"
          label="Venta neta"
          value={money(result.netSalesUsd)}
          detail={`nuevo a ${integer.format(result.newPerM2P50)} USD/m²`}
        />
        <StatTile
          variant="inset"
          size="sm"
          label="Obra"
          value={money(
            result.constructionUsd + result.softCostsUsd + result.demolitionUsd,
          )}
          detail={`blandos ${money(result.softCostsUsd)} · demolición ${money(result.demolitionUsd)}`}
        />
        <StatTile
          variant="inset"
          size="sm"
          label="Incidencia"
          value={
            result.incidenceUsdPerM2 === null
              ? "—"
              : `${integer.format(result.incidenceUsdPerM2)} USD/m²`
          }
          detail={
            result.barrioIncidence === null
              ? "sin tres lotes cerca"
              : `mediana ${result.barrioIncidence.scope === "zone" ? "de la zona" : "del barrio"} ${integer.format(result.barrioIncidence.medianUsdPerM2)} (n ${result.barrioIncidence.n})`
          }
        />
      </div>
    </>
  );
}

function Expand({ result }: { readonly result: Computed<ExpandCase> }) {
  return (
    <>
      <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
        <StatTile
          variant="inset"
          size="sm"
          label="Entran"
          value={`${integer.format(result.plan.units)} ${result.plan.units === 1 ? "unidad" : "unidades"}`}
          detail={`${integer.format(result.plan.newM2)} m² en ${result.plan.floors === 1 ? "planta baja" : "planta baja y un piso"} · FOS libre ${integer.format(result.plan.freeFootprintM2)} m²`}
        />
        <StatTile
          variant="inset"
          size="sm"
          label="Dejan las unidades"
          value={
            <span className={toneOf(result.unitsContributionUsd)}>
              {signedMoney(result.unitsContributionUsd)}
            </span>
          }
          detail={`venta neta ${money(result.netUnitsUsd)} · obra ${money(result.constructionUsd)}`}
        />
        <StatTile
          variant="inset"
          size="sm"
          label="La casa, como está"
          value={money(result.houseUsd)}
          detail={`neto ${money(result.netHouseUsd)} · ${percent(1 - result.houseFactor)} menos por el patio`}
        />
      </div>
    </>
  );
}

function Parking({ result }: { readonly result: Computed<ParkingCase> }) {
  return (
    <>
      <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
        <StatTile
          variant="inset"
          size="sm"
          label="Rinde"
          value={percent(result.yieldOnCost)}
          detail={`anual · ${money(result.netYearUsd.p50)} netos`}
        />
        <StatTile
          variant="inset"
          size="sm"
          label="Plazas"
          value={integer.format(result.spaces)}
          detail={`a USD ${integer.format(result.rent.usdPerMonth.p50)} por mes, ${result.rent.basis === "declared" ? "declarado" : `${result.rent.n} avisos`}`}
        />
        <StatTile
          variant="inset"
          size="sm"
          label="Obra"
          value={money(result.capexUsd)}
          detail={`${result.roofed ? "con techo" : "descubierta"} · vuelve en ${oneDecimal.format(result.paybackYears)} años`}
        />
      </div>
    </>
  );
}

function SourceLine({ source }: { readonly source: ParameterSource }) {
  if (source.kind === "published")
    return (
      <>
        <a
          href={source.url}
          target="_blank"
          rel="noreferrer noopener"
          className="underline underline-offset-4"
        >
          {source.label}
        </a>{" "}
        (leído el {source.accessedOn})
      </>
    );
  return (
    <>
      Supuesto: {source.rationale}
      {source.consulted.map((item) => (
        <span key={item.url}>
          {" "}
          ·{" "}
          <a
            href={item.url}
            target="_blank"
            rel="noreferrer noopener"
            className="underline underline-offset-4"
          >
            {item.label}
          </a>
        </span>
      ))}
    </>
  );
}

function Parameters({ deals }: { readonly deals: ListingDeals }) {
  const { icc } = deals.context;
  const rows: readonly {
    readonly name: string;
    readonly value: string;
    readonly source: ParameterSource;
  }[] = [
    {
      name: "ICC-Córdoba",
      value:
        icc === null
          ? `$${integer.format(Number(DECLARED_ICC_CORDOBA.arsPerM2))}/m² (${DECLARED_ICC_CORDOBA.month}), sin tipo de cambio`
          : `$${integer.format(Number(DECLARED_ICC_CORDOBA.arsPerM2))}/m² (${icc.month}) ≈ ${integer.format(icc.usdPerM2)} USD/m² al mayorista del ${icc.rateOn}`,
      source: DECLARED_ICC_CORDOBA.source,
    },
    {
      name: "Obra por alcance",
      value: `${factor(REMODEL_SCOPE.multipliers.finishes)} / ${factor(REMODEL_SCOPE.multipliers.systems)} / ${factor(REMODEL_SCOPE.multipliers.full)} ICC; obra nueva ${factor(REMODEL_SCOPE.newBuildMultiplier)}`,
      source: REMODEL_SCOPE.source,
    },
    {
      name: "Compra · venta · comisión",
      value: `${exactPercent(TRANSACTION_COSTS.buyCostPct)} · ${exactPercent(TRANSACTION_COSTS.sellCostPct)} · ${exactPercent(TRANSACTION_COSTS.commissionPct)} por lado`,
      source: TRANSACTION_COSTS.source,
    },
    {
      name: "Venta con la obra hecha",
      value: `+${plainPercent(RESALE_VALUE.lift.finishes)} / +${plainPercent(RESALE_VALUE.lift.systems)} / +${plainPercent(RESALE_VALUE.lift.full)} sobre las parecidas, hasta su p75`,
      source: RESALE_VALUE.source,
    },
    {
      name: "Desarrollo",
      value: `vendible ${plainPercent(DEVELOPMENT.sellableEfficiency)} · margen ${plainPercent(DEVELOPMENT.developerMargin)} · blandos ${plainPercent(DEVELOPMENT.softCostPct)} · a estrenar +${plainPercent(DEVELOPMENT.newPremium)}`,
      source: DEVELOPMENT.source,
    },
    {
      name: "Demolición",
      value: `${integer.format(DEMOLITION.usdPerM2)} USD/m²`,
      source: DEMOLITION.source,
    },
    {
      name: "Flip",
      value: `${FLIP.months.finishes} / ${FLIP.months.systems} / ${FLIP.months.full} meses · ${plainPercent(BUSINESS_TERMS.requiredAnnualReturn)} anual`,
      source: FLIP.source,
    },
    {
      name: "Alquilar",
      value: `renta neta ${plainPercent(RENTAL.requiredNetYield)} · ocupación ${plainPercent(RENTAL.occupancy)} · gastos ${plainPercent(RENTAL.expensesPct)}`,
      source: RENTAL.source,
    },
    {
      name: "Ampliar",
      value: `hasta ${EXPANSION.maxFloors} plantas · unidades de ${DEVELOPMENT.typicalUnit.areaM2} m² · ${EXPANSION.months} meses`,
      source: EXPANSION.source,
    },
    {
      name: "Playa",
      value: `$${integer.format(PARKING.rentArsPerMonth.p50)} por plaza (${PARKING.rentDeclaredOn}) · ${PARKING.m2PerSpace} m² por plaza · ocupación ${plainPercent(PARKING.occupancy)} · gastos ${plainPercent(PARKING.expensesPct)} · piso ${PARKING.groundUsdPerM2} USD/m² · portón ${money(PARKING.gateUsd)} · techo ${PARKING.roofUsdPerM2} USD/m²`,
      source: PARKING.source,
    },
  ];
  return (
    <Fold summary="Parámetros y fuentes">
      <dl className="flex flex-col gap-3 text-sm">
        {rows.map((row) => (
          <div key={row.name} className="grid gap-1 md:grid-cols-[12rem_1fr]">
            <dt className="font-medium">{row.name}</dt>
            <dd className="flex flex-col gap-0.5">
              <span className="numeric">{row.value}</span>
              <span className="text-xs text-muted-foreground">
                <SourceLine source={row.source} />
              </span>
            </dd>
          </div>
        ))}
      </dl>
      <p className="pt-3 text-xs text-muted-foreground">
        <code className="font-mono">{DEAL_PARAMETERS_VERSION}</code> · sin
        impuestos, tasas ni indexación
      </p>
    </Fold>
  );
}

function Rent({ result }: { readonly result: Computed<RentCase> }) {
  const { market } = result;
  return (
    <>
      <div className="grid gap-2 sm:grid-cols-3">
        <StatTile
          variant="inset"
          size="sm"
          label="Alquiler por mes"
          value={money(market.monthlyUsd.p50)}
          detail={`entre ${integer.format(market.monthlyUsd.p25)} y ${integer.format(market.monthlyUsd.p75)} · ${market.basis === "declared" ? "declarado" : `${market.n} avisos, ${market.peers} cerca`}`}
        />
        <StatTile
          variant="inset"
          size="sm"
          label="Queda por año"
          value={money(result.netYearUsd.p50)}
          detail={`ocupación ${plainPercent(result.occupancy)} · gastos ${plainPercent(result.expensesPct)}`}
        />
        <StatTile
          variant="inset"
          size="sm"
          label="Obra"
          value={money(result.worksUsd)}
          detail={
            result.scope === null ? "sin obra" : SCOPE_LABELS[result.scope]
          }
        />
      </div>
    </>
  );
}

/** La cifra que resume cada caso y su detalle. */
function caseView(
  kind: DealKind,
  cases: ListingDeals["cases"],
): { readonly figure: string; readonly detail: React.ReactNode } | null {
  switch (kind) {
    case "livein": {
      const result = cases.livein;
      if (result.status !== "computed") return null;
      const suggested = result.scopes.find(
        (scope) => scope.scope === result.defaultScope,
      )!;
      return {
        figure: `obra ${money(suggested.remodelUsd)}`,
        detail: <LiveIn result={result} />,
      };
    }
    case "flip":
      return cases.flip.status !== "computed"
        ? null
        : {
            figure: `${signedMoney(cases.flip.profitUsd)} en ${cases.flip.months} meses`,
            detail: <Flip result={cases.flip} />,
          };
    case "rent":
      return cases.rent.status !== "computed"
        ? null
        : {
            figure: `${percent(cases.rent.netYield)} neto por año`,
            detail: <Rent result={cases.rent} />,
          };
    case "develop":
      return cases.develop.status !== "computed"
        ? null
        : {
            figure: `${integer.format(cases.develop.buildableM2)} m² construibles`,
            detail: <Develop result={cases.develop} />,
          };
    case "expand":
      return cases.expand.status !== "computed"
        ? null
        : {
            figure: `${cases.expand.plan.units} ${cases.expand.plan.units === 1 ? "unidad" : "unidades"} en el patio`,
            detail: <Expand result={cases.expand} />,
          };
    case "parking":
      return cases.parking.status !== "computed"
        ? null
        : {
            figure: `${cases.parking.spaces} plazas · ${percent(cases.parking.yieldOnCost)} por año`,
            detail: <Parking result={cases.parking} />,
          };
  }
}

/**
 * Las cuentas del aviso: una fila por caso calculado, los negocios del que más
 * margen deja al que menos y vivir al final, con hasta qué precio cierra. El
 * detalle va plegado; los escenarios del mejor uso ya están en el veredicto.
 */
export function DealsSection({
  deals,
  best,
}: {
  readonly deals: ListingDeals;
  readonly best: DealKind | null;
}) {
  const rows = DEAL_KINDS.flatMap((kind) => {
    const view = caseView(kind, deals.cases);
    const stress = deals.stresses[kind];
    const result = deals.cases[kind];
    return view === null ||
      stress.status !== "computed" ||
      result.status !== "computed"
      ? []
      : [{ kind, stress, result, ...view }];
  }).sort(
    (a, b) =>
      Number(a.kind === "livein") - Number(b.kind === "livein") ||
      b.stress.strict.maxPurchaseUsd - a.stress.strict.maxPurchaseUsd,
  );
  const missing = DEAL_KINDS.flatMap((kind) => {
    const result = deals.cases[kind];
    return result.status === "unavailable" &&
      !result.gaps.includes("not_applicable")
      ? [`${DEAL_KIND_LABELS[kind]}: ${lowerFirst(gapLabel(result.gaps[0]))}`]
      : [];
  });
  return (
    <div className="flex flex-col gap-3">
      <ul className="divide-y rounded-lg border">
        {rows.map(({ kind, stress, result, figure, detail }) => {
          const Icon = DEAL_KIND_ICONS[kind];
          const verdict = VERDICT_STYLE[stressVerdict(stress)];
          const Mark = verdict.icon;
          const max = stress.strict.maxPurchaseUsd;
          return (
            <li key={kind}>
              <details className="group/deal">
                <summary className="flex min-h-11 cursor-pointer list-none flex-wrap items-center gap-x-3 gap-y-0.5 px-3 py-2 text-sm outline-none hover:bg-muted/50 focus-visible:ring-3 focus-visible:ring-ring/50 [&::-webkit-details-marker]:hidden">
                  <Icon
                    aria-hidden="true"
                    className="size-4 shrink-0 text-muted-foreground"
                  />
                  <span className="font-medium">{DEAL_KIND_LABELS[kind]}</span>
                  <span className="numeric text-muted-foreground">
                    {figure}
                  </span>
                  <span
                    className={cn(
                      "numeric ml-auto flex items-center gap-1.5 font-medium whitespace-nowrap",
                      verdict.text,
                    )}
                  >
                    <Mark aria-label={verdict.label} className="size-4" />
                    {max > 0 ? `hasta ${money(max)}` : "no cierra"}
                  </span>
                  <ChevronDown
                    aria-hidden="true"
                    className="size-4 shrink-0 text-muted-foreground transition-transform group-open/deal:rotate-180 motion-reduce:transition-none"
                  />
                </summary>
                <div className="flex flex-col gap-3 px-3 pt-1 pb-4">
                  {detail}
                  {kind === best ? null : (
                    <div className="max-w-md">
                      <ScenarioTable stress={stress} />
                    </div>
                  )}
                  <Provenance
                    version={result.version}
                    hash={result.inputHash}
                  />
                </div>
              </details>
            </li>
          );
        })}
      </ul>
      {missing.length === 0 ? null : (
        <p className="text-xs text-muted-foreground">
          Sin cuenta · {missing.join(" · ")}
        </p>
      )}
      <Parameters deals={deals} />
    </div>
  );
}
