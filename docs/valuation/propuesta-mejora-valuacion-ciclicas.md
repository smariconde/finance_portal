# Propuesta de mejora del motor de valuación de Torii (`smariconde/finance_portal`) a partir del caso Micron ($MU)

**Fecha:** 19/12/2026 (hora Argentina, UTC-3)  
**Repo analizado (solo lectura):** `smariconde/finance_portal` (branch `main`)  
**Fuentes contrastadas:**

- Corrida actual de Torii para `company:MU` (`asOf: 2026-12-18`, `knownAt: 2026-12-19T15:11:46.418Z`, cierre USD 806,37, valor base USD 449,46, bear USD 203,40, bull USD 1.316,41).
- Article completo de `@JohnGalt_is_www` «Entendiendo los números de Micron $MU» (19/12/2026, post `2134256206160036206`).
- Universo completo de cíclicas en Torii (`method = normalized_fcff`): `CAT`, `F`, `MU` y `TSLA`.
- Auditoría asistida con Codex CLI (`gpt-6.2-sol`, `model_reasoning_effort=high`) en modo solo lectura sobre el repo.

---

## 1. Diagnóstico: qué explica realmente la brecha en $MU (y qué pasa hoy en el código)

Primero, un dato actualizado importante: Torii ya tiene una corrida con `asOf: 2026-12-18` (`knownAt: 19/12/2026 12:11 AR`) que toma el cierre de **USD 806,37** (`P/V = 1,794`), pero el valor intrínseco casi no se movió respecto del 24/11 (**USD 449,46** vs USD 449,15). El motivo está en cinco decisiones concretas del código:

1. **Base anual congelada en FY26 (03/09/2026), sin TTM ni balance trimestral del 17/12:**
   - `assessBasePeriod` (`src/modules/valuation/application/assess-company.ts:751–799`) aplica el TTM de `ADR 0081` (`docs/architecture/adr/0081-ttm-base-period.md`) **solo a `fcff_base`** (`recommendedMethod !== VALUATION_METHOD`, línea 777). Para `normalized_fcff` devuelve directo el ejercicio anual.
   - Por eso `baseRevenue` sigue en **USD 133.188M** (FY26 cerrado el `2026-09-03`) y el primer período proyectado cierra el `2027-09-03`. El balance del 17/12/2026 (Q1 FY27) no entra en flujos ni en el puente de caja/deuda/leases (`src/modules/valuation/domain/normalization.ts:1004–1045`, `src/modules/valuation/domain/capitalization-bridge.ts:553–595`).

2. **Crecimiento de ventas clavado en 3,96% los 10 años (ignorando el consenso de `ADR 0085`):**
   - `MU` entra en `normalized_fcff` por una declaración manual por CIK (`src/modules/valuation/application/declared-profiles.ts:6–24`, único ticker declarado hoy).
   - `derived-assumptions-3.0.0` (`docs/architecture/adr/0085-consensus-near-term-growth.md`, `src/modules/valuation/domain/derived-assumptions.ts:63–68`) ya toma el consenso de ventas de Alpha Vantage para años 1 y 2 —pero el ensamblador lo reserva solo para `fcff_base` (`src/modules/valuation/application/assemble-valuation-snapshot.ts:327–377`).
   - En cíclicas, `applyDerivedCycle` (`src/modules/valuation/domain/derived-cycle.ts:248–319`, específicamente líneas 309–313) **sobrescribe `revenueGrowth` de los 10 años con `assumptions.terminal.growth`** (= tasa libre de riesgo, **3,96%**). Esa decisión nació en `ADR 0059` (Decisión 3, líneas 58–76) para evitar que el rebote 2020–2025 de commodities maduras como `FCX` y `CVX` se leyera como crecimiento secular; aplicada sin matices a cíclicas con crecimiento secular/IA (`MU`, `TSLA`), aplasta el volumen y las ventas cercanas.

3. **Normalización de margen EBIT muy abrupta y sin vínculo con capex/capacidad:**
   - El margen EBIT ajustado implícito del año base es ~**76,41%** (el **58,62%** del año 1 ya es el primer escalón de convergencia: `76,41% → 58,62% → 40,82% → 23,03%` en 3 años).
   - `deriveCycleNormalization` (`src/modules/valuation/domain/cycle-normalization.ts:61–141`) usa el **promedio simple** de los últimos 5–10 años ajustados (incluyendo pérdidas), con `convergenceYears = 3` y `marginShift = null` (`src/modules/valuation/domain/derived-cycle.ts:228–230`).
   - La reinversión usa `Δventas / sales_to_capital` (`1,18` en MU, `src/modules/valuation/domain/fcff.ts:169–199`): no modela capex comprometido de fábricas ni distingue caída de ventas por precio vs por volumen (si caen las ventas por precio, la fórmula puede incluso liberar caja en papel mientras la empresa invierte USD 50B/año en capex).

4. **Bug real detectado en `drivers` y `market-implied` para trayectorias convergentes:**
   - En `mu_drivers.json`, sobre una base de **USD 449,46**, mover `ebitMarginPct` ±1 pp da **USD 384,11** (abajo) y **USD 418,40** (arriba) —**ambos por debajo de la base**— y mover `discountRatePct` ±0,5 pp da **USD 379,59** y **USD 338,23** —también **ambos por debajo de la base**.
   - Causa exacta en código: `withMargin` (`src/modules/valuation/domain/driver-scenario.ts:147–156`) reemplaza toda la trayectoria de márgenes (58,62% → 40,82% → 23,03%) por un margen plano desde el año 1, y `compute` (`driver-scenario.ts:186–195`) reemplaza toda la curva de WACC (10,58% → 8,28%) por una tasa plana incluyendo el terminal. `market-implied.ts` tiene la misma distorsión de forma.

5. **Falta de visibilidad del puente de capitalización y fechas en `owner-mcp`:**
   - El motor `fcff.ts` (`src/modules/valuation/domain/fcff.ts:249–348`) sí calcula y guarda EV intrínseco, deuda, caja, leases, opciones de empleados, equity value y acciones diluidas.
   - Sin embargo, `valuation-projection.ts` (`src/modules/owner-mcp/application/valuation-projection.ts:225–265`) y `companies-dataset.ts` (`src/modules/owner-mcp/application/companies-dataset.ts:260–357`) omiten el puente y las fechas exactas de cada filing (`periodEnd`, `acceptedAt`). Por eso desde MCP no se puede auditar deuda neta, acciones ni confirmar qué 10-Q/10-K entró.

---

## 2. Qué SÍ aprender de JohnGalt y qué NO conviene copiar

### Qué SÍ es una lección válida

- **Descomponer la cíclica en drivers económicos (precio, volumen/crecimiento secular, duración del ciclo, capex/capacidad):** no todas las cíclicas son commodities maduras sin crecimiento de volumen; forzar crecimiento = tasa libre de riesgo desde el año 1 subestima fuerte los primeros años cuando hay expansión real de demanda/capacidad.
- **Datos frescos y horizonte cercano informado:** si el mercado ya conoce la guía o el consenso de FY1–FY2 y un trimestre reciente, valuar desde un 10-K viejo a 3,96% de crecimiento deja al modelo ciego al punto del ciclo en el que está parado.
- **Transparencia de acciones y estructura de capital:** cualquier comparación seria necesita ver explícitamente EV, deuda neta, caja, opciones y acciones diluidas (aunque las recompras no se sumen dos veces).

### Qué NO conviene copiar en Torii

- **Precios futuros sin descontar:** los USD 2.200–3.000 de JohnGalt son precios objetivo en 2027–2030, no valor presente hoy. Torii debe mantener el descuento a WACC/Ke.
- **P/E fijo de salida (10x) sobre utilidad neta de un año:** un múltiplo fijo no garantiza coherencia entre crecimiento, ROIC y reinversión, y mezcla margen bruto (87%→69%) con utilidad neta sin un puente explícito de NOPAT y capex.
- **Asumir 100% del FCF recomprando acciones a precio fijo (USD 800):** en un DCF de FCFF, toda la caja operativa libre ya está descontada en el valor presente de la firma. Reducir además el conteo de acciones con esa misma caja **cuenta el flujo dos veces** (solo existe transferencia de valor si la empresa recompra sostenidamente por debajo de su valor intrínseco, lo cual es una hipótesis de desarbitraje muy fuerte, no un default prudente de valuación).

---

## 3. Propuesta priorizada de mejoras generales del sistema

Ninguna mejora es un ajuste ad hoc para $MU. Todas aplican al sistema completo y deben validarse sobre las 4 cíclicas activas (`CAT`, `F`, `MU`, `TSLA`) más los casos históricos que motivaron `ADR 0059` (`FCX`, `CVX`).

| Prioridad                      | Mejora                                                                                | Problema general que resuelve                                                                                                                                                                             | Archivos / ADRs a tocar                                                                                                                                                                                                                               | Riesgos y validación                                                                                                                                                                                                                                                                                                                                                                                                                           |
| ------------------------------ | ------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **1 (MVP / PR #1)**            | **Exponer puente de capitalización y fechas congeladas en `owner-mcp`**               | Hoy MCP oculta EV, deuda, caja, leases, opciones, acciones diluidas y fechas por bloque, impidiendo auditar cualquier FCFF o saber si entró el último 10-Q/10-K.                                          | `src/modules/owner-mcp/application/valuation-projection.ts:225–265`, `src/modules/owner-mcp/domain/mcp-tool-catalog.ts:35–52`, `docs/runbooks/owner-mcp.md:158–181`, tests en `valuation-projection.test.ts`.                                         | Riesgo bajo (solo lectura, aditivo bajo `portal-mcp-tools-2.1.0`). **Validación:** EV + puente = equity y equity / acciones = `valuePerShare` al centavo en `CAT`, `F`, `MU`, `TSLA` y un control `fcff_base`; hashes intactos.                                                                                                                                                                                                                |
| **2 (PR #2)**                  | **Arreglar `driver-scenario` y `market-implied` para trayectorias convergentes**      | Hoy los shocks de margen y WACC aplanan toda la curva y dan valores inconsistentes (en MU, +1 pp y −1 pp de margen caen ambos debajo de la base).                                                         | `src/modules/valuation/domain/driver-scenario.ts:147–195`, `src/modules/valuation/domain/market-implied.ts:422–465`, sus tests y oráculos.                                                                                                            | Riesgo bajo-medio (cambia lecturas de sensibilidad/implícito, no el valor base ni sus hashes). **Validación:** shock `0` debe reproducir exactamente la base; mover margen objetivo reconstruye la convergencia; mover WACC desplaza la curva en paralelo; tests en las 4 cíclicas.                                                                                                                                                            |
| **3 (PR #3 — core valuación)** | **`derived-cycle-2.0.0`: consenso cercano (FY1–2) con reversión controlada de ciclo** | Evita clavar las ventas en la tasa libre de riesgo desde el año 1 cuando hay aceleración o contracción real (ej. MU, TSLA), sin caer en el error de `ADR 0059` de extrapolar rebotes de ciclo por 5 años. | Nuevo `ADR` (sucesor parcial de `0059`/`0085`), `src/modules/valuation/domain/derived-cycle.ts:248–319`, `src/modules/valuation/application/assemble-valuation-snapshot.ts:327–377,606–624`, `src/modules/valuation/domain/policy-checks.ts:454–523`. | **Riesgo principal:** volver solo la _tasa_ a la libre de riesgo en el año 3 perpetúa el _nivel_ de ventas del pico del ciclo. **Validación:** corrida en sombra comparando (a) regla actual, (b) consenso FY1–2 + tasa terminal, (c) consenso FY1–2 + reversión parcial de nivel/margen; backtest con vintages históricos midiendo error de ventas y FCFF realizados (no solo acercarse al precio) en `CAT`, `F`, `MU`, `TSLA`, `FCX`, `CVX`. |
| **4**                          | **Habilitar año base TTM (`ADR 0081`) para `normalized_fcff` con historia anual**     | Evita que una cíclica quede hasta 11 meses desactualizada tras un 10-Q clave (como el balance del 17/12 de MU), manteniendo la historia de ciclo en base anual comparable.                                | `src/modules/valuation/application/assess-company.ts:751–799`, `src/modules/valuation/domain/cycle-normalization.ts:176–206`, `docs/architecture/adr/0081-ttm-base-period.md`.                                                                        | **Riesgo:** un TTM de pico infla la base si no se reconcilia bien con el año 1 de consenso o con la convergencia de margen. Probar cierres 52/53 semanas, deuda/leases de distinta fecha y financieras cautivas (`CAT`, `F`).                                                                                                                                                                                                                  |
| **5**                          | **Escenarios de persistencia de margen y capex/reinversión cíclica**                  | Hoy el promedio simple de 5–10 años y `sales_to_capital` fijo no distinguen caída de precio vs volumen ni ciclos con capex comprometido alto.                                                             | `src/modules/valuation/domain/cycle-normalization.ts`, `src/modules/valuation/domain/scenarios.ts:294–327`, `docs/architecture/adr/0042-cycle-normalized-fcff.md`.                                                                                    | **Riesgo:** sobreajustar a booms recientes y perder disciplina conservadora. Validar fuera de muestra contra la media simple antes de cambiar el default; mantener versionado explícito (`cycle-fcff-2.0.0`).                                                                                                                                                                                                                                  |

---

## 4. Texto listo para un primer PR en `smariconde/finance_portal`

Recomiendo arrancar con un **PR #1 chico, limpio y sin riesgo de regresión** que destrabe la auditabilidad completa (puente EV → Equity → acciones + fechas de filings en `owner-mcp`), y a continuación el **PR #2** (bug de `driver-scenario`/`market-implied`) y el **PR #3** (ADR + implementación de `derived-cycle-2.0.0` con backtest).

### Título sugerido del PR #1

`feat(owner-mcp): exponer puente de capitalización y fechas congeladas en valuaciones FCFF`

### Cuerpo sugerido del PR #1

```markdown
## Contexto

Al auditar la valuación de Micron ($MU) en Torii frente a modelos externos, detectamos que `get_record company:<ticker>` (tanto en `view=full` como en `view=evidence`) omite el puente de capitalización (EV intrínseco, deuda financiera, caja excedente, leases, opciones de empleados, equity value y denominador de acciones diluidas) y las fechas exactas (`periodEnd`, `acceptedAt`) de los filings usados en cada bloque.

El motor `fcff.ts` ya calcula y persiste todos estos datos en el snapshot y el resultado, pero la proyección de `owner-mcp` los descarta. Eso impide reconciliar el valor por acción o verificar desde MCP si un 10-Q/10-K reciente (por ejemplo, tras un balance trimestral) entró o no en la corrida.

## Alcance

- Agregar un bloque aditivo y versionado `valuationAudit` en `get_record company:<ticker>` (`view=evidence`) para corridas FCFF (`fcff_base`, `normalized_fcff`, `fcff_three_stage`, `revenue_margin_survival`):
  - Tipo de año base (`annual` o `ttm`) y fechas exactas (`periodEnd`, `acceptedAt`) de los filings de flujos y balance por bloque.
  - Puente completo: `enterpriseValue`, deuda financiera, caja excedente, leases, reclamos de empleados/minoritarios, `equityValue` y `dilutedShares` (distinguiendo faltante, ausencia declarada y cero reportado).
- Actualizar versión del catálogo MCP (`portal-mcp-tools-2.1.0`) y documentación del contrato.
- Sin cambios en el motor de cálculo ni en los hashes de corridas existentes.

## Archivos a tocar

- `src/modules/owner-mcp/application/valuation-projection.ts` (líneas 225–265)
- `src/modules/owner-mcp/application/valuation-projection.test.ts`
- `src/modules/owner-mcp/domain/mcp-tool-catalog.ts` (líneas 35–52)
- `docs/runbooks/owner-mcp.md` (líneas 158–181)

## Criterios de aceptación

- [ ] En `CAT`, `F`, `MU`, `TSLA` y un control `fcff_base` TTM: `EV + puente = equityValue` y `equityValue / dilutedShares = valuePerShare` bajo la política decimal del motor.
- [ ] Las fechas por bloque coinciden con los hechos congelados del snapshot (anual, TTM y fallback por bloque).
- [ ] Corridas rechazadas y fuentes con derechos restringidos conservan su comportamiento actual.
- [ ] `inputHash` y `resultHash` de las corridas existentes permanecen idénticos.

## Próximos pasos (PRs separados)

- **PR #2:** Corregir `driver-scenario.ts` y `market-implied.ts` para que los shocks de margen y WACC respeten las trayectorias convergentes (hoy en `MU` tanto +1 pp como −1 pp de margen caen por debajo de la base).
- **PR #3:** ADR + prueba en sombra de `derived-cycle-2.0.0` (consenso cercano FY1–2 con reversión controlada de ciclo + evaluación de TTM para `normalized_fcff`), validado con backtest sobre `CAT`, `F`, `MU`, `TSLA`, `FCX` y `CVX`.
```
