# ADR 0063: crecimiento y pérdidas desde la corrida por ticker

- Estado: aceptado; `F6-21` cerrado el 2026-10-29
- Fecha: 2026-10-28
- Alcance: `F6-21`, sobre el motor experimental de la
  [ADR 0043](0043-revenue-margin-survival.md)

## Contexto

`growth-fcff-1.0.0` calcula y reproduce snapshots privados, pero la corrida por
ticker no los arma. El selector clasifica MU como `high_growth`; antes de la
ingesta local de este slice no tenía SIC ni fundamentals guardados. La ingesta
SEC de MU publicó 1.120 observaciones desde su 10-K 2026, sin payload crudo.
La evaluación offline aún necesita el SIC para resolver industria y costo de
capital. Su ejercicio 2026 reporta ventas de USD 133.188 millones y EBIT de
USD 99.340 millones, frente a USD 37.378 y 9.770 millones en 2025. Una regla
que perpetúe ese salto no es una trayectoria sostenible.

El motor exige un margen objetivo comparable al EBIT ajustado y un saldo de
pérdidas fiscales con documento, moneda, fecha y límite de compensación. El
[10-K 2026 de MU](https://www.sec.gov/Archives/edgar/data/723125/000072312526000023/mu-20260903.htm)
informa USD 1.680 millones de pérdidas fiscales, USD 1.460 millones en
Malasia sin vencimiento y el resto con vencimientos entre 2027 y 2046. La
partida de activos fiscales diferidos mezcla pérdidas y créditos fiscales. Ni
esa partida ni el total bruto sirven como un pool único de EBIT utilizable.

## Fuente para el margen

La página [Operating and Net Margins de Damodaran](https://pages.stern.nyu.edu/~adamodar/New_Home_Page/datafile/margin.html)
publica por industria el margen operativo **antes de impuestos, ajustado por
arrendamientos e I+D**. Es la columna comparable con la normalización de la
corrida. El owner autorizó agregar exactamente `margin.html` a la allowlist y al
registro de la fuente `damodaran-current-data`; no se amplía el host ni se
guarda la página. El parser exige todos los encabezados en orden, pero publica
sólo `firms` y `pretax_lease_rd_adjusted_margin` por industria y release. Un
margen `null`, no positivo o superior a uno no da objetivo. La disponibilidad
es la observación de la release, como en la ADR 0032; su etiqueta «January
2026» no adelanta esa disponibilidad. Continúa el tope de 20 solicitudes por
día y el kill switch en PostgreSQL. El 2026-10-28 se registró la primera
release con 96 filas, cero rechazadas y una solicitud medida; el HTML no se
guardó.

## Condiciones para la regla derivada

- `high_growth` usa `fcff_three_stage`; `loss_making` usa
  `revenue_margin_survival`. El método y el perfil se vuelven a seleccionar
  desde evidencia fechada, y toda corrida calculada conserva
  `requires_review`.
- `derived-growth-trajectory-1.0.0`, aprobado por el owner: cuatro cierres
  anuales positivos y consecutivos dan el CAGR de ventas de los últimos tres
  años; la tasa inicial es el menor entre ese CAGR y 30 %. Se proyectan diez
  años explícitos, tres a la tasa inicial y una caída lineal hasta la tasa
  terminal durante los siete restantes. El margen converge linealmente al de
  la industria en cinco años. Si el CAGR queda por debajo de la tasa terminal,
  la corrida nombra el faltante y no cambia la regla en silencio.
- El margen objetivo sale de la industria mapeada y de la release visible al
  corte; su clave, campo, valor, disponibilidad y release quedan congelados
  para replay. Sin industria unívoca o margen válido, la corrida nombra el
  faltante.
- La probabilidad de fracaso sale de la tabla de rating sintético o de una
  declaración fechada ya admitida por la ADR 0040. Una probabilidad ausente
  no equivale a cero.
- Por decisión del owner, el saldo de pérdidas compensables se toma sólo de una nota fiscal
  conciliable al cierre base. El monto y las reglas de uso deben cubrir la
  misma base fiscal que los impuestos del modelo. Sin esa evidencia, la
  corrida se niega con un motivo; no inventa saldo cero ni aplica el total
  de otras jurisdicciones.
- `growth-tax-evidence-1.0.0` es deliberadamente estrecha: acepta un único
  saldo federal estadounidense no vencido, con monto, unidad y límite anual
  explícitos en el 10-K conocido al corte. Rechaza partidas entre países o
  estados, vencimientos, múltiples menciones o un límite no publicado. Congela
  sólo el hecho monetario, el documento SEC, su disponibilidad y la regla de
  uso; no persiste el HTML. El extracto reducido del 10-K 2026 de MU está
  fijado por bytes y SHA-256 en `tests/fixtures/sec/`; reproduce la negativa
  por sus USD 1.460 millones en Malasia y el resto con vencimientos.
- El acceso futuro a financiación es una hipótesis de screening expresamente
  nombrada, no una afirmación sobre una línea de crédito. El motor muestra
  la máxima necesidad de fondos y deja la corrida `requires_review`.

El job selecciona `fcff_three_stage` o `revenue_margin_survival`, toma el
margen de la release visible y lee hasta dos recursos SEC por el egress medido
para la nota fiscal. Cada ausencia queda como `snapshotGap`; la restricción de
PostgreSQL se amplía con la migración `0040`. La página muestra la trayectoria,
necesidad de fondos, probabilidad de fracaso, impuestos y procedencia en la
jerarquía actual de la valuación. Snapshots y hashes anteriores se conservan.
La preparación real de MU se negó por `growth_tax_jurisdictions_not_reconciled`
y el job quedó completado con ese motivo, sin corrida ni número inventado.
RDDT cubre el otro perfil con evidencia real: el selector ve EBIT negativo en
2023 y 2024 entre los tres últimos ejercicios, y descarta distress porque la
caja de 2025 supera los pasivos. El SIC 7374 observado permite descartar perfiles
anteriores y prioriza `loss_making`/`revenue_margin_survival` sobre `high_growth`.
El job personal `852e7c32-cc0b-4354-89c5-675893919423` terminó con
`missing_required_input`, sin publicar un valor: la industria sigue ambigua y
faltan cobertura de intereses y rating sintético para el costo de capital.
Auditó 530 cadenas de fundamentales sin fallas. La evaluación se reproduce sin
red con `pnpm valuation:assess --ticker RDDT --offline` sobre la base personal;
las observaciones citan los 10-K `0001713445-25-000018` y
`0001713445-26-000022`. Una negativa de método no constituye una valuación.

## Gate de este slice

Una corrida real de cada método, o una negativa justificada por evidencia
faltante, debe quedar auditada y ser reproducible sin red. El selector, el
snapshot, las fuentes y el render se prueban al mismo corte; la UI nombra el
rigor experimental y las ausencias. Antes de cerrar, pasan unit, integración,
build y E2E con axe, y se revisan desktop y 390 px.

## Enmienda 2026-11-18 — tres reglas que dejaban el camino sin casos

Decisiones del owner con las notas y los cierres medidos de MU, PLTR, DDOG,
CRWD, RDDT, UBER y ABNB. Ninguna empresa medida llegaba a una corrida.

1. **Quebrantos: sólo el pool federal** (`growth-tax-evidence-2.0.0`). Se lee
   el monto federal que escribe el 10-K: la posición federal de una enumeración
   («$A and $B, respectively»), o la suma de los tramos de una oración sólo
   federal (UBER: uno que vence y otro indefinido). Los pools estatales y
   extranjeros quedan fuera con nombre. «No remaining … for federal» es un cero
   con evidencia (ABNB). Sin monto federal escrito, el escudo es cero y la
   justificación dice que es una cota inferior (MU, cuyos quebrantos son de
   Malasia). Dos montos federales distintos se niegan. El tope anual es el
   80 % de la TCJA para todo el pool, como simplificación declarada.
2. **Distress con EBIT negativo** (`fundamental-profile-signals-1.2.0`). Con
   EBIT negativo la cobertura es negativa por construcción. Si fue negativo los
   dos años, el patrimonio es positivo y la caja con las inversiones líquidas
   cubre la deuda resuelta, la señal es `operating_loss_with_net_cash` y no
   distress: el fracaso lo mide la supervivencia del método.
3. **Deuda cero en empresas jóvenes** (`zero-debt-evidence-1.1.0`). La
   evidencia usa todos los ejercicios, entre tres y cinco. Con cinco sigue
   siendo `1.0.0` byte a byte.

Además, el job pregunta la industria ambigua también para los métodos de
crecimiento que sólo esperan insumos (PR #159), y `damodaran.margins-us` se
cargó en Production.

Resultado en Production el mismo día: MU registró la primera corrida
`fcff_three_stage` (`requires_review`). PLTR y DDOG frenan en
`sales_to_capital_unavailable`, RDDT en `shares_outstanding_unavailable` y
CRWD en distress porque su deuda, publicada sólo como no corriente, no cierra
ninguna receta.

## Enmienda del 2026-12-28: los dos primeros años salen del consenso (`F6-59`)

Decisión del owner con NVO medida: `1.0.0` repetía tres años el compuesto pasado
(20,4 %) cuando la empresa ya había crecido 6,4 % y los analistas esperaban 0,8 %.

`derived-growth-trajectory-2.0.0`:

- **Años 1 y 2**: el nivel promedio de ventas del consenso, con la misma regla y los
  mismos rechazos que `fcff_base` (`consensus-revenue-path-1.0.0`, ADR 0085). Sin techo:
  es un dato publicado, no una extrapolación. Puede quedar por debajo de la terminal.
- **Año 3**: sostiene la tasa del año 2, con el techo de 30 %.
- **Años 4 a 10**: línea recta hasta la terminal. El margen no cambia.
- **Sin un consenso que sirva**: los números de `1.0.0`, con el motivo guardado.

El snapshot congela el consenso y el motor vuelve a decidirlo contra el corte. Las
corridas `1.0.0` conservan hashes y replay. El consenso no trae bear ni bull acá: el
método de crecimiento sigue sin escenarios.

**Moneda.** La fuente publica en la moneda de los estados sin decirlo (ADR 0087). Un
20-F declara `consensusCurrency`, medida contra sus ventas (NVO en DKK, SPOT en EUR);
sin declarar son dólares. Por eso SPOT, que corre `fcff_base`, también lo usa ahora:
antes lo descartaba como `currency_mismatch`.

Medido en una réplica local, las dos reglas sobre el mismo snapshot:

| Empresa   | Compuesto 3 años | Último año | Consenso 1 / 2 | Valor antes | Valor ahora | P/V antes → ahora |
| --------- | ---------------- | ---------- | -------------- | ----------- | ----------- | ----------------- |
| NVO (DKK) | 20,4 %           | 6,4 %      | 0,8 / 1,7 %    | 1.142,18    | 464,88      | 0,24 → 0,60       |
| LLY       | 31,7 %           | 44,7 %     | 40,9 / 16,5 %  | 1.565,65    | 1.034,88    | 0,86 → 1,30       |
| GE        | 16,3 %           | 18,5 %     | 11,0 / 11,7 %  | 193,53      | 158,71      | 1,86 → 2,27       |
| CRWD      | 29,0 %           | 21,7 %     | 26,4 / 24,0 %  | 54,32       | 45,19       | 4,78 → 5,75       |
| META      | 19,9 %           | 22,2 %     | 27,8 / 22,0 %  | 843,53      | 957,44      | 0,87 → 0,77       |
| MSFT      | 16,1 %           | 17,8 %     | 19,4 / 20,8 %  | 458,41      | 550,98      | 1,02 → 0,85       |
| PLTR      | 32,9 %           | 56,2 %     | 91,1 / 55,1 %  | 23,21       | 47,30       | 8,97 → 4,40       |
| NVDA      | 100,0 %          | 65,5 %     | 96,1 / 71,7 %  | 260,38      | 508,99      | 0,54 → 0,28       |

SPOT (`fcff_base`): 359,65 → 346,25 EUR. MU corre hoy por ciclo y RDDT no llega a
método; no usan esta regla.

La regla no acerca el valor al precio en todas: aleja a NVDA, porque el consenso casi
duplica sus ventas y el modelo sostiene su margen actual los diez años. Ese supuesto de
margen, no el crecimiento, es lo que queda por medir en una empresa en su pico.
