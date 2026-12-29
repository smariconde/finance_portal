import { InfoTip } from "@/app/_components/info-tip";
import { StatTile } from "@/app/_components/stat-tile";
import { pnlTone } from "@/app/_components/trading-format";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { cn } from "@/lib/utils";
import {
  formatCalendarDate,
  formatPercent,
} from "@/modules/valuation/domain/display-format";
import type {
  Rate,
  TwrGap,
  WealthReturns,
  XirrGap,
} from "@/modules/wealth/domain/wealth-returns";

import {
  money,
  RATE_GAP,
  REFERENCE_GAP,
  REFERENCE_LABEL,
  signedMoney,
} from "./returns-format";

/* Los usan Patrimonio y Ahorros: el mismo cálculo se lee igual en las dos. */

const TILE = "[&>span:first-child]:min-h-6";

const percent = (value: number) => {
  const text = formatPercent(value.toFixed(6), { scale: 1 });
  return value > 0 ? `+${text}` : text;
};

function RateTile({
  label,
  rate,
  tip,
}: {
  readonly label: string;
  readonly rate: Rate<TwrGap | XirrGap>;
  readonly tip: React.ReactNode;
}) {
  return (
    <StatTile
      className={TILE}
      label={label}
      labelAside={<InfoTip title={label}>{tip}</InfoTip>}
      value={
        rate.ok ? (
          <span className={pnlTone(rate.period.toFixed(6))}>
            {percent(rate.period)}
          </span>
        ) : (
          "—"
        )
      }
      detail={
        !rate.ok
          ? RATE_GAP[rate.gap]
          : rate.annual === null
            ? "En el período; sin un año no se anualiza"
            : `${percent(rate.annual)} por año`
      }
    />
  );
}

/** Cuánto se puso, cuánto se ganó y las dos formas de medir lo que rindió. */
export function ReturnsSummary({
  returns,
  partial,
  past,
}: {
  readonly returns: WealthReturns;
  /** Es una parte de la historia: lo que ya había es el punto de partida. */
  readonly partial: boolean;
  /** Termina antes que la historia. */
  readonly past: boolean;
}) {
  const { currency } = returns;
  const opened = Number(returns.opening) !== 0;
  const still = [returns.deposits, returns.withdrawals].every(
    (amount) => Number(amount) === 0,
  );
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {partial && opened ? (
        <StatTile
          className={TILE}
          label="Había al empezar"
          value={money(currency, returns.opening)}
          detail={
            still
              ? "Sin aportes ni retiros"
              : `Entró ${money(currency, returns.deposits)}, salió ${money(currency, returns.withdrawals)}`
          }
        />
      ) : (
        <StatTile
          className={TILE}
          label="Se puso"
          value={money(currency, returns.contributed)}
          detail={
            <>
              {opened ? `Había ${money(currency, returns.opening)}. ` : null}
              {`Entró ${money(currency, returns.deposits)}, salió ${money(currency, returns.withdrawals)}`}
            </>
          }
        />
      )}
      <StatTile
        className={TILE}
        label="Se ganó"
        value={
          <span className={pnlTone(returns.gain)}>
            {signedMoney(currency, returns.gain)}
          </span>
        }
        detail={`${past ? "Al final valía" : "Vale"} ${money(currency, returns.value)}`}
      />
      <RateTile
        label="Rindió la cartera"
        rate={returns.twr}
        tip={
          <>
            <p>
              Cómo anduvo <strong>lo elegido</strong>, sin importar cuándo entró
              la plata. Es el número para comparar con un índice o un fondo.
            </p>
            <p>Encadena el rendimiento de cada día (TWR).</p>
          </>
        }
      />
      <RateTile
        label="Rindió la plata puesta"
        rate={returns.xirr}
        tip={
          <>
            <p>
              Cómo le fue a <strong>cada peso y dólar aportado</strong> desde su
              fecha. Si se puso mucho antes de una suba, da más que la cartera.
            </p>
            <p>Es la tasa que explica el valor final (XIRR).</p>
          </>
        }
      />
    </div>
  );
}

/** Los mismos aportes puestos en otra cosa. */
export function ReturnsReferences({
  returns,
}: {
  readonly returns: WealthReturns;
}) {
  const { currency } = returns;
  return (
    <Card>
      <CardHeader className="border-b">
        <CardTitle as="h2" className="flex items-center gap-0.5">
          Y si hubiera ido a otra cosa
          <InfoTip title="Y si hubiera ido a otra cosa">
            <p>
              Los{" "}
              <strong>mismos aportes y retiros, en las mismas fechas</strong>,
              puestos en cada alternativa. Lo que ya había al empezar también.
            </p>
            <p>
              La <strong>diferencia</strong> es la cartera menos la alternativa:
              en verde, la cartera quedó arriba. Sin comisiones ni impuestos.
            </p>
          </InfoTip>
        </CardTitle>
      </CardHeader>
      <CardContent>
        <Table containerLabel="La cartera contra otras alternativas">
          <TableCaption className="sr-only">
            Cuánto valdrían los mismos aportes en cada alternativa
          </TableCaption>
          <TableHeader>
            <TableRow>
              <TableHead scope="col">Alternativa</TableHead>
              <TableHead scope="col" className="text-right">
                Valdría
              </TableHead>
              <TableHead scope="col" className="text-right">
                Diferencia
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {returns.references.map(({ key, result }) => (
              <TableRow key={key}>
                <th
                  scope="row"
                  className="px-2 py-2 text-left font-normal whitespace-normal"
                >
                  {REFERENCE_LABEL[key]}
                  {result.ok && result.on !== returns.to ? (
                    <span className="block text-xs text-muted-foreground">
                      hasta el {formatCalendarDate(result.on)}
                    </span>
                  ) : null}
                </th>
                {result.ok ? (
                  <>
                    <TableCell className="numeric text-right">
                      {money(currency, result.value)}
                    </TableCell>
                    <TableCell
                      className={cn(
                        "numeric text-right",
                        pnlTone(result.difference),
                      )}
                    >
                      {signedMoney(currency, result.difference)}
                    </TableCell>
                  </>
                ) : (
                  <TableCell
                    colSpan={2}
                    className="text-right whitespace-normal text-muted-foreground"
                  >
                    {REFERENCE_GAP[result.gap]}
                  </TableCell>
                )}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}
