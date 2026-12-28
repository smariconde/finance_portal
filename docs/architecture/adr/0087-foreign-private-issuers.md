# ADR 0087: emisores extranjeros que presentan 20-F

- Estado: aceptado (decisiones del owner del 2026-11-25); la implementación sale
  en slices propios
- Fecha: 2026-11-25
- Alcance: `F6-54`, sólo medición y decisión. Amplía la
  [ADR 0084](0084-followed-filers-outside-sp500.md), que negaba los 20-F y 40-F
  como `foreign_private_issuer`.
- Decisiones relacionadas: [ADR 0026](0026-daily-prices-source.md) (precios de
  Yahoo, `owner_accepted`), [ADR 0032](0032-damodaran-reference-datasets.md)
  (las releases de Damodaran), [ADR 0033](0033-ai-layer-industry-resolution.md)
  (secciones para la IA), [ADR 0081](0081-ttm-base-period.md) (base TTM),
  [ADR 0082](0082-captive-finance-split.md) (el instance XBRL del filing).

## Contexto

TSM, ASML, NVO, SPOT y NU se pidieron desde `/valuacion` y se negaron por
presentar 20-F. Medido el 2026-11-25 con el egress del proyecto, 21 pedidos a la
SEC: la tabla de tickers; `submissions` y `companyfacts` de los cinco; el instance
XBRL y el documento principal de su 20-F de 2025. Nada se guardó en el
repositorio.

| Ticker | CIK        | Domicilio    | Normas  | Moneda | Último 20-F | `companyfacts` 2025 | Cotiza como      |
| ------ | ---------- | ------------ | ------- | ------ | ----------- | ------------------- | ---------------- |
| TSM    | 0001046179 | Taiwán       | IFRS    | TWD    | 2026-04-16  | 2 hechos            | ADS = 5 acciones |
| ASML   | 0000937966 | Países Bajos | US GAAP | EUR    | 2026-02-25  | 696 hechos          | acción NY 1:1    |
| NVO    | 0000353278 | Dinamarca    | IFRS    | DKK    | 2026-02-04  | 460 hechos          | ADS = 1 acción B |
| SPOT   | 0001639920 | Luxemburgo   | IFRS    | EUR    | 2026-02-10  | 492 hechos          | acción ordinaria |
| NU     | 0001691493 | Islas Caimán | IFRS    | USD    | 2026-04-08  | ninguno             | acción clase A   |

Lo que la medición enseñó:

- **Conceptos.** NVO y SPOT publican en `ifrs-full` todo lo que el FCFF lee:
  ingresos (`Revenue`), resultado operativo
  (`ProfitLossFromOperatingActivities`), resultado antes de impuestos, impuesto,
  efectivo, préstamos (`Borrowings`), arrendamientos (`LeaseLiabilities`),
  costos financieros, I+D, capex, patrimonio de la controlante, EPS diluido y
  acciones ajustadas. A SPOT le falta la depreciación agregada. ASML publica en
  `us-gaap` pero en EUR, con los conceptos de hoy salvo resultado antes de
  impuestos, intereses y arrendamientos.
- **`companyfacts` no siempre tiene el último 20-F.** El de TSM aportó dos
  hechos y el de NU ninguno, presentados en abril de 2026; los de febrero sí
  están. El instance del 20-F (`<documento>_htm.xml`) sí trae los conceptos (TSM:
  406 conceptos `ifrs-full`, taxonomía 2025-03-27, la misma que SPOT), así que el
  último ejercicio se lee del instance cuando `companyfacts` no lo integró.
- **Sin interinos.** Ningún 6-K trae XBRL desde 2021 (TSM y NVO lo hacían antes).
  La base es anual: no hay TTM (ADR 0081) para un 20-F.
- **Ratio del ADS.** No está en la carátula XBRL: TSM declara «Common Shares» en
  `dei:Security12bTitle` y el texto dice «each ADS represents five (5) common
  shares»; NVO no lo dice en el 20-F. SPOT, ASML y NU cotizan la acción misma.
- **Secciones para la IA.** El 20-F ordena por ítems: Item 4 (información sobre
  la compañía, con 4.B «Business Overview») ocupa el lugar del Item 1 del 10-K, e
  Item 5 («Operating and Financial Review and Prospects») el del MD&A. TSM, NVO,
  SPOT y NU los tienen como encabezados; el de ASML es un informe anual integrado
  con un índice de referencias cruzadas y sin encabezados de ítem.
- **NU** es financiera (SIC 6199, sin perfil) y publica casi todo en su propia
  extensión (3.225 hechos `nu:` contra 995 `ifrs-full`).

## Decisión 1 del owner — se valúa en la moneda de reporte

La proyección, el costo de capital y el valor por acción van en la moneda de los
estados (TWD, DKK, EUR), con una tasa libre de riesgo **de esa moneda**; sólo el
valor por acción se convierte a dólares al tipo de cambio del día de la
valuación, para compararlo con el precio del ADS dividido por su ratio. Convertir
la historia a dólares haría leer una devaluación como una caída de ventas.

Queda por medir en el primer slice de implementación, antes de codificar, de
dónde sale la tasa libre de riesgo en DKK, EUR y TWD: Damodaran publica tasas por
moneda; si no alcanza, el diferencial de inflación sobre la tasa en dólares. Las
primas de riesgo país siguen saliendo de Damodaran por domicilio (Taiwán,
Dinamarca, Luxemburgo); el mix de operaciones de la ADR 0034 aplica igual.

## Decisión 2 del owner — el tipo de cambio sale de Yahoo

Pares de Yahoo (`EURUSD=X`, `DKKUSD=X`, `TWDUSD=X`) con la misma ingesta y los
mismos derechos `owner_accepted` que los precios: el cierre del mismo día que el
precio del ADS, nunca el de otro día. La serie se guarda cruda y fechada, como
`^SP500TR` (fuera del grafo de identidad). La Fed H.10 se descartó porque se
publica con hasta una semana de atraso.

## Decisión 3 del owner — primero SPOT, NVO y TSM

- **Primer slice:** los tres IFRS no financieros. Admitir el 20-F en
  `followed-filer-eligibility` sólo para ellos (declarados por CIK), leer
  `ifrs-full` con su propia selección de conceptos, completar el último ejercicio
  desde el instance del 20-F cuando `companyfacts` no lo tiene (TSM), base anual,
  ratio del ADS declarado por el owner con la cita del 20-F cuando existe, y las
  tareas de IA sobre Item 4 e Item 5.
- **Después:** ASML (US GAAP en EUR; su informe integrado necesita leer el índice
  de referencias cruzadas para las secciones).
- **Fuera:** NU, hasta que haya un perfil para financieras como la 6199 y una
  lectura de sus conceptos de extensión.

## Consecuencias

- Un ticker sigue sin 20-F hasta que su CIK esté declarado: nada se constituye a
  partir de una lista ajena (ADR 0084).
- La comparación precio/valor depende del cierre del ADS, del ratio declarado y
  del tipo de cambio del mismo día; si falta uno, la comparación se nombra y no se
  muestra, como en `market-price-comparison-1.0.0`.
- Las corridas de 20-F no tienen TTM ni consenso garantizado (Alpha Vantage cubre
  los ADS en USD, que no es la moneda de valuación): el camino de crecimiento de
  años 1 y 2 sigue siendo la tendencia histórica cuando el consenso no está en la
  moneda de reporte.

## Enmienda del 2026-11-25: la tasa libre de riesgo y TSM (`F6-55`)

Damodaran no publica tasas por moneda como archivo estable (ni en su página de
datos ni en el workbook de riesgo país). Medido:

| Moneda | Fuente                                           | Valor            | Frecuencia |
| ------ | ------------------------------------------------ | ---------------- | ---------- |
| EUR    | ECB Data Portal, curva AAA del euro a 10 años    | 3,31 % (11-24)   | diaria     |
| EUR    | ECB, bono alemán a 10 años (`IRS`)               | 3,42 % (octubre) | mensual    |
| DKK    | ECB, bono danés a 10 años (`IRS`), Aaa, spread 0 | 3,23 % (octubre) | mensual    |
| TWD    | ninguna legible por máquina                      | —                | —          |

La API DataMapper del FMI responde 403 a un cliente automatizado, la OpenAPI de
TPEx no publica las tasas benchmark y el banco central de Taiwán publica
promedios en PDF. **Decisión del owner:** EUR con la curva AAA diaria (la del
mismo día que la valuación), DKK con el bono mensual, y TSM fuera de `F6-55`
hasta tener una fuente para TWD.

## Enmienda del 2026-11-26: la serie IFRS, el costo de capital en EUR y el cambio (`F6-55`, incremento 2)

Decisiones del owner con SPOT medido en una réplica:

- **Libre de riesgo:** el **rendimiento par** a 10 años de la curva AAA del ECB
  (3,286 % al 2026-11-24), no la tasa spot con capitalización continua (3,31 %,
  3,37 % efectiva): es la misma clase de tasa que el T-bond de Damodaran. Se le
  descuenta el diferencial de Alemania (Aaa, 0), como hace Damodaran con el
  euro. Se usa el último dato en o antes del `as_of`, a lo sumo 7 días: el ECB
  publica cada día hábil al mediodía del siguiente.
- **Intereses:** sólo conceptos de interés, con el orden de
  `interest-expense-1.0.0`. `FinanceCosts` nunca, porque mezcla diferencias de
  cambio y valor razonable (SPOT: 266 M contra 31 M de interés de
  arrendamientos y 36 M pagados).
- **Domicilio:** el país de incorporación declarado (Luxemburgo para SPOT) da el
  impuesto marginal y el CRP, no el país del listing.
- **Industria:** SPOT se declara `entertainment`; su SIC 4832 lo ponía en
  `broadcasting` (WACC 4,24 % y valor 781 EUR contra 6,32 % y 427 EUR).

Reglas: bajo IFRS 16 todo arrendamiento es deuda y su interés ya está debajo del
EBIT, así que `LeaseLiabilities` entra a la deuda reportada como arrendamiento
financiero y la capitalización lo nombra (`ifrs16_lease_in_debt`) sin imputarle
interés. Una partida monetaria se lee sólo en la moneda de la serie. El tipo de
cambio de Yahoo se guarda en `benchmark_prices` como `fx-eur-usd`, y la
comparación con el precio convierte el cierre listado con el cambio del mismo
día; el valor por acción, la corrida y sus hashes quedan en EUR.

## Enmienda del 2026-11-26: las tareas de IA sobre el 20-F (`F6-55`, incremento 4)

El localizador del informe anual toma el formulario que corresponde al CIK: el
20-F original de un emisor declarado, nunca su enmienda ni un 10-K. Con eso, la
tarea del mix de operaciones lee la tabla de ingresos por país del 20-F de SPOT
con los extractores y prompts de siempre, y compara su total con los ingresos en
la moneda de los estados. **Decisión del owner:** las opciones de un emisor IFRS
van en un slice propio (`F6-57`): su precio de ejercicio está en USD contra una
corrida en EUR, así que el snapshot tiene que congelar el tipo de cambio, y su
corroboración necesita conceptos `ifrs-full`. Mientras tanto la corrida las
declara no restadas, como cota superior.

## Enmienda del 2026-12-28: el ADS como recibo de depósito (`F6-58`)

«NVO» en NYSE no es la acción de Novo Nordisk: es un ADS emitido por JPMorgan
Chase Bank, N.A. Se modela con el programa depositario del grafo, sin migración.

- **Identidad.** `declared-foreign-filers-1.1.0` declara al depositario, la clase
  subyacente, la razón exacta y su cita. La constitución abre la entidad
  depositaria (ID fijo, una sola vez), la acción B del emisor —sin listing, porque
  ninguna fuente del grafo observó el de Copenhague—, el ADS como
  `depositary_receipt` con su listing y su ticker, y el programa `adr` con su razón.
- **Quién es el sujeto.** `reporting-issuer-1.0.0` sigue **sólo** un programa `adr`
  hasta el emisor de la acción subyacente; `identity-resolution-1.0.0` no cambia.
  La corrida lleva la entidad de Novo, la security y el listing **del ADS** y
  `depositaryProgramId`. Se eligió el ADS y no la acción B como security porque
  precio, consenso y CEDEAR se guardan por la security que cotiza.
- **Valor y precio.** El valor sigue siendo por acción, en coronas. La razón queda
  congelada en el sujeto del snapshot (opcional: una corrida sin ella conserva sus
  hashes) y `market-price-comparison-1.2.0` lleva el cierre del ADS a la acción con
  el cambio del día y la razón. El CEDEAR hace el camino inverso, porque su
  subyacente es el ADS. El P/E histórico y `excess_return` no se calculan para un
  ADS: leen el cierre crudo y darían un múltiplo falso con una razón distinta de 1.
- **Corona danesa.** `ecb.dkk-government-10y` (`IRS`, `M.DK.L.L40.CI.0000.DKK.N.Z`,
  promedio mensual): el último mes **cerrado** antes del `as_of`, a lo sumo 62 días.
  Cambio `DKKUSD=X`.
- **20-F.** Las acciones por clase salen de la carátula del informe anual (eje
  `us-gaap` o `ClassesOfShareCapitalAxis`, nunca mezclados), y los no controlantes
  en cero se prueban con `ifrs-full:Equity` y sus componentes, en la moneda de los
  estados (`noncontrolling-interest-evidence-1.1.0`).

- **Moneda del consenso.** Alpha Vantage no declara moneda: publica en la de los
  estados. Medido: NVO, EPS 2026 de 23,76 y ventas de 311.456 M (309.064 M DKK en
  2025); SPOT, ventas 2026 de 19.510 M, que son euros. El Forward P/E dividía un
  cierre en dólares por ese EPS: NVO daba 1,7× y SPOT tenía el error del EUR/USD. El
  cierre pasa ahora a la moneda de la corrida con el cambio guardado del **mismo día**;
  sin cambio, o con un recibo que no es 1:1, no hay múltiplo.
- **Escudo de quebrantos.** `growth-tax-evidence-foreign-1.0.0`: un 20-F declarado no
  tiene pool federal que leer; el escudo es cero y se nombra como cota inferior, igual
  que un 10-K que no escribe un monto federal. En Novo los no reconocidos son del
  orden de 1.000 M DKK, inmateriales contra un EBIT de 127.658 M.

### Medición de NVO (2026-12-28, réplica local)

La cita de la razón está en el 20-F `0000353278-26-000012`: «Each ADR represents one
deposited Novo Nordisk B share». El worker constituyó el grafo, auditó 218 cadenas y
registró la corrida (`requires_review`, sólo por `growth_model_experimental`):

| Dato                                                         | Medido                   |
| ------------------------------------------------------------ | ------------------------ |
| Acciones (A 1.074.872.000 + B 3.390.128.000)                 | 4.465.000.000            |
| Deuda (`noncurrent_plus_current_maturities`) y caja          | 139.530 M y 26.464 M DKK |
| Tasa libre de riesgo (Dinamarca a 10 años, noviembre) y WACC | 3,09 % y 6,83 %          |
| EBIT y margen 2025                                           | 127.658 M DKK, 41,3 %    |
| Precio (USD 39,61 a 0,142776 el 2026-12-24)                  | 277,43 DKK               |
| Valor por acción (`fcff_three_stage`)                        | 1.142,18 DKK (P/V 0,24)  |

**Ese valor no se sostiene, y la causa no es el ADS.** `high_growth` se elige por el
crecimiento compuesto de tres años (20,4 %) y el método lo repite tres años más. Las
ventas crecieron 6,4 % en 2025 y el consenso espera 0,8 % en 2026 y 1,7 % en 2027. El
mismo snapshot con otra trayectoria:

| Crecimiento de los tres primeros años | Valor (DKK) | P/V  |
| ------------------------------------- | ----------- | ---- |
| 20,4 % (el método)                    | 1.142       | 0,24 |
| 6,4 % (el último año)                 | 589         | 0,47 |
| 3,1 % (el terminal)                   | 501         | 0,55 |

Qué hacer con una empresa que desacelera es una regla de método que alcanza a todas las
de crecimiento, no a NVO: queda en `F6-59`, a decidir por el owner con su tabla.

Límites con nombre: las acciones de la carátula incluyen 21,4 M propias (0,5 %, valor
apenas menor); las opciones no se restan (`F6-57`); no hay mix geográfico, porque la
tabla está en el informe anual y no en el documento principal del 20-F, así que el
riesgo país es el del domicilio. Las 16 corridas que ya estaban guardadas y la de NVO reproducen sus hashes.

## Enmienda del 2026-12-28: ASML, un 20-F en US GAAP (`F6-56`)

- **Declaración.** `declared-foreign-filers-1.2.0` admite `us-gaap` y agrega
  `annualReportText`: de dónde se leen las notas. ASML declara EUR, Países Bajos
  (`NL`), la acción ordinaria de Nasdaq uno a uno y consenso en EUR. Lo último está
  medido: las ventas trimestrales de 2025 que publica Alpha Vantage calzan con las
  de sus estados en euros, no en dólares.
- **El HTML no se baja.** El filing pesa 104 MB y el documento principal agotó los 30
  segundos de la puerta de salida (que además corta en 32 MB). No se subió ninguno de
  los dos límites. Las notas salen del instance XBRL (7,2 MB), donde cada nota y cada
  tabla viene con su HTML (`sec-xbrl-text-blocks-1.0.0`), y la evidencia cita esa URL.
  Esto reemplaza al índice de referencias cruzadas que preveía la decisión original.
- **Límite.** XBRL sólo etiqueta los estados financieros: no hay descripción del
  negocio ni MD&A, así que las tareas que leen el Item 1 no lo tienen. La industria la
  resolvió la IA con su último recurso, la búsqueda web (`semiconductor-equip`).
- **Corrección a lo medido en `F6-54`.** ASML sí publica el resultado antes de
  impuestos y los intereses (`InterestExpenseNonoperating`). Los arrendamientos del
  ejercicio 2025 sólo están en una etiqueta propia.

### Medición (2026-12-28, réplica local)

Constituida desde cero, 311 cadenas auditadas, `fcff_three_stage`,
`requires_review` sólo por `growth_model_experimental`, y la corrida se reproduce:

| Dato                                                   | Medido                     |
| ------------------------------------------------------ | -------------------------- |
| Ventas, EBIT y margen ajustado 2025                    | 32.667 M, 11.301 M, 39,0 % |
| Deuda (con papeles comerciales) y caja                 | 4.407 M y 13.322 M         |
| Tasa libre de riesgo (EUR) y WACC inicial / terminal   | 3,27 %, 10,00 % / 7,94 %   |
| Crecimiento de los años 1 y 2 (consenso)               | 36,1 % y 29,6 %            |
| Mix geográfico (IA, primer peldaño)                    | 9 líneas, suman el total   |
| Valor por acción                                       | 1.521,83 EUR               |
| Precio (USD 1.402,11 del 28 a 1,067464 del 2026-12-24) | 1.313,50 EUR (P/V 0,86)    |

La última fila es una cuenta a mano: el cierre del 28 todavía no tenía cambio del
mismo día, y la página se niega a comparar (`no_fx_at_as_of`).

Límites con nombre: ASML pasa por poco el umbral de crecimiento (1,543 contra 1,521),
y el método lleva sus ventas a unos 191.000 M en diez años con el margen quieto en
39 %; hasta 251 M de arrendamientos quedan sin restar (0,65 EUR por acción como mucho); las opciones y
unidades no se restan (`F6-57`; son 10.122 opciones y 778.707 unidades, 0,2 % de las
acciones); las participaciones (Zeiss y otras, 2.143 M) no se suman.
