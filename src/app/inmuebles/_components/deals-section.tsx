import { Fold } from "@/app/_components/fold";
import { InfoTip } from "@/app/_components/info-tip";
import { StatTile } from "@/app/_components/stat-tile";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { cn } from "@/lib/utils";
import type { ListingDeals } from "@/modules/real-estate/application/listing-deals";
import type {
  DealGap,
  DevelopCase,
  FlipCase,
  LiveInCase,
  ScopeBasis,
} from "@/modules/real-estate/domain/deal-cases";
import type { ExpandCase } from "@/modules/real-estate/domain/deal-expand";
import type { ParkingCase } from "@/modules/real-estate/domain/deal-parking";
import {
  BUSINESS_TERMS,
  DEAL_PARAMETERS_VERSION,
  DECLARED_ICC_CORDOBA,
  DEMOLITION,
  DEVELOPMENT,
  EXPANSION,
  FINISHED_VALUE,
  FLIP,
  PARKING,
  REMODEL_SCOPE,
  TRANSACTION_COSTS,
  type ParameterSource,
} from "@/modules/real-estate/domain/deal-parameters";

import { SCOPE_LABELS } from "./portfolio-labels";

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

/** De dónde sale el alcance que usan vivir y remodelar (`F13-10`). */
const SCOPE_BASIS_TAG: Readonly<Record<ScopeBasis, string>> = {
  published_condition: "sugerido",
  visit_rule: "por la visita",
  owner: "elegido",
};

const GAP_LABELS: Readonly<Record<DealGap, string>> = {
  no_price: "sin precio publicado",
  no_covered_area: "sin superficie cubierta",
  fx_unavailable: "sin tipo de cambio para el ICC",
  finished_band_unavailable: "su tipo no tiene banda",
  new_band_unavailable: "sin banda de departamentos o sin barrio",
  no_apartment_market: "sin departamentos en venta en el barrio ni la zona",
  horizontal_property_unit:
    "unidad en propiedad horizontal: no se demuele sola",
  no_own_lot: "no tiene lote propio",
  no_location: "sin ubicación leída",
  lot_too_large: "lote de más de 2.500 m²: un loteo, no un edificio",
  land_area_missing: "sin superficie de terreno",
  zoning_unknown: "zonificación desconocida",
  fos_not_published: "la zona no publica FOS",
  fot_and_height_not_published: "la zona no publica FOT ni altura",
  housing_not_admitted: "la zona no admite departamentos",
  no_yard_surplus: "no entra una unidad de 60 m² en el patio",
  units_leave_nothing:
    "con la obra 25 % más cara, las unidades nuevas no dejan nada",
  no_parking_market: "sin tres cocheras en venta en el barrio ni la zona",
  lot_too_small: "no entran 10 plazas",
  not_applicable: "no aplica a este tipo",
};

/** Verde o rojo sólo con el signo escrito al lado: nunca el color solo. */
function toneOf(value: number, lowerIsBetter = false): string {
  const good = lowerIsBetter ? value < 0 : value > 0;
  const bad = lowerIsBetter ? value > 0 : value < 0;
  return good ? "text-positive" : bad ? "text-negative" : "";
}

function Gaps({ gaps }: { readonly gaps: readonly DealGap[] }) {
  return (
    <p className="text-sm text-muted-foreground">
      No se calcula: {gaps.map((gap) => GAP_LABELS[gap]).join(" · ")}.
    </p>
  );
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

function CaseHeading({
  id,
  title,
  children,
}: {
  readonly id: string;
  readonly title: string;
  readonly children: React.ReactNode;
}) {
  return (
    <h3 id={id} className="flex items-center gap-0.5 text-base font-semibold">
      {title}
      <InfoTip title={`Cómo se calcula: ${title.toLowerCase()}`}>
        {children}
      </InfoTip>
    </h3>
  );
}

function LiveIn({ result }: { readonly result: LiveInCase }) {
  return (
    <section aria-labelledby="deal-livein" className="flex flex-col gap-3">
      <CaseHeading id="deal-livein" title="Remodelar para vivir">
        <p>
          Compra con sus gastos más la obra, contra comprar la misma casa ya
          terminada. Terminada pide el p75 de su banda.
        </p>
        <p>Negativo: remodelar sale menos que comprarla terminada.</p>
      </CaseHeading>
      {result.status === "unavailable" ? (
        <Gaps gaps={result.gaps} />
      ) : (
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
                value={
                  <span className={toneOf(scope.differenceUsd, true)}>
                    {signedMoney(scope.differenceUsd)}
                  </span>
                }
                detail={`obra ${money(scope.remodelUsd)} · comprarla terminada ${money(scope.alternativeUsd)}`}
              />
            ))}
          </div>
          <p className="numeric text-xs text-muted-foreground">
            Compra con gastos {money(result.purchaseUsd)} · si terminada pidiera
            el p50: {signedMoney(result.differenceAtP50Usd)} ·{" "}
            {result.conditionKnown
              ? "alcance por el estado publicado"
              : "estado no publicado: reciclaje por defecto"}{" "}
            · meses de alquiler equivalentes: sin banda de alquiler todavía
          </p>
          <SensitivityTable
            caption="Diferencia del alcance sugerido: obra por descuento de cierre"
            columns={result.sensitivity[0].cells.map(
              (cell) => `Descuento ${plainPercent(cell.discount)}`,
            )}
            rows={result.sensitivity.map((row) => ({
              label: `Obra ${row.remodelFactor === 1 ? "base" : `${row.remodelFactor > 1 ? "+" : "−"}${plainPercent(Math.abs(row.remodelFactor - 1))}`}`,
              base: row.remodelFactor === 1,
              cells: row.cells.map((cell) => ({
                text: signedMoney(cell.differenceUsd),
                tone: toneOf(cell.differenceUsd, true),
                base: row.remodelFactor === 1 && cell.discount === 0.05,
              })),
            }))}
          />
          <Provenance version={result.version} hash={result.inputHash} />
        </>
      )}
    </section>
  );
}

function Flip({ result }: { readonly result: FlipCase }) {
  return (
    <section aria-labelledby="deal-flip" className="flex flex-col gap-3">
      <CaseHeading id="deal-flip" title="Remodelar y revender">
        <p>
          Venta neta de la casa terminada (p75 de su banda, menos descuento,
          gastos y comisión) contra compra con gastos más obra. Sin costo de
          tenencia: sin impuestos ni tasas.
        </p>
        <p>Equilibrio: el precio de venta terminado que deja ganancia cero.</p>
      </CaseHeading>
      {result.status === "unavailable" ? (
        <Gaps gaps={result.gaps} />
      ) : (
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
              detail={`al p50: ${signedMoney(result.profitAtP50Usd)}`}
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
              detail={`${integer.format(result.breakEvenUsdPerM2)} USD/m² · terminada ${money(result.finishedUsd)}`}
            />
            <StatTile
              variant="inset"
              size="sm"
              label="Costo total"
              value={money(result.totalCostUsd)}
              detail={`obra ${money(result.remodelUsd)} · ${SCOPE_LABELS[result.scope].toLowerCase()} (${SCOPE_BASIS_TAG[result.scopeBasis]})`}
            />
          </div>
          <SensitivityTable
            caption="Margen anual: obra por meses"
            columns={result.sensitivity[0].cells.map(
              (cell) => `${integer.format(cell.months)} meses`,
            )}
            rows={result.sensitivity.map((row) => ({
              label: `Obra ${row.remodelFactor === 1 ? "base" : `${row.remodelFactor > 1 ? "+" : "−"}${plainPercent(Math.abs(row.remodelFactor - 1))}`}`,
              base: row.remodelFactor === 1,
              cells: row.cells.map((cell) => ({
                text:
                  cell.annualMargin === null ? "—" : percent(cell.annualMargin),
                tone:
                  cell.annualMargin === null ? "" : toneOf(cell.annualMargin),
                base: row.remodelFactor === 1 && cell.months === FLIP.months,
              })),
            }))}
          />
          <Provenance version={result.version} hash={result.inputHash} />
        </>
      )}
    </section>
  );
}

function Develop({ result }: { readonly result: DevelopCase }) {
  return (
    <section aria-labelledby="deal-develop" className="flex flex-col gap-3">
      <CaseHeading id="deal-develop" title="Demoler y desarrollar">
        <p>
          Lo construible por la zonificación, el{" "}
          {plainPercent(DEVELOPMENT.sellableEfficiency)} vendible, a lo que
          pediría un departamento de dos ambientes a estrenar en el barrio.
          Menos obra nueva, {plainPercent(DEVELOPMENT.softCostPct)} de costos
          blandos y demolición, y el {plainPercent(DEVELOPMENT.developerMargin)}{" "}
          del desarrollador: lo que queda es lo que el desarrollo puede pagar
          por el lote.
        </p>
        <p>Incidencia: lo que se pide por m² construible.</p>
      </CaseHeading>
      {result.status === "unavailable" ? (
        <Gaps gaps={result.gaps} />
      ) : (
        <>
          <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
            <StatTile
              variant="inset"
              size="sm"
              label="Oferta máxima"
              value={money(result.maxOfferUsd)}
              detail={`residual ${money(result.residualUsd)}`}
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
                  ? "barrio y vecinos sin tres lotes para comparar"
                  : `mediana ${result.barrioIncidence.scope === "zone" ? "de la zona" : "del barrio"} ${integer.format(result.barrioIncidence.medianUsdPerM2)} (n ${result.barrioIncidence.n})`
              }
            />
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
              label="Nuevo en el barrio"
              value={`${integer.format(result.newPerM2P50)} USD/m²`}
              detail={`ventas netas ${money(result.netSalesUsd)}`}
            />
          </div>
          <p className="numeric text-xs text-muted-foreground">
            Obra {money(result.constructionUsd)} · costos blandos{" "}
            {money(result.softCostsUsd)} · demolición{" "}
            {money(result.demolitionUsd)}
          </p>
          {/* Sin FOT publicado (sólo altura) no hay sensibilidad de FOT. */}
          {result.sensitivity.length === 0 ? null : (
            <SensitivityTable
              caption="Residual: FOT por precio nuevo"
              columns={result.sensitivity[0].cells.map(
                (cell) => `Nuevo ${cell.quantile}`,
              )}
              rows={result.sensitivity.map((row, index) => ({
                label: `FOT ${row.fot.replace(".", ",")} · ${integer.format(row.buildableM2)} m²`,
                base: index === 1,
                cells: row.cells.map((cell) => ({
                  text: money(cell.residualUsd),
                  tone: toneOf(cell.residualUsd),
                  base: index === 1 && cell.quantile === "p50",
                })),
              }))}
            />
          )}
          <Provenance version={result.version} hash={result.inputHash} />
        </>
      )}
    </section>
  );
}

function Expand({ result }: { readonly result: ExpandCase }) {
  return (
    <section aria-labelledby="deal-expand" className="flex flex-col gap-3">
      <CaseHeading id="deal-expand" title="Ampliar sin demoler">
        <p>
          La casa queda y se vende como está. En el patio entran unidades de{" "}
          {DEVELOPMENT.typicalUnit.areaM2} m², planta baja y hasta un piso, a lo
          que pediría un departamento nuevo en el barrio.
        </p>
        <p>
          Precio máximo: el que deja crecer lo invertido al{" "}
          {plainPercent(BUSINESS_TERMS.requiredAnnualReturn)} anual. Supone la
          casa en una planta.
        </p>
      </CaseHeading>
      {result.status === "unavailable" ? (
        <Gaps gaps={result.gaps} />
      ) : (
        <>
          <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
            <StatTile
              variant="inset"
              size="sm"
              label="Precio máximo"
              value={money(result.maxPurchaseUsd)}
              detail={`en ${result.months} meses, obra al costo`}
            />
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
          <Provenance version={result.version} hash={result.inputHash} />
        </>
      )}
    </section>
  );
}

function Parking({ result }: { readonly result: ParkingCase }) {
  return (
    <section aria-labelledby="deal-parking" className="flex flex-col gap-3">
      <CaseHeading id="deal-parking" title="Playa de cocheras">
        <p>
          Se demuele y el lote se alquila por plaza, una cada{" "}
          {PARKING.m2PerSpace} m². Descubierta; en el Centro, con techo.
        </p>
        <p>
          Precio máximo: el que deja el alquiler neto en el{" "}
          {plainPercent(BUSINESS_TERMS.requiredAnnualReturn)} anual de lo
          invertido. Falta la factibilidad de Tránsito: ingreso a 15 m de la
          esquina y fuera de vías selectivas.
        </p>
      </CaseHeading>
      {result.status === "unavailable" ? (
        <Gaps gaps={result.gaps} />
      ) : (
        <>
          <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
            <StatTile
              variant="inset"
              size="sm"
              label="Precio máximo"
              value={money(result.maxPurchaseUsd)}
              detail="obra al costo"
            />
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
          <SensitivityTable
            caption="Rinde: ocupación por alquiler de la plaza"
            columns={(["p25", "p50", "p75"] as const).map(
              (quantile) =>
                `USD ${integer.format(result.rent.usdPerMonth[quantile])}`,
            )}
            rows={result.sensitivity.map((row) => {
              const base = row.occupancy === PARKING.occupancy;
              return {
                label: `Ocupación ${plainPercent(row.occupancy)}`,
                base,
                cells: row.yields.map((value, index) => ({
                  text: percent(value),
                  tone: "",
                  base: base && index === 1,
                })),
              };
            })}
          />
          <Provenance version={result.version} hash={result.inputHash} />
        </>
      )}
    </section>
  );
}

function SensitivityTable({
  caption,
  columns,
  rows,
}: {
  readonly caption: string;
  readonly columns: readonly string[];
  readonly rows: readonly {
    readonly label: string;
    readonly base: boolean;
    readonly cells: readonly {
      readonly text: string;
      readonly tone: string;
      readonly base: boolean;
    }[];
  }[];
}) {
  return (
    <Table containerLabel={`${caption}, tabla desplazable`}>
      <caption className="caption-top pb-1 text-left text-xs text-muted-foreground">
        {caption}
      </caption>
      <TableHeader>
        <TableRow>
          <TableHead scope="col">
            <span className="sr-only">Supuesto</span>
          </TableHead>
          {columns.map((column) => (
            <TableHead key={column} scope="col" className="text-right">
              {column}
            </TableHead>
          ))}
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((row) => (
          <TableRow key={row.label}>
            <TableHead
              scope="row"
              className={cn(
                "font-normal whitespace-nowrap",
                row.base && "font-medium",
              )}
            >
              {row.label}
            </TableHead>
            {row.cells.map((cell, index) => (
              <TableCell
                key={index}
                className={cn(
                  "numeric text-right whitespace-nowrap",
                  cell.base && "bg-accent font-semibold",
                )}
              >
                {cell.text}
              </TableCell>
            ))}
          </TableRow>
        ))}
      </TableBody>
    </Table>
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
      name: "Terminada",
      value: `${FINISHED_VALUE.quantile} de su banda`,
      source: FINISHED_VALUE.source,
    },
    {
      name: "Desarrollo",
      value: `vendible ${plainPercent(DEVELOPMENT.sellableEfficiency)} · margen ${plainPercent(DEVELOPMENT.developerMargin)} · blandos ${plainPercent(DEVELOPMENT.softCostPct)}`,
      source: DEVELOPMENT.source,
    },
    {
      name: "Demolición",
      value: `${integer.format(DEMOLITION.usdPerM2)} USD/m²`,
      source: DEMOLITION.source,
    },
    {
      name: "Flip",
      value: `${FLIP.months} meses`,
      source: FLIP.source,
    },
    {
      name: "Ampliar",
      value: `hasta ${EXPANSION.maxFloors} plantas · unidades de ${DEVELOPMENT.typicalUnit.areaM2} m² · ${EXPANSION.months} meses`,
      source: EXPANSION.source,
    },
    {
      name: "Cochera",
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

/**
 * Los casos de inversión del aviso (`F13-08`, tanda 1): vivir, flip,
 * desarrollo, ampliar (`F13-22`) y cochera (`F13-24`), calculados al leer con
 * su hash de entradas. Renta espera avisos de alquiler.
 */
export function DealsSection({ deals }: { readonly deals: ListingDeals }) {
  return (
    <section aria-labelledby="deals-title" className="flex flex-col gap-4">
      <h2
        id="deals-title"
        className="flex items-center gap-0.5 text-lg font-semibold"
      >
        Casos
        <InfoTip title="Qué son los casos">
          <p>
            Cuentas a grandes rasgos en dólares de hoy, con los parámetros a la
            vista. No son una recomendación: la evaluación de la casa es tuya.
          </p>
          <p>Renta llega cuando haya avisos de alquiler.</p>
        </InfoTip>
      </h2>
      <div className="flex flex-col gap-6 rounded-xl bg-card p-4 ring-1 ring-foreground/10">
        <LiveIn result={deals.liveIn} />
        <Flip result={deals.flip} />
        <Develop result={deals.develop} />
        <Expand result={deals.expand} />
        <Parking result={deals.parking} />
        <Parameters deals={deals} />
      </div>
    </section>
  );
}
