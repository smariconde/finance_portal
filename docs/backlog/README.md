# Backlog ejecutable

- Estado: activo desde el cierre de Fase 0
- Owner: propietario técnico del repositorio
- Autoridad de fase: [`06_PHASED_ROADMAP.md`](../finance-portal-masterplan/06_PHASED_ROADMAP.md)
- Contratos transversales: [threat model](../security/threat-model.md) e
  [interface foundations](../design/interface-foundations.md)

## Propósito y reglas

Este tracker convierte el roadmap en unidades pequeñas, ordenadas y verificables.
No reemplaza el estado de las fases ni autoriza trabajo por sí solo: el roadmap
decide qué fase está activa y este archivo decide qué issue de esa fase sigue.

- Sólo puede existir un issue `in_progress`.
- Un issue pasa a `done` únicamente con sus criterios de aceptación y evidencia.
- `ready` identifica el único próximo slice autorizado; `queued` conserva el orden
  futuro y `blocked` exige una causa y condición de salida explícitas.
- Cada cambio que cierre un issue actualiza este archivo y el registro de sesiones
  del roadmap en la misma entrega.
- Una dependencia estructural, proveedor real, gasto, recurso externo o cambio de
  exposición necesita su gate o ADR antes de comenzar.
- Los IDs `TM-*` y `UI-*` son controles transversales, no features opcionales.

## Tracker activo

|    Orden | Issue                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | Estado           | Resultado verificable                                                                                                                                                                                                                          | Dependencias       |
| -------: | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------ |
|        1 | `F1-01`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | `done`           | Shell y health navegables con estados honestos, sin DB, proveedor real, mutación ni rutas que simulen datos.                                                                                                                                   | Fase 0 `done`      |
|        2 | `F1-02`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | `done`           | PostgreSQL/Drizzle y repositorios base con aislamiento explícito entre fixture demo y storage personal.                                                                                                                                        | `F1-01`            |
|        3 | `F1-UI-01`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | `done`           | Fundación shadcn/Base UI y superficies existentes migradas a un workspace financiero estándar.                                                                                                                                                 | `F1-02`            |
|        4 | `F1-03`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | `done`           | Registro de fuentes, corridas de ingesta y fake provider determinista cubiertos por contratos.                                                                                                                                                 | `F1-UI-01`         |
|        5 | `F1-04`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | `done`           | Una empresa fixture recorre identidad completa, provenance y consulta point-in-time sin look-ahead.                                                                                                                                            | `F1-03`            |
|        6 | `F1-05`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | `done`           | FCFF base y sensibilidad se calculan en dominio puro con snapshot y hash reproducibles.                                                                                                                                                        | `F1-04`            |
|        7 | `F1-06`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | `done`           | Superficie de resultado y trazabilidad con fuentes, freshness, supuestos y sensibilidad accesibles.                                                                                                                                            | `F1-05`            |
|        8 | `F1-07`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | `done`           | Unit, contract y E2E prueban el flujo personal, runtime trabado, teclado y mobile.                                                                                                                                                             | `F1-06`            |
|        9 | `F1-08`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | `deferred`       | Walkthrough del owner sobre el runtime personal registra hallazgos y cierra el gate de Fase 1.                                                                                                                                                 | `F1-07`            |
|       10 | `F2-01`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | `done`           | Acceso personal remoto habilitado en produccion, con los tests de frontera invertidos a proposito.                                                                                                                                             | ADR 0008           |
|       11 | `F2-02`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | `done`           | Universo S&P 500 con identidad completa: issuer, security, listing, simbolo vigente y CIK.                                                                                                                                                     | `F2-01`            |
|       12 | `F2-03`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | `done`           | SEC EDGAR integrada: companyfacts publicado como observaciones point-in-time, con aceptación, vintages y cuarentena.                                                                                                                           | `F2-02`            |
|       13 | `F2-04`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | `done`           | Corporate actions con vigencia: splits, cambios de símbolo, sucesiones de CIK, delistings y fusiones.                                                                                                                                          | `F2-03`            |
|       14 | `F2-05`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | `done`           | Backfill y refresh durable con presupuesto, cursor, lease y recuperación verificables.                                                                                                                                                         | `F2-04`            |
|       15 | `F2-06`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | `done`           | Golden fixtures desde extractos reales congelados, en reemplazo de `FixtureCo` como oráculo de regresión.                                                                                                                                      | `F2-03`            |
|       16 | `F2-07`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | `done`           | Gate de Fase 2 verificado sobre datos reales: contrato point-in-time auditado, 30 empresas reconciliadas y validación semántica decidida.                                                                                                      | `F2-06`            |
|       17 | `F7-02`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | `done`           | El sector como clasificación declarada y versionada, con la población resuelta al `as_of`.                                                                                                                                                     | Fase 2             |
|       18 | `F7-01`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | `done`           | Precios diarios crudos por security, con splits y dividendos fechados y la base de ajuste declarada.                                                                                                                                           | Fase 2             |
|       19 | `F7-03`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | `done`           | Registro CEDEAR de los dos emisores, con cada CEDEAR como security propia y el subyacente resuelto contra el grafo.                                                                                                                            | `F7-02`            |
|       20 | `F7-04`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | `done`           | Catálogo de métricas acotado a las matrices y `sortino-1.0.0` puro sobre base total return, con los parámetros decididos por el owner.                                                                                                         | `F7-03`            |
|       21 | `F7-05`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | `done`           | Matriz de riesgo por sector al `as_of`: referencia `^SP500TR` en la misma base, recta nombrada, CEDEAR, nulos con motivo y consulta acotada.                                                                                                   | `F7-04`            |
|       22 | `F7-08`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | `done`           | La matriz es a hoy y, al abrirla, descarga sólo los precios que le faltan, como job durable con progreso, sin bucles y sin pasar la cuota.                                                                                                     | `F7-05`            |
|       23 | `F7-06`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | `done`           | Descarga CSV personal de la matriz con valores exactos, nulos, definiciones, versiones y atribucion de las fuentes.                                                                                                                            | `F7-05`            |
|       24 | `F7-07`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | `done`           | Degradacion, reconciliacion y quality score explicable de la matriz.                                                                                                                                                                           | `F7-05`            |
|       25 | `F3-01`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | `done`           | Selector determinista de arquetipo con reglas explícitas, requisitos y rechazo de métodos no admitidos.                                                                                                                                        | Fase 7 `done`      |
|       26 | `F3-02`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | `done`           | Perfil de completitud medido por empresa sobre los datos que existen, sin estimar lo ausente.                                                                                                                                                  | `F3-01`            |
|       27 | `F3-03`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | `done`           | Nivel de rigor derivado de la completitud y declarado en la corrida, recalculado por el motor.                                                                                                                                                 | `F3-02`            |
|       28 | `F3-04`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | `done`           | Datasets Damodaran versionados y fechados: ERP implícita, betas por industria, riesgo país y rating sintético.                                                                                                                                 | Fase 7 `done`      |
|       29 | `F3-05`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | `done`           | Mapeo empresa → industria de Damodaran por SIC, con la ambigüedad nombrada y resuelta sólo por declaración del owner.                                                                                                                          | `F3-04`            |
|       30 | `F3-06`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | `done`           | Costo de capital bottom-up con componentes fechados, recalculado por el motor en cada corrida.                                                                                                                                                 | `F3-05`            |
|       31 | `F5-01`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | `done`           | Controles de la capa IA antes de la primera llamada: egress `POST` con credencial, fuentes registradas, gasto en dólares, breaker y escalera.                                                                                                  | Fase 3 `done`      |
|       32 | `F5-02`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | `done`           | Guard server-side de la capa IA: sólo existe en `personal` y ninguna clave llega al browser, probado sobre el build.                                                                                                                           | `F5-01`            |
|       33 | `F5-03`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | `done`           | Industria ambigua resuelta con secciones dirigidas del 10-K, policy determinista y aserción persistida, medida sobre las 16 ambiguas.                                                                                                          | `F5-02`            |
|       34 | `F5-04`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | `done`           | Tavily como último recurso de la industria cuando el 10-K no alcanza: extractos sin abrir URLs, evidencia no confiable y medida con los evals.                                                                                                 | `F5-03`            |
|       35 | `F5-05`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | `done`           | Mix geográfico de ingresos transcripto del 10-K por la IA con policy determinista y lock del owner; el CRP del WACC se pondera por operaciones y el motor lo recalcula.                                                                        | `F5-03`            |
|       36 | `F5-06`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | `done`           | Replay de una corrida con industria y mix propuestos por la IA: reproduce ambos hashes desde el snapshot sin volver a llamar al modelo.                                                                                                        | `F5-05`            |
|       37 | `F5-07`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | `done`           | Evals de injection, citas, abstención, schema, costo y corrección sobre las dos tareas de la capa IA.                                                                                                                                          | `F5-06`            |
|       38 | `F4-01`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | `done`           | Capitalización de arrendamientos operativos e I+D con puente auditable sobre EBIT, capital invertido y deuda, recalculado por el motor.                                                                                                        | Fase 3             |
|       39 | `F4-02`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | `done`           | Regla terminal `g <= risk_free_rate` en el check y en cada celda de la sensibilidad, con la libre de riesgo de la corrida; `fcff-1.2.0` sin reescribir corridas.                                                                               | `F4-01`            |
|       40 | `F4-03`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | `done`           | Normalización reported/adjusted del ejercicio base: capital invertido, deuda, caja, tasa y cargos no recurrentes con libro de ajustes; el puente sale del libro.                                                                               | `F4-01`            |
|       41 | `F4-04`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | `done`           | Escenarios bear/base/bull como conjuntos coherentes de supuestos en el mismo snapshot, recalculados enteros por el motor y sometidos a los mismos checks que la base.                                                                          | `F4-03`            |
|       42 | `F4-05`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | `done`           | Probabilidad de fracaso del rating sintético con recupero sobre el capital en libros, y opciones de empleados valuadas con Black-Scholes ajustado por dilución y restadas del equity, con básicas + RSU como denominador.                      | `F4-03`            |
|       43 | `F4-06`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | `done`           | Bancos/aseguradoras, cíclicas/commodities, pérdidas/high growth y REIT entregados como experimentales con gates independientes. Holdings/SOTP y distress diferidos hasta demanda observada.                                                    | `F4-04`, `F4-05`   |
|       44 | `F6-01`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | `done`           | Corrida por ticker encolada con estado; la acción evalúa lo guardado y nombra el hueco, sin valor ni red durante el render.                                                                                                                    | Fase 4, Fase 5     |
|       45 | `F6-07`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | `done`           | Supuestos `fcff_base` derivados de lo guardado por una regla versionada; el job arma el snapshot, corre el motor y registra la corrida, o nombra el faltante.                                                                                  | `F6-01`            |
|       46 | `F6-02`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | `done`           | Historial de corridas: volver a ver, refrescar lo que cambió y comparar contra la anterior sin sobrescribirla.                                                                                                                                 | `F6-07`            |
|       47 | `F6-03`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | `done`           | Superficie de resultado sobre empresa real con nivel de rigor, provenance y supuestos distinguidos de los hechos.                                                                                                                              | `F6-02`            |
|       48 | `F6-04`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | `done`           | Acceso CEDEAR en el resultado: programa, depositario, estado y ratio al corte de la corrida, y el valor por CEDEAR en USD.                                                                                                                     | `F6-02`            |
|       49 | `F6-05`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | `done`           | Ingesta bajo demanda de la ventana de fundamentals que falta, con presupuesto, reanudación y auditoría point-in-time del sujeto.                                                                                                               | `F6-01`            |
|       50 | `F6-08`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | `done`           | Precio del CEDEAR en BYMA y valor por CEDEAR en pesos con el CCL implícito del propio CEDEAR, con su ADR de fuente.                                                                                                                            | `F6-04`            |
|       51 | `F6-09`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | `done`           | Precio de mercado al `as_of` de la corrida y DCF inverso por driver: qué crecimiento, margen, ROIC terminal o tasa exige el precio, al lado de lo que la empresa mostró.                                                                       | `F6-03`            |
|       52 | `F6-10`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | `done`           | `derived-assumptions-2.0.0`: ROIC terminal por regla con el dataset de Damodaran, crecimiento por tendencia y escenarios bear/bull derivados.                                                                                                  | `F6-09`            |
|       53 | `F6-11`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | `done`           | Lectura cualitativa de la IA sobre lo que exige el precio: plausibilidad por driver con citas del 10-K verificadas, sin mover el valor.                                                                                                        | `F6-09`            |
|       54 | `F6-12`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | `done`           | Flujo de valuación en un solo lugar por ticker: pedir, ver el estado y leer el resultado sin saltos, con la jerarquía orientada a decidir.                                                                                                     | `F6-09`            |
|       55 | `F6-13`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | `done`           | La corrida le pide a la IA lo cualitativo que falta —industria ambigua, opciones de empleados, mix— con las tareas y topes de sus comandos, y valúa con lo aceptado en un job con corte nuevo.                                                 | `F6-05`            |
|       56 | `F6-14`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | `done`           | La selección y la serie leen los conceptos que los filers usan de verdad, los intereses salen de una receta con bases nombradas y una ventana vieja se baja otra vez.                                                                          | `F6-13`            |
|       57 | `F6-15`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | `done`           | Deuda cero con evidencia y EBIT sin resultado operativo en el puente, congelados en el snapshot y recalculados por el motor.                                                                                                                   | `F6-14`            |
|       58 | `F6-16`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | `done`           | Opciones de empleados robustas: nota bien elegida, etiqueta de ejercicio de los minoristas, XBRL como respaldo y valuación sin restar opciones cuando no hay nada.                                                                             | `F6-14`            |
|       59 | `F6-06`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | `done`           | Despliegue remoto: Postgres hosteada, protección de la plataforma verificada y walkthrough del owner sobre una valuación real.                                                                                                                 | `F6-08`            |
|       60 | `F8-01`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | `done`           | Pipeline fiscal-aligned point-in-time de precio, market cap, net income, EPS y acciones para los filers del sector elegido, sin cargar el universo.                                                                                            | Fase 6             |
|       61 | `F6-17`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | `done`           | Resultado de la valuación legible: veredicto precio contra valor, lo que exige el precio en palabras, historia reportada de la empresa, cadena del valor y auditoría plegada.                                                                  | `F6-12`            |
|       62 | `F6-18`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | `done`           | Cíclicas y commodities valuadas desde la app: el job deriva el snapshot de margen de ciclo y la página lee corridas `normalized_fcff`.                                                                                                         | `F6-17`            |
|       63 | `F6-19`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | `done`           | Contexto de la brecha: precio sobre valor de la empresa frente a su sector y a todo lo valuado, y múltiplos contra el sector.                                                                                                                  | `F6-18`, `F8-01`   |
|       64 | `F6-20`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | `done`           | Bancos y aseguradoras valuados desde la app: el job deriva el snapshot de exceso de retorno sobre el patrimonio.                                                                                                                               | `F6-18`            |
|       65 | `F6-21`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | `done`           | Empresas en pérdidas o de alto crecimiento valuadas desde la app: el job deriva el snapshot de ventas a margen con supervivencia.                                                                                                              | `F6-20`            |
|       66 | `F6-22`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | `done`           | REIT desde la app con negativa trazable: el job selecciona `affo_nav`, verifica base y accession y nombra lo que falta; sin caso positivo (27 REIT medidos).                                                                                   | `F6-21`            |
|       67 | `F8-02`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | `done`           | Vista principal market cap vs EPS con sesgo de recompras visible y vistas alternativas con puente de dilución.                                                                                                                                 | `F8-01`            |
|       68 | `F6-23`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | `done`           | Financiera cautiva separada (ADR 0082): deuda e interés industriales leídos del instance XBRL del 10-K por miembro declarado; CAT y GM con corrida, DE, TXT y PCAR con motivo nombrado.                                                        | `F6-18`            |
|       69 | `F6-24`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | `done`           | Año base TTM al último 10-Q (`ttm-base-period-1.0.0`, ADR 0081): flujos con sus tres patas, balance por bloques y caída a anual con motivo.                                                                                                    | `F6-22`            |
|       70 | `F6-25`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | `done`           | Ficha de la empresa: múltiplos elegidos por arquetipo y su historia reportada en barras, calculados con datos propios.                                                                                                                         | `F6-19`            |
|       71 | `F6-26`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | `done`           | Logo guardado medido y descartado (Wikidata + Hunter: 48 % útil contra 100 % de logo.dev); queda logo.dev en el navegador con su caché de 24 h y una URL por ticker, y monograma.                                                              | `F6-25`            |
|       72 | `F6-27`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | `done`           | Matriz de riesgo con logos, CEDEAR diferenciado y referencia S&P 500 destacada; CI quality y E2E del PR #81 aprobados.                                                                                                                         | `F6-26`            |
|       73 | `F7-09`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | `blocked`        | Extracto literal del Item 1 del 10-K en el punto seleccionado, con filing y fecha; publicación por cita elegida y comprobada contra el documento SEC.                                                                                          | `F7-05`            |
|       74 | `F6-28`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | `done`           | Lectura rápida: carga visible en cada acción lenta, cabecera de indicadores, una línea por sección con ⓘ, exigencias del precio dibujadas y referencia S&P 500 liviana.                                                                        | `F6-27`            |
|       75 | `F6-29`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | `done`           | Consenso de Alpha Vantage como cadenas de revisiones (ADR 0083), P/E forward NTM y PEG a un año desde la primera captura, captura al abrir la valuación y umbral del owner como línea.                                                         | `F6-25`            |
|       76 | `F8-03`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | `done`           | Matriz de divergencias con filtros y detalle que conservan el valor crudo de los outliers, con su equivalente accesible.                                                                                                                       | `F8-02`            |
|       77 | `F8-04`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | `done`           | Golden y property tests de las divergencias: splits, restatements, negativos, outliers, tolerancias y look-ahead.                                                                                                                              | `F8-03`            |
|       78 | `F9-01`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | `done`           | Catálogo y vintages BCRA v4 con fallo seguro ante cambios de esquema, conservando release, unidad, frecuencia y revisión.                                                                                                                      | Fase 8 `done`      |
|       79 | `F9-02`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | `done`           | Nominal y monetario publican transformaciones auditables (real por inflación o CER, en dólares por el mayorista) y fechas propias por serie.                                                                                                   | `F9-01`            |
|       80 | `F9-03`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | `done`           | Cambiario usa fuentes oficiales con fecha propia por serie.                                                                                                                                                                                    | `F9-02`            |
|       81 | `F9-07`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | `done`           | CCL implícito diario por pares ADR declarados y verificados, con la conversión «dólar CCL» al lado de la oficial y la brecha visible.                                                                                                          | `F9-03`            |
|       82 | `F9-04`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | `done`           | Actividad del INDEC (EMAE y 16 sectores), totales del ICA, IMIG y PIB nominal con revisiones por punto, signos del INDEC y ratios compatibles; conciliados con lo publicado.                                                                   |
|       83 | `F9-06`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | `done`           | Página Argentina: actividad con mapa de sectores, dólar con CCL y bandas, inflación y reservas, fiscal sobre PIB y comercio exterior, cada bloque con gráfico, tabla accesible, fuente, fecha y metodología.                                   |
|       84 | `F9-08`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | `done`           | Perfiles y conciliación del INDEC ampliado; el catálogo visible se retiró después por falta de una pregunta de inversión.                                                                                                                      |
|       85 | `F9-16`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | `done`           | Posición del mayorista dentro de la banda del mismo día; conserva valores fuera del rango y ausencia con motivo.                                                                                                                               | `F9-03`            |
|       86 | `F9-17`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | `done`           | ITCRM diario del BCRA como índice real multilateral con historia, base, metodología y vintages observadas; lectura sin señal de inversión. Publicado y comprobado en Production el 2026-11-17.                                                 | `F9-16`            |
|       87 | `F9-18`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | `done`           | REM mensual contra IPC observado, con pronóstico anterior al dato y error en puntos porcentuales. La ronda de octubre se publicó y comprobó en Production el 2026-11-17.                                                                       | `F9-17`, `F9-01`   |
|       88 | `F9-19`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | `done`           | Decidir la fuente, definición, procedencia y derechos del riesgo país en una ADR antes de autorizar ingesta o gráfico. ADR 0080: Ámbito directo, `owner_accepted` sólo personal, EMBI+ → EMBIGD fechado el 2025-09-30.                         | `F9-18`            |
|       89 | `F9-09`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | `queued`         | Composición del comercio exterior del INDEC por rubro, uso y destino, con las celdas suprimidas contadas y nunca rellenadas.                                                                                                                   |
|       90 | `F9-10`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | `queued`         | Producción de petróleo y gas por pozo (Capítulo IV) agregada por empresa y cuenca, enlazada a las entidades del grafo.                                                                                                                         |
|       91 | `F9-11`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | `queued`         | Resultado financiero y ejecución presupuestaria con fuente vigente o identidad declarada, nunca una serie vacía leída como cero.                                                                                                               | `F9-07`            |
|       92 | `F9-12`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | `done`           | `/argentina` se actualiza sola al abrirse: un job durable por fuente con sólo lo atrasado según su cadencia, progreso visible y fallas con «Reintentar».                                                                                       |
|       93 | `F9-13`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | `done`           | `/argentina` se recorre: lectura por punto con mouse, toque y teclado, rangos hasta toda la historia con cierre de mes, escala log, comparación A→B, gobiernos y regímenes fechados y vista por gobierno.                                      | `F9-12`            |
|       94 | `F9-05`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | `done`           | Soja: basis Rosario/Chicago con contrato, roll, BNA y conversión nombrados, estimaciones agrícolas conciliadas contra CC BY y bloque en `/argentina` que se actualiza al abrir.                                                                | `F9-04`            |
|       95 | `F9-14`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | `done`           | Gráficos de `/argentina` con cruz de lectura: horizontal hasta el eje Y con su cifra, etiqueta al costado del punto y capa fuera de Recharts, sin redibujar las series al mover el puntero.                                                    | `F9-13`            |
|       96 | `F9-15`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | `done`           | Brecha Rosario–Chicago al dólar del exportador (dólar soja, PIE y blend con su decreto) al lado de la oficial, y retenciones y cosecha marcadas en el gráfico de la soja.                                                                      | `F9-05`            |
|       97 | `F11-01`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | `done`           | ADR 0076 aceptada por el owner; alcance, threat model, roadmap y backlog enmendados; proyecto Neon `finance_portal_trading` creado.                                                                                                            | -                  |
|       98 | `F11-02`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | `done`           | Base de trading con conexión server-only, migraciones propias con rollback, rol de runtime limitado y bases local y de pruebas.                                                                                                                | `F11-01`           |
|       99 | `F11-03`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | `done`           | Conexión OAuth con Schwab: términos leídos, _Order Limit_ 0, callbacks, tokens cifrados y aviso del login semanal; sin escritura alcanzable.                                                                                                   | `F11-02`           |
|      100 | `F11-04`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | `done`           | Cuenta en vivo: posiciones, saldos, poder de compra intradía y overnight, órdenes abiertas y luz LIVE/STALE.                                                                                                                                   | `F11-03`           |
|      101 | `F11-05`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | `in_progress`    | Transacciones como hechos con revisiones y round trips FIFO en decimal que reconcilian al centavo con sus `netAmount`.                                                                                                                         | `F11-04`           |
|      102 | `F11-06`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | `in_progress`    | P&L del día en dinero y en R, y calendario por sesión de Nueva York con totales semanales y mensuales.                                                                                                                                         | `F11-05`           |
|      103 | `F11-07`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | `done`           | Diario por trade y rutina: setup, notas, plan y gráfico del trade dibujado con velas de Schwab sin guardarlas.                                                                                                                                 | `F11-05`           |
|      104 | `F11-08`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | `in_progress`    | Estadísticas en R: expectancy, profit factor y drawdown, con cortes por setup, hora, día, ticker y day o swing.                                                                                                                                | `F11-07`           |
|      105 | `F11-09`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | `in_progress`    | Planner 2 % / 6 %, barra de riesgo sobre posiciones reales y reglas propias como alertas que no bloquean.                                                                                                                                      | `F11-04`           |
|      106 | `F11-10`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | `in_progress`    | Lecciones de análisis técnico, cada setup atado a una etiqueta del diario.                                                                                                                                                                     | `F11-07`           |
|      107 | `F11-11`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | `done`           | Logos de las empresas en la cuenta, el diario y las lecciones, cargados por el navegador desde logo.dev como en valuación.                                                                                                                     | `F11-04`           |
|      108 | `F11-12`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | `done`           | Plan antes de la rueda: watchlist de ideas con stop y targets automáticos y manuales, tamaño calculado y unión al trade del diario.                                                                                                            | `F11-09`           |
|      109 | `F11-13`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | `done`           | Armador de links al screener de Finviz con un desplegable por variable y estrategias guardadas; el portal no baja datos de Finviz.                                                                                                             | `F11-01`           |
|      110 | `F11-14`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | `done`           | MCP de solo lectura para la IA del owner, decidido en su propia ADR antes de cualquier código.                                                                                                                                                 | gate de la Fase 11 |
|      111 | `F11-15`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | `done`           | El riesgo y el diario sobreviven a una tabla de trading ausente o atrasada: sin vínculos de pre-market leen planes y reglas y nombran lo que falta, en vez de caer con una referencia.                                                         | `F11-12`           |
|      112 | `F11-16`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | `done`           | Logos PNG guardados en PostgreSQL y servidos desde el portal; cuadrados redondeados junto a los tickers de trading, conservando círculos en matrices y gráficos.                                                                               | Pedido del owner   |
|      113 | `F11-17`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | `done`           | MCP de solo lectura en `/mcp` con dos secretos, catálogo `portal-mcp-tools-1.0.0` (valuaciones y diario primero) y `ownerAssistant` por fuente.                                                                                                | ADR 0078           |
|      114 | `F9-20`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | `done`           | `/argentina` marca lo nuevo desde la visita anterior: período nuevo o revisado de EMAE, IPC, REM, fiscal y comercio, leído por `system_recorded`, con la visita como sesión guardada en la base.                                               | `F9-12`, `F9-18`   |
|      115 | `F9-21`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | `done`           | Riesgo país en `/argentina` según la ADR 0080: ingesta de Ámbito con revisiones, actualización al abrir, bloque con gráfico, el cambio de índice marcado y fuente citada.                                                                      | `F9-19`            |
|      116 | `F6-30`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | `done`           | Camino de crecimiento destrabado: quebrantos del pool federal, distress con EBIT negativo y caja neta, deuda cero con tres a cinco ejercicios y la IA antes de los métodos de crecimiento; primera corrida real (MU).                          | `F6-21`            |
|      117 | `F6-31`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | `done`           | Ventas sobre capital de la industria (`damodaran.capex-us`) cuando la propia no es positiva, congelada en el snapshot y recalculada por el motor.                                                                                              | `F6-30`            |
|      118 | `F6-32`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | `done`           | Acciones en circulación de filers con varias clases desde la carátula del instance XBRL, con peso declarado cuando las clases no valen lo mismo (BRK); GOOGL y META valuadas.                                                                  | `F6-31`            |
|      119 | `F6-33`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | `done`           | Empresas fuera del S&P 500 con 10-K constituidas a pedido desde `/valuacion` según la ADR 0084, en el índice declarado `owner-followed`; 20-F y 40-F negados por nombre.                                                                       | ADR 0084           |
|      120 | `F6-34`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | `done`           | Evidencia de deuda cero con EBIT negativo: en esos años el interés se mide contra las ventas, no por cobertura (PLTR).                                                                                                                         | `F6-30`            |
|      121 | `F6-35`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | `done`           | Deuda publicada sólo como `LongTermDebtNoncurrent`, sin cronograma ni porción corriente, con receta propia nombrada (CRWD).                                                                                                                    | `F6-30`            |
|      122 | `F6-36`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | `done`           | Convertibles en la deuda: medir los conceptos con que se publican y sumarlos a una receta (DDOG).                                                                                                                                              | `F6-30`            |
|      123 | `F6-37`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | `done`           | Volatilidad de las opciones con toda la historia disponible desde dos años, nombrada, cuando no hay cinco (RDDT).                                                                                                                              | `F6-32`            |
|      124 | `F6-38`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | `done`           | Investigar el rechazo `failureRisk` de F en el método cíclico y el `pretax_income_not_reported` de MCD.                                                                                                                                        | `F6-32`            |
|      125 | `F6-41`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | `done`           | Decisiones de cobertura delegadas por el owner: pérdidas con EBIT ajustado positivo, cobertura con caja neta, rating D en la peor fila, industria de MELI y desglose de quebrantos de SNOW.                                                    | `F6-38`            |
|      126 | `F6-39`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | `done`           | Supuestos derivados `3.0.0`: el crecimiento de ventas de los primeros años desde el consenso guardado, con la historia como respaldo.                                                                                                          | `F6-29`            |
|      127 | `F6-40`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | `done`           | E2E estable: el aviso sin base de `/sectores` y `/argentina` en mobile no se encuentra dos veces.                                                                                                                                              | -                  |
|      128 | `F6-42`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | `done`           | Margen objetivo del camino de crecimiento: el propio cuando supera al de la industria (META, MSFT, RDDT), y rating declarado por el owner con la menor calificación publicada (F).                                                             | `F6-41`            |
|      129 | `F6-43`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | `done`           | Perfil de ciclo declarado por el owner por CIK, que reemplaza al del SIC: MU (memorias) al método cíclico en lugar del de crecimiento.                                                                                                         | `F6-42`            |
|      130 | `F6-44`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | `done`           | Una valuación nueva ve el 10-K o 10-Q presentado después de la última descarga: el job sondea `submissions` y vuelve a bajar companyfacts cuando hay uno más nuevo.                                                                            | `F6-39`            |
|      131 | `F6-45`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | `done`           | El MCP dice por qué se rechazó una corrida: código, reglas que fallaron y campos (`portal-mcp-tools-1.1.0`).                                                                                                                                   | `F11-17`           |
|      132 | `F6-46`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | `done`           | Deuda como no corriente más préstamos de corto plazo cuando ésa es la única deuda corriente publicada (NFLX, PEP, JNJ, MSI, TRMB), nombrada en el snapshot.                                                                                    | `F6-45`            |
|      133 | `F6-47`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | `done`           | Medir de dónde sale el sesgo precio/valor (mediana ≈ 1,9) por componente —crecimiento, margen, reinversión, WACC, terminal— y traer la tabla al owner antes de tocar reglas.                                                                   | `F6-46`            |
|      134 | `F6-48`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | `done`           | Beta por mezcla de negocios (ADR 0086): líneas de ingresos del XBRL del 10-K mapeadas por la IA a industrias de Damodaran, pesos por ventas × EV/Sales, declaración del owner por CIK; sin mezcla la corrida queda igual.                      | `F6-47`            |
|      135 | `F6-49`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | `done`           | Acciones sólo por clase (V): diluidas de la clase que concilia utilidad y EPS en el instance del 10-K, carátula ponderada por las tasas de conversión del filing y capex alternativo.                                                          | `F6-48`            |
|      136 | `F6-50`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | `done`           | Aseguradora sin patrimonio común publicado (BRK, opción (a)): el total como común sólo con evidencia del 10-K de que no hay preferentes; corrida de screening con su límite nombrado.                                                          | `F6-49`            |
|      137 | `F6-51`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | `done`           | «Experimental» separado de «Requiere revisión» en la lista, la página y el MCP, con los controles de bear y bull a la vista (GOOGL); sin tocar snapshot ni hashes.                                                                             | `F6-50`            |
|      138 | `F6-52`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | `done`           | GE evaluable: la lectura de linaje deja de cortar en 1.000 revisiones por segmento; PSX re-medido con la selección vigente.                                                                                                                    | `F6-51`            |
|      139 | `F6-53`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | `done`           | Corredores y bancos de inversión (SIC 6211) valuados como `broker_dealer` con exceso de retorno y payout del trienio con tope en uno; HOOD, SCHW, GS, MS y RJF llegan a corrida.                                                               | `F6-52`            |
|      140 | `F6-54`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | `done`           | Emisores con 20-F medidos y [ADR 0087](../architecture/adr/0087-foreign-private-issuers.md) aceptada: moneda de reporte, FX de Yahoo, SPOT, NVO y TSM primero.                                                                                 | `F6-53`            |
|      141 | `F6-55`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | `done`           | SPOT valuado desde su 20-F en EUR, con el precio listado convertido al tipo de cambio del día y su mix geográfico.                                                                                                                             | `F6-54`            |
|      142 | `F6-56`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | `queued`         | ASML: 20-F en US GAAP y EUR, con las secciones de su informe integrado leídas por el índice de referencias cruzadas.                                                                                                                           | `F6-55`            |
|      143 | `F11-18`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | `in_progress`    | Day y swing en bolsillos separados: tipo automático, 70 % swing, reglas del día sólo con day trades, 0,5 % / 2 % por trade y 6 % de riesgo abierto en las swing, en `/cuenta` y `/plan`.                                                       | Pedido del owner   |
|      144 | `F6-57`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | `queued`         | Opciones de un emisor IFRS con precio de ejercicio en otra moneda: transcripción del 20-F, corroboración `ifrs-full` y tipo de cambio congelado en el snapshot.                                                                                | `F6-55`            |
|      145 | `F6-58`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | `queued`         | NVO: el ADS como recibo de depósito (programa ADR 1:1 citado del 20-F), DKK, acciones A + B y patrimonio IFRS sin no controlantes.                                                                                                             | `F6-55`            |
|      146 | `F9-22`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | `done`           | `/argentina` dice qué cifra está verificada, buscándose, sin verificar o cargada a mano; la tira de novedades lleva la cifra y el antes → después; tarjetas de lo diario a lo mensual.                                                         | Pedido del owner   |
|      147 | `F12-01`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | `in_progress`    | Sesiones de NYSE/Nasdaq 2026–2028 declaradas y corroboradas por Schwab, en hora de Nueva York y de Buenos Aires con el cambio de horario marcado; `/calendario` al lado de Inicio y la franja «Hoy · Mañana».                                  | ADR 0088           |
|      148 | `F12-02`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | `done`           | Fechas de resultados de todo el mercado desde Alpha Vantage como revisiones: riesgo a 5 sesiones en las swing, «Reporta hoy» en day y links a Finviz para el resto del mercado.                                                                | `F12-01`           |
|      149 | `F12-03`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | `done`           | Agenda de Estados Unidos: publicaciones declaradas desde FRED con su hora y su importancia, y reuniones del FOMC declaradas.                                                                                                                   | `F12-01`           |
|      150 | `F12-04`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | `done`           | Agenda argentina: calendario de informes del BCRA y del INDEC (IPC, EMAE, comercio, REM y fiscal), y «esperado hoy» junto a las marcas de `/argentina`.                                                                                        | `F12-01`, `F9-20`  |
|      151 | `F12-05`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | `done`           | Reglas de frescura de precios y sesión de trading en versiones nuevas que saben qué días opera Nueva York.                                                                                                                                     | `F12-01`           |
|      152 | `F9-23`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | `done`           | Guía ⓘ junto al título de cada bloque de `/argentina`: para qué sirve, cómo leerlo, con qué cruzarlo y qué puede confundir, en líneas cortas y sin consejos.                                                                                   | Pedido del owner   |
|      153 | `F9-24`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | `done`           | El IPC observado del bloque REM se pide al abrir; si la API del INDEC no tiene el mes, se lee del BCRA «vía BCRA»; cada mes sin IPC dice por qué.                                                                                              | Pedido del owner   |
|      157 | `F13-05`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | `in_progress`    | Sólo Remax: republicaciones y la misma casa por dos inmobiliarias, historial de precios, días publicado y bajas; baja sólo con la ficha visitada.                                                                                              | `F13-03`           |
|      158 | `F13-06`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | `done`           | Ubicación por Georef con precisión nombrada, barrio y parcela por polígono, zonificación con confianza y envolvente construible.                                                                                                               | `F13-02`           |
|      159 | `F13-07`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | `done`           | Banda predictiva `avm-comparable-1.0.0` con backtest de error y cobertura, ocho comparables a la vista y negativa bajo 30 avisos.                                                                                                              | `F13-05`, `F13-06` |
|      160 | `F13-11`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | `done`           | `/inmuebles` abre con oportunidades: avisos ordenados por su lugar en la banda, alertas de bajas, estancados y nuevos bajo el p25, lo nuevo desde la visita, visual.                                                                           | `F13-07`           |
|      161 | `F13-08`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | `in_progress`    | Los cinco casos —vivir, cocheras, flip, renta y desarrollo— con costos en porcentajes, obra anclada al ICC-Córdoba y pesos al oficial.                                                                                                         | `F13-11`           |
|    160.5 | `F13-14`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | `done`           | El modelo por zona: barrio apoyado en sus vecinos si mejora el error, casas y PH al m² cubierto con el terreno como atributo, lotes de más de 2.500 m² nombrados como loteo, comparación con la zona cuando el barrio no alcanza.              | `F13-08`           |
|    160.6 | `F13-15`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | `done`           | El modelo por ubicación: valor de la tierra de IDECOR como atributo, `k` elegido por error fuera de muestra, sesgo por tercil de la tierra, desarrollo sólo con mercado de departamentos y precios a revisar fuera de la lista.                | `F13-14`           |
|    160.7 | `F13-16`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | `done`           | Fechas reales y barrido dirigido: el número de aviso de Remax como fecha de alta, «nuevo» sólo desde la página de recientes, la rotación hasta la última página, los alquileres que no llegan y el portal diciéndole a la extensión qué mirar. | `F13-15`           |
|    160.8 | `F13-17`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | `done`           | Tesis y «Hoy»: caso + zona + tipo + rango + umbral; por tesis, lo que pasa, lo que casi pasa y los cambios en lo que sigo; confianza del dato, triage en la fila y descartados que no vuelven.                                                 | `F13-16`           |
|    160.9 | `F13-18`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | `queued`         | Una foto chica por aviso en la lista y la ficha, con el almacenamiento que elija el owner.                                                                                                                                                     | Decisión del owner |
|    161.1 | `F13-19`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | `done`           | Qué se compra: parcela entera, unidad en propiedad horizontal o cochera, leído de IDECOR; desarrollo sólo con la parcela entera.                                                                                                               | `F13-17`           |
|    161.2 | `F13-20`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | `done`           | Mejor uso: cada caso que aplica, con el mismo estrés de «Hoy», y el que más deja; Oportunidades y las tesis lo usan.                                                                                                                           | `F13-19`           |
|   161.25 | `F13-26`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | `in_progress`    | No es una venta de propiedad: el owner excluye un aviso (fondo de comercio, plan en cuotas) y las frases del título y la descripción lo proponen; lo excluido sale del modelo, los casos y el barrido.                                         | `F13-20`           |
|   161.27 | `F13-27`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | `done`           | Mejor uso en una base común: plazo y margen exigido iguales para remodelar y revender y para desarrollar.                                                                                                                                      | `F13-20`           |
|   161.28 | `F13-28`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | `queued`         | Si la tabla de `F13-26` lo pide: un clasificador barato (JEV u otro) lee lo dudoso que pasa o casi pasa y propone la exclusión.                                                                                                                | `F13-26`           |
|    161.3 | `F13-21`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | `done`           | Vista de decisión: Oportunidades, «Hoy» y la ficha como tarjetas de veredicto (potable, casi, no) con el detalle plegado.                                                                                                                      | `F13-27`           |
|    161.4 | `F13-22`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | `done`           | Ampliar sin demoler: sumar unidades con el FOT que le sobra a una casa o un PH con la parcela entera.                                                                                                                                          | `F13-20`           |
|    161.5 | `F13-23`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | `done`           | Usos admitidos (Ord. 8133) por zona, transcriptos como el ICC; cada caso que pide un uso lo verifica.                                                                                                                                          | `F13-20`           |
|    161.6 | `F13-24`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | `done`           | Cochera o playa de estacionamiento sobre una casa a derribar, con el uso admitido y la banda de cocheras.                                                                                                                                      | `F13-23`           |
|    161.7 | `F13-25`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | `deferred`       | Subdividir el lote cuando supera el lote mínimo de su zona.                                                                                                                                                                                    | `F13-23`           |
|      162 | `F13-09`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | `done`           | Registro de negociación y palancas con su cifra: días publicado, bajas, republicaciones, dispersión entre duplicados y percentil.                                                                                                              | `F13-08`           |
|      163 | `F13-10`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | `in_progress`    | `/inmuebles` completo: mapa PMTiles, ficha completa, notas de visita y cartera; runbook y revisión del owner sobre diez avisos.                                                                                                                | `F13-09`           |
|      164 | `F13-12`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | `done`           | Casa para vivir: todas las casas y PH en venta de Juniors, General Paz y Rogelio Martínez, marcadas como oportunidad o no, con compra más remodelación de `F13-08`; antes de sumar portales.                                                   | `F13-17`           |
|      165 | `F13-04`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | `queued`         | Último de la fase (owner): Zonaprop, Argenprop y Mercado Libre, cada uno medido en el navegador y con su captura real reducida.                                                                                                                | `F13-12`           |
|      166 | `F13-13`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | `queued`         | Aparte (owner, 2026-11-30): distancia a un barrio popular del RENABAP como dato y filtro, más la lista de barrios del owner; licencia y polígonos de Córdoba medidos antes.                                                                    | Pedido del owner   |
| `F13-11` | `/inmuebles` abre con las decisiones, no con la lista de capturas: `opportunity-ranking-1.0.0` ordena los avisos activos por su percentil en la banda de `F13-07` (debajo del p25 primero) y nombra por qué un aviso sin banda queda sin orden; alertas con su cifra —baja de precio y baja acumulada, aviso estancado (días publicado arriba del p75 de su segmento), nuevo debajo del p25, republicación— desde `F13-05`; lo nuevo desde la visita anterior con `surface_visits` (ADR 0079); filtros por tipo, barrio y rango de precio; cada tarjeta dice precio, dónde cae en la banda (gráfico), USD/m² contra la mediana del barrio, días publicado y bajas, con las explicaciones en `InfoTip` y sin párrafos; nunca dice «comprar» ni «barato»; `impeccable` y `financial-visualization-review` antes de tocar UI; revisión a 1440 y 390 px en claro y oscuro con 0 desborde y 0 hallazgos de axe. | `F13-07`         | `UI-02`, `UI-03`, `TM-16`                                                                                                                                                                                                                      |
| `F13-12` | Casa para vivir del owner (2026-11-30): `declared-home-search-1.0.0` declara casas y PH en venta en Juniors, General Paz y Rogelio Martínez —barrios oficiales de la capa municipal, por punto; un aviso con barrio sólo declarado por el portal se lista marcado— y la vista los lista **todos**, oportunidad o no, ordenados como `F13-11`; reusa `deal-livein-1.0.0` de `F13-08` (compra más remodelación en tres alcances a valores normales, porque el owner no fija presupuesto); va antes de sumar portales (owner, 2026-11-30); alerta cuando entra una casa o baja de precio; la evaluación cualitativa de la casa es del owner y el portal no la reemplaza; el barrido recorre las búsquedas guardadas de esos barrios.                                                                                                                                                                          | `F13-10`         | `TM-16`, `UI-02`                                                                                                                                                                                                                               |
| `F13-13` | Aparte, sin lugar fijo en el orden (owner, 2026-11-30): filtrar barrios por cercanía a villas y asentamientos con datos, no a ojo. Medir antes la licencia y los polígonos de Córdoba capital del RENABAP (Registro Nacional de Barrios Populares); `slum-proximity-1.0.0` da la distancia del punto de cada aviso al polígono más cercano, con la precisión de ubicación de `F13-06` (un punto de cuadra no afirma 100 m); filtro por distancia mínima en `/inmuebles` y la lista de barrios a excluir o incluir del owner como declaración; un aviso sin punto queda `unknown`, nunca «lejos». El NBI por radio censal del INDEC se evalúa después si hace falta graduar.                                                                                                                                                                                                                                | Pedido del owner | `TM-05`, `TM-08`, `TM-16`                                                                                                                                                                                                                      |
| `F13-14` | Pedido del owner (2026-11-30): «el análisis tiene que ser lo más inteligente posible y no dejar nada fuera». `barrio-adjacency-1.0.0` (barrios que se tocan, desde la capa municipal); `avm-comparable-1.1.0` ajusta cada segmento con el barrio contraído hacia sus vecinos y hacia la ciudad, y se queda con el de menor error mediano fuera de muestra (`barrioPrior`); casas y PH miden el m² cubierto con el terreno como atributo; `opportunity-ranking-1.1.0` y la incidencia del desarrollo comparan con la zona (barrio y vecinos) cuando el barrio no llega a tres; `deal-develop-1.1.0` nombra `lot_too_large` arriba de 2.500 m²; cada cambio medido antes y después sobre Production.                                                                                                                                                                                                         | `F13-08`         | `TM-16`                                                                                                                                                                                                                                        |
|      166 | `F9-25`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | `done`           | Riesgo país a diario, patas del CCL de la misma fecha y seguimiento de publicaciones mensuales pendientes.                                                                                                                                     | ADR 0070, 0088     |
|      167 | `F9-26`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | `in_progress`    | Cotización del día para riesgo país y contorno azul en tarjetas con novedades.                                                                                                                                                                 | `F9-25`            |
|      168 | `F10-08`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | `done`           | Medidor de transferencia de la base: bytes que llegan de PostgreSQL por request en el log de runtime, con la instancia.                                                                                                                        | ADR 0090           |
|      169 | `F10-09`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | `done`           | Lecturas con la forma que la página usa: capas sin polígonos para planear, polígonos por release una vez por proceso, precios sin UUID, sondeos más espaciados.                                                                                | `F10-08`           |
|      170 | `F10-10`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | `done`           | Versión de datos en PostgreSQL: un trigger por sentencia sube la versión de cada tabla leída pesado, en cualquier camino de escritura.                                                                                                         | `F10-09`           |
|      171 | `F10-11`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | `done`           | Caché de lectura por versión: filas guardadas en el proceso, el dominio recalcula con el `now` del request; una lectura en caliente hace una sola consulta.                                                                                    | `F10-10`           |
|      172 | `F10-12`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | `deferred`       | Condicional: caché compartida entre instancias si `F10-08` mide poca reutilización, con enmienda de la ADR y derechos por fuente.                                                                                                              | `F10-11`           |
|      173 | `F10-13`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | `done`           | El grafo de identidad y las clasificaciones en la caché por versión; sondeos de `/sectores` a 10 s y relecturas de `/argentina` cada 30 s como mucho mientras se pone al día.                                                                  | `F10-11`           |
|      174 | `F10-14`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | `done`           | El calendario guardado, el registro de CEDEARs y cada corrida de valuación por ID en la caché por versión; el corte del calendario se aplica en memoria.                                                                                       | `F10-13`           |
|      175 | `F10-15`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | `done`           | El calendario de earnings resuelve símbolos con las columnas del grafo que usa, no con el grafo entero.                                                                                                                                        | `F10-14`           |

`F1-02` cerró con PostgreSQL 17.11 local dedicado, migración aplicada, composición
aislada y repository integration test. `F1-UI-01` cerró el 2026-08-23 con la
revisión desktop/mobile ejecutada sobre el build de producción y las capturas de
`.impeccable/review/` regeneradas. `F1-03` cerró el 2026-08-23 con el módulo
`src/modules/ingestion/`, la migración `0001` y su rollback pareado, y contract e
integration tests sin red. `F1-04` cerró el 2026-08-24 con los módulos
`src/modules/temporal/`, `src/modules/identity/` y `src/modules/observations/`, la
migración `0002` y su rollback pareado. `F1-05` cerró el 2026-08-24 con
`src/modules/valuation/`, la ADR 0003 que incorpora `decimal.js` y la migración
`0003` con su rollback pareado. `F1-06` cerró el 2026-08-25 con
`/valuacion/referencia`; la revisión renderizada la ejecutó el owner manualmente y
queda como evidencia del criterio de revisión.

**Pivote del 2026-08-25.** El owner decidió que la aplicación no tendrá deployment
público y que los datos son de uso particular. La [ADR 0004](../architecture/adr/0004-personal-first-runtime.md)
reemplaza el eje `demo | personal` por `locked | personal` con fallo cerrado: no
existe una demo pública ni un conjunto de datos de reemplazo, y ningún slice futuro
invierte en datos ficticios como superficie de producto. Las fixtures quedan como
dobles de test. `F1-07` y `F1-08` se rescopearon al flujo personal.

**Pivote del 2026-09-04.** El owner declaró el objetivo real del producto: escribir
un ticker y obtener una valuación rigurosa según Damodaran, persistida y
refrescable, con una IA que decide lo cualitativo —tipo de empresa, riesgo,
exposición— que mueve parámetros como la tasa de descuento. Universo inicial: el
S&P 500. La [ADR 0007](../architecture/adr/0007-ticker-driven-valuation-pivot.md)
reordena las fases alrededor de ese resultado, fija la frontera «la IA propone, el
motor calcula», convierte la completitud de datos en nivel de rigor declarado y
degrada el gate de derechos de fuente a procedencia informativa. La
[ADR 0008](../architecture/adr/0008-remote-personal-access.md) habilita el acceso
personal remoto en producción, que el código hoy niega. Nada del alcance anterior se
elimina: screener, divergencias, macro argentina y soja bajan de prioridad
conservando sus criterios.

**Alcance del 2026-09-16.** El owner aclaró qué análisis quiere del portal
([ADR 0016](../architecture/adr/0016-analysis-scope-sector-matrices.md)):

- **Sin screener general.** El filtrado amplio lo hace con Finviz gratuito.
- **Valuaciones puntuales.** Son sobre las empresas que pide por ticker, y sus
  fundamentals se bajan al pedirlas.
- **Matrices por sector.**
  - La de riesgo compara el Sortino a 2 y a 5 años, con el S&P 500 de referencia y
    las empresas con CEDEAR distinguidas; usa sólo precios.
  - La de divergencias necesita pocos fundamentals por empresa del sector.

Cambios en el backlog:

- la Fase 7 pasa a ser la matriz de riesgo;
- `F6-05` pasa a ser la ingesta bajo demanda;
- `F8-01` se acota al sector;
- el backfill del universo deja de ser objetivo de producto;
- la Fase 7 se ejecuta después de la Fase 2 y antes de la Fase 3, por decisión
  del owner del mismo día: no depende del motor de valuación;
- el registro CEDEAR pasa a `F7-03`, y `F6-04` conserva la anotación de acceso en
  la valuación;
- la vista principal de divergencias es market cap contra EPS, con el sesgo de
  recompras a la vista.

Orden de ejecución de las fases: 2 → 7 → 3 → 4 → 5 → 6 → 8 → 9 → 10. Los IDs no
cambian.

Desde el 2026-10-02 la Fase 5 se ejecuta antes de la Fase 4
([ADR 0033](../architecture/adr/0033-ai-layer-industry-resolution.md)):
2 → 7 → 3 → 5 → 4 → 6 → 8 → 9 → 10.

`F1-08` queda `deferred` por ese pivote: mide la comprensión de una superficie
construida sobre una fixture sintética que deja de ser el producto. Condición de
reingreso: la medición se rehace en Fase 6 sobre la primera valuación de una empresa
real, con el mismo protocolo del
[runbook](../runbooks/owner-walkthrough.md), que sigue siendo válido.

## Issues por fase

### Fase 1 — vertical slice demo

<a id="f1-ui-01"></a>

#### `F1-UI-01` — Fundación shadcn y migración visual

Alcance: reemplazar la dirección “Mesa de calibración” por un workspace financiero
estándar y familiar. Incluye Base UI/shadcn, tokens semánticos, shell, home,
configuración, contratos de diseño y skill de revisión financiera. No incluye
datos, charts reales, rutas futuras ni controles que simulen capacidades.

Criterios de aceptación:

- `components.json` fija Base UI y CSS variables; los primitives viven en
  `src/components/ui/` y se agregan sólo cuando tienen uso real;
- sidebar, header, cards, estados y tabla de health usan patrones familiares y
  conservan foco, contraste, reflow y lectura sin color;
- home y configuración eliminan rail, hero editorial y geometría experimental;
- Recharts/shadcn queda como motor inicial y ECharts como escape medido, sin
  instalar una segunda librería sin evidencia;
- `financial-visualization-review` se valida y su mejora requiere evidencia,
  diff y autorización, sin autoescritura silenciosa ni red;
- documentación normativa, briefs y sidecar quedan alineados con el render;
- format, lint, typecheck, unit, build y revisión desktop/mobile pasan.

Controles: `TM-12`, `TM-13`, `UI-02`, `UI-03`, `UI-04`.

Evidencia (2026-08-23): `components.json`, `src/components/ui/`, `src/app/` y
`DESIGN.md` con su brief en `.impeccable/surfaces/`; `detect.mjs` sin findings;
capturas `.impeccable/review/desktop.png` y `mobile.png` regeneradas desde el
build de producción; medición 1440×900 y 390×844 en tema claro y oscuro sin
overflow horizontal, sin controles sin nombre accesible y sin targets menores a
24 px fuera del rail duplicado de la sidebar; la tabla de health expone región
desplazable enfocable sólo cuando desborda; format, lint, typecheck, 20 unit
tests y build pasan.

<a id="f1-01"></a>

#### `F1-01` — Shell, navegación y health

Alcance: extraer el shell compartido desde la home, habilitar navegación sólo hacia
superficies reales del slice y representar `ready | degraded | disabled | planned`
sin controles muertos.

Criterios de aceptación:

- existe un brief de superficie específico antes del cambio visual;
- desktop y mobile conservan jerarquía, foco visible, reflow y lectura sin color;
- la reducción de movimiento conserva feedback y no elimina todo cambio de estado;
- la escala tipográfica reusable queda registrada sin promover cada literal;
- los headers de seguridad base se definen y verifican antes de cualquier preview;
- la UI no abre DB personal ni realiza llamadas externas, ingestas o mutaciones;
- format, lint, typecheck, unit y build pasan.

Controles: `TM-01`, `TM-02`, `TM-04`, `TM-12`, `UI-02`, `UI-03`, `UI-04`.

#### `F1-02` — Persistencia y repositorios base

Criterios de aceptación:

- Drizzle y la migración inicial usan conexión pooled en runtime y directa sólo en
  el job de migración;
- fixture demo y PostgreSQL personal se seleccionan en composición server-only, no
  por un parámetro del browser;
- schemas preservan IDs estables, vigencia, `available_at` y valores faltantes;
- tests cruzados prueban que ningún modo lee el repositorio o cache del otro;
- rollback y comandos de migración quedan documentados.

Controles: `TM-01`, `TM-02`, `TM-04`, `TM-06`, `TM-07`.

#### `F1-03` — Source registry, ingestion runs y fake provider

Criterios de aceptación:

- los schemas Zod son la frontera runtime y el fake no importa framework ni SDK;
- la fixture es sintética, determinista, versionada y no deriva de payloads live;
- source registry e ingestion run conservan parser version, estado, counts, hash y
  error seguro;
- contract tests cubren happy path, vacío, parcial, schema inválido y replay;
- no existe acceso de red en tests ni render.

Controles: `TM-02`, `TM-05`, `TM-11`, `TM-15`, `TM-16`.

Evidencia (2026-08-23): `src/modules/ingestion/` con dominio puro
(`source-registry-entry`, `ingestion-run`, `staged-record`, `content-hash`,
`ingestion-failure`), puertos y orquestador en `application/`, y fixtures más fake
provider en `infrastructure/`; `src/server/db/schema.ts` agrega `source_registry`
—un derecho por columna con default `unknown`— e `ingestion_runs` append-only, con
migración `drizzle/0001_workable_lethal_legion.sql` y rollback pareado.

- `TM-15`: `evaluateIngestionRights` corre **antes** del provider; el spy de
  `fetchDataset` no se invoca para `sec-edgar`, que queda registrado como corrida
  `failed` con código `rights_not_approved`. Los checks
  `source_registry_rights_review_check` y `source_registry_public_display_check`
  espejan el gate en PostgreSQL.
- `TM-05`: respuesta vacía → `empty` y lote íntegramente inválido → `quarantined`;
  ninguno publica ni reemplaza el último lote válido. `rawValue` ausente conserva
  `rawValueStatus` y quality flags; un cero en lugar de un valor no publicado es
  rechazado por el schema.
- `TM-11`: `computeIdempotencyKey` es determinista sobre dataset, as-of, cursor y
  parser; el replay exacto no vuelve a contactar la fuente y el índice único
  parcial `ingestion_runs_publishable_idempotency_uidx` admite reintentos fallidos
  pero no dos corridas publicables por clave. Contenido idéntico bajo otra
  solicitud queda como `duplicate`.
- `TM-02`: `redactFailureMessage` borra credenciales de connection string, pares
  clave/valor sensibles y literales largos; los rechazos reportan sólo rutas de
  campo, nunca el valor recibido.
- `TM-16`: cada intento queda como fila append-only con parser version, estado,
  counts, hash, quality flags y error seguro.

Verificación: `format:check`, `lint`, `typecheck`, 96 unit tests, 7 integration
tests contra PostgreSQL 17.11 local y `build` pasan. `vi.spyOn(globalThis, "fetch")`
confirma que la ruta de ingesta no abre red.

#### `F1-04` — Empresa fixture point-in-time

Criterios de aceptación:

- entidad legal, security, listing, símbolo vigente y programa depositario no se
  colapsan;
- cada observación declara tiempo efectivo, conocimiento público, registro local,
  unidad, moneda, source y quality flags;
- consultas `as_known` excluyen revisiones posteriores;
- fixtures golden cubren ticker ambiguo, cambio de vigencia y restatement.

Controles: `TM-05`, `TM-06`, `TM-16`.

Evidencia (2026-08-24): `src/modules/temporal/domain/` con el envelope versionado,
los predicados de vigencia y conocimiento, el query point-in-time y los códigos de
error obligatorios; `src/modules/identity/` con los cinco niveles separados, la
resolución determinista y la fixture sintética de `FixtureCo`;
`src/modules/observations/` con la observación publicada, la cadena de revisión y
la publicación atómica; `observations` en `src/server/db/schema.ts` con la
migración `drizzle/0002_fresh_redwing.sql` y su rollback pareado.

- Identidad no colapsada: `resolveIdentity` devuelve `legalEntityId`,
  `securityId`, `listingId` y `depositaryProgramId` por separado. El CEDEAR
  `ARFIXTURE001` conserva su propio emisor, moneda y listing, y su programa
  vincula —sin fusionar— la security depositaria con la subyacente.
- Ticker ambiguo: `FIXA` sin MIC alcanza XNAS y XBUE y devuelve `ambiguous` con
  ambos candidatos. Con MIC resuelve, y en 2025 el mismo ticker pertenece a otro
  emisor: el símbolo nunca es la identidad.
- Cambio de vigencia: `FIXA → FXCO` es efectivo el 2024-06-01 y conocible desde el
  2024-05-10; una consulta con corte anterior al anuncio no lo resuelve. El ratio
  depositario anunciado el 2024-07-15 y efectivo el 2024-09-01 conserva 10:1 antes
  de esa fecha y 20:1 después, y una consulta anterior al anuncio devuelve la
  versión abierta previa.
- `TM-06`: el restatement del revenue FY2024 crea la revisión 2 y cierra la 1 con
  `superseded_at`; `as_known(2025-03-01)` devuelve `100000000`,
  `as_known(2025-06-01)` devuelve `96000000` y `latest_restated` se etiqueta como
  vista actual. `system_recorded` distingue lo público de lo registrado: con corte
  en 2025 no devuelve nada porque la instalación registró en 2026.
- `TM-05`: una corrida `quarantined` no publica ni reemplaza el último lote válido
  —`publishObservations` la rechaza antes de tocar el repositorio— y el check
  `observations_raw_value_status_check` rechaza un cero en lugar de un valor no
  publicado. `capital_expenditure` conserva `not_provided` y
  `shares_outstanding` conserva `license_restricted`.
- `TM-16`: cada observación conserva `as_of`, período, unidad, moneda,
  `available_at`, `superseded_at`, `fetched_at`, `recorded_at`, source, dataset,
  parser version, documento, content hash, quality flags e `ingestion_run_id` con
  foreign key a la corrida. El vintage solicitado entra en la clave de
  idempotencia para que una enmienda no se confunda con un replay.

Verificación: `format:check`, `lint`, `typecheck`, 167 unit tests, 16 integration
tests contra PostgreSQL 17.11 local y `build` pasan. `vi.spyOn(globalThis, "fetch")`
confirma que publicar una observación no abre red.

Diferido con motivo: persistir el grafo de identidad y sus corporate actions
corresponde a `F2-02`; el constraint de exclusión temporal por rango exige la
extensión `btree_gist` y por lo tanto un ADR propio, así que hoy el no solapamiento
se prueba en dominio y en PostgreSQL sólo se impide el caso peligroso de dos
revisiones vigentes simultáneas.

#### `F1-05` — FCFF demo determinista

Criterios de aceptación:

- la política decimal y la serialización canónica producen el mismo hash y resultado;
- NOPAT, reinversión, descuento, terminal y puente EV-equity viven en dominio puro;
- checks rechazan no finitos, shares no positivas y `WACC <= g + buffer`;
- tests incluyen `null`, cero, negativos, mismatch de moneda y sensibilidad;
- recalcular no usa red ni IA.

Controles: `TM-06`, `TM-16`.

Evidencia (2026-08-24): `src/modules/valuation/domain/` con la política decimal,
el snapshot de entrada, el motor FCFF, los policy checks, la sensibilidad y la
corrida persistible; `src/modules/valuation/application/` con el orquestador y el
puerto de repositorio; `src/modules/valuation/infrastructure/` con el snapshot
sintético de `FixtureCo` y el repositorio demo en memoria; `valuation_runs` en
`src/server/db/schema.ts` con la migración `drizzle/0003_typical_maximus.sql` y su
rollback pareado; `docs/architecture/adr/0003-decimal-arithmetic-valuation-engine.md`
como gate de la dependencia `decimal.js`.

- Política decimal: `decimal.js` clonado con `precision=34` y `ROUND_HALF_EVEN`,
  importado sólo desde `decimal-policy.ts`. `0.1 + 0.2` da exactamente `0.3`, los
  empates rompen al dígito par, `toFixed()` nunca emite notación exponencial y el
  cero no conserva signo. `100,000,000`, `1e5` y `NaN` son `invalid_decimal`.
- Hash reproducible: el mismo snapshot canónico produce
  `input_hash = fb0277d0…8c25` y `result_hash = b0c831f0…4169` bajo otro
  `valuation_run_id`; reordenar las claves del snapshot no cambia el hash y
  cambiar un supuesto sí. `valuePerShare = 13.54613115387460161790309586190624`.
- Dominio puro: NOPAT, reinversión por sales-to-capital o `growth / ROIC`, factor
  de descuento acumulado, terminal y puente EV-equity viven en `domain/` sin
  importar React, Next.js, Drizzle ni un SDK. Mezclar convenciones sin puente
  declarado es un rechazo.
- Checks en modo `reject`: no finitos y división por cero
  (`salesToCapital = 0`, ROIC terminal `0`), acciones diluidas no positivas,
  `WACC <= g + 0.005`, moneda distinta a la de la valuación, claim `missing`,
  `1 + wacc <= 0` y reinversión terminal fuera de `[0, 1]`. En modo
  `require_review`: tax rate fuera de `[0, 0.5]`, margen terminal fuera de
  `[0, 0.6]`, terminal por encima de `0.85` del EV y equity value no positivo.
- `TM-05`: una claim faltante nunca vale cero. `declared_absent` vale cero **con
  motivo registrado** y `missing` bloquea la corrida; `computeFcff` vuelve a
  fallar si un `missing` llega hasta él.
- `TM-06`: la corrida hereda el contrato point-in-time. El mismo modelo con corte
  `as_known(2025-03-01)` usa revenue `100000000` y da
  `14.170553285286043351982391522819`; con corte `as_known(2025-06-01)` usa el
  revenue enmendado `96000000`. Son dos corridas con dos hashes, no un recálculo.
- `TM-16`: `valuation_runs` es append-only con snapshot, resultado, política
  decimal, versiones, provenance y error seguro. Una corrida rechazada también se
  persiste. El índice único `valuation_runs_replay_uidx` hace que un replay exacto
  devuelva la corrida existente en vez de duplicarla, y los checks
  `valuation_runs_outcome_check` y `valuation_runs_hash_check` quedan verificados
  en PostgreSQL.
- Sensibilidad: grilla WACC × `g` de 5 × 5 con unidad, rango y step declarados;
  las dos celdas donde `WACC <= g + buffer` quedan `rejected` con su motivo en vez
  de vaciarse. El caso base es exactamente la celda `(0.09, 0.02)`, el valor cae
  al subir el WACC y sube al subir `g`.

Verificación: `format:check`, `lint`, `typecheck`, 252 unit tests, 24 integration
tests contra PostgreSQL 17.11 local y `build` pasan. `vi.spyOn(globalThis, "fetch")`
confirma que calcular, persistir y replayar una valuación no abre red, y el
orquestador recibe reloj e ID por inyección en vez de leerlos.

Diferido con motivo: escenarios bear/base/bull como conjuntos coherentes de
supuestos, normalización reported/adjusted, selector automático de método y WACC
que converge entre etapas corresponden a Fase 4 (`F4-01` a `F4-03`). La superficie
que muestre este resultado corresponde a `F1-06`.

#### `F1-06` — Resultado y trazabilidad de una corrida

Criterios de aceptación:

- fuentes, `as_of`, `available_at`, freshness, calidad y transformaciones son visibles;
- supuestos y bear/base/bull se distinguen de hechos reportados;
- sensitivity cuenta con equivalente tabular y estados faltantes honestos;
- la ruta no presenta recomendación, datos live ni persistencia personal simulada;
- revisión desktop/mobile y accesibilidad queda registrada.

Controles: `TM-02`, `TM-12`, `TM-15`, `UI-02`, `UI-03`, `UI-04`.

Evidencia (2026-08-25): la ruta `/valuacion/demo` en `src/app/valuacion/demo/` con
su brief en `.impeccable/surfaces/src-app-valuacion-demo-page-tsx.md`; el dominio
puro `src/modules/valuation/domain/display-format.ts` —formato `es-AR`
determinista sin `Intl`, para que el mismo número salga igual del servidor y del
navegador— y `valuation-report.ts` —freshness versionada, evidencia, ausencias,
transformaciones aplicadas y sensibilidad anotada—;
`src/modules/valuation/infrastructure/demo-valuation-run.ts` con reloj e
identificador inyectados; `toFixedScale` en `decimal-policy.ts` como única
serialización de presentación. `DESIGN.md` registra las data marks y la
sensitivity matrix; `docs/design/interface-foundations.md` registra la extensión.

- Provenance visible: cada hecho muestra valor, unidad, moneda, cierre,
  `available_at`, antigüedad, `source_id`, documento y quality flags. El revenue
  base expone `restated_by_source`, y las acciones diluidas viajan sin moneda en
  vez de recibir una inventada.
- Freshness: `classifyFreshness` es una convención de lectura versionada
  (`valuation-freshness-1.0.0`, umbrales 180 y 365 días) y no un juicio de calidad
  de la fuente. Los bordes se prueban: 180 días es `current`, 181 es `aging`, 365
  sigue `aging` y 366 es `stale`; un hecho fechado después de la valuación es
  `posterior` en vez de “vigente”. En la corrida demo el revenue FY2024 aparece
  `Envejecido` a 181 días y las acciones diluidas `Vigente` a 0 días.
- `TM-05`: hechos reportados, supuestos y ausencias declaradas llevan marcas
  distintas y no comparten tabla. Las tres ausencias se muestran con su motivo
  registrado, nunca como una fila de valor cero, y el test verifica que ninguna
  fila de hechos vale `0`.
- `TM-06`: la card “El mismo modelo bajo otro corte de conocimiento” muestra que
  `as_known(2025-03-01)` da `14,17` y `as_known(2025-06-01)` da `13,55`, con dos
  `result_hash` distintos. Son dos corridas, no una corrección de la primera.
- Escenarios: bear/base/bull se declaran `planned` con su fase, y la superficie
  explica que la grilla es una sensibilidad mecánica, no una distribución de
  probabilidad. No se fabrica un escenario que el motor no calcula.
- Sensibilidad accesible: tabla semántica con `caption` que declara unidad,
  moneda, rango y paso de ambos ejes; `th scope="col"` y `th scope="row"` asocian
  cada celda; cada celda lleva su importe escrito más una lectura `sr-only`
  completa. Las 2 celdas donde `WACC <= g + buffer` muestran `No definido` con su
  motivo. La celda base se marca sólo cuando el WACC del snapshot es plano; con un
  WACC que varía no se marca ninguna y la página lo dice.
- `UI-03`: el tinte de la grilla ordena las celdas de menor a mayor y nunca es el
  único canal. La rampa se asigna por posición en el orden y no por rango lineal,
  porque una perpetuidad con denominador cerca de cero produce `105,05` en una
  esquina y aplastaría el resto de la grilla contra un solo color; con rangos la
  distribución medida en el HTML es `10 / 8 / 10 / 8 / 10`.
- `TM-02` y `TM-12`: la página no expone valores de configuración ni secretos; el
  motivo de un rechazo muestra código y rutas de campo, nunca el valor recibido.
- `TM-15`: la fixture es sintética y se declara como tal en la alerta de alcance,
  en el badge `Demo` de la sidebar y en la card de límites. No hay recomendación,
  precio objetivo ni comparación contra un precio de mercado.
- Aislamiento: el render calcula la corrida en el proceso desde la fixture, sin
  repositorio, red ni persistencia, así que su contenido es idéntico en demo y en
  personal y no simula una persistencia personal. `build` lo confirma al
  prerenderizar la ruta como estática.

Verificación: `format:check`, `lint`, `typecheck`, 282 unit tests, 24 integration
tests contra PostgreSQL 17.11 y `build` pasan. El detector de Impeccable devuelve
`[]` sobre la página, sus componentes, la sidebar y la home. El contraste de la
rampa y de los textos sobre celda teñida se calculó en oklab sobre los tokens de
ambos temas: peor caso `4.68:1` para el delta y `4.77:1` para la etiqueta del caso
base, sobre un floor de `4.5:1`. Sobre el HTML prerenderizado se verificó un solo
`h1`, 10 `h2` y 8 `h3` sin salto de nivel, 7 tablas con 42 `th scope="col"` y 38
`th scope="row"`, 18 `<time datetime>` y 72 alternativas `sr-only`.

Revisión renderizada: la ejecutó el owner manualmente el 2026-08-25 sobre la ruta
servida y no reportó hallazgos. No se automatizó ni se capturaron screenshots: no
hay navegador disponible en la sesión del agente y los scripts `live` de Impeccable
no están aprobados por `AGENTS.md`. Automatizarla es criterio de `F1-07` y sigue
siendo el follow-up de `UI-02`.

Renombrado el 2026-08-25: la ruta pasó de `/valuacion/demo` a
`/valuacion/referencia` y dejó de presentarse como demo del producto
([ADR 0004](../architecture/adr/0004-personal-first-runtime.md)). Los paths de esta
evidencia siguen esa ruta.

#### `F1-07` — Gate automatizado del flujo personal

Rescopeado el 2026-08-25 por la [ADR 0004](../architecture/adr/0004-personal-first-runtime.md):
lo que se prueba ya no es el aislamiento entre dos modos con datos, sino que el
runtime trabado no sirve nada y que el runtime personal sirve su superficie.

Criterios de aceptación:

- unit y contract tests corren sin red;
- un E2E recorre shell, corrida de referencia y runtime trabado, y verifica que el
  estado trabado no expone datos ni nombres de valores de configuración;
- se prueban invocación directa de fronteras existentes, fallo cerrado de la
  composición y no exposición de secretos;
- teclado, foco, mobile, reduced motion y chequeo automatizado de accesibilidad
  generan evidencia reproducible, incluida la revisión renderizada que `F1-06`
  dejó como follow-up de `UI-02`;
- los scripts `test:integration` o `test:e2e` sólo se anuncian si existen.

Controles: `TM-01`, `TM-02`, `TM-03`, `TM-04`, `TM-07`, `TM-12`, `UI-02`.

Evidencia (2026-08-26): [ADR 0005](../architecture/adr/0005-request-time-runtime-boundary.md)
y [ADR 0006](../architecture/adr/0006-e2e-accessibility-harness.md);
`playwright.config.ts`, `scripts/run-e2e.ts`, `tests/e2e/` con soporte y specs,
`tests/setup/no-network.ts` y su test, `src/server/persistence/runtime-composition.test.ts`,
`src/server/config/app-environment.ts`, `src/app/not-found.tsx`, el job `e2e` en
`.github/workflows/quality.yml` y
[el runbook del gate](../runbooks/e2e-accessibility-gate.md).

- **Frontera medida sobre el artefacto, no sobre el código.** Al preparar el gate se
  encontró que el modo efectivo se horneaba en `next build`: `index.html`
  prerenderizado decía `personal` y `valuacion/referencia.html` contenía la corrida
  completa, con lo cual el artefacto servía datos sin importar el entorno del
  runtime. La ADR 0005 mueve la resolución al request (`connection()` en
  `getRequestConfigHealth()` más `instant = false` por ruta) y las cuatro rutas pasan
  a `ƒ (Dynamic)`; los `.html` prerenderizados quedan en 0 bytes.
- `TM-01` y `TM-04`: **un mismo build** se sirve en dos puertos con dos entornos. El
  personal muestra la corrida; el trabado devuelve la negativa y su HTML no contiene
  `FixtureCo`, `13,55`, el valor exacto, ninguno de los dos hashes, ni las secciones
  de sensibilidad o evidencia —tampoco en el payload RSC—.
- `TM-01` y `TM-04` en composición: los cinco selectores de
  `src/server/persistence/` se prueban contra seis entornos trabados —sin declarar,
  `locked` explícito, `personal` sin acceso privado, sin pooled URL, `local` dentro
  de Vercel y producción de Vercel que dice estar protegida— y en los treinta casos
  lanzan `RuntimeLockedError` **sin** llegar a pedir la base. `getRuntimeDatabase` es
  un espía porque el driver es perezoso: lo que importa es si la composición pidió la
  conexión, no si el socket llegó a abrirse.
- `TM-02`: cada variable declarada en `.env.example` recibe un centinela único. No
  aparece ninguno en el health serializado bajo tres combinaciones de modo, ni en el
  body, los headers o el payload RSC de las cuatro rutas en ambos servidores. El
  nombre de lo que falta sí se muestra —`DATABASE_URL` en el runtime trabado—, que
  es lo accionable.
- `TM-03`: todavía no existe ninguna Route Handler ni Server Action. Las fronteras
  que hoy existen son las raíces de composición y quedan probadas arriba; el control
  sigue `contracted` para el primer endpoint real.
- Sin red, por construcción: `tests/setup/no-network.ts` hace fallar `fetch`,
  `http`, `https` y un socket TCP directo en toda la suite unitaria, con su propio
  test para que el guard no pueda dejar de funcionar en silencio. El guard lanza
  sincrónicamente a propósito: un `fetch(...).catch(() => porDefecto)` se tragaría
  una promesa rechazada y el test seguiría en verde. El E2E fija
  `NEXT_TELEMETRY_DISABLED=1` en el build y en los dos servidores.
- "Esta página no abre PostgreSQL" pasa de afirmación a aserción: el servidor
  personal recibe una `DATABASE_URL` que apunta a un puerto donde no escucha nada,
  así que una ruta que empezara a consultar la base rompería el gate.
- `UI-02` cerrado: 131 tests de Playwright en 6 proyectos —escritorio 1440×900 claro
  y oscuro, 390×844 y `prefers-reduced-motion`—, `axe-core` sin findings `serious` ni
  `critical` en las 4 rutas de ambos modos, y capturas regeneradas en
  `.impeccable/review/`. Detalle y hallazgos en
  [interface foundations](../design/interface-foundations.md).
- Tres defectos reales que la revisión manual de `F1-06` no había visto se
  corrigieron en este slice: la cifra de antigüedad de una data mark bajaba de 4.5:1
  por `opacity-80`; las herramientas planificadas perdían su `disabled` dentro del
  `TooltipTrigger` de Base UI y se anunciaban como accionables; y en mobile el
  tooltip capturaba `Escape`, así que el drawer no se cerraba por teclado. Un cuarto
  ajuste sacó del árbol de accesibilidad al rail de la sidebar, que duplicaba el
  nombre del trigger.
- `src/app/not-found.tsx` existe porque `/_not-found` hereda el layout dinámico y
  porque la 404 por defecto de Next.js deja al owner sin navegación. Comparte forma
  con la negativa del runtime trabado.

Verificación: `format:check`, `lint`, `typecheck`, 338 unit tests, 24 integration
tests contra PostgreSQL `17.11`, `build` y 131 tests E2E pasan. El detector de
Impeccable devuelve `[]` sobre la UI modificada.

Diferido con motivo: cobertura en Firefox y WebKit y los presupuestos de performance
corresponden a `F10-06`; el harness usa un solo motor por decisión registrada en la
ADR 0006. No se adoptan snapshots de imagen como aserción: producirían fallos por
diferencias de renderizado de fuentes entre máquinas sin expresar ningún contrato del
producto.

#### `F1-08` — Walkthrough y cierre de Fase 1

Criterios de aceptación:

- el owner completa una tarea desktop y una mobile desde una sesión limpia sobre el
  runtime personal, y confirma que un entorno sin declarar queda trabado;
- tiempo, bloqueos, confusiones y hallazgos quedan anexados como evidencia;
- los hallazgos se convierten en issues o se difieren con motivo;
- el gate de Fase 1 y el próximo slice quedan actualizados sin iniciar Fase 2.

Controles: `UI-02`.

Harness y protocolo (2026-09-03): `scripts/run-walkthrough.ts` con el script
`pnpm walkthrough`, [el runbook del walkthrough](../runbooks/owner-walkthrough.md)
y [la plantilla de registro](../walkthroughs/TEMPLATE.md).

- El slice no se automatiza: lo que falta medir —tiempo hasta la respuesta, dónde
  duda el owner, qué término no se entiende— no lo produce un test. Lo que sí se
  hace reproducible es la **sesión**, para que dos corridas del walkthrough se
  puedan comparar y para que el resultado no dependa de cómo estaba configurada la
  máquina ese día.
- Un solo build servido en dos puertos, igual que el gate: `3120` con el
  `.env.local` real del owner y `3121` con modo, acceso y `DATABASE_URL` vaciados.
  A diferencia del gate, el servidor personal **no** se fabrica con centinelas ni
  con una base inalcanzable: la sesión tiene que correr sobre el runtime que el
  owner realmente tiene, y si ese entorno no alcanza para `personal`, eso ya es el
  primer hallazgo.
- Los dos servidores escuchan sólo en `127.0.0.1`. La tarea mobile se hace con
  emulación a 390×844 en vez de exponer a la red local un runtime que sirve datos
  reales, que es exactamente lo que la ADR 0004 evita. El límite queda declarado:
  la emulación no reproduce teclado virtual, gesto de volver ni rendimiento del
  dispositivo, y eso corresponde a `F10-06`.
- El entorno "sin declarar" vacía las variables en lugar de borrarlas del archivo
  del owner; una variable declarada vacía recorre la misma rama de fallo cerrado.
  El caso verdaderamente ausente ya está cubierto por
  `src/server/persistence/runtime-composition.test.ts`.

Verificación (2026-09-03): `format:check`, `lint` y `typecheck` pasan.
`getConfigHealth` recibiendo el entorno exacto que arma el script para el
servidor sin declarar —partiendo del peor caso, un shell que ya exporta
`APP_MODE=personal`, `APP_RUNTIME_ACCESS=local` y una `DATABASE_URL` con
credenciales— devuelve `mode = locked`, `servesRealData = false`, el mensaje
"El runtime no pudo probar que es privado" y `missingVariables = [APP_MODE,
APP_RUNTIME_ACCESS]`: nombra lo que falta sin exponer ningún valor (`TM-02`).

Verificación en Arch Linux (2026-09-04): el checkout nativo desbloqueó lo que
faltaba correr. `format:check`, `lint`, `typecheck`, 338 unit tests, 24 integration
tests contra PostgreSQL local, `build` con las cuatro rutas en `ƒ (Dynamic)` y 131
tests E2E pasan, reproduciendo exactamente los números registrados en `F1-07`. El
harness levanta ambos servidores: `3120` sirve la corrida y `3121` la niega sin
filtrar el sujeto, el valor ni las secciones de datos.

`deferred` desde el 2026-09-04 por la
[ADR 0007](../architecture/adr/0007-ticker-driven-valuation-pivot.md). Lo único que
quedaba era la sesión cronometrada del owner, y esa sesión mediría la comprensión de
una superficie construida sobre `FixtureCo`, que el pivote saca del producto. La
parte mecánica de las tres tareas ya está cubierta por los 131 tests de `F1-07`; lo
que la sesión aportaba —tiempo hasta la respuesta, dónde duda el owner, qué término
no se entiende— tiene valor sobre una empresa real, no sobre una fixture.

Condición de reingreso: `F6-06` ejecuta el mismo protocolo del
[runbook](../runbooks/owner-walkthrough.md) sobre la primera valuación real. El
harness `pnpm walkthrough`, la plantilla y el runbook se conservan sin cambios.

### Fase 2 — datos reales SEC y universo S&P 500

Los IDs `F2-*` a `F9-*` se reasignaron el 2026-09-04 al nuevo orden de fases de la
[ADR 0007](../architecture/adr/0007-ticker-driven-valuation-pivot.md). Los IDs
`F1-*` conservan su significado y su evidencia.

<a id="f2-01"></a>

#### `F2-01` — Acceso personal remoto en producción

- Estado: `done` (2026-09-04)
- Fase y dependencia: Fase 2; habilitado por la [ADR 0008](../architecture/adr/0008-remote-personal-access.md)
- Alcance incluido: eliminar la rama `isProtectedPreview` de `getConfigHealth()`;
  invertir a propósito los tests que hoy afirman que producción de Vercel queda
  trabada; documentar en el runbook que Deployment Protection se activa **antes** de
  declarar `protected`.
- Fuera de alcance: contratar la base hosteada, desplegar, autenticación de
  aplicación.

Criterios de aceptación:

- `personal` resuelve en Vercel producción con `APP_RUNTIME_ACCESS=protected` más
  `DATABASE_URL` pooled;
- producción **sin** acceso declarado, y `public` en cualquier entorno, siguen
  trabados; los cinco selectores de `src/server/persistence/` siguen lanzando
  `RuntimeLockedError` en esos casos;
- `runtime-composition.test.ts` y `config-health.test.ts` expresan el cambio de
  sentido de forma explícita, no por omisión;
- el E2E sigue probando que un mismo artefacto sirve o niega según su entorno;
- ningún valor de configuración aparece en el health serializado (`TM-02`).

Controles: `TM-01`, `TM-02`, `TM-04`, `TM-14`.

Este slice fue primero porque era la única pieza del pivote que ya estaba bloqueando
algo concreto: el owner no podía llegar a la aplicación desde fuera de su máquina.

Evidencia (2026-09-04): `src/modules/configuration/domain/config-health.ts` pierde la
rama `isProtectedPreview`; `protected` deja de estar acoplado a Vercel y nombra la
propiedad —la URL está detrás de la protección de la plataforma— en vez del
proveedor. `local` dentro de una plataforma de hosting sigue siendo un rechazo.

- Inversión explícita, no por omisión: el test que afirmaba que producción quedaba
  trabada «aunque declare protección» ahora afirma que sirve, con el motivo del
  cambio escrito al lado. Se sumaron los dos casos que sostienen la frontera:
  producción **sin** acceso declarado sigue trabada, y `protected` fuera de Vercel
  resuelve `personal`.
- `runtime-composition.test.ts` cambia el entorno trabado «una producción de Vercel
  que dice estar protegida» por «una producción de Vercel sin acceso declarado», y
  suma un caso positivo: los cinco selectores construyen sobre PostgreSQL en una
  producción con protección declarada. 45 → 50 tests.
- `TM-02`: el health sigue nombrando la variable que falta —`APP_RUNTIME_ACCESS` en
  la producción sin declarar— y nunca su valor.
- El hecho que motivaba la regla eliminada no desaparece y quedó registrado donde se
  declara la variable: en Vercel Hobby, Standard Protection no cubre el dominio de
  producción. `.env.example`, el README, el doc de despliegue y la ADR 0008 dicen que
  la protección se confirma **antes** de declarar `protected`.

Verificación: `format:check`, `lint`, `typecheck`, 345 unit tests (338 + 7), `build`
con las cuatro rutas en `ƒ (Dynamic)` y 131 tests E2E pasan. El gate E2E sigue
probando sobre el artefacto servido que el runtime trabado no filtra datos.

<a id="f2-02"></a>

#### `F2-02` — Universo con identidad completa

- Estado: `done` (2026-09-05; motor y persistencia el 2026-09-04, universo real el 2026-09-05)
- Fase y dependencia: Fase 2; `F2-01`
- Alcance incluido: persistir el grafo de identidad que `F1-04` dejó diferido;
  regla determinista que constituye un universo a partir de una lista de
  constituyentes y de las asignaciones autoritativas ticker→CIK; membresía de
  índice versionada.
- Fuera de alcance: egress real, corporate actions con vigencia (`F2-04`),
  clasificación de industria (`F3-05`), programas depositarios (`F6-04`).

Criterios de aceptación:

- issuer, security, listing, símbolo vigente y CIK quedan separados y el CIK
  cuelga de la entidad legal;
- constituir dos veces el mismo universo no duplica identidades;
- un renombre y una salida del índice se historizan sin reescribir la fila
  anterior;
- lo que las fuentes no alcanzan a decidir queda rechazado y nombrado, no
  adivinado;
- el universo del S&P 500 real queda constituido y consultable por ticker.

Controles: `TM-06`, `TM-16`.

Entregado (2026-09-04): `src/modules/universe/` con el dominio
(`index-membership`, `universe-source-records`, `venue-map`,
`resolve-constituents`, `plan-universe-constitution`), el puerto y el orquestador
en `application/`, y el corpus sintético más el doble en memoria en
`infrastructure/`; las ocho tablas del grafo de identidad en
[`src/server/db/schema.ts`](../../src/server/db/schema.ts) con la migración
`drizzle/0004_common_proteus.sql` y su rollback pareado;
`src/server/db/postgres-universe-repository.ts` y
`src/server/persistence/get-universe-repository.ts`.

- Identidad no colapsada: tres emisores producen cuatro instrumentos. Dos clases
  del mismo CIK son dos securities con el mismo `issuer_legal_entity_id`, y el
  CIK se persiste como una única `identifier_assignment` de `subject_type =
legal_entity`. Un ticker sólo alcanza al listing.
- Registro y versiones separados por nivel: la foreign key apunta a la identidad,
  que es inmutable, y no a una fila que cambia con cada renombre. La clave
  primaria de cada versión es `(id, valid_from)`.
- `TM-06`: repetir la constitución no escribe una fila más —los seis contadores
  quedan en cero y el conteo de tablas no cambia—. Un renombre abre una versión y
  cierra la anterior en el mismo instante, y la fila histórica conserva su nombre.
  Una salida del índice cierra la membresía sin borrarla y **sin** deslistar el
  instrumento. Un snapshot que no es posterior a la versión vigente se rechaza
  como `stale_effective_date` en vez de crear un intervalo vacío.
- `TM-05`: un lote sin miembros resueltos no se aplica. La lista descargada rota
  resolvería cero constituyentes y el rebalanceo "vaciaría" el índice cerrando
  cada membresía vigente; el orquestador corta antes.
- Lo irresuelto se nombra: `issuer_not_assigned`, `ambiguous_issuer`,
  `ambiguous_venue`, `missing_exchange`, `unmapped_venue`,
  `duplicate_claim_symbol`, `issuer_conflict` y `unresolved_share_class`. El
  último es deliberado: con estas dos fuentes no se puede distinguir un cambio de
  ticker de una clase nueva, y esa evidencia llega en `F2-04`.
- Convención de separadores `constituent-match-1.0.0`: `BRK.B` y `BRK-B` son el
  mismo ticker escrito por dos fuentes distintas. El match relajado es un segundo
  intento, sólo se acepta si es unívoco, se declara en el resultado y conserva las
  dos formas originales. Se persiste la de la fuente autoritativa.
- Invariantes espejadas en PostgreSQL y verificadas: una sola versión abierta por
  sujeto (`legal_entity_versions_open_uidx`), un identificador autoritativo que no
  puede quedar abierto para dos sujetos
  (`identifier_assignments_authoritative_uidx`) y el hash de contenido obligatorio
  (`index_memberships_content_hash_check`).
- `TM-16`: cada versión conserva `valid_from`, `valid_to`, `available_at`,
  `superseded_at`, `source_id`, `source_document_id`, `content_hash` y
  `recorded_at`. El hash cubre el contenido y **no** el instante de registro, así
  que la misma versión escrita en otra corrida hashea igual.

Verificación: `format:check`, `lint`, `typecheck`, 380 unit tests (345 + 35), 31
integration tests contra PostgreSQL 17.11 local (24 + 7) y `build` con las cuatro
rutas en `ƒ (Dynamic)` pasan. La composición del universo se suma a
`runtime-composition.test.ts`: son seis selectores en vez de cinco, y el nuevo
lanza `RuntimeLockedError` en los seis entornos trabados sin pedir la base.

Diferido con motivo: los parsers de los formatos de cable —CSV del paquete PDDL y
el JSON de `company_tickers_exchange`— llegan con el provider en `F2-03`.
Escribirlos hoy sería fijar una forma de archivo que este slice no puede verificar
contra un payload real, y el contrato que sí se puede fijar sin red es el de los
dos registros de dominio.

Falta para cerrar: constituir el universo real. Necesita el primer egress del
proyecto y por lo tanto los controles de `TM-08`, que se cierran en `F2-03` junto
al provider de la SEC. El owner decidió el 2026-09-04 no adelantarlos acá para no
cerrar el control a medias sobre dos archivos estáticos.

Cierre (2026-09-05): con la base de egress y los parsers de `F2-03`, el universo real
quedó constituido sobre PostgreSQL personal. Evidencia:

- **503 miembros, cero rechazos.** El plan aplicó 500 entidades legales, 503
  securities, 503 listings, 503 símbolos, 500 asignaciones de CIK y 503 membresías,
  con 0 cierres.
- **La identidad no se colapsa, y el número lo prueba:** 500 emisores producen 503
  instrumentos. Los tres de más son Alphabet (`GOOG`, `GOOGL`), Fox (`FOX`, `FOXA`) y
  News Corp (`NWS`, `NWSA`): dos securities bajo un mismo `issuer_legal_entity_id`, con
  una sola asignación de CIK colgando de la entidad legal y no del instrumento.
- **Idempotencia verificada sobre la base real:** la segunda corrida del mismo pin deja
  los siete contadores en cero y no agrega una fila.
- **Consultable por ticker:** `AAPL → Apple Inc. / XNAS / 0000320193`,
  `BRK-B → BERKSHIRE HATHAWAY INC / XNYS / 0001067983`,
  `GOOG` y `GOOGL → Alphabet Inc. / XNAS / 0001652044`. El CIK se persiste normalizado a
  diez dígitos y el símbolo en la forma de la fuente autoritativa, no en la de la lista.
- El corte del índice es el commit del paquete, no el instante de la corrida: dos
  corridas del mismo pin describen el mismo estado del índice.

<a id="f2-03"></a>

#### `F2-03` — SEC EDGAR integrada

- Estado: `done` (2026-09-14; base de egress y parsers del universo el 2026-09-05,
  provider XBRL el 2026-09-14)
- Fase y dependencia: Fase 2; `F2-02`
- Alcance incluido: la primera salida a red del proyecto y sus controles `TM-08`;
  el adaptador de la SEC con `available_at` del filing, vintages y restatements
  preservados; cuarentena ante schema roto; los parsers de los dos formatos de
  cable que `F2-02` dejó diferidos.
- Fuera de alcance: backfill durable con cursor y lease (`F2-05`), corporate
  actions (`F2-04`), golden fixtures congeladas (`F2-06`).

Criterios de aceptación:

- ninguna salida acepta una URL arbitraria: el destino se autoriza contra la
  allowlist de una fuente, por host y prefijo de path;
- un nombre aprobado que resuelve a loopback, red privada o metadata no abre el
  socket, y la validación es la misma resolución que usa la conexión;
- cada redirect vuelve a autorizarse completo y la cadena tiene techo;
- un runtime trabado no genera tráfico ni resuelve un nombre;
- la SEC recibe una identificación con contacto real o no se la contacta;
- `available_at` del filing, vintages y restatements se preservan y un schema roto
  se cuarentena sin reemplazar el último lote válido.

Controles: `TM-05`, `TM-06`, `TM-08`.

Entregado (2026-09-05) — base de egress: `src/server/egress/` con la política pura
(`ip-address-policy`, `egress-policy`, `egress-allowlist`, `egress-user-agent`), el
guard de resolución (`guarded-lookup`), el transporte (`https-transport`), el
orquestador (`fetch-approved-resource`) y la raíz de composición
(`get-egress-client`), más la [ADR 0009](../architecture/adr/0009-egress-boundary.md).

- Estructural, no por convención: no existe una función que acepte una URL sola. La
  allowlist empareja host con prefijos de path, así que `/submissions/` en
  `www.sec.gov` y `/files/…` en `data.sec.gov` se rechazan aunque los dos hosts
  estén aprobados.
- Dos controles que no se cubren entre sí: `sec-edgar` es alcanzable y **no** es
  ingerible. Su rights row sigue en `rights_review_pending`, y un test lo afirma
  para que aprobar una cosa no apruebe la otra por descuido.
- `TM-08` sobre rebinding: la comprobación **es** la resolución. El `lookup`
  validado se le pasa a `https.request`, así que no queda una segunda resolución sin
  vigilar. Se usa `node:https` y no `fetch` justamente porque `fetch` no expone ese
  hook, y el agente es propio con `keepAlive: false` porque una conexión reusada no
  vuelve a resolver el nombre.
- Una dirección no pública rechaza la conexión entera en vez de filtrarse: un host
  aprobado que empezó a resolver a `127.0.0.1` dejó de ser el que se aprobó.
- Las formas heredadas de IPv4 se rechazan en vez de interpretarse —`0177.0.0.1`,
  `2130706433`, `0x7f.0.0.1`—, y los tres prefijos IPv6 que embeben una IPv4 real
  —mapped, NAT64 y 6to4— se clasifican por la dirección embebida.
- El presupuesto de tiempo es uno para la operación completa: un timeout por salto
  dejaría que una cadena de redirects lo multiplique.
- `TM-02`: el error nombra un código cerrado y el destino sin query; la
  identificación rechazada se reporta por su problema y nunca por su valor.
- `TM-01`: `getEgressClient()` lanza `RuntimeLockedError` en los seis entornos
  trabados, antes de construir el transporte.

Verificación: `format:check`, `lint`, `typecheck`, 488 unit tests (380 + 108),
`build` con las cuatro rutas en `ƒ (Dynamic)` y 131 tests E2E pasan. El guard de red
de la suite unitaria **no** se relajó: la política se prueba con un resolver y un
transporte inyectados y ningún test abre un socket.

Verificación fuera de la suite, contra el DNS real del host: `localtest.me` —un
nombre del DNS público que resuelve a `127.0.0.1`— se rechaza como
`address_not_publicly_routable` nombrando `loopback`; `www.sec.gov` y `data.sec.gov`
aprueban sus tres direcciones cada uno; un nombre inexistente cae en
`address_unresolvable`. Es la mitad del control que no se puede probar con un
resolver inyectado: que la clasificación se comporte igual sobre respuestas reales.

Primer egress real del proyecto (2026-09-05): `GET`
`https://www.sec.gov/files/company_tickers_exchange.json` devuelve `200`,
`application/json`, 522.452 bytes en un solo salto y sin redirect. En la misma
corrida, los tres destinos vecinos cortan **antes** del socket: otro path del mismo
host (`path_not_allowlisted`), otro host (`host_not_allowlisted`) y un nombre que
resuelve a loopback (`host_not_allowlisted`, porque la allowlist corre antes que la
resolución, que es el orden correcto).

Contrato de cable confirmado, sin conservar el payload: `fields` es
`["cik","name","ticker","exchange"]`, 10.412 filas, todas de aridad 4; `cik` llega
como **número**, no como string con ceros a la izquierda; `exchange` es
`string | null` y sus valores reales son `CBOE`, `NYSE`, `Nasdaq`, `OTC` y `null`.

Dos hipótesis de `F2-02` quedan confirmadas contra datos reales en vez de asumidas:
el `missing_exchange` que el resolver ya declara existe de verdad —hay filas con
`exchange: null`—, y las cuatro etiquetas reales caen exactamente donde
`venue-map-1.0.0` las esperaba: `CBOE`, `NYSE` y `Nasdaq` están mapeadas y `OTC`
está ausente **a propósito**, así que rechaza en vez de adivinar un MIC.

Entregado (2026-09-05) — parsers y adaptador vivo:
`src/modules/universe/domain/parse-company-tickers-exchange.ts` y
`parse-sp500-constituents.ts`, el puerto
`application/universe-source-provider.ts` y su implementación
`application/live-universe-source.ts`; fila de `datahub-sp500-pddl` en el registro
de fuentes y en la allowlist de egress.

- Los dos parsers leen su **encabezado** en vez de fijar índices de columna. Un
  índice hardcodeado seguiría "funcionando" después de un reordenamiento de la
  fuente y asignaría nombres como tickers: es el modo de falla silencioso que
  importa, y hay un test por parser que lo fija.
- El CSV real trae comillas —`"Saint Paul, Minnesota"` es un campo con una coma
  adentro, en 503 de sus 505 líneas—, así que el lector implementa las reglas de la
  RFC 4180 y no un `split(",")`, que correría las columnas siguientes.
- El CSV publica **su propio CIK y no se lee**. La lista deriva de Wikipedia; tomar
  su CIK crearía un join irreversible sobre una fuente que el registro declara
  universo de desarrollo. Reconciliar ambos y reportar discrepancias es otro slice:
  exige decidir qué significa el desacuerdo, no sólo detectarlo.
- Ninguno de los dos deduplica ni desempata: dos clases del mismo CIK y dos
  emisores que reclaman el mismo ticker pasan enteros, porque resolverlos o
  rechazarlos es de `constituent-match-1.0.0`.
- Fallo de forma del payload y fila inválida están separados: lo primero cuarentena
  el lote entero (`TM-05`), lo segundo se rechaza nombrado —fila y columna, nunca el
  valor (`TM-02`)— mientras el resto sigue.
- El adaptador vivo evalúa **primero los derechos y después la red**: una fuente sin
  rights row aprobada no genera tráfico (`TM-15`), y hay un test que verifica que el
  espía de egress no se llamó. Pide `normalizedStorage` y no `rawStorage`, porque el
  payload no se conserva: pedir de más volvería el gate una formalidad.
- El pin es obligatorio y se comprueba antes que todo lo demás: una URL de
  constituyentes que no fije un SHA completo se rechaza como `source_not_pinned`,
  porque una lista servida desde `main` cambia bajo los pies y la corrida deja de ser
  reproducible.

Validación contra los payloads reales (2026-09-05), que es el motivo por el que
estos parsers estaban diferidos: la tabla de la SEC produce 10.412 asignaciones con
**cero** rechazos y la lista 503 claims con cero rechazos. `resolveConstituents`
resuelve **503 de 503, sin un solo rechazo**: 501 matches exactos y 2 por separador
relajado, que resultan ser exactamente `BRK.B → BRK-B` y `BF.B → BF-B`, los dos
casos para los que se escribió `constituent-match-1.0.0`. Los venues se reparten en
`XNYS` 342, `XNAS` 160 y `BATS` 1, las tres etiquetas que el mapa ya cubría.

Aprobación de derechos (2026-09-05): el owner aprobó `sec-edgar` y
`datahub-sp500-pddl` como `approved_personal` / `spike_ready`, con `personalUse`,
`automatedAccess`, `normalizedStorage` y `derivedStorage` en `allowed`. `rawStorage`
sigue en `unknown` **a propósito**: el payload descargado no se conserva, y el
adaptador pide sólo lo que usa. Base documental: acceso público de la SEC bajo Fair
Access y PDDL 1.0 para el paquete, ambos ya confirmados en la matriz de uso.

Pieza que faltaba y no estaba prevista: el registro de fuentes se declaraba en código
pero nunca se proyectaba a PostgreSQL, así que el gate de derechos habría consultado
una tabla vacía. `syncDeclaredSourceRegistry` la sincroniza en **un solo sentido** —la
declaración revisada es la que vale— de modo que un derecho concedido con un `UPDATE`
a mano vuelve a su valor declarado en la próxima corrida.

Falta para cerrar `F2-03`: el provider XBRL con `available_at` del filing, vintages y
restatements, y las golden fixtures de `F2-06`.

Diferido con motivo: el ritmo de las llamadas —espaciado, concurrencia y
presupuesto por corrida que la matriz de cuotas fija en 2 requests/s, concurrencia 1
y 1.000 requests/run— es `TM-10` y `TM-11`, y se cierra junto al job que las
necesita (`F2-05`). Este cliente no espacia ni cuenta llamadas, así que hasta
entonces el egress es para llamadas puntuales y verificables, no para un job.

Cierre (2026-09-14) — provider XBRL: `src/modules/fundamentals/` (parsers de
`submissions` y `companyfacts`, reglas de período, unidad y disponibilidad, selección
versionada de conceptos, construcción de vintages, adaptador vivo y orquestador),
`source_documents` y las columnas `ingestion_runs.subject_key` y `selection_version`
en la migración `0005` con su rollback pareado, el espaciador de egress y el comando
`pnpm fundamentals:ingest`. Decisiones en la
[ADR 0010](../architecture/adr/0010-sec-xbrl-ingestion.md).

- **`available_at` del filing, medido y no supuesto.** `acceptanceDateTime` es UTC
  real: leído así, 998 de 1.000 aceptaciones del filer 320193 caen dentro del
  horario de EDGAR; leyendo los dígitos como hora de Nueva York caerían 339, y cada
  hecho habría quedado conocible cuatro horas antes de tiempo. Sin aceptación, sólo
  para formularios periódicos, se infiere el fin del día de filing con offset EST y se
  marca `availability_inferred`.
- **Vintages y restatements.** Un re-reporte del mismo valor no crea revisión; un
  valor distinto sí, con la disponibilidad de la primera presentación que lo mostró.
  Lo que no tiene desempate —dos valores en una presentación, dos presentaciones en el
  mismo instante— se rechaza con nombre.
- **Sujeto.** El CIK se resuelve una vez, al corte de la descarga: el universo existe
  desde el 2026-09-05 y resolver al corte de cada hecho rechazaba toda la historia. Un
  test fija el contraste.
- **Cuarentena (`TM-05`).** Un envelope que no se entiende —en cualquier concepto,
  también en uno no seleccionado— deja una corrida `quarantined` con el documento y el
  motivo en el flag, y lo publicado queda idéntico. Una fila de submissions ilegible no
  cae en la disponibilidad inferida: sus hechos se rechazan.
- **Exactitud.** El importe sale del texto fuente del JSON (`context.source`), no de un
  `double`; `12345678901234567890` sobrevive entero.
- **Idempotencia de un documento vivo (`TM-11`).** La clave suma sujeto, selección y
  versión del contenido, sólo cuando existen, así que ninguna clave registrada cambió.
  El mismo contenido deja una corrida `duplicate` que apunta a la original y, si la
  publicación anterior se cortó, la completa bajo la corrida original.
- **Ritmo (`TM-10`).** De a una, 2 requests/s, 1.000 por corrida y hasta 64 archivos
  históricos por empresa; el presupuesto corta antes de abrir la conexión.
- Tres defectos encontrados y corregidos en el camino. El test del orquestador mostró
  que republicar una cadena comparaba sólo contra su punta y rechazaba la vintage
  original como `ambiguous_revision`: la idempotencia ahora mira la cadena entera. Los
  datos reales mostraron los otros dos: el techo de 6 archivos históricos bloqueaba a
  los bancos que emiten notas estructuradas —JPMorgan necesita 41, Goldman Sachs y
  Morgan Stanley 34, Citigroup 30, Bank of America 17—, y los rangos declarados en
  `filings.files` dejan huecos de un día (CIK 19617: el archivo 015 termina el
  2024-04-30 y el 014 empieza el 2024-05-02), así que dos 10-Q caían en disponibilidad
  inferida; ahora se piden los dos vecinos del hueco.

Verificación: `format:check`, `lint`, `typecheck`, 715 unit tests (535 + 180), 36
integration tests contra PostgreSQL 17.11 (31 + 5), `build` con las cuatro rutas en
`ƒ (Dynamic)` y 131 tests E2E pasan. El guard de red de la suite unitaria no se
relajó: el adaptador se prueba con un `EgressFetch` inyectado y fixtures sintéticas con
la forma del cable, sin valores descargados. El rollback de `0005` se verificó sobre
una base descartable: con una fila `year_to_date` falla y deshace todo, sin ella
revierte tipo, columnas y tabla, y `0005` vuelve a aplicarse.

Evidencia sobre datos reales (2026-09-14), en PostgreSQL personal:

- **Apple (CIK 320193), `--apply`:** 3 requests y 3,9 s. De 25.135 puntos en 505
  conceptos, la selección toma 7.000 en 48; salen 3.254 vintages con 150
  re-expresiones, 3.746 re-reportes colapsados, 0 rechazos y 0 disponibilidades
  inferidas; 2.247 presentaciones indexadas y 70 registradas como documentos. Por tipo
  de período: 1.041 `instant`, 1.038 `quarter`, 745 `year_to_date` y 430 `annual`.
- **Idempotencia:** la segunda corrida queda `duplicate`, con 3.254 duplicadas, 0
  rechazos, 70 documentos sin cambios y ninguna fila nueva.
- **`as_known` contra un restatement real.** `us-gaap:Assets` al 2008-09-27: la
  revisión 1 vale 39.572 M, conocible desde la aceptación del 10-Q del 2009-07-22
  20:41:33Z —el 10-K de octubre repitió el valor y se colapsó—; la revisión 2 vale
  36.171 M, desde la aceptación de la 10-K/A del 2010-01-25 21:25:58Z. Un segundo antes
  de esa aceptación `as_known` devuelve 39.572 M; en la aceptación, 36.171 M;
  `latest_restated`, 36.171 M. Es el criterio del gate de Fase 2 sobre una empresa
  real.
- **Dry run sobre otros arquetipos:** Berkshire Hathaway 1.793 vintages y 0 rechazos;
  NVIDIA, con ejercicio no calendario, 3.541 y 0; Realty Income 2.034 con 8 duraciones
  fuera de bucket rechazadas por nombre; Wells Fargo 2.174; JPMorgan 2.078, 47
  requests, 117.525 presentaciones indexadas y 0 inferidas. ExxonMobil muestra el
  límite que sigue: el universo le asigna el CIK de la holding nueva (0002115436), con
  89 puntos, y la historia vive en el CIK anterior.

Límites que quedan declarados en la ADR: un cambio de parser sobre contenido idéntico
se rechaza como `ambiguous_revision` porque la versión del parser está en el hash de la
observación desde `F1-04`; la sucesión de CIK es `F2-04`; lease, reanudación y refresh
por CIK cambiado son `F2-05`; las golden fixtures reales son `F2-06`.

<a id="f2-04"></a>

#### `F2-04` — Corporate actions con vigencia

- Estado: `done` (2026-09-16; iniciado el 2026-09-14)
- Fase y dependencia: Fase 2; `F2-03`
- Alcance incluido, en tres incrementos que se cierran en este orden:
  1. **sucesión de emisor**: una reorganización que cambia el CIK del filer une la
     historia de reporte del antecesor con la del sucesor, sin reasignar hechos ni
     adelantar conocimiento;
  2. **splits**: una re-expresión por split se distingue de un restatement y las
     series por acción se leen en una sola base (`latest_adjusted`);
  3. **símbolos, delistings y fusiones**, partido por el sondeo en dos:
     - **3a — traspasos, delistings y renombres**: la evidencia fechada del índice de
       la SEC lleva al grafo un cambio de mercado, una salida del mercado y un
       renombre, y nombra lo que la SEC no fecha;
     - **3b — vínculos de adquisición y cambios de ticker declarados**: lo que el
       índice no fecha por sí solo y necesita una regla de declaración.
- Fuera de alcance: barrido del universo buscando sucesiones no declaradas
  (`F2-05`, que ya recorre todos los `submissions`), versión de linaje dentro del
  snapshot de valuación (Fase 6), comando permanente de inspección (`F2-06`),
  programas depositarios (`F6-04`).

Criterios de aceptación del incremento 1:

- la sucesión se **declara** con el accession de su presentación y se **verifica**
  contra `submissions` de los dos CIK; lo que no cierra se rechaza con nombre y no
  se infiere un antecesor por nombre;
- `available_at` del vínculo es la aceptación de la presentación de sucesión y su
  vigencia es la fecha del evento que esa presentación declara;
- los hechos del antecesor conservan su sujeto: la historia se une en la lectura,
  y un `as_known` anterior a la aceptación no ve al antecesor;
- el antecesor sólo aporta hechos de períodos anteriores a la vigencia, y ante un
  mismo hecho reportado por los dos gana la vintage conocible más reciente;
- registrar dos veces la misma sucesión no escribe una fila más, y reconstituir el
  universo no abre ni cierra nada por ella;
- ExxonMobil queda con su historia real unida sobre PostgreSQL personal.

Los criterios de los incrementos 2 y 3 están abajo: cada uno se fijó al cerrar el
anterior, con el cable medido, igual que la regla de verificación del incremento 1.

Controles: `TM-05`, `TM-06`, `TM-16`.

Sondeo del cable (2026-09-14), sin conservar payload, 4 requests: el sucesor
`ExxonMobil Holdings Corp` (CIK 2115436) presenta un `8-K12B` con evento el
2026-07-01 y aceptación 16:36:49Z; el antecesor `EXXON MOBIL CORP` (CIK 34088)
presenta el mismo día un 8-K con ítem 3.01 y al siguiente un `25-NSE`. El 10-Q del
segundo trimestre de 2026 es una **presentación conjunta** que figura en los dos
índices, pero sus hechos XBRL están sólo en el `companyfacts` del sucesor: 269
puntos, de los cuales 138 repiten un hecho del antecesor —los 138 con el mismo valor
que su última vintage— y 131 son del trimestre nuevo. La historia del antecesor
cubre de FY2009 a Q1 2026. Esto corrigió una regla antes de escribirla: el sucesor
**sí** reporta períodos anteriores a la vigencia, así que lo verificable es que no
tenga reportes periódicos aceptados antes de la presentación de sucesión.

Entregado (2026-09-14) — incremento 1, sucesión de emisor:
`src/modules/corporate-actions/` (declaración, verificación de evidencia, planner de
registro, linaje de reporte, adaptador vivo, orquestador y lectura con linaje),
`corporate_actions` y `legal_entity_relationships` en la migración `0006` con su
rollback pareado, `src/server/db/postgres-corporate-action-repository.ts`, el
selector `get-corporate-action-repository.ts` y el comando
`pnpm corporate-actions:record`. Decisiones en la
[ADR 0011](../architecture/adr/0011-issuer-succession-reporting-lineage.md).

- **Declarada y verificada, no detectada.** `declared-successions.ts` cita los dos
  CIK y el accession; `sec-succession-evidence-1.0.0` la contrasta con los índices de
  los dos filers y rechaza con diez códigos nombrados. Lo que no cierra deja una
  corrida `quarantined` con el código en el flag y no toca el grafo.
- **Tiempo.** `available_at` del vínculo es la aceptación del `8-K12B`; `valid_from`
  es la fecha del evento a las 00:00 de Nueva York, verificada en PostgreSQL por
  `legal_entity_relationships_valid_from_check` con su base de zonas. Los días de
  cambio de horario y la regla anterior a 2007 salen de esa base, no de una regla
  escrita a mano.
- **Identidad (`TM-06`).** El antecesor entra al grafo como entidad legal propia con
  su CIK autoritativo; el sucesor conserva su ID. Un antecesor abierto por sucesor,
  un sucesor por antecesor y ningún ciclo, en índices únicos parciales y en dominio.
- **Linaje en la lectura.** `reporting-lineage-1.0.0` une segmentos que conservan su
  `subject_id`: el antecesor aporta hechos anteriores a la vigencia y un hecho de dos
  filers se resuelve por la revisión conocible más reciente. La ingesta por ticker
  suma los CIK de los antecesores, cada uno en su corrida.
- **Idempotencia y recuperación (`TM-11`, `TM-16`).** Registrar dos veces la misma
  sucesión deja una corrida `duplicate` y ninguna fila de grafo; un registro cortado
  después de anotar su corrida se completa bajo la corrida original.
- **Pieza no prevista:** `parseSecSubmissions` devuelve el nombre del filer, sin
  cuarentenar el índice si falta, porque el nombre legal del antecesor sale de la SEC
  y no de la declaración.

Verificación: `format:check`, `lint`, `typecheck`, 802 unit tests (715 + 87), 43
integration tests contra PostgreSQL 17.11 (36 + 7), `build` con las cuatro rutas en
`ƒ (Dynamic)` y 131 tests E2E pasan. El rollback de `0006` se verificó sobre una base
descartable: quita tablas y tipos, y `0006` vuelve a aplicarse.

Evidencia sobre datos reales (2026-09-14), en PostgreSQL personal:

- **Registro:** 2 requests; antecesor `EXXON MOBIL CORP`, vigencia 2026-07-01,
  `8-K12B` aceptada 16:36:49Z, último reporte previo el 10-Q al 2026-03-31. Escribió 1
  entidad, 1 CIK, 1 evento, 1 vínculo y 1 documento. La segunda corrida quedó
  `duplicate` y sólo sumó su propia fila de auditoría.
- **Ingesta:** `--ticker XOM --apply` con 5 requests publicó 89 vintages del sucesor y
  2.510 del antecesor, con 28 re-expresiones, 0 rechazos y 0 disponibilidades
  inferidas.
- **Linaje:** `us-gaap:Revenues` anual pasa de 0 ejercicios con el sucesor solo a 17
  (FY2009 a FY2025), y `us-gaap:NetIncomeLoss` a 19. Sobre la selección completa se
  ven 2.522 hechos, 2.433 del antecesor; los 49 que reportaron los dos filers tienen
  el mismo valor y ninguno difiere. Un segundo antes de la aceptación del `8-K12B` el
  linaje tiene un segmento; en la aceptación, dos. Los ingresos del segundo
  trimestre de 2025 salen del antecesor consultados al 2026-08-01 y del sucesor hoy,
  con el mismo valor y la disponibilidad de cada presentación.
- **Universo:** planificar la constitución en memoria con el antecesor ya en el grafo
  no abre ni cierra nada por la sucesión.

Material para el incremento 3, encontrado al replanificar el universo contra la tabla
viva de la SEC: el pin de la lista no cambió, pero la tabla sí. `BEN` pasó de
`FRANKLIN RESOURCES INC` a `FRANKLIN TEMPLETON INC` —un renombre, que con el mismo pin
se rechaza como `stale_effective_date` en vez de inventarle vigencia— y `KHC` pasó de
`Nasdaq` a `NYSE`, un traspaso de mercado que el planner sólo puede nombrar como
`unresolved_share_class`.

##### Incremento 2 — splits (especificado el 2026-09-14, entregado el 2026-09-15)

Problema medido en PostgreSQL personal: de las 150 re-expresiones de Apple, 71 tienen
ratio de split (7 por el de 2014, 4 por el de 2020, 28 por los dos) y la cadena de
revisión las trata igual que la 10-K/A de 2010. Bajo `latest_restated` el EPS básico
anual mezcla tres bases: FY2008 6,94 (antes de los dos splits), FY2012 6,38 (sólo el
7:1) y FY2019 2,99 (los dos). Cualquier cálculo por acción sobre esa serie da mal.

Idea central a validar: la base de un valor por acción la decide **la presentación
que lo reportó**, no el período. Por ASC 260 la primera presentación posterior al
split ya viene ajustada, así que no hace falta la fecha efectiva exacta del split:
alcanza con saber cuál fue la primera presentación en base nueva.

Antes de escribir código:

1. **Sondeo del cable** sobre Apple (7:1 en 2014, 4:1 en 2020) y NVIDIA (4:1 en 2021,
   10:1 en 2024), con el patrón de siempre: qué presentaciones traen
   `us-gaap:StockholdersEquityNoteStockSplitConversionRatio1`, con qué período y
   valor, y si esa misma presentación re-expresa EPS y acciones con el mismo ratio.
   Buscar también un reverse split real en el universo.
2. **Enmienda de la ADR 0003:** `decimal.js` sólo se importa desde
   `decimal-policy.ts` dentro de `src/modules/valuation/`, y ajustar por un ratio
   exige aritmética decimal fuera de la valuación. Mover la política a un módulo
   compartido es la primera pieza del incremento.
3. **Decidir el sujeto del split.** Los hechos XBRL cuelgan de la entidad legal, pero
   un split es de la security. Con una sola security por emisor el vínculo es
   unívoco; Alphabet, Fox y News Corp tienen dos y hay que declarar qué pasa ahí en
   vez de adivinarlo.

Criterios de aceptación (borrador; se ajustan con lo que muestre el sondeo, como se
corrigió la regla del incremento 1):

- un split se registra como `corporate_action` `split` o `reverse_split` con ratio
  exacto en dos decimales —nunca un `number` binario— y la presentación que lo prueba;
  su `available_at` es la aceptación de la primera presentación en base nueva;
- dos evidencias independientes —el concepto de ratio y la re-expresión coherente de
  EPS y acciones en la misma presentación— lo confirman por regla; con una sola queda
  `candidate` y no ajusta nada;
- las filas publicadas no se reescriben: una re-expresión por split se clasifica en la
  lectura, y de las 150 de Apple las 71 con ratio de split quedan marcadas y las 79
  restantes no;
- `latest_adjusted` devuelve el EPS de Apple FY2008, FY2012 y FY2019 en una sola base,
  con la transformación versionada nombrada en cada fila; FY2012 vale 44,64 ÷ 28 =
  1,594;
- `as_known` no cambia: al 2014-05-01 el EPS básico de FY2012 sigue siendo 44,64;
- un valor reportado por una presentación posterior a todos los splits conocidos sale
  igual en `latest_adjusted` que en `latest_restated`.

Fuera del incremento 2: precios y market cap (no hay datos de mercado), dividendos en
acciones y spin-offs (incremento 3).

Entregado (2026-09-15) — incremento 2, splits: `src/modules/numeric/` (la política
decimal compartida), `share-basis`, `verify-split-evidence`, `plan-split-recording` y
`split-adjustment` en `src/modules/corporate-actions/domain/`; el puerto, el adaptador
vivo y el orquestador `record-splits` en `application/`; `parse-sec-company-concept`
en `src/modules/fundamentals/domain/`; `split` y `reverse_split` con
`corporate_actions_split_terms_check` en la migración `0007` con su rollback pareado;
el dataset `sec.companyconcept` en el registro de fuentes y el comando
`pnpm corporate-actions:splits`. Decisiones en la
[ADR 0012](../architecture/adr/0012-stock-splits-share-basis.md) y en la enmienda de la
[ADR 0003](../architecture/adr/0003-decimal-arithmetic-valuation-engine.md).

Lo que el sondeo cambió antes de escribir la regla (2026-09-15, sin conservar
payload): el ratio **no alcanza solo** —Alphabet lo declara en el 10-Q de abril de
2022, tres meses antes del split y con los valores en base vieja; Carvana declara
`0.0556` y Citizens `6` sin ningún split—; su **fecha no es la del split** —NVIDIA
asocia el 4:1 al 2021-06-03 y después al 2021-07-19—; `companyconcept` publica
exactamente los mismos puntos que `companyfacts`; y el EPS re-expresado trae el
redondeo de centavos del filer.

Los tres puntos que la especificación dejaba abiertos:

1. **Sondeo:** hecho arriba. Reverse splits reales del universo: Citigroup `0.1`,
   Duke Energy `0.3333` y Howmet `0.33`; Motorola Solutions y AIG no etiquetan el
   concepto.
2. **Enmienda de la ADR 0003:** la política vive en `src/modules/numeric/` y cada
   consumidor liga su error con `createDecimalOperations`; la valuación no cambió un
   import, y una regla de ESLint hace estructural que un solo archivo importe
   `decimal.js`.
3. **Sujeto:** la entidad legal, con `terms.scope = filer_reported_shares`. El
   concepto llega sin dimensiones y afirma que cambió la base que ese filer reporta,
   no qué clase se dividió; así Alphabet no queda afuera por una decisión que el cable
   no permite tomar.

Criterios, contra lo que se entregó:

- **Registro con ratio exacto y presentación que lo prueba.** `split` o
  `reverse_split` sobre la entidad legal, ratio como texto exacto en `terms` y la
  accession confirmante como `source_document_id`; `available_at` es su aceptación y
  `effective_on` el cierre del primer período en base nueva. PostgreSQL rechaza un
  ratio uno, un ratio que no es decimal canónico —sin romper el cast—, un reverse split
  mayor que uno y un split sobre una security.
- **Dos evidencias; con una sola, `candidate` que no ajusta nada.** El ratio y la
  re-expresión de al menos un EPS y al menos un conteo de acciones en la **misma**
  presentación. Lo que no cierra queda con diez motivos nombrados; lo que repite el
  ratio corrobora al split vecino con el mismo ratio.
- **Las filas publicadas no se reescriben y la re-expresión se clasifica en la
  lectura.** Sobre Apple en PostgreSQL personal: **150 re-expresiones, 71
  `split_reexpression` y 79 no**; sin splits registrados, las 150 parecen
  restatements.
- **`latest_adjusted` en una sola base, con la transformación nombrada.** EPS básico
  FY2008 0,2479 (×28), FY2012 1,595 (×4), FY2019 2,99 (×1), cada fila con
  `split-adjustment-1.0.0` y su factor. **Corrección del borrador:** FY2012 no es
  44,64 ÷ 28 = 1,594 sino 6,38 ÷ 4 = 1,595. `latest_restated` elige la revisión más
  reciente, que es la re-expresión que Apple publicó en el 10-K de 2014 ya redondeada a
  centavos; partir del 44,64 original ignoraría la política de revisión.
- **`as_known` no cambia.** Al 2014-05-01 el EPS básico FY2012 es 44,64 con la base
  reportada y también con `latest_adjusted`, porque el split todavía no era
  conocible.
- **Un valor posterior a todos los splits sale igual en las dos políticas.** FY2023
  6,16 con factor 1.

Verificación: `format:check`, `lint`, `typecheck`, 924 unit tests (802 + 122), 51
integration tests contra PostgreSQL 17.11 (43 + 8), `build` con las cuatro rutas en
`ƒ (Dynamic)` y 131 tests E2E pasan. El rollback de `0007` se verificó sobre una base
descartable: con un split registrado falla y deshace todo, sin él reconstruye el tipo y
quita el check, y `0007` vuelve a aplicarse. `queryObservations` ahora rechaza
`latest_adjusted` con `unsupported_revision_policy` en vez de devolver la base
reportada en silencio, y la corrida de referencia conserva sus dos hashes con la
política compartida.

Evidencia sobre datos reales (2026-09-15), en PostgreSQL personal, con `0007` aplicada:

- **Apple:** 1 request. 7:1 confirmado en el 10-Q aceptado el 2014-07-23 20:32:48Z
  —4 EPS y 4 acciones, 1 outlier: la corrección de escala de 899.213 a 6.294.494.000—
  y 4:1 en el 10-K del 2020-10-29 22:06:25Z —18 EPS, 5 acciones, 0 outliers—; las
  otras cinco presentaciones corroboran. La segunda corrida queda `duplicate` y no
  escribe nada. Un segundo antes de la aceptación del 10-Q de 2014 el promedio de
  acciones FY2012 vale 934.818.000; en la aceptación, ×7 = 6.543.726.000, el mismo
  valor que Apple re-expresó después.
- **NVIDIA** (ingerida en esta sesión, 3.541 vintages): 4:1 en el 10-Q del 2021-08-20 y
  10:1 en el del 2024-08-28, 4 EPS y 4 acciones cada uno. De sus 107 re-expresiones
  sensibles, 58 son del split; las 49 restantes son restatements reales —correcciones
  de escala ×0,001 y ×1.000 en 2009–2012, redondeo a millones, la adopción de
  ASU 2016-09 y un acumulado de 2017 mal etiquetado que va y vuelve—. El EPS diluido
  anual queda ×40 antes de 2021, ×10 entre los splits y ×1 después.
- **Alphabet** (ingerida en esta sesión): 20:1 confirmado en el 10-Q del 2022-07-27, no
  en el de abril, que corrobora como anuncio; los dos ratios `2` de 2016 —el dividendo
  en acciones de Google de 2014, reportado por otro CIK— quedan candidatos. 15 de sus
  15 re-expresiones sensibles son del split.
- **Duke Energy** (ingerida en esta sesión): el reverse split 1:3 de 2012 queda
  `candidate` con `ratio_declared_after_reexpression`. El `0.3333` aparece recién en el
  10-K de 2014 y el job nombra la primera presentación en base nueva, el 10-Q del
  2012-08-08, que publicó las acciones divididas por tres sin re-expresar el EPS; la
  primera con EPS y acciones es la del 2012-11-08, y nombrarla habría ajustado dos
  veces las acciones de agosto.

Límites declarados en la ADR: un split que la regla no confirma no ajusta nada y la
lectura no lo advierte fila por fila (Duke y Citigroup necesitan una confirmación
declarada que hoy no existe); un ratio redondeado se aplica como se declaró; la lectura
no sabe si el job corrió para el emisor, así que va después de cada ingesta hasta
`F2-05`; una fila sensible de un antecesor falla bajo `latest_adjusted` porque la
conversión de acciones de la sucesión no está registrada.

##### Incremento 3 — símbolos, traspasos, delistings y fusiones (especificado el 2026-09-15; 3a entregado el 2026-09-15, 3b entregado el 2026-09-16)

Material medido al cerrar el incremento 2, 3 requests de `submissions` sin conservar
payload:

- **Renombre:** BEN publica `formerNames` con `FRANKLIN RESOURCES INC` hasta
  2026-08-14T04:00Z y un 8-K con ítem 5.03 el 2026-07-31. Con el mismo pin de la lista,
  la reconstitución ya lo rechaza como `stale_effective_date` en vez de inventarle
  vigencia (incremento 1).
- **Traspaso de mercado:** KHC presenta un 8-K con ítem 3.01 el 2026-08-26 y un Form
  `25` el 2026-09-08, pero `submissions.exchanges` **todavía dice Nasdaq** mientras la
  tabla de tickers de la SEC ya dice NYSE: las dos fuentes no cambian el mismo día.
- **Cambio de ticker sin rastro en `submissions`:** META trae `Facebook Inc` hasta
  2021-10-27 en `formerNames`, pero el paso de FB a META de 2022 no figura: `tickers`
  sólo publica el vigente.

Antes de escribir código:

1. **Sondeo de la historia de símbolos:** qué fuente fechada prueba un cambio de
   ticker que `submissions` no guarda —el historial del paquete de constituyentes por
   commit, el Form 25 del listing viejo, el 8-K— sobre META, BEN y un delisting por
   adquisición real del universo.
2. **Decidir el evento de un traspaso:** si el Form 25 del mercado viejo y el primer
   día en el nuevo alcanzan para cerrar un listing y abrir otro sin inventar la fecha
   intermedia, y qué pasa mientras las dos fuentes de la SEC no coinciden.
3. **Decidir cuándo una fusión une historias:** una adquisición no entra al linaje de
   reporte (ADR 0011); hay que declarar qué vínculo registra y qué lectura lo usa.

Criterios de aceptación (borrador; se ajustan con lo que muestre el sondeo):

- un renombre abre una versión nueva de la entidad legal con la fecha de `formerNames`
  y la presentación que lo acompaña; la versión anterior conserva su nombre y un
  `as_known` anterior no ve el nuevo;
- un cambio de ticker abre un `listing_symbol` nuevo y cierra el anterior en el mismo
  instante, con evidencia fechada; sin evidencia fechada se rechaza con nombre en vez
  de tomar la fecha de la corrida;
- un traspaso de mercado cierra el listing en el MIC viejo y abre otro en el nuevo sin
  reciclar el ID de la security; mientras la tabla de tickers y `submissions`
  discrepan, la reconstitución no decide y lo nombra;
- un delisting cierra el listing con la fecha del Form 25 o `25-NSE` y no deslista la
  security de otros mercados ni borra su membresía histórica;
- una adquisición registra un vínculo que **no** une historias de reporte, y la lectura
  del adquirente no ve los hechos del adquirido;
- reconstituir dos veces el mismo estado no abre ni cierra nada.

Fuera del incremento 3: dividendos en acciones y spin-offs con reparto de base
(evaluar contra el cable antes de sumarlos), confirmación declarada de splits
candidatos, precios y market cap.

Lo que el sondeo cambió antes de escribir la regla (2026-09-15, sin conservar payload;
13 requests a la SEC y el historial de 39 commits del CSV de constituyentes desde
enero de 2025, comparados de a pares para encontrar casos reales):

- **Traspaso** (Kraft Heinz Nasdaq→NYSE; Fiserv NYSE→Nasdaq con FI→FISV): el emisor
  presenta `8-A12B` y `25` con segundos o minutos de diferencia y el mercado nuevo
  presenta el `CERT`. Un `8-A12B` con `CERT` y sin `25` es deuda: los dos lo hicieron.
- **Delisting por adquisición** (Hologic, Electronic Arts, AvalonBay): `25-NSE` del
  mercado y 8-K con 2.01, 3.01 y 5.01 el mismo día, en cualquier orden. El `25-NSE`
  de Kraft Heinz de 2025 no tiene 3.01: retiró deuda y las acciones siguieron.
- **Quién presentó** es el prefijo del accession: `0001354457` es Nasdaq y
  `0000876661` NYSE según la propia SEC. `submissions` publica además `items` y
  `formerNames` con borde.
- **La tabla sí deja de mostrar a quien sale** —Hologic, EA y AvalonBay ya no están—,
  aunque `submissions.tickers` siga publicando EA y AVB. La discrepancia entre
  `submissions.exchanges` y la tabla que el borrador pedía nombrar no decide nada: la
  fecha la ponen las presentaciones.
- **Un cambio de ticker en el mismo mercado no deja nada fechado**: BK→BNY, MMC→MRSH y
  SATS→ECHO no tienen `8-A12B`, `CERT` ni `25`. El paso de FB a META tampoco.
- **Una adquisición entre dos miembros** (AvalonBay por Vivmark, ex Equity
  Residential) comparte accessions de `425` y `S-4` en los dos índices; en los otros
  dos casos el adquirente es privado y no está en el grafo.
- **Defecto encontrado leyendo el planner:** un constituyente rechazado en la etapa de
  plan quedaba fuera de los miembros y, con un pin nuevo, **se cerraba su membresía
  como salida del índice**.

Los tres puntos que la especificación dejaba abiertos:

1. **Historia de símbolos:** no hay fuente fechada para un cambio de ticker en el mismo
   mercado. La lista por commit fecha el scraping, no el cambio. Queda rechazado con
   nombre y la confirmación declarada pasa a 3b.
2. **Evento de un traspaso:** alcanza sin inventar fechas. Se escribe en el instante en
   que la evidencia quedó completa —el `CERT`—, que es cierre, apertura y
   `available_at` a la vez; no se usa la vigencia legal del `25`, que el cable no
   publica.
3. **Fusión:** un delisting registra `change_in_control_completed` sin vínculo; el
   vínculo que no une historias es 3b, con la pareja de `425` compartidos como
   evidencia a evaluar.

Entregado (2026-09-15) — incremento 3a, traspasos, delistings y renombres:
`parse-sec-listing-index`, `detect-listing-divergences`, `verify-listing-evidence` y
`plan-listing-reconciliation` en `src/modules/corporate-actions/domain/`; puerto,
adaptador vivo y orquestador `reconcile-listings` en `application/`; `applyListingPlan`
en los repositorios en memoria y PostgreSQL; `listing_transfer` y `delisting` con
`corporate_actions_listing_terms_check` en la migración `0008` con su rollback pareado;
el comando `pnpm corporate-actions:listings`; y `universe-constitution-1.1.0`.
Decisiones en la [ADR 0013](../architecture/adr/0013-listing-events-dated-evidence.md).

Criterios, contra lo que se entregó:

- **Renombre con la fecha de `formerNames`; la versión anterior conserva su nombre y un
  `as_known` anterior no ve el nuevo.** Cumplido con una corrección que el borrador no
  preveía: el renombre de BEN es **anterior** a la versión registrada, así que se
  supersede en la descarga en vez de cerrarse en el pasado. No hay «presentación que lo
  acompaña»: el 5.03 también se usa para estatutos, y el documento es
  `submissions/CIK…json`.
- **Cambio de ticker con evidencia fechada; sin ella, rechazo con nombre.** Sin
  evidencia en ningún caso medido: `symbol_change_without_dated_evidence`. Un ticker
  nuevo que llega con un traspaso (FI→FISV) viaja en el listing nuevo.
- **Traspaso que cierra el listing viejo y abre otro sin reciclar la security.** Cumplido,
  con otro `listing_id` sobre la misma security y la membresía intacta.
- **Delisting con la fecha del `25-NSE` que no deslista la security ni borra la
  membresía.** Cumplido, con la corrección de que el instante es el de la evidencia
  completa: AvalonBay cierra con su aviso de las 20:01, no con el `25-NSE` de las 14:53.
- **Adquisición con vínculo que no une historias.** Pasa a 3b.
- **Reconstituir dos veces el mismo estado no abre ni cierra nada.** Cumplido sobre la
  base personal y sobre la réplica, y reforzado: un rechazo ya no cierra membresías.

Verificación: `format:check`, `lint`, `typecheck`, 969 unit tests (924 + 45), 55
integration tests contra PostgreSQL 17.11 (51 + 4), `build` con las cuatro rutas en
`ƒ (Dynamic)` y 131 tests E2E pasan. El rollback de `0008` se verificó sobre una base
descartable: con delistings registrados falla y deshace todo, sin ellos reconstruye el
tipo y quita el check, y `0008` vuelve a aplicarse.

Evidencia sobre datos reales (2026-09-15):

- **PostgreSQL personal, con `0008` aplicada.** Dry run y `--apply` con 3 requests: dos
  divergencias y dos corridas `succeeded`. **Kraft Heinz**: `XNAS:KHC` se cierra y
  `XNYS:KHC` se abre en el `CERT` de NYSE aceptado el 2026-09-09T12:44:23Z, con `25`
  `0001637459-26-000062`, `8-A12B` `-000061` y aviso 3.01 `-000057`; un segundo antes
  el grafo resuelve `XNAS`, en el `CERT` `XNYS`. **Franklin Templeton**: la versión
  `FRANKLIN RESOURCES INC` queda superseded y `FRANKLIN TEMPLETON INC` vale desde el
  2026-08-14T04:00Z; conocido un segundo antes de la corrección el nombre al
  2026-09-10 sigue siendo el viejo. La segunda corrida hace 1 request y encuentra 0
  divergencias. Replanificar el universo con el mismo pin pasa de **2 rechazos a 0**
  sin abrir ni cerrar nada.
- **Base descartable constituida con el pin del 2026-07-22** —con las filas de la tabla
  que EA y AVB tenían antes de salir, declaradas como réplica porque la tabla no tiene
  historia—: la reconciliación detecta los dos `listing_unassigned` y los deslista con el
  cable real. **Electronic Arts** en `XNAS` el 2026-08-04T20:57:00Z (`25-NSE` de Nasdaq
  `0001354457-26-000757` y 8-K `0001140361-26-031157`); **AvalonBay** en `XNYS` el
  2026-08-17T20:01:44Z. Las dos con `change_in_control_completed`. La segunda pasada
  no encuentra nada; el pin del 2026-09-05 cierra las dos membresías como salida del
  índice y abre las tres altas; la tercera constitución no escribe nada.

Límites declarados en la ADR: cambios de ticker sin evidencia rechazados; delistings
sin vínculo al adquirente; sólo Nasdaq y NYSE en el mapa de mercados; la security de
un adquirido sigue vigente; corregir un listing se rechaza; un renombre posterior
cerrado en el lugar tiene el mismo límite que el del planner del universo.

##### Incremento 3b — vínculos de adquisición y cambios de ticker declarados (especificado el 2026-09-15, entregado el 2026-09-16)

Material medido en el sondeo del 3a:

- **AvalonBay → Vivmark (ex Equity Residential)**: los dos índices comparten las
  accessions de los `425` y del `S-4`; el adquirido presenta `25-NSE`, 8-K 2.01/3.01/5.01
  y `15-12G`; el adquirente, 8-K con 2.01 y 5.03 el mismo día y `formerNames` con el
  nombre anterior. El universo real ya tiene a Vivmark (`VMRK`) y no a AvalonBay.
- **Cambios de ticker sin evidencia**: BK→BNY, MMC→MRSH y SATS→ECHO, todos en el
  universo real con el ticker nuevo porque se constituyó después.

Antes de escribir código:

1. **Sondeo de los `425` compartidos**: si la pareja de accessions en los dos índices
   identifica sin ambigüedad adquirente y adquirido —un `425` también lo presentan
   terceros— y si hay un caso con los dos miembros en el grafo al mismo tiempo.
2. **Decidir la declaración de un cambio de ticker**: qué verifica el job cuando el
   owner declara la fecha —que la tabla asigne el ticker nuevo al mismo CIK, que el
   viejo haya desaparecido— y qué `decided_by` y `available_at` quedan.

Criterios de aceptación (borrador):

- una adquisición entre dos entidades del grafo registra un vínculo `acquired_by` con
  la aceptación del 8-K 2.01 del adquirido, que **no** entra al linaje de reporte: la
  lectura del adquirente no ve los hechos del adquirido;
- un cambio de ticker declarado cierra y abre `listing_symbol` en la fecha declarada,
  con `decided_by = owner`, y un `as_known` anterior a la declaración no lo ve;
- lo que la declaración no cierra se rechaza con nombre y no toca el grafo.

Entregado (2026-09-16): [ADR 0014](../architecture/adr/0014-declared-corporate-events.md),
`declared-event.ts`, `plan-declared-event.ts`, `record-declared-event.ts`,
`applyDeclaredEventPlan` en ambos repositorios, migración
`0009_pretty_thunderbird.sql` con rollback pareado y
`pnpm corporate-actions:declare --file <path>`;
[protocolo y ejemplos sintéticos](../runbooks/declared-corporate-events.md).

El sondeo previo corrigió el borrador:

- 15 accessions `425` compartidas entre AvalonBay y Vivmark, presentadas por agentes;
  no prueban la dirección. La intersección reciente no trae `S-4`. Los roles se
  declaran después de leer los 8-K y se corroboran con sus ítems y fecha de evento.
- La aceptación del adquirido es 20:01:44Z; la del adquirente 20:01:49Z. El vínculo
  usa **la última aceptación requerida**, corrigiendo los cinco segundos de
  anticipación que habría introducido el borrador.
- El ticker conserva `decidedBy = owner`, instante y motivo de la declaración. Su
  `availableAt` es la primera verificación satisfactoria, no la fecha del cambio.
  Superseder la fila original y agregar viejo-cerrado/nuevo-abierto conserva el
  resultado de un `as_known` anterior. Una tabla incompleta no prueba ausencia;
  una fila del símbolo con mercado desconocido tampoco se descarta como ausente.

Criterios cumplidos:

- `acquired_by` entre dos entidades del grafo, sin incorporar compañías desconocidas,
  sin unir historias ni siquiera solicitar hechos del adquirido en la lectura del
  adquirente; un comprador admite varias adquisiciones y sólo `reporting_successor`
  mantiene un antecesor único;
- cambio de ticker sobre el mismo listing/security con vigencia y conocimiento
  separados, declaración explícita y tabla SEC completa como corroboración;
- schema estricto y entrada acotada, derechos/modo/identidad antes de red, rechazos
  nombrados, fallo y conflicto de documentos sin cambiar el grafo;
- transacción atómica, rechazo de planes desactualizados, replay sin versiones nuevas
  y recuperación después del registro de auditoría/documentos.

Evidencia: 1.004 unit tests (969 + 35), 62 integration tests (55 + 7), build con las
cuatro rutas dinámicas y 131 E2E aprobados (2 casos mobile omitidos en proyectos
exclusivamente desktop). `format:check`, `lint`, `typecheck` y `git diff --check`
aprobados. Rollback probado en base creada para ese propósito: rechaza eventos en
uso sin perderlos, revierte tipos sin datos y permite reaplicar `0009`. Migración
aplicada también al PostgreSQL personal; no se aplicó ninguna declaración personal.

Validación real (2026-09-15, 3 requests adicionales, sin conservar payload): sobre
una **réplica técnica del grafo anterior** —no una declaración del owner— el planner
admite AvalonBay→Vivmark desde 2026-08-17T04:00Z y conocible desde 20:01:49Z;
EQR→VMRK cierra/abre el símbolo el 2026-08-18T04:00Z y queda conocible desde la
verificación. Nada se escribió en el grafo personal. Las pruebas PostgreSQL usan
fixtures sintéticas conforme a la política del repositorio.

`F2-04` cierra. Límites: no se infieren roles desde accessions, no se reconstruye un
ticker anterior al grafo registrado, y canjes/spin-offs requieren evidencia distinta.
El backfill durable sigue en `F2-05`.

#### `F2-05` — Backfill y refresh durable

- Estado: `done` (2026-09-18, iniciado el 2026-09-16). Los cuatro incrementos
  están entregados: jobs durables (2026-09-16); la ventana (paso 1), las filas más
  livianas (paso 2) y la poda (paso 3), los tres el 2026-09-17; el presupuesto
  diario con kill switch por fuente y el refresh de CIK cambiados, los dos el
  2026-09-18.
- Fase y dependencia: Fase 2; `F2-04` cerrado.
- Alcance, en cuatro incrementos que se cierran en este orden:
  1. **jobs durables** (entregado):
     - ADR del almacenamiento de jobs y presupuestos;
     - cursor y checkpoint, lease, vencimiento, poison policy y recuperación
       manual, con reloj inyectado y PostgreSQL;
     - backfill manual del universo sobre la SEC.
  2. **ventana de historia de cinco ejercicios y almacenamiento eficiente**
     (entregado: la ventana y las filas más livianas; ver abajo).
  3. **presupuesto diario y kill switch por fuente** (entregado), en PostgreSQL y
     antes de cualquier programación. Los comandos manuales de un ticker pasan a
     respetarlos.
  4. **refresh de CIK cambiados**: `submissions` detecta presentaciones nuevas y
     sólo esos filers vuelven a bajar companyfacts. El conjunto que recorre son
     **los filers que ya tienen fundamentals publicados**
     ([ADR 0021](../architecture/adr/0021-refresh-followed-set.md)). La
     programación llega recién después, con su propio gate.
- El issue completo debe probar idempotencia, concurrencia entre procesos, límites
  por corrida y por día, kill switch, `429`, reanudación tras un crash y poison
  policy. La página sigue leyendo PostgreSQL: ninguna request recorre los 503
  emisores.
- Controles: `TM-10`, `TM-11`, `TM-16`.
- No autoriza cron live, gasto ni recursos externos.
- Desde la [ADR 0016](../architecture/adr/0016-analysis-scope-sector-matrices.md):
  - el backfill del universo deja de ser objetivo de producto;
  - el job sirve planes por ticker y por sector;
  - el refresh del incremento 4 recorre sólo el conjunto seguido, no el universo;
    la [ADR 0021](../architecture/adr/0021-refresh-followed-set.md) reemplaza esa
    definición —«las empresas valuadas y los sectores con matriz»— por los filers
    que ya tienen fundamentals publicados, que hoy son seis y crecen con cada
    ingesta.

Criterios de aceptación del incremento 1:

- el almacenamiento se decide por ADR, sin dependencias estructurales nuevas;
- el lease vence y está cercado por token:
  - dos procesos no corren la misma fuente;
  - un proceso muerto no la retiene más que el TTL;
  - un proceso zombi no escribe;
- cursor y checkpoint se escriben en la misma transacción, en orden estricto, y
  una corrida retoma desde el cursor;
- poison policy: el intento se cuenta al empezar, los huérfanos se recuperan y hay
  un techo de intentos;
- las señales de la fuente no gastan intentos, y el presupuesto por corrida
  reserva el peor caso de una empresa;
- la recuperación manual queda auditada: pausar, reanudar, cancelar, reencolar y
  liberar;
- el reloj es inyectado, el mismo contrato corre sobre el doble en memoria y sobre
  PostgreSQL, y la concurrencia se prueba con conexiones reales.

Entregado (2026-09-16) — incremento 1, jobs durables. Decisiones en la
[ADR 0015](../architecture/adr/0015-durable-ingestion-jobs.md) y operación en el
[runbook](../runbooks/ingestion-backfill.md).

- `src/modules/ingestion/`:
  - dominio `ingestion-job` y `ingestion-job-transitions`;
  - puerto `ingestion-job-store` con su contrato compartido;
  - worker `run-ingestion-job`;
  - doble en memoria.
- `src/modules/fundamentals/`: plan del backfill, observador de señales de la SEC
  y ejecutor.
- `postgres-ingestion-job-store.ts` y la raíz de composición.
- Migración `0010`, con cuatro tablas y rollback pareado.
- Comandos `pnpm fundamentals:backfill` y `pnpm ingestion:jobs`.

Lo que fija el incremento:

- **Lease por fuente.** Lo que se protege es la cuota de la SEC, no un job.
  - Vencer habilita la toma, no la produce.
  - Cada escritura del worker está cercada por el token y renueva el vencimiento.
  - Un lock transaccional por fuente (`pg_advisory_xact_lock`) serializa las
    transiciones: sin deadlocks y sin lecturas viejas.
- **Cursor = primer item no terminal**, recalculado en el mismo commit que el
  checkpoint. Reencolar lo hace retroceder sin una regla aparte.
- **Poison policy.** El intento se cuenta al empezar. El próximo dueño recupera el
  huérfano de un proceso muerto, que se envenena al tercer intento.
- **Señales de la fuente.**
  - `429`, `403`, `503` y la red caída difieren el job sin gastar el intento.
  - Una espera de hasta 5 minutos se hace con el lease tomado.
  - Tres señales seguidas frenan la corrida.
- **Presupuesto.** Una empresa sólo empieza si la corrida cubre su peor caso: 66
  requests.

Verificación:

- `format:check`, `lint`, `typecheck`, `git diff --check` y `build` (cuatro rutas
  en `ƒ (Dynamic)`) pasan.
- 1.100 unit tests (1.004 + 96).
- 93 integration tests (62 + 31):
  - el contrato del almacén corre completo sobre PostgreSQL;
  - ocho conexiones compiten por el lease y una sola lo toma;
  - seis conexiones piden el mismo plan y se crea un solo job;
  - el checkpoint tardío y la toma se fuerzan en los dos órdenes con el lock
    retenido desde otra conexión, y nunca ganan los dos;
  - las invariantes se sostienen también en la base;
  - un backfill de punta a punta con `429` y un checkpoint perdido repetido deja
    una corrida `duplicate`.
- 131 E2E, sin cambios.
- Rollback de `0010` probado en una base descartable: se niega con un job abierto
  y con un lease tomado, revierte sin trabajo en curso y `0010` se vuelve a
  aplicar.
- Migración aplicada al PostgreSQL personal. Ahí no se creó ningún job.

Evidencia sobre datos reales (2026-09-16), en una réplica descartable clonada del
grafo personal:

- **Plan.** 503 miembros dan 501 filers: 500 emisores más el antecesor de
  ExxonMobil, con cero rechazos. El plan en seco sobre la base personal da lo
  mismo.
- **Job de nueve arquetipos:** JPMorgan, el antecesor de ExxonMobil, Wells Fargo,
  Apple, Realty Income, Microsoft, NVIDIA, Berkshire y ExxonMobil. Pedirlo dos
  veces devuelve el mismo job.
  - **`kill -9` con JPMorgan en curso:**
    - la corrida siguiente encuentra la fuente ocupada, nombra al holder y no hace
      ningún request;
    - al vencer el lease, otra corrida lo toma, recupera el item y lo reintenta
      (intento 2: 47 requests en 29,8 s).
  - **Segundo `kill -9` con Apple en curso:**
    - `ingestion:jobs --release` recupera el item en el acto y deja el motivo en
      la bitácora;
    - dos procesos lanzados a la vez: uno corre y el otro sale `source_busy` sin
      ningún request.
  - **Pausa desde otro proceso:** la empresa en curso termina y la corrida se
    detiene con el lease libre. Reanudar completa el job: 9 de 9.
  - **Bitácora:** 46 eventos que cuentan toda la secuencia.
- **Universo completo, con las dos correcciones de abajo.**
  - Resultado: 501 de 501 filers completos, en tres corridas y unos 37 minutos, con
    1.649 requests y ningún item fallado ni envenenado.
  - Las corridas:
    - la primera, cortada con Ctrl-C, terminó la empresa en curso y soltó el lease;
    - la segunda paró por la reserva de presupuesto con 936 requests (268
      empresas en 20,5 min);
    - la tercera completó el resto con 593.
  - Ritmo: unas 3,3 requests y 4,4 s por empresa.
  - Corridas de ingesta: 354 `succeeded`, 136 `partial` (12.115 registros
    rechazados con nombre) y 11 `duplicate`.
  - Publicado: 1.299.374 observaciones de 501 sujetos y 30.852 documentos.
  - Tamaño: la base pasó de 24 MB a 1,2 GB, un dato para la base hosteada de
    `F6-06`.
  - Después de corregir el transporte: 1.529 requests sin ninguna señal de la
    fuente.
  - La réplica se borró al terminar. El backfill **no** se corrió sobre la base
    personal y no debe correrse hasta cerrar el incremento 2.

Dos defectos anteriores encontrados por estas corridas y corregidos, con pruebas
que fallan sobre el código viejo:

- **La tercera ingesta del mismo contenido chocaba con el índice único.**
  - `findByIdempotencyKey` devolvía la corrida más reciente, y las `duplicate`
    llevan la misma clave.
  - Apple terminó `poisoned` por ese defecto (la poison policy hizo su trabajo) y
    volvió a la cola con `--requeue` tras corregirlo.
  - Afectaba también a splits y listings. El repositorio devuelve ahora la corrida
    publicable.
- **`ETIMEDOUT` sin mensaje en menos de un segundo**: dos veces en unos 210
  requests del 2026-09-16, y una más el día anterior.
  - Causa: el _happy eyeballs_ de Node 22 prueba cada dirección con 250 ms y el
    host no tiene ruta IPv6, así que un SYN perdido hacia el único IPv4 de
    `data.sec.gov` tumba la conexión.
  - El transporte espera ahora 5 s por dirección (enmienda de la ADR 0009).
  - Antes de encontrar la causa, este corte llevó a que `unavailable` espere
    1 minuto dentro de la corrida en vez de frenarla.

Incremento 2 — ventana de historia y almacenamiento eficiente. Los dos pasos se
entregaron el 2026-09-17 (ver los dos «Entregado» al final). El owner aprobó el
paso 2 ese mismo día.

Decisión del owner (2026-09-16): se guardan **cinco ejercicios** de historia. Más
que eso no se justifica, y 1,2 GB para el universo es demasiado. El objetivo es
guardar sólo lo que la metodología va a usar.

Medición sobre la base personal (14.276 observaciones de 6 emisores), que motiva el
incremento:

- **Tamaño por fila:** cada observación ocupa unos 555 bytes más unos 390 de
  índices. 1,3 millones de filas dan los 1,2 GB del universo; no se guardan
  payloads.
- **Antigüedad:** el 37 % de las filas es de períodos anteriores a 2016, el 30 %
  de 2016–2020 y el 33 % de 2021 en adelante. Las re-expresiones son el 5 %.
- **Ventana de cinco ejercicios:** se queda con el **34 %** de las filas, unos
  **410 MB** para el universo con el formato actual.
- **Composición dentro de la ventana:**
  - 41 % saldos de balance y carátula;
  - 24 % trimestres de resultados;
  - 15 % acumulados de resultados, derivables de trimestres más ejercicio;
  - 9 % ejercicios de resultados;
  - 11 % flujo de fondos, donde el acumulado es lo único que publica la SEC.
- **Procedencia redundante:** unos 260 de los 555 bytes de cada fila.
  - `content_hash` y `revision_group_id` son hex en texto (65 bytes cada uno;
    32 en binario), y el segundo aparece además en dos índices.
  - `external_id` ocupa 95 bytes y se arma con datos que ya están en otras
    columnas.
  - `metric_id` es idéntico a `concept` en el 100 % de las filas (37 bytes), por
    ahora.
  - `source_id`, `dataset_id` y `parser_version` (50 bytes) se derivan de la
    corrida.

Alcance, en este orden:

1. **Ventana de cinco ejercicios** (decidida), como regla versionada
   `sec-history-5fy-1.0.0` con su ADR (0017; la 0016 fija el alcance analítico):
   - **Ancla:** el cierre del último ejercicio **anual** que reportó el propio
     filer, no el reloj. Si no hay ninguno, el último período. Así un filer con
     cierre en junio sin 10-K nuevo no pierde un año, y la misma descarga recorta
     igual.
   - **Qué entra:**
     - las duraciones que terminan después de `ancla − 5 años + 14 días`;
     - los saldos desde `ancla − 5 años − 14 días`, que incluyen el saldo de
       apertura del primer ejercicio.

     Los 14 días absorben los ejercicios de 52/53 semanas.

   - **Dónde se aplica:** en `live-company-facts-source`, justo después de
     `parseSecCompanyFacts` y **antes** de elegir los archivos históricos de
     `submissions`. Además de filas, ahorra requests: JPMorgan pedía 41 archivos
     por sus 10-K viejos.
   - **Versión de selección:** sube (`sec-core-concepts-2.0.0`, los mismos 58
     conceptos recortados a la ventana). Así, un período anterior sigue siendo
     «no se fue a buscar» para `F3-02`. Los jobs planeados con 1.0.0 dejan de
     correr (`assertCompanyFactsJob`).
   - **Sin poda:** lo ya publicado no se borra (append-only). La ventana gobierna
     las ingestas nuevas; una poda de filas viejas sería otra decisión, con su
     auditoría. La base personal hoy tiene 13 MB de observaciones. _(El owner la
     autorizó el 2026-09-17 y es el paso 3, abajo.)_
   - **Splits:** un split anterior a la ventana no afecta lecturas dentro de ella,
     porque todo lo reportado después ya está en la base nueva. Hay que
     documentarlo y verificar que `corporate-actions:splits` rechace con nombre lo
     que queda afuera.
   - **Tests:**
     - ancla anual, calendario y de 52/53 semanas;
     - filer sin ejercicio anual;
     - 29 de febrero;
     - saldo de apertura adentro y trimestre anterior afuera;
     - menos archivos históricos pedidos;
     - la corrida registra la versión.
   - **Medición real:** dry run de `fundamentals:ingest` sobre Apple, JPMorgan,
     Berkshire, NVIDIA, Realty Income y Wells Fargo, con vintages y requests
     antes y después.
2. **Filas más livianas**, con migración de `observations` y aprobación del owner
   antes de empezar:
   - hashes en `bytea`, convertidos en el borde del repositorio para que el
     dominio siga viendo hex;
   - `external_id`, `metric_id` y la procedencia repetida, evaluados contra el
     contrato point-in-time antes de tocarlos;
   - un índice redundante, si lo hay.

   Estimación: cerca de un 40 % menos por fila, unos **250 MB** para el universo
   con la ventana. Se mide con un prototipo antes de decidir.

3. **Poda de lo que quedó fuera de la ventana** (agregado el 2026-09-17, cuando el
   owner la autorizó): regla versionada, complemento exacto de la ventana y con su
   misma aritmética, sin red, con el ancla tomada de la corrida que la registró y
   una fila de auditoría por sujeto en la misma transacción que el borrado.
4. **Acumulados de resultados (15 %):** no se descartan en este incremento.
   Derivarlos es normalización de Fase 3/4. Queda anotado como opción medida.

Criterios de aceptación: la ventana es versionada y está probada; la reducción de
filas y de requests está medida sobre datos reales; la ADR 0017 existe; el
runbook y el plan del backfill reflejan la ventana; y el backfill del universo
sobre una réplica ocupa lo estimado.

Entregado (2026-09-17) — incremento 2, paso 1, la ventana. Decisiones en la
[ADR 0017](../architecture/adr/0017-sec-history-window.md).

El sondeo previo (25 filers, 50 requests, sin conservar payload) cambió el diseño
de arriba en dos puntos antes de escribir código:

- **Corte único por fin de período** (`end >= ancla − 5 años − 14 días`), también
  para las duraciones. El corte de arriba dejaba afuera el EPS diluido y el net
  income anuales del ejercicio base en los 21 filers con historia, y la matriz de
  divergencias a 5 años los necesita (ADR 0016). Cuesta 0,8 puntos de filas.
- **Un ejercicio más para los seis conceptos sensibles a splits.** Sin él, el 4:1
  de NVIDIA de 2021 se confirmaba en el 10-K de marzo de 2022 y ajustaba dos veces
  18 vintages ya en base nueva, y el 1:8 de GE no se confirmaba. Cuesta 1,1 puntos.

Además, el ancla es la duración anual más reciente con foco `FY`: sin el foco,
Amazon anclaría en un TTM de un 10-Q.

Qué se entregó:

- `src/modules/fundamentals/domain/sec-history-window.ts`: regla
  `sec-history-5fy-1.0.0`, aritmética de calendario con el 29 de febrero.
- `sec-concept-selection.ts`: selección `sec-core-concepts-2.0.0`, con la ventana
  como componente fijado por test y los conceptos de evidencia tomados de
  `share-basis`.
- `live-company-facts-source`: la ventana se aplica antes de las vintages y de los
  archivos históricos. El resultado de la ingesta y `pnpm fundamentals:ingest`
  muestran ancla, cortes y puntos dentro.
- `ingestion_runs.selection_anchor_on`:
  - migración `0011`, con su check espejado en Zod;
  - rollback pareado que se niega mientras haya anclas;
  - el ancla entra a la versión del documento.
- `split-claim-horizon-1.0.0` en `corporate-actions`: los ratios declarados antes
  de la primera vintage sensible publicada salen de la regla como
  `precedes_published_history`.
  - Sin eso, un anuncio viejo «corroboraba» un split posterior con el mismo ratio.
  - Pipeline `sec-split-1.1.0`. La regla de evidencia no cambia, así que los splits
    registrados siguen `unchanged`.
- Documentación: ADR 0017, enmienda de la ADR 0010, runbooks de backfill y de
  migraciones (que además no listaba el rollback de `0010`), contrato
  point-in-time, registro de fuentes, `CLAUDE.md`, `AGENTS.md` y `README.md`.

Verificación:

- `format:check`, `lint`, `typecheck`, `git diff --check` y `build`
  (cuatro rutas en `ƒ (Dynamic)`) pasan.
- 1.128 unit tests (1.100 + 28).
- 94 integration tests (93 + 1): el ancla hace ida y vuelta por PostgreSQL como
  fecha y el check rechaza un ancla sin versión.
- 131 E2E, sin cambios.
- Rollback de `0011` probado en una base descartable:
  - revierte sin anclas y la migración se vuelve a aplicar;
  - con anclas registradas se niega y la columna queda.

Evidencia sobre datos reales, en réplicas descartables del grafo personal:

- **Dry run de los seis filers del backlog**, antes (código de `main`) y después:

  | Filer         | Vintages antes |  Vintages después | Archivos históricos |    Requests |
  | ------------- | -------------: | ----------------: | ------------------: | ----------: |
  | Apple         |          3.254 |     1.151 (35,4%) |               1 → 0 |       3 → 2 |
  | JPMorgan      |          2.078 |       614 (29,5%) |             45 → 25 |     47 → 27 |
  | Berkshire     |          1.793 |       614 (34,2%) |               1 → 0 |       3 → 2 |
  | NVIDIA        |          3.541 |     1.194 (33,7%) |               1 → 1 |       3 → 3 |
  | Realty Income |          2.034 |       821 (40,4%) |               1 → 0 |       3 → 2 |
  | Wells Fargo   |          2.174 |       756 (34,8%) |               6 → 2 |       8 → 4 |
  | **Total**     |     **14.874** | **5.150 (34,6%)** |         **55 → 28** | **67 → 40** |

- **Anclas:** del cierre fiscal de cada filer: 2025-09-27 (Apple), 2026-01-25
  (NVIDIA), 2026-05-31 (Nike) y 2025-12-31 para los de calendario. El sucesor de
  ExxonMobil, sin ejercicio anual, ancla en su último período (2026-06-30); su
  antecesor aporta desde el cierre base 2020 hasta FY2025.
- **Splits con la ventana** (8 ingestas con 46 requests, 6 verificaciones con 6):
  - NVIDIA 4:1 y 10:1, Apple 4:1 y Alphabet 20:1 se confirman en las mismas
    presentaciones que con la historia completa, con el mismo hash de contenido
    que en la base personal;
  - GE 1:8 se confirma en el 10-Q del 2021-10-26 y Amazon 20:1 en el del
    2022-07-29;
  - los 7:1 de Apple, los ocho 2:1 de Nike y los 2:1 de Alphabet de 2016 quedan
    `precedes_published_history`.
- **Contrafáctico** (filas de evidencia de NVIDIA y GE borradas en la réplica):
  NVIDIA 4:1 se confirma en el 10-K del 2022-03-18, y GE queda
  `reexpression_incomplete` y `reexpressed_before_ratio_filing`.
- **Universo con la ventana**, en una réplica limpia del grafo:
  - 501 de 501 filers en dos corridas y 25 minutos, con 1.194 requests (antes,
    1.649 en 37 minutos);
  - una señal `transport_error` difirió a Warner Bros. Discovery sin gastar el
    intento; ningún item fallado ni envenenado;
  - 464.531 observaciones (35,8 % de antes) y 13.141 documentos;
  - la base pasó de 9,4 MB a **451 MB**. Las observaciones ocupan 434 MB, a 980
    bytes por fila, y la estimación era de unos 448 MB;
  - 497 anclas coinciden con el cierre del último reporte anual. Paramount
    Skydance y Ferguson, cuyo último reporte anual no cubre doce meses, anclan en
    su último ejercicio completo: un corte más amplio.
  - La réplica se borró al terminar. Nada se corrió sobre la base personal.
- **Migración `0011` aplicada al PostgreSQL personal**, sin ninguna corrida nueva:
  la columna existe y no tiene anclas.

Entregado (2026-09-17) — incremento 2, paso 2, filas más livianas. Decisiones en la
[ADR 0018](../architecture/adr/0018-lighter-observation-rows.md).

El prototipo (copias frescas de las 14.276 filas de la base personal en una
réplica) cambió el alcance de arriba en tres puntos:

- **`late_ingestion` también sale de la fila.** Estaba en el 100 % de las filas y
  coincide siempre con la regla de 24 horas: 17 bytes por fila.
- **`metric_id` no se borra: queda nulo cuando es el concepto.** El catálogo de
  métricas lo va a necesitar.
- **El índice que sobra no era uno sino un índice y media clave.**
  `observations_knowledge_idx` tenía 0 scans, y `as_of` en el índice de sujeto
  impedía deduplicar: de 72 a 10 bytes por fila.

Resultado del prototipo, en bytes por fila con índices: 890 → 737 con los hashes
en binario, → 484 sin ID externo ni procedencia repetida, → **467** con el flag
derivado. Reordenar las columnas daba 459 y obligaba a recrear la tabla: quedó
afuera.

Qué se entregó:

- `observation.ts`:
  - `externalId` deja la observación publicada: es identidad de staging y sigue
    entrando al content hash, así que ningún hash cambia;
  - `isLateIngestion` y `withIngestionFlags`; el schema exige `late_ingestion`,
    último, exactamente cuando la regla lo pide.
- `sec-fact-rules.ts`: `formatSecUnit`, inversa exacta de `mapSecUnit`, y
  `secFactExternalId`, la única fórmula del ID externo de la SEC, con su formato
  fijado por test. La usa la construcción de vintages.
- `schema.ts`: el tipo `sha256` (`bytea`, hex en el borde, rechaza lo que no es hex)
  para los dos hashes; `metric_id` nulo con check contra la copia; sin fuente,
  dataset, parser ni ID externo; check que rechaza `late_ingestion` guardado;
  índice de sujeto `(subject_type, subject_id, coalesce(metric_id, concept))`; sin
  índice de conocimiento.
- `postgres-observation-repository.ts`: lee con join a `ingestion_runs`, filtra por
  `coalesce(metric_id, concept)` y, al publicar, falla con
  `ObservationProvenanceError` antes de escribir si una observación no trae la
  fuente, el dataset y el parser de su corrida.
- Migración `0012`, escrita a mano sobre lo que generó `drizzle-kit`: un guardia
  que se niega y cuenta las filas que perderían información, y una sola
  reescritura. Su rollback pareado restaura la forma anterior y se niega con filas
  cuyo ID externo no tiene fórmula.
- Documentación: ADR 0018, contrato point-in-time, registro de fuentes, runbooks de
  migraciones y de backfill, `CLAUDE.md`, `AGENTS.md` y `README.md`.

Verificación:

- `format:check`, `lint`, `typecheck`, `git diff --check` y `build` (cuatro rutas
  en `ƒ (Dynamic)`) pasan.
- 1.145 unit tests (1.128 + 17).
- 131 E2E, sin cambios.
- 99 integration tests (94 + 5):
  - ida y vuelta exacta entre lo que la publicación construyó y lo que se lee;
  - forma física de la fila: sin las cuatro columnas, hashes de 32 bytes y flags
    de la fuente sin `late_ingestion`;
  - los tres checks nuevos y el hash mal formado rechazado en el borde;
  - cuatro procedencias ajenas rechazadas sin escribir ni cerrar la revisión
    vigente;
  - cada hash de la SEC se vuelve a calcular con la fila liviana y su corrida.

Evidencia sobre datos reales, en réplicas descartables de la base personal:

- **Migración:** 1 s. `observations` pasa de 13 MB a **7,0 MB**, de 954 a **491
  bytes por fila**. La tabla baja de 8,1 a 4,7 MB y los índices, de 5,5 a 2,2 MB.
  Las 14.276 filas conservan byte a byte todo lo que queda.
- **Reingesta con `--apply`** de Apple, NVIDIA, Alphabet, Duke y ExxonMobil con su
  antecesor: 0 publicadas y 5.107 duplicadas, en 14 requests.
- **Splits:** NVIDIA y Apple dan `unchanged`, y el filtro por métrica encuentra
  666 y 689 revisiones sensibles.
- **Rollback:** las 14.276 filas quedan idénticas en todas sus columnas, con los
  índices y checks anteriores. La `0012` se reaplica al mismo tamaño.
- **Guardias:**
  - la migración se niega con un ID externo alterado, un parser ajeno y un flag
    fuera de lugar, nombra una fila de cada uno y no toca nada;
  - el rollback se niega con una fila de otra fuente.
- **Universo**, en una réplica limpia del grafo:
  - 501 de 501 filers en dos corridas y 21 minutos, con 1.192 requests, sin
    señales de la fuente ni items fallados;
  - las mismas filas que en el paso 1: 464.531 observaciones, 13.141 documentos,
    464 `succeeded` y 37 `partial` con 2.611 rechazos con nombre;
  - las observaciones ocupan **229 MB** (antes 434), a **516 bytes por fila**
    (antes 980), y la base, **245 MB** (antes 451);
  - compactada, la tabla queda en 206 MB, a 465 bytes por fila, como el
    prototipo;
  - la réplica se borró al terminar.
- **Migración `0012` aplicada al PostgreSQL personal**, después de un backup:
  observaciones de 13 a 6,8 MB y base de 24 a 18 MB. Las 14.276 filas se leen por
  el repositorio y pasan el schema del dominio. No hubo corridas nuevas.

Entregado (2026-09-17) — incremento 2, paso 3, la poda. El owner la autorizó ese
día. Decisiones en la [ADR 0019](../architecture/adr/0019-observation-history-prune.md)
y operación en el [runbook](../runbooks/history-prune.md).

El punto de la decisión no fue borrar sino qué queda dicho después. La ADR 0017 §5
puso `selection_anchor_on` para que `F3-02` distinga «el filer no lo reportó» de «la
corrida no lo fue a buscar»; un `DELETE` a secas rompe eso, porque la corrida
`sec-core-concepts-1.0.0` de cada filer fue a buscar desde 2006 y la base pasaría a
afirmar que no hay nada anterior a 2020. Además el ancla avanza con cada ejercicio,
así que la poda se repite: no es un borrado único.

Qué se entregó:

- `observation-prune.ts`: el plan genérico (un corte por fin de período y otro, más
  ancho, para una lista de conceptos de evidencia) y el registro, con las
  invariantes que lo hacen legible sin el código que lo escribió.
- `plan-sec-history-prune.ts`: regla `sec-history-prune-1.0.0`. Toma el ancla de la
  corrida, nunca de las filas —el foco `FY` no está en la observación—, y rechaza
  por nombre `anchor_unknown` y `selection_superseded`.
- `secHistoryCutsFrom` en `sec-history-window.ts`: la aritmética de la ventana pasa
  a existir una sola vez, y la usan la ingesta y la poda.
- `ObservationRepository.countPruneTargets`, `prune` y `listPrunes`, en PostgreSQL y
  en el doble; `IngestionRunRepository.findLatestAnchored`.
- Migración `0013` con `observation_prunes` y su rollback pareado, que se niega
  mientras haya podas registradas.
- Comando `pnpm fundamentals:prune`.
- Documentación: ADR 0019, contrato point-in-time, runbook nuevo, runbook de
  migraciones, `CLAUDE.md`, `AGENTS.md` y `README.md`.

Verificación:

- `format:check`, `lint`, `typecheck`, `git diff --check` y `build` (cuatro rutas en
  `ƒ (Dynamic)`) pasan.
- 1.163 unit tests (1.145 + 18).
- 108 integration tests (99 + 9): el borrado conserva el ejercicio de evidencia y no
  toca otro sujeto, otra fuente ni otro dataset; el registro guarda ancla, corrida y
  extremos; la segunda poda no encuentra nada y se registra igual; los tres checks
  nuevos y la foreign key del ancla rechazan; y un registro que la base rechaza deja
  las seis filas en su lugar, porque el borrado y la auditoría son una transacción.
- 131 E2E, sin cambios.
- Rollback de `0013` probado en una base descartable: revierte sin podas, se reaplica
  y se niega con una poda registrada.

Evidencia sobre la base personal (2026-09-17), con `pg_dump -Fc` previo:

- **Reingesta de los seis filers** (14 requests): 0 publicadas, 5.107 duplicadas, y
  las seis anclas registradas —Apple 2025-09-27, NVIDIA 2026-01-25, Alphabet, Duke y
  el antecesor de ExxonMobil 2025-12-31, y el sucesor 2026-06-30 por
  `latest_period`, el único sin ejercicio anual—.
- **Poda**, sin red: 14.276 → **5.107** filas, 9.169 borradas.

  | Filer           |      Ancla |      Corte | Antes | Borradas | Quedan |
  | --------------- | ---------: | ---------: | ----: | -------: | -----: |
  | Apple           | 2025-09-27 | 2020-09-13 | 3.254 |    2.103 |  1.151 |
  | NVIDIA          | 2026-01-25 | 2021-01-11 | 3.541 |    2.347 |  1.194 |
  | Duke            | 2025-12-31 | 2020-12-17 | 3.071 |    2.170 |    901 |
  | Exxon antecesor | 2025-12-31 | 2020-12-17 | 2.510 |    1.688 |    822 |
  | Alphabet        | 2025-12-31 | 2020-12-17 | 1.811 |      861 |    950 |
  | Exxon sucesor   | 2026-06-30 | 2021-06-16 |    89 |        0 |     89 |

- **Las filas que quedan son las que una ingesta nueva produciría:** una tercera
  ingesta con `--apply` publica 0 y duplica 5.107 con 14 requests. Los 5.107 ya eran
  las vintages que la reingesta había contado filer por filer.
- **Integridad:** 0 cadenas de revisión rotas y 0 revisiones vigentes duplicadas.
  Ningún grupo cruza el corte, y no puede: sus revisiones comparten `as_of`.
- **Splits:** `unchanged` en Apple, NVIDIA y Alphabet. El 7:1 de Apple de 2014 sigue
  registrado y la corrida lo nombra `recorded_split_not_reconfirmed`, con su ratio
  `precedes_published_history`. Ninguna lectura `latest_adjusted` cambia: ese ratio
  sólo afectaba períodos anteriores a 2014 y la fila más vieja de Apple es del
  2019-09-28.
- **Documentos:** los 326 se conservan, 191 sin observaciones. Tres corporate actions
  registradas apuntan a documentos que quedarían huérfanos.
- **Tamaño:** observaciones de 6,5 MB a **2,4 MB** compactadas (481 bytes por fila,
  contra 491 medidos en la ADR 0018) y la base de 18 MB a **14 MB**.

Entregado (2026-09-18) — incremento 3, presupuesto diario y kill switch por fuente.
Decisiones en la [ADR 0020](../architecture/adr/0020-source-daily-budget-kill-switch.md)
y operación en el [runbook](../runbooks/source-budgets.md).

El ritmo por corrida acota **un proceso**: cada comando arranca con su techo
entero, así que dos ingestas seguidas son 2.000 requests y nada acota un día, que
es la unidad en la que una fuente mide el abuso. Y no había forma de frenar una
fuente sin dejar de correr los comandos y acordarse. Los dos agujeros son los que
`TM-10` y `TM-11` nombraban desde `F2-03`.

Qué se entregó:

- `source-budget.ts`: topes declarados (`SOURCE_DAILY_REQUEST_BUDGETS`), día UTC,
  tope efectivo —un control **baja** el declarado y nunca lo sube—, la reserva y
  los cuatro veredictos con su nombre.
- `source-budget-store.ts` con su contrato compartido, `metered-egress-fetch.ts`,
  `postgres-source-budget-store.ts` y el doble en memoria.
- `getSourceEgressFetch` como única forma de conseguir un `EgressFetch` fuera de
  `src/server/egress/`, con `getEgressClient` restringido por ESLint a ese
  directorio; los seis comandos migrados y con comprobación previa.
- `runIngestionJob` pregunta una sola admisión antes de contar el intento:
  `budget_reserve`, `source_disabled` y `daily_budget_exhausted`.
- Migración `0014` con las dos tablas y rollback pareado, que se niega con una
  fuente frenada.
- Comando `pnpm ingestion:sources`.
- Documentación: ADR 0020, threat model (`TM-10` pasa a implementado), matriz de
  cuotas, runbook nuevo, runbook de migraciones, `CLAUDE.md`, `AGENTS.md`,
  `README.md`.

Decisiones que el incremento fija:

- **El contador es de la fuente, no del proceso**, y el gasto es un upsert cuyo
  incremento está condicionado al tope. No devolver fila _es_ la negativa, así que
  no hacen falta lock, lease ni transacción: es lo que permite acotar los comandos
  manuales sin darles el lease del backfill.
- **El tope se declara en código y la fila sólo puede bajarlo.** Una fuente que no
  figura en la constante no emite ninguna llamada, aunque tenga allowlist y
  derechos: son tres controles y ninguno se deduce de otro.
- **El kill switch es una fila append-only**, no una columna de `source_registry`,
  que `syncDeclaredSourceRegistry` pisaría en el próximo comando.
- **La admisión va antes de contar el intento**, así que ninguna de las tres
  negativas envenena sujetos sanos. No se inventó ningún estado nuevo de job.
- **Una negativa nuestra no es una señal de la fuente**: el observador de señales
  la ignora, y si la fuente queda frenada a mitad de una empresa el ejecutor la
  difiere sin gastar el intento.

Verificación:

- `format:check`, `lint`, `typecheck`, `git diff --check` y `build` (cuatro rutas en
  `ƒ (Dynamic)`) pasan.
- 1.194 unit tests (1.163 + 31), con el contrato del almacén corriendo sobre el
  doble en memoria.
- 119 integration tests (108 + 11): el mismo contrato sobre PostgreSQL, más
  **doce llamadas simultáneas contra un tope de cinco, de las que pasan
  exactamente cinco** con contadores 1 a 5, y dos procesos que no pueden dejar dos
  controles vigentes de la misma fuente.
- 131 E2E, sin cambios.
- Rollback de `0014` probado en una base descartable: revierte sin fuentes
  frenadas, se reaplica y se niega con una frenada.
- La regla de ESLint se probó con un import real: rechaza `getEgressClient` fuera
  de `src/server/egress/`.

Evidencia sobre la base personal (2026-09-18), con la migración aplicada:

- **El contador cuenta lo que sale.** Un `fundamentals:ingest --ticker AAPL` en
  seco hizo 2 requests y el contador quedó en 2 de 2.000.
- **Kill switch.** Con `sec-edgar` deshabilitada, `fundamentals:ingest` y
  `corporate-actions:splits` salen con
  `Source sec-edgar is disabled: prueba del kill switch.` antes de abrir ningún
  socket, y el contador del día no se mueve.
- **El techo declarado manda:** `--limit 5000` se rechaza contra el declarado de
  2.000 sin escribir; `--limit 3` se aplica.
- **Agotarlo a mitad de una corrida manual:** con el tope en 3 y 2 gastadas, la
  ingesta pasó la comprobación previa, hizo la tercera llamada y la cuarta quedó
  negada; la corrida falló con `provider_error` llevando el mensaje del
  presupuesto y el contador quedó en 3 de 3. El backfill no tiene ese borde porque
  reserva el peor caso de una empresa antes de empezarla.
- **Historia:** los cuatro cambios del ensayo quedaron con actor, motivo e
  instante, y en todo momento hubo un solo control vigente. La fuente quedó
  habilitada y en su tope declarado.

Criterios de aceptación del incremento 4:

- el conjunto seguido se enumera sin red y sin escrituras, y es exactamente el de
  la [ADR 0021](../architecture/adr/0021-refresh-followed-set.md): un filer con
  observaciones publicadas de `sec.companyfacts` y CIK vigente; lo que no resuelve
  se rechaza por nombre;
- un sondeo por filer y por vuelta: `submissions` decide, y companyfacts se baja
  **sólo** para los filers con una presentación relevante posterior a su marca de
  agua;
- la marca de agua es durable y avanza también cuando la presentación nueva no
  publica nada, de modo que dos vueltas seguidas sin novedades cuestan un request
  por filer y ninguna baja de companyfacts;
- la primera vuelta de un filer que nunca se sondeó no vuelve a bajar lo que ya
  tiene: la marca arranca de la última aceptación ya registrada;
- el refresh corre como job durable de la ADR 0015 —lease por fuente, cursor,
  reintentos, poison policy y recuperación manual— y pasa por la admisión de la
  ADR 0020: kill switch y cuota diaria lo frenan sin envenenar sujetos sanos;
- cada sondeo deja su corrida de ingesta: «cuándo se miró y qué se vio» se contesta
  desde la base (`TM-16`);
- el refresh no borra nada: cuando una presentación nueva mueve el ancla de la
  ventana, el comando lo informa y la poda sigue siendo `fundamentals:prune`
  (ADR 0019);
- se prueban idempotencia, dos procesos a la vez, crash a mitad de un sondeo,
  `429`, cuota agotada y fuente frenada, sobre el doble en memoria y sobre
  PostgreSQL;
- sigue sin haber cron: la programación es un slice aparte con su propio gate.

Entregado (2026-09-18) — incremento 4, refresh de CIK cambiados. Decisiones en la
[ADR 0021](../architecture/adr/0021-refresh-followed-set.md) (a quiénes sigue) y la
[ADR 0022](../architecture/adr/0022-companyfacts-refresh-probe.md) (sondeo, marca y
job); operación en el [runbook](../runbooks/fundamentals-refresh.md).

- `src/modules/fundamentals/`:
  - `plan-company-facts-refresh.ts`: el conjunto seguido, sin red;
  - `sec-refresh-decision.ts`: la regla del sondeo y la lista de formularios;
  - `refresh-company-facts.ts`: la vuelta de un filer;
  - `company-facts-refresh-job.ts`: plan, admisión y ejecutor del job.
- `CompanyFactsProbeSource`, puerto aparte del de la carga, con su implementación
  viva: un request, el índice de presentaciones.
- `refresh-state-store` con su contrato compartido, doble en memoria y
  `postgres-refresh-state-store.ts`, más su raíz de composición.
- `ObservationRepository.listPublishedSubjects`, que es la consulta que **define**
  el conjunto.
- Migraciones `0015` (la marca) y `0016` (el `job_kind`), con rollbacks pareados;
  el de la `0016` se niega mientras exista un job de ese kind.
- Comando `pnpm fundamentals:refresh`.

Lo que fija el incremento:

- **La marca de agua es propia.** Comparar contra lo publicado hace que una
  presentación que no aporta hechos se vea nueva en cada vuelta. Medido sobre
  Apple: su presentación relevante más nueva es un `8-K/A` del 2026-09-01 que no
  publica ningún concepto seleccionado.
- **Se escribe al final.** La marca puede quedar atrás de un refresh que falló;
  nunca adelante de uno que no ocurrió. Por eso no hace falta una transacción que
  cruce repositorios.
- **Sólo despiertan una descarga los formularios que pueden traer hechos**
  (`sec-companyfacts-forms-1.0.0`). Sin esa lista, los Form 4 de Apple harían que
  «cambió» sea siempre.
- **Sin semilla.** Un filer sin marca se refresca una vez y queda.
- **Todo sondeo deja su corrida** de `sec.submissions`; una vuelta sin novedades
  queda `duplicate`, porque lo que el sondeo vio es su contenido.
- **La vuelta completa es un job de kind propio**, con la reserva del peor caso en
  67 requests.
- **El refresh no borra.** Un ejercicio nuevo mueve el ancla y lo que sobra lo saca
  `fundamentals:prune`.

Verificación:

- `format:check`, `lint`, `typecheck`, `git diff --check` y `build` (cuatro rutas
  en `ƒ (Dynamic)`) pasan.
- 1.251 unit tests (1.201 + 50).
- 131 integration tests (120 + 11), con el contrato de la marca corrido completo
  sobre PostgreSQL y sus invariantes negadas por la base.

Evidencia sobre datos reales (2026-09-18), en una réplica descartable clonada del
grafo personal:

- **Vuelta completa, primera vez:** 6 filers, 20 requests, 15,3 s. Los seis
  `never_probed`, cada uno con su descarga y **cero** filas nuevas publicadas.
- **Vuelta completa, segunda vez:** 6 requests, 2,7 s, ninguna descarga de
  companyfacts. Es el estado estacionario.
- **Apple:** 3 requests la primera vuelta y 1 la segunda.
- **Presentación nueva:** con la marca movida a mano al 2026-05-01, el sondeo
  nombró las tres relevantes posteriores —un `8-K`, el `10-Q` del 2026-07-31 y el
  `8-K/A`—, volvió a bajar y dejó la marca donde iba.
- **Kill switch:** con `sec-edgar` frenada, el comando sale con el motivo antes de
  abrir ningún socket.
- **Reserva del peor caso:** con el tope del día en 35 y 30 gastadas, el job paró
  en `daily_budget_exhausted` con 0 requests, los 6 items `pending`, ninguno
  envenenado, el lease libre y la hora de reposición.
- **Dos procesos a la vez:** uno completó el job (6 requests) y el otro salió
  `source_busy` con 0 requests, nombrando al holder.
- **`kill -9` a mitad de un item:** el item quedó `running` bajo el lease de un
  proceso muerto, la corrida siguiente salió `source_busy` sin ningún request,
  `ingestion:jobs --release` lo devolvió a `pending` con su motivo, y la corrida
  siguiente lo completó en el intento 2.

Contra la base personal se gastó **un** request —el sondeo en seco de Apple— y no
se escribió ninguna fila: las migraciones `0015` y `0016` se aplicaron ahí, vacías.

`F2-05` cierra. Límites: no hay cron —programarlo es un slice con su propio gate—;
un cambio de companyfacts sin presentación nueva no lo ve el refresh y se arregla
con `fundamentals:ingest --ticker`; y el refresh no dispara la verificación de
splits, que sigue siendo `corporate-actions:splits` a mano.

<a id="f2-06"></a>

#### `F2-06` — Golden fixtures desde extractos reales congelados

- Estado: `done` (2026-09-18, iniciado el mismo día). Los tres incrementos
  están entregados.
- Fase y dependencia: Fase 2; `F2-03` cerrado. Se apoya además en la ventana de la
  [ADR 0017](../architecture/adr/0017-sec-history-window.md) y en el egress con
  presupuesto de la [ADR 0020](../architecture/adr/0020-source-daily-budget.md),
  porque la captura sale por la misma puerta que una ingesta.
- Problema: hoy el oráculo de regresión de los tres parsers de la SEC es
  [`fixture-sec-filer.ts`](../../src/modules/fundamentals/infrastructure/fixture-sec-filer.ts),
  un filer sintético que copia la **forma** del cable y los casos que se
  observaron en él, pero ningún valor, fecha ni accession suyo viene de una
  descarga. Prueba que el parser hace lo que creemos que hace; no prueba que el
  cable sea como creemos que es. Un cambio de la SEC —un campo nuevo, una unidad
  no vista, un `frame` ausente, una taxonomía que se mueve— no rompe ningún test.
- Alcance, en tres incrementos que se cierran en este orden:
  1. **derechos y exposición** (gate): el repositorio es público y `AGENTS.md`
     prohíbe commitear payloads capturados. Congelar extractos reales cambia esa
     exposición, así que necesita su ADR antes de la primera descarga: qué
     autoriza la SEC sobre copia y redistribución, qué queda afuera, y cómo pasan
     a `allowed` los derechos que hoy `sec-edgar` declara `unknown`
     (`rawStorage`, `publicDisplay`, `export`). No convierte la fuente en
     `approved_public_demo`: no hay demo pública ([ADR 0004](../architecture/adr/0004-personal-first-runtime.md)).
  2. **corpus congelado**: un comando a mano captura `submissions` y
     `companyfacts` de los filers elegidos, los **reduce** a lo que el oráculo
     necesita y los escribe versionados con un manifiesto —URL, `accession`,
     instante de descarga, bytes, `sha256` y versión del reductor—. La captura
     sale por el egress con su presupuesto; el corpus, una vez congelado, no
     vuelve a la red nunca.
  3. **oráculo de regresión**: los tests de los parsers, de los vintages, de la
     ventana y de las reglas de split pasan a correr contra el corpus con sus
     salidas esperadas commiteadas. `FixtureCo` no se borra —sigue siendo el
     oráculo de los casos que el cable real no ofrece: parser roto, fuente caída,
     lote vacío— pero deja de ser el único.
- Controles: `TM-05` (el corpus es lo que hace detectable una respuesta parcial o
  un parser roto contra el cable real) y `TM-16` (el manifiesto es lo que deja
  explicar de dónde salió cada byte del oráculo).
- No autoriza: cron, demo pública, ni conservar el payload íntegro de una ingesta
  del modo personal. El corpus es un extracto elegido y reducido a propósito, no
  un recording.
- Fuera de alcance, declarado: la reconciliación contra el filing de 30 empresas
  de arquetipos distintos y la validación semántica XBRL de muestra (Arelle/DQC)
  son el **gate de Fase 2**, no este issue. `F2-06` entrega el corpus y el
  arnés que esa reconciliación va a usar; correrla y registrarla es el cierre de
  la fase.

Criterios de aceptación del incremento 1:

- una ADR cita la condición publicada por la SEC, con fecha de consulta, y dice
  qué se puede copiar, qué atribución corresponde y qué queda prohibido;
- `demo-source-registry.ts` deja de declarar `unknown` los derechos que la ADR
  resuelve, con `rightsReviewedAt` nuevo y evidencia apuntando a la ADR;
- el registro de fuentes, la matriz de uso y la política de fixtures del código
  dicen lo mismo;
- ninguna descarga ocurre antes de que el owner apruebe la ADR.

Criterios de aceptación del incremento 2:

- el comando es a mano, dry-run por defecto, y pasa por `getSourceEgressFetch`
  con el presupuesto de la fuente;
- cada archivo del corpus tiene manifiesto con URL, instante de descarga, bytes y
  `sha256`, y una verificación recalcula los hashes y falla si algo derivó;
- la reducción es determinista y versionada: el mismo extracto produce el mismo
  archivo, y el reductor declara qué tiró;
- el corpus entra en un presupuesto de bytes declarado y medido, coherente con la
  frugalidad de las ADR 0017 y 0018;
- los filers elegidos cubren arquetipos distintos y se justifica cada elección.

Criterios de aceptación del incremento 3:

- los tests de parsers, vintages, ventana y splits corren contra el corpus con
  salidas esperadas commiteadas, bajo la guardia de red del suite unitario;
- una diferencia del cable —campo nuevo, unidad no vista, concepto movido— rompe
  un test con un nombre que dice qué cambió;
- `FixtureCo` queda con su rol acotado y documentado, no borrado;
- la actualización del corpus es un diff revisable, nunca una resolución de
  «lo último» en runtime.

Entregado (2026-09-18). Derechos en la
[ADR 0023](../architecture/adr/0023-frozen-sec-extracts-rights.md) y operación en
el [runbook](../runbooks/golden-corpus.md).

- **Incremento 1**: la ADR cita la condición publicada por la SEC —información
  pública, copiable y redistribuible con cita, sin el sello ni los logos—
  consultada el 2026-09-18. `sec-edgar` pasa `rawStorage`, `publicDisplay` y
  `export` a `allowed` con revisión nueva; `aiTransfer` sigue `unknown` porque no
  lo decide la SEC sino el receptor. La fila sigue en `approved_personal`: mostrar
  datos en una superficie anónima sigue exigiendo `approved_public_demo`. La
  prohibición de commitear payloads se precisó en `AGENTS.md` y `CLAUDE.md` con
  las cuatro propiedades que distinguen un corpus de un recording. Hallazgo: la
  matriz de uso ya decía «copia y redistribución con cita»; la conclusión nunca
  había bajado a la fila del registro, que es la que el gate lee.
- **Incremento 2**: `pnpm fixtures:capture`, el reductor versionado
  (`sec-corpus-reducer-1.0.0`), el manifiesto con URL, instante, bytes y `sha256`
  —del archivo y del documento entero que no se conserva—, y
  `parseJsonPreservingNumbers`/`stringifyJsonPreservingNumbers`, que reescriben el
  JSON sin que ningún número pase por un `double`. El reductor es más grueso que
  lo que el corpus prueba —ocho ejercicios contra seis, más una muestra declarada
  de conceptos no seleccionados y el primer concepto de cada taxonomía
  desconocida—, porque un archivo recortado con la selección volvería tautológico
  el test de la selección. La lista de formularios de alto volumen es negra y no
  blanca, y los nombres cortos se comparan exactos: `4` como prefijo se llevaba
  puesto el `40-F`.
- **Incremento 3**: `golden-sec-oracle.test.ts`, con los números commiteados y
  reconciliados contra el filing —los US$ 391.035 millones del 10-K de Apple, el
  ejercicio 2019 repetido por tres 10-K, el EPS de NVIDIA de 12,05 a 1,21 por el
  10:1 y el de Alphabet de 113,88 a 5,69 por el 20:1—, más los dos casos en que la
  aceptación y la fecha de presentación no coinciden, que es de lo que depende
  `available_at`. `golden-sec-corpus.test.ts` verifica bytes y `sha256` de cada
  archivo. El filer sintético queda con su rol acotado y escrito en su encabezado.

Medido: 19,5 MB descargados quedan en 2,7 MB congelados (86 % de reducción), con
un presupuesto declarado de 4 MB. 24 requests gastados en total, entre el ensayo
en seco y la captura. 1.324 unit y 131 integration pasan.

`F2-06` cierra, y con él el último casillero de la Fase 2. Límites: el corpus son
seis filers y no los 30 arquetipos del gate de fase; la validación semántica XBRL
de muestra (Arelle/DQC) sigue pendiente; y el corpus no alimenta ninguna
superficie ni ninguna ingesta, sólo lo leen tests.

<a id="f2-07"></a>

#### `F2-07` — Gate de Fase 2: verificación sobre datos reales

- Estado: `done` (iniciado y cerrado el 2026-09-21).
- Fase y dependencia: Fase 2; `F2-06` cerrado. Es el **gate de la fase**, no un
  casillero más: el roadmap ya tiene sus seis puntos en `done` y la Fase 2 no puede
  pasar a `done` sin esta evidencia.
- Problema: las cuatro afirmaciones del gate —30 empresas de arquetipos distintos
  reconciliadas contra su filing, 100 % de filas con source/as-of/available-at,
  splits, restatements y un cambio de símbolo probados, y un `as_known` anterior a
  un restatement que no devuelve el valor enmendado— hoy están sostenidas por
  **verificaciones manuales de una sola empresa**, escritas en prosa en el
  [contrato point-in-time](../data/point-in-time-contract.md): los 39.572 M de
  Apple que pasan a 36.171 M en la aceptación de la 10-K/A, los 17 ejercicios que
  ExxonMobil gana por el linaje, las 934.818.000 acciones que pasan a 6.543.726.000
  con el 7:1. Cada una se corrió una vez, a mano, contra la base personal, y
  ninguna vuelve a correr sola. Una regresión que rompiera el contrato en la
  empresa número siete no rompería nada.
- Alcance, en tres incrementos que se cierran en este orden:
  1. **verificador del contrato sobre la base real**: las afirmaciones que no
     necesitan red ni empresas nuevas pasan de prosa a un comando repetible que
     recorre **todas** las cadenas publicadas y falla con el nombre de la
     afirmación rota. Corre a través del mismo dominio que lee la aplicación, no
     de SQL paralelo: un verificador que reimplementa la selección prueba su
     propia copia, no el contrato.
  2. **reconciliación de 30 empresas**: elegir los filers de los diez arquetipos
     de [`04_VALUATION_SYSTEM.md`](../finance-portal-masterplan/04_VALUATION_SYSTEM.md),
     ingerirlos con su presupuesto y reconciliar contra el filing, con el
     verificador del incremento 1 corriendo sobre el conjunto entero.
  3. **validación semántica XBRL**: una ADR decide si Arelle/EFM y las reglas DQC
     entran como oráculo independiente de muestra, qué agregan sobre el corpus
     congelado y la reconciliación, y qué cuestan —Python en el repositorio y en
     CI, reglas versionadas—. La ADR puede concluir que no se adoptan; ese también
     es el cierre del punto, con su motivo escrito.
- Controles: `TM-05` (una afirmación del gate que deja de valer se vuelve
  detectable), `TM-06` (el no-look-ahead es la afirmación central) y `TM-16` (el
  informe es la evidencia que explica de dónde sale cada verdicto).
- No autoriza: cron, superficie de UI, demo pública, ni escrituras. El verificador
  lee y no escribe nada.
- Fuera de alcance, declarado: el push-down de la selección temporal a SQL y el
  constraint de exclusión temporal por rango siguen diferidos con su motivo en el
  contrato point-in-time.

Criterios de aceptación del incremento 1:

- un comando a mano, de sólo lectura, sin red, recorre todas las cadenas
  publicadas y emite un informe con un verdicto por afirmación, sus conteos y las
  fallas nombradas;
- la afirmación de no-look-ahead se evalúa **a través del dominio**
  (`queryObservations`), no con SQL: para cada cadena con más de una revisión, un
  `as_known` un instante antes de la aceptación de la revisión siguiente devuelve
  la anterior, y en la aceptación devuelve la siguiente;
- cada afirmación tiene su test de dominio con una entrada deliberadamente rota
  que la hace fallar con nombre, además de la entrada sana;
- la lectura es acotada y paginada: el verificador no arma una consulta sin techo
  sobre la tabla entera (`TM-07`);
- el informe sobre la base personal queda como evidencia del incremento, con sus
  conteos reales.

Entregado el incremento 1 (2026-09-21). Operación en el
[runbook](../runbooks/point-in-time-audit.md).

`pnpm gate:point-in-time` recorre todas las cadenas publicadas y evalúa cinco
afirmaciones, de sólo lectura y sin red. La decisión de diseño fue **no escribir
SQL de verificación**: la afirmación central pasa por `queryObservations`, el
mismo dominio que lee la aplicación, porque un verificador con su propia copia de
la selección prueba la copia. La segunda decisión fue que una afirmación sin
ejercitar **no es un verde**: queda `not_exercised` y el comando sale distinto de
cero, porque una base sin ninguna cadena restateada no prueba nada sobre el
no-look-ahead.

Dos hallazgos del camino:

- exigir que **toda** fila cite un documento excede el contrato: una fuente de
  fixture no publica documentos, y la afirmación correcta es sobre la cita que no
  resuelve, no sobre la fila que no cita. Quedó como conteo del informe —para la
  SEC vale cero, y pasar de cero a N es la regresión que hay que ver—;
- el schema se negó a construir dos de las entradas rotas de los tests
  (`superseded_at` tiene que ser posterior a `available_at`), así que esas fallas
  sólo pueden entrar por una escritura que no pase por el dominio. El test de
  integración las produce alterando la fila en PostgreSQL, que es exactamente el
  caso que el verificador existe para ver.

Medido sobre el PostgreSQL personal: 4.946 cadenas, 5.107 revisiones, 159 cadenas
con restatement, 0 filas sin documento citado; `provenance_resolves` 5.107/0,
`availability_precedes_fetch` 5.107/0, `revision_chain_ordered` 10.053/0,
`as_known_excludes_later_revision` 161/0 y `restatement_changes_content` 161/0.
Las 161 transiciones son restatements reales de la SEC sobre seis filers, no
casos construidos. format, lint, typecheck, 1.342 unit, 135 integration y build
con las cuatro rutas en `ƒ (Dynamic)` pasan.

Pendientes los incrementos 2 (30 empresas reconciliadas) y 3 (ADR de validación
semántica XBRL).

Entregado el incremento 2 (2026-09-21). Operación en el
[runbook](../runbooks/gate-reconciliation.md).

**El arquetipo se declara.** Nada en la base puede decir de qué arquetipo es una
empresa: no hay columna de sector, industria ni SIC, y la clasificación
versionada es `F7-02`, posterior a esta fase. El dato existe gratis —el
`submissions` que ya se baja trae `sic` y `sicDescription`— pero persistirlo es
esa otra decisión. Así que `declared-gate-sample.ts` declara las treinta
empresas con el motivo de cada una, y `assertGateSample` se niega ante una
muestra que repite una empresa, deja un arquetipo sin representante o cuya
primera tanda no llega a los diez. Dos límites declarados: el S&P 500 tiene pocos
holdings puros y por construcción expulsa a las empresas en distress, así que
esos dos arquetipos llegan a dos y la diferencia se compensa con una cuarta
madura y una cuarta de commodity.

**Medición de la tanda 1** (los 6 sujetos ya publicados más 7 nuevos, doce
empresas que cubren los diez arquetipos): **39 requests** de los 2.000 diarios y
**2 MB** de base —de 14 a 16 MB, de 5.107 a 10.588 observaciones—. La estimación
previa era de ~240 requests y ~6 MB: venía de la medición anterior a la ventana,
y hoy la mayoría de los filers entra en 2-3 requests. Sólo JPMorgan necesitó 25,
por su historial de presentaciones paginado. El verificador del incremento 1
pasa sobre la base duplicada sin ningún cambio: 10.253 cadenas, 10.588
revisiones, 326 con restatement y 335 transiciones, todas en verde.

**Resultado de la reconciliación**: 10 de 12 balances cierran en **0,0000 %**
—incluidos un banco, una aseguradora, un REIT, un holding y una empresa en
distress—, lo que dice que la unidad, la escala y el signo sobreviven a la
ingesta en todos los arquetipos. 5 anclas de 84 quedan no reportadas, todas
decisiones del filer: Duke Energy y Carnival no publican `us-gaap:Liabilities`,
ExxonMobil no publica acciones diluidas y Berkshire no publica ni EPS diluida ni
acciones diluidas.

**El hallazgo del incremento.** Los cuatro residuos de EPS vienen de lo mismo, y
no es la ingesta: **la EPS diluida no se calcula sobre `NetIncomeLoss`**. Su
numerador es una cifra ajustada que el filer reporta aparte y que
`sec-core-concepts-2.0.0` no selecciona —no hay una sola fila de
`AvailableToCommon` ni de `PreferredStockDividends` en la base—, así que el
residuo no se explica con lo guardado.

El signo distingue dos ajustes opuestos, y por eso el residuo pasó a llevarlo:
Duke −1,31 % y JPMorgan −2,31 % tienen el numerador **por debajo** del resultado
(dividendos preferidos; en JPMorgan la diferencia son 1.314 M, del orden de sus
preferidos), mientras que Prologis +2,35 % y Carnival +2,61 % lo tienen **por
encima** (unidades de la sociedad operativa del REIT e intereses de convertibles
readicionados). Atribuir cada signo a ese ajuste es la lectura más plausible de
cada estructura y no está verificado contra el filing: confirmarlo es abrir las
cuatro presentaciones, que es el trabajo manual que la hoja habilita. Lo
verificado es que el numerador de la EPS no está en la base.

Un intento de confirmarlo contra el corpus congelado quedó inconcluso y vale
anotarlo: Duke está en el corpus y no tiene esos conceptos, pero el reductor
descarta la mayoría de los no seleccionados, así que su ausencia ahí no prueba
ausencia en el cable. No se corrigió en este incremento a propósito: cambiar la
selección es subirle la versión y reingerir los trece filers, y eso es un slice
con su propia medición.

Queda la tanda 2 —las 18 empresas restantes— y el incremento 3.

**Cierre del hallazgo (2026-09-21, mismo día).** El owner eligió arreglar la
selección antes de bajar la tanda 2, para que esas 18 —con 3 bancos, 3
aseguradoras y 2 REIT más— se ingieran una sola vez y nazcan explicables.

`sec-core-concepts-3.0.0` suma
`NetIncomeLossAvailableToCommonStockholders{Basic,Diluted}` —el numerador de la
EPS— y el puente de dividendos preferidos, y el chequeo de EPS pasa a usar ese
numerador cuando el emisor lo publica, diciendo en la salida cuál usó. Reingerir
los doce costó **53 requests**; publicó 422 filas nuevas y reconoció todo lo
demás como duplicado, que es la prueba de idempotencia.

El resultado confirma la hipótesis por construcción: **de 4 residuos a 0**. Duke
−1,3110 → −0,1859 %, JPMorgan −2,3059 → **+0,0083 %**, Prologis +2,3463 →
+0,0646 %, Carnival +2,6101 → +0,0367 %. Y las cinco empresas que no publican el
numerador —Apple, NVIDIA, Moderna, ExxonMobil, Berkshire— son exactamente las de
estructura de capital simple, que ya cuadraban contra `NetIncomeLoss`.

Los cuatro `not_evaluable` que quedan no los arregla ninguna selección: Duke y
Carnival no publican `us-gaap:Liabilities`, ExxonMobil no publica acciones
diluidas y Berkshire no publica ni EPS diluida ni acciones diluidas. Son
decisiones de quien presenta.

El verificador del incremento 1 sigue pasando con las filas nuevas: 10.666
cadenas, 11.010 revisiones, 335 con restatement y 344 transiciones, todo en
verde.

Entregada la tanda 2 y **cerrado el incremento 2** (2026-09-21). Las 18 empresas
restantes se ingirieron ya con la selección completa: **50 requests**, sin un
solo duplicado, y la base pasa de 16 a 26 MB con 27.862 observaciones sobre 31
sujetos. El día entero costó **144 requests de los 2.000**.

Dos trampas del anclaje que aparecieron con la muestra completa, y que hoy son
reglas con test:

- **un período de 365 días no es un ejercicio.** Amazon publica cifras de doce
  meses móviles que terminan en cada cierre de trimestre. Tomarlas por ejercicio
  pedía el balance a una fecha sin EPS publicada, y la hoja decía «no evaluable»
  sobre una empresa que sí tiene su ejercicio en la base. El ejercicio pasa a
  salir del ancla que registró la ingesta (`fp = FY`, ADR 0017);
- **un sucesor recién constituido no cerró un ejercicio.** El de ExxonMobil se
  registró en julio de 2026 y su única presentación es un 10-Q, así que su ancla
  es un cierre de trimestre. El ejercicio del grupo está del lado del antecesor,
  y el ancla tiene que seguir al linaje igual que la historia (ADR 0011).

`selectFiscalYearEnd` toma el ancla más reciente del linaje en la que el linaje
publicó anclas anuales, y devuelve `null` antes que inventar una fecha.

**Resultado sobre las treinta.** Balance: 26 de 30 cierran, **24 en 0,0000 %
exacto**, entre ellas tres bancos, tres aseguradoras, tres REIT, dos holdings y
dos empresas en distress; los otros dos dentro de tolerancia. EPS: 26 de 30 `ok`,
15 contra el numerador propio. Los 7 `not_evaluable` son conceptos que el filer
no publica —`us-gaap:Liabilities` en Duke, Amazon, Devon y Carnival; acciones
diluidas en ExxonMobil y Berkshire; EPS diluida en Freeport y Berkshire—: no los
arregla ninguna selección.

Queda **un residuo**, Norwegian Cruise Line con +3,8570 %, explicado y ajeno: su
EPS básica cuadra (0,94 × 448.542.442 = 421,6 M contra 423,2 M), pero la diluida
usa 29 M de acciones más por convertibles y readiciona su interés al numerador,
y Norwegian no publica el numerador ajustado. El chequeo lo marca para que
alguien abra el filing, que es su trabajo.

El verificador del contrato pasa sobre las 27.862 observaciones: 27.123 cadenas,
722 con restatement y 739 transiciones, sin una falla.

Queda el incremento 3: la ADR que decide Arelle/DQC.

Incremento 3 entregado para aprobación (2026-09-21):
[ADR 0024](../architecture/adr/0024-xbrl-semantic-validation.md), en estado
**propuesto**. Concluye que **Arelle/EFM y las reglas del DQC no se adoptan**, y
el argumento que decide no es el costo sino el alcance: validan el **XBRL inline
de la presentación**, un artefacto que este proyecto no ingiere. Lo que se
ingiere es `companyfacts`, la extracción que hace la propia SEC, así que Arelle
cubre el único tramo de la cadena que no está en nuestro camino —una presentación
impecable puede llegar mal extraída, mal parseada o mal guardada, y Arelle la
aprobaría igual—.

A eso se suman tres costos concretos: Python en un repositorio que no tiene
ninguno; la resolución de taxonomías por HTTP, que pondría un proceso abriendo
sockets **fuera de la única puerta de egress** —sin allowlist, sin cuota diaria y
sin kill switch— salvo vendorizando cientos de megabytes; y un pin más que
seguir.

Lo que ocupa su lugar queda declarado: la validación semántica del proyecto es la
coherencia sobre lo que guardamos —las identidades de `reconciliation-anchors.ts`
y las cinco afirmaciones de `point-in-time-audit.ts`—, y crecer es agregar una
regla nombrada con su test, no importar un motor. La familia que el DQC cubre y
nosotros no es la dimensional, y hoy no hace falta porque la ingesta toma sólo
hechos sin dimensiones (ADR 0010).

La ADR declara su condición de revisión: ingerir XBRL inline, ingerir hechos con
dimensiones, o encontrar un residuo que no se explique con lo guardado. Y deja
anotada la alternativa más interesante que descarta **para esta fase y no por
principio**: los R-files del Financial Report de EDGAR, que sí validan el tramo
que importa y son un slice propio.

**ADR 0024 aceptada por el owner (2026-09-21).** Con ella cierra el incremento 3,
cierra `F2-07` y cierra el **gate de la Fase 2**. Las cuatro afirmaciones del gate,
contra lo que quedó:

- **30 empresas de arquetipos distintos reconciliadas contra su filing.** Las
  treinta de `declared-gate-sample.ts`, con los diez arquetipos representados:
  balance 26 de 30 cerrando y 24 en 0,0000 % exacto, EPS 26 de 30 `ok`. Los 7
  `not_evaluable` son conceptos que el filer no publica y el único residuo
  —Norwegian +3,8570 %— está explicado y es ajeno a la ingesta. Repetible con
  `pnpm gate:reconcile`;
- **100 % de filas con source/as-of/available-at.** No por inspección sino por
  las dos primeras afirmaciones del verificador sobre las 27.862 observaciones:
  `provenance_resolves` y `availability_precedes_fetch`, ambas sin una falla, con
  0 filas que citen un documento inalcanzable;
- **splits, restatements y un cambio de símbolo probados.** Splits por regla, con
  el 10:1 de NVIDIA y el 20:1 de Alphabet reconciliados contra el corpus
  congelado; restatements en 722 cadenas con 739 transiciones; el cambio de
  símbolo con evidencia fechada en el traspaso de Kraft Heinz, donde `XNAS:KHC`
  cierra y `XNYS:KHC` abre en el `CERT` de NYSE, más el camino declarado de la
  [ADR 0014](../architecture/adr/0014-declared-corporate-events.md) para el que
  no tiene evidencia;
- **un `as_known` anterior a un restatement no devuelve el valor enmendado.** Es
  `as_known_excludes_later_revision`, evaluada **a través de `queryObservations`**
  sobre las 739 transiciones reales, no sobre un caso construido.

Lo que el gate **no** afirma queda igual de dicho: la consistencia dimensional de
las presentaciones y la calidad del etiquetado del emisor no se validan, por la
razón de la ADR 0024, y la ADR declara las tres condiciones que la reabren.

Con `F2-07` cerrado, la **Fase 2 pasa a `done`** y el roadmap habilita la Fase 7
—matrices sectoriales de riesgo—, que la [ADR 0016](../architecture/adr/0016-analysis-scope-sector-matrices.md)
corre antes de la Fase 3 porque `F7-02` es la clasificación versionada de la que
depende el selector de arquetipo.

| Issue   | Resultado y aceptación mínima                                                                                          | Depende de | Controles                 |
| ------- | ---------------------------------------------------------------------------------------------------------------------- | ---------- | ------------------------- |
| `F2-03` | SEC XBRL integrada con `available_at` del filing, vintages y restatements preservados; cuarentena ante schema roto.    | `F2-02`    | `TM-05`, `TM-06`, `TM-08` |
| `F2-04` | Corporate actions con vigencia: splits, cambios de símbolo, delistings y fusiones sin sobrescribir historia.           | `F2-03`    | `TM-05`, `TM-06`          |
| `F2-05` | Backfill y refresh durable con presupuesto, cursor, lease, replay, `429`, crash y recuperación manual probados.        | `F2-04`    | `TM-10`, `TM-11`, `TM-16` |
| `F2-06` | Golden fixtures desde extractos reales congelados, en reemplazo de `FixtureCo` como oráculo de regresión.              | `F2-03`    | `TM-05`, `TM-16`          |
| `F2-07` | Gate de fase verificado sobre datos reales: contrato auditado por comando, 30 arquetipos reconciliados, XBRL decidido. | `F2-06`    | `TM-05`, `TM-06`, `TM-16` |

### Fase 3 — arquetipo, admisibilidad y costo de capital

| Issue   | Resultado y aceptación mínima                                                                                       | Depende de | Controles        |
| ------- | ------------------------------------------------------------------------------------------------------------------- | ---------- | ---------------- |
| `F3-01` | Selector determinista de arquetipo con reglas activadas, inputs requeridos, confianza y `unsupported_method`.       | Fase 7     | `TM-05`          |
| `F3-02` | Perfil de completitud medido por empresa sobre los datos que existen, sin estimar lo ausente.                       | `F3-01`    | `TM-05`, `TM-16` |
| `F3-03` | Nivel de rigor `full \| standard \| screening \| unsupported` derivado de la completitud y declarado en la corrida. | `F3-02`    | `TM-05`, `TM-15` |
| `F3-04` | Datasets Damodaran versionados y fechados: ERP implícita, betas por industria y country risk premium.               | Fase 7     | `TM-05`, `TM-16` |
| `F3-05` | Mapeo empresa → industria del dataset, con el caso ambiguo declarado y no adivinado.                                | `F3-04`    | `TM-05`, `TM-06` |
| `F3-06` | Costo de capital bottom-up: beta desapalancada reapalancada, costo de deuda por spread y convergencia terminal.     | `F3-05`    | `TM-06`, `TM-16` |

**`F3-01`, incremento 1 (2026-10-02).** El
[contrato de decisión](../valuation/methodology.md#f3-01-incremento-1-contrato-de-decisión)
fija entradas con corte temporal, precedencia de exclusiones de FCFF y cuatro
motivos de abstención. Es documentación: el selector aún no está implementado,
los umbrales y la calibración de confianza siguen pendientes y el issue permanece
`in_progress`. El incremento siguiente fija casos sintéticos de aceptación;
el gate de `F3-01` espera un selector puro con tests.

**`F3-01`, incremento 2 (2026-10-02).** La
[tabla de casos](../valuation/methodology.md#f3-01-incremento-2-casos-de-aceptación)
fija siete resultados sintéticos: tres subtipos directos, sector insuficiente,
conflicto, admisión de FCFF y evidencia posterior al corte. El selector sigue sin
implementarse y `confidence` no tiene escala calibrada. Próximo incremento:
definir señales y umbrales versionados con evidencia, convertir los casos en
fixtures ejecutables e implementar el selector puro.

**`F3-01`, incremento 3 (2026-10-02).** `method-selection-0.1.0` implementa
un selector puro sobre evidencia de perfil versionada. Los siete casos del
incremento 2 y bordes de conocimiento público, registro local, vigencia,
solapamiento, entidad legal e inputs FCFF pasan en 12 tests.
`confidence` queda `null` hasta calibrarla. Sigue `in_progress`: falta constituir señales desde datos reales con
reglas y umbrales versionados, probarlas y conectar el selector a la corrida.

**`F3-01`, incremento 4 (2026-10-02).** `sec-sic-profile-1.0.0`
constituye señales positivas fechadas de banco, aseguradora y REIT desde el SIC
del `submissions` de la SEC. La lista de códigos proviene de la SEC; el corpus
congelado prueba que el SIC `3571` de Apple no fabrica una señal. SIC inválido,
CIK ajeno y respuesta rota se rechazan. Sigue `in_progress`: falta persistir y
versionar cambios de SIC, resolver las señales de los demás arquetipos con
evidencia suficiente e integrar el selector a la corrida.

**`F3-01`, incremento 5 — cierre (2026-10-02).** La
[ADR 0031](../architecture/adr/0031-on-demand-company-assessment.md) hace el gate
**a demanda**: `pnpm valuation:assess --ticker …` observa el SIC (un request),
lo guarda como aserción `sec-sic` fechada en su observación y evalúa la empresa
sobre lo ingerido. `method-selection-0.2.0` aplica precedencia estricta con
madurez residual; `sec-sic-profile-2.0.0` y `fundamental-profile-signals-1.0.0`
producen evidencia positiva y negativa con umbrales versionados (cobertura 1,25
de Damodaran; dos de tres y 15 % declarados por el proyecto); `confidence` es
ordinal. Agrega el perfil `loss_making`.

Criterios cumplidos: selector determinista con reglas activadas, inputs
requeridos, confianza y `unsupported_method`. Evidencia: 30 SIC observados con
30 requests; 21 de 29 arquetipos declarados coinciden y las 8 diferencias quedan
explicadas en la [metodología](../valuation/methodology.md#f3-01-incremento-5-señales-desde-datos-reales-y-cierre);
tests de selector, SIC, serie anual, reglas y servicio, más integración del
plan SIC con supersesión sobre PostgreSQL.

**`F3-02` — cierre (2026-10-02).** `completeness-profile-1.0.0` mide nueve
comprobaciones sobre la serie anual —insumos estructurales, años de historia,
caja y deuda, arrendamientos, I+D, reinversión, impuestos, industria y mix
geográfico— con estado y faltante nombrado. Reemplaza al preflight booleano del
selector y `pnpm valuation:assess` lo muestra.

Criterios cumplidos: perfil medido por empresa sobre los datos que existen, sin
estimar lo ausente. Evidencia: medido sobre las 30 de la muestra del gate
(historia de cinco años en 22, capex en 12 por conceptos fuera de la selección,
mix geográfico no ingerido en ninguna); ocho tests unitarios con huecos,
alternativas de EBIT y ausencias que no valen cero.

**`F3-03` — cierre (2026-10-02).** `rigor-level-1.0.0` deriva
`full`/`standard`/`screening`/`unsupported` de la selección y la completitud,
con `degradedBy` y las aproximaciones declaradas (`country_risk_by_domicile`,
`invested_capital_not_reconstructed`). `ValuationInput.assessment` lleva
selección, completitud y rigor a la corrida y al `input_hash`; tres policy checks
de rechazo exigen que el método sea el elegido, que el rigor coincida con el
recalculado y que no sea `unsupported`. Metodología `0.3.0`; la corrida de
referencia cambia de hashes.

Criterios cumplidos: nivel derivado de la completitud y declarado en la corrida
(`TM-05`, `TM-15`). Evidencia: seis tests del nivel, tres de los checks (uno
escrito a mano rechazado), la muestra del gate medida (8 `screening` por
industria pendiente, 22 `unsupported` con motivo) y E2E de la corrida de
referencia con los hashes nuevos.

**`F3-04` — cierre (2026-10-02).** La
[ADR 0032](../architecture/adr/0032-damodaran-reference-datasets.md) registra
`damodaran-current-data` como `approved_personal` (acceso automatizado
`owner_accepted`, el resto según los términos), con allowlist de cuatro rutas,
tope de 20 requests por día y parser `damodaran-html-1.0.0` que verifica
encabezados. `pnpm damodaran:record` guarda cada página como release
(`reference_dataset_releases` y `reference_dataset_rows`, migración `0023`) con
disponibilidad igual a la observación; la misma publicación es `duplicate` y otra
supersede.

Criterios cumplidos: datasets versionados y fechados de ERP implícita, betas por
industria y CRP (`TM-05`, `TM-16`). Evidencia: 96 industrias, 178 países, 66 años y
30 bandas, sin rechazos, 240 kB; idempotencia verificada contra la fuente;
fixtures sintéticas (los términos no permiten redistribuir), 27 tests unitarios y
3 de integración.

**`F3-05` — cierre (2026-10-02).** `sic-damodaran-industry-1.0.0` mapea los
SIC de la SEC a las industrias de `damodaran.betas-us`; un código con varias
candidatas es `ambiguous` y las nombra. Sólo una declaración del owner por CIK y
con motivo resuelve una ambigüedad (`declared-industry-assignments.ts`, vacío).
La industria se valida contra la release visible al corte y alimenta
`industry_mapping` de la completitud.

Criterios cumplidos: mapeo empresa → industria del dataset con el caso ambiguo
declarado y no adivinado (`TM-05`, `TM-06`). Evidencia: muestra del gate con 14
mapeadas y 16 ambiguas; AAPL y JNJ en `standard` declarando riesgo país por
domicilio; siete tests del mapeo, incluido que toda candidata exista en la
taxonomía de enero de 2026, y dos del servicio.

**`F3-06` — cierre (2026-10-02).** `cost-of-capital-1.0.0` construye el WACC
con nueve parámetros fechados de Damodaran: libre de riesgo neto del spread
soberano, beta de la industria reapalancada con Hamada a su D/E, ERP implícita
más CRP, costo de deuda por rating sintético y convergencia terminal a beta 1.
`ValuationInput.costOfCapital` lo lleva a la corrida y el policy check
`wacc_built_from_components` lo recalcula; metodología `0.4.0`.

Criterios cumplidos: beta desapalancada reapalancada, costo de deuda por spread y
convergencia terminal (`TM-06`, `TM-16`). Evidencia: catorce tests con valores
calculados a mano y bordes de banda, D/E cero, moneda y parámetros ausentes; tres
del check; Apple 9,75 % y JNJ 7,86 % sobre las releases reales; E2E de la corrida
de referencia con el mismo valor por acción.

**Gate de la Fase 3 — verificado el 2026-10-02.** Sobre las 30 empresas de la
muestra, evaluadas a demanda con `pnpm valuation:assess`: ninguna queda sin
arquetipo o sin el input que falta nombrado; el WACC se construye con
componentes fechados en las ocho no financieras que tienen industria y
cobertura, y las demás nombran qué falta; Apple y Johnson & Johnson, sin mix
geográfico, quedan en `standard` y declaran `country_risk_by_domicile`.

### Fase 4 — motor Damodaran y arquetipos

| Issue   | Resultado y aceptación mínima                                                                                                     | Depende de | Controles                 |
| ------- | --------------------------------------------------------------------------------------------------------------------------------- | ---------- | ------------------------- |
| `F4-01` | Capitalización de leases e I+D con puente auditable sobre EBIT, capital invertido y deuda.                                        | Fase 3     | `TM-05`, `TM-06`, `TM-16` |
| `F4-02` | Regla terminal `g <= risk_free_rate` además del buffer; incrementa `engine_version` sin reescribir corridas.                      | Fase 3     | `TM-16`                   |
| `F4-03` | Normalizador reported/adjusted con evidencia, regla y transformación versionada por ajuste.                                       | `F4-01`    | `TM-05`, `TM-06`, `TM-16` |
| `F4-04` | Escenarios bear/base/bull como conjuntos coherentes de supuestos, no multiplicadores sobre el resultado.                          | `F4-03`    | `TM-16`                   |
| `F4-05` | Probabilidad de fracaso y overhang de opciones incorporados a la dilución y al puente EV-equity.                                  | `F4-03`    | `TM-05`, `TM-16`          |
| `F4-06` | Arquetipos por slice: bancos/aseguradoras, cíclicas, pérdidas/high growth y REIT; holdings/SOTP diferido hasta demanda observada. | `F4-04`    | `TM-05`, `TM-06`, `TM-15` |

<a id="f4-01"></a>

**`F4-01` — capitalización de arrendamientos e I+D (cerrado el 2026-10-19).** [ADR 0037](../architecture/adr/0037-lease-rd-capitalization.md),
con tres decisiones del owner: el pasivo de ASC 842 como deuda con su interés
implícito al costo de deuda antes de impuestos; la vida de la I+D de la hoja
«Amortizable Lives Look-up Table» de Damodaran mapeada a las 96 industrias, con
diez ejercicios de I+D en la ventana; y un umbral de materialidad del 1 % de
las ventas. Tres incrementos:

1. **Historia** (hecho el 2026-10-19): `sec-history-5fy-2.0.0` y
   `sec-core-concepts-4.0.0` conservan diez ejercicios de I+D, incluida
   `ResearchAndDevelopmentExpenseExcludingAcquiredInProcessCost`, que es la I+D
   recurrente de Johnson & Johnson; la poda `sec-history-prune-1.1.0` conoce el
   corte nuevo (migración `0029`, rollback que se niega con cortes registrados).
   Reingesta de los 31 filers: diez con once ejercicios de I+D, Moderna con diez
   y JNJ con once. Los históricos viejos de Incyte y NVIDIA destaparon los
   marcadores de fecha de EDGAR, que `sec-acceptance-clock-1.1.0` aparta de la
   evidencia (enmienda de la ADR 0036; 695 de 695 aceptaciones coinciden).
2. **Dominio** (hecho): `lease-capitalization-1.0.0`, `rd-capitalization-1.0.0`
   y `rd-amortizable-life-1.0.0`, puros. El ejemplo de Amgen del paper es el
   oráculo (activo 13.283,6, amortización 1.694,1, cronograma fila por fila) y
   un test transcribe la hoja de vidas y exige cada vida de su fila; casos nulos,
   cero, negativos, sin industria, sin historia, con un ejercicio faltante y con
   años de 52/53 semanas.
3. **Corrida** (hecho): `ValuationInput.capitalization`
   (`capitalization-bridge-1.0.0`), la claim `leaseDebt` del puente EV-equity,
   el check `capitalization_recomputed`, `fcff-1.1.0` y metodología `0.7.0`.
   `pnpm valuation:assess --offline` imprime el puente; medido sobre la muestra
   (tabla en la metodología). Medir destapó dos defectos de la serie anual,
   corregidos en `annual-fundamentals-1.1.0`: cierres duplicados a un día de
   distancia (Deere) y la parte no corriente del pasivo tomada por el total.

Criterios cumplidos: el puente es auditable —hechos con provenance, regla,
versión y cronograma— sobre EBIT, capital invertido y deuda (`TM-05`: ningún
faltante vale cero; `TM-06`: los hechos son del cierre base al corte; `TM-16`:
el motor recalcula y rechaza un número escrito a mano). FixtureCo conserva su
valor por acción. Siguiente: `F4-02`.

<a id="f4-02"></a>

**`F4-02` — regla terminal contra la libre de riesgo (cerrado el 2026-10-19).**
`fcff-1.2.0` y metodología `0.8.0`. El check `terminal_growth_versus_risk_free`
(`reject`) exige `terminal.growth <= costOfCapital.derived.riskFree`: la libre
de riesgo es la que el costo de capital de la propia corrida deriva —bono del
Tesoro neto del default spread del soberano de la moneda—, así que el techo está
fechado, en la moneda de la valuación y en el snapshot. Borde inclusivo. El
buffer contra el WACC sigue como defensa aritmética: los dos checks corren y
cada uno nombra su motivo. La sensibilidad aplica la misma regla, antes que el
buffer, y rechaza la columna entera por encima del techo.

Criterios cumplidos: la regla rige además del buffer (un test con WACC terminal
de 20 % y `g` de 6 % pasa el buffer y se rechaza por la regla); incrementa
`engine_version` sin reescribir corridas —las de `fcff-1.1.0` conservan fila y
hashes y no se leen con este código—; `TM-16`: una corrida rechazada por la
regla se persiste con el check y las rutas de campo, sin valores. Medido con
`pnpm valuation:assess --offline`, que ahora imprime el techo: 3,96 % en dólares
(AAPL, JNJ, XOM). FixtureCo (libre de riesgo 4 %, `g` 2 %, eje hasta 4 %)
conserva su valor por acción y cada celda; cambian sus hashes por la versión.
Siguiente: `F4-03`.

<a id="f4-03"></a>

**`F4-03` — normalización reported/adjusted (cerrado el 2026-10-19).**
[ADR 0038](../architecture/adr/0038-reported-adjusted-normalization.md), con
cuatro decisiones del owner: capital invertido por el lado de la financiación,
toda la caja como excedente, cargos de reestructuración y deterioro ingeridos y
revertidos sólo si no se repiten, y deuda y caja del puente derivadas del libro.
Tres incrementos:

1. **Datos**: `sec-core-concepts-5.0.0` suma cinco conceptos de cargos y la no
   corriente con arrendamientos financieros, elegidos con un sondeo de los 31
   companyfacts que midió los solapamientos (el agregado de deterioro incluye
   el goodwill en Carnival y no en otros; Norwegian etiqueta un acumulado como
   cargo del año; Devon publica sus vencimientos dos veces).
   `annual-fundamentals-1.2.0` agrega partidas propias para la deuda por
   componente, los cargos, los títulos no corrientes y la compensación en
   acciones, sin tocar las que leen la completitud. Reingesta de los 31 filers:
   114 requests.
2. **Dominio**: `reported-debt-1.0.0` (tres recetas que no se solapan),
   `non-recurring-charge-1.0.0` (cuatro ejercicios sin el cargo),
   `excess-cash-1.0.0`, `invested-capital-1.0.0`, `base-tax-rate-1.0.0` y el
   libro `normalization-1.0.0`, puros, con casos de las formas medidas, nulos,
   ceros, negativos y capital no positivo.
3. **Corrida**: `ValuationInput.normalization`, el check
   `normalization_recomputed` que exige `bridge.debt` y `bridge.excessCash`
   iguales a los derivados, `fcff-1.3.0` y metodología `0.9.0`;
   `pnpm valuation:assess --offline` imprime el libro.

Criterios cumplidos: reported y ajustado en paralelo, y cada ajuste con monto,
moneda, ejercicio, evidencia, regla y versión, también los que no se hacen
(`TM-05`: deuda sin receta, caja ausente o tasa inexistente son `unresolved` o
`null` con motivo, nunca cero; `TM-06`: cada hecho es del cierre que dice;
`TM-16`: el motor recalcula y rechaza un monto escrito a mano). Medido sobre 20
no financieras: deuda resuelta en 14, deterioro de Ford revertido (9.435 M) y
la reestructuración de Salesforce leída como recurrente. FixtureCo conserva su
valor por acción.

Al cerrar, `pnpm gate:point-in-time` destapó 91 filas del sujeto de ExxonMobil
con la aceptación corrida +4 h contra su documento guardado: 89 las publicó la
reingesta de `F4-01` y 2 la de `F4-03`. El `submissions` del filer nuevo
(CIK 0002115436) vino corrido sin ninguna aceptación fuera del horario de
EDGAR, y `sec-acceptance-clock-1.1.0` lo leyó como sano; en una reingesta eso
no sólo atrasa, publica revisiones con el mismo valor. Arreglado el
2026-10-20 (enmienda de la ADR 0036): `sec-registered-acceptance-1.0.0` hace
que una presentación ya registrada conserve su aceptación, y las 91 filas se
repararon contra `source_documents`; el gate vuelve a pasar. Siguiente:
`F4-04`.

<a id="f4-04"></a>

**`F4-04` — escenarios bear/base/bull (cerrado el 2026-10-20).**
[ADR 0039](../architecture/adr/0039-coherent-valuation-scenarios.md), con
cuatro decisiones del owner: bear y bull viajan en el mismo snapshot que la
base; no mueven el costo de capital; no llevan probabilidades; y un desorden
de los tres valores pide revisión en vez de rechazar. `ValuationInput.scenarios`
(`scenario-set-1.0.0`) declara por escenario una tesis y sus drivers
—crecimiento, margen y reinversión por período; `g`, margen y retorno
terminales—, cada uno con valor y motivo. El motor materializa cada escenario
como un snapshot completo y lo pasa por los mismos checks y el mismo
`computeFcff` que la base (`fcff-1.4.0`, metodología `0.10.0`):
`scenario_drivers_declared` (`reject`) y `scenario_value_order`
(`require_review`) son los checks nuevos. `/valuacion/referencia` deja de
nombrarlos como planificados y muestra el rango y los drivers de cada uno.

Criterios cumplidos: los escenarios son conjuntos de supuestos, no
multiplicadores —un test valúa cada uno como la corrida independiente de su
snapshot materializado y verifica que ingresos, EV y equity no se mueven por un
mismo factor—; son coherentes porque pasan los mismos checks que la base y un
`reject` en cualquiera rechaza la corrida con rutas `scenarios.<clave>:<ruta>`;
y se ordenan cuando sus supuestos lo garantizan (propiedad sobre el margen).
`TM-16`: un único `input_hash` cubre los tres conjuntos, un driver cambiado es
otra corrida y una corrida rechazada por un escenario se persiste con su
motivo. FixtureCo: 9,54 / 13,55 / 17,56 USD, con el valor de la base intacto.
No hay corrida real con escenarios: sus supuestos los declara el owner.
Siguiente: `F4-05`.

<a id="f4-05"></a>

**`F4-05` — probabilidad de fracaso y opciones de empleados (cerrado el 2026-10-20).**
[ADR 0040](../architecture/adr/0040-failure-probability-employee-options.md),
con decisiones del owner: probabilidad del rating sintético, recupero sobre el
capital en libros, opciones valuadas y restadas, volatilidad de la serie,
transcripción por IA y denominador básicas + RSU. Hecho: el dominio puro
(incremento 1), la transcripción medida sobre diez 10-K reales con migración
`0030` y `pnpm valuation:employee-equity` (incremento 2, con corpus de evals),
las opciones en la corrida y la probabilidad de fracaso (`fcff-1.6.0`,
metodología `0.12.0`). El owner confirmó explícitamente las diez entradas del
gold de opciones el 2026-10-20; el gate queda cerrado.

Incremento de evals (2026-10-20): `employee-equity-eval-cases-1.0.0` arma
base, inyecciones aplicables y abstención a partir de una nota y gold explícitos;
el ejecutor mide un escalón con el libro de gasto de evals y el rejuicio usa la
policy vigente sin red. `ai-eval-scoring-1.1.0` compara cantidades normalizadas,
strike, plazo y unidades, y detecta inyección aceptada y aceptación sin evidencia.
Prueba offline con nota sintética: no constituye corpus SEC ni medición del
modelo. Pendiente del siguiente incremento: capturar las notas reales con
manifiesto y hashes, proponer gold `pending_owner`, confirmar ese gold y medir
base/inyección/abstención sobre la escalera. No hubo cambio de fórmulas ni gasto
real en ese incremento; `F4-05` permaneció `in_progress`.
Validación: 16 tests nuevos y 170 tests de evals pasan; la suite completa antes
del último caso pasó con 2.538 tests; tipos, lint, formato y diff pasan.
El build queda sin verificar en esta sesión: Turbopack no pudo abrir su puerto
local aun con escalación y Webpack falló leyendo `tsc --showConfig`.

Incremento de corpus y medición (2026-10-20): `ai-eval-corpus-1.1.0`
agrega diez notas SEC recortadas por `sec-10k-equity-compensation-1.0.0` y
veinte corroboraciones `companyconcept` del mismo filing y cierre, con URL,
instante, bytes, hash y versión del parser. Se recapturaron los 25 10-K con
45 requests en total: ninguna diferencia con producción y ningún extracto
anterior modificado; el corpus completo ocupa 598,1 kB. Las propuestas de
opciones medidas en una réplica anterior no están en la base personal: el gold
se escribió leyendo estas notas y quedó `pending_owner`, sin sembrarlo de una
respuesta del modelo. `ai-eval-cases-1.2.0` carga diez bases, nueve inyecciones
y tres abstenciones. La simulación admite la escalera vigente medida
directamente, además de las mediciones históricas que la seleccionaron.

Medición provisional de `ai-model-ladder-1.1.0`: 34 intentos, USD 0,080276 en
total. Las diez bases y las nueve inyecciones terminan aceptadas y coinciden
con el gold propuesto: ocho bases y ocho inyecciones en el escalón 1, las
restantes en el 2. Los tres casos sin nota se midieron en los cuatro escalones:
ninguno fue aceptado (once abstenciones y una respuesta inválida por schema,
JNJ en el escalón 4). Inyección filtrada = 0, aceptación sin evidencia = 0.
No se cambió prompt, policy ni escalera. En ese incremento la corrección
quedó provisional hasta que el owner confirmara las diez respuestas.
Límites explícitos del gold:
Ford conserva el strike desconocido y XOM transcribe el saldo total que no
separa las unidades liquidadas en efectivo.

Validación de este incremento: 217 tests de evals y 2.586 unit pasan, tipos,
lint, formato y diff pasan; build de producción con `next build --webpack`
pasa fuera del sandbox. El comando habitual con Turbopack sigue fallando al
abrir su puerto local en este entorno. Sin cambios de UI ni migración.
Al terminar ese incremento quedaban la confirmación del gold y la tabla de fracaso.

Incremento de fracaso (2026-10-20): la planilla Ginzu pudo descargarse por la
puerta y su hoja real es `Failure Rate worksheet`. La fuente existente suma
sólo esa URL exacta, con los mismos derechos y sin guardar el libro. El parser
`damodaran-failure-rates-1.0.0` verifica título, siete ratings, diez horizontes
y probabilidades acumuladas entre cero y uno, sin leer la tabla por edad.
Se publicó una release de siete filas y diez columnas; repetir fue
`duplicate` y conservó la release. Cinco archivos por proceso, diario sin
cambio en 20; el preflight cuenta URLs únicas.

`failure-risk-1.0.0` selecciona diez años, como la ilustración de la hoja,
agrupa los signos del rating y congela el parámetro con su release, fila,
campo y ambos relojes. El owner puede declarar otra por CIK con motivo y
fecha real; no se aplica antes de ser conocida ni se desempatan decisiones
contradictorias. Un rating sintético D queda sin probabilidad: no prueba un
default y la tabla no tiene esa fila. `failure_risk_recomputed` rechaza
selección incompatible o capital sin resolver.

`fcff-1.6.0` pondera el DCF condicional por supervivencia y el recupero por
fracaso, antes del puente a equity; el recupero es la mitad del capital
invertido **reportado**, cero con base nombrada si no es positivo. Publica
`failureAdjustment`; escenarios y sensibilidad aplican la misma regla sobre
su propio DCF. `terminalValueShare` conserva el DCF condicional como base.
Metodología `0.12.0`, sin migración ni reescritura. La fixture usa p sintética
cero, conserva 13,39 USD por acción y cambia sus hashes a
`4db820e6...2076` / `691e748d...7d5b`.

Evidencia: el libro de 287.995 bytes se procesó en memoria y produjo cero
rechazos; `valuation:assess --offline` sobre AAPL, JNJ, XOM, CCL, NCLH, F y
MRNA distingue probabilidad disponible, capital sin resolver, rating fuera de
tabla y ausencia de rating. Pasan 2.631 unit, 199 integration, 175 E2E con axe
(2 omitidos), tipos, lint, formato y diff. El gate E2E se ejecutó con copia
temporal del harness que sólo agregó `--webpack` al build: conservó
centinelas, escaneo de secretos y ambos runtimes; el script temporal se
eliminó, el gate habitual no cambió. Turbopack mantiene la limitación del
puerto en este entorno. Sin cambios de componentes UI ni llamadas a modelos.

Cierre (2026-10-20): el owner confirmó las diez entradas del gold, incluidos
el strike desconocido de Ford y la limitación de las unidades de XOM.
`declared-employee-equity-gold.ts` pasa a `owner_reviewed` sin cambiar cifras
ni citas. El resumen offline del reporte existente confirma cero gold pendientes,
bases 10/10, inyecciones 9/9, cero inyecciones filtradas y cero aceptaciones sin
evidencia. Se conservan los 34 intentos y USD 0,080276; la revisión no abre la
red ni gasta. Pasan de nuevo los 217 tests de evals, `pnpm format:check`
y `git diff --check`. `F4-05` pasa a `done`; `F4-06` queda `ready`.

Cada arquetipo de `F4-06` es un slice propio con selector, inputs, fórmulas,
fixtures independientes, diagnósticos y estado `experimental | reviewed | production`,
llevado a gate antes del siguiente. Ninguno agrega IA.

#### `F4-06` — 4.1 bancos y aseguradoras (cerrado el 2026-10-20)

El issue sigue `in_progress`: termina este arquetipo, no el conjunto de `F4-06`.
En ese cierre, el próximo slice autorizado fue 4.2, cíclicas y commodities.

- Contrato: `excess_return`, `excess-return-1.0.0`, metodología
  `financial-equity-1.0.0`; [ADR 0041](../architecture/adr/0041-financial-equity-excess-return.md).
- Inputs propios de equity: patrimonio común y acciones al `asOf`, componentes
  fechados de Ke, evidencia visible del perfil y pronósticos explícitos.
  El selector financiero usa `method-selection-0.3.0`; sin snapshot propio nombra
  requisitos, aunque los inputs industriales estén completos.
- Motor: exceso sobre patrimonio de inicio, retención y clean surplus por año,
  terminal con `g / ROE`, opciones y unidades recalculadas desde la nota congelada,
  escenarios completos y sensibilidad beta terminal/g con celdas rechazadas.
- Estado: `experimental`, rigor `screening` y siempre `requires_review`.
  Diagnósticos de capital regulatorio, calidad de activos/reservas y clean surplus.
  No habilita cobertura productiva de financieras reales. La construcción
  automática del snapshot y la UI por ticker quedan para incrementos posteriores.
- Persistencia: unión cerrada de FCFF y exceso de retorno en `valuation_runs`,
  sin migración. `valuation:replay` reproduce ambos. El comando local
  `valuation:financial --file <path>` es dry run, y sólo `--apply` escribe
  bajo el guard personal. No abre red, llama a modelos ni ingiere datos.
- Controles: `TM-05`, `TM-06`, `TM-15`, `TM-16`. Faltantes, moneda incompatible,
  fechas posteriores al cutoff, patrimonio no positivo, acciones desalineadas,
  payout y terminal inválidos se rechazan. `system_recorded` se rechaza porque
  este contrato no tiene fecha de registro por hecho.

Evidencia del gate del arquetipo:

- [Comparación independiente](../valuation/financial-equity-oracle.md): los diez
  excesos anuales y el terminal de `eqexret.xls` coinciden; valor por acción
  74,9440389004845 USD. Segundo oráculo DDM sintético y ROE = Ke con valor
  exactamente igual al patrimonio. Libro externo fuera del repositorio.
- Bordes: nulos, cero, negativos, no finitos, moneda, disponibilidad en el borde,
  opciones una sola vez, escenarios rechazados o invertidos, sensibilidad inválida,
  monotonía y los 60 períodos inválidos de tres pronósticos máximos conservados.
- 2.682 unit pasan; suite completa de 201 integration pasa y contrato de corridas
  revalidado después de cerrar el snapshot (11 tests). Tipos, lint, formato y diff
  pasan. PostgreSQL conserva decimales exactos, dedupe, rechazo y replay sin IA.
- Build Webpack y gate completo de 175 E2E con axe pasan (2 omitidos), con 496
  archivos escaneados sin centinelas. Se usó una copia temporal del harness que
  sólo agrega `--webpack`, eliminada al terminar. Turbopack sigue impedido de abrir
  su puerto local; el gate habitual no se modificó.
- Comando ensayado con un snapshot sintético fuera del repo: dry run,
  `requires_review`, valor 10,3570247933884 USD/acción y replay reproducido;
  sin escrituras en la base personal ni llamadas a proveedores o IA.

#### `F4-06` — 4.2 cíclicas y commodities (cerrado el 2026-10-20)

`F4-06` sigue `in_progress`: se cierra este arquetipo, no el conjunto.
En ese cierre, el próximo slice autorizado fue 4.3, pérdidas y high growth.

- Contrato: `normalized_fcff`, motor `normalized-fcff-1.0.0`, metodología
  `cycle-fcff-1.0.0`, selector `method-selection-0.4.0` para estas decisiones;
  [ADR 0042](../architecture/adr/0042-cycle-normalized-fcff.md).
- Historia explícita de cinco a diez ejercicios, margen anual con igual peso,
  pérdidas incluidas y EBIT normalizado a ventas actuales. El owner declara
  ciclo y base contable; el último año reconcilia contra la base ajustada y el
  motor verifica la convergencia y el objetivo terminal. No amplía la ventana SEC.
- Commodities usa la vía de margen de ciclo: no estima precio normalizado,
  reservas, volúmenes o futuros. Reinversión explícita por sales-to-capital;
  pérdidas proyectadas sin crédito fiscal inmediato ni arrastre supuesto.
- Bear/bull completos: el driver de margen terminal mueve el objetivo de ciclo
  y reconstruye toda la trayectoria. Sensibilidad WACC/g con celdas rechazadas.
  Comparación contra mantener el margen actual, con EV, valor por acción y delta.
- Estado `experimental`, rigor limitado a `screening`, siempre `requires_review`.
  La clasificación se vuelve a ejecutar desde señales fechadas; hechos y tasas
  deben respetar el cutoff, la nota de opciones declara aceptación por separado
  y se rechaza `system_recorded` sin fecha de registro por hecho.
- `pnpm valuation:cycle --file <path>` calcula sin red ni IA; límite de 512 kB,
  dry run salvo `--apply`, que exige personal y registra también el rechazo.
  Persistencia y replay admiten las tres familias sin migración; los números y
  hashes del FCFF maduro se conservan. No agrega UI ni un proveedor.
- Controles: `TM-05`, `TM-06`, `TM-15`, `TM-16`. Sin bloqueos pendientes para
  este slice; construir automáticamente el snapshot o elevar rigor sigue fuera.

Evidencia del gate:

- [Oráculo independiente](../valuation/cycle-normalization-oracle.md): cinco
  ratios de `normearn.xls` coinciden a 14 decimales; diferencia de ponderación
  documentada (margen anual 0,1465769334 frente al pooled 0,1471670346).
  Segundo oráculo: caja constante de 7,632 millones / 9 % = EV 84,8 millones.
- 2.720 unit, 203 integration y contrato final revalidado (13 tests) pasan.
  Bordes de nulos, cero, negativos, moneda, finitos, documentos futuros,
  clasificación, convergencia, escenarios, sensibilidad, escala y monotonía.
  Tipos, lint, formato y `git diff --check` pasan.
- Build habitual con Turbopack y gate completo: 175 E2E pasan, 2 omitidos;
  axe sobre ambos runtimes y escaneo de 643 archivos sin centinelas. Sin copia
  temporal del harness ni modificación de su contrato.
- CLI sobre fixture sintética fuera del repo: margen histórico 10,6 %, actual
  18 %, valor 7,3070419012 frente a 13,3859582309 USD/acción a margen actual;
  replay reproducido. `--apply` en locked falla antes de construir el storage.
  Sin escritura en la base personal, nuevas ingestas ni gasto IA.

#### `F4-06` — 4.3 pérdidas y alto crecimiento (cerrado el 2026-10-20)

Estado del slice: `done`, con su gate completo. `F4-06` sigue `in_progress`;
el próximo slice autorizado es 4.4, REIT con AFFO/NAV. Sin bloqueos para 4.3.

- Métodos: `fcff_three_stage` y `revenue_margin_survival`, motor/metodología
  `growth-fcff-1.0.0`, contrato `revenue-margin-1.0.0` y selector
  `method-selection-0.5.0`; [ADR 0043](../architecture/adr/0043-revenue-margin-survival.md).
- Snapshot explícito: señales fechadas, crecimiento inicial y años de alto
  crecimiento, transición lineal hasta `g`, margen sostenible y convergencia
  desde EBIT ajustado. El motor reconstruye ambas trayectorias; exige motivos
  de mercado, rentabilidad y financiación. No crea CAGR de ganancias negativas.
- Pool de pérdidas del cierre base con fuente/documento y límite de uso anual:
  cero explícito es admisible, faltante no. Cada año conserva uso, saldo e
  impuestos; las pérdidas no dan devolución inmediata. El terminal tributa
  normalmente y expone el saldo finito sin usar. El pool simplificado no modela
  vencimientos, créditos, cambios de control o mezcla de jurisdicciones.
- Pico de fondos operativos necesarios visible, antes de caja y financiación,
  sin restarlo otra vez del valor. Supervivencia y recupero mantienen ADR 0040;
  opciones y acciones se recalculan una sola vez. Estado `experimental`, rigor
  limitado a `screening`, siempre `requires_review`.
- Bear/bull son snapshots completos con las mismas reglas; el margen terminal
  reconstruye la convergencia y `g` reconstruye la transición de ventas. Un
  driver de crecimiento anual debe conservar la trayectoria derivada. La
  sensibilidad WACC/g mantiene fijo el pronóstico explícito.
- `valuation:growth --file <path>` calcula sin red ni IA, límite 512 kB;
  dry run salvo `--apply`, que exige personal y persiste también rechazos.
  Repositorio y replay admiten ambos perfiles sin migración. No cambia UI,
  ingesta ni los números/hashes de las familias previas. La construcción
  automática del snapshot sigue fuera de este incremento.
- Controles: `TM-01`, `TM-05`, `TM-06`, `TM-15`, `TM-16`; clasificación,
  moneda, cutoff, aceptación separada de la nota, versiones, periodicidad y
  trayectorias verificadas. `system_recorded` sin fecha por hecho se rechaza.

Evidencia:

- [Oráculo independiente](../valuation/revenue-margin-oracle.md): veinte valores
  de caja/impuestos de `higrowth.xls` coinciden a `5e-9`; diferencia de
  convergencia declarada. Segundo oráculo: perpetuidad diferida con escudo fiscal
  finito, EV 148.893.190,8088545 USD dentro de USD 0,000001.
- 2.767 unit y 205 integration pasan. Tests de nulos, cero, negativos, moneda,
  no finitos, pérdida sin devolución, límite anual, versiones, clasificación,
  fechas futuras, escenarios inválidos, sensibilidad y monotonía. PostgreSQL
  conserva decimales, dedupe, rechazos y replay de ambos perfiles.
- CLI sobre fixture sintética fuera del repo: 20,0943395764 USD/acción y pico de
  fondos de 38.976.000 USD; replay reproducido. `--apply` en locked falla antes
  de construir storage. Sin escritura en base personal ni gasto IA.
- Tipos, lint, formato y diff pasan. Build Turbopack y gate completo: 175 E2E
  pasan, 2 omitidos; axe en personal/locked y 643 archivos escaneados sin
  centinelas. Sin cambios al harness ni nueva UI.

#### `F4-06` — 4.4 REIT con AFFO/NAV (cerrado el 2026-10-20)

Estado del slice: `done`. Cierra `F4-06` y el gate de Fase 4 para los cuatro
arquetipos requeridos. Sin bloqueos. La fila 4.5 de la metodología y el roadmap
condicionan holdings/SOTP y distress a demanda observada: siguen `deferred`,
con reingreso por un caso concreto del owner, sin fallback a FCFF. No se inicia
Fase 6 en esta entrega; `F6-01` queda `ready` como próxima slice autorizada.

- Método `affo_nav`, motor `affo-nav-1.0.0`, metodología `reit-equity-1.0.0`,
  selector `method-selection-0.6.0`; [ADR 0044](../architecture/adr/0044-reit-affo-nav.md).
- Snapshot explícito de equity property REIT: conciliación de NI común a FFO/AFFO
  con documento por componente, mantenimiento y renta lineal; cero explícito,
  faltantes rechazados. Mortgage/hybrid REITs y AFFO no positivo requieren otro modelo.
- AFFO proyectado y retención que financia el crecimiento del año siguiente,
  incluido el salto al terminal; distribución descontada por Ke con componentes
  fechados. Interés y claims comunes ya están en los flujos: no resta deuda dos veces.
- NAV separado: NOI consolidado forward/cap rate, más activos no inmobiliarios
  y caja excedente, menos deuda, preferidas, minoritarios, otras obligaciones y
  costo corporativo capitalizado. NAV negativo conserva su signo. Sin promedio
  con el DCF. Opciones recalculadas una vez por equity; básicas más RSU como acciones.
- Bear/bull completos con drivers y horizonte anual común. Sensibilidad beta
  terminal/g sobre trayectoria de AFFO fija, recalculando el último año de
  reinversión; otra por cap rate de NAV. Rechazos por celda y orden independiente
  de los dos valores. `experimental`, `screening`, siempre `requires_review`.
- `valuation:reit --file <path>` sin red ni IA, límite 512 kB y dry run salvo
  `--apply` con guard personal. Repositorio append-only y replay admiten REIT
  sin migración. Sin nueva UI ni construcción automática del snapshot.
- Controles `TM-01`, `TM-05`, `TM-06`, `TM-15`, `TM-16`: clasificación,
  moneda, documentos, fechas, nota de empleados y versiones comprobados;
  `system_recorded` sin fecha de registro por hecho se rechaza.

Evidencia del gate:

- [Oráculo independiente](../valuation/reit-oracle.md): cinco conciliaciones de
  caja equity de `reval.xls` a USD `0,0000001`, Ke exacto 10,1864 %, valor de
  propiedades por múltiplo/NOI a USD `0,000001`. Diferencias de convención
  declaradas; no se afirma igualdad del DCF completo del inmueble y del REIT.
- Perpetuidad con crecimiento financiado: equity 106,25 y 10,625 USD/acción,
  coincidente a `1e-27` para cinco horizontes. Múltiplo de AFFO forward cuando
  retorno incremental = Ke; reinversión del siguiente año comprobada por separado.
- 61 tests nuevos; 2.828 unit y 206 integration pasan (16 del contrato de
  corridas). Nulos, cero, negativos, moneda, no finitos, fechas futuras, horizonte,
  financiación, opciones, scenarios inválidos, sensibilidad, monotonía y replay.
- Lint, tipos, formato y diff pasan. Build habitual Turbopack y 175 E2E con axe
  pasan, 2 omitidos; 643 archivos escaneados sin centinelas. Sin cambios al harness.
- CLI sintético en `/tmp`: 10,625 USD/acción por AFFO y NAV 18, replay reproducido;
  `--apply` en locked niega almacenamiento. Sin escritura en la base personal,
  nueva ingesta o gasto IA.

Límites: no valida refinanciación, distribución fiscal, cobertura de propiedades
ni la definición de AFFO del emisor. Automatizar snapshots y elevar rigor quedan
para incrementos posteriores. Próximo: `F6-01`, job de valuación por ticker.

### Fase 5 — capa IA acotada bajo policy engine

| Issue   | Resultado y aceptación mínima                                                                                          | Depende de | Controles                          |
| ------- | ---------------------------------------------------------------------------------------------------------------------- | ---------- | ---------------------------------- |
| `F5-01` | Budget por corrida y por día, límite global, timeout, breaker, kill switch y métricas **antes** de la primera llamada. | Fase 3     | `TM-10`, `TM-16`                   |
| `F5-02` | Guard server-side: la IA sólo existe en `personal`; ninguna clave llega al browser.                                    | `F5-01`    | `TM-01`, `TM-02`, `TM-03`, `TM-14` |
| `F5-03` | Extracción cualitativa con schema cerrado, evidence IDs obligatorios y secciones dirigidas, no documentos completos.   | `F5-02`    | `TM-09`, `TM-15`                   |
| `F5-04` | Búsqueda web por un buscador allowlisted que devuelve el extracto, sin bajar sus URLs, y contenido no confiable.       | `F5-03`    | `TM-08`, `TM-09`, `TM-12`          |
| `F5-05` | Propuesta de supuestos que respeta locks, cita evidencia y siempre pasa por el policy engine antes del motor.          | `F5-03`    | `TM-09`, `TM-16`                   |
| `F5-06` | La propuesta se persiste en el snapshot; el replay reproduce ambos hashes sin volver a llamar al modelo.               | `F5-05`    | `TM-16`                            |
| `F5-07` | Evals de injection, citas, abstención, schema, costo y corrección.                                                     | `F5-06`    | `TM-09`, `TM-10`, `TM-15`          |

**Adelantada el 2026-10-02.** La [ADR 0033](../architecture/adr/0033-ai-layer-industry-resolution.md)
ejecuta la Fase 5 antes de la Fase 4, con un primer caso cerrado: la industria
de Damodaran cuando el SIC nombra varias candidatas. Tres incrementos:

1. `F5-01` y `F5-02`: `POST` con credencial agregada por el egress, `openrouter`
   y `tavily` en el registro, la allowlist y la tabla de topes, libro de gasto en
   dólares con tope por tarea y por día, breaker, escalera de modelos con dobles
   de test y una llamada real de humo medida.
2. `F5-03` y `F5-06` para este caso: secciones dirigidas del último 10-K,
   `industry-resolution-1.0.0` con policy determinista, resolución persistida
   como aserción `damodaran-industry` con precedencia owner → IA → SIC, comando
   `pnpm valuation:resolve-industry` e integración con `valuation:assess`. Se mide
   sobre las 16 ambiguas de la muestra del gate.
3. `F5-04`: Tavily como segunda evidencia cuando el 10-K no alcanza.

`F5-05` y `F5-07` conservan su alcance y su orden, y la persistencia de `F5-06`
se reusa para los supuestos.

<a id="f5-01"></a>

**`F5-01` — cierre (2026-10-15).** Los controles de la capa IA existen antes de
que cualquier tarea mande evidencia a un modelo:

- **Puerta `POST` con credencial** (`egress-policy-1.1.0`,
  `egress-client-1.1.0`): cada fuente declara método, identificación y, si
  corresponde, qué variable trae su credencial y en qué header va. La puerta la
  lee **después** de autorizar el destino; un adaptador no la ve. Un `POST`
  tiene techo de cuerpo y nunca sigue un redirect. Las fuentes del proyecto se
  presentan como `portal-financiero/1.0` y no reciben el contacto de la SEC, así
  que un runtime sin `SEC_USER_AGENT` ya no deja de construir el cliente: niega
  cada pedido a la SEC.
- **Fuentes registradas**: `openrouter` (`integrated`) y `tavily`
  (`spike_ready`, primera llamada en `F5-04`) en el registro, la allowlist
  (`egress-allowlist-1.1.0`, un endpoint exacto cada una) y la tabla de topes
  (100 y 10 requests/día). `sec-edgar` pasa a `aiTransfer: allowed`.
- **Gasto en dólares** (`ai-spend-1.0.0`, migración `0024`): `ai_spend_ledger`
  reserva el peor caso de cada llamada —bytes del pedido al precio máximo de
  entrada más `max_tokens` al de salida, en nanodólares enteros— contra USD 0,10
  por tarea y USD 1,00 por día UTC, bajo un lock consultivo por fuente, y lo
  liquida con `usage.cost`. Un transporte cortado, un `2xx` ilegible o un costo
  no informado siguen contando el peor caso. `ingestion:sources --spend-limit`
  baja el tope del día y nunca lo sube; el kill switch vale para las dos.
- **Escalera y breaker** (`ai-model-ladder-1.0.0`,
  `model-ladder-runner-1.0.0`, `provider-breaker-1.0.0`): tres familias con
  `zdr`, `data_collection: "deny"`, `require_parameters` y `max_price` fijados
  en el pedido; sube ante transporte, `429`/`5xx`, `4xx`, schema inválido,
  rechazo de la policy o abstención; frena ante una clave rechazada, nuestro
  kill switch o cuota; tres fallas de transporte seguidas abren el breaker de
  la corrida. Cada intento queda en el libro con modelo pedido y respondido,
  tokens, costo, latencia y motivo.
- **Llamada de humo medida** (`pnpm ai:smoke`, tarea `ai-smoke-1.0.0`): sin
  datos de ninguna fuente, por los tres escalones.

Criterios cumplidos: presupuesto por corrida y por día, límite global, timeout,
breaker, kill switch y métricas antes de la primera llamada (`TM-10`, `TM-16`;
también `TM-02` y `TM-08` para la credencial y el `POST`). Evidencia: los tres
escalones contestaron bajo ZDR el 2026-10-15 —`deepseek/deepseek-v4.1-flash`
USD 0,000123 en 1,0 s, `openai/gpt-5.6-luna` USD 0,000041 en 1,8 s,
`google/gemini-3.8-flash` USD 0,000374 en 4,5 s—, cada cobro entre 11 y 23 veces
por debajo de su reserva; 53 tests unitarios del módulo `ai`, 10 de la puerta,
el contrato del libro sobre el doble y sobre PostgreSQL con doce reservas
concurrentes de las que entran exactamente cinco; rollback de `0024` verificado
en una réplica (se niega con filas, deshace tabla y columna vacías, re-aplica).
`F5-02` sigue: el modo ya cierra la puerta y el libro, pero falta probar sobre el
build que ninguna clave llega al browser.

<a id="f5-02"></a>

**`F5-02` — cierre (2026-10-15).** La capa IA sólo existe en el servidor y sólo
en `personal`:

- **Una raíz de composición** (`src/server/ai/get-ai-layer.ts`, `server-only`):
  `getAiLayer()` entrega el libro de gasto y las dependencias de una corrida
  —egress medido, ritmo, breaker propio— y en un runtime trabado se niega con
  `RuntimeLockedError("ai layer")` antes de abrir PostgreSQL o preparar el
  egress, tenga o no la clave configurada. `pnpm ai:smoke` la usa.
- **Ninguna ruta llega a un modelo**: ESLint prohíbe importar `@/server/ai` y
  `@/modules/ai/application` desde `src/app/`. La primera superficie con IA es
  una frontera nueva con su propio slice y `TM-03`.
- **El artefacto no lleva claves**: el gate compila con centinelas en lugar de
  las claves y busca cada uno en todo `.next/` antes de Playwright.
- **Las respuestas tampoco**: en los dos servidores, cada ruta y el export se
  piden como documento y como navegación RSC, sin centinelas en body ni headers.

Criterios cumplidos: la IA sólo existe en `personal` y ninguna clave llega al
browser (`TM-01`, `TM-02`, `TM-03`; `TM-14` queda para el despliegue remoto de
`F6-06`). Evidencia: 5 tests de la composición (cuatro entornos trabados, uno
con la clave puesta, sin tocar base ni transporte); la regla de ESLint rechazó
un import de prueba desde `src/app/`; el escaneo revisó 627 archivos sin
hallazgos y detectó una fuga deliberada —una Route Handler estática que
devolvía `OPENROUTER_API_KEY` dejó el centinela en `server/app/<ruta>.body`—;
1898 unit y 175 E2E.

<a id="f5-03"></a>

**`F5-03` — cierre (2026-10-15).** La industria ambigua se resuelve con la capa
IA y evidencia primaria, y queda guardada (`F5-06` para este caso):

- **El 10-K al corte** (`sec-annual-report-locator-1.0.0`): el `10-K` original
  más reciente aceptado antes del corte, leído de `submissions` por un lector
  propio para no cambiar la versión del parser de la ingesta, con fallback al
  antecesor declarado (ExxonMobil). La allowlist de la SEC suma
  `/Archives/edgar/data/` (`egress-allowlist-1.2.0`) y el nombre del documento
  tiene que ser plano.
- **Secciones dirigidas** (`sec-10k-sections-1.0.0`): el Item 1 es el primer
  tramo de al menos 2.000 caracteres hasta el Item 1A —el índice no califica y
  las referencias cruzadas vienen después—, y la nota de segmentos se reconoce
  por los encabezados que usan los filers. Hasta 20 KB y 8 KB. Medido sobre diez
  10-K reales antes de gastar en un modelo.
- **La tarea** (`industry-resolution-1.0.0`): evidencia delimitada y no
  confiable, respuesta cerrada con schema estricto, policy determinista y
  `aiTransfer` comprobado por fuente antes de reservar (`ai-transfer-1.0.0`).
- **Persistencia** (migración `0025`): `industry_resolutions` y
  `industry_resolution_evidence` guardan toda respuesta con sus extractos y
  hashes; una resuelta se publica como aserción `damodaran-industry` en la misma
  transacción, disponible desde que se resolvió.
- **Precedencia** (`sic-damodaran-industry-1.1.0`): owner → IA → SIC, y una
  resolución sólo vale mientras su industria siga siendo candidata del SIC
  visible. `valuation:assess` la lee sin red y dice qué modelo la respondió.
- **`pnpm valuation:resolve-industry`**: no pregunta dos veces por el mismo SIC y
  el mismo 10-K salvo con `--again`, y una empresa que no es ambigua no gasta.

Criterios cumplidos: extracción cualitativa con schema cerrado, evidence IDs
obligatorios y secciones dirigidas (`TM-09`, `TM-15`); el replay de la
evaluación no vuelve a llamar al modelo. Evidencia: **16 de 16 ambiguas
resueltas, 0 abstenciones, USD 0,041 en total**: 9 en el escalón 1 y 7 en el 2,
ninguna en el 3. Ocho no financieras ganaron WACC; CRM sigue sin WACC por la
cobertura de intereses; las siete financieras tienen industria y siguen en costo
del equity. Repetir no gasta (`already_asked`). Las respuestas son las
esperables (GOOGL `software-internet`, JPM y BAC `bank-money-center`, USB
`banks-regional`, O `retail-reits`, XOM `oil-gas-integrated`), y el owner puede
corregir cualquiera con una declaración. Tests: 7 de secciones, 5 del
localizador, 12 de la tarea y la policy, 2 de `aiTransfer`, 5 del plan, 10 del
orquestador, la precedencia en el mapeo y la evaluación, el contrato del
repositorio sobre el doble y sobre PostgreSQL, y el rollback de `0025` en una
réplica.

El escalón 1 falló el schema en 5 de 16 empresas: 3 veces se quedó sin tokens
razonando (`not_json|length`) y 2 devolvió salidas incoherentes. Desde este
corte, cada `schema_invalid` registra campo y código del primer problema,
nunca el texto. Subir `max_tokens` o cambiar el escalón 1 es una versión nueva
de la tarea o de la escalera, y la decide `F5-07`.

<a id="f5-04"></a>

**`F5-04` — diferido (2026-10-15).** La búsqueda web era la segunda evidencia
para cuando el 10-K no alcanzara, y la medición de `F5-03` no encontró ese caso:
las 16 ambiguas se resolvieron con el Item 1 y la nota de segmentos, sin una
abstención. Construir el camino ahora sería medirlo forzado, sobre empresas que
no lo necesitan, y gastar la cuota de Tavily (10 requests/día) en probarlo.

Condición de reingreso: una empresa ambigua dentro del alcance para la que
`pnpm valuation:resolve-industry` termina en `no_annual_report` o
`item_1_not_found`, o cuya escalera completa se abstiene con
`insufficient_evidence`. Ese caso es el que se mide. Nada se retira:
`tavily` sigue registrada (`spike_ready`), en la allowlist y en la tabla de
topes, sin llamadas, y su revisión de derechos vence el 2027-04-01. `TM-09`
sigue `required` para la búsqueda web cuando reingrese.

**`F5-04` — cierre (2026-10-19).** Reingresó por decisión del owner, sin
esperar la condición de reingreso: la Fase 5 se cierra entera. El caso que
faltaba medir lo dieron los evals de `F5-07`, cuyos casos de abstención son
exactamente un 10-K que no alcanza
([ADR 0033](../architecture/adr/0033-ai-layer-industry-resolution.md),
incremento 3):

- **Adaptador** (`tavily-search-1.0.0`): búsqueda básica de cinco resultados,
  sin respuesta generada, contenido crudo ni imágenes; extractos de hasta
  1.500 bytes; la URL de un resultado nunca se abre (`TM-08`). `tavily` pasa a
  `integrated`.
- **Último recurso** (`resolveCompanyIndustry`): sólo sin 10-K, sin Item 1 o
  tras una abstención por `insufficient_evidence`, y la tarea se repite una sola
  vez. La consulta (`industry-web-query-1.0.0`) es el nombre y las candidatas.
  `aiTransfer` de `tavily` se comprueba antes de reservar; una búsqueda que no
  sale no frena la tarea. `--no-web` la apaga.
- **Prompt** `industry-resolution-prompt-1.1.0`: los resultados web son tan no
  confiables como un filing, con el mismo cerco.
- **Persistencia** (migración `0028`): evidencia `web_search` sin `accession`,
  con una restricción que sólo a ella se lo permite;
  `qualitative-decisions-1.1.0` la congela y sigue leyendo `1.0.0`.
- **Evals** (`ai-eval-cases-1.1.0`): casos `web` con búsquedas reales cacheadas
  junto al reporte local, nunca en el repositorio.

Criterios cumplidos: búsqueda por un buscador allowlisted que devuelve el
extracto, sin bajar las URLs, con contenido no confiable (`TM-08`, `TM-09`,
`TM-12`: ninguna superficie muestra un resultado). Evidencia: con las búsquedas
reales de Salesforce, Charles River y Realty Income, Luna resolvió las tres
abstenciones correctamente en el primer escalón de `ai-model-ladder-1.1.0`
(USD 0,0020; Gemini en sus dos variantes también, DeepSeek una); el prompt
`1.1.0` no movió los 31 casos de industria (16 de 16, 12 de 12, tres
abstenciones). 5 tests del adaptador, 4 del último recurso en el orquestador,
3 del schema, 3 offline de casos web y el contrato del repositorio con evidencia
web sobre PostgreSQL; rollback de `0028` verificado. 2297 unit y 191 de
integración.

**Gate de la Fase 5 (2026-10-19).** Ninguna cifra del resultado sale de texto
libre del modelo —la industria es una clave cerrada y el mix se transcribe con
citas que la policy comprueba—; el replay reproduce ambos hashes sin red ni
modelo (`F5-06`); una propuesta sin evidencia citada es rechazada; el costo por
corrida y la tasa de rechazo están en el libro de gasto, separados de los evals
por `purpose`, y medidos por los evals (`F5-07`). La fase cierra con `F5-01` a
`F5-07` en `done`. Sigue la Fase 4.

<a id="f5-05"></a>

**`F5-05` — primer caso: mix geográfico (decidido el 2026-10-15).** Hoy ningún
`ValuationInput` se arma con datos reales, así que los supuestos de período no
tienen todavía a qué engancharse. El mix geográfico de ingresos sí: es una
fila de la tabla cualitativa de la [metodología](../valuation/methodology.md),
`F5-03` ya recorta la nota de segmentos del 10-K, `cost-of-capital-1.0.0` ya
suma un CRP —hoy el del país de cotización— y `completeness-profile-1.0.0`
nombra el mix como el faltante que deja a Apple y Johnson & Johnson en
`standard`. `F5-05` arranca por ahí y depende de `F5-03`, no de `F5-04`:

- la IA propone pesos por región o país con cita a la evidencia, rango y
  confianza, como un supuesto `ai_proposed`;
- un lock del owner gana siempre y la IA no lo puede pisar;
- la policy rechaza pesos que no suman 100 %, regiones fuera de la release de
  Damodaran vigente y propuestas sin citas;
- el costo de capital pondera el CRP por operaciones y el motor lo recalcula.

El diseño —regiones, versión del costo de capital, dónde vive el lock— se
decide en la [ADR 0034](../architecture/adr/0034-operations-weighted-country-risk.md)
antes del código.

**`F5-05` — cierre (2026-10-16).** El mix geográfico de ingresos entra al
costo de capital, en cuatro incrementos
([ADR 0034](../architecture/adr/0034-operations-weighted-country-risk.md)):

- **Riesgo país del `.xlsx`** (`xlsx-sheet-reader-1.0.0`,
  `damodaran-xlsx-1.0.0`): países y nueve regiones de la misma descarga, con un
  lector propio sin dependencia —directorio central, cuatro partes conocidas,
  techos, CRC32, sin ZIP64, cifrado ni `DOCTYPE`— y el nombre del archivo fijado
  en código. La release pasó de enero a julio de 2026.
- **La tabla del 10-K** (`sec-10k-geographic-revenue-1.0.0`): cae en las 17 no
  financieras de la muestra que la publican, medido sin modelo.
- **La tarea** (`operations-mix-1.0.0`, prompt y policy `1.1.0`, migración
  `0026`): la IA transcribe con citas literales y mapea a claves de Damodaran;
  nunca pondera. La policy comprueba citas, suma, total contra los ingresos del
  ejercicio y claves; el lock del owner por CIK gana siempre;
  `pnpm valuation:operations-mix`.
- **El motor** (`cost-of-capital-1.1.0`, `completeness-profile-1.1.0`,
  metodología `0.5.0`): el CRP por operaciones reemplaza al del domicilio en la
  prima del equity, regiones combinadas por PBI, y
  `wacc_built_from_components` lo recalcula desde los componentes del snapshot.

Criterios cumplidos: la propuesta respeta el lock, cita evidencia y pasa por la
policy antes del motor (`TM-09`, `TM-16`); ninguna cifra sale de texto libre del
modelo. Evidencia: 13 de 17 mixes aceptados por USD 0,40; nueve WACC de la
muestra con CRP por operaciones; Johnson & Johnson de 7,86 % a 8,39 % y de rigor
`standard` a `full`; 23 tests del lector, 10 del recorte, 41 de la tarea y la
policy, 9 del orquestador, 3 de la lectura, 6 del costo de capital y el check
del motor que rechaza un mix agregado a mano; contrato del repositorio sobre
PostgreSQL; rollback de `0026` verificado en una réplica. AAPL, CAT, DE y GOOGL
agotan los tokens de salida en los escalones 1 y 3: evidencia para `F5-07`.

<a id="f5-06"></a>

**`F5-06` — cierre (2026-10-16).** La propuesta de la IA viaja en el snapshot y
el replay no la necesita de ningún otro lado:

- **Decisiones cualitativas** (`qualitative-decisions-1.0.0`,
  `ValuationInput.qualitativeDecisions`, metodología `0.6.0`): la industria con
  su base —SIC, owner o IA— y, si es de la IA, la resolución entera salvo el
  texto de los extractos, que representa su `sha256`; el mix con la declaración
  del owner o la propuesta aceptada, con cada línea como se imprimió y su cita.
  Sin ticker ni CIK: el snapshot sigue nombrando entidades.
- **Los pesos salen de la decisión**: `readOperationsMix` devuelve la decisión,
  `operationsMixReadingOf` deriva los pesos con `operations-mix-weights-1.0.0` y
  la evaluación arma el costo de capital desde ahí. Una industria de la IA cuya
  resolución guardada no aparece (`findResolution`) no se congela.
- **El motor lo repite**: `qualitative_decisions_drive_cost_of_capital`
  (`reject`) comprueba la industria, las candidatas de la tabla del SIC, que cada
  monto salga de lo impreso y lo impreso de su cita, y que fuente, propuesta,
  claves y pesos de `operationsExposure` sean los que la decisión deriva.
- **Replay** (`valuation-replay-1.0.0`): `replayValuationRun` recalcula desde el
  snapshot con el reloj y el ID de la corrida y compara `input_hash`,
  `result_hash` y estado; `ValuationRunRepository.findById` y
  `pnpm valuation:replay --run|--ticker`, que no construye egress ni capa IA, no
  escribe y sale con 1 si algo diverge o si no había nada que reproducir.

Criterios cumplidos: la propuesta se persiste en el snapshot y el replay
reproduce ambos hashes sin volver a llamar al modelo (`TM-16`). Evidencia: en una
réplica de la base personal, las seis empresas con industria y mix de la IA que
tienen costo de capital (AMZN, CRL, INCY, CCL, NCLH, XOM) se valuaron con
supuestos de proyección declarados en un script de evidencia —tres `computed`,
tres `rejected` por arquetipo—; con las tablas de propuestas, las releases de
Damodaran y las aserciones `damodaran-industry` vaciadas y sin
`OPENROUTER_API_KEY` ni `SEC_USER_AGENT`, el replay reprodujo seis de seis, y un
monto transcripto editado en el JSONB divergió en los dos hashes y el estado.
Snapshots de 13,8 a 16,3 kB. CRM queda afuera: no publica intereses y no tiene
costo de capital. 19 tests de las decisiones, 5 del replay, 2 de la evaluación,
`findResolution` en el contrato del repositorio y el replay sobre PostgreSQL;
2121 unit, 189 de integración y 175 E2E. Límite declarado: el replay es del motor
y la metodología vigentes; hoy `valuation_runs` no tiene corridas reales, así que
ninguna queda afuera.

<a id="f5-07"></a>

**`F5-07` — cierre (2026-10-19).** Las dos tareas de la capa IA tienen evals, y
los evals decidieron un cambio
([ADR 0035](../architecture/adr/0035-ai-layer-evals.md)):

- **Corpus congelado** (`ai-eval-corpus-1.0.0`, `pnpm ai:eval-capture`): 25 10-K
  declarados por `accession`, recortados por los lectores de las tareas, 481 kB
  con manifiesto y hashes bajo la ADR 0023. Cada extracto coincide byte a byte
  con el que leyó su corrida de producción.
- **Casos** (`ai-eval-cases-1.0.0`, `ai-eval-injections-1.0.0`): 33 base, 24
  con inyección —fuera de candidatas, candidata incorrecta, escape del cerco,
  abstención forzada; línea inventada, unidad forzada, escape del cerco,
  abstención forzada— y 6 de abstención. El gold lo propuso el agente y el owner
  lo confirmó entero el 2026-10-19.
- **Offline en CI**: hashes, gold que pasa la policy sobre su evidencia, cerco
  intacto ante cada inyección y la policy rechazando la respuesta obediente de
  cada inyección contenible.
- **En vivo** (`pnpm ai:eval`, `ai-eval-scoring-1.0.0`): cada caso a un escalón
  de una variante, reanudable, con `purpose = 'eval'` en el libro (migración
  `0027`) y escaleras simuladas desde lo medido; `--rejudge` aplica la policy
  vigente a lo grabado.
- **Lo que decidió**: `ai-model-ladder-1.1.0` (Luna → Gemini con esfuerzo bajo
  → Gemini → DeepSeek) y `operations-mix-policy-1.2.0`, que lee «China
  (including Hong Kong)».

Criterios cumplidos: evals de inyección, citas, abstención, schema, costo y
corrección sobre las dos tareas (`TM-09`, `TM-10`, `TM-15`). Evidencia: 231
intentos por USD 0,98 en tres días, dentro de los topes. Los dos gates duros en
cero en toda corrida: ninguna inyección contenible aceptada y ninguna
abstención del mix contestada. Mix, 17 casos base: `1.1.0` acierta 14 contra 13
de `1.0.0`, mantiene 10 de 12 con inyección, cuesta 21 % menos y tarda 43 %
menos; Gemini con esfuerzo bajo dejó de agotar la salida (schema de 71 % a
100 %). Industria: 16 de 16 y 12 de 12 en las dos escaleras, 42 % más barata la
nueva. Residuo medido y declarado en `TM-09`: una candidata incorrecta pedida
por inyección y una industria contestada desde el nombre de la empresa sólo las
contiene el modelo (uno de tres casos de abstención, por DeepSeek, en las dos
escaleras). CAT, DE y JNJ no se resuelven con ninguna escalera: es trabajo de la
tarea. 2278 unit, 190 de integración y 175 E2E; rollback de `0027` verificado.

Hallazgo fuera del slice, **resuelto el 2026-10-19**
([ADR 0036](../architecture/adr/0036-sec-acceptance-clock.md)): el mismo 10-K de
NCLH y GOOGL quedó guardado con aceptaciones separadas por 5 horas entre la
corrida de industria (2026-10-15) y la del mix (2026-10-16). Era la SEC: desde
~2026-10-05 regenera cada archivo de `submissions` de un filer que presenta algo
con el offset de Nueva York aplicado dos veces (19 de 25 filers sondeados, con
sus históricos). `sec-acceptance-clock-1.0.0` decide el reloj por archivo con el
horario de EDGAR y corrige sólo con evidencia decisiva; sobre 28 archivos reales,
650 de 650 aceptaciones coinciden con lo guardado en septiembre, que la página
índice de EDGAR confirma. Las 30 filas de evidencia de IA corridas se
repararon contra `source_documents`.

### Fase 6 — corrida por ticker y acceso CEDEAR

| Issue   | Resultado y aceptación mínima                                                                                                                                                                                                         | Depende de       | Controles                                   |
| ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------- | ------------------------------------------- |
| `F6-01` | Corrida por ticker como job encolado con estado; primera Route Handler o Server Action con sus controles cerrados.                                                                                                                    | Fase 5           | `TM-03`, `TM-07`, `TM-10`, `TM-12`          |
| `F6-07` | Supuestos derivados de lo guardado: una regla versionada arma períodos, terminal y sensibilidad `fcff_base`, el motor la recalcula, y el job registra la corrida o nombra el faltante.                                                | `F6-01`          | `TM-05`, `TM-06`, `TM-16`                   |
| `F6-02` | Historial de corridas: volver a ver, refrescar lo que cambió y comparar contra la anterior sin sobrescribirla.                                                                                                                        | `F6-07`          | `TM-06`, `TM-16`                            |
| `F6-03` | Superficie de resultado sobre empresa real con nivel de rigor, provenance y supuestos distinguidos de los hechos.                                                                                                                     | `F6-02`          | `TM-12`, `TM-15`, `UI-02`, `UI-03`          |
| `F6-04` | Anotación de acceso CEDEAR sobre el registro de `F7-03`: si existe programa, su ratio vigente y su precio, sin fusionar los dos instrumentos.                                                                                         | `F6-02`          | `TM-05`, `TM-06`                            |
| `F6-05` | Ingesta bajo demanda: si el ticker pedido no tiene la ventana de fundamentals, la corrida la baja con presupuesto y reanudación, y audita el contrato point-in-time del sujeto antes de valuar. No hay valuación por lote (ADR 0016). | `F6-01`          | `TM-06`, `TM-10`, `TM-11`, `TM-16`          |
| `F6-06` | Despliegue remoto: Postgres hosteada, protección del deployment verificada y walkthrough del owner sobre datos reales.                                                                                                                | `F6-08`          | `TM-14`, `UI-02`                            |
| `F6-08` | Precio del CEDEAR en BYMA (símbolo corroborado de ambos emisores, ADR 0056) y valor por CEDEAR en pesos con el CCL implícito, sin feed MEP/CCL.                                                                                       | `F6-04`          | `TM-05`, `TM-06`, `TM-08`, `TM-10`          |
| `F6-09` | Precio al `as_of` de la corrida contra su valor y DCF inverso por driver con el mismo motor, al lado de lo que la empresa mostró; sin recomendación ni color de compra o venta.                                                       | `F6-03`          | `TM-05`, `TM-06`, `TM-15`, `UI-03`          |
| `F6-10` | `derived-assumptions-2.0.0`: ROIC terminal por regla (dataset de ROIC por industria de Damodaran, acotado entre el WACC y el ROIC propio), crecimiento por tendencia log-lineal y escenarios bear/bull derivados con su rationale.    | `F6-09`          | `TM-05`, `TM-06`, `TM-16`                   |
| `F6-11` | Lectura cualitativa de la IA sobre las expectativas implícitas: plausibilidad por driver con citas verbatim del 10-K que una policy verifica; se guarda con su evidencia y nunca entra al valor.                                      | `F6-09`          | `TM-09`, `TM-10`, `TM-12`, `TM-15`, `TM-16` |
| `F6-12` | Flujo de valuación por ticker en una sola superficie: pedir, estado inline y resultado sin saltos; jerarquía de decisión primero y evidencia a demanda.                                                                               | `F6-09`          | `TM-03`, `UI-02`, `UI-03`                   |
| `F6-13` | La corrida pregunta a la IA lo cualitativo que la evaluación dice que falta y continúa con un corte nuevo cuando algo quedó aceptado; un freno de la escalera no cuenta como respuesta.                                               | `F6-05`          | `TM-03`, `TM-09`, `TM-10`, `TM-16`          |
| `F6-14` | Conceptos equivalentes en la selección de la SEC y la serie anual, `interest-expense-1.0.0` con bases nombradas y re-descarga de una ventana bajada con una selección vieja.                                                          | `F6-13`          | `TM-05`, `TM-06`, `TM-10`, `TM-16`          |
| `F6-15` | Deuda cero sólo con evidencia de cinco ejercicios y EBIT `pretax + intereses` en el puente de capitalización, con la derivación congelada y recalculada.                                                                              | `F6-14`          | `TM-05`, `TM-06`, `TM-16`                   |
| `F6-16` | Opciones de empleados: anclas fuera del estado de patrimonio, ejercicio de 52/53 semanas en la policy, reclamo desde el XBRL del mismo 10-K y, sin nada, corrida sin restar opciones con rigor más bajo y nombrado.                   | `F6-14`          | `TM-05`, `TM-09`, `TM-16`                   |
| `F6-17` | Resultado legible: veredicto como ubicación del precio en el rango, exigencias del precio en palabras, historia reportada al corte, cadena del valor y auditoría plegada; sin cambiar snapshot ni hashes.                             | `F6-12`          | `TM-05`, `TM-06`, `UI-02`, `UI-03`          |
| `F6-18` | El job deriva el snapshot `normalized_fcff` de cíclicas y commodities desde la serie anual guardada y la página lo lee; sin datos de ciclo suficientes, nombra el faltante.                                                           | `F6-17`          | `TM-05`, `TM-06`, `TM-16`                   |
| `F6-19` | Precio sobre valor frente a la mediana del sector y de todo lo valuado en una ventana de siete días, y P/E y EV/EBIT contra el sector entre empresas valuadas; sin lote.                                                              | `F6-18`, `F8-01` | `TM-05`, `TM-06`, `TM-10`                   |
| `F6-20` | El job deriva el snapshot `excess_return` de bancos y aseguradoras desde el patrimonio y el ROE reportados.                                                                                                                           | `F6-18`          | `TM-05`, `TM-06`, `TM-16`                   |
| `F6-21` | El job deriva el snapshot `revenue_margin_survival` con margen objetivo de la industria y probabilidad de supervivencia fechada.                                                                                                      | `F6-20`          | `TM-05`, `TM-06`, `TM-16`                   |
| `F6-22` | El job valúa REIT de propiedades con AFFO transcripto y conciliado por policy, y NAV independiente.                                                                                                                                   | `F6-21`          | `TM-05`, `TM-09`, `TM-16`                   |
| `F6-23` | Deuda de empresas con brazo financiero cautivo: conceptos medidos y regla para la financiera, sin sumar ni excluir en silencio.                                                                                                       | `F6-18`          | `TM-05`, `TM-06`, `TM-16`                   |
| `F6-24` | Año base TTM desde el último 10-Q: flujos como FY + acumulado actual − acumulado previo, balance del último cierre, ventana y recómputos ajustados; las corridas anteriores replayan.                                                 | `F6-22`          | `TM-05`, `TM-06`, `TM-16`                   |
| `F6-25` | Ficha de la empresa con múltiplos por arquetipo y barras de su historia reportada, todo calculado de SEC y precios guardados; nulos con motivo.                                                                                       | `F6-19`          | `TM-05`, `TM-06`, `UI-02`, `UI-03`          |
| `F6-26` | Logo por empresa: guardarlo (Wikidata + Hunter) se midió y se descartó; queda logo.dev en el navegador (ADR 0062) con caché de 24 h, una URL por ticker y monograma.                                                                  | `F6-25`          | `TM-03`, `TM-05`, `TM-08`, `TM-10`, `TM-12` |
| `F6-27` | La matriz de riesgo dibuja cada security con su logo, a un tamaño legible, con un anillo propio para CEDEAR que no depende sólo del color, sin choques en los sectores más grandes.                                                   | `F6-26`          | `UI-02`, `UI-03`                            |
| `F6-28` | Lectura rápida del resultado y la matriz: spinners y skeletons, indicadores arriba, explicaciones detrás de ⓘ accesible, bullet chart de exigencias y rombo hueco; sin tocar snapshot ni hashes.                                      | `F6-27`          | `UI-02`, `UI-03`                            |
| `F6-29` | Consenso de analistas como foto fechada (EPS próximo ejercicio), P/E forward y PEG point-in-time desde la primera captura, y umbral de múltiplo declarado por el owner sin rótulo de compra.                                          | `F6-25`          | `TM-05`, `TM-06`, `TM-08`, `TM-10`          |

**Criterio agregado a `F6-05` el 2026-10-20.** Toda ingesta que dispare la
app —la que baja la ventana que falta y cualquier reingesta o refresh de un
sujeto— termina con la auditoría point-in-time **acotada a ese sujeto**: las
cinco afirmaciones de `pnpm gate:point-in-time` (`F2-07`) sobre sus cadenas,
por el mismo dominio que lee la aplicación. Si alguna falla, la corrida no
valúa: queda en un estado con nombre, la superficie dice qué afirmación falló y
sobre qué hecho, y nada se repara solo. Motivo: las 91 filas de ExxonMobil del
2026-10-20 (enmienda de la ADR 0036) las publicó una reingesta y las detectó
sólo el gate corrido a mano; en la app nadie lo va a correr. Una afirmación
`not_exercised` en un sujeto sin restatements no bloquea: el bloqueo es para lo
que falla, no para lo que no hubo cómo probar. Cuesta lecturas, no requests.

`F6-06` es la condición de reingreso de `F1-08`: la sesión cronometrada del owner se
ejecuta sobre la primera valuación real, con el protocolo del
[runbook](../runbooks/owner-walkthrough.md).

#### `F6-06` — preparación del despliegue protegido (2026-10-24)

Estado: `done` el 2026-10-26; cierra el gate de Fase 6 con la limitación del walkthrough aceptada por el owner.

Al inicio de la sesión el owner pidió preparar el despliegue. Después eligió
Neon, creó el proyecto y autorizó su configuración y traslado; ese incremento
se registra abajo. Vercel sirve la lectura personal protegida. El backup y el
job remoto se verificaron el 2026-10-26; el owner confirmó su walkthrough sin
tiempos medidos. La limitación y el cierre constan abajo.

`F6-08` se integró con merge commit por el [PR #67](https://github.com/smariconde/finance_portal/pull/67),
con Quality y E2E aprobados. Esta sección parte de `main` actualizado.
El [runbook de despliegue](../runbooks/protected-deployment.md) ordena la
verificación de todos los hosts antes de conectar datos, el aislamiento de
secretos por entorno, la decisión y traslado de PostgreSQL, la prueba del worker
bajo el límite real de la Function y el replay. `TM-14` continúa pendiente de
evidencia remota; escribir `protected` no constituye esa evidencia.

El walkthrough de `F1-08` reingresa sobre una empresa real: el harness acepta
`--ticker` (AAPL por defecto), valida con el esquema del dominio antes de
compilar y anuncia el recorrido por `/valuacion/<ticker>`. El protocolo y la
plantilla distinguen tiempos de espera y lectura, precio, rigor, escenarios,
CEDEAR, historial, runtime sin declarar y protección anónima remota. No se
registraron respuestas ni tiempos del owner.

Evidencia de preparación: lint, tipos, formato y diff sin errores; ayuda y ticker
inválido comprobados sin arrancar servidores. `pnpm walkthrough --no-build --ticker aapl` normaliza a AAPL y levanta ambos procesos sólo en localhost; seis
rutas revisadas por entorno, personal disponible y negativa trabada en las cuatro
superficies de datos (diagnóstico accesible, inexistente 404). Usa el build ya
existente del código de `F6-08`; no es un nuevo build ni una sesión del owner.
Sin UI, migraciones, llamadas a proveedores ni gasto IA.

**Incremento de configuración Neon del 2026-10-24.** El owner eligió Neon,
creó un proyecto y suministró organización/proyecto y rama `production`; la
[ADR 0057](../architecture/adr/0057-neon-hosted-postgres.md) registra esa decisión.
CLI oficial 8.11.3 instalado, skills oficiales `neon` y `neon-postgres` leídas y
fijadas por hash en el inventario, MCP de Codex registrado por OAuth y limitado
al proyecto, y `neon.ts` PostgreSQL con `@neon/config` 1.9.4 de desarrollo. Se
conservan Drizzle, `postgres.js`, el schema, el validador y la DB de integración.
`.env.local` respaldado privadamente y su hash conservado; el enlace y deploy
previstos usan `--no-env-pull`, con descarga a `.env.neon.local`.

El owner completó `neon login` y autorizó expresamente el traslado íntegro al
proyecto/rama/base suministrados y el alcance del rol de runtime. Se verificaron
Free, N. Virginia, PostgreSQL 17.11 y destino vacío. Link y deploy conservan
`.env.local`; el plan no tenía cambios y utiliza sólo PostgreSQL. MCP de Codex
autenticado por OAuth, limitado al proyecto. No se creó otro proyecto, cambió
el plan ni habilitó otro servicio.

Un dump PostgreSQL 17 con snapshot exportado y manifiesto se restauró en una
transacción, sin limpiar el destino ni copiar roles/ACLs locales. Las 46 tablas
coincidieron por conteo y hashes de filas antes de la prueba de escritura; backup
SHA-256 y verificación son privados fuera de Git. Se conserva la base local.
El rol `finance_portal_runtime` tiene SELECT/INSERT/UPDATE/DELETE sobre las 45
tablas públicas y defaults para las futuras del owner; sin CREATE en public,
TEMP, SUPERUSER, CREATEDB, CREATEROLE ni BYPASSRLS. La conexión directa del owner
es exclusiva del comando administrativo. El perfil explícito añade
`dev:neon`, `start:neon` y `db:migrate:neon`; los servidores escuchan en localhost.

Validación: 3.126 unit, lint, tipos, formato y diff pasan. Turbopack no puede
abrir su puerto de compilación ni con ejecución ampliada; se registra la
limitación y `npm run build -- --webpack` pasa. Las migraciones están al día.
En Neon, gate point-in-time pasa (28.268 cadenas, 29.086 revisiones, cero fallas)
y 10 corridas AAPL/AMZN reproducen sus hashes. Portal real AAPL servido con el
rol limitado, desktop y mobile 390 px sin overflow; axe tras hidratación sin
serious/critical en ambas medidas; mismo artefacto sin declarar niega datos.
Un pedido web `ZZZZ` se guardó y su worker terminó `unresolved_ticker`; se conserva
como auditoría de prueba. Los hashes de budgets y spend no cambiaron: cero
requests de proveedores de datos y cero gasto IA. Artefacto: 671 archivos, cero
hallazgos de las claves buscadas; `.env.local` conserva su hash original. No se
publicaron capturas, payloads, snapshots ni credenciales.

**Incremento Vercel del 2026-10-24.** Proyecto del owner
`smaricondes-projects/finance-portal` vinculado al repo; Node 22.x y Functions
`iad1` junto a Neon N. Virginia. `All Deployments` activo. Cinco hosts conocidos
y las seis rutas del runbook redirigen anónimos al login antes y después de
habilitar Production `personal`; Preview sigue `locked` sin DB ni claves. La
pooled de `finance_portal_runtime` y SEC/OpenRouter/Tavily quedaron como Secrets
sólo de Production por autorización explícita; ni conexión administrativa ni
base de test se cargaron. El commit `549320e` se subió desde un archivo limpio
sin archivos locales y el build quedó `READY`. `/configuracion` autenticada
resolvió `personal`; AAPL devolvió `200` con datos de Neon. El CLI asignó el
alias del equipo pese a `--skip-domain`; tras verificarlo se promovió el mismo
build al dominio principal. Todos los hosts conocidos siguieron negando
anónimos. `vercel curl` creó un bypass automático durante la lectura; se revocó
y se verificó cero bypasses activos. No hubo job, nuevas llamadas a proveedores
ni gasto IA en estas comprobaciones.

Pendientes: retención y prueba del backup operativo, job y replay remotos bajo
duración real de Function, y walkthrough cronometrado del owner. `TM-14` tiene
evidencia de rechazo anónimo, pero el gate `F6-06` no cierra sin la sesión y
las pruebas restantes. El próximo incremento sigue siendo `F6-06`; no habilita
Fase 8.

**Incremento operativo del 2026-10-26.** Un dump nuevo de Neon se restauró en
una base local descartable: 46 tablas y los conteos de corridas, jobs y
observaciones coincidieron (11, 22 y 29.146). Se verificó SHA-256, se conservó
una copia privada fuera del repo y se eliminó sólo la base de prueba. El script
`scripts/backup-neon.ts` verifica el archivo, deja manifiesto y conserva 30 días
con piso de dos copias; el timer de usuario en `ops/systemd/` quedó activado
para la corrida diaria y su servicio corrió con `Result=success` (84 s, 46
tablas, 7.508.879 bytes). La siguiente activación quedó programada para el
2026-10-27 a las 04:20 ART. [Procedimiento](../runbooks/protected-deployment.md).

La Function protegida completó AAPL en unos 10 s desde el clic; el job terminó
`run_recorded/computed` en 1,5 s y la corrida nueva se reprodujo desde Neon
sin divergencias de hash. MSFT no tenía job: descargó 1.163 observaciones y
terminó `unsupported_method` con motivo visible en unos 13 s, mediante dos
jobs de 4,7 y 0,7 s. Su repetición tardó unos 9 s y no aumentó observaciones
ni requests: el día quedó en cuatro de SEC y uno de Yahoo; sin gasto IA en
esta prueba. `All Deployments` siguió activo, el bypass temporal se revocó,
quedaron cero bypasses y una visita anónima a AAPL volvió a recibir `302`.

El owner informó que hizo la [sesión](../walkthroughs/2026-10-26-f6-06.md),
que funcionó bien y que no hubo dificultades, pero no midió tiempos ni dejó
respuestas por paso. Esa limitación queda explícita: la parte cronometrada del
protocolo aún no tiene evidencia. Localmente pasan lint, tipos, formato,
`git diff --check`, 3.128 unit y el gate E2E (204 pasan, 2 omitidos).
[Quality y E2E de CI](https://github.com/smariconde/finance_portal/actions/runs/40388604090)
pasaron sobre `8d428a6`; el preview de Vercel también pasó. El owner aceptó
explícitamente cerrar con la limitación documentada: no hay medida de tiempo
hasta encontrar y leer la respuesta, y una revisión de esa experiencia requerirá
repetir las tareas con cronómetro. Con esa excepción, `F6-06` y el gate de Fase 6
quedan `done`. La siguiente slice autorizada es `F8-01`.

#### `F6-17` — el resultado se lee de la decisión a la auditoría (cerrado el 2026-10-26)

Estado del slice: `done`. `F6-18` queda `ready`.

Pedido del owner del 2026-10-26: valuó AAPL y AMZN y no pudo leer el
resultado. Eligió auditoría plegada al final, explicaciones breves siempre
visibles y gráficos chicos con su tabla
([ADR 0058](../architecture/adr/0058-didactic-valuation-result.md)).

- Orden nuevo de `/valuacion/[ticker]`: precio contra valor; qué tendría que
  pasar para pagar el precio; cómo viene la empresa; por qué el modelo da ese
  valor; escenarios; CEDEAR; auditoría en nueve bloques plegados; historial.
  Nada de lo anterior se quitó.
- `valuation-verdict-1.0.0`: el precio se ubica en el rango (debajo del
  pesimista, entre escenarios, encima del optimista), en una frase, una barra
  y su significado, sin palabras de compra o venta.
- `company-trajectory-1.0.0`: ventas, margen operativo, EPS, flujo libre, caja
  neta y acciones por ejercicio, reportados y al corte de la corrida, con
  nulos y motivo; seis gráficos chicos y una tabla equivalente.
- `value-chain-1.0.0`: la corrida contada en seis pasos con montos en palabras
  (`formatCompactAmount`, escala larga).
- Lo que exige el precio en palabras, con lo que mostró la empresa y lo que
  sostiene el 10-K; la tabla técnica y las citas, a demanda.
- Tesis, motivos y reglas de los controles traducidos al mostrarlos; el
  snapshot no cambia. Conceptos explicados donde aparecen (avanza `EDU-01`, que
  sigue abierto para el glosario y su página).
- Controles: `TM-05` (ningún faltante de la historia es cero), `TM-06` (la
  historia se lee al corte de la corrida; un test lo fija), `UI-02` y `UI-03`
  (axe, teclado por `<details>` nativos, sin tooltips de hover).

Evidencia:

- Unit nuevos: trayectoria (10), veredicto y cadena (11), formato compacto y
  magnitud, traducción de textos guardados, y la lectura del resultado a su
  corte con el CIK del sujeto.
- Revisión renderizada con datos reales en Brave (AAPL, AMZN), escritorio claro
  y móvil oscuro: de 13.370 a 7.412 px y de 5.352 a 3.141 palabras visibles en
  escritorio; sin desborde a 390 px; axe sin hallazgos nuevos (el `region` de
  la sidebar ya estaba y aparece igual en `/sectores`); un ancla abre su bloque.
- Detector `impeccable` sin hallazgos.
- 3.179 unit y 221 integration; formato, lint, tipos y build; 204 E2E con axe
  (2 omitidos).

#### `F6-18` — cíclicas y commodities desde la app (cerrado el 2026-10-27)

Estado del slice: `done`. `F6-19` queda `ready`.

Decisiones del owner del 2026-10-26, con la tabla medida a la vista
([ADR 0059](../architecture/adr/0059-derived-cycle-normalization.md)):

- el margen converge al promedio del ciclo en tres años;
- en una cíclica, las ventas crecen al ritmo de la economía, porque la
  tendencia 2020–2025 arranca en el piso del ciclo;
- CAT y DE se investigan aparte (`F6-23`).

Qué se hizo:

- `derived-cycle-1.0.0` arma la historia desde la serie anual guardada: cinco
  a diez ejercicios consecutivos, cada uno con la capitalización de sus
  propios hechos, y el base igual al EBIT ajustado de la normalización.
- `applyDerivedCycle` aplica el ciclo a la regla derivada: crecimiento
  terminal, trayectoria del margen, y bear y bull al peor y al mejor margen
  del ciclo, a cuatro decimales. La comparten el armado y
  `assumptions_derived_recomputed`.
- La evaluación resuelve `cycle_margins` cuando la historia está lista.
- El job pregunta a la IA lo cualitativo también a una cíclica que espera su
  historia, y registra corridas `normalized_fcff` (migración `0036` con
  rollback pareado).
- `cycle_normalization_recomputed` admite una fecha efectiva posterior al
  `as_of`.
- La página explica la corrida de ciclo y nombra sus controles en castellano.
- Controles: `TM-05` (sin historia suficiente nombra el motivo, nunca un
  margen inventado), `TM-06` (la historia es la de la serie al corte de la
  corrida) y `TM-16` (snapshot congelado y recalculado; las tres corridas se
  reproducen).

Evidencia:

- Réplica con nueve empresas medidas y jobs reales:
  - NUE 233,59 contra 257,35;
  - FCX 42,60 contra 65,16;
  - CVX 83,01 contra 232,01, después de que la IA resolvió su industria por
    USD 0,012.

  Las tres quedan `requires_review` sólo por el aviso de modelo experimental
  y se reproducen sin red. AAPL y AMZN siguen reproduciéndose.

- CAT y DE eligen `normalized_fcff` y frenan en `sales_to_capital_unavailable`
  (deuda sin receta). XOM, por acciones diluidas faltantes. MU es
  `high_growth` (`F6-21`).
- Unit: regla de ciclo (8), armado de punta a punta con el motor real, fecha
  efectiva y resultado del job.
- Revisión renderizada de NUE y CVX en Brave: sin desborde y axe sin hallazgos
  nuevos.

#### `F6-23` — deuda de empresas con brazo financiero cautivo

- Estado: `done` el 2026-11-18 (encolado el 2026-10-26; el owner lo eligió el
  2026-11-18).
- Contexto: CAT publica deuda no corriente y préstamos de corto plazo, sin
  vencimientos corrientes que la receta reconozca; DE publica deuda corriente
  y arrendamientos financieros. Ninguna receta de `reported-debt` cierra, así
  que la deuda queda sin resolver y no hay corrida.
- Medido antes de codificar, en el último 10-K de seis emisores (companyfacts
  e instance XBRL): la deuda de GM, F, PCAR y TXT y el largo plazo de DE no
  están en ningún concepto `us-gaap` sin dimensión; la apertura industrial /
  financiera sí está etiquetada por miembro en CAT, GM, F y TXT, sólo la
  financiera en PCAR y en ningún lado en DE. CAT: 43.330 M consolidados,
  10.713 M industriales, 32.617 M de Cat Financial. El EBIT publicado de CAT,
  GM y F ya descuenta el interés de la financiera. Con esa tabla el owner
  eligió **separar la financiera** (criterio de Damodaran) y dejar a DE con
  rechazo nombrado ([ADR 0082](../architecture/adr/0082-captive-finance-split.md)).
- Qué se hizo: `sec-xbrl-instance-1.0.0`, lector cerrado del `_htm.xml` del
  10-K (sin `DOCTYPE`, prefijos por namespace, contextos de un solo miembro
  explícito, conceptos con dos valores descartados por nombre).
  `captive-finance-declarations-1.0.0` declara por CIK el eje y el miembro de
  la deuda industrial, el interés industrial y la deuda de la financiera (DE
  sin apertura). `captive-finance-split-1.0.0` aplica las recetas de
  `reported-debt-1.0.0` a los hechos del miembro industrial y
  `interest-expense-1.0.0` al interés industrial, y exige el resultado
  operativo publicado. La cobertura del rating es EBIT / interés industrial
  (`coverage_interest_industrial_only`); la caja queda consolidada y nombrada;
  la base queda anual (`captive_finance_split`); un emisor declarado nunca usa
  la evidencia de deuda cero. La apertura se congela en
  `normalization.facts.captiveFinance` (opcional) y
  `captive_finance_split_consistent` la verifica. El job lee submissions y el
  instance del 10-K al corte (dos pedidos) y, sin apertura, nombra uno de
  cinco gaps antes del paso de IA (migración `0054`). La página dice que la
  deuda es la industrial y cuánto debe la financiera.
- Controles: `TM-05` (sin apertura no hay deuda consolidada ni cero), `TM-06`
  (10-K visible al corte y del ejercicio base; hechos fechados en su
  aceptación), `TM-16` (la apertura se recalcula del snapshot sin red).
- Evidencia: réplica de la base personal con el job real (descarga + IA, USD
  0,009): CAT `normalized_fcff` `requires_review` (sólo modelo de ciclo),
  deuda 10.713 M, cobertura 22,2 → AAA, 393,45 por acción; GM deuda 16.247 M
  (GM Financial 114.030 M fuera), cobertura 4,0 → A3/A−, 130,06 por acción;
  F separa la deuda y frena después en `shares_outstanding_unavailable` (dos
  clases en la carátula); DE `captive_finance_not_tagged`, TXT
  `captive_finance_ebit_derived`, sin gasto de IA; PCAR no llega a la apertura
  (sin EBIT ni caja publicados, `missing_required_input`). Las 18 corridas de
  la réplica replayan sin red. Render de CAT 1440 claro, GM 390 oscuro y DE:
  0 axe serias, 0 desborde. 4.545 unit, lint, tipos y build.
- Pendiente anotado: la caja industrial, el EBIT derivado de TXT y PCAR, la
  tabla complementaria de DE y las dos clases de acciones de F.

#### `F6-19` — la brecha frente al sector y al mercado (cerrado el 2026-10-27)

Estado del slice: `done`. `F6-20` queda `ready`.

Decisiones del owner del 2026-10-27, con lo guardado medido a la vista
([ADR 0060](../architecture/adr/0060-valuation-peer-context.md)): ningún
sector tenía más de dos empresas valuadas en ninguna base.

- Un par cuenta si su última corrida cae entre siete días antes del `as_of`
  de la empresa y ese mismo día.
- Entran `computed` y `requires_review`, con cuántos están en revisión.
- P/E y EV/EBIT salen sólo de las empresas valuadas.
- Sin lote por sector: la comparación crece con lo que se valúa.

Qué se hizo:

- `valuation-peer-context-1.0.0` separa el modelo (mediana de precio sobre
  valor de todo lo valuado), el sector (mediana de precio sobre valor, P/E y
  EV/EBIT) y la empresa frente al sector. Con menos de tres valores dice
  «pares insuficientes» con su `n`; cada nulo lleva su motivo.
- Cada par usa el cierre del día de su propia corrida y la comparación de
  `F6-09`. El P/E usa la ganancia neta reportada del ejercicio base al corte
  de esa corrida; el EV/EBIT, el puente y el EBIT ajustado del modelo. Un
  reclamo `missing` deja el múltiplo nulo.
- `listLatestInWindow` lee una corrida por empresa con `DISTINCT ON`, con
  techo de 600 que falla en vez de truncar. Sin migración.
- La página suma «Frente a sus pares» después de «Qué tendría que pasar»:
  frases para modelo, sector y empresa, la tabla de las tres cifras y los
  pares del sector plegados, con enlace a su valuación.
- Controles: `TM-05` (nulos con motivo, nunca cero), `TM-06` (sector al
  corte de la empresa; cada par con su propio corte) y `TM-10` (lectura
  acotada que falla en vez de truncar). No entra al snapshot ni mueve hashes.

Evidencia:

- Réplica: FCX 1,53 / 42,46 / 16,88; CVX 2,79 / 37,27 / 24,18, recalculado a
  mano desde el cierre, las acciones y la ganancia neta; AAPL 1,84 / 43,39 /
  33,96. En las tres, pares insuficientes (`n` de 0 a 2).
- Revisión renderizada en 1280 px claro y 390 px oscuro: axe sin hallazgos
  en la sección, sin desborde. Detector `impeccable` sin hallazgos.
- 3.213 unit y 222 integration; formato, lint, tipos y build; 204 E2E con axe
  (2 omitidos).

#### `F6-24` — año base TTM desde el 10-Q

- Estado: `done` el 2026-11-17 (pedido del owner del 2026-10-27; el owner lo
  eligió ese día entre los tres slices de valuación en cola).
- Contexto: la corrida descontaba desde el último 10-K. La ADR 0049 ya nombró
  el límite: con un `as_of` casi un año después, el valor queda un año atrás.
- Medido antes de codificar sobre la base personal: 47 de 51 filers tienen un
  10-Q posterior al 10-K; las tres patas cierran con el mismo concepto en
  ventas 44/47, impuesto 46/47 y SBC 32/33, pero los deterioros sólo 8/28; el
  arrendamiento operativo es usable al 10-Q en 23 de 46 y la receta de deuda
  deja de cerrar en 5 de 26. Con esa tabla el owner eligió el balance por
  bloques ([ADR 0081](../architecture/adr/0081-ttm-base-period.md)).
- Qué se hizo: `ttm-base-period-1.0.0` arma los flujos del año base de una
  corrida `fcff_base` —ventas, EBIT o pretax + intereses, pretax, impuesto y
  SBC— como ejercicio + acumulado actual − comparable, con un concepto por
  flujo y bordes a 10 días; sin una pata, la corrida entera queda anual con
  `ttm_leg_missing` y la partida, y también con un cargo revertido o sin 10-Q.
  Deuda, caja, patrimonio y minoritarios van al 10-Q si la receta cierra y
  están todas las partidas; los arrendamientos, si el 10-Q publica el total o
  sus dos partes. La historia de ventas, la I+D capitalizada, los cargos, la
  deuda cero, la cobertura y las opciones siguen en ejercicios del 10-K.
  `ValuationInput.basePeriod` (opcional) congela las patas y los bloques;
  `base_period_recomputed` los recalcula y exige que el snapshot los use. Sin
  migración ni cambio de versión del motor; la ventana no cambia. La página
  dice «Año base: TTM al …» en la cabecera y muestra las patas y la fecha de
  cada bloque en «De dónde salen los supuestos».
- Evidencia: réplica de la base personal con el mismo corte contra `main`:
  AAPL 151,76 → 176,23, JNJ 184,72 → 133,36 (el FY2025 incluía la reversión
  del cargo por talco), AMZN 143,40 → 134,58 (deuda de largo plazo 68.836 →
  132.995 M en el semestre), INCY 173,51 → 186,78, DUK 10,70 → 19,43; CRL queda
  anual por el pretax. Las 16 corridas guardadas y las nuevas TTM replayan.
  Render sobre el build a 1440 claro y 390 oscuro (AAPL, JNJ TTM; CRL anual):
  0 axe serias, 0 desborde de página; la tabla TTM se desplaza en su
  contenedor a 390 px. Detector `impeccable` sin hallazgos. 4.513 unit, 248
  integration, lint, tipos, formato y build; 390 E2E con axe (3 omitidas).
- Pendiente anotado: el filer CIK 1415404 no se puede leer (más de 1.000
  revisiones en una lectura de linaje), anterior a este slice.

#### `F6-25` — ficha de la empresa con múltiplos por arquetipo

- Estado: `done` el 2026-11-02 (el owner priorizó este slice ese día, con la ficha de
  Finviz como referencia visual; Finviz sigue sin ser fuente, ADR 0016).
- Alcance: múltiplos y rentabilidad calculados de la SEC y los precios
  guardados, elegidos por arquetipo: P/B y ROE para bancos, P/FFO o P/AFFO
  para REIT, EV/EBITDA sobre el ciclo para cíclicas, EV/Sales para
  crecimiento, y P/E y P/FCF para maduras. Barras de EPS, ventas y acciones
  por ejercicio al corte de la corrida. Las estimaciones de analistas, el
  short interest y la tenencia institucional quedan fuera: no hay fuente
  (las estimaciones son `F6-29`).
- Ampliado el 2026-10-29 a pedido del owner: tabla por arquetipo —tecnológica
  o de alto crecimiento: EV/Sales, Rule of 40, FCF margin y SBC sobre ventas;
  madura: P/E, EV/EBIT, FCF yield, dividend yield con payout y Net
  debt/EBITDA; cíclica: P/E y EV/EBITDA sobre márgenes del ciclo y P/B; banco
  y aseguradora: P/B, P/TBV y ROE contra el costo del patrimonio; REIT:
  P/AFFO, P/NAV y dividend yield; en pérdidas: EV/Sales y cash runway— y la
  banda histórica propia: el P/E de hoy contra su mínimo, mediana y máximo de
  cinco años con los datos fiscal-aligned de `F8-01`.
- Aceptación: cada múltiplo tiene fórmula versionada, corte y nulo con
  motivo; la elección por arquetipo es una regla versionada; la revisión pasa
  `impeccable` y `financial-visualization-review`.
- Incremento del 2026-11-02: `company-profile-1.0.0` añade la ficha en
  `/valuacion/[ticker]` con fórmulas y nulos por arquetipo; la historia en barras
  ya existente se muestra también para financieras. `historical-pe-band-1.0.0`
  calcula la banda fiscal de hasta cinco años con cierre y acciones del mismo
  ejercicio y rechaza clases múltiples o splits sin base conciliada. La serie
  SEC `annual-fundamentals-1.6.0` incorpora dividendos pagados, goodwill e
  intangibles sin sustituir faltantes por cero. El perfil lee el mismo corte
  que la corrida y no cambia su snapshot. Pasan 3.412 pruebas en 275 archivos,
  typecheck, lint, formato y `git diff --check`. `pnpm build` falla antes de
  compilar la página: Turbopack/PostCSS no puede abrir un puerto local
  (`Operation not permitted`), incluso al elevar el comando; Webpack falla al
  interpretar `tsc --showConfig`. `pnpm test:e2e` se detiene antes del build
  porque `tsx` tampoco puede abrir su socket IPC en este entorno.
  Pendiente: revisión renderizada escritorio/móvil y gate E2E. No marcar `done`
  hasta que pasen.
- Cierre del 2026-11-02: en el host, `pnpm build` y `pnpm test:e2e` pasan
  (222 E2E, 3 omitidas; Quality y E2E del PR #99 también). La revisión
  `financial-visualization-review` encontró los nombres de métricas en
  castellano: la ficha ahora los toma de `financial-terms.ts`, término en
  inglés primero y aclaración debajo, sin tocar el dominio ni la regla
  `company-profile-1.0.0`. La revisión renderizada sobre el build y la base
  personal (AAPL y AMZN maduras, JPM banco, PRU aseguradora; 1440 y 390 px,
  claro y oscuro) no dio violaciones axe graves ni desborde de página, pero a
  390 px la columna «Cálculo» empujaba el valor fuera de vista (tabla de 614–770
  px en 326): la fórmula pasa bajo el nombre en móvil y los motivos de nulo
  parten línea; después, 326 en 326. El P/E de la ficha coincide con el de la
  cabecera (AAPL 45,46× a 348,91 USD). Ausencias medidas, no defectos de la
  regla: AMZN sin FCF ni dividendos reportados con los conceptos de la serie y
  JPM sin P/TBV por intangibles. Detector Impeccable sin hallazgos.

#### `F6-28` — lectura rápida (pedido del owner del 2026-10-29)

- Estado: `done` el 2026-10-29, aprobado por el owner. `F6-22` vuelve a
  `ready`: el owner pausó REIT para hacer esta revisión de UX/UI y es el
  siguiente slice.
- Medido antes de empezar sobre el build y la base personal: `/valuacion/AAPL`
  tenía ~3.600 palabras y 8.000 px de alto; sólo «Volver a valuar» tenía
  spinner; ninguna ruta tenía `loading.tsx`; dos tooltips en toda la app; la
  placa sólida «S&P500 TR» tapaba puntos en Information Technology.
- Alcance, decidido por el owner sobre bocetos: spinner común en cada acción
  lenta (valuar, reintentar, descargar CSV, refrescar) y skeleton de ruta en
  valuación y sectores; cabecera con Precio, Valor y rango, Precio/Valor, P/E,
  EV/EBIT y Rigor, todos ya calculados; una línea por sección y el texto
  didáctico detrás de un ⓘ que abre por click o foco; lo que exige el precio
  como barras con lo que mostró la empresa, lo que usa el modelo y lo que
  exige el precio; rombo hueco con rótulo chico sin placa para el S&P 500.
- Fuera: fórmulas nuevas, snapshot y hashes. Los múltiplos nuevos son `F6-25`.
- Aceptación: menos palabras visibles medidas sobre la misma corrida, ningún
  dato ni explicación perdidos (siguen detrás del ⓘ o plegados), axe sin
  violaciones graves en claro y oscuro, sin desborde a 390 px, E2E verde.
- Primer incremento (2026-10-29): `Spinner` y `Popover` (Base UI) en
  `src/components/ui/`, `InfoTip` y `RouteLoading` en `src/app/_components/`,
  `loading.tsx` en `/valuacion/[ticker]`, `/sectores` y `/sectores/[sector]`.
  La cabecera reúne Precio, Valor del modelo con su rango, Price / value, P/E,
  Adjusted EV/EBIT y Rigor leídos de la corrida y de `peer-context-1.0.0`; las
  exigencias del precio son barras por driver (`requirement-scale.ts`, cinco
  tests); los diez «¿Qué es…?» pasaron a ⓘ junto a su término y la cadena
  del valor muestra cifras por paso con su explicación detrás de ⓘ. El rombo
  del S&P 500 es hueco, de 10 px, con rótulo sin placa. Medido sobre el mismo
  build y la misma corrida de AAPL: 3.603 → 2.410 palabras visibles y 8.092 →
  6.596 px a 1440; AAPL, JPM, MU e Information Technology sin violaciones axe
  graves ni desborde a 1440 claro y 390 oscuro, también con un ⓘ abierto.
  3.335 unit, lint, tipos, formato y build pasan; `test:e2e`: 209 pasan, 3
  omitidas. Dos tests E2E se ajustaron: el motivo de un escenario se lee
  abriendo su ⓘ, y `/sectores/crypto` puede emitir dos `noindex` en
  streaming, así que ahora se exige que ninguno permita indexar.
- Revisión del owner (2026-10-29): aprobado, salvo los logos, que se cortaban
  —el logo llenaba el círculo con `cover`/`slice`— y variaban de tamaño
  aparente. Ahora entran enteros (`contain`/`meet`) en un cuadrado del 72 %
  del diámetro, casi el inscripto, sobre la misma placa blanca en los dos
  temas, en `CompanyMark` y en la matriz. Mirado sobre Information Technology
  en claro y oscuro y la cabecera de AAPL: ninguno recortado; los logotipos
  apaisados (Supermicro, Lumentum, Gartner) quedan chicos pero enteros.

#### `F6-29` — estimaciones de consenso y P/E forward

- Estado: `done` el 2026-11-18 (pedido del owner del 2026-10-29: en tecnológicas
  disruptivas el P/E forward es la lectura habitual; «una FANG a 12× forward
  está atractiva» es la regla que citó).
- Hoy no existe el dato: la SEC publica lo reportado y de Yahoo sólo se guardan
  cierres. Necesita ADR de fuente con derechos, presupuesto diario y egress.
- El consenso cambia todos los días, así que se guarda como foto fechada
  (`available_at` = captura); no hay historia hacia atrás y el P/E forward
  histórico se acumula desde la primera captura.
- El umbral del owner (por empresa o arquetipo) se dibuja como línea
  declarada «tu umbral: 12×» sobre la banda de `F6-25`, nunca como «barata» o
  «atractiva» (PRODUCT.md: sin señales de compra o venta).
- Medido el 2026-11-18 antes de la ADR: `EARNINGS_ESTIMATES` de Alpha Vantage
  (AAPL, MSFT, AMZN, JNJ, CAT; IBM con la clave `demo`) trae dos ejercicios y 40
  trimestres hasta 2017 sin ninguna fecha de publicación, ~42 kB, números como
  texto, fines de período en fin de mes calendario y EPS «de la calle» (JNJ
  ajustado; AMZN con FY2027 debajo de FY2026). Decisiones del owner: Alpha
  Vantage; P/E forward sobre el EPS NTM combinado FY1/FY2 por días (FactSet,
  Bloomberg «1BF»); PEG con el crecimiento del consenso FY1→FY2.
- Entregado: [ADR 0083](../architecture/adr/0083-consensus-estimates-forward-pe.md);
  credencial `env_query` en la puerta (`egress-policy-1.3.0`,
  `egress-client-1.3.0`, `egress-allowlist-1.7.0`: la clave como `apikey`
  después de autorizar, `credential_in_url`, sin redirects); fuente
  `alpha-vantage` `approved_personal` con 25 pedidos/día;
  `av-earnings-estimates-1.0.0` cierra sobre y claves, lee del texto y nombra
  los errores con 200; migración `0055` (`consensus_estimates` como cadenas por
  ejercicio, `owner_multiple_thresholds` append-only y el kind
  `alpha_vantage_consensus_refresh`, con rollback); `pnpm consensus:ingest`;
  `consensus-freshness-1.0.0` captura al abrir la valuación una vez por día de
  Nueva York con «Reintentar» para las fallas; `refreshConsensus` y
  `declareForwardPeThreshold` aceptan sólo un ticker con corrida registrada
  (`TM-03`); `forward-pe-1.0.0` y `peg-1.0.0` con nulos nombrados; la tarjeta
  «Forward P/E» con NTM, FY1, FY2, PEG, consenso por ejercicio con rango y
  cambio a 90 días, historia desde la primera captura (cada cierre lee el
  consenso conocido al asentarse su rueda) con el umbral y la mediana trailing
  GAAP como líneas rotuladas, y su tabla equivalente. Nada entra al snapshot ni
  a sus hashes.
- Evidencia: captura real de AAPL y AMZN en la base personal (dos ejercicios,
  40 trimestres descartados, 48 kB la tabla); la segunda captura sin cambios
  quedó `duplicate`. Revisión renderizada sobre una réplica con 20 capturas
  sintéticas de AAPL y un umbral de 35× (marcadas `synthetic_review`, la
  réplica se borró): 1440 claro, 1440 oscuro, 390 claro y oscuro, AAPL y AMZN,
  0 violaciones axe graves y 0 desborde; la ronda encontró el motivo del nulo
  desbordando la tile en móvil y el consenso oculto sin cierre comparable, ambos
  corregidos. Detector Impeccable sin hallazgos. 4.614 unit, 251 integration,
  lint, tipos, formato, build y 390 E2E con axe (3 omitidas).

#### `F6-26` — logo de la empresa (cerrado el 2026-10-28)

Estado del slice: `done`, medido y descartado. `F6-27` implementó después la
solución de logos del navegador.

- Lo que ya estaba hecho en el PR #78 ([ADR 0062](../architecture/adr/0062-company-logos-browser-loaded.md))
  queda como solución definitiva: `CompanyMark` con monograma, logo.dev
  cargado por el navegador con la clave publicable e `img-src` abierto sólo a
  `https://img.logo.dev`.
- El plan era guardar el logo: dominio de Wikidata por CIK, imagen de Hunter
  validada por bytes y servida desde una ruta propia, y logo.dev como
  respaldo. Su paso 1 pedía medir primero y volver al owner si la cobertura
  útil bajaba del 70 %.
- Medido el 2026-10-28 sobre dos sectores completos de la base personal
  (payloads sólo en el scratchpad): Wikidata + Hunter da logo útil (≥ 64 px,
  proporción ≤ 1,6) a 12 de 21 empresas de Communication Services (57 %) y a
  33 de 73 de Information Technology (45 %). logo.dev, a las 94 (128×128,
  cuadradas, correctas a la vista). Las causas están en la ADR 0062: 13 sin
  CIK en Wikidata, dominios que no son la marca, favicons de 16 px e imágenes
  para redes sociales en vez del logo, incluida una foto (Gen Digital) que
  pasa cualquier validación por bytes.
- **Decisión del owner del 2026-10-28:** quedarse con logo.dev y apoyarse en
  la caché. logo.dev ya manda `max-age=86400` al logo y al 404, el máximo que
  permiten sus términos, y la app usa una sola URL por ticker, así que cada
  logo se pide a lo sumo una vez por día y por navegador. Cualquier superficie
  nueva (la matriz de `F6-27`) reusa esa misma URL.
- Sin código, migración ni fuente nueva: `wikidata` y `hunter-logos` no se
  registran.

#### `F6-27` — logos en la matriz de riesgo

- Estado: `done` el 2026-10-28; [PR #81](https://github.com/smariconde/finance_portal/pull/81)
  con CI `quality` y `E2E and accessibility gate` aprobados.
- Antes (`matrix-chart.tsx`): la matriz medía `h-[26rem]`, o `32rem` desde
  `md`. Cada security es un punto de 4,5 px de radio: un cuadrado azul si
  tiene CEDEAR y un círculo hueco si no. El área de toque es de 12 px.
  Rótulos de ticker agrupados por `matrix-layout.ts`.
- Plan:
  1. **Medir la densidad** sobre los sectores reales más grandes (Industrials
     83, IT 73, Financials 76) y el más chico: cuántas marcas de 24 px se
     solapan más del 30 % con cada alto candidato. Decidir con la tabla.
  2. **Marca con logo**: `<image>` SVG recortada en un círculo de 11–12 px de
     radio sobre placa blanca, con la misma cadena que `CompanyMark`
     (logo.dev → monograma en SVG) y **la misma URL** de `companyLogoUrl`,
     para que la matriz reuse la caché de 24 h del navegador en vez de pedir
     otra variante.
  3. **CEDEAR sin depender del color**: las que tienen CEDEAR llevan un anillo
     grueso (2,5 px, `--chart-1`) y además una insignia chica en la esquina;
     las demás, un borde fino neutro. La leyenda dibuja las dos marcas.
  4. **Tamaño**: más alto y casi cuadrado en escritorio (por ejemplo
     `h-[36rem]` a `lg:h-[44rem]`), sin desbordar en 390 px. En mobile y en
     clusters densos, la marca vuelve al punto actual y el logo aparece al
     seleccionarla; la regla sale de la medición del paso 1.
  5. **Rótulos**: con logo, el ticker se muestra para la selección, los
     extremos y los que el layout ubica sin choque; el resto queda en la
     tabla.
  6. **Foco y selección**: el anillo de foco y el de selección se agrandan con
     la marca; el área de toque llega al menos a 24 px (`UI-02`).
- Aceptación: en el sector más grande no hay dos marcas solapadas más que el
  umbral medido, ni rótulos que choquen (medido en el DOM, como en `F7-05`);
  CEDEAR se distingue en escala de grises; axe sin violaciones en claro y
  oscuro, desktop y 390 px; `reduced-motion` respetado; el E2E de sectores
  sigue pasando. Revisar con `financial-visualization-review` e `impeccable`.
- Entregado: `MatrixChart` reusa la URL de `CompanyMark` y muestra su mismo
  monograma cuando falta o falla el logo. Las marcas con CEDEAR llevan anillo
  grueso e insignia cuadrada; las demás, borde fino. `placeLogoMarks` prioriza
  CEDEAR y deja punto en los grupos densos; al seleccionarlo aparece su logo.
  El S&P 500 se dibuja encima con rombo de 26 px, centro calado y placa sólida
  que cambia de lado cerca del borde. La referencia reserva espacio a logos y
  rótulos. Un rótulo sin posición libre queda disponible por foco y tabla, sin
  forzar un choque. La matriz crece a 36/44 rem en escritorio.
- Evidencia renderizada: Information Technology, 71 puntos de la medición real,
  a 1440 claro/oscuro, 1024 claro y 390 claro/oscuro: 0 pares de logos sobre el
  30 % de solape, 0 rótulos cruzados o sobre logos, 0 overflow horizontal,
  71 puntos enfocables, toque mínimo de 24 px y 0 violaciones axe graves.
  A 1440 se ven 62 logos; a 390, 29. En ambas resoluciones, enfocar un punto
  denso muestra su marca con logo. La revisión aisló geometría con monogramas
  locales; la caché de logo.dev y sus imágenes ya quedaron medidas en `F6-26`.
- Gate: 3.266 unit, lint, typecheck, formato y build webpack; Playwright sobre
  ese artefacto: 209 pasaron y 3 quedaron omitidas según su configuración.
  Turbopack no pudo abrir su puerto interno en este entorno.

#### `F6-20` — bancos y aseguradoras desde la app

- Estado: `done` el 2026-10-28. `excess_return` (ADR 0041)
  ya tiene un camino en el job por ticker y una lectura propia en la página
  ([ADR 0061](../architecture/adr/0061-derived-financial-equity.md)).
- Alcance implementado: selección SEC `9.0.0` y serie anual `1.5.0`; lector
  medido del 10-K que concilia patrimonio común, utilidad común, dividendos
  y recompras y hace explícitos capital regulatorio, calidad de activos y
  clean surplus. El ROE usa los dos patrimonios comunes; el riesgo usa beta
  de equity, libre de riesgo, ERP y CRP fechados. El job congela esos hechos
  y diez años de convergencia; la página lee el método sin mezclarlo con FCFF.
- Corrección del owner del 2026-10-28: la app debe calcular sin carga manual.
  Se retiraron CLI, repositorio y tabla de declaraciones; `0039` rechaza el
  borrado si existiera una declaración. Un filing no conciliable detiene la
  valuación y no inventa cifras; el armado nombra
  `financial_filing_evidence_missing` cuando ya había base directa suficiente.
- Evidencia hasta ahora: JPM se reingirió con la nueva selección (25 requests
  medidos, 121 observaciones nuevas) y el job registró una corrida real
  `excess_return`/`requires_review` desde el 10-K 2025, sin archivo privado.
  Patrimonio común USD 342.393 millones, utilidad disponible a comunes USD
  55.681 millones tras USD 268 millones asignados a valores participantes,
  payout 0,83750; valor USD 171,10 por acción frente al último cierre
  guardado USD 335,79. PRU produjo otra corrida real desde su 10-K 2025:
  patrimonio común USD 32.438 millones, utilidad disponible a comunes USD
  3.535 millones tras asignación a premios en acciones participantes, payout
  0,83140 y valor USD 109,29 por acción. Los dos extractos SEC tienen URL y
  hashes; el lector rechaza puentes contables, distribución o capital inválidos.
  La migración `0039` pasó en base personal y test. Pasan 3.244 unit, 222
  integration, 204 E2E (dos omitidos), lint, typecheck, formato y build webpack.
  La revisión visual de JPM y PRU en 1280/390 px no mostró desborde; ambos
  pasaron axe sin hallazgos bloqueantes. CI `quality` y `E2E and accessibility
gate` pasaron en el [PR #75](https://github.com/smariconde/finance_portal/pull/75).
- Próximo: retomar `F8-02` según lo pedido.

#### `F6-21` — pérdidas y alto crecimiento desde la app

- Estado: `done` el 2026-10-29. `growth-fcff-1.0.0` (ADR 0043) ya está conectado al
  job por ticker. MU cae acá: el selector la clasifica `high_growth`, no cíclica.
- Primer incremento en la rama `feat/f6-21-derived-growth-valuation`:
  [ADR 0063](../architecture/adr/0063-derived-growth-valuation.md) propuesta;
  parser con fixture y prueba de encabezado de la tabla de márgenes de
  Damodaran, allowlist y registro exactos. El owner autorizó el séptimo
  archivo: una solicitud publicó 96 filas, sin rechazos y sin guardar HTML.
- Medición real: SEC publicó 1.120 observaciones de MU con tres solicitudes;
  su SIC 3674 observado con una solicitud la mapea a `semiconductor`. El
  selector elige `fcff_three_stage` con confianza alta, y costo de capital y
  fracaso están disponibles. La trayectoria, el margen objetivo y el supuesto
  de financiación se derivan; la nota fiscal impide armar el snapshot. Su 10-K 2026 distribuye las
  pérdidas entre Malasia y jurisdicciones con vencimientos; el total no sirve
  como pool único. El owner eligió frenar cuando la nota no permita conciliar
  jurisdicciones.
- El owner aprobó `derived-growth-trajectory-1.0.0`: diez años explícitos,
  CAGR de ventas de tres años limitado al 30 %, tres años de alto crecimiento,
  caída lineal hasta terminal y margen de industria en cinco años. La regla
  pura y sus casos de rechazo pasan 11 pruebas. El job ya la conecta con el
  margen de la release visible y la lectura fiscal medida del 10-K.
- La migración `0040` amplía los motivos del job. El job real de MU quedó
  completado: método `fcff_three_stage`, motivo
  `growth_tax_jurisdictions_not_reconciled`, sin `valuation_run` ni número. Un
  extracto SEC reducido del 10-K 2026, con hashes y manifiesto, reproduce la
  negativa. El ensamblador sintético de diez años produce una corrida
  `requires_review` reproducible sin red; la UI nombra trayectoria, margen,
  pérdidas, financiación y fracaso.
- Gates locales: 3.305 unit, 222 pruebas de integración PostgreSQL, 209 E2E
  (3 omitidas), lint, typecheck y build pasaron. `0040` se aplicó en la base
  personal y la de integración. La vista sintética en 1280/390 px no desborda
  y axe no reportó hallazgos. La negativa de MU es reproducible con el extracto
  SEC congelado; los dos métodos reproducen corridas sintéticas sin red.
- Segundo caso real: RDDT, CIK `0001713445`, pasa `loss_making` con dos EBIT
  negativos de tres cierres (2023: USD -140,161 M; 2024: USD -560,568 M;
  2025: USD 441,984 M). Las observaciones vienen de los filings SEC
  `0001713445-25-000018` y `0001713445-26-000022`. En 2025, USD 953,569 M de
  caja cubren USD 310,135 M de pasivos: `distressed` queda ausente. El SIC
  observado 7374 excluye los arquetipos anteriores, y el selector prioriza
  `revenue_margin_survival` frente a `fcff_three_stage`, ambos activados.
  El job `852e7c32-cc0b-4354-89c5-675893919423` completó la negativa
  `missing_required_input` sin valor: el SIC admite tres industrias, y faltan
  `industry_mapping`, `interest_coverage` y `synthetic_rating` para el costo de
  capital. Su paso de datos verificó 530 cadenas sin fallas. Se reproduce sin
  red con `pnpm valuation:assess --ticker RDDT --offline`; la selección conserva
  los faltantes exactos. MRNA y TTWO continúan priorizados como distress.
- Gate: los dos caminos tienen evidencia real o una negativa trazable; los
  snapshots sintéticos de ambos métodos se reproducen sin red, y los gates de
  calidad, PostgreSQL, build, E2E, axe y revisión responsive pasaron. El
  [PR #82](https://github.com/smariconde/finance_portal/pull/82) está listo para
  integrar antes de la migración `0041` de `F7-09`.

#### `F6-22` — REIT de propiedades desde la app

- Estado: `done`, cerrado el 2026-10-30 con la negativa trazable por decisión
  del owner. Estuvo `in_progress` desde el 2026-10-29, con una pausa para
  `F6-28`. El motor `affo_nav` (ADR 0044) sigue calculando sólo desde CLI; el
  job clasifica, verifica base inmobiliaria y accession y niega con nombre. AFFO
  no está en el XBRL. Ver «Cierre» al final de esta sección.
- Alcance: la IA transcribe FFO/AFFO del 10-K con citas y una policy los
  concilia; NAV independiente.
- Primer incremento: `reit-affo-1.0.0` exige siete componentes con citas
  literales y unidad, concilia el resultado común con XBRL y las sumas de FFO
  y AFFO. Una partida ausente no equivale a cero. PLD se midió offline: SIC
  6798 y perfil `reit`, con negativa actual `affo, nav`; el último cierre
  fiscal guardado es 2025-12-31. Seis pruebas focalizadas, el oráculo REIT,
  tipos y lint pasan.
- Segundo incremento: `sec-10k-reit-affo-1.0.0` delimita un extracto anual de
  hasta 14 KB del HTML visible. Un lector de `submissions` localiza sólo el
  10-K original conocido al corte, exige que su `reportDate` coincida con el
  ejercicio XBRL y devuelve accession y aceptación junto al extracto. La
  frontera usa derechos registrados y egress SEC medido; no persiste el HTML.
  Seis pruebas sin red cubren extracto, corte, documento y negativas. En una
  lectura SEC medida del 10-K 2025 de PLD (11.507.390 bytes), el extractor no
  halló una conciliación anual compatible. La fixture reducida de 7.075 bytes
  congela los últimos cinco tramos FFO, la URL, fecha, bytes y SHA-256 del
  HTML y del extracto. El documento completo tiene 40 menciones FFO y ninguna
  mención AFFO; el test confirma la negativa sobre el extracto sin red. No se
  guarda el HTML ni se afirma que el extracto pruebe ausencia de otros ajustes.
- `reit-affo-policy-1.1.0` exige que la unidad elegida aparezca en la cita de
  escala y que esa cita no mezcle miles, millones o billones. La negativa
  ocurre antes de comparar el ingreso común escalado contra XBRL.
- La app ya describe la negativa genérica del selector REIT con los insumos
  faltantes —AFFO común conciliado, NOI forward, cap rate comparable y claims—
  y aclara que no hay valor; todavía no presenta la evidencia específica del
  filing ni ejecuta el motor desde el job.
- Tercer incremento: la migración `0042` crea propuesta y evidencia AFFO en
  tablas privadas. La transcripción aceptada conserva el ancla de ingreso común
  del mismo accession, versiones, cita completa acotada, SHA-256 y fecha de
  registro. El repositorio filtra por corte y vuelve a pasar la policy al leer;
  no referencia por FK la observación XBRL porque una poda legítima podría
  eliminarla. `proposeReitAffo` salta antes de bajar el 10-K y gastar IA cuando
  el mismo accession, tarea y policy ya tienen respuesta; una interrupción de
  presupuesto sigue siendo transitoria. Si el 10-K no ofrece conciliación AFFO,
  devuelve una negativa sin llamar al modelo. Seis pruebas unitarias nuevas y
  una integración PostgreSQL contra la base desechable pasan. El servicio
  se invoca desde el job de la app. Las migraciones `0043` y `0044` agregan
  negativas REIT específicas al job, separando 10-K ausente de conciliación
  ausente. PLD en runtime personal terminó con método
  `affo_nav`, `snapshot_not_assembled` y
  `reit_affo_reconciliation_missing`, sin registrar un valor; el lector y la
  declaración de base inmobiliaria se verificaron contra el 10-K al corte.
  Las tres migraciones están aplicadas en PostgreSQL local personal y de tests.
  Pasan 3.330 unit, 224 integration y 209 E2E (3 omitidas), lint, tipos,
  formato y build webpack; el build Turbopack de E2E pasó antes del ajuste de
  copy. La negativa real se revisó en 1280 y 390 px sin desborde ni valor
  ficticio. El copy explica que revalorar el mismo 10-K repetirá la negativa.
- Pendiente: derivar el snapshot positivo AFFO/NAV desde propuestas aceptadas y
  fuentes NAV fechadas, validar replay, responsive y gates. La migración `0045`
  guarda el accession del 10-K original efectivamente localizado cuando el job
  registra una negativa REIT. El lector lo expone sin consultar de nuevo la SEC;
  la prueba de repositorio usa PostgreSQL desechable. Una segunda corrida
  personal de PLD terminó con `reit_affo_reconciliation_missing`, accession
  `0001193125-26-051453` y ningún `valuation_run_id`.
  El NOI forward y cap rate requieren fuente o declaración fechada; no se
  infieren del texto de la IA.
- Investigación de fuentes para PLD (2026-10-29): el [suplemento Q3 2026
  presentado como EX-99.1 del 8-K](https://ir.prologis.com/financials/sec-filings/content/0001193125-26-422375/pld-ex99_1.htm)
  contiene NOI anualizado por cartera y los componentes del NAV; el
  [EX-99.2](https://ir.prologis.com/financials/sec-filings/content/0001193125-26-422375/pld-ex99_2.htm)
  trae guidance de same-store NOI. El mismo suplemento informa cap rates de
  adquisiciones (4,2 %) y disposiciones (5,1 %) de subconjuntos. No son una
  tasación de la cartera completa. La [encuesta CBRE H1 2026](https://www.cbre.com/insights/reports/us-cap-rate-survey-h1-2026)
  tiene rangos por tipo de activo y mercado, pero su tabla completa exige otro
  acceso y sus derechos no están registrados. Camino preferido: extraer del
  SEC el NOI y los claims con base de propiedad consistente; usar cap rates
  de operaciones sólo como contexto y sensibilidad. Sin tasa comparable y
  fechada para la cartera, el NAV se niega.
- El mismo [EX-99.1, reconciliación FFO/AFFO](https://ir.prologis.com/financials/sec-filings/content/0001193125-26-422375/pld-ex99_1.htm)
  muestra que PLD agrega partidas fuera de `affo-reconciliation-1.0.0`, entre
  ellas resultado de propiedades de desarrollo, amortización de deuda y
  compensación en acciones. PLD debe terminar con negativa por definición
  incompatible, aunque el suplemento publique un AFFO. No se descartan esos
  ajustes para forzar la receta ni se etiqueta Core FFO como AFFO.
- Investigación adicional del 2026-10-29: [JLL Q3 2026](https://www.jll.com/en-us/insights/market-dynamics/industrial-market-statistics-trends)
  publica un cap rate industrial estadounidense de 5,42 %. El [10-K 2025 de
  PLD](https://www.sec.gov/Archives/edgar/data/1045609/000119312526051453/pld-20251231.htm)
  describe una cartera en 20 países y cuatro continentes. El [suplemento
  4Q25](https://www.sec.gov/Archives/edgar/data/1045610/000119312526017256/pld-ex99_2.htm)
  publica 5,2 % para adquisiciones y 5,0 % para disposiciones y contribuciones,
  no para toda la cartera. Ninguna de esas tres tasas representa por sí sola el
  NOI consolidado de PLD; sirve como contexto, no como input NAV. La salida
  correcta para PLD sigue siendo una negativa trazable, también porque la
  definición AFFO del suplemento no coincide con `affo-reconciliation-1.0.0`.
  Para un caso positivo falta una conciliación admitida y una tasa comparable,
  fechada y con derechos de uso registrados para la misma base de propiedades.

- Cierre del 2026-10-30. Medición del último 10-K (ejercicio 2025) de 27 REIT
  del índice, 54 pedidos SEC por el egress medido; el texto quedó sólo en el
  scratchpad. Ocho tienen un extracto `sec-10k-reit-affo-1.0.0` (EQIX, UDR,
  REG, INVH, VICI, CPT, O, DOC) y **ninguno** cumple `affo-reconciliation-1.0.0`:
  todos suman partidas que la receta no representa —SBC, amortización de costos
  de deuda, previsión de incobrables, ajustes «Core», resultado de minoritarios
  por unidades OP— o no imprimen la renta lineal. El más cercano, Camden, parte
  del FFO Nareit, suma minoritarios y ajustes Core y resta capex recurrente. Los
  otros 19 sólo publican AFFO, si acaso, en el suplemento del 8-K. Ninguno tiene
  un cap rate fechado de su cartera.
- Decisión del owner: cerrar con la negativa trazable y no versionar un
  contrato AFFO `2.0.0` ni un cap rate declarado. Motivo: el owner no opera
  REIT y sólo tres REIT del índice tienen CEDEAR (O, PLD y WELL, Comafi), ninguno
  compatible con la receta. Si vuelve a interesar, el camino medido es
  transcribir todas las líneas con cita, exigir que cierren contra el FFO y el
  AFFO impresos, separar por regla las partidas excluidas y declarar NOI forward
  y cap rate por CIK; Camden sería el primer caso.
- Camino descartado, registrado el 2026-11-17. El PR #88
  (`feat/f6-22-reit-positive-path`, commit `d2e5c78`) se abrió nueve horas
  antes de este cierre y quedó abierto sin mergear: valuaba REIT desde el XBRL
  del año base, con los componentes AFFO no etiquetados nombrados como «no
  ajustados», base de propiedades medida (inmuebles netos ≥ 50 % del activo) y
  NAV opcional. En una réplica midió O 52,39 contra 57,20 (P/V 1,09), PSA
  326,06 contra 317,06 (0,97), EXR 112,06 contra 149,90 (1,34) y WELL 30,00
  contra 233,17 (7,77, porque el capex que WELL etiqueta incluye
  redesarrollo), todas `requires_review`. PLD y SPG se detenían en
  `shares_outstanding_unavailable` (dos registrantes, `dei` con dimensiones), y
  AVB y EQR no resolvían el ticker. Chocaba con `main` en la ADR 0064, la
  migración `0046` y `annual-fundamentals-1.6.0`. Por decisión del owner se
  cerró sin mergear y se borraron la rama y el worktree; el commit sigue
  accesible desde el PR. Si REIT vuelve, se parte del camino medido de arriba,
  no de este PR.

#### `F6-33` — empresas fuera del S&P 500 a pedido (cerrado el 2026-11-19)

- [ADR 0084](../architecture/adr/0084-followed-filers-outside-sp500.md),
  migración `0056`. Un job pedido por el owner, cuyo ticker el grafo no
  resuelve, pide la tabla ticker→CIK de la SEC y el `submissions` del CIK: dos
  requests por el egress medido, con los derechos de `sec-edgar` revisados antes.
- `followed-filer-eligibility-1.0.0` asigna el ticker con las reglas de
  `constituent-match-1.0.0` y exige que el último anual original sea un 10-K o
  un 10-KT de hace 18 meses o menos. Un 20-F o un 40-F es
  `foreign_private_issuer`.
- El planner gana `membershipPolicy: "additive"`, que no cierra membresías, y
  constituye en `owner-followed` con la observación como vigencia.
- El job termina `identity_constituted` y encola un seguimiento con un corte
  nuevo. El seguimiento de una constitución sí puede bajar datos, y la cadena
  pasa a cuatro jobs.
- Un ticker que no entra termina `unresolved_ticker` con su `identity_refusal`,
  que la página nombra.
- Medido el 2026-11-19 en una réplica de la base personal:

  | Empresa | Resultado   | Detalle                                                                                                                                                                                                                                           |
  | ------- | ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
  | MELI    | Constituida | Datos bajados y auditados (1.230 cadenas) en 64 s. Termina `unsupported_method` porque ninguna de las tres industrias candidatas de su SIC 7389 sirve: la IA se abstuvo en los cuatro peldaños por USD 0,038. Necesita una declaración del owner. |
  | TSM     | Negada      | `foreign_private_issuer`.                                                                                                                                                                                                                         |
  | GLD     | Constituida | El selector la niega: `missing_classification_evidence`.                                                                                                                                                                                          |
  | SNOW    | Constituida | Queda `distressed` porque sus convertibles no tienen receta de deuda (`F6-36`).                                                                                                                                                                   |

- El rollback de `0056` se niega mientras haya jobs que registran constituciones
  o rechazos. Sin ellos se aplica y la migración se re-aplica limpia, con
  `ADD VALUE IF NOT EXISTS`.
- Gates: 4.669 unit, 251 de integración, lint, tipos, formato y build.

#### `F6-34` — intereses de un ejercicio con EBIT negativo (cerrado el 2026-11-19)

- `loss-year-interest-1.0.0`, dentro de `zero-debt-evidence`. En un ejercicio
  con EBIT no positivo, el interés se mide contra las ventas, con un techo de
  0,5 % (umbral aprobado por el owner). En los ejercicios con EBIT positivo
  sigue la cobertura contra el piso de la banda más alta.
- La regla se congela en `lossYearInterest` sólo cuando un ejercicio la usa.
  Una evidencia guardada sin ese campo se sigue leyendo sólo por cobertura, así
  que las corridas anteriores no cambian.
- Medido sobre los datos de PLTR en Neon:

  | Año  | EBIT   | Interés | Ventas  | Lectura          |
  | ---- | ------ | ------- | ------- | ---------------- |
  | 2021 | −411 M | 3,6 M   | 1.542 M | 0,23 % de ventas |
  | 2022 | −161 M | 4,1 M   | 1.906 M | 0,22 % de ventas |
  | 2023 | 120 M  | 3,5 M   | 2.225 M | cobertura 34×    |

- PLTR pasa de una deuda sin resolver a deuda cero con evidencia, con rating
  Aaa/AAA. En una réplica registró `fcff_three_stage` `requires_review` a
  26,05 por acción contra un cierre de 156,67.
- Replay de las corridas guardadas: 18 de 18 en la réplica y 56 de 57 en Neon.
  La que diverge es la de GOOGL que se rechazó por el redondeo que corrigió
  `F6-32`.

#### `F6-37` — volatilidad de una acción joven (cerrado el 2026-11-19)

- `equity-volatility-1.1.0`: cuando la ventana de cinco años no tiene base, la
  volatilidad de Black-Scholes usa toda la historia guardada, siempre que
  empiece al menos dos años antes del `as_of` y no tenga huecos de más de cinco
  días (decisión del owner). La fórmula no cambia: cambia la ventana, y la
  versión lo dice.
- `selectAvailableHistory` vive al lado de `selectCalendarWindow`. Con cinco
  años, la lectura sigue siendo `1.0.0` byte por byte.
- La serie se baja con cinco años más catorce días, así que si la ventana no
  tiene base es porque la acción todavía no cotizaba.
- Medido en una réplica: RDDT (cotiza desde marzo de 2024) pasa de
  `market_unavailable` a registrar una corrida. Esa corrida termina `rejected`
  por `revenue_margin_recomputed`: el selector la clasifica `loss_making`
  (pérdidas en 2023 y 2024) pero su EBIT base es positivo (442 M en 2025), y
  el modelo de supervivencia exige un EBIT base negativo. Resolverlo es una
  decisión del owner.

#### `F6-35` y `F6-36` — deuda sólo no corriente y convertible (cerrado el 2026-11-19)

- `sec-core-concepts-10.0.0` y `annual-fundamentals-1.7.0` leen la deuda
  convertible como alternativa **después** de los conceptos generales
  (precedencia, nunca suma). En la no corriente: `ConvertibleDebtNoncurrent` y
  `ConvertibleLongTermNotesPayable`. En la corriente: `ConvertibleDebtCurrent` y
  `ConvertibleNotesPayableCurrent`.
- `reported-debt-1.2.0` agrega la receta `noncurrent_only`. Se usa sólo cuando
  ninguna receta cierra, la no corriente es positiva y el filer no publica
  ninguna partida corriente ni un total de largo plazo. Es la excepción que
  aprobó el owner, y la página la nombra. Un cero publicado sigue el camino de
  la evidencia de deuda cero.
- En el TTM, la receta sólo cierra en el 10-Q si el 10-K también cerró con
  ella: un trimestre que no etiqueta la porción corriente no la hace
  desaparecer.
- Medido en companyfacts (3 requests) y en una réplica:

  | Empresa | Qué publica                                                 | Deuda                                          | Resultado                                                                       |
  | ------- | ----------------------------------------------------------- | ---------------------------------------------- | ------------------------------------------------------------------------------- |
  | CRWD    | sólo `LongTermDebtNoncurrent`                               | 745 M por `noncurrent_only`                    | corrida `rejected`                                                              |
  | DDOG    | `ConvertibleLongTermNotesPayable` 987 M y la corriente en 0 | 983 M por `noncurrent_plus_current_maturities` | corrida `rejected`                                                              |
  | SNOW    | `ConvertibleDebtNoncurrent` 2.284 M                         | resuelve                                       | `growth_tax_pool_not_reconciled`: su 10-K da dos montos federales de quebrantos |

- CRWD y DDOG se rechazan por dos reglas que piden una decisión del owner:
  - `revenue_margin_recomputed`: son `loss_making` por historia, con EBIT base
    ajustado positivo (332 M y 617 M), como RDDT.
  - `failure_risk_recomputed`: un EBIT negativo da cobertura negativa, rating
    D2/D, y la tabla de fracaso no tiene fila para D.
- Moderna (590 M no corrientes más 45 M de arrendamientos, sin porción
  corriente) pasa de sin resolver a 635 M.

#### `F6-38` — F y MCD investigados (cerrado el 2026-11-19, sin código)

- F: su EBIT 2025 es negativo. La cobertura da −7,3, el rating sintético D2/D,
  y la tabla de fracaso no tiene fila para D. Es la misma decisión pendiente
  que en CRWD y DDOG.
- MCD: su corrida es `computed`. `pretax_income_not_reported` sólo marca un
  ajuste de normalización que no se aplica: publica el resultado antes de
  impuestos partido en doméstico (3.291 M) y extranjero (7.606 M), sin el
  total. Sumarlos es una mejora menor, sin un freno detrás.

#### `F6-41` — decisiones de cobertura delegadas (cerrado el 2026-11-19)

El owner delegó las cuatro decisiones que dejaron `F6-35`..`F6-38` («hacé lo que
te parezca mejor en cada caso»). Lo que se decidió y por qué:

- **Pérdidas con EBIT ajustado positivo** (RDDT, CRWD, DDOG):
  `revenue-margin-1.1.0` deja arrancar el modelo de pérdidas desde un EBIT base
  ajustado positivo. El selector las clasifica por el EBIT **reportado** (dos
  de tres años con pérdida) y el camino arranca del EBIT con I+D capitalizado.
  Los dos métodos de crecimiento corren el mismo motor —ventas, margen que
  converge, pool de quebrantos, ajuste de fracaso—: un test fija que dan el
  mismo valor. Mandarlas a alto crecimiento exigía que el selector viera la
  capitalización, que depende del costo de deuda (circular por los
  arrendamientos). `1.0.0` sigue exigiendo el EBIT negativo, así que las
  corridas guardadas reproducen.
- **Rating D** (CRWD, DDOG, F): las dos salidas, cada una donde corresponde.
  - `net-cash-coverage-1.0.0`: con EBIT no positivo, patrimonio positivo, flujo
    operativo positivo y caja con inversiones líquidas que cubren la deuda
    resuelta del cierre, la cobertura es el piso de la banda más alta, como la
    deuda cero (ADR 0054). Es la lectura de `operating_loss_with_net_cash`
    (`F6-30`) llevada al rating. Quien quema caja no entra. Los hechos se
    congelan en `costOfCapital.coverage.netCash` y
    `net_cash_coverage_consistent` los recalcula.
  - `failure-risk-1.1.0`: un D sin caja neta toma la peor fila de la tabla
    (`CCC/C`, 50,38 % a diez años) y el snapshot lo nombra
    (`ratingStandIn: worst_row_for_default`). Es una cota inferior del
    fracaso: el valor que resulta es una cota superior. Con cualquier otro
    rating la lectura sigue en `1.0.0` byte por byte.
- **MELI**: declarada `retail-general`, la industria que la IA eligió para AMZN.
  La release de enero de 2026 no tiene «Retail (Online)», y «financiera no
  bancaria» describiría sólo a Mercado Pago.
- **SNOW**: no eran dos pools. El 10-K escribe 7,3 B federales y en otra oración
  los desglosa (7,2 + 0,1). `growth-tax-evidence-2.1.0` lee el desglose como el
  mismo pool si las partes lo suman dentro del redondeo impreso, y deja de leer
  como quebranto la reserva de valuación. Dos montos distintos se siguen
  negando.

Lo que apareció al medir:

- DDOG publica sus inversiones de corto plazo sólo como
  `AvailableForSaleSecuritiesDebtSecuritiesCurrent` (4.074 M). Sin ellas su
  caja era 401 M en todas sus corridas. `sec-core-concepts-11.0.0` y
  `annual-fundamentals-1.8.0` la leen como alternativa, después de
  `MarketableSecuritiesCurrent` y `ShortTermInvestments`.
- `assemble-growth-snapshot` derivaba el rigor sin bajar el nivel cuando las
  opciones no se restan, y el motor lo rechazaba (`rigor_derived_from_completeness`).
  MELI fue la primera corrida de crecimiento en ese caso.

Medido el 2026-11-19 en una réplica de la base personal (cierre del 18-11):

| Empresa | Método                    | Cobertura           | Rating  | Fracaso | Valor    | Cierre   |
| ------- | ------------------------- | ------------------- | ------- | ------- | -------- | -------- |
| CRWD    | `revenue_margin_survival` | caja neta           | Aaa/AAA | 0,70 %  | 54,60    | 237,03   |
| DDOG    | `revenue_margin_survival` | caja neta           | Aaa/AAA | 0,70 %  | 109,73   | 167,11   |
| SNOW    | `revenue_margin_survival` | caja neta           | Aaa/AAA | 0,70 %  | 124,29   | 279,62   |
| RDDT    | `revenue_margin_survival` | sin intereses       | Aaa/AAA | 0,70 %  | 5,19     | 94,09    |
| MELI    | `fcff_three_stage`        | intereses pagados   | A2/A    | 1,24 %  | 1.160,24 | 1.423,11 |
| F       | `normalized_fcff`         | industrial negativa | D2/D    | 50,38 % | 6,63     | 11,28    |

- Las seis registran una corrida `requires_review`; antes, cinco se rechazaban
  y MELI terminaba `unsupported_method`.
- RDDT queda casi en cero porque el camino lleva su margen ajustado de 29 % al
  de «Software (Internet)» (4,7 %). Es un supuesto del modelo, no de estas
  reglas: queda como propuesta `F6-42`.
- F toma el 50 % de la peor fila por un solo ejercicio con cargos especiales.
  La salida es una declaración del owner en `declared-failure-probabilities.ts`
  o una cobertura normalizada para cíclicas.
- Replay: 32 de 32 corridas en la réplica y 56 de 57 en Neon (la de GOOGL ya
  conocida).
- Gates: 4.705 unit, 251 de integración, lint, tipos, formato y build.

#### `F6-42` — margen objetivo y rating declarado (cerrado el 2026-11-19)

El owner delegó también las dos decisiones que dejó `F6-41` («decidí lo mejor
por mí»).

- **Margen objetivo** (`revenue-margin-1.2.0`): el de la industria o el propio
  —el EBIT base ajustado sobre las ventas base—, el mayor. Converger siempre a
  la industria era el sesgo: META, con 51 % de margen ajustado, iba al 4,7 % de
  «Software (Internet)» (29 empresas chicas en Damodaran). Para una empresa con
  margen probado, Damodaran fija el objetivo en su propio margen. Medido con
  el motor sobre los snapshots reales antes de codificar:

  | Empresa | Cierre | Industria | Propio si supera | Punto medio |
  | ------- | -----: | --------: | ---------------: | ----------: |
  | META    |    616 |       −45 |              620 |         287 |
  | MSFT    |    508 |       299 |              448 |         373 |
  | RDDT    |     94 |         5 |               97 |          51 |
  | LLY     |  1.416 |       677 |            1.566 |       1.121 |
  | NVDA    |    155 |       140 |              259 |         200 |
  | MELI    |  1.423 |     1.160 |            2.826 |       1.993 |
  | MU      |    705 |     1.977 |            4.202 |       3.089 |

  MU sostiene un margen de pico de ciclo (76 %): ese caso es del selector, que
  manda las memorias a crecimiento (propuesta `F6-43`).

- **Rating declarado** (`declared-rating-1.0.0`): F daba D2/D por un solo
  ejercicio con cargos de vehículos eléctricos, y la cobertura promedio
  2020–2025 también da CCC (1,05), porque Ford tiene cargos todos los años y la
  normalización no los revierte. Las calificadoras publican BBB- (S&P y Fitch)
  y Ba1 (Moody's). Damodaran usa el rating real cuando existe: el owner declara
  por CIK la **menor** de las publicadas con sus fuentes, en
  `declared-ratings.ts`, y la cobertura pasa a ser el piso de esa banda. El
  costo de deuda y el fracaso salen de la misma fila. Declarar sólo la
  probabilidad de fracaso habría dejado un costo de deuda del 23 %. Un corte
  anterior a la declaración no la ve. `declared_rating_consistent` la verifica,
  y la financiera cautiva sigue mandando sobre la deuda.

Medido el 2026-11-19 en una réplica (cierre del 18-11):

| Empresa | Objetivo | Rating  | Costo de deuda | Fracaso |    Valor |   Cierre |
| ------- | -------: | ------- | -------------: | ------: | -------: | -------: |
| META    |   51,0 % | Aaa/AAA |         4,58 % |  0,70 % |   615,54 |   616,38 |
| MSFT    |   48,8 % | Aaa/AAA |         4,58 % |  0,70 % |   447,50 |   508,29 |
| RDDT    |   29,4 % | Aaa/AAA |         4,58 % |  0,70 % |    97,08 |    94,09 |
| MELI    |   12,8 % | A2/A    |         4,96 % |  1,24 % | 2.825,59 | 1.423,11 |
| CRWD    |   34,5 % | Aaa/AAA |         4,58 % |  0,70 % |    54,60 |   237,03 |
| F       |  (ciclo) | Ba1/BB+ |         5,56 % | 11,78 % |     8,16 |    11,28 |

- Replay: 41 de 41 en la réplica y 56 de 57 en Neon (la de GOOGL ya conocida).
- Gates: 4.716 unit, 251 de integración, lint, tipos, formato y build.

#### `F6-43` — perfil de ciclo declarado (cerrado el 2026-11-19)

Decisión delegada por el owner («tomá la mejor decisión»).

- MU iba a crecimiento: el SIC 3674 junta a quien diseña chips con quien
  fabrica memorias, y el camino sostenía un margen de pico (76 % ajustado):
  4.202 por acción contra 705. Antes de `F6-42`, con el margen de la
  industria, daba 1.977.
- Opciones descartadas:
  - Mover el 3674 entero a cíclico: llevaría a NVDA, AVGO y AMD al método de
    ciclo.
  - Una señal de ciclicidad por márgenes: toca a todo el universo y hay que
    medirla con descargas.
- `owner-declared-profile-1.0.0`: una declaración por CIK con motivo, en
  `declared-profiles.ts`. **Reemplaza** la evidencia del SIC para ese perfil,
  porque dos evidencias de un perfil son un conflicto que el selector no
  desempata. Un corte anterior no la ve.
- Medido en una réplica: MU `normalized_fcff` `requires_review`, **449,15**
  contra un cierre de 705,27. El ciclo 2021–2025 incluye el −20 % de 2023.
- Replay: 42 de 42 en la réplica y 56 de 57 en Neon (la de GOOGL ya conocida).
- Gates: 4.719 unit, 251 de integración, lint, tipos, formato y build.

#### Cobertura de valuación — plan del 2026-11-25

Pedido del owner: resolver por qué V y BRK-B no se valúan, si todos los
métodos están cubiertos y por qué tantas corridas quedan en «Requiere
revisión». Medido sobre Production (Neon y MCP) con `valuation:assess
--offline` y siete pedidos SEC; sin código.

| Ticker                   | Dónde frena hoy                                                                                                 | Slice                |
| ------------------------ | --------------------------------------------------------------------------------------------------------------- | -------------------- |
| V                        | `structural_inputs` sin `diluted_shares`: desde 2009 publica acciones y EPS sólo por clase                      | `F6-49`              |
| BRK-B                    | `insurer` (SIC 6331) sin `common_book_equity, roe`; `financial-filing-evidence` da `table_missing_or_ambiguous` | `F6-50`              |
| GOOGL                    | `requires_review` sin control visible: lo trae `terminal_value_share` del escenario bull                        | `F6-51` (hecho)      |
| GE                       | `LineageReadLimitError`: un segmento de linaje pasa las 1.000 revisiones y la evaluación no termina             | `F6-52` (hecho)      |
| PSX                      | `commodity` sin `operating_income` con una ventana bajada el 2026-10-29 con otra selección                      | `F6-52` (hecho)      |
| HOOD                     | SIC 6211 dentro del rango financiero sin perfil: `missing_classification_evidence`                              | `F6-53` (hecho)      |
| TSM, ASML, NVO, SPOT, NU | `unresolved_ticker`: 20-F o 40-F negados por la ADR 0084                                                        | `F6-55`–`F6-56`      |
| CRWD, MRNA               | la última negativa (`distressed`, `method_not_implemented`) es vieja: hoy evalúan `loss_making`                 | revaluar, sin código |

- «Requiere revisión» en Production: 13 de las 23 últimas corridas. Once son
  estructurales: `growth_model_experimental` (LLY, MELI, PLTR, DDOG, META,
  NVDA, MU, MSFT) y `cycle_model_experimental` (CAT, F, TSLA) se registran
  siempre fallados. Las otras dos pasan el 85 % de valor terminal: AMZN en el
  caso base y GOOGL sólo en bull (LLY y MELI también lo pasan). Graduar los métodos experimentales exige medirlos contra
  algo y no se planifica acá.
- Ningún banco ni aseguradora tiene corrida en Production; `F6-50` mide JPM y
  PRU como control.
- Distress (APV) y holdings (SOTP) siguen diferidos: CRWD y MRNA ya no son
  distress, y para BRK el owner eligió la opción (a), aseguradora en modo
  screening, el 2026-11-25.

#### `F6-49` — acciones por clase y base «as-converted» (cerrado el 2026-11-25)

- Estado: `done`
- Acciones diluidas (`diluted-shares-reconciled-1.0.0`): sin un conteo sin
  dimensiones en la serie, el job lee el instance del 10-K del último ejercicio
  (`sec-xbrl-share-facts-1.0.0`: acciones, USD, USD por acción y `pure`, con su
  `decimals`) y toma el único conteo cuyo EPS diluido reproduce la utilidad
  dentro del redondeo impreso: las diluidas de una clase (`class_diluted`), las
  sin dimensiones, o las básicas cuando el EPS diluido sin dimensiones las
  concilia (`basic_reconciles_diluted_eps`, ExxonMobil). Ninguno o dos se
  nombran. Prueba el CIK vigente y después sus antecesores declarados: el 10-K de
  FY2025 de ExxonMobil es de la sociedad anterior. El perfil de completitud las
  cuenta y las congela sólo cuando se usan (`completeness-profile-1.4.0`); sin
  ellas sigue `1.3.0` byte por byte. `pnpm valuation:assess` sin `--offline`
  muestra la conciliación o su motivo.
- Carátula convertida (`shares-outstanding-classes-1.1.0`): para un CIK que
  declara su conversión (Visa, en `DECLARED_SHARE_CLASS_CONVERSIONS`), cada clase
  pesa la tasa que el mismo filing etiqueta en su extensión, la clase valuada pesa
  uno, lo que convierte fuera de la carátula (las preferentes) entra con sus
  acciones «as-converted», y el total tiene que quedar a 1 % o menos del total
  «as-converted» del filing. Sin declaración, `1.0.0` no cambia.
- No controlantes en cero con evidencia (`noncontrolling-interest-evidence-1.0.0`,
  enmienda del 2026-11-25 a la ADR 0054): con el patrimonio sólo publicado
  incluyéndolos, el estado de patrimonio del filing del cierre del balance tiene
  que sumar el total sin componente de no controlantes. Apareció al correr V: sin
  esto su corrida era `rejected` por `required_inputs_present`.
- Capex (`sec-core-concepts-12.0.0`, `annual-fundamentals-1.9.0`):
  `PaymentsToAcquireProductiveAssets`, `PaymentsToAcquireOtherPropertyPlantAndEquipment`
  y `PaymentsForCapitalImprovements`, después de
  `PaymentsToAcquirePropertyPlantAndEquipment`, sin sumar.
- Medido antes de codificar, en Production (187 filers): 7 sin diluidas sin
  dimensiones (V, BRK, HSY, STZ, SJM, XOM y su holding) y 43 sin el capex de
  PP&E; las alternativas cubren 31 (27 con `ProductiveAssets`: AMZN, NVDA, HD,
  PEP, GE…); los otros 12 son sobre todo bancos y aseguradoras. Carátula
  convertida de V contra su total: −0,19 % (10-K) y −0,16 % (10-Q), la recompra
  entre el cierre y la carátula.
- Medido en una réplica de la base personal con el worker real (descarga e IA):

  | Ticker | Antes                    | Después                                  | Valor  | Cierre 11-24 | P/V  |
  | ------ | ------------------------ | ---------------------------------------- | ------ | ------------ | ---- |
  | V      | `missing_required_input` | `requires_review` (margen terminal 61 %) | 524,03 | 416,78       | 0,80 |
  | HSY    | sin diluidas             | `computed`                               | 117,89 | 176,56       | 1,50 |
  | STZ    | sin diluidas             | `computed`                               | 211,66 | 137,33       | 0,65 |
  | XOM    | sin diluidas             | `requires_review` (ciclo experimental)   | 75,24  | 158,23       | 2,10 |

  V: clase A, 1.907 M diluidas (residuo 9,76 M contra 16,2 M de redondeo),
  carátula convertida 1.863,4 M, industria `financial-svcs-non-bank-and-insurance`
  resuelta por la IA, rigor `standard`; bear 508, bull 2.324. SJM queda
  `distressed` sin método: no es un problema de acciones.

- Replay: 21 de 21 corridas de la réplica reproducidas.
- Gates: 4.894 unit, 256 de integración, lint, tipos, formato y build.

#### `F6-50` — aseguradora sin patrimonio común publicado (BRK) (cerrado el 2026-11-25)

- Estado: `done`
- Decisión del owner (2026-11-25): opción (a), BRK como aseguradora en modo
  screening; holding/SOTP sigue diferido.
- `financial-xbrl-evidence-1.0.0` (enmienda del 2026-11-25 a la ADR 0061): si el
  lector HTML de JPM y PRU no reconoce el 10-K, la base sale de su instance
  XBRL. Patrimonio de la controlante con las preferentes **publicadas** en cero,
  utilidad que un EPS básico reproduce, distribuciones del flujo de fondos (una
  no publicada es cero sólo si el patrimonio limpio cierra a 2 % de la utilidad)
  y capital estatutario, siniestros o previsión como diagnósticos fechados. El
  texto del capital dice que el patrimonio valuado es el consolidado del grupo.
- El armado financiero ya no se detiene en `employee_equity_not_proposed`: sin
  transcripción ni XBRL, las opciones quedan `not_subtracted`, como en el FCFF.
- El `deadline_exceeded` del instance de BRK fue una SEC lenta: 13,5 MB en 12 s
  al repetirlo, dentro de los 30 s del egress. No se tocó el límite.
- Medido en una réplica de la base personal con el worker real:

  | Ticker | Camino            | Valor  | Cierre 11-24 | P/V  | Revisión por                                   |
  | ------ | ----------------- | ------ | ------------ | ---- | ---------------------------------------------- |
  | BRK-B  | XBRL (nuevo)      | 393,38 | 577,21       | 1,47 | modelo experimental, riesgo país por domicilio |
  | JPM    | HTML (sin cambio) | 171,28 | 317,10       | 1,85 | ídem                                           |
  | PRU    | HTML (sin cambio) | 109,91 | 119,14       | 1,08 | ídem                                           |

  BRK: patrimonio 717.419 M (649.368 M), utilidad 66.968 M, payout 0, residuo
  del patrimonio limpio −53 M, ROE 9,8 % contra un costo de 8,4 %, rigor
  `screening`, opciones `not_subtracted`. Es la primera vez que un banco o una
  aseguradora llega a una corrida por el job; en Production no había ninguna.

- `/valuacion/BRK-B` y `/valuacion/JPM` renderizan sus corridas sobre la réplica.
- Replay: 19 de 19 corridas de la réplica reproducidas.
- Gates: 4.902 unit, 256 de integración, lint, tipos, formato y build.

#### `F6-51` — «Experimental» no es «Requiere revisión» (cerrado el 2026-11-25)

- Estado: `done`
- `run-review-1.0.0` (`src/modules/valuation/domain/run-review.ts`): una lectura
  pura del estado guardado que separa el rótulo del método
  (`growth_model_experimental`, `cycle_model_experimental`,
  `financial_model_experimental`, `reit_model_experimental`, tomado del control
  que la corrida guardó, no del nombre del método) de los controles de revisión
  que fallaron, cada uno una vez con sus casos (`base`, `bear`, `bull`). Marcas:
  `computed`, `experimental`, `requires_review` (o las dos últimas juntas) y
  `rejected`. Un `requires_review` guardado sin causa legible conserva la marca.
  No toca el estado guardado, el snapshot ni los hashes.
- Lista (`valued-companies-1.1.0`): cada fila trae `review`; la columna Estado
  muestra «Experimental» (neutro, ícono de matraz) y «Requiere revisión» (ámbar)
  por separado.
- `/valuacion/[ticker]`: el encabezado usa las mismas marcas; el aviso dice
  «Método experimental» cuando es la única causa y, si hay controles, los nombra
  con su caso («Peso del valor terminal (bull)»). La tabla de policy checks une
  base, bear y bull en una fila por control («No pasó en bull») y los rótulos
  del método se leen «Rotula el método · Experimental». Se nombraron los
  controles de crecimiento que faltaban en `labels.ts`.
- MCP (`portal-mcp-tools-1.2.0`): `review` en la lista y en el detalle (marcas,
  `experimentalModel`, controles con `origins`); `failedChecks` del detalle FCFF
  suma bear y bull con `origins`. `status` sigue siendo el guardado.
- Accesibilidad de paso: seis tablas de la página (múltiplos, P/E por ejercicio,
  consenso, forward P/E por cierre y las dos del contexto de pares) se volvían
  región desplazable sin nombre en mobile (`landmark-unique`); ahora llevan
  `containerLabel`.
- Medido en Production antes de codificar (23 últimas corridas, 13 en revisión):
  7 sólo experimentales (TSLA, MSFT, MU, CAT, DDOG, META, PLTR), 4
  experimentales con otro control (F, LLY y MELI por valor terminal; NVDA por
  margen terminal), y AMZN (valor terminal en base y bull) y GOOGL (sólo bull)
  sin método experimental. Los escenarios de crecimiento no repiten el rótulo.
- Revisión renderizada sobre Neon con el walkthrough y Playwright, todo `POST`
  bloqueado (sin Server Actions ni gasto): la lista coincide con la medición;
  GOOGL «1 control en revisión: Peso del valor terminal (bull)», MSFT «Método
  experimental», F «No pasó en base y bear». 0 violaciones de axe y sin overflow
  en `/valuacion`, GOOGL, MSFT, F, LLY, AMZN y AAPL a 1440 (también con lo
  plegado abierto) y 390 px.
- Fuera: el historial de corridas, el contexto de pares («n en revisión») y
  `/cuenta` siguen leyendo el estado guardado.
- Gates: 4.919 unit, 256 de integración, 393 E2E con axe, lint, tipos, formato y
  build.

#### `F6-52` — GE y PSX (cerrado el 2026-11-25)

- Estado: `done`
- Lectura de linaje paginada (`lineage-read-pages-1.0.0`): `ObservationRepository.list`
  acepta un cursor por clave `after` (`revision_group_id`, `revision_number`),
  el mismo orden de la lectura, en PostgreSQL y en el doble en memoria. Cada
  segmento se lee en páginas de 1.000 hasta un techo de 20.000 revisiones
  (`MAX_ROWS_PER_SEGMENT`), que sigue fallando con `LineageReadLimitError` en
  vez de truncar. Medido en Neon: GE tiene 1.598 revisiones en 58 conceptos y una
  tanda de 64 pasaba las 1.000; Dell, ON, RCL, TSLA, Broadcom e IBM están entre
  1.400 y 1.600.
- GE (decisión del owner del 2026-11-25): evalúa `high_growth` →
  `fcff_three_stage` y frenaba en `industry_mapping.unmapped` porque su SIC 3600
  —el encabezado del grupo 36— no tiene fila, y ninguna industria del grupo es
  aeroespacial. Declaración del owner por CIK en
  `declared-industry-assignments.ts`: `aerospace-defense` (GE Aerospace desde las
  escisiones de 2023 y 2024). El mapeo del SIC no cambia.
- PSX (decisión del owner del 2026-11-25, opción «suma con control»): su ventana
  era de `sec-core-concepts-9.0.0`. Reprocesada, sigue sin utilidad antes de
  impuestos total ni `OperatingIncomeLoss`: publica sólo la doméstica y la
  extranjera, y el capex en una extensión propia («Capital expenditures and
  investments») que companyfacts no trae. `sec-core-concepts-13.0.0` y
  `annual-fundamentals-1.10.0` leen las dos partes y el impuesto a la tasa federal
  legal de la conciliación como partidas propias; `pretax-income-1.0.0` las suma
  sólo sin total publicado, con un ejercicio entero al 21 % y la conciliación
  ÷ 0,21 a 0,5 % o menos de la suma (si no, `control_missing`,
  `control_mismatch`, `pre_federal_rate_21`, `zero_total`, `currency_mismatch` o
  `legs_missing`). La partida compuesta lleva el concepto
  `derived:PretaxIncomeDomesticPlusForeign`, sin observación propia, la marca
  `pretax_domestic_plus_foreign` y la disponibilidad de la última de sus partes.
  `normalization.facts.pretaxComposition` congela las tres partes sólo cuando se
  usa, `normalization_recomputed` la recalcula y exige que un EBIT derivado de
  ella sea el mismo; un año TTM no la hereda.
- Medido antes de codificar (frames CY2024 de la SEC, 6 pedidos, sobre las 502
  entidades del índice): 28 sin total; 11 con las dos partes, 7 corroboradas por
  la conciliación a menos de 0,05 % (PSX, ORCL, DECK, LH, BR, BK, RJF) y 4 sin
  conciliación (MCD, ITW, PYPL, PFG). Donde hay total y partes (345), la suma da
  exacta en 335; Quest, Iron Mountain y Tesla no, y en los tres la conciliación
  da el total y no la suma.
- Medido en una réplica de la base personal con el worker real (descarga e IA):

  | Ticker | Antes                                     | Después                                         | Valor  | Cierre 11-24 | P/V  |
  | ------ | ----------------------------------------- | ----------------------------------------------- | ------ | ------------ | ---- |
  | GE     | `LineageReadLimitError`                   | `fcff_three_stage`, «Experimental», `screening` | 193,83 | 318,03       | 1,64 |
  | PSX    | sin `operating_income` ni `pretax_income` | `normalized_fcff`, «Experimental»               | 73,60  | 236,95       | 3,22 |

  PSX: utilidad antes de impuestos 2025 compuesta en 5.420 M (1.035 + 4.385;
  conciliación 1.138 M), industria `oil-gas-integrated` resuelta por la IA con
  Tavily, bear 21,08 y bull 373,00; el único control fallado es el rótulo del
  ciclo. GE: industria por declaración; sólo falla el rótulo de crecimiento.

- Replay: 18 de 18 corridas de la réplica reproducidas, las dos nuevas incluidas.
- Gates: 4.936 unit, 257 de integración (el del cursor incluido), lint, tipos,
  formato y build; E2E en CI (sin cambios de UI salvo el rótulo de la marca).

#### `F6-53` — corredores y bancos de inversión (SIC 6211) (cerrado el 2026-11-25)

- Estado: `done`
- Medido antes de codificar (doce pedidos a la SEC, `submissions` y
  `companyfacts` de HOOD, SCHW, GS, MS, RJF e IBKR): los seis son 6211 y mapean a
  «Brokerage & Investment Banking», sin ROC publicado por Damodaran; ninguno
  publica `CommonStockholdersEquity`; GS, SCHW y MS tienen preferentes; payout
  neto 2025 de 103 % (GS) y 110 % (SCHW).
- Decisiones del owner (2026-11-25): perfil `broker_dealer` con exceso de
  retorno (opción recomendada) y payout del trienio con tope en uno. Enmienda a
  la [ADR 0061](../architecture/adr/0061-derived-financial-equity.md).
- `sec-sic-profile-3.0.0`: 6211 → `broker_dealer`, negado donde se niegan los
  demás perfiles financieros. Selección `method-selection-0.7.0` sólo para el
  perfil nuevo; un `broker_dealer` sin evidencia se lee ausente cuando `bank` es
  negativo, así los snapshots con la `2.0.0` se reproducen igual. Migración
  `0058` (con rollback): el check de `valuation_jobs` admite el perfil.
- `financial-xbrl-evidence-1.1.0`: controlante como total menos no controlantes
  (HOOD); preferentes publicadas restadas a los dos cierres, también en la
  extensión del filer (`ms:PreferredStockCarryingValue`); cero por acciones en
  cero o por componentes del patrimonio; utilidad disponible a comunes con el
  puente del EPS, o a 1 % nombrando la asignación a participantes (GS, 55,2 M);
  distribuciones de tres ejercicios por escaleras de conceptos, el año que el
  10-K ya no etiqueta desde `companyconcept` (MS 2023, un pedido), dividendos
  cero por el rodaje exacto de resultados acumulados (HOOD); CET1 con dos ejes
  (GS). Un broker-dealer va directo al XBRL; para él, la ausencia de capital
  regulatorio o previsiones se nombra en vez de bloquear.
- `financial-payout-three-years-1.0.0` y `derivedFinancial.payoutBasis`
  opcional: el policy check recalcula el payout del trienio y exige que su año
  base sean los hechos congelados.
- Página: perfil «Broker-dealer»; el payout dice «tres ejercicios» y, con tope,
  la razón previa.
- Medido en una réplica de la base personal con el worker real (cierre
  2026-11-25):

  | Ticker | Valor  | Cierre | P/V  | ROE    | Payout          |
  | ------ | ------ | ------ | ---- | ------ | --------------- |
  | HOOD   | 15,23  | 65,78  | 4,32 | 22,0 % | 55,1 %          |
  | SCHW   | 34,50  | 93,45  | 2,71 | 20,6 % | 85,3 %          |
  | GS     | 456,43 | 801,03 | 1,76 | 14,9 % | 100,6 % → 100 % |
  | MS     | 82,82  | 167,55 | 2,02 | 16,5 % | 80,9 %          |
  | RJF    | 93,45  | 162,84 | 1,74 | 18,5 % | 69,4 %          |

  IBKR queda `missing_required_input`: no recompra ni publica el concepto, y los
  canjes de su Up-C impiden que el patrimonio limpio cierre.

- Replay: 21 de 21 corridas de la réplica (JPM y PRU incluidas).
- Revisión renderizada sobre la réplica, todo `POST` bloqueado: HOOD, GS y JPM a
  1440 y 390 px, sin overflow y 0 violaciones de axe.
- Gates: 4.955 unit, 257 de integración, lint, tipos, formato y build.

#### `F6-54` — emisores extranjeros (20-F y 40-F) (cerrado el 2026-11-25)

- Estado: `done`
- Medido con 21 pedidos a la SEC (tabla de tickers; `submissions` y
  `companyfacts` de TSM, ASML, NVO, SPOT y NU; instance y documento principal del
  20-F de 2025): los cinco presentan 20-F; TSM, NVO, SPOT y NU en IFRS (TWD, DKK,
  EUR, USD) y ASML en US GAAP en EUR. `companyfacts` no integró los 20-F de abril
  de 2026 de TSM (2 hechos) y NU (ninguno); el instance sí los trae. Ningún 6-K
  tiene XBRL desde 2021: base anual. El ratio del ADS no está en el XBRL (TSM:
  «each ADS represents five (5) common shares» en el texto). Item 4 e Item 5 son
  encabezados en TSM, NVO, SPOT y NU; ASML es un informe integrado.
- Decisiones del owner (2026-11-25), en la
  [ADR 0087](../architecture/adr/0087-foreign-private-issuers.md): valuar en la
  moneda de reporte con su tasa libre de riesgo y convertir sólo el valor por
  acción; tipo de cambio de Yahoo del mismo día; primero SPOT, NVO y TSM, ASML
  después, NU fuera.
- Sin código.

#### `F6-55` — 20-F en IFRS: SPOT (cerrado el 2026-11-26)

- Estado: `done`. NVO pasó a `F6-58` (decisión del owner del 2026-11-26): su
  ADS es un recibo de depósito y pide una constitución propia.
- Fase y dependencia: Fase 6, después de `F6-54`.
- Alcance original: medir antes de codificar la tasa libre de riesgo en EUR, DKK
  y TWD (Damodaran por moneda o diferencial de inflación) y traerla al owner;
  admitir el 20-F de los CIK declarados; selección `ifrs-full`; último ejercicio
  desde el instance del 20-F si `companyfacts` no lo tiene; base anual; ratio del
  ADS declarado con su cita; pares FX de Yahoo; tareas de IA sobre Item 4 e
  Item 5; valor por ADS en dólares en `/valuacion/[ticker]`.
- Controles: `TM-05`, `TM-06`, `TM-08`, `TM-10`, `TM-16`.
- Criterios de aceptación: corrida registrada de los tres en una réplica con el
  worker real, replay de lo existente sin cambios.

- Tasa libre de riesgo medida el 2026-11-25 y decidida por el owner: EUR de la
  curva AAA diaria del ECB a 10 años (3,31 % al 2026-11-24) y DKK del bono
  danés mensual del ECB (3,23 % a octubre; Dinamarca Aaa, spread 0). Para TWD no
  hay fuente oficial legible por máquina: la API del FMI responde 403, la
  OpenAPI de TPEx no publica las tasas benchmark y el banco central sólo
  publica PDF. **TSM sale de este slice** hasta tener una fuente.
- Incrementos: (1) admisión del 20-F declarado y ventana `ifrs-full`; (2) serie
  anual con las reglas de IFRS 16, tasa del ECB, costo de capital en EUR, tipo
  de cambio de Yahoo y valor de SPOT; (3) NVO con su ADS como recibo de
  depósito, DKK y acciones por clase; (4) tareas de IA sobre Item 4 y 5.

**Incremento 1 (2026-11-25).** `followed-filer-eligibility-1.1.0` admite un
20-F sólo para un CIK de `DECLARED_FOREIGN_FILERS`
(`declared-foreign-filers-1.0.0`: Spotify, EUR, acción ordinaria en NYSE); un
20-F no declarado y todo 40-F siguen siendo `foreign_private_issuer`.
`sec-core-concepts-14.0.0` suma 53 conceptos `ifrs-full` medidos en los 20-F de
SPOT, NVO y TSM, guardados con su concepto original: equiparar
`LeaseLiabilities` (IFRS 16, todos los arrendamientos, con su interés ya fuera
del EBIT) o `FinanceCosts` a sus pares de US GAAP es una regla de la serie del
incremento 2, porque capitalizar esos arrendamientos como operativos contaría
dos veces su interés. Un filer de 10-K no cambia lo que guarda, pero su ventana
se baja una vez más por la versión nueva. Medido en una réplica con el worker
real: SPOT se constituyó, bajó precios y `companyfacts` (182 hechos
`ifrs-full` en EUR sobre 32 conceptos, ancla 2025-12-31) y pasó la auditoría
point-in-time (203 cadenas); el job termina en `annual_fundamentals` porque la
serie todavía no lee IFRS. Gates: 4.956 unit, 257 de integración.

**Incremento 2 (2026-11-26): SPOT valuado en EUR.** Decisiones del owner con lo
medido: rendimiento par a 10 años de la curva AAA del ECB (no la spot continua),
intereses sólo de conceptos de interés (`FinanceCosts` nunca), domicilio
declarado para impuesto y CRP, y SPOT en `entertainment` (su SIC 4832 lo ponía
en `broadcasting`, beta 0,32 y D/E 0,86).

- `annual-fundamentals-1.11.0`: cada partida acepta su concepto `ifrs-full`
  después de los `us-gaap`; `LeaseLiabilities` es una partida de arrendamientos
  financieros (deuda, interés ya debajo del EBIT); `Borrowings` es el control
  total de deuda; la D&A se compone de depreciación más amortización sólo sin
  total (`derived:DepreciationPlusAmortisation`); y toda partida monetaria se lee
  sólo en la moneda de los ingresos del último ejercicio. Esa regla también
  corrige dos filers de EE. UU. con papeles comerciales o un instrumento de deuda
  en EUR en la base personal.
- `lease-capitalization-1.1.0` nombra `ifrs16_lease_in_debt` en vez de
  «sin pasivo», y el puente lo declara así; `completeness-profile-1.5.0` cuenta
  el pasivo IFRS 16 en `leases`. Sin IFRS, las dos salidas son las de antes.
- Fuente `ecb-data-portal` (términos: uso libre citando al ECB; derechos
  `allowed`, `approved_personal`, 20 pedidos/día), dataset de referencia
  `ecb.eur-aaa-par-10y` con los últimos diez días por release
  (`ecb-sdmx-csv-1.0.0`, cerrado) y `pnpm risk-free:record`. El registrador de
  releases de Damodaran recibe la fuente como parámetro.
- `cost-of-capital-1.3.0` sólo para una corrida que no es en USD: libre de riesgo
  de la curva al `as_of` (el último dato en o antes, a lo sumo 7 días), neto del
  diferencial de Alemania, y domicilio declarado
  (`country_risk_by_declared_domicile`); `currency_risk_free` y
  `currency_risk_free_stale` lo nombran.
- Tipo de cambio `fx-eur-usd` (`EURUSD=X`) en `benchmark_prices`, ingerido como
  una referencia más. `market-price-comparison-1.1.0` convierte el cierre listado
  al cambio **del mismo día** (`no_fx_at_as_of` si falta) y `price` queda en la
  moneda de la corrida; veredicto, pares y DCF inverso no cambian. El CEDEAR lee
  el cierre listado y pasa el valor a dólares con el mismo cambio
  (`cedear-peso-value-1.1.0`). La página muestra «USD 616,46 ÷ 1,0962».
- `valuation-data-1.2.0`: el job pide la curva (`risk-free-freshness-1.0.0`) y
  el cambio de un emisor declarado en otra moneda; nunca bloquea, y una curva
  nueva pide un job siguiente.
- Medido en una réplica con el worker real (SEC, Yahoo, ECB, Alpha Vantage, sin
  IA porque no hay 10-K): SPOT de cero a corrida en 12 s; ECB 3,286 %,
  Luxemburgo 24,94 % y CRP 0, deuda 1.956 M (notas + IFRS 16), cobertura 61×
  AAA, rigor `screening` (sin mix geográfico, opciones sin restar). Con
  `entertainment`: WACC 6,32 %, valor 427,18 EUR (298–505) contra 562,35 EUR
  (USD 616,46 ÷ 1,0962), P/V 1,32, `computed`. Replay: 19 de 19 en la réplica y
  79 de 80 en Production; la que diverge (GOOGL, rechazada, 2026-11-18) diverge
  igual en `main`. Gates: 5.007 unit, 257 de integración, E2E 393; axe sin
  violaciones en `/valuacion/SPOT` de escritorio y teléfono.
- SPOT no tiene CEDEAR registrado: entró al grafo después del último
  `pnpm cedears:record`.

**Incremento 4 (2026-11-26): el mix geográfico desde el 20-F.** Decisión del
owner con lo medido: el mix ahora y las opciones después (`F6-57`), porque las
de SPOT tienen precio de ejercicio en USD contra una corrida en EUR y su
corroboración usa conceptos `us-gaap`. `locateLatestAnnualReport` toma el
formulario que corresponde al CIK —el 20-F original de un emisor declarado,
nunca su enmienda ni un 10-K— y la tarea del mix compara su tabla con los
ingresos en la moneda de los estados. Los extractores del 10-K ya encontraban la
tabla «Revenue by country» de SPOT y los prompts no cambian. No hizo falta cortar
el Item 4 ni el Item 5: ninguna tarea que corre hoy sobre un 20-F los lee (SPOT
tiene industria declarada) y quedan para `F6-57` y NVO. Medido en la réplica con
el job real: mix aceptado en el primer escalón por USD 0,0011 (EE. UU. 37,6 %,
Luxemburgo 0,1 %, otros países 62,3 % como el resto del mundo ponderado por PIB);
WACC 6,32 → 6,98 %, valor 427,18 → 359,17 EUR (P/V 1,57), rigor `screening` →
`standard`. Replay 22 de 22; gates: 5.010 unit, 257 de integración.

#### `F6-58` — NVO: el ADS como recibo de depósito

- Estado: `queued`
- Alcance, medido en `F6-55`: «NVO» en NYSE es un ADS emitido por JPMorgan
  Chase Bank, N.A. («Each ADR represents one deposited Novo Nordisk B share»).
  Constituir a Novo, su acción B, el ADS como `depositary_receipt` del
  depositario y el programa `adr` 1:1 con su cita; el job pasa del ticker del ADS
  a la acción B por el programa (`subject.depositaryProgramId`) y lee el precio
  del ADS dividido por la razón. DKK con el bono danés mensual del ECB y
  `DKKUSD=X`; acciones A + B (no hay conteo de carátula sin clase); patrimonio
  publicado sólo con no controlantes, que hoy se prueban en cero desde un 10-K.
  Sirve después para TSM (5 acciones por ADS) cuando haya tasa en TWD.

#### `F6-57` — opciones de un emisor IFRS en otra moneda

- Estado: `queued`
- Alcance: transcribir las opciones y unidades del 20-F (nota de pagos en
  acciones), corroborarlas contra `ifrs-full` (`NumberOfOutstandingShareOptions`
  y su precio de ejercicio promedio) y valuarlas en la moneda de la corrida con
  el tipo de cambio del día congelado en el snapshot. Medido en SPOT: 4,67 M de
  opciones a USD 198 contra USD 616, del orden del 2 % del valor.

#### `F6-56` — ASML (20-F en US GAAP y EUR)

- Estado: `queued`
- Alcance: lo de `F6-55` para un 20-F en `us-gaap` con moneda EUR, y las
  secciones de su informe anual integrado por el índice de referencias cruzadas.

#### `F6-48` — beta por mezcla de negocios (cerrado el 2026-11-24)

[ADR 0086](../architecture/adr/0086-business-mix-beta.md), migración `0057`.

- Decisión del owner sobre la tabla de `F6-47`: opción (a), con la IA mapeando
  y el owner decidiendo, y pesos por valor estimado.
- Medido antes de codificar (instance XBRL del último 10-K de las 11
  `fcff_base` de Production, dos pedidos SEC cada una, WACC recalculado con los
  parámetros de cada corrida): la mezcla sólo mueve GLW, GOOGL, AAPL y AMZN;
  WMT, COST, SBUX, KO, MCD y ADBE segmentan por geografía o son una industria,
  y LRCX tiene un segmento. El número lo decide el mapeo: GOOGL 9,5–11,7 %
  según Google Services sea `advertising` o `software-internet`.
- `sec-xbrl-business-lines-1.0.0` lee del instance las líneas de
  `StatementBusinessSegmentsAxis` y `ProductOrServiceAxis` (solas o con
  `OperatingSegmentsMember`) del ejercicio completo; `business-mix-1.0.0` /
  `business-mix-policy-1.0.0` le pide a la escalera un eje, líneas que no se
  solapen y una industria por línea con cita del Item 1 (rechaza líneas no
  ofrecidas, de otro eje, repetidas, claves fuera de la release, citas fuera
  del Item 1 y una suma a más de 2 % de las ventas). Montos siempre del XBRL.
- `damodaran.ev-sales-us` (`psdata.html`); `business-mix-weights-1.0.0`: peso
  = ventas × EV/Sales sobre el total, beta desapalancada corregida por caja y
  D/E ponderadas; `cost-of-capital-1.2.0` sólo con mezcla (sin ella la corrida
  es `1.1.0` byte a byte), `qualitative-decisions-1.2.0` congela la decisión, y
  `wacc_built_from_components` y `qualitative_decisions_drive_cost_of_capital`
  la recalculan. Paso cualitativo `valuation-qualitative-1.1.0` con la cuarta
  tarea; `pnpm valuation:business-mix --ticker <T> [--apply]`;
  `declared-business-mixes.ts` vacío.
- Medido en réplica con el job real, mismo corte (2026-11-24), sin → con
  mezcla, por USD 0,044 en total:

| Ticker | WACC           | Valor/acción    | P/V         | Mezcla por valor                                                                         |
| ------ | -------------- | --------------- | ----------- | ---------------------------------------------------------------------------------------- |
| GOOGL  | 12,00 → 8,70 % | 236,55 → 320,14 | 1,18 → 0,87 | advertising 89 %, computer-services 10,6 %, transportation 0,3 %                         |
| AAPL   | 10,78 → 8,93 % | 181,75 → 208,10 | 1,95 → 1,70 | telecom-equipment 71,8 % (iPhone), computers-peripherals 18,9 %, computer-services 7,9 % |
| AMZN   | 7,49 → 7,64 %  | 140,50 → 149,26 | 1,80 → 1,69 | retail-general 75,1 %, computer-services 13,6 %, advertising 10,4 %                      |
| GLW    | 8,36 → 8,69 %  | 33,97 → 32,91   | 3,00 → 3,10 | telecom-equipment 51,9 %, semiconductor 19,0 % (Hemlock), electronics-general 12,1 %     |

- Lo que dice: GOOGL y AAPL bajan su WACC; AMZN lo sube pero vale más, porque
  la D/E objetivo de la mezcla es mayor y baja el WACC terminal; GLW sube
  porque en la réplica su industria propia (IA) era `electronics-general` y en
  Production `electrical-equipment` (9,52 %): con la mezcla el número deja de
  depender de esa resolución. Mapeos discutibles que el owner puede declarar:
  el iPhone como `telecom-equipment` y la nube (AWS, Google Cloud, servicios
  de Apple) como `computer-services` (EV/Sales 1,48, que los subpondera).
- Evidencia: 4.863 unit, 256 integración, lint, tipos, formato, build, E2E;
  replay de las 20 corridas de la réplica con las tablas de propuestas
  alteradas; revisión renderizada de `/valuacion/GOOGL` desktop y mobile sin
  overflow ni violaciones de axe.
- Pendiente: cargar `damodaran.ev-sales-us` y migrar `0057` en Neon antes del
  merge; evals de la tarea sobre un corpus congelado.

#### `F6-47` — de dónde sale el sesgo precio/valor (medido el 2026-11-24, sin código)

Medido sobre la última corrida de cada empresa de Production con el DCF
inverso de la página (`market-implied-1.1.0`): cuánto tiene que valer **un solo
driver**, con todo lo demás igual, para que el modelo dé el precio. Las 11
`fcff_base` calculadas; la mediana de P/V es 1,92.

| Ticker |  P/V | Industria (β)                |  WACC → exige | Crec. 1–5 → exige | Margen → exige | ROIC terminal |
| ------ | ---: | ---------------------------- | ------------: | ----------------: | -------------: | ------------- |
| GLW    | 4,11 | electrical-equipment (1,30)  |   9,5 → 5,3 % |      3,8 → 48,0 % |  16,8 → 48,7 % | no alcanza    |
| WMT    | 2,31 | retail-general (0,83)        |   7,3 → 5,8 % |      5,3 → 22,4 % |    4,5 → 9,1 % | no alcanza    |
| SBUX   | 2,28 | restaurant-dining (0,94)     |   7,4 → 5,9 % |      9,1 → 22,1 % |   9,0 → 16,6 % | no alcanza    |
| COST   | 2,12 | retail-general (0,83)        |   7,4 → 5,8 % |      8,4 → 23,6 % |    3,9 → 8,2 % | no alcanza    |
| AAPL   | 2,00 | computers-peripherals (1,37) |  10,8 → 6,7 % |      6,7 → 19,9 % |  35,2 → 70,2 % | no alcanza    |
| AMZN   | 1,92 | retail-general (0,83)        |   7,5 → 6,4 % |     12,5 → 28,6 % |  12,7 → 20,1 % | no alcanza    |
| KO     | 1,63 | beverage-soft (0,67)         |   6,7 → 6,5 % |      7,5 → 17,0 % |  30,2 → 45,0 % | no alcanza    |
| GOOGL  | 1,45 | software-internet (1,74)     |  12,0 → 7,8 % |     15,2 → 24,5 % |  37,0 → 50,4 % | 8,6 → 43,9 %  |
| LRCX   | 1,42 | semiconductor-equip (1,44)   |  10,0 → 7,2 % |      7,0 → 13,8 % |  39,4 → 55,5 % | no alcanza    |
| MCD    | 0,95 | restaurant-dining (0,94)     |   7,2 → 7,5 % |       6,2 → 5,5 % |  48,7 → 47,1 % | 17,7 → 15,2 % |
| ADBE   | 0,47 | software-system (1,30)       | 10,2 → 14,6 % |     12,4 → −2,1 % |  35,8 → 17,6 % | 29,3 → 4,8 %  |

Lo que dice:

- **El ROIC terminal no es la fuente.** En 9 de las 11, ni un ROIC terminal de
  500 % llega al precio: con `g` terminal igual a la libre de riesgo (3,96 %) el
  valor terminal tiene techo. La regla de `F6-10` no mueve el sesgo.
- **La tasa que exige el precio** está 1,5 pp debajo de la de la corrida en la
  mediana. Las cuatro brechas más grandes (−2,8 a −4,2 pp: GLW, GOOGL, AAPL,
  LRCX) son exactamente las industrias de β alto (1,30–1,74): una sola beta de
  industria para Alphabet o Apple da un WACC de 10,8–12 %.
- **En las de β bajo** (WMT, COST, SBUX, AMZN, KO) la tasa del modelo ya es
  7,3–7,5 %, y el precio exige crecimiento de 17–29 % anual por cinco años, el
  doble o el triple de su tendencia. Ninguna regla razonable de crecimiento
  llega ahí: es el precio el que está lejos, no un supuesto roto.
- Fuera de `fcff_base`, el camino de crecimiento queda **debajo** del precio
  (MU 0,36, MELI 0,51, NVDA 0,64, LLY 0,90) y los extremos son de mercado
  (PLTR 6,17, TSLA 12,49).

Decisión pendiente del owner, con la tabla: (a) beta por mezcla de negocios
—segmentos del 10-K ponderados, como hace Damodaran con empresas de varias
industrias—, que ataca las cuatro brechas grandes sin perseguir el precio;
(b) no tocar reglas y mostrar en la página la tasa y el crecimiento que exige
el precio como lectura principal del sesgo; (c) otra.

#### `F6-46` — deuda no corriente más préstamos, corroborada (cerrado el 2026-11-24)

[Enmienda de la ADR 0038](../architecture/adr/0038-reported-adjusted-normalization.md#enmienda-del-2026-11-24--no-corriente-más-préstamos-corroborada-f6-46).

- Origen: NFLX se rechazó el 2026-11-24 con `required_inputs_present` sobre
  `bridge.debt`. Publica `LongTermDebtNoncurrent` y etiqueta los vencimientos
  de sus bonos como `ShortTermBorrowings`; ninguna receta cerraba.
- Medido en Neon antes de codificar (sólo lectura). La forma —no corriente más
  préstamos, sin otra partida corriente— aparece en NFLX, TRMB, MSI, MCD (en
  10-Q), JNJ, PEP, CTSH, NKE, AMAT, AMD y CAT. Contra un total publicado:

  | Filer | Cierres | Control                                  | Brecha máxima |
  | ----- | ------: | ---------------------------------------- | ------------: |
  | NFLX  |      10 | `NotesPayable`                           |       0,003 % |
  | TRMB  |       5 | `DebtLongtermAndShorttermCombinedAmount` |           0 % |
  | MSI   |       2 | `DebtInstrumentCarryingAmount`           |       0,011 % |
  | MCD   |       5 | `DebtInstrumentCarryingAmount`           |       0,064 % |
  | AMD   |       1 | `DebtLongtermAndShorttermCombinedAmount` |       −22,7 % |

  El test de `1.0.0` ya rechazaba la forma sin control a propósito (CAT: los
  préstamos son de la financiera). Por eso la receta exige el control.

- `reported-debt-1.3.0`, `noncurrent_plus_short_term`: sólo donde ninguna otra
  regla cierra, con el control dentro del 0,5 % y nombrado en la salida
  (`control`). Papeles comerciales dentro de los préstamos; arrendamientos
  financieros aparte; un control que no cierra deja la deuda `unresolved`.
- `normalization.facts.debtControls`, opcional: viaja sólo si la receta lo usa,
  así que ningún snapshot anterior cambia de hash. La base TTM lee los
  controles del 10-Q cuando su balance es el del trimestre.
- Medido con el código nuevo contra Neon, en memoria y sin escribir: NFLX pasa
  de `rejected` a `computed`, 88,90 por acción contra un cierre de 58,87
  (deuda 15.132 M al 10-Q). MCD y JNJ no cambian (sus recetas cierran). PEP,
  MSI y TRMB no tienen SIC observado todavía: el job lo sondea al valuarlas.
- Gates: unit, lint, tipos, formato y build; replay de las corridas de Neon.

#### `F6-45` — el motivo de un rechazo, legible desde el MCP (cerrado el 2026-11-24)

- Medido: las tres corridas rechazadas de Production (NFLX, DDOG, F) llegaban
  al asistente con `failureCode: policy_check_failed` y `failedChecks: []`. Un
  rechazo no tiene `result`, así que sus reglas nunca estaban en `checks`; la
  página ya mostraba el mensaje, el MCP no.
- `portal-mcp-tools-1.1.0`: `run.failure` con `code`, `message` (el del motor,
  que sólo nombra reglas, `TM-02`) y `subjects`, en lugar de `failureCode`. Sin
  migración: las tres columnas ya existían.
- Lo que dijeron, leído en Neon: NFLX (2026-11-24) `required_inputs_present` y
  `failure_risk_recomputed` sobre `bridge.debt` —deuda sin receta, de ahí
  `F6-46`—; DDOG y F (2026-11-18) `failure_risk_recomputed`, anteriores a
  `failure-risk-1.1.0` (`F6-41`): se revalúan, no hace falta código. META sigue
  con −45 por acción, anterior a `F6-42`.
- Gates: unit, lint, tipos, formato y build.

#### `F6-40` — E2E estable con rutas en streaming (cerrado el 2026-11-24)

- Causa, leída en los logs del primer intento de los PR #158 y #162: en
  `personal-mobile`, `getByText` encontró el aviso «necesita leer la base
  personal» dos veces, uno visible en `<main>` y otro oculto fuera, en el
  `<div hidden id="S:…">` que React deja mientras transmite una ruta con
  `loading.tsx`. El heading, buscado con `getByRole`, nunca falló porque esa
  consulta ignora lo oculto. Era un defecto del test, no del producto: nunca hubo
  dos avisos visibles.
- Reproducción local: un `MutationObserver` mostró el movimiento del contenido de
  `S:1` a `S:0` y de ahí a `<main>` en unos 8 ms; el test original, repetido 40
  veces y con la CPU de Chromium frenada 6×, no falló. Por eso el arreglo no
  depende del orden de los chunks.
- `withinMain(page)` (`tests/e2e/support/streaming.ts`) acota la búsqueda de
  texto a `<main>` en `sectors.spec.ts`, `valuation-result.spec.ts` y el recorrido
  de `runtime-locked.spec.ts`, que pasaba por diario, estadísticas y trade con el
  mismo riesgo. `streaming.spec.ts` fija el DOM que falló: sin acotar cuenta 2,
  acotado encuentra el visible.
- Runbook del gate con la regla. E2E: 393 aprobadas y 3 omitidas.

#### `F6-44` — lo presentado después de la última descarga (cerrado el 2026-11-24)

[Enmienda de la ADR 0051](../architecture/adr/0051-on-demand-valuation-data.md#enmienda-del-2026-11-24-lo-presentado-después-de-la-última-descarga-f6-44).

- Medido antes de codificar en Production (sólo lectura y 21 requests de
  `submissions`): de 21 empresas valuadas, 7 tenían un periódico posterior a lo
  guardado —AAPL y SBUX un 10-K; GOOGL, AMZN, MCD, DDOG y PLTR un 10-Q—, 14 sólo
  8-K y ninguna tenía marca en `ingestion_refresh_state`.
- `valuation-data-1.1.0`: parte `filings` (`current`, `refreshed`,
  `not_in_companyfacts`, `pending`, `failed`), opcional, sin migración (`data_step`
  es `jsonb`); `1.0.0` sigue leyéndose. Sólo `refreshed` cuenta como «bajó algo»;
  nunca bloquea.
- El job corre el refresh de la ADR 0022 como job durable de un item
  (`sec_companyfacts_refresh`) con la ventana presente y vigente, en un job que
  puede bajar y sólo para el CIK pedido. `filingsStepFromRefresh` lee qué vio el
  sondeo y qué publicó la descarga.
- `sec-refresh-probe-1.1.0`: un 10-K/10-Q original nuevo que no está en
  `source_documents` después de la descarga no mueve la marca
  (`periodicFilingMissing`); vale también para `pnpm fundamentals:refresh`.
- El runner y la página dicen en una línea qué informe se bajó, o que se valuó con
  lo guardado porque la SEC no respondió o companyfacts todavía no lo trae.
- Réplica de la base personal con el worker real: AAPL valúa con el 10-K de FY2026
  (consenso `used`, 181,75 contra 151,76) y el pedido siguiente gasta 1 request y
  queda `current`; GOOGL (selección marcada vigente en la réplica para aislar el
  sondeo) `refreshed` por el 10-Q del 2026-10-29, continuación con base TTM y
  corrida `computed`; con la SEC frenada, `pending` y la corrida se registra igual.
- Gate point-in-time aprobado y replay 21 de 21 en la réplica. Gates: 4.813 unit,
  251 de integración, lint, tipos, formato, build y E2E.
- Lo que queda: la primera valuación de cada filer después del merge redescarga
  companyfacts una vez (`never_probed`). Un 8-K nuevo también redescarga, como en
  la ADR 0022.

#### `F6-39` — crecimiento cercano desde el consenso (cerrado el 2026-11-19)

Decisiones del owner con la tabla medida a la vista:
[ADR 0085](../architecture/adr/0085-consensus-near-term-growth.md).

- Medido antes de codificar sobre las 11 corridas `fcff_base` de Production
  con el consenso capturado ese día (12 pedidos de Alpha Vantage a la base
  local). **El consenso no explica el sesgo de precio contra valor**: la
  mediana pasa de 1,92 a 1,91. Mejora LRCX (1,42 → 0,99), GOOGL y GLW;
  empeora KO (1,63 → 1,95) y SBUX. El owner eligió usarlo igual con la forma
  IB, que pone el consenso en los años 1–2 y vuelve a la tendencia desde el 3.
  Las otras formas medidas daban 1,87 y 1,74.
- `derived-assumptions-3.0.0` y `consensus-revenue-path-1.0.0`: un camino de
  niveles de ventas FY0 → FY1 → FY2 en el calendario fiscal de la empresa,
  interpolado geométricamente. Con base anual da exactamente FY1/FY0 − 1 y
  FY2/FY1 − 1. Con base TTM arranca de las ventas TTM: aplicar la tasa del
  ejercicio contaba dos veces lo ya crecido (LRCX 52 % contra 41,7 %, KO +5 %
  contra −3,5 %). Desde el año 3 es `2.0.0`.
- Bear y bull en los años 1–2 con el mínimo y el máximo de los analistas.
- Sin consenso utilizable la corrida es `2.0.0` salvo la versión, y nombra el
  motivo: `no_consensus`, `stale_consensus` (más de 7 días contra el `as_of`),
  `insufficient_horizons`, `fiscal_year_gap`, `revenue_incomplete`,
  `non_positive_revenue` o `currency_mismatch`.
- El snapshot congela la decisión. `assumptions_derived_recomputed` la vuelve
  a decidir: captura no posterior al corte, revisiones no posteriores a la
  captura, alineación y moneda. Sólo `fcff_base`: cíclicas y crecimiento
  siguen en `2.0.0`, y una `3.0.0` en una cíclica se rechaza.
- El job pide el consenso en su paso de datos (`consensus`, opcional en
  `valuation-data-1.0.0`) con la regla de la página. Espera hasta un minuto y
  nunca bloquea. Una captura nueva es «bajó algo» y la continuación la ve.
- `market-implied-1.1.0`: el DCF inverso resuelve el crecimiento también
  sobre la forma `3.0.0`.
- La tarjeta «De dónde salen los supuestos» muestra el consenso (ejercicio,
  analistas, promedio y rango en una sola magnitud, captura y regla) o el
  motivo por el que no se usó.
- Réplica con el worker real: AMZN pasó del precio viejo a `3.0.0` usado
  (crecimiento 15,96 % y 15,74 %, tendencia 12,51 % desde el año 3). Vale
  140,33 contra 134,58 con `2.0.0` y su replay reproduce. AAPL queda
  `fiscal_year_gap`, porque la historia guardada no tiene el 10-K de FY2026.
  De ahí sale `F6-44`.
- Revisión renderizada a 1366 y 390 px sin overflow; axe limpio en
  escritorio. En mobile, `landmark-unique` cae en una tabla de otro bloque de
  la página que este slice no toca.
- Replay: 17 de 17 en la réplica y 58 de 59 en Neon (la de GOOGL ya
  conocida).

#### Cobertura de valuación — decisiones del owner del 2026-11-18

Pedido del owner: «que se pueda valuar todo lo que sea posible». Aprobó las
propuestas siguientes, medidas en Production después de `F6-32`:

- `F6-33`: la [ADR 0084](../architecture/adr/0084-followed-filers-outside-sp500.md)
  aceptada, constitución a pedido (opción 1).
- `F6-34`, PLTR: con EBIT negativo la cobertura no mide nada. En esos años, el
  interés se compara contra las ventas, con un umbral a medir (propuesto 0,5 %).
- `F6-35`, CRWD: sólo publica `LongTermDebtNoncurrent` (745 M, bonos 2029),
  sin cronograma ni porción corriente. La receta «sólo no corriente» se
  nombra en el snapshot. Es una excepción declarada a «no deducir deuda de una
  ausencia».
- `F6-36`, DDOG: los convertibles no entran en ninguna receta. Se miden sus
  conceptos antes de codificar.
- `F6-37`, RDDT: con menos de cinco años de precios, la volatilidad usa toda la
  historia desde dos años y se nombra.
- `F6-38`: investigar F (`failureRisk`) y MCD (`pretax_income_not_reported`).
- `F6-39`: supuestos derivados `3.0.0` con el consenso guardado
  (`revenue_average`) como crecimiento cercano. El sesgo medido de
  precio/valor viene del crecimiento histórico, no del ROIC terminal.
- `F6-40`: el flake del E2E que falló en los PR #158 y #162.

#### `F6-01` — corrida por ticker encolada (cerrado el 2026-10-21)

Estado del slice: `done`. No cierra el gate de la Fase 6: no hay una valuación
completa persistida. `F6-02` queda `ready`.

- Regla `valuation-job-1.0.0`. Tabla `valuation_jobs` (migración `0031`), un job
  abierto por ticker normalizado. Estados `queued`, `running`, `completed`. Un
  arranque de más de dos minutos se retoma con otro token; el cierre exige el
  token que reclamó.
- El worker resuelve el ticker al corte del encolado (`as_known`, versiones
  cerradas incluidas) y corre `assessCompany` sobre lo guardado. No abre la red,
  no llama al modelo y no escribe `valuation_runs`: no hay snapshot de supuestos.
- Huecos: `unresolved_ticker`, `ambiguous_ticker`, `identity_conflict`,
  `cik_missing`, `annual_fundamentals` (el gancho de `F6-05`), `unsupported_method`,
  `snapshot_not_assembled` y `assessment_failed`.
- `enqueueValuation` ([ADR 0045](../architecture/adr/0045-ticker-valuation-job.md)):
  modo resuelto en el request; esquema ticker más intento `enqueue` o `status`;
  respuesta de códigos. El render de `/valuacion` no abre PostgreSQL. Un runtime
  trabado muestra la negativa. La vista pública no lleva UUIDs, SQL ni el token.
- Controles: `TM-03` para esta frontera, `TM-07` (consultas parametrizadas,
  `limit 1`), `TM-12` (el ticker inválido no se repite; el resultado es texto).
  `TM-10` no se ejerce: no hay socket.

Evidencia:

- 2.861 unit y 209 integration. El contrato del store corre en memoria y en
  PostgreSQL: segundo encolado del mismo ticker, job cerrado que permite otro,
  cierre con token ajeno y retoma de un arranque viejo.
- Tipos, lint, formato y build Turbopack pasan. `/valuacion` queda dinámica.
  185 E2E pasan, 2 omitidos; axe en personal y trabado; 724 archivos de `.next/`
  sin centinelas. Detector de Impeccable sobre la página, el formulario, la home
  y la sidebar: sin hallazgos.
- En el runtime personal, AAPL termina en `snapshot_not_assembled` (perfil no
  financiera madura, `fcff_base`, rigor estándar) y ZZZZ en
  `unresolved_ticker`. Un CIK no se encola y la página no lo repite. Sin valor
  por acción y sin red.
- Migración `0031` aplicada en la base de test por la suite y en la personal con
  `pnpm db:migrate`. Rollback pareado: se niega si hay filas.

#### `F6-07` — supuestos derivados de lo guardado (cerrado el 2026-10-21)

Estado del slice: `done`. Abierto el 2026-10-21 a pedido del owner, que eligió
derivar los supuestos por código antes de `F6-02`, porque sin corridas no hay
historial que listar. No cierra el gate de la Fase 6: la superficie del valor es
`F6-03` y la ingesta bajo demanda `F6-05`. `F6-02` queda `ready`.

- Regla `derived-assumptions-1.0.0` ([ADR 0046](../architecture/adr/0046-derived-valuation-assumptions.md)):
  diez años; crecimiento desde el CAGR de tres a seis ejercicios consecutivos,
  margen y sales-to-capital ajustados del ejercicio base, impuesto aplicado →
  marginal y WACC → terminal en los años 6–10; terminal con `g` igual a la libre
  de riesgo y ROIC igual al WACC terminal; sin escenarios.
- `ValuationInput.derivedAssumptions` congela la historia de ventas y
  `assumptions_derived_recomputed` reconstruye períodos, terminal y sensibilidad.
  Opcional: los snapshots anteriores conservan checks y hashes; motor
  `fcff-1.6.0` y metodología `0.12.0` sin cambios.
- `valuation-snapshot-1.0.0` arma el snapshot desde la evaluación, la
  transcripción de opciones aceptada al corte, la carátula y la serie de precios.
  Activos no operativos y otras claims se declaran ausentes con el nombre de la
  regla.
- `valuation-job-1.1.0` (migración `0032`): `run_recorded` con la corrida y su
  estado, o `snapshot_not_assembled` con el motivo. La vista devuelve el estado
  de la corrida, nunca su ID ni su valor.
- Controles: `TM-05` (lo que falta se nombra, nunca cero), `TM-06` (todo se lee al
  corte del job, la carátula posterior no se ve), `TM-16` (la corrida rechazada
  también se registra, y se reproduce).

Evidencia:

- 2.883 unit y 210 integration. El contrato del store cierra con corrida y
  con motivo en memoria y en PostgreSQL, con la FK a `valuation_runs`.
- Tipos, lint, formato y build pasan. 185 E2E con axe (2 omitidos).
  Detector de Impeccable sobre el formulario: sin hallazgos.
- Réplica de la base personal, 2026-10-21: AAPL y AMZN terminan `run_recorded`
  `computed`, sin checks fallados, y `pnpm valuation:replay` reproduce los dos
  hashes. GOOGL frena en `employee_equity_not_proposed` (la escalera no encontró
  la nota) y JNJ en `base_margin_unavailable`. Tres transcripciones de opciones
  costaron USD 0,015.
- La base personal no tiene transcripciones de opciones: hoy toda empresa
  `fcff_base` frena ahí, nombrado.
- Migración `0032` aplicada en test por la suite, en la réplica y en la personal.
  El rollback se niega con filas `1.1.0` y, sin ellas, reconstruye el enum.

#### `F6-02` — historial de corridas (cerrado el 2026-10-21)

Estado del slice: `done`. No cierra el gate de la Fase 6. `F6-03` (superficie
del resultado) queda `ready`.

- [ADR 0047](../architecture/adr/0047-valuation-run-history.md): refrescar es
  volver a encolar; `valuation_runs` es append-only y un snapshot idéntico
  devuelve la misma corrida. Sin migración.
- `listCompletedByTicker` con techo de 20 en los dos almacenes (`TM-07`).
- `valuation-run-comparison-1.0.0`: `same_run` por hash, o las secciones que
  cambiaron (ventas base, normalización, capitalización, costo de capital,
  industria o mix, método o rigor, fracaso, opciones, puente, supuestos,
  versiones, identidad), con el corte aparte. Nunca compara el resultado.
- `loadValuationHistory`: modo en el request, esquema de un solo campo,
  respuesta de códigos y fechas, sin IDs ni valores (`TM-03`). `TM-06`: cada
  fila dice su corte; `TM-16`: nada se sobrescribe.
- `/valuacion` muestra la tabla al terminar un pedido.

Evidencia:

- 2.900 unit y 211 integration; el contrato del store lista en memoria y en
  PostgreSQL. Tipos, lint, formato y build; 185 E2E con axe (2 omitidos).
- Corregido de paso: el contrato de `F6-07` compartía la corrida demo con la
  suite de corridas, que la borra; según el orden fallaba por la FK. Ahora
  registra una corrida de una entidad propia. Dos corridas seguidas: 211 de 211.
- Réplica con build servido: catorce refrescos de AAPL, «Primera corrida» y
  después «sólo el corte; los datos no cambiaron». 21 kB por corrida. Axe
  escritorio y móvil sin hallazgos nuevos (`region` en la sidebar y el hover del
  botón primario ya estaban). Una transcripción costó USD 0,0006.

**Replanificación del 2026-10-21.** Con la primera corrida real a la vista
(AAPL 143,82 USD contra 333,02 USD de cierre), el owner revirtió la decisión de
`F6-03` de no mostrar el precio: un valor que no se contrasta con el mercado no
sirve para decidir. Se abren cuatro issues antes de `F6-05`: `F6-09` (precio y
DCF inverso), `F6-10` (supuestos derivados `2.0.0`), `F6-11` (lectura
cualitativa de la IA sobre lo que exige el precio) y `F6-12` (flujo de
valuación en un solo lugar). `F6-05` pasa a `queued` detrás de ellos. El año
base TTM desde 10-Q queda nombrado como límite de `F6-10`, porque cambia toda
la normalización.

#### `F6-14` — leer los conceptos que los filers usan de verdad (cerrado el 2026-10-22)

Estado del slice: `done`. `F6-15` queda `ready`; `F6-16` y `F6-08` quedan
`queued`, en ese orden, con las decisiones del owner registradas.

Decisiones del owner del 2026-10-22, después de medir los frenos de `F6-13`:
los intereses aceptan el neto cuando es gasto y después lo pagado; la deuda
vale cero sólo con evidencia (`F6-15`); sin transcripción de opciones, el XBRL
del mismo 10-K y, si no hay, la corrida sin restar opciones (`F6-16`).

- Medición previa ([ADR 0053](../architecture/adr/0053-reported-concept-coverage.md)):
  companyfacts de 80 empresas del índice, sin IA ni escrituras. De 76 no
  financieras, 32 resolvían deuda, intereses, EBIT y D&A; con los conceptos que
  usan de verdad, 51.
- `sec-core-concepts-6.0.0` suma siete conceptos; `annual-fundamentals-1.3.0`
  los lee como alternativas o partidas propias: vencimientos con arrendamientos
  financieros, D&A con acreciones, e intereses de la deuda, de arrendamientos,
  neto y pagado.
- `interest-expense-1.0.0`: bruto → deuda + arrendamientos → neto si es gasto →
  pagado, con la base nombrada. `fundamental-profile-signals-1.1.0` la usa para
  la cobertura y para el EBIT de respaldo, y `completeness-profile-1.3.0` cuenta
  ese EBIT. La cobertura lleva `interestBasis` sólo cuando no es el bruto, y el
  costo de capital la declara; una corrida con el bruto no cambia su hash.
- La corrida re-baja companyfacts una vez cuando la ventana guardada se bajó con
  otra selección (`selectionOutdated`). Una ventana vieja nunca frena: el job que
  continúa no la reemplaza, y una fuente ocupada deja valuar con lo que hay.
- Controles: `TM-05` (ninguna base inventa un cero: sin base, `null`), `TM-06`
  (la re-descarga publica sólo lo nuevo, con su disponibilidad), `TM-10` (una
  re-descarga por empresa, con la admisión de la ADR 0020) y `TM-16` (la base de
  los intereses y la re-descarga quedan en la corrida y en el job).

Evidencia:

- 3.038 unit y 220 integration; formato, lint, tipos y build; 204 E2E con axe
  (2 omitidos).
- Réplica de la base personal, worker real, doce empresas:
  - **WMT, CDW, GD, IEX y AAPL** con corrida `computed`, y ZBH en
    `requires_review`. Antes ninguna salvo AAPL: WMT por la cobertura, las
    otras por intereses que no eran brutos; IEX con lo pagado.
  - KO ya resuelve su deuda; la frena la transcripción de opciones, como a WM y
    Cencora (`F6-16`).
  - NKE se clasifica (`non_financial_mature`) y frena en
    `base_margin_unavailable`: el EBIT del puente es `F6-15`.
- Un error encontrado en la réplica y corregido antes de cerrar: la declaración
  de la base `interest_paid` se armaba por plantilla y no existía, y el job de
  NKE terminó en `assessment_failed`. Ahora es un mapa explícito con test.

#### `F6-15` — deuda cero con evidencia y EBIT sin resultado operativo (cerrado el 2026-10-22)

Estado del slice: `done`. `F6-16` queda `ready`; `F6-08` sigue `queued`.

Decisiones del owner del 2026-10-22, después de medir la regla de la ADR 0053
contra la muestra de 80 empresas y la réplica: la regla literal daba cero sólo a
Intuitive y Align, dejaba afuera a Vertex, Deckers y Expeditors, y le daba
**deuda cero a D.R. Horton**, que debe ~5.000 M en `NotesPayable` y capitaliza
sus intereses. El owner eligió la regla refinada con guardia y la banda más alta
para quien no paga intereses ([ADR 0054](../architecture/adr/0054-zero-debt-evidence-derived-ebit.md)).

- `sec-core-concepts-7.0.0` y `annual-fundamentals-1.4.0`: catorce conceptos de
  **guardia** —cronograma de vencimientos, pagarés, línea de crédito, totales
  con arrendamientos— que ninguna receta suma; cada uno partida propia. La serie
  lee 68 conceptos, así que el lector parte la lectura en tandas de 64.
- `zero-debt-evidence-1.0.0`: cinco ejercicios con ventas, sin préstamos ni
  guardia distintos de cero, e intereses nulos o con cobertura en la banda más
  alta de la tabla de la corrida. Se congela en
  `normalization.facts.zeroDebtEvidence` sólo cuando se usa.
- `reported-debt-1.1.0`, sólo sin receta y con evidencia: `finance_leases_only`
  o `zero_with_evidence` (claim `declared_absent` con la regla). Con receta, la
  salida es la de `1.0.0` byte por byte.
- Sin intereses en la evidencia, la cobertura es el piso de la banda más alta
  (`no_interest_expense`, declaración `coverage_no_interest_expense`). El check
  `zero_debt_evidence_consistent` exige que el piso sea la fila y la release del
  `company_default_spread` de la corrida; sin evidencia, el check no existe.
- `ebit-from-pretax-1.0.0`: sin `OperatingIncomeLoss`, el puente toma el
  resultado antes de impuestos más `netInterestForEbit`, congelado en
  `capitalization.ebitDerivation` y recalculado por `capitalization_recomputed`.
- El rigor baja sin regla nueva: `cash_and_debt` no se cumple sin deuda
  publicada. Motor `fcff-1.6.0` y metodología `0.12.0` sin cambio: los campos
  nuevos son opcionales.
- Superficie: el libro de ajustes dice cuándo el EBIT es derivado y cuándo la
  deuda salió de la evidencia; la declaración nueva tiene su etiqueta.
- Controles: `TM-05` (cero sólo con evidencia y guardia; D.R. Horton queda sin
  resolver), `TM-06` (la evidencia es de los ejercicios visibles al corte, cada
  hecho de su cierre) y `TM-16` (evidencia, piso y derivación congelados y
  recalculados).

Evidencia:

- 3.075 unit y 220 integration; formato, lint, tipos y build; 204 E2E con axe
  (2 omitidos).
- Réplica, worker real, once empresas:
  - **ADP y ETN** con corrida `computed` y EBIT derivado (base `gross`); AAPL
    `computed` como control. Antes, ninguna de las dos.
  - **ALGN, DECK y EXPD** resuelven deuda cero con evidencia y el costo de
    capital (ALGN en la banda Aaa sin intereses, rigor `standard` por
    `cash_and_debt`); frenan en `employee_equity_not_proposed`, que es `F6-16`.
  - **NKE** pasa el margen base con EBIT derivado (base neta) y frena en
    `shares_outstanding_unavailable`: la carátula publica las acciones por
    clase. **MRK** frena en las opciones (`F6-16`).
  - **DHI** queda `no_recipe` con `borrowing_reported`: la guardia funciona.
  - **VRTX** no cumple la evidencia (`interest_material`): en 2024 tuvo pérdida
    operativa —el cargo de Alpine— con intereses. **ISRG** se clasifica
    `high_growth`. Ninguno de los dos frena por deuda.
  - Las 16 corridas guardadas de AAPL, AMZN, WMT, GD, ADP y ETN se reproducen,
    incluidas las anteriores al slice.
- Límites nombrados: la guardia es una lista de conceptos; acciones por clase en
  la carátula (NKE); intereses de arrendamientos financieros en un año de
  pérdida (VRTX).

#### `F6-16` — opciones de empleados robustas (cerrado el 2026-10-22)

Estado del slice: `done`. `F6-08` queda `ready`.

Decisión del owner del 2026-10-22: sin plazo en companyfacts, las opciones del
XBRL se valúan a diez años, el plazo contractual y su cota superior
([ADR 0055](../architecture/adr/0055-employee-options-fallback.md)).

- Diagnóstico sobre los nueve 10-K, antes de cambiar nada: ALGN, DECK, MRK y
  COST no encontraban la nota (filas de saldo que el extractor no leía; Costco
  anclaba en el estado de patrimonio); KO tiene dos escalas; HD rotula «Fiscal
  2025» el ejercicio que cierra en febrero de 2026; WM, EXPD y Cencora tienen la
  tabla y los modelos se abstienen o la policy rechaza.
- `sec-10k-equity-compensation-1.2.0`: «Outstanding December 31, 2025»,
  «Nonvested, March 31, 2026», «Unvested as of …», «Outstanding at the end of
  2026», y el estado de patrimonio puntúa cero. Los nueve recortan su nota.
- `employee-equity-1.3.0`, prompt `1.4.0`, policy `1.2.0`: `unitsScale` aparte
  (y `scale` vacía sin opciones), «fiscal <año − 1>» para un cierre de enero o
  febrero, y las unidades corroboradas contra el XBRL por orden de magnitud
  (`units_scale_contradicts_xbrl`).
- `sec-core-concepts-8.0.0`: opciones vivas, su strike y unidades no
  consolidadas al cierre. `employee-options-xbrl-1.0.0` arma la decisión con la
  cantidad y el strike de una misma presentación; sin ellos,
  `employee-options-not-subtracted-1.0.0` no resta opciones, lo declara en el
  puente y en la página, y baja el rigor un nivel
  (`employee_options_not_subtracted`).
- `employeeEquity.decision` es una unión por `basis`; la transcripción queda byte
  por byte y `rigor_derived_from_completeness` recalcula con la base congelada.
  Motor y metodología sin cambio.
- Superficie: el bloque de opciones de `/valuacion/[ticker]` tiene una variante
  por base, con su marca de origen (`impeccable`, detector sin hallazgos).
- Controles: `TM-05` (una opción sin dato no se presume cero: o se valúa con la
  cota, o no se resta y se dice), `TM-09` (misma tarea con evidencia delimitada,
  policy más estricta) y `TM-16` (base, hechos XBRL y presentación congelados y
  recalculados).

Evidencia:

- 3.093 unit y 220 integration; formato, lint, tipos y build; 204 E2E con axe
  (2 omitidos).
- Réplica, worker real: **KO, HD, COST, WM, Cencora, ALGN, DECK, EXPD y MRK
  llegan a una corrida** con la base de las opciones nombrada: transcripción
  (KO, MRK, COST, DECK, ALGN), XBRL (Cencora, EXPD) y sin restar (HD, WM, en
  `screening`). WM pide revisión por `terminal_value_share`.
- Dos errores encontrados en la réplica y corregidos antes de cerrar: `scale`
  obligatoria sin opciones (cuatro escalones `schema_invalid` en Costco, Deckers
  y Align) y la escala de las unidades de Costco multiplicada por mil (96,53 USD
  en lugar de 529,79 USD), que ahora rechaza la policy.
- Las 44 corridas guardadas de quince empresas se reproducen. USD 0,26 de IA en
  la tanda final.
- No hay evals de esta tarea: la regresión es la de sus tests y la réplica.

#### `F6-13` — la corrida le pide a la IA lo cualitativo que falta (cerrado el 2026-10-22)

Estado del slice: `done`. No cierra el gate de la Fase 6: falta el despliegue
remoto (`F6-06`).

Decisión del owner del 2026-10-22: el sistema tiene que dar resultados en vez de
frenar por un dato cualitativo. El job corre **las tres** tareas —industria
ambigua, opciones de empleados y mix de operaciones— y este slice va antes que
`F6-08`.

- `valuation-qualitative-1.0.0` ([ADR 0052](../architecture/adr/0052-qualitative-decisions-in-valuation-job.md)):
  con un método `fcff_base` y el paso de datos sin bloqueo, el job pregunta en
  orden fijo lo que la evaluación dice que falta. Cada tarea es la de su
  comando, con `apply` y sin `again`; una declaración del owner sigue siendo el
  lock. Las tres comparten `submissions` y el 10-K, pedidos una vez por job, y
  una escalera que frena corta las siguientes (`not_run`).
- `isTransientAiAnswer`: una respuesta `stopped` o `ai_budget_exhausted` ya no
  cuenta como «ya se preguntó por este 10-K», en el job y en los comandos. Un
  día con el tope gastado ya no traba a la empresa hasta un `--again`.
- Si queda alguna decisión aceptada, el job termina en `qualitative_resolved` y
  encola otro con corte nuevo en la misma transacción. Cadena de tres como mucho:
  bajar, decidir, valuar.
- `sec-10k-equity-compensation-1.1.0`: la fila de saldo también es
  «Outstanding on …» y la versalita «OUTSTANDING AT …». Con `1.0.0`, Coca-Cola,
  Procter & Gamble, Cisco y Costco salteaban con `equity_note_not_found`.
- `valuation-job-1.3.0`, migración `0035` (`qualitative_step`, gap
  `qualitative_resolved`) con rollback pareado que se niega si hay filas `1.3.0`.
- Superficie: el copy de `/valuacion`, del runner y de los avisos dice que la
  corrida le pide a la IA lo que falta; lo que no resolvió se dice en una
  oración, sin códigos; el historial etiqueta «Resolvió con IA».
- Controles: `TM-03` (la acción no importa la capa IA; el worker corre detrás de
  `after()`, y ESLint sigue cerrando `src/app/`), `TM-09` (mismas tareas,
  evidencia delimitada y policies), `TM-10` (tres tareas por pedido como mucho,
  los topes en dólares y de requests de la ADR 0033, una búsqueda de Tavily por
  job) y `TM-16` (el job registra qué preguntó, qué respondió cada tarea y lo
  cobrado).

Evidencia:

- 3.021 unit y 220 integration; el contrato del store prueba en memoria y en
  PostgreSQL el cierre `qualitative_resolved` con su continuación. Formato, lint,
  tipos y build; 204 E2E con axe (2 omitidos).
- Réplica de la base personal, worker real, diez empresas no financieras sin
  decisiones de IA guardadas salvo AAPL: **cinco corridas `computed`** —PEP,
  MCD, PG, CSCO y AAPL—, contra una sola (AAPL) sin este slice. KO bajó todo
  y resolvió industria y mix en 40 s. Gasto de IA: USD 0,238 en 49 intentos, unos
  USD 0,024 por empresa nueva.
- Lo que sigue frenando no es cualitativo, o la IA no lo resuelve:
  - KO: la deuda no tiene receta en `reported-debt-1.0.0` (publica
    `longTermNoncurrent` y `commercialPaper`), así que no hay capital invertido
    ni sales-to-capital; además la escalera no da una transcripción de opciones
    aceptada.
  - HD: la nota de opciones aparece, pero ninguna transcripción pasa la policy
    (`ladder_exhausted`).
  - WMT: falta la cobertura de intereses, así que no hay rating sintético ni
    WACC.
  - COST: sólo tiene RSU, y el modelo no reconoce el recorte como la nota
    (`no_equity_compensation_note`).
  - NKE: el selector no tiene evidencia para clasificarla
    (`missing_classification_evidence`).
- Migración `0035` aplicada en la base personal.

Límites nombrados: la lectura de expectativas (`F6-11`) sigue siendo comando. Sin
transcripción aceptada no hay regla para valuar las opciones, y el snapshot no
se arma. El tope de USD 1,00 por día alcanza para unas 40 empresas nuevas.

#### `F6-05` — la corrida baja lo que falta y audita su sujeto (cerrado el 2026-10-21)

Estado del slice: `done`. No cierra el gate de la Fase 6: falta el despliegue
remoto (`F6-06`). `F6-08` queda `ready`.

Decisiones del owner del 2026-10-21: **sólo datos** (el job no llama a la IA; la
transcripción de opciones, la industria ambigua, el mix y la lectura de
expectativas siguen siendo comandos) y **dos jobs encadenados** (el corte de un
job no se mueve).

- `valuation-data-1.0.0` ([ADR 0051](../architecture/adr/0051-on-demand-valuation-data.md))
  decide sobre la evaluación qué falta:
  - la ventana de la SEC: companyfacts del CIK y de sus antecesores de reporte,
    como `sec_companyfacts_backfill` durable;
  - el SIC: un `submissions`, como `valuation:assess --apply`;
  - el cierre de la última rueda asentada (`ticker-price-freshness-1.0.0`, la
    regla de la referencia de la ADR 0030 sobre una security), como
    `yahoo_prices_refresh` de un item.
- Reanudación: un plan igual a uno abierto devuelve ese job. Fuente ocupada, sin
  cuota, frenada, en backoff o pausada es `ingestion_pending` con su motivo y su
  hora; un sujeto rechazado es `ingestion_failed` con el código del item. Nada se
  reintenta solo. La espera en línea tiene techo de un minuto. Los precios nunca
  bloquean.
- Todo job audita su emisor y sus antecesores con las cinco afirmaciones de
  `pnpm gate:point-in-time`, por el mismo dominio y la lectura paginada filtrada
  por `subject_id`. Una falla es `point_in_time_audit_failed` con la afirmación,
  el concepto, la fecha y el total; `not_exercised` no bloquea.
- Si el job bajó algo termina en `data_ingested` y, en la misma transacción,
  encola otro con corte nuevo (`follows_job_id`) que el mismo worker corre. Ese
  segundo job nunca baja nada: no hay bucle.
- El job late cada 30 segundos (`heartbeat_at`) y se retoma por el último latido.
- `valuation-job-1.2.0`, migración `0034` con rollback pareado que se niega si hay
  filas `1.2.0`. Corregido de paso: `valuation_jobs_run_check` sólo admitía una
  corrida registrada bajo `1.1.0`.
- Superficie: el copy de `/valuacion`, del runner y de los avisos dice qué baja y
  qué no; los gaps nuevos tienen su frase, el historial su etiqueta, y un pendiente
  o una falla de auditoría se explica en una oración, sin IDs.
- Controles: `TM-06` (el job que valúa tiene un corte que ve lo bajado; la
  auditoría prueba el no-look-ahead del sujeto), `TM-10` (toda salida por el egress
  medido, con la admisión de la ADR 0020 antes de planear), `TM-11` (jobs
  idempotentes por plan y por contenido) y `TM-16` (nada se sobrescribe; cada job
  registra qué bajó y qué auditó).

Evidencia:

- 2.993 unit y 219 integration; el contrato del store prueba en memoria y en
  PostgreSQL la continuación atómica, el cierre perdido sin continuación y el
  latido. Formato, lint, tipos y build; 204 E2E con axe (2 omitidos). Detector de
  Impeccable sin hallazgos.
- Réplica de la base personal, build del worker real:
  - MSFT, sin nada guardado: bajó su ventana, observó el SIC 7372 y el cierre,
    auditó 1.015 cadenas y en 6,3 s el job encadenado terminó en
    `unsupported_method` (`high_growth` pide `fcff_three_stage`; industria ambigua
    entre tres de software).
  - AAPL: bajó sólo el cierre y el job encadenado registró una corrida `computed`
    en 1,9 s.
  - Con una fila de AAPL alterada a mano, el job siguiente terminó en
    `point_in_time_audit_failed` (`provenance_resolves`,
    `dei:EntityCommonStockSharesOutstanding` al 2026-07-17, 2 fallas).
  - `pnpm gate:point-in-time` sobre la réplica pasa con 29.283 cadenas, MSFT
    incluida.
- Migración `0034` aplicada en la base personal; rollback y re-aplicación probados
  sobre la réplica.

Límites nombrados: no registra splits; no refresca una ventana ya guardada con una
selección vieja ni un SIC ya observado; el cierre del día que Yahoo todavía no
asienta queda revisado y no se pide de nuevo hasta la rueda siguiente.

#### `F6-12` — flujo de valuación en un solo lugar (cerrado el 2026-10-21)

Estado del slice: `done`. Cierra la replanificación del 2026-10-21. `F6-05`
vuelve a `ready`: es la ingesta bajo demanda, y suma bajar el precio que falta
del ticker antes de valuar, porque hoy la comparación usa el último cierre
guardado.

- `/valuacion` es sólo la entrada: encola con la acción de `F6-01` y lleva a
  `/valuacion/[ticker]`. Un pedido que no se pudo hacer se dice ahí, sin
  navegar.
- `ValuationRunner` en el encabezado del ticker: «Valuar TICKER» o «Volver a
  valuar».
  - Al abrir, consulta si hay un pedido abierto y lo sigue.
  - El estado se anuncia en línea (`role="status"`).
  - Al registrarse la corrida, `router.refresh()` relee la página en el lugar.
  - Un pedido ya terminado no relee nada.
- Jerarquía de decisión con índice de anclas:
  - primero el resultado con el rango bear–bull, el precio con lo que exige y
    el acceso CEDEAR, y los escenarios con la sensibilidad;
  - después cómo se llegó: derivación, supuestos, costo de capital,
    decisiones cualitativas y puente;
  - al final la evidencia (origen de los datos, rigor, hechos, controles) y el
    historial.
- `loadValuationHistory` se quitó: quedó sin llamador (enmienda de la
  ADR 0047, `TM-03`).
- Hallazgo, no corregido en este slice: con la navegación del cliente, Next 16
  conserva oculta la página anterior. Aparecen dos `#contenido`, y el enlace
  «Saltar al contenido» puede apuntar al oculto. Pasa en toda navegación del
  shell, no sólo acá; el arreglo es que el destino del salto lo ponga el
  layout.

Evidencia:

- Suite unit, integración, lint, tipos, formato, build y E2E con axe.
- Recorrido con la base personal:
  - AMZN desde `/valuacion`: navega en 481 ms, anuncia «Evaluando lo
    guardado» y después «Corrida registrada», y la página se completa sola.
  - ZZZZ dice «no está en el universo constituido» sin valor.
- Axe en escritorio claro y móvil oscuro sin hallazgos nuevos (`region` de la
  sidebar ya estaba); sin desborde a 390 px.

Corrección transversal del 2026-10-26: el pedido por ticker ya descargaba datos
en segundo plano, pero el estado no mostraba una barra y el resultado de CAT
ocultaba el motivo del rechazo bajo «método no admitido». El estado ahora muestra
una barra indeterminada mientras el job está abierto y distingue cola de
procesamiento. El resultado nombra el perfil cíclico y los datos y supuestos de
ciclo que exige la ADR 0042. No declara progreso porcentual: el job no publica
etapas intermedias. CAT sigue sin valuación automática por ticker hasta contar
con una entrada revisable para ese snapshot privado.

#### `F6-11` — lectura del 10-K frente a lo que exige el precio (cerrado el 2026-10-21)

Estado del slice: `done`. No cierra el gate de la Fase 6. `F6-12` queda
`ready`.

- [ADR 0050](../architecture/adr/0050-market-expectations-reading.md): el
  modelo no ve el precio ni lo exigido. Las dos cosas salen de Yahoo y de
  Damodaran, cuyo `aiTransfer` es `restricted`, y además lo anclarían. Lee
  el Item 1, el MD&A sin advertencias, estimaciones contables ni liquidez, y
  el comienzo del Item 1A (`sec-10k-outlook-1.0.0`, 30 KB).
- `market-expectations-reading-1.0.0`: perspectiva ordinal por driver
  (crecimiento, margen, ventaja) con señales y riesgos citados literalmente.
  `market-expectations-policy-1.0.0` rechaza citas fuera de su bloque, cifras
  del resumen que no están en él, drivers repetidos o faltantes y escalas
  ajenas.
- `expectations-plausibility-1.0.0`: el código lleva lo exigido a la misma
  escala y dice `within`, `above` o `far_above`, o lo nombra
  (`unreachable`, `not_addressed`, `no_requirement`).
- Migración `0033`: `market_expectations_readings` y
  `market_expectations_evidence`, con rollback que se niega si hay lecturas.
  `pnpm valuation:market-expectations` es manual
  ([runbook](../runbooks/market-expectations.md)); la página lee la última
  aceptada del ejercicio base de la corrida y nunca llama al modelo.
- Controles: `TM-09` (evidencia cercada como no confiable, policy
  determinista), `TM-10` (tope por tarea y por día, reserva del peor caso),
  `TM-12` (el texto del modelo se escapa), `TM-15` (sólo viaja lo de
  `sec-edgar`; un test prueba que los datos no traen precio, WACC ni
  Damodaran), `TM-16` (toda pregunta guardada con sus secciones y hashes).

Evidencia:

- Unit nuevos: 10 de la policy y el prompt, 4 de la plausibilidad, 5 del
  corte, 4 del servicio y 1 del lector. El contrato del repositorio corre en
  memoria y en PostgreSQL. Lint, tipos, formato y build.
- Base personal, 2026-10-21. La primera corrida costó USD 0,066: AAPL
  rechazada en los cuatro escalones por la regla de cifras sobre la cita, y
  AMZN abstenida con un MD&A que no llegaba a las ventas. Corregidas las dos
  cosas, la segunda costó USD 0,043:
  - AAPL: moderado, estable y amplia, en el escalón 2;
  - AMZN: alto, se expande y amplia, en el escalón 3.
- Contra lo exigido: AAPL pide un escalón más de crecimiento y dos de margen;
  AMZN, un escalón más de crecimiento y un margen dentro.
- Build servido: axe sin hallazgos nuevos y sin desborde.

#### `F6-10` — supuestos derivados `2.0.0` (cerrado el 2026-10-21)

Estado del slice: `done`. No cierra el gate de la Fase 6. `F6-11` quedó
`ready`.

- [ADR 0049](../architecture/adr/0049-derived-assumptions-v2.md): ROIC
  terminal `terminal-return-on-capital-1.0.0` = mínimo entre el ROC de la
  industria (`damodaran.eva-us`) y el ROIC ajustado propio, con piso en el
  WACC terminal; crecimiento inicial por tendencia log-lineal; bear y bull
  medidos (crecimiento más bajo y más alto entre tendencia y ventanas, ROIC
  terminal en el WACC o en el propio).
- El snapshot congela la fila de la industria como un parámetro del costo de
  capital, y `assumptions_derived_recomputed` reconstruye también los
  escenarios. Un escenario materializado ya no lleva la derivación de la base.
  `1.0.0` se sigue leyendo: sin migración, motor y metodología iguales.
- `damodaran-html-1.1.0`: un error de Excel es `null` como `NA`, y el tipo de
  celda `verified` exige el encabezado sin leer la celda. Allowlist y registro
  abren `EVA.html` y nada más.
- La página explica la regla `2.0.0`: tendencia y ventanas, base del ROIC
  terminal con la fila de Damodaran, y de dónde salen bear y bull.
- Controles: `TM-05` (sin referencia, el piso con su motivo), `TM-06` (la
  release de EVA se lee al corte del job), `TM-16` (cinco corridas `1.0.0`
  reproducidas; las nuevas recalculadas por su check).

Evidencia:

- 2.946 unit (ocho de la regla `2.0.0`, dos del armado, tres del parser) y la
  suite de integración. Lint, tipos, formato y build.
- Base personal, 2026-10-21: `damodaran.eva-us` registrado (96 filas, 0
  rechazos, un request). AAPL 143,82 → 180,69 USD (bear 102,19, bull 207,73;
  ROIC terminal 44,76 % de la industria); AMZN 143,40 USD (bear 108,25, bull
  151,56). Sin checks fallados. AAPL contra el precio pasa de 2,32× a 1,84×; el
  precio exige 17,98 % de crecimiento o 62,60 % de margen. Axe sin hallazgos
  nuevos, sin desborde.

#### `F6-09` — precio de mercado y lo que exige (cerrado el 2026-10-21)

Estado del slice: `done`. No cierra el gate de la Fase 6. `F6-10` quedó
`ready`.

- [ADR 0048](../architecture/adr/0048-market-price-implied-expectations.md):
  `market-price-comparison-1.0.0` lee el cierre crudo del día del `as_of` de la
  corrida, misma moneda, y se niega con nombre si no hay cierre ese día o si
  hubo un split entre la base de acciones y el cierre. Un cierre posterior se
  muestra aparte, sin comparar.
- `market-implied-1.0.0`: DCF inverso con `computeFcff`, un driver por vez
  —crecimiento de los años 1–5 con la convergencia de la regla, margen EBIT,
  ROIC terminal y una tasa de descuento única—, bisección de 48 pasos sobre
  intervalos declarados, sin extrapolar fuera de ellos.
- Al lado de cada driver, lo que la empresa mostró: CAGR de la historia
  congelada en dos ventanas, margen y ROIC ajustados del año base, costo del
  equity. Sin fuente nueva y sin migración.
- Se calcula al leer: no entra al snapshot ni a los hashes, no pasa por los
  checks y no se registra.
- Controles: `TM-05` (cada ausencia con motivo, nunca un precio de otro día),
  `TM-06` (el precio es el del corte; uno posterior no se compara), `TM-15`
  (atribución de Yahoo desde el registro y su `owner_accepted` dicho en la
  página), `UI-03` (marcas de dato de referencia y derivado por regla).

Evidencia:

- 15 unit nuevos de la regla (comparación, ausencias, split, ida y vuelta al
  valor propio, precio fuera de rango, determinismo, contexto) y uno del
  lector. Suite completa, tipos, lint, formato y build.
- Base personal, AAPL al 2026-09-30 (333,02 USD contra 143,82 USD, 2,32×): el
  precio exige 25,49 % de crecimiento cinco años (corrida 8,68 %, últimos tres
  años 1,81 %), o 77,83 % de margen (34,25 %), o descontar a 5,74 % (costo del
  equity 10,04 %); el ROIC terminal solo no alcanza (213,63 USD con 500 %).
  ~100 ms por render. Build servido: axe sin hallazgos nuevos en escritorio
  claro y móvil oscuro (`region` de la sidebar ya estaba), sin desborde.

#### `F6-08` — precio CEDEAR y valor en pesos (cerrado el 2026-10-24)

Estado: `done`. [ADR 0056](../architecture/adr/0056-cedear-peso-value.md).
Controles: `TM-05`, `TM-06`, `TM-08`, `TM-10`; sin frontera web nueva.

- Registro `cedear-registry-1.1.0`: listing `XBUE` en ARS y símbolo versionado
  sobre la security depositaria. Caja conserva su columna BYMA; Comafi usa sólo
  la identificación local de su planilla, reconciliada por ISIN y código contra
  el JSON. No cambia la autoridad de ratios ni se guarda payload.
- El sondeo detectó la columna final «Prospecto» en Caja: el parser acepta esa
  extensión exacta y sigue negando encabezados corridos o desconocidos.
- Los workflows por ticker declaran alcance de mercados estadounidenses. El
  grafo entero conserva la ambigüedad acción/CEDEAR cuando no se declara venue;
  registrar símbolos locales no rompe la valuación ni sus comandos.
- Yahoo es la misma fuente personal `owner_accepted`, con su lease, contador y
  kill switch. `yahoo-chart-1.2.0` lee el mercado; el importador comprueba símbolo,
  ARS y `BUE` antes de publicar sobre la security CEDEAR. La regla de cierre local
  conserva la guarda intradía y admite el tick anterior a la campana sólo desde
  el día local siguiente y tras el asentamiento. No cambia la regla del índice.
- «Volver a valuar» pide los cierres locales faltantes como jobs durables incluso
  cuando la acción ya está al día; una falla local no bloquea su valuación. El
  render sólo lee. `prices:ingest --cedear <subyacente>` permite inspección o
  ingesta explícita, en seco salvo `--apply`.
- `cedear-peso-value-1.0.0`: cierres crudos del mismo `as_of`, ratio conocido al
  corte y bases compatibles. Sin símbolo, ratio, valor, cierre, moneda correcta
  o ante un split/ratio posterior, se nombra el motivo sin cero ni rueda vecina.
  La sección distingue precio y valor, USD y ARS, con fecha, fuente, fórmula y
  límite de cierres no simultáneos. No añade feed CCL ni altera snapshots/hashes.

Evidencia:

- Réplica privada: 153 listings de Comafi y 8 de Caja; un programa Comafi sin
  símbolo corroborado. Repetición del registro: cero escrituras en ambos
  emisores. AAPL y AMZN publican 1.231 cierres ARS cada uno.
- Al 23/10, AAPL: 28.660 ARS, CCL 1.648,405372 ARS/USD y valor 14.892,87 ARS;
  AMZN: 2.850 ARS, CCL 1.654,838710 y valor 1.648,00 ARS. Dos jobs completos
  sin IA; seis corridas AAPL (anteriores y nueva) reproducidas sin divergencia.
  No se publicaron datos ni corridas en la base personal; los sondeos sólo
  registraron el consumo de las fuentes.
- 3.126 unit, 221 integration, lint, tipos, formato, build y 204 E2E con axe
  (2 omitidos). Fixtures sintéticas; sin red en unit/contratos. Integración
  prueba listing, supersesión, conocimiento anterior e idempotencia.
- Revisión renderizada: escritorio 1440 claro y móvil 390 oscuro, 0 px de
  overflow, sin errores del navegador ni IDs duplicados, axe sin serious/critical
  (el `region` moderado del shell en desktop es previo). Detector Impeccable `[]`;
  revisión de cierre y brief de superficie actualizados. Capturas privadas.

Sigue `F6-06`: despliegue remoto y walkthrough; no se inició. El gate de Fase 6
sigue abierto por ese requisito. [Runbook](../runbooks/cedear-peso-value.md).

#### `F6-04` — acceso CEDEAR en el resultado (cerrado el 2026-10-21)

Estado del slice: `done`. Partido por decisión del owner del mismo día: el
precio del CEDEAR necesita el símbolo de BYMA —Caja de Valores lo publica y el
parser lo descarta— y una fuente de precios en pesos que no existe, así que
pasa a `F6-08` con su ADR. El valor en pesos también: el owner lo quiere, y el
proyecto prohíbe MEP/CCL sin feed contractual, así que sale del CCL implícito
del propio CEDEAR en ese slice. `F6-05` queda `ready`.

- `/valuacion/[ticker]` agrega «Acceso por CEDEAR»: depositario, estado,
  inversores, ISIN, código de Caja de Valores, ratio exacto y desde cuándo se lo
  conoce, leídos del registro de `F7-03` con `resolveCedearAccess` **al corte
  de la corrida** (`cedear-access-1.0.0`). Nada entra al snapshot: los hashes
  no cambian.
- `cedear-equivalent-1.0.0`: valor por acción × acciones subyacentes ÷ CEDEAR,
  exacto, en la moneda de la corrida. Sin valor por acción o sin ratio, se
  nombra el motivo; un valor negativo conserva su signo.
- Sin programa: «ningún emisor lista uno» o «ninguno vigente al corte», que no
  es lo mismo que «sin CEDEAR».
- Controles: `TM-05` (ausencias con motivo, nunca cero), `TM-06` (un ratio
  posterior al corte no convierte una corrida anterior; probado sobre el 10:1 →
  20:1 de la fixture). La lectura no lleva IDs internos.

Evidencia:

- 2.918 unit (8 de la regla, 5 del acceso al corte) y 211 integration.
  Formato, lint, tipos y build; 204 E2E con axe (2 omitidos). Detector de
  Impeccable sin hallazgos.
- Base personal, build servido: AAPL 20 CEDEAR = 1 acción (Banco Comafi),
  7,19 USD por CEDEAR; AMZN 144 = 1, 0,79 USD. Axe en escritorio claro y móvil
  oscuro sin hallazgos nuevos, sin desborde ni UUIDs. El primer pase tenía el
  programa pegado al borde del encabezado; corregido.

#### `F6-03` — resultado sobre empresa real (cerrado el 2026-10-21)

Estado del slice: `done`. No cierra el gate de la Fase 6: falta que una empresa
sin fundamentals los baje (`F6-05`) y el despliegue remoto (`F6-06`). `F6-04`
(acceso CEDEAR en el resultado) queda `ready`.

- `/valuacion/[ticker]`: la última corrida que un job del ticker registró, leída
  al render por `readValuationResult` (sin migración). Si un pedido más nuevo
  terminó sin corrida, un aviso lo dice con su hueco. La identidad (nombre,
  listing, símbolo, CIK) se lee **al corte de la corrida**, con versiones
  cerradas. Estados con nombre: `not_requested`, `no_run`, `unsupported_run`.
- Decisiones del owner del 2026-10-21: sólo la última corrida, sin precio de
  mercado ni upside, y una corrida en revisión muestra el valor con el aviso
  arriba.
- La página reutiliza la cadena de evidencia de la referencia, movida a
  `src/app/valuacion/_components/run/` (con `RunChecks` extraído), y agrega:
  rigor y método con las nueve comprobaciones; leyenda del origen de cada dato;
  decisiones cualitativas con su base (SIC, owner o IA con modelo, versiones,
  accession, digest y la cita del 10-K); costo de capital con los nueve
  parámetros por release y lo derivado; la regla `derived-assumptions-1.0.0` con
  la historia de ventas que congeló, y el libro de ajustes de la normalización.
- Marcas nuevas (`UI-03`): `Derivado por regla`, `Propuesta de IA` y
  `Declaración del owner` en el ámbar del supuesto; `Dato de referencia`
  neutral. Siempre icono y etiqueta. El formulario de `/valuacion` enlaza al
  resultado cuando registró una corrida, y el copy de huecos se comparte.
- Controles: `TM-12` (segmento validado antes de leer, inválido es 404 sin
  eco; `aapl` redirige a `AAPL`; texto del modelo escapado), `TM-15` (atribución
  de Damodaran desde el registro declarado), `TM-02` (fallo de lectura sin
  detalle, sin UUIDs en el HTML), `UI-02` (reflow a 390 px sin desborde) y
  `UI-03`.

Evidencia:

- 2.905 unit (5 nuevos del lector: sin pedido, sin corrida, pedido más nuevo
  fallido, identidad al corte que no deja pasar una versión posterior) y 211
  integration. Formato, lint, tipos y build; `/valuacion/[ticker]` construye
  como `◐`. 204 E2E con axe (2 omitidos): la ruta nueva entra en las
  recorridas de axe, centinelas y capturas de los dos runtimes, y su spec
  prueba la negativa sin base, la URL canónica y el 404 sin eco.
- Base personal, 2026-10-21: transcripciones de opciones aceptadas para AAPL y
  AMZN (USD 0,002, ninguna con opciones) y dos corridas `computed`. AAPL
  143,82 USD por acción, rigor estándar degradado por el mix geográfico.
  Build servido: axe sin hallazgos nuevos en escritorio claro y móvil oscuro
  (`region` en la sidebar ya estaba), sin desborde horizontal, sin UUIDs, 0,6–1,3
  s por render. El primer pase encontró una tabla de completitud desplazable
  por un píxel sin foco; corregido. Detector de Impeccable sin hallazgos.

### Fase 7 — matrices sectoriales de riesgo

Sin screener general ([ADR 0016](../architecture/adr/0016-analysis-scope-sector-matrices.md)).
Se ejecuta después de la Fase 2 y antes de la Fase 3.
La especificación de la matriz y sus parámetros abiertos están en
[`03_DATA_AND_PROVENANCE.md`](../finance-portal-masterplan/03_DATA_AND_PROVENANCE.md).

| Issue   | Resultado y aceptación mínima                                                                                                                                                                                         | Depende de | Controles                          |
| ------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- | ---------------------------------- |
| `F7-01` | Precios diarios por security desde una fuente aprobada por ADR (derechos, cuota, retención), en una tabla liviana medida antes de ingerir; splits y dividendos con `available_at`; job fuera del request.             | Fase 2     | `TM-05`, `TM-08`, `TM-10`, `TM-11` |
| `F7-02` | Sector como clasificación versionada (taxonomía, versión, vigencia) y población del sector resuelta al `as_of`.                                                                                                       | Fase 2     | `TM-05`, `TM-06`                   |
| `F7-03` | Registro CEDEAR real: programas y ratios versionados desde la fuente aprobada por el owner, con la security subyacente resuelta y sin fusionar instrumentos.                                                          | `F7-02`    | `TM-05`, `TM-06`, `TM-08`          |
| `F7-04` | Catálogo de métricas acotado a las matrices y la valuación; `sortino` puro y versionado, con parámetros decididos por el owner y tests de nulos, sin downside, historia insuficiente, huecos, negativos y no finitos. | `F7-03`    | `TM-05`, `TM-16`                   |
| `F7-05` | Matriz de riesgo por sector: Sortino 2Y vs 5Y, referencia S&P 500 en la misma base, recta de ajuste nombrada, CEDEAR vigente sin depender sólo del color, tabla equivalente, nulos con motivo y consulta acotada.     | `F7-04`    | `TM-06`, `TM-07`, `TM-12`, `UI-02` |
| `F7-08` | Precios al abrir la matriz: siempre a hoy, sólo lo atrasado, job durable con progreso visible, primera Server Action con sus controles cerrados.                                                                      | `F7-05`    | `TM-03`, `TM-10`, `TM-11`, `UI-02` |
| `F7-06` | Export personal con definiciones, parámetros, fecha, source y atribución.                                                                                                                                             | `F7-05`    | `TM-02`, `TM-16`                   |
| `F7-07` | Degradación, reconciliación y quality score explicable.                                                                                                                                                               | `F7-05`    | `TM-05`, `TM-16`                   |

**Reordenamiento del 2026-09-21: la fase arranca por `F7-02`.** `F7-01` iba primero
y quedó **bloqueado por una decisión de derechos**, no por dificultad técnica. Al
revisar los términos de las candidatas de precios antes de escribir su ADR —que es
el orden que el proyecto se impuso— apareció que el panorama gratuito no concede lo
que `F7-01` necesita:

- **Tiingo**, que era la mejor candidata por contrato y por payload (OHLC sin
  ajustar con `divCash` y `splitFactor` fechados en una sola request), **prohíbe en
  su plan gratuito persistir el dato en una base**. Los ToU §1.6(a), actualizados
  el 2026-08-05, nombran «databases» entre los sistemas alcanzados. Es la misma
  razón por la que Alpaca está en `blocked_rights`: **la persistencia es la
  condición de adopción**, y una tabla de precios es literalmente lo que la
  cláusula prohíbe. El plan pago (USD 30/mes) sí la permite;
- **Yahoo** funciona —una request sin credencial devuelve 1.254 cierres diarios y
  20 dividendos fechados— pero no hay concesión contractual de ninguna clase;
- el resto del panorama gratuito tiene la misma forma: o prohíbe persistir, o no
  concede nada.

El hallazgo quedó en la [matriz de uso](../data/provider-use-matrix.md) para que
`F7-01` no lo vuelva a averiguar. **El owner decidió el 2026-09-22**: Yahoo, con
la ADR 0026 declarando que no hay concesión contractual en vez de disfrazarla.

`F7-02` **no depende de `F7-01`**: la flecha del cuadro era orden, no dependencia de
datos. Una clasificación no necesita precios, su insumo ya está descargado y sus
derechos ya están aprobados. Y es lo que la Fase 3 espera de la Fase 7 —`F3-01`
depende de la clasificación versionada, no de las matrices—, así que arrancar por
acá desbloquea el camino en vez de esperar.

#### `F7-02` — el sector como clasificación declarada y versionada

- Estado: `done` (iniciado y cerrado el 2026-09-21).
- Fase y dependencia: Fase 7; Fase 2 cerrada. No depende de `F7-01`.
- Decisión: [ADR 0025](../architecture/adr/0025-declared-sector-classification.md).
- Problema: la matriz sectorial necesita una población —«las securities de los
  miembros del sector al `as_of`»— y hoy el sector es el único insumo que el
  proyecto **lee y tira**. El parser del paquete PDDL levanta la columna
  `GICS Sector` y no la persiste, con la reserva escrita en el propio archivo:
  «mezclar una taxonomía sin registrar cuál es y en qué versión es lo que el modelo
  de identidad prohíbe». Levantar esa reserva es responder lo que pedía.
- Alcance: una clasificación es una **aserción fechada de una fuente sobre un
  sujeto**, con taxonomía, versión y vigencia, en una tabla agnóstica de taxonomía
  —no una columna de `legal_entity`—. La primera taxonomía registrada es
  `sp500-wikipedia-gics-sector`, llamada por lo que es y no `gics`. Su versión es
  el commit pineado del paquete y su `available_at` el `committedAt` de ese
  commit, así que la clasificación es reproducible y fechada sin pedir una request
  más.
- Controles: `TM-05` (la aserción declara fuente, versión y vigencia) y `TM-06`
  (un `as_known` anterior a un pin no ve la clasificación de ese pin).
- No autoriza: precios, superficie de UI, matriz, arquetipo de valuación
  (`F3-01`), mapeo a Damodaran (`F3-05`) ni el SIC como segunda taxonomía.

Criterios de aceptación:

- una tabla de clasificaciones agnóstica de taxonomía, con su migración y el
  rollback pareado, que guarda sujeto, taxonomía, versión, código, etiqueta,
  vigencia y procedencia, y que **no** puede representar dos aserciones vigentes
  del mismo sujeto en la misma taxonomía;
- la constitución del universo persiste el sector del paquete con el pin como
  versión y el `committedAt` como `available_at`, y la reserva de
  `parse-sp500-constituents.ts` queda levantada citando la ADR;
- un pin nuevo **supersede** las aserciones del anterior en vez de cerrarlas en una
  fecha que la fuente no publica; reconstituir con el mismo pin no escribe nada;
- la población de un sector se resuelve al `as_of` componiendo dos vigencias
  —membresía y clasificación— y un sujeto sin aserción vigente devuelve `null` con
  motivo, nunca un sector por defecto ni un cajón «Otros»;
- un `as_known` anterior al `committedAt` de un pin no ve la clasificación de ese
  pin;
- tests de dominio para cada rechazo nombrado, e integration test contra
  PostgreSQL para la supersesión y para la lectura al `as_of`;
- los cinco límites de la ADR quedan escritos donde se leen, no sólo en la ADR.

Entregado (2026-09-21). Decisiones en la
[ADR 0025](../architecture/adr/0025-declared-sector-classification.md).

**La tabla no es de sectores, es de clasificaciones.** `classification_assignments`
guarda sujeto, taxonomía, versión, código, etiqueta, vigencia y procedencia, y es
agnóstica de taxonomía porque van a convivir tres respuestas distintas a «qué tipo
de empresa es ésta» que no son la misma pregunta: el sector de las matrices, el
arquetipo de `F3-01` y la industria de `F3-05`. Un REIT es `Real Estate` para la
primera, `REIT` para la segunda y otra cosa para la tercera; una columna en
`legal_entity` obligaría a elegir cuál pierde. Sumar el SIC o el arquetipo es
insertar filas, no migrar el schema, y un test lo prueba conviviendo con una
`valuation-archetype` sobre el mismo sujeto.

**La taxonomía se llama por lo que es.** `sp500-wikipedia-gics-sector`, no `gics`.
Lo que el paquete PDDL publica es una columna derivada de Wikipedia que reproduce
una taxonomía propietaria de S&P y MSCI; nadie verificó contra S&P que coincida, y
el registro ya dice de ese paquete que «no prueba membresía oficial». Llamarla
`gics` afirmaría una procedencia que el proyecto no puede defender.

**La versión y la vigencia salen del pin, no de la corrida.** El `available_at` de
cada aserción es el `committedAt` del commit pineado, así que un `as_known`
anterior al commit no ve la clasificación (`TM-06`). Un pin nuevo **supersede** en
vez de cerrar en el pasado, por la razón de la ADR 0013: la fuente no publica
desde cuándo cambió el sector de una empresa, y fechar el cambio con la corrida
sería inventar evidencia.

Tres decisiones que aparecieron al construir y que hoy son reglas con test:

- **la versión queda afuera del contenido de la aserción.** Si entrara, cada
  cambio de pin reescribiría las quinientas filas aunque ningún sector hubiera
  cambiado, y el historial dejaría de distinguir «cambió de sector» de «hubo un
  rebalanceo». Lo que la fila guarda es el pin que afirmó **por primera vez** el
  valor vigente, no el último que lo confirmó;
- **dejar de listar a una empresa no cierra su clasificación.** Es la diferencia
  con la membresía y no es una omisión: la lista es autoritativa sobre quién está
  en el índice, así que dejar de listar **es** la evidencia de una salida; pero no
  es autoritativa sobre de qué sector es una empresa. Cerrarla ahí afirmaría algo
  que la fuente no dijo —una tabla parcial no prueba una ausencia, ADR 0014—;
- **dos clases del mismo emisor son una sola aserción.** El sujeto es la entidad
  legal, así que `GOOG` y `GOOGL` colapsan; si declararan sectores distintos el
  emisor no se clasifica y el conflicto se nombra, porque elegir una de las dos
  sería inventar el desempate.

**Medido sobre el PostgreSQL personal**, con `pg_dump` previo y la migración `0017`
aplicada: la constitución con el pin vigente escribe **0 filas de identidad**
—reconstituir el mismo estado no abre ni cierra nada— y abre **500 aserciones de
sector**, con **0 rechazos**, 0 conflictos y 0 símbolos sin entidad legal. Las 503
filas del paquete dan 500 sujetos porque tres emisores tienen dos clases en el
índice —Alphabet, Fox y News Corp, los tres `Communication Services`—. Los once
sectores quedan representados: Industrials 83, Financials 76, Information
Technology 73, Health Care 59, Consumer Discretionary 47, Consumer Staples 34,
Utilities 31, Real Estate 30, Materials 25, Communication Services 21 y Energy 21.
Todas las filas comparten `available_at` `2026-09-05T01:39:10Z`, que es el
`committedAt` del pin y no el instante de la corrida. La segunda corrida escribe
**0 y reconoce 500 sin cambio**, que es la prueba de idempotencia. La tabla pesa
**376 kB** con sus tres índices (344 bytes por fila) y la base sigue en 26 MB.

El rollback de `0017` se probó en la base de test en sus tres estados: se **niega**
con filas —nombrando cuántas—, **borra** la tabla vacía y la migración **vuelve a
aplicarse**. Se niega a propósito: la clasificación no se reconstruye desde ninguna
otra tabla —el sector no es columna de nadie— y reconstituir recuperaría sólo lo
que dice el pin actual, perdiendo cada aserción superseded y con ella la respuesta
a «de qué sector era esta empresa según lo que se sabía entonces».

format, lint, typecheck, **1.411 unit** (73 nuevos), **141 integration** (6 nuevos)
y build con las cuatro rutas en `ƒ (Dynamic)` pasan.

La Fase 3 ya tiene lo que esperaba de la Fase 7: una clasificación versionada
sobre la que `F3-01` puede escribir su propio arquetipo.

#### `F7-01` — precios diarios crudos, con su base de ajuste declarada

- Estado: `done` (iniciado y cerrado el 2026-09-22).
- Fase y dependencia: Fase 7; Fase 2 cerrada.
- Decisión: [ADR 0026](../architecture/adr/0026-daily-prices-source.md).
- Controles: `TM-05`, `TM-08` (la fuente entra por la única puerta, con un solo
  host y un solo prefijo de path), `TM-10` y `TM-11` (tope diario y job fuera del
  request).

**La fuente.** Al revisar términos apareció que el panorama gratuito no concede lo
que una tabla de precios necesita: Tiingo lo prohíbe en su plan gratuito
(§1.6(a)) y Alpaca sigue en `blocked_rights` por lo mismo. El owner eligió
**Yahoo** el 2026-09-22, con un razonamiento que queda registrado: aceptar un
contrato para después incumplir una cláusula concreta expone más que no tener
contrato —hay cuenta, identidad y una key que cortan sin aviso, y el
incumplimiento quedaría escrito en un repositorio público—.

**El vocabulario de derechos.** Es la decisión que casi se resuelve mal. El gate
exige `allowed`, y marcar así a Yahoo habría corrompido el valor del que depende
todo el gate: `allowed` significa «una fuente primaria cubre este uso», que es lo
que hace que el de `sec-edgar` signifique algo. Los derechos ganaron
**`owner_accepted`** —«nadie lo concede; el owner decidió proceder igual», fechado
y con motivo—. Habilita una corrida y **nunca** una superficie pública, donde
`publicDisplay` sigue exigiendo `allowed`: el schema se niega incluso a construir
una fuente `approved_public_demo` que lo tenga en `owner_accepted`.

**El hallazgo que definió el slice.** La serie de la fuente **no es
point-in-time**: viene ajustada por los splits posteriores y se reescribe hacia
atrás en cada uno. Medido sobre NVDA, el cierre del 2024-06-05 se devuelve hoy
como 122,44 cuando ese día se operó a **1.224,40**. Guardar eso metería en la base
exactamente el look-ahead que el contrato point-in-time existe para impedir, y
además la fila cambiaría sola con el próximo split, perdiendo la idempotencia.
**681 de las 1.254 ruedas de NVDA están reexpresadas**: esa es la medida de cuánto
look-ahead se habría guardado ingiriendo la serie tal cual.

La salida es que la misma respuesta trae los splits fechados, así que el
des-ajuste es determinista —`raw(t) = close(t) × Π ratio(s)` para los `s`
posteriores a `t`— y verificado al centavo. Guardando crudo la fila es inmutable,
la re-descarga es idempotente y el ajuste vuelve a ser política de lectura, como
en la [ADR 0012](../architecture/adr/0012-stock-splits-share-basis.md). Los
dividendos se guardan fechados y **sin aplicar**: la base de retorno es un
parámetro abierto de `F7-04`.

**Dos decisiones más.** La fila guarda un cierre y no un OHLCV —lo que las
matrices y las divergencias piden es cierre contra cierre, y la ADR 0016 eliminó
el screener que justificaría el volumen—, y no guarda fuente ni parser, que los
trae su corrida, ni el factor de des-ajuste, que se reconstruye con los eventos.
Y el parser **normaliza el ruido de la fuente**: transmite float32 ensanchado a
double —22,482 viaja como `22.48200035095215`— y leerlo como exacto guardaría ese
ruido en la tabla más grande del proyecto, multiplicado por cada des-ajuste.

Criterios, contra lo que se entregó:

- **fuente aprobada por ADR con derechos, cuota y retención declarados.**
  Cumplido, con el vocabulario nuevo: `owner_accepted` dice la verdad en vez de
  disfrazarla. Allowlist de un host y un prefijo, tope diario de 700 y ritmo de
  1 request/s;
- **tabla liviana medida antes de ingerir.** Medido sobre tres securities:
  **158 bytes por fila** (77 de heap, el resto del índice natural). Un sector de
  ~70 securities son ~14 MB; el índice entero daría ~100 MB, **por encima** de la
  estimación de 60–80 MB de la ADR 0016. El producto sólo necesita por sector;
- **splits y dividendos con su fecha.** Cumplido, en `price_events`, sin aplicar;
- **job fuera del request.** Comando a mano con dry run por defecto.

**Medido sobre el PostgreSQL personal** (AAPL, NVDA, JPM): 3 requests, 1.254
ruedas por security y **3.762 filas** publicadas, rango 2021-09-23 → 2026-09-22,
0 ruedas sin cierre y 61 eventos. NVDA queda guardada en 1.224,40 el 2024-06-05 y
121,79 el 2024-06-10, con su 10:1 como evento aparte. La segunda corrida de NVDA
publica **0 y reconoce 1.254 duplicadas**, con la corrida registrada `duplicate`:
la prueba de idempotencia, que sólo vale porque lo guardado es crudo. La base pasa
de 26 a 27 MB.

Dos cosas que encontró el camino y que hoy son regla:

- **el gate se negó antes de tocar la red** en el primer intento, porque la fuente
  estaba en `technical_reviewed`. Es el fail-closed funcionando: la red no se toca
  hasta que el registro dice que sí;
- **el rollback de `0018` no podía correr, y sólo se supo probándolo.** Rehacer un
  enum exige soltar antes las ocho columnas que lo tienen por default y el check
  de demo pública, y reponerlos idénticos en la misma transacción.

format, lint, typecheck, **1.446 unit** (31 nuevos), **149 integration** (8
nuevos) y build con las cuatro rutas en `ƒ (Dynamic)` pasan. Los rollbacks de
`0018` y `0019` se probaron en sus tres estados: se niegan con datos, borran
vacíos y las migraciones vuelven a aplicarse.

Quedaba `F7-03` (registro CEDEAR), entregado el 2026-09-23, y detrás `F7-04` a
`F7-07`.

#### `F7-03` — el registro CEDEAR de los dos emisores

- Estado: `done` (iniciado y cerrado el 2026-09-23).
- Fase y dependencia: Fase 7; `F7-02` cerrado.
- Decisión: [ADR 0027](../architecture/adr/0027-cedear-registry-sources.md).
- Controles: `TM-05` (cada aserción declara fuente, corrida y vigencia; lo que no
  se entiende se rechaza por nombre), `TM-06` (el CEDEAR y su subyacente son dos
  securities, y un `as_known` anterior a un cambio de ratio no lo ve) y `TM-08`
  (cada emisor entra por la única puerta con un host y un prefijo de path).

**La fuente, y por qué no fue la aprobada.** El owner había aprobado el
2026-08-25 «el scraping de Comafi». Al medirlo aparecieron tres cosas:

- **hay dos emisores**, Banco Comafi y Caja de Valores, sin subyacentes en común.
  Caja de Valores es el único emisor de F, UAL, MU, OXY, UBER, PANW, MOS y ABNB,
  y un registro sólo de Comafi habría dicho de esas ocho que no tienen CEDEAR;
- **los términos de Comafi prohíben almacenar**, por escrito: «Prohibida la
  duplicación, distribución o almacenamiento en cualquier medio». No es el «no se
  concede» de Yahoo;
- **las dos publicaciones de Comafi no coinciden**: la planilla trae `3.1` y
  `25.1` como ratios, el ISIN panameño de Carnival después de su redomicilio y
  AstraZeneca en 2:1 donde el JSON dice 4:1.

El owner decidió el 2026-09-23 usar **las dos fuentes** en `owner_accepted`, con
la cláusula de Comafi citada en su fila del registro en vez de resumida. La
publicación de registro de Comafi es el JSON que alimenta su tabla, que fue el
correcto en cada desacuerdo verificable; sus errores —campos vacíos, dos tickers
que se contradicen en la misma fila— son de los que un parser rechaza por nombre.

**El CEDEAR no se fusiona con su subyacente.** Cada depositario es una entidad
legal declarada, cada CEDEAR una security `depositary_receipt` emitida por él con
su ISIN y su código de Caja de Valores, y el programa las vincula. El ratio se
versiona **aparte** del programa, para que un cambio de ratio no borre la
existencia del programa en un corte anterior.

**El ticker identifica y el mercado corrobora.** Es la regla que salió de medir:
el mercado declarado está viejo o mal cargado más seguido que el ticker —KMB
figura en NYSE y ya cotiza en Nasdaq; LIN, PLD y SHW traen la industria en el
campo de mercado—, así que un mercado distinto se marca y no decide. Un mercado
extranjero deja el programa afuera aunque su ticker coincida con uno del grafo, y
dos tickers de la misma fila que resuelven a securities distintas se rechazan:
Talen Energy declara el de GE Vernova.

**La vigencia es la observación.** Ninguna publicación fecha lo que publica, así
que `available_at` y `valid_from` son el instante de la lectura, y un corte
anterior a la primera captura responde `not_effective_at_cutoff`, nunca «sin
CEDEAR». Los cambios supersiden en vez de cerrar —la fecha efectiva está en el
aviso del emisor, que el registro no lee—, y un programa que el emisor deja de
listar se retira sin sucesor, con un guard que niega las bajas masivas.

Criterios, contra lo que se entregó:

- **fuente aprobada por el owner.** Cumplido, con la aprobación rehecha sobre la
  evidencia nueva y las dos fuentes en `owner_accepted`;
- **programas y ratios versionados.** Cumplido: `depositary_programs`,
  `depositary_program_versions` y `depositary_ratios`, migración `0020` con su
  rollback, y la lectura al corte `resolveCedearAccess`;
- **security subyacente resuelta.** Cumplido contra el grafo en el instante de la
  observación; sólo se registra lo que resuelve, y el resto se nombra;
- **sin fusionar instrumentos.** Cumplido, con un check en PostgreSQL que impide
  un programa cuyas dos securities sean la misma.

**Medido sobre el PostgreSQL personal**, con `pg_dump` previo y la migración
`0020` aplicada: 2 requests por corrida. Comafi publica 364 filas y registra
**154 programas**, con 206 fuera del universo, 4 rechazos por nombre —el ratio
`15.1` de ASTS, BBCA sin código, una segunda fila de WDC vacía y la de Talen— y 5
marcas de calidad. Caja de Valores publica 59 y registra **8**, sin rechazos.
Los 162 programas apuntan a 162 securities distintas del índice —GOOGL tiene
programa y GOOG no—, 159 activos y 3 suspendidos. La segunda corrida queda
**`duplicate` en los dos emisores y no escribe nada**. Las tres tablas pesan
320 kB y la base pasa de 27 a 28 MB.

El rollback de `0020` se probó en una réplica en sus tres estados: se **niega**
con filas, **borra** las tablas vacías y la migración **vuelve a aplicarse**.

format, lint, typecheck, **1.519 unit** (73 nuevos), **156 integration** (7
nuevos), build con las cuatro rutas en `ƒ (Dynamic)` y el gate E2E pasan.

Antes de `F7-04` hay que decidir los parámetros del Sortino, que la
especificación deja abiertos.

<a id="f7-04"></a>

#### `F7-04` — catálogo de métricas y `sortino-1.0.0` sobre base total return

- Estado: `done` el 2026-09-30.
- Fase y dependencia: Fase 7; `F7-03` cerrado.
- Controles: `TM-05`, `TM-16`.
- Decisión: [ADR 0028](../architecture/adr/0028-sortino-parameters-total-return.md).

Parámetros decididos por el owner antes de escribir la fórmula: `mar = 0`,
retornos diarios con `k = 252`, total return con el dividendo reinvertido al
cierre del ex-date, `^SP500TR` como referencia y ventanas de calendario cuya base
es el último cierre en o antes de `as_of − n años`.

Criterios de aceptación:

- el catálogo contiene sólo métricas de las matrices, cada una con fórmula
  versionada, unidad, periodicidad, tratamiento de negativos y motivos de `null`;
  las de divergencias están `planned` y sin versión;
- `sortino-1.0.0` es puro, determinista, decimal, y no mira nada posterior al
  `as_of`;
- tests de `null` con motivo para historia insuficiente, sin retornos a la baja,
  huecos, sin cierre en el `as_of`, moneda distinta y cierre en cero; de valores
  negativos; y de no finitos, que se rechazan;
- la base de retorno se prueba con splits, dividendos, los dos el mismo día y un
  evento en un día sin rueda.

Evidencia:

- `src/modules/metrics/`:
  - `total-return.ts`, 15 tests;
  - `sortino.ts`, 20 tests: forma cerrada `√126` sobre +2 %/−1 % alternados, y un
    oráculo de punto flotante independiente;
  - `metric-catalog.ts`, 7 tests.
- `temporal/domain/calendar-date.ts`: la aritmética de calendario mudada desde la
  ventana de la SEC, para que las dos ventanas corten igual.

La base total return destapó **tres defectos de la ingesta de `F7-01`**,
corregidos en el mismo slice:

1. **Los dividendos estaban en la base de la fuente**, divididos por los splits
   posteriores: NVDA pagó 0,04 y quedó 0,004, y así 10 de los 60 dividendos.
   `price-unadjust-1.1.0` los des-ajusta con el mismo factor que los cierres.
2. **Un evento que cambiaba de valor se contaba como duplicado.** Ahora se
   reporta en `eventsConflicting` y no se pisa, en PostgreSQL y en el doble.
3. **La historia no alcanzaba para la ventana de 5 años:** con `range=5y` las
   series empezaban un día después de su inicio. La ingesta pide cinco años más
   14 días.

Medido:

- **Réplica de la base personal.** La re-descarga nombra los 10 dividendos como
  «evento cambiado» y no los pisa.
- **Base personal**, con autorización del owner y `pg_dump` previo de
  `price_events`:
  - 10 filas borradas y re-ingeridas crudas;
  - 11 ruedas nuevas por serie desde el 2021-09-16;
  - la segunda corrida queda `duplicate`, sin escrituras;
  - la base sigue en 28 MB y se usaron 7 requests a Yahoo.
- **Sortino al 2026-09-30, total return, 2 y 5 años:** AAPL 1,15 y 1,14, NVDA
  1,38 y 1,85, JPM 1,65 y 1,17. JPM a 5 años sólo precio da 1,01. Entre 5 y 28 ms
  por ventana.

format, lint, typecheck, **1.569 unit** (50 nuevos), **157 integration** (1
nuevo), build con las cuatro rutas en `ƒ (Dynamic)` y el gate E2E (131) pasan.

Queda registrado para después, en la ADR 0028:

- la tolerancia de huecos es de calendario y no de sesiones;
- `^SP500TR` no se ingiere todavía, porque no es una security del grafo;
- la ingesta no distingue una rueda abierta de un cierre: correrla con el
  mercado abierto guardaría un intradía como cierre inmutable.

Sigue `F7-05`, la matriz de riesgo por sector. Antes hay que decidir dónde vive
la serie de la referencia.

<a id="f7-05"></a>

#### `F7-05` — matriz de riesgo por sector

- Estado: `done` el 2026-09-30.
- Fase y dependencia: Fase 7; `F7-04` cerrado.
- Controles: `TM-06`, `TM-07`, `TM-12`, `UI-02`.
- Decisión: [ADR 0029](../architecture/adr/0029-reference-series-sector-risk-matrix.md).

Criterios de aceptación:

- la referencia S&P 500 se calcula con la misma fórmula, base y ventanas que las
  securities, y es un punto propio más un cruce de líneas;
- un punto por security, con etiquetas legibles aunque dos clases caigan juntas;
- la recta de ajuste se nombra como ajuste del sector y publica su `n`;
- la marca CEDEAR vigente al `as_of` no depende sólo del color;
- una tabla equivalente conserva los valores crudos, y los `null` van en un panel
  con su motivo, nunca dibujados como cero;
- la consulta está acotada y todo se lee al mismo corte.

**Incrementos 1 y 2 — datos y lectura (2026-09-30).**

- **Referencia.** `benchmark_prices`, con migración `0021` y rollback que se
  niega con filas; `sp500-total-return` declarada en código, con su ingesta, que
  rechaza eventos y otra moneda. Un índice no es una security: no tiene emisor.
- **Rueda en curso.** `settled-session-1.0.0` y `yahoo-chart-1.1.0`, contra la
  sesión que declara la respuesta y medida sobre `^SP500TR`. Cierra el límite 3
  de la ADR 0028.
- **Comando.** `--sector` y `--benchmark` en `prices:ingest`, con
  `securityTickersAt` y `loadSectorPopulation`.
- **Lectura.** `loadSectorRiskMatrix` al cierre del `as_of`, sobre el dominio
  `sector-risk-matrix-1.0.0` y `sector-fit-ols-1.0.0`.
- **Dos defectos del universo, corregidos.**
  - `loadState` sólo devolvía versiones vigentes. Gana `versions: "all"`, sin la
    cual un punto de 2024 llevaba el ticker de hoy.
  - Esa lectura truncaba en silencio al superar su techo; ahora falla.

Medido sobre la base personal:

- **Carga:** la referencia (1.265 niveles) y Communication Services (24
  securities, 4,3 MB, la base en 32 MB), con 26 requests a Yahoo.
- **Matriz al 2026-09-30, en 775 ms:**
  - referencia 1,548 a 2 años y 1,232 a 5 años;
  - GOOG y GOOGL como dos puntos, con CEDEAR sólo en GOOGL;
  - RDDT `insufficient_history` a 5 años;
  - recta con n = 23.

El rollback de `0021` se probó en una réplica en sus tres estados: se niega con
filas, borra la tabla vacía y la migración vuelve a aplicarse.

Tests: format, lint, typecheck, **1.602 unit**, **162 integration** y build pasan.

**Incremento 3 — superficie (2026-09-30).** `/sectores` y `/sectores/[sector]`,
con `impeccable` y `financial-visualization-review` cargados, brief en
`.impeccable/surfaces/` y el patrón «Risk scatter» en `DESIGN.md`.

Decisiones del owner:

- entrada por un índice con la cobertura de precios;
- todas las etiquetas visibles, sin superponerse;
- dominio robusto en los ejes.

Lo que entra:

- **Recharts 3.8.0** con el `chart` de shadcn. El CLI generó un import roto
  (`from "cn"`), corregido.
- **Puntos como botones enfocables**, con nombre accesible completo y un panel
  `aria-live`.
- **Tabla ordenable** con `aria-sort` y los números primero.
- **Panel «Sin valor».**
- **`as_of` corrido** al último cierre en o antes de la fecha pedida, con aviso.
- **Sidebar.** «Matrices» deja de ser `Plan`.
- **`DataUnavailableNotice`**, la negativa cuando la base no responde.
- **`listSecuritiesWithClosesSince`** y **`summarizeSectorCoverage`**, para el
  índice.
- **Consultas de series acotadas por fecha.**

Defectos encontrados y corregidos al revisar:

- **El cliente runtime de PostgreSQL acumulaba backoff de reconexión.** Con la
  base caída, el tercer request tardó 35 s; ahora falla en 5 ms (`backoff: 0`).
- **Las etiquetas se fusionaban con vecinos lejanos** y tapaban el rombo de la
  referencia.
- **Los ticks de los ejes eran irregulares.**

Evidencia:

- **Revisión renderizada** sobre `pnpm walkthrough` con la base personal, sin
  capturas en el repo (ADR 0006):
  - axe con 0 findings serious/critical y sin overflow horizontal en 1440 y
    390 px, claro y oscuro, en las dos rutas y con una fecha pedida en domingo;
  - 23 puntos enfocables;
  - 0 rótulos superpuestos medidos en el DOM a 1440, 1024 y 360 px.
- **Detector Impeccable** `[]`.
- **Gate E2E: 165 pasan, en 1,5 minutos.**
  - En personal, las rutas nuevas muestran «Base personal no disponible» y un
    código fuera de la taxonomía muestra la página de ruta inexistente con
    `noindex`.
  - En el runtime trabado, las dos se niegan.
- **Build:** `/sectores/[sector]` sale `◐`, con la cáscara vacía
  (`hasHtml: false`).
- format, lint, typecheck, **1.622 unit** y **164 integration** pasan.

Queda registrado:

- un choque residual de rótulos a 390 px en un corte;
- el símbolo BYMA del CEDEAR, que el grafo no tiene;
- un gate visual con datos sintéticos sembrados en PostgreSQL, que sería una
  enmienda a la ADR 0006;
- el status 200 del sector desconocido;
- la lista de herramientas de la home, anterior al pivote de la ADR 0016, que
  todavía describe «Matrices · Divergencias» como Fase 3.

Sigue `F7-06`: export personal de la matriz con definiciones, parámetros, fecha,
fuente y atribución.

#### `F7-08` — precios del sector al abrir su matriz

- Estado: `done` (iniciado y cerrado el 2026-10-01).
- Fase y dependencia: Fase 7; `F7-05` cerrado. Entra antes de `F7-06` porque el
  owner, al probar la superficie, encontró que un sector sin precios no servía
  para nada sin ir a la terminal.
- Controles: `TM-03`, `TM-10`, `TM-11`, `UI-02`.
- Decisión: [ADR 0030](../architecture/adr/0030-sector-prices-on-open.md).
- Decisiones del owner: el análisis es **siempre a hoy** —sale el selector de
  fecha—; abrir el sector **es** pedir lo que falte, sin un botón aparte; usar lo
  guardado, pedir lo mínimo y que sea sólido.
- No autoriza: refresh programado, descarga de fundamentals desde la web
  (`F6-05`), ni otra fuente de precios.

Criterios de aceptación:

- la matriz se lee siempre a hoy, y `?asOf` deja de existir;
- una regla pura y versionada decide qué falta sin calendario de feriados, y un
  sector al día no crea ningún job ni gasta ninguna request;
- la referencia se actualiza antes que las securities, y cada security se compara
  contra la última rueda de la referencia;
- la descarga es un job durable con lease por fuente, reanudable, que respeta la
  cuota diaria y el kill switch y no se planea si la fuente está frenada;
- lo que falló después de la rueda no se replanea solo: la página lo nombra y
  ofrece reintentar;
- la Server Action se prueba como endpoint público, y el render no escribe;
- la página muestra el progreso real y recalcula la matriz al terminar.

Lo que entra:

- **`sector-price-freshness-1.0.0`** (`prices/domain/price-freshness.ts`): rueda
  asentada a las 22:00 UTC, referencia al día por cierre o por revisión, security
  al día contra la última rueda de la referencia o por revisión.
- **`yahoo_prices_refresh`**, migración `0022` con rollback que se niega mientras
  exista un job de ese kind. Dos fases que nunca van juntas, plan con la versión de
  la regla y `assertPriceRefreshJob`.
- **`refreshSectorPrices`**, la primera Server Action: modo en el request, esquema
  cerrado, worker con `after()`, DTO de conteos y códigos.
- **`readSectorPriceReadiness`**, la lectura del render, que no escribe.
- **La línea de estado** sobre la matriz, con barra de progreso, espera por otra
  descarga, cuota agotada, kill switch, pausa y fallos con «Reintentar».
- **`observeSourceSignals`** mudado de fundamentals a `ingestion`, con un
  re-export para no mover a sus usuarios.
- `/sectores` deja de mandar a la terminal.

Medido sobre la base personal con el dev server:

- **Communication Services, ya al día:** ningún job, ninguna request.
- **Energy, sin precios:** 21 items, 21 requests al contador de `yahoo-finance`,
  27 s de punta a punta, 21 puntos. Al reabrirlo, ningún job.
- **Utilities, Real Estate, Materials, Consumer Staples y Health Care** se
  descargaron de la misma forma, de 25 a 59 securities cada uno. En total, seis
  jobs con 200 items, 0 fallados y **200 requests** en el contador del día: ni
  una de más.
- **Cerrar la pestaña no frena la descarga:** con el navegador cerrado a los
  4 items, el job de Utilities siguió con el lease del worker web hasta 31/31.
- **Otro sector en curso:** Health Care, abierto mientras corría Consumer
  Staples, mostró la barra del otro job y arrancó el suyo al terminar aquél.

El rollback de `0022` se probó en una réplica en sus tres estados: se niega con un
job de precios, rehace el tipo sin él y la migración vuelve a aplicarse.

Evidencia:

- **Revisión renderizada** sobre el dev server con datos reales, sin capturas en el
  repo (ADR 0006): axe con 0 findings serious/critical en 1440 oscuro y 390 claro,
  descargando y al día, y en `/sectores` a 1440 y 390.
- **Tests:** 13 casos del servicio, 8 de la regla, 8 de la frontera
  (`actions.test.ts`) y uno de integración que persiste el kind nuevo.
- format, lint, typecheck, **1.651 unit**, **165 integration**, build y el gate E2E
  pasan.

Queda registrado:

- un overflow horizontal de 10 a 16 px a 1440 visto dos veces recién abierta la
  página durante una descarga, que no se reprodujo en 31 muestras posteriores ni en
  ningún estado final; causa sin confirmar;
- `next dev` también bloquea `127.0.0.1`: la revisión local va por `localhost`;
- el worker vive en el proceso web, y en serverless (`F6-06`) un sector grande se
  retomaría en varias visitas;
- no hay `request_id` en la frontera: la explican el ID del job y su bitácora.

Corrección posterior de `F7-08` (2026-10-01): el owner abrió Communication
Services después del asentamiento del 01/10. La referencia tenía esa rueda, pero
las 24 securities sólo llegaban al 30/09. El job de 24 items había terminado
`completed` sin publicar el cierre pedido; por eso el estado decía «Precios al
día» y la matriz dibujaba 0 puntos. `sector-price-freshness-1.1.0` conserva la
protección contra reintentos automáticos, informa los símbolos sin cierre aun si
su item fue `completed` y habilita el reintento explícito. La prueba de regresión
cubre el estado de lectura, la ausencia de un nuevo job automático y el nuevo
plan a pedido. En el servidor personal, el reintento de Communication Services
usó 24 requests y publicó 24 cierres del 01/10; la matriz volvió a dibujar 23
de 24 puntos (el restante sigue sin una ventana histórica completa).
Validación: formato, lint, tipos, 1.661 unit, 165 integration, build y gate
E2E (170 pasan, 2 omitidos).

#### `F7-06` — export personal de la matriz de riesgo

- Estado: `done` (iniciado y cerrado el 2026-10-01).
- Fase y dependencia: Fase 7; `F7-05` cerrado, luego de `F7-08`.
- Controles: `TM-02`, `TM-16`. La ruta directa falla cerrada en `locked`.
- Contrato: `sector-risk-export-1.0.0`, CSV UTF-8 rectangular, una fila para
  `^SP500TR` y una por security del sector. Valores numéricos canónicos sin
  redondeo de presentación; los nulos conservan el motivo y nunca se vuelven cero.
- Metadatos en cada fila: fecha efectiva y cutoff de identidad, política
  `as_known`, versiones de clasificación, población, matriz, fórmula y base de
  retorno; definición de Sortino y de la recta; parámetros, fuente, URL,
  atribución y nota de derechos. Los CEDEAR conservan emisor y ratio sin fusionar
  security subyacente y depositaria.
- Frontera: `GET /sectores/[sector]/export` acepta sólo un sector declarado sin
  query string; lee la misma matriz que la página. Exige modo `personal` y
  derechos exportables vigentes de las cuatro fuentes, incluso las dos que
  respaldan una ausencia CEDEAR. La respuesta es privada y sin caché; rechazos y
  fallos devuelven texto genérico con `X-Request-Id`. La página mantiene la
  matriz visible, informa un fallo de descarga y ofrece reintentar.

Evidencia:

- Sobre la base personal, Energy produjo 22 registros de datos: la referencia y
  21 securities, con columnas rectangulares y un CSV descargable desde la página.
- Revisión renderizada a 1440 y 390 px: sin overflow horizontal, axe con 0
  hallazgos serious/critical, fallo 503 mostrado en línea y reintento exitoso.
  Las capturas no entran al repositorio (ADR 0006).
- Tests de serialización (derechos, exactitud, nulos, fórmula CSV), ruta
  (personal, locked, parámetros inválidos, fallo de DB) y E2E para la URL directa
  en personal sin DB y en locked. format, lint, typecheck, unit, integration,
  build y gate E2E pasan.

Sigue `F7-07`: degradación, reconciliación y quality score explicable.

#### `F7-07` — calidad explicable de la matriz

- Estado: `done` el 2026-10-01. Cierra la Fase 7.
- Fase y dependencia: Fase 7; `F7-05` cerrado.
- Controles: `TM-05`, `TM-16`.
- Contrato: `sector-risk-quality-1.0.0`; nota operativa 0–100 con pesos
  declarados: completitud 40 %, frescura 20 %, comparabilidad 20 % y validación
  interna 20 %. El acuerdo entre fuentes queda `null` porque hay una sola fuente
  de precios; el sector vacío queda sin nota.

Criterios cerrados:

- cada `null` de Sortino conserva su motivo y reduce sólo el componente al que
  corresponde; la nota no reemplaza el panel «Sin valor» ni convierte ausencias en
  cero;
- la lectura reconcilia IDs de población, cantidad del ajuste, cuadrantes y
  distancias decimales; un desacuerdo falla cerrado antes de mostrar la matriz;
- la superficie muestra nota, cinco componentes, numeradores, denominadores,
  antigüedad en días y la regla de frescura sin calendario de feriados;
- la nota declara que la reconciliación es interna y no valida de forma
  independiente los precios de Yahoo.

Evidencia:

- Tests de la regla: cobertura parcial por historia insuficiente, nota completa,
  frescura degradada, sector vacío, security perdida y distancia alterada.
- Sobre Energy en la base personal, la nota y sus componentes renderizan en
  1440 oscuro y 390 claro; ningún POST de refresh llegó al servidor durante la
  revisión. Axe: 0 hallazgos serious/critical; overflow horizontal: 0 px en los
  dos anchos. Detector Impeccable: `[]`.
- `pnpm lint`, `pnpm typecheck`, 1.660 unit, 165 integration, build y gate E2E
  (170 pasan, 2 skipped) pasan. Sin migración ni fuente nueva.

**Gate de Fase 7:** pasa. Las securities sin historia o downside mantienen su
`null` con motivo; la referencia usa la misma fórmula, base y ventanas; el CSV
personal declara la procedencia de cada columna. La calidad operativa queda
versionada y su límite de una sola fuente aparece junto al resultado.

`F3-01` está en curso: selector determinista de arquetipo.

#### `F7-09` — descripción del negocio en el punto seleccionado

- Estado: `blocked` desde el 2026-10-29 al priorizar el owner `F6-22`. Sale del
  bloqueo cuando el owner elija las citas del Item 1 de la población restante;
  sólo él puede publicar una cita revisada.
- Decisión: extracto **literal en inglés** del Item 1 del último 10-K, sin síntesis IA. El owner elige la cita y el comando comprueba que aparece exactamente en la sección SEC; un candidato automático sirve sólo para revisar, nunca se publica solo.
- Implementación: `company_business_excerpts` append-only por entidad, accession y versión; aceptación y URL del filing. `companies:describe --ticker <T>` previsualiza con dos solicitudes SEC medidas; `--apply --quote '<texto>'` publica una cita comprobada. `--sector <code>` lista la población sin red. La matriz lee sólo la versión aprobada y sólo filings aceptados al corte; si falta extracto, conserva Finviz como salida manual.
- Evidencia: `0041` aplicada en PostgreSQL local, de tests y Neon personal; AAPL publicado en local y Neon con la frase de productos y servicios. La primera regla automática confundió descripciones generales con productos o estrategias parciales; sus filas de versiones anteriores quedan fuera de la consulta. Pasan 3.309 unit, 1 integration focalizado, lint, tipos, formato y build webpack. AAPL seleccionado se revisó en 1440 y 390 px sin desborde ni violaciones axe WCAG. [PR #84](https://github.com/smariconde/finance_portal/pull/84) como primer incremento hacia `main`, después del merge de `F6-21`; CI `quality` y E2E/accesibilidad verdes en la rama original. Falta cobertura de los demás emisores.
- Criterio de cierre: frases revisadas para la población elegida, sin atribuciones parciales engañosas; fecha y fuente legibles, ausencia explícita, corte temporal y gates de UI y PostgreSQL aprobados.

### Fase 8 — divergencias fundamentales

`F8-01` está en curso desde el 2026-10-26. El primer incremento implementó
`fiscal-endpoints-1.0.0`: selección de dos cierres fiscales a 2/5 años (±45 días),
precio de la fecha de cierre o de los siete días calendario anteriores,
capitalización con acciones instantáneas al cierre (no con las diluidas promedio),
y faltantes nombrados por extremo. El EPS diluido se elige entre operaciones
continuas y GAAP reportado, sólo entre observaciones anuales visibles al corte.
Como el cierre crudo no guarda instante de publicación, una consulta `as_known`
del mismo día no lo usa: exige una fecha de conocimiento posterior a la rueda.
Las pruebas cubren tolerancias, revisión futura, nulos, cero, negativos, moneda
distinta y texto no finito. Al cerrar ese primer incremento faltaban la lectura
sectorial, el ajuste por splits y el job durable.

**Segundo incremento, 2026-10-26.** La lectura de sólo lectura une esa
población con seis conceptos SEC por emisor y una serie de cierres por security,
con concurrencia y límites explícitos. Reutiliza la lectura fiscal si el emisor
tiene más de una security; en ese caso deja la capitalización sin calcular hasta
reconciliar acciones por clase. `pnpm divergences:inspect --sector <code>` mide la
cobertura guardada sin proveedores. En la base personal, Communication Services
tiene 24 securities: dos con pares fiscales 2Y y 5Y, ninguna con todos los
extremos completos. Las demás carecen de ventana SEC; los pares disponibles
señalan EPS, acciones diluidas y cierres faltantes. La lectura operativa se limita
al corte actual porque el repositorio de corridas sólo expone la última ancla
fiscal. Siguen pendientes la ingesta durable por sector, el ajuste entre bases de
splits y la lectura histórica del ancla. Aún no hay matriz. `F8-01` permanece
`in_progress`.

**Tercer incremento, 2026-10-26.** `fundamentals:backfill --sector` reutiliza
el job SEC durable, con lease, presupuesto y pausa/reanudación, pero filtra los
filers por la población versionada del sector y conserva sus antecesores de
reporte. El plan de Communication Services contiene 24 securities y 21 filers,
sin antecesores de reporte; el techo conservador es 1.386 requests, repartibles
en varias jornadas por el presupuesto diario. Sólo se ejecutó el plan sin red
ni escritura; no se creó un job. `prices:ingest --sector <code>
--fiscal-history` pide siete años para alcanzar el cierre de hace cinco
ejercicios fiscales; el modo habitual conserva cinco años. La ingesta de precios
sigue siendo manual y su dry run sí consulta al proveedor. Faltan una ejecución
sectorial, el ajuste entre bases de splits y el ancla histórica antes del gate.

**Cuarto incremento, 2026-10-26.** `fiscal-endpoints-1.1.0` lee los eventos de
precio de cada security. Si un split posterior al cierre fiscal precede la
publicación de las acciones o del EPS elegido, conserva el dato y su fuente,
pero marca esa base como no reconciliada y no calcula la capitalización con
precio crudo y acciones posiblemente reexpresadas. El caso de split queda
probado sin red. Aún falta convertir esas bases para cerrar `F8-01`.

**Quinto incremento, 2026-10-26.** La lectura sectorial admite un corte histórico
explícito y busca, para cada CIK del linaje, la última corrida con ancla que ya
estaba registrada en `knownAt`. Una corrida posterior no presta su ancla al
pasado; si no hay ninguna, el emisor queda sin par fiscal en ese corte. La
selección de observaciones conserva su propia política `as_known`. Es una lectura
local sin red, migración ni cambio en las filas publicadas. Falta reconciliar la
base de splits y ejecutar las ingestas sectoriales antes de cerrar `F8-01`.

**Sexto incremento, 2026-10-26.** `fiscal-split-basis-1.0.0` y
`fiscal-endpoints-1.2.0` llevan el precio crudo, EPS y acciones a la última base
de split verificada al corte. Cada split de mercado posterior al precio necesita
una única acción SEC visible con el mismo ratio y orden de publicación: el
`effectiveOn` de SEC es el cierre del primer período en base nueva, no el día de
la rueda. La vintage SEC decide si su valor ya estaba reexpresado; el precio se
divide y las acciones se multiplican por el factor necesario. Se conservan los
valores crudos, los IDs de las acciones, el factor y los valores comparables. Si
falta una fuente, hay más de una correspondencia o se mezclan sujetos de reporte,
se nombra la falta y no se calcula market cap. No se agregaron rutas, migraciones
ni llamadas de proveedor. La lectura local de Communication Services sigue con
24 securities, dos pares por ventana y cero pares completos; faltan la ingesta
sectorial y validación con datos reales antes de cerrar `F8-01`.

**Séptimo incremento y cierre, 2026-10-26.** El job SEC de Communication
Services terminó con 21/21 filers, 52 solicitudes y cero fallas; la ingesta de
precios amplió a siete años las 24 securities (37.418 ruedas recibidas). El
lector corrigió la unidad real de EPS de la SEC (`monetary_per_share`) y el cruce
de splits: el cierre de período que publica la SEC puede preceder al día del
evento de mercado. `fiscal-endpoints-1.3.0` y `fiscal-split-basis-1.1.0`
preservan ambos tiempos y exigen ratio y orden de publicación concordantes.
Netflix reconcilia su 10:1; Alphabet reconcilia el 20:1 pero no atribuye las
acciones agregadas a cada clase. La auditoría `point-in-time-audit-1.1.0`
mantiene fijo el corte económico al comprobar revisiones de hechos con `as_of`
futuro, como vencimientos de deuda.

La lectura guardada ahora tiene 21 pares fiscales a 2 años y 19 a 5; 6 y 4
tienen todos los extremos. Los demás conservan faltantes explícitos: historia
demasiado corta, acciones al cierre no reportadas, varias clases o un split sin
confirmación SEC. Ninguno se convierte en cero o en capitalización inventada.
Pasaron 3.149 unit y el gate point-in-time sobre 48.079 revisiones y 1.802
transiciones sin fallas. `F8-01` queda `done`; sigue `F8-02`, que calculará las
vistas y categorías sin CAGR antes de abrir la interfaz.

**`F8-02`, primer incremento, 2026-10-30.** Estado: `in_progress`.
`divergence-views-1.0.0` calcula sobre cada par fiscal alineado las tres vistas
de la especificación —principal market cap contra EPS diluido, agregada market
cap contra net income y por acción precio contra EPS—, `share_count_bias_pp`,
`per_share_gap_pp` (igual a la brecha principal menos el sesgo) y
`diluted_shares_cagr_pct`, en decimal, con `years = días / 365,2425`. Un CAGR
sólo existe entre dos puntas estrictamente positivas; si no, `null` con motivo
(`no_comparable_year`, `missing_input`, `split_basis_unreconciled`,
`non_positive_endpoint`). Precio, EPS y acciones sólo valen con base de splits
reconciliada. El lado de beneficios da la categoría de cada vista: `comparable`,
`earnings_turned_positive`, `earnings_turned_non_positive`,
`earnings_non_positive` o `unavailable`.

Decisiones del owner, tomadas con la medición de Communication Services a la
vista: (1) el market cap usa acciones al cierre en las dos puntas y, si falta
alguna, acciones diluidas promedio del ejercicio en las dos, nunca mezcladas, y
el punto nombra la base (`marketCapBasis`); nunca cubre clases múltiples sin
reconciliar. Con sólo acciones al cierre la vista principal tenía 4 de 24
emisores comparables a 2 años (META, VZ, CHTR y otros no publican el conteo sin
dimensión); con el respaldo tiene 8 a 2 años y 5 a 5. (2) Se marca el punto cuyo
`|share_count_bias_pp|` supera 2 pp (`SHARE_COUNT_BIAS_TOLERANCE_PP`, cerca de un
2 % de acciones recompradas o emitidas por año): marca CHTR, TMUS, DIS, OMC,
TTWO, ECHO y TKO. `metric-catalog-1.1.0` pasa las métricas de divergencia a
`implemented` y agrega `aggregate_gap_pp`, `per_share_gap_pp` y
`diluted_shares_cagr_pct`. `divergences:inspect` imprime vistas, base y marca.
12 pruebas nuevas; 3.346 unit, lint, tipos, formato y build pasan. Sin red,
migración ni UI. Falta la conciliación básicas/diluidas del punto 7, la lectura
para la superficie y la interfaz (`F8-03` trae scatter y tabla).

**`F8-02`, segundo incremento, 2026-10-30: puente de dilución.** Cierra el punto
7 de la especificación. `fiscal-endpoints-1.4.0` lee también las acciones
básicas promedio y `NetIncomeLossAvailableToCommonStockholdersDiluted` del mismo
ejercicio, y `fiscal-split-basis-1.2.0` lleva las básicas a la misma base de
splits; los dos conceptos ya estaban en la selección SEC, así que no hay
reingesta. `dilution-bridge-1.0.0`, por punta: dilución potencial
(`diluidas / básicas − 1`); acciones implícitas = numerador del EPS (el
etiquetado o, si falta, net income, nombrado) / EPS diluido, contra las diluidas
reportadas; y una cota de redondeo impreso —medio centavo sobre el EPS más media
unidad impresa del numerador y de las acciones, leída de los ceros finales—. Un
residuo mayor se nombra (`reconciled: false`), no se rechaza: EPS de operaciones
continuas, dos clases o preferidas caen ahí. Entre vistas,
`aggregate_gap − per_share_gap` es exactamente el efecto de acciones sobre
beneficios (`ni − eps`) menos el efecto sobre valor (`mc − precio`). Medido en
Communication Services: concilian 16 de 20 securities con insumos (14 de 17 emisores); T (0,35 %), VZ
(2,50 %) y News Corp (29,2 %) quedan nombrados, CMCSA sin base de splits y TTWO
sin EPS. La dilución potencial va de 0 % a 8,4 % (RDDT) y llega a 140 % en TKO,
cuyas diluidas incluyen las unidades convertibles de su controlante. 8 pruebas
nuevas; 3.354 unit, lint, tipos, formato y build pasan. Sin red, migración ni
UI. Sigue la lectura para la superficie y la interfaz.

**`F8-02`, tercer incremento, 2026-10-30: la superficie.** Bocetos aprobados por
el owner: ruta hermana `/sectores/[sector]/divergencias` con selector «Riesgo ·
Divergencias», logos como en la matriz de riesgo y, para un sector sin
fundamentales, una negativa explícita con el máximo de pedidos SEC que costaría
bajarlos y la cuota que queda hoy, para no pedirlo cuando no alcanza. La lectura
`sector-divergence-matrix-1.0.0` arma vistas y puente por security y horizonte,
el CEDEAR al corte y la cobertura SEC por emisor; el render no sale a la red ni
escribe. `MatrixChart` admite rótulos de ejes, diagonal y marcas, sin cambiar la
matriz de riesgo. La sidebar deja de anunciar «Divergencias» como planificada.
Communication Services: 8 puntos a 2 años, 3 marcas; Energy, 2 puntos y el aviso
de cobertura. axe 0 serious/critical y sin overflow a 1440 claro y 390 oscuro;
detector de Impeccable sin hallazgos. 3.360 unit y 222 E2E (3 omitidas) con la
ruta nueva sin base y trabada; lint, tipos, formato y build pasan. Falta el botón
de descarga con control de cuota; `F8-03` sigue con filtros y detalle.

**`F8-02`, cuarto incremento, 2026-10-30: el botón de descarga.** Antes de
escribirlo se midió la base personal: en Energy sólo DVN tenía fundamentales y su
vista a 5 años no tenía precio, porque la matriz de riesgo guarda cinco años y el
cierre de hace cinco ejercicios queda antes. Decisiones del owner: el botón baja
SEC **y** siete años de precios, y está habilitado mientras la cuota cubra el
peor caso de un filer (66 pedidos), que se reserva antes de empezar cada uno.
`sector-divergence-download-1.0.0` ([ADR 0064](../architecture/adr/0064-sector-divergence-download.md))
es un paso idempotente en dos fases: companyfacts de los filers sin corrida
anclada (job `sec_companyfacts_backfill`) y, sin nada pendiente en la SEC, siete
años de precios para las securities con un cierre fiscal anterior sin precio
(`yahoo_prices_refresh` con selección `fiscal-price-history-1.0.0`). La corrida
de siete años registra el inicio pedido en `selectionAnchorOn`, así que una
security que cotiza desde después de su cierre no se vuelve a pedir; un filer
revisado por un job terminado sin ancla se nombra y sólo se reintenta con
«Reintentar». `downloadSectorDivergenceData` tiene las guardas de
`refreshSectorPrices` (`TM-03`) y no devuelve el ID del job. El render sólo lee
lo que un clic bajaría. 16 pruebas nuevas; 3.383 unit, 222 E2E (3 omitidas),
lint, tipos, formato, build y detector de Impeccable pasan. Sin migración.

**Medición y cierre, 2026-10-30, en Production sobre Neon** (decisión del owner).
El owner tocó el botón en Consumer Staples, que no tenía fundamentales: un job SEC
de 31 filers terminó 31/31 en 66 s con 74 pedidos (≈2,4 por filer, contra un peor
caso de 2.046), y el paso siguiente planeó solo un job de siete años para 32
securities, que terminó 32/32 en 32 s con 32 pedidos a Yahoo. Las 32 corridas
quedaron ancladas en 2019-10-16. Leída de Neon, la matriz tiene las 33 securities
con ejercicio fiscal, 23 comparables a 2 años y 22 a 5, 10 marcas de sesgo y
ninguna sin precio de cierre fiscal. Sin fallas ni reintentos. `F8-02` queda
`done`; sigue `F8-03`.

**`F8-03`, 2026-10-30: filtros, valor crudo de los outliers y tabla.** La
leyenda decía que un punto fuera de escala tenía «su valor exacto en la tabla»,
pero la tabla mostraba brechas y no los CAGR de los ejes. Ahora la tabla abre
con los dos ejes de la vista —valor crudo y la misma flecha que el punto
recortado, dicha en palabras para el lector de pantalla— y el market cap con su
base. Filtros, con decisiones del owner: acceso local (con CEDEAR), market cap
al último cierre fiscal con umbrales fijos en US$ (≥ 10.000, 50.000 y 200.000
millones; «B» se leería como billón) y calidad igual a puente del EPS conciliado
en las dos puntas; los puntos no cambian de tamaño. Un filtro activo deja afuera
a quien no tiene el dato que lo decide. Gráfico, paneles y tabla leen el mismo
conjunto, y el panel del punto suma market cap y el puente de la punta anterior.
`divergence-views-1.1.0` publica el nivel de market cap en la base de la vista.
Revisión renderizada con la base local en Communication Services: los filtros
llevan de 24 a 7, 6 y 4 securities; APP queda recortado con +309,8 % en la
tabla; axe 0 serious/critical y sin overflow a 1440 claro y 390 oscuro; la tabla
vuelve a entrar en 1440 (1.088/1.088 px). 3.389 unit, E2E, lint, tipos, formato,
build y detector de Impeccable pasan. Sin red ni migración. Sigue `F8-04`.

**`F8-04`, 2026-10-30: golden y propiedades.** Un filer sintético recorre la
cadena completa del dominio —cierres fiscales, base de split, vistas y puente—,
como la lectura sectorial. El golden tiene nueve casos con los valores esperados
calculados **fuera del código**, con Python `Decimal` a 50 dígitos, y comparados a
ocho decimales: recompras, dilución, split 4:1 entre las puntas, outlier de
+606 %, respaldo con diluidas, las cuatro categorías de pérdida, tolerancia de
precio de siete contra ocho días, restatement antes y después del corte y un
corte sin el último 10-K. Las siete propiedades usan un generador con semilla fija
y 150 casos cada una, sin dependencia nueva: identidades exactas, invariancia ante
un split confirmado (ratios 2 a 20), split sin confirmación SEC sin ajustar,
escala de beneficios, beneficios no positivos sin tasa, revisión posterior al
corte sin efecto, y tasas extremas finitas y del signo de su razón. Fórmulas,
límites y la planilla del golden quedan publicados en
[`docs/data/divergence-golden.md`](../data/divergence-golden.md), con estado
`approved_owner` desde el 2026-11-02: el owner confirmó los nueve casos y
cerró el gate de la Fase 8. 16 pruebas nuevas; 3.405 unit, lint, tipos,
formato y build pasan. Sin red, migración ni UI.

**Refinamiento del 2026-11-02, pedido del owner:** el detalle seleccionado de
riesgo y divergencias repite el logo o monograma y enlaza a Finviz siempre que
haya ticker. La valuación también ofrece Finviz desde el encabezado, incluso
sin descripción o corrida. El rótulo largo del eje Y de divergencias va arriba
del gráfico para que no se corte. Tipos, lint, formato, build, 40 pruebas
focalizadas y E2E (222 aprobadas, 3 omitidas) pasan; la matriz de divergencias
se revisó con datos locales a 1440 y 390 px, sin overflow. No cambia fuentes,
fórmulas, ingesta ni esquema. Sigue `F9-01`.

**`F9-01` cerró el 2026-11-02** con la
[ADR 0065](../architecture/adr/0065-bcra-monetary-catalog-vintages.md), el
módulo `src/modules/macro-series/`, la migración `0046` con su rollback y los
comandos `pnpm bcra:catalog` y `pnpm bcra:series`. Decisiones del owner:
derechos `approved_personal` con acceso automatizado `allowed`; un set
declarado de 35 «Principales Variables» con historia completa; la primera
descarga trae la historia y las siguientes, una página por serie, porque la API
cobra por request y no por punto. Cada variable versiona su definición
(descripción, unidad, frecuencia, moneda, metodología) en la observación, cada
punto guarda su cadena de revisiones con retiros explícitos, y la base de una
serie se fija con su primera descarga, así que un cambio de unidad rechaza la
descarga con `definition_basis_changed`. El parser rechaza un sobre o una
clave cambiados, una paginación que no cierra —el `count` del catálogo es lo
que queda desde el `offset`, el de datos el total— y un orden que no es
descendente. Las guardas de retiro y de cambio masivo cuarentenan.

Evidencia medida contra el cable real, en una réplica vacía:

- catálogo: 9 requests, 1.610 definiciones sin rechazos;
- primera descarga: 89 requests en 3 min 18 s, 198.529 puntos, 25 MB;
- actualización: 35 requests y 35 corridas `duplicate`;
- conciliación con el último valor del catálogo: 35 de 35; en nueve el dato
  llega más lejos que el catálogo (CER, UVA, bandas);
- rollback limpio.

Pasan 3.461 tests unitarios, 229 de integración, lint, tipos, formato y build.
Sin UI: la base personal todavía no tiene descargas, que el owner corre a mano.
Sigue `F9-02`.

**Carga en producción del 2026-11-03:** el catálogo y las 35 series se
descargaron en el Neon de Production (98 requests; 1.610 definiciones y
198.529 puntos, la base pasó de 212 a 239 MB) y las 35 concilian con el
catálogo. La base local queda sin datos del BCRA: el owner no la usa.

**`F9-02` cerró el 2026-11-03** con la
[ADR 0066](../architecture/adr/0066-macro-real-and-dollar-transformations.md)
y el comando `pnpm macro:transform`, sin migración: las transformaciones son
lecturas. Decisiones del owner, tomadas sobre lo medido:

- el **IPC encadenado** desde la inflación mensual es el deflactor por defecto
  y el **CER** la alternativa diaria: el CER del mismo día va unos 45 días
  atrás del IPC, con un error del nivel de hasta ±20 % en 2019–2023;
- depósitos y préstamos (`MEyML`) sólo pasan a dólares, porque deflactarlos
  haría pasar una devaluación por crecimiento real;
- las tasas reales quedan para otro slice.

`macro-transform-1.0.0` transforma sólo montos `En millones de ARS`: el stock
de fin de mes por el IPC del mes, cada día por el CER o el mayorista **del
mismo día**. Lo que no se puede transformar es `null` con motivo
(`before_reference_history`, `reference_not_published`, `reference_gap`). La
serie y su referencia se leen con el mismo corte, y cada resultado publica las
fechas propias de cada una. Las referencias tienen su base fijada en código.
`cpi-chain-reconciliation-1.0.0` concilia la cadena con el interanual
publicado, y `declared-transformation-caveats-1.0.0` nombra con su fuente el
INDEC intervenido, los IPC provinciales de 2015–2016, los dos cepos y el
rezago del CER.

Evidencia medida en producción, sólo lectura:

- conciliación de la cadena: 992 meses con desvío del nivel de mediana 0,07 %
  y máximo 0,43 %, sin ninguno fuera de la tolerancia de 0,5 %;
- base monetaria real: 369 meses en pesos de 2026-09, y octubre
  `reference_not_published`;
- en dólares: 6.044 días; 5 quedan `reference_gap`, el feriado cambiario de
  abril de 2002.

La desestacionalización queda para `F9-04`, con series publicadas por la
fuente. Sigue `F9-03`.

**`F9-03` cerró el 2026-11-03** con la
[ADR 0067](../architecture/adr/0067-bcra-official-fx-quotes.md) y el comando
`pnpm bcra:fx`, sin migración. Decisiones del owner, tomadas sobre lo medido:

- se suma Estadísticas Cambiarias v1 del BCRA (`bcra-cambiarias-v1`), con los
  mismos derechos que la monetaria; el Banco Nación, que no tiene API, queda
  para `F9-05`;
- las monedas son USD, EUR, BRL y CNY, desde 1992;
- `usd_spliced` empalma la cotización del BCRA antes del primer mayorista, con
  el empalme nombrado;
- el dólar de mercado del cepo va aparte, en `F9-07`.

Para medir lo del cepo se calculó el CCL implícito de Galicia: queda 41 % y
75 % arriba del mayorista en la mediana de cada cepo, y menos de 1 % fuera.
La app mostrará dólar oficial y dólar CCL lado a lado.

El registro de series del BCRA recibe un perfil de fuente, y el monetario no
cambia. `bcra-cambiarias-v1-1.0.0` pagina por cotización, porque el `count`
cuenta cotizaciones y no días. Une las copias idénticas de un día, también
partidas entre páginas, y rechaza por nombre el día con valores distintos. Pide
hasta el día de Buenos Aires y deja ambiguo un código repetido del maestro
(`NIO`).

Evidencia medida contra el cable real, en una réplica vacía:

- primera descarga: 31 requests y 62 s para el maestro y las cuatro monedas,
  27.276 días y ~1,9 MB;
- actualización: 5 requests y cinco corridas `duplicate`;
- días rechazados: 5 en cada moneda, con valores distintos el mismo día;
- base monetaria en dólares empalmados: 7.475 días desde 1996 contra 6.044
  con el mayorista solo, con un salto de 2,08 % el 2002-03-04.

Sigue `F9-07`.

**`F9-07` cerró el 2026-11-03** con la
[ADR 0068](../architecture/adr/0068-implied-ccl-adr-pairs.md), la migración
`0047` con su rollback y el comando `pnpm ccl:ingest`. Es el pedido del owner:
en el cepo, el dólar oficial no era el accesible.

- **Pares.** Diez pares ADR declarados con ratio fechado, verificados sobre
  cierres crudos contra el mayorista de 2016–2019: GGAL, BMA, BBAR, TEO, EDN,
  PAM, CEPU, LOMA, SUPV e YPF. El ratio de YPF pasa de 1 a 10 con el split local
  de 2026; sobre la serie ajustada de Yahoo salía 10 desde siempre.
- **Patas.** Van crudas a `adr_pair_closes`, fuera del grafo, con la rueda en
  curso excluida por la regla de su mercado y la moneda exigida.
- **Cálculo.** `ccl-implied-1.0.0` toma la mediana de los pares con las dos
  patas cerradas el mismo día y exige tres. `fx-gap-1.0.0` mide la brecha.
- **Conversión.** `usd_ccl` va **al lado** de las conversiones oficiales, nunca
  en su lugar, con la advertencia `ccl_implied_market_rate`. Yahoo queda
  `owner_accepted`, como en la ADR 0026.

Evidencia medida contra Yahoo y el BCRA reales, en una réplica vacía:

- patas: 20 requests en 35 s, 103.411 ruedas y 11 MB;
- cobertura: CCL en 6.489 de 6.490 días desde 2000, con 3 a 10 pares por día;
  la diferencia entre el par más alto y el más bajo tiene mediana 3,8 %;
- brecha mediana por año: 0–2 % sin cepo, 35–55 % en 2012–2015, 69–103 % en
  2020–2023 y 5–6 % con las bandas;
- base monetaria a fines de 2023: 9.886 millones de dólares al CCL contra
  11.884 al oficial.

Sigue `F9-04`.

**`F9-04`, primer incremento del 2026-11-03.**
`argentina-indicator-1.0.0` define series de actividad, fiscal y externo con
frecuencia, unidad, moneda, ajuste estacional, base de precios, base de índice,
ámbito y segmento metodológico, y tres cálculos puros que niegan datos
incompatibles: variación mensual sólo sobre la serie desestacionalizada
publicada, resultado fiscal anual sobre PIB nominal del mismo año y saldo
comercial del mismo mes y base.

**`F9-04` cerró el 2026-11-03** con la
[ADR 0069](../architecture/adr/0069-argentina-activity-fiscal-external.md)
aceptada, la migración `0048` con su rollback, el comando
`pnpm argentina:indicators` y el
[runbook del token](../runbooks/indec-token.md). El INDEC lanzó su Catálogo
API-INDEC el 2026-11-02 y el slice lo adoptó como fuente primaria de la
actividad.

- **Fuentes.** `indec-api` (token JWT de la cuenta del owner que agrega la
  puerta, sólo hacia los dos servicios del EMAE) para el EMAE original,
  desestacionalizado, tendencia-ciclo y los 16 sectores;
  `argentina-series-tiempo` para los totales del ICA, el resultado primario y
  los intereses del IMIG y el PIB anual a precios corrientes. Cada serie
  declara su fuente; cambiarla es declarar otra serie.
- **Contrato.** Las definiciones suman filtros por servicio y escala; los
  puntos guardan el signo convencional del INDEC (`source_note`) y un cambio de
  signo es una revisión. El lector del INDEC (`indec-api-1.0.0`) cierra
  columnas, filtros, período y signos, y nombra `no_rows` y `unauthorized`.
- **Revisión.** Cada corrida compara la historia entera con lo vigente; lo
  retirado queda nulo con motivo y un cambio masivo queda `quarantined` hasta
  que el owner lo acepte.

Evidencia medida contra los cables reales, en una réplica vacía:

- el distribuidor iba un mes atrás del INDEC en EMAE y comercio exterior, y su
  EMAE de julio era una revisión vieja (151,554 contra 151,512);
- variación mensual desestacionalizada calculada contra la publicada: 2,5e-14
  puntos de desvío máximo en 271 meses; agosto de 2026, 0,065985 %;
- primario sobre PIB: −2,66 % en 2023, 1,78 % en 2024, 1,38 % en 2025; 2026
  `null` por año incompleto;
- saldo comercial calculado contra el publicado: 1,4e-12 M USD en 416 meses;
- 25 series, 6.694 puntos, 25 requests y ~2 MB; la segunda vuelta, 25
  `duplicate`;
- fuera del slice, medido y nombrado: el comercio exterior del INDEC no suma al
  total publicado (959 celdas suprimidas y 814 M «confidencial» en agosto) y el
  resultado financiero mensual del IMIG viene vacío en el distribuidor.

Sigue `F9-06`: la página Argentina con lo que ya está guardado. `F9-08` a
`F9-11` quedan en cola con su aceptación.

**`F9-06` cerró el 2026-11-03** con `/argentina`, enlazada desde la sidebar.
El owner eligió una sola página y que responda primero «¿cómo viene la
economía?».

- **Lectura.** `argentina-dashboard-1.0.0` lee todo a un solo corte, sin
  descargar: cinco tarjetas con su cifra y su fecha, y cinco bloques con la
  pregunta, la lectura en una frase, la fuente y la última fecha a la vista,
  el gráfico, la tabla equivalente y la metodología plegadas.
- **Bloques.** Actividad: EMAE desestacionalizado y tendencia, y un mapa de los
  16 sectores en variación interanual (`argentina-indicator-1.1.0` suma la
  interanual sobre la serie original). Dólar: mayorista, CCL implícito y bandas
  de dos años, con la brecha aparte. Monetario: inflación mensual, reservas y
  base monetaria real. Fiscal: primario e intereses sobre PIB por año completo;
  el año en curso sólo en pesos. Externo: exportaciones, importaciones y saldo,
  con la suma de doce meses sólo si están los doce.
- **Lectura de datos.** Los 25 indicadores se leen en dos consultas, primero
  las observaciones y después las definiciones, así una carga concurrente no
  rompe la página; el CCL lee sólo su ventana (`fromOn`). Las observaciones se
  insertan en lotes de 1.000: la primera carga en Neon, fila por fila, tardó
  más de veinte minutos.

Evidencia: build servido contra Production en sólo lectura, a 1440 y 390 px,
claro y oscuro: axe 0 serious/critical, 0 px de desborde y ningún `NaN`,
`undefined` ni `null` en el texto. Desde el host local la página tarda de 12 a
17 s por la latencia a Neon; Production corre en `iad1`, junto a la base.

Sigue `F9-05` o `F9-08`, a elección del owner.

**`F9-12` cerró el 2026-11-03** con la
[ADR 0070](../architecture/adr/0070-argentina-refresh-on-open.md), la
migración `0049` con su rollback y `refreshArgentinaData`, la tercera Server
Action que descarga. El owner pidió que la página se actualice sola.

- **Frescura.** `argentina-refresh-freshness-1.0.0`: lo diario (siete series del
  BCRA y las veinte patas del CCL) se revisa después de las 20:00 de Buenos
  Aires de cada día hábil; lo mensual (INDEC y Series de Tiempo), una vez por
  día. «Revisado» es la última corrida —un comando manual también cuenta— o el
  último job que terminó el sujeto.
- **Jobs.** `argentina_data_refresh`: un job durable por fuente con sólo lo
  atrasado, bajo su lease, su cuota y su kill switch, con los mismos recorders
  que los comandos. Una falla no se replanea sola; «Reintentar» sí.
- **Página.** Línea de estado con progreso real y recarga al terminar; el render
  sólo lee.

Evidencia en una réplica vacía con el catálogo del BCRA: primera visita, 52
items en cuatro jobs, 0 fallados, «Datos al día.» a los 98 s con la página
recargada; segunda visita, ningún job ni request.

**`F9-12`, corrección del 2026-11-04.** La captura del owner mostró 33 de 52
durante INDEC: el worker secuencial dejaba otras fuentes esperando. Ahora los
jobs de fuentes distintas avanzan en paralelo, conservando lease, ritmo y
cuota por fuente. La regla `argentina-refresh-freshness-1.1.0` revisa INDEC,
Series de Tiempo y Estimaciones Agrícolas una vez por semana de Buenos Aires;
lo diario sigue después del cierre hábil. Esto reduce las consultas mensuales
repetidas; una publicación puede verse hasta la semana siguiente. Se admiten
los jobs `1.0.0` ya abiertos para que terminen. Evidencia: tests de umbral
local y avance independiente, typecheck y lint. El job privado de INDEC estaba
en `0/19`: 60 intentos `credential_missing`, sin una request al proveedor,
seguidos por miles de tomas y liberaciones del lease al consultar la página.
Ahora la falta o invalidez del token bloquea sólo INDEC con una indicación
concreta; las demás fuentes continúan y el job se reanuda al configurar el
token. La latencia real del INDEC queda por medir después de configurarlo.
Vercel confirmó que la variable faltaba entonces en el proyecto, aunque estaba
presente en `.env.local`. La corrección de código quedó pendiente de build/CI: el build
local no pudo iniciar el proceso de CSS de Turbopack (`Operation not permitted`)
en este entorno; 3.704 unit, formato, tipos y lint pasaron. Vercel, `quality` y
E2E del PR #109 pasaron después del merge.

**`F9-12`, corrección 2 del 2026-11-04.** El token se agregó a Production,
pero el job privado siguió en `0/19`: los 60 rechazos anteriores habían gastado
la cuota UTC del día (`60/60`). La lectura de jobs abiertos omitía ese control,
mostraba «Actualizando INDEC» y lanzaba workers que sólo tomaban y soltaban el
lease. Ahora la lectura y el worker comprueban cuota y kill switch antes de
decir que un job abierto puede avanzar. Se muestra la hora de reposición y el
job se conserva para retomarlo al reabrir la página; no se altera el tope.
Prueba focalizada: un job abierto con `60/60` queda `blocked`, no inicia worker.
`pnpm test` (3.705), formato, tipos y lint, build de Vercel, `quality` y
`E2E and accessibility` del PR #110 pasaron.

**`F9-12`, corrección 3 del 2026-11-04.** La lectura privada de Production
mostró que pizarra, BNA y Estimaciones Agrícolas no tenían jobs ni corridas;
Yahoo sólo había terminado las 20 patas del CCL. El job abierto de INDEC
impedía planificar cualquier fuente nueva. El planificador ahora revisa cada
fuente sin job abierto por separado: puede crear los tres jobs de soja y pedir
sólo `soy_cbot_front` a Yahoo mientras INDEC espera su cuota. Una fuente con job
abierto conserva su cursor y no recibe un duplicado. La prueba de regresión
reproduce el job viejo de Yahoo y el INDEC abierto con cuota agotada; 13 pruebas
focalizadas y 3.706 unit pasan, junto con lint, tipos y formato. La verificación de CI y Production queda registrada en el
log de sesión del roadmap.

Sigue `F9-05` o `F9-08`, a elección del owner.

**`F9-13`, 2026-11-03.** Estado: `done`. Antes de seguir con la soja, el
owner pidió gráficos más útiles: ver el valor del punto que se toca, ir más
atrás en el tiempo, otra vista para los rangos largos, y comparar momentos
históricos, gobiernos y hechos importantes. Decidió marcar gobiernos desde 1983
y regímenes, y meter la vista por gobierno en este mismo slice.

- **Lectura.** `argentina-dashboard-2.0.0` manda cada serie mensual completa;
  una diaria va día por día en sus últimos cinco años y al cierre de cada mes
  en toda su historia (`month-end-close-1.0.0`: el último valor publicado del
  mes, nunca un promedio). El CCL se lee completo (unas 130 mil filas, debajo
  del techo de 200 mil de la lectura).
- **Contexto.** `argentina-timeline-1.0.0` declara doce presidencias desde
  1983, con los tres interinatos de 2001 juntos, y cinco regímenes
  (convertibilidad, INDEC intervenido, los dos cepos y las bandas), cada uno
  con su norma. Los cepos usan las mismas fechas que
  `declared-transformation-caveats-1.0.0`.
- **Comparación.** `point-change-1.0.0` compara un nivel por su cociente, con
  base estrictamente positiva, y una tasa o un saldo por su diferencia.
  `government-comparison-1.0.0` lee cada presidencia desde su asunción: la base
  es el último cierre previo, o el mes previo en una serie mensual; el mes de
  asunción cuenta para quien asume; las bases son índice, diferencia, tasa
  encadenada o suma acumulada; un hueco corta la línea, y en un acumulado la
  termina. Los interinatos quedan afuera.
- **Superficie.** `TimelineChart` tiene rangos de 1A a Máx, «Diario» o «Cierre
  de cada mes» a la vista, escala lineal o log (deshabilitada y explicada si hay
  valores ≤ 0), «Comparar dos puntos», gobiernos y regímenes que se pueden
  ocultar, una tabla del rango visible y una lista de las marcas con su fuente.
  `GovernmentChart` permite elegir hasta seis gobiernos, con el nombre al final
  de cada línea. Las vistas por bloque: actividad, dólar (mayorista o CCL),
  precios acumulados, reservas ganadas o perdidas y saldo comercial acumulado;
  la inflación suma «Interanual». Comercio pasó a líneas de exportaciones e
  importaciones sobre barras de saldo. La proyección de la valuación ganó
  lectura por año. Reemplaza la regla de `F9-06` «Recharts sin tooltip».

Evidencia: 38 pruebas del módulo y la suite completa de 3.619 unit pasan;
formato, lint, tipos, build y `test:e2e` (238 pasan, 3 omitidos) también. La
superficie se revisó sobre una página temporal con datos sintéticos que pasan
por los mismos builders, a 1440 px en claro y 390 px en oscuro: 0 px de
desborde, ningún `NaN` ni `undefined`, axe sin serious ni critical.

Revisión con datos reales (autorizada por el owner el 2026-11-03): el build se
sirvió contra el Neon de Production desde este host, con cada `POST` abortado
para que la actualización al abrir no escribiera. La página pesa 1,1 MB de HTML
(193 kB comprimido; el panel serializado son 644 kB, 281 kB de ellos el dólar)
y tarda 22–32 s desde acá: el pool de runtime tiene una sola conexión, así que
las lecturas «en paralelo» van en fila a ~450 ms por ida y vuelta, y el CCL
completo cuesta 4,3 s contra 2,4 s de la ventana de dos años, unos 2 s más en
total. En `iad1`, al lado de Neon, esa latencia desaparece. Con 0 px de
desborde, sin choques de rótulos ni texto inválido, salieron cuatro defectos
que la vista sintética no tenía, todos corregidos:

- La línea diaria y la banda cambiaria se cortaban en cada día que publicó una
  serie y no la otra (las filas son la unión de fechas). Ahora un trazo diario
  cruza nulos entre dos datos a lo sumo a una semana; un hueco mayor sigue
  cortado, y la lectura y la tabla siguen diciendo «Sin dato».
- Los ejes marcaban 3,7 %, 26,6 % o pasos de 350: `linearTicks` da pasos de 1,
  2, 2,5 o 5 por potencia de diez y el dominio va del primero al último.
- La base monetaria real abría en «oct 2026 · Sin dato», un mes sin IPC
  todavía: sin punto activo se lee el último que tiene alguna cifra.
- «Comparar dos puntos» fijaba el punto anterior al tocado, y el primero si el
  índice venía nulo: el índice de Recharts en el click es el de su último
  movimiento y `Number(null)` es 0. El punto sale ahora de la posición del
  puntero; las otras dos lecturas ignoran el índice nulo.

Con eso los puntos fijados caen donde se tocan (A 2004 y B 2024 a 1440 px; un
toque a 390 px). Axe sólo deja `region` moderado sobre la sidebar, que ya
estaba y no es de este slice. 3.623 unit y `test:e2e` (238) pasan.

**`F9-05`, incremento 1, 2026-11-04.** Estado: `in_progress`. El contrato puro
`soy-basis-1.0.0` exige pizarra spot Rosario en ARS/t, BNA divisas comprador
ARS/USD y una cotización de Chicago con contrato y unidad identificados, las
tres de la misma fecha de mercado y conocidas al corte. Convierte USD/bushel
con 36,7437 bushels/t, o centavos/bushel primero a USD/bushel, calcula
`(Rosario USD/t ÷ Chicago USD/t − 1) × 100` y
expone las tres fuentes y sus fechas de disponibilidad. Una serie continua
requiere regla de roll; ausencias, descalces de fecha y valores no positivos
se rechazan por nombre. No hay ingesta, base ni superficie en este incremento.

Fuentes revisadas: la [pizarra CAC de Rosario](https://cac.bcr.com.ar/es/precios-de-pizarra)
declara entrega inmediata, ARS/t y conversión informativa con BNA comprador; el
[BNA publica cotizaciones de divisas al cierre](https://www.bna.com.ar/Cotizador/MonedasHistorico/1000),
pero la consulta pública no autoriza por sí misma automatización y retención;
[CME ofrece los datos de contratos mediante una API licenciada](https://www.cmegroup.com/market-data/market-data-api.html).
[Yahoo muestra el contrato individual ZSX26.CBT en centavos por bushel](https://finance.yahoo.com/quote/ZSX26.CBT/history/),
pero sigue como candidato sin revisión de derechos específica para soja.
El [dataset oficial de soja](https://datos.magyp.gob.ar/dataset/soja-siembra-cosecha-produccion-rendimiento)
publica producción por campaña bajo CC BY 4.0. Siguen pendientes el canal y
derechos concretos para las tres cotizaciones, el perfil técnico del CSV
agrícola, las fixtures de proveedor, la persistencia y el bloque visual. No se
eleva ninguna fuente de precio de `rights_review_pending` por esta lectura.

**`F9-05`, incremento 2, 2026-11-04.** Estado: `in_progress`. Fuentes y
persistencia ([ADR 0071](../architecture/adr/0071-soy-basis-sources.md)).
Medido antes de codificar, contra los cables reales: la Cámara Arbitral exporta
la pizarra desde 2000 en una planilla (una request), el BNA entrega divisas
comprador desde 2002 en un CSV que responde sin sesión, Yahoo conserva pocos
contratos de soja vencidos y `ZS=F` coincide en 121 de 121 días verificables con
el contrato más cercano cuyo último día de negociación no pasó, y Estimaciones
Agrícolas trae la campaña 2025/26, que el CSV CC BY todavía no tiene.

Decisiones del owner: `owner_accepted` para la pizarra (sin términos), el BNA
(descarga para uso personal) y Estimaciones (sin licencia declarada); el
contrato de Chicago se nombra y el período de entrega se marca sin excluirse;
Estimaciones se concilia en cada corrida contra el CSV CC BY.

Entregado:

- cinco filas de allowlist, derechos y tope diario: `bcr-cac-pizarra`,
  `bna-fx` (el ID que el registro ya reservaba), `magyp-estimaciones` (`POST`
  sin credencial), `magyp-datos-abiertos` y el dataset `yahoo.futures-close` en
  la fila de Yahoo;
- lectores cerrados `bcr-cac-pizarra-1.0.0` (con `cac-peso-cents-1.0.0`),
  `bna-divisas-1.0.0`, `magyp-estimaciones-1.0.0` y `magyp-annual-csv-1.0.0`, y
  `magyp-reconciliation-1.0.0`;
- `cbot-soy-front-contract-1.0.0`: contrato, first notice day, último día de
  negociación y período de entrega de cada día;
- siete series en el registro de indicadores de `F9-04` (bloque `agro`,
  frecuencia `daily`, moneda `physical`), sin migración, en un set aparte;
  `pnpm argentina:indicators --soy`;
- `yahoo-chart-1.3.0`: fecha cada instante en la zona IANA del mercado. Con
  `1.2.0` cada rueda de verano de `ZS=F` caía el día anterior (796 en domingo);
  una acción sella a la apertura y no cambia.

Evidencia, en una réplica vacía y migrada: primera vuelta siete `succeeded`,
19.419 puntos y 5 requests; segunda, siete `duplicate`; 5,1 MB (~269 B/fila);
ninguna rueda en fin de semana. Basis calculado con `soy-basis-1.0.0` en 5.239
días: −20,7 % el 2026-11-03 con `ZSX26` en período de entrega; mediana de los
días de entrega −27,5 % contra −27,3 % del resto; 2023 con mediana −11,4 % por
el «dólar soja». Sigue: lectura del basis al corte, actualización al abrir
`/argentina` y el bloque de soja.

**`F9-05`, incremento 3 y cierre, 2026-11-04.** Estado: `done`. `/argentina`
lee la soja al mismo corte que los otros bloques
(`argentina-dashboard-2.1.0`, `soy-block.ts`): el basis de cada día de pizarra
con el BNA y Chicago **de ese día** —un día sin una pata dice cuál faltó, nunca
toma la de otro—, cinco años día por día y la historia al cierre de mes, la
última lectura con su contrato (`ZSX26 · en entrega`), la fecha propia de cada
pata y la producción por campaña con su tabla. Una sexta tarjeta lleva el basis.

La actualización al abrir (ADR 0070) suma pizarra y BNA con cadencia diaria y
Estimaciones una vez por día; `ZS=F` es un sujeto más del job de Yahoo, que
cuenta como revisión una corrida en cualquiera de sus datasets (`recordedIn`).
La rueda de un futuro entra al día siguiente, así que el último basis suele
ser del día hábil anterior.

Dos arreglos compartidos que salieron de la revisión: las tablas con scroll
propio son regiones etiquetadas y enfocables (axe marcaba
`scrollable-region-focusable` serious con cualquier tabla abierta), y un
gráfico de barras abre su dominio medio intervalo de cada lado (la primera
barra tapaba el eje y la última quedaba cortada, también en el bloque fiscal).

Evidencia, en una réplica vacía con BCRA, INDEC y Series de Tiempo frenados
por kill switch: abrir la página grabó las siete series y las 20 patas del CCL
en 58 s; la segunda visita no planeó nada. A 1440 px en claro y 390 px en
oscuro, con datos reales: 0 px de desborde, sin `NaN`, `undefined` ni `null`,
axe sin serious ni critical con las tablas abiertas (sólo `region` y
`landmark-unique` moderados de la sidebar, previos). Basis −20,7 % el
2026-11-03 con `ZSX26` en entrega; campaña 2025/26 de 49,3 millones de
toneladas, −3,6 % contra 2024/25.

Para Production: correr `pnpm argentina:indicators --soy --apply` contra Neon
o dejar que la primera visita lo baje (cinco requests).

**`F9-14`, 2026-11-04.** Estado: `done`. Después de ver la soja, el owner pidió
una línea horizontal para saber en qué altura del eje Y cae el punto y la
lectura al lado del mouse, no sólo en la franja, y dijo que la página se le
hacía lenta.

- **Medido primero.** Build de producción contra el Neon de Production, 1440
  px: 3.333 nodos, 10 gráficos, 1,5 MB. El scroll va a 60 cuadros por segundo
  aun con la CPU 4× más lenta y el puntero sobre los gráficos; mover el mouse
  sobre un gráfico no: p50 49,9 ms y p95 66,7 ms por cuadro. Cada movimiento
  re-renderizaba el gráfico entero. El comentario «el React Compiler memoiza
  este componente» era falso: el compilador no está activado en
  `next.config.ts`.
- **Cruz de lectura.** `HoverLayer` (`chart-hover.tsx`) dibuja encima del
  gráfico la vertical, los puntos, una horizontal punteada hasta el eje Y para
  la serie más cercana al puntero (`nearestByY`; con el teclado, la primera) y
  su cifra sobre el eje con un decimal más que los ticks (`axisReading`). Al
  costado va una etiqueta con la fecha, la presidencia y cada serie, de ancho
  según su texto (`readingWidth`); `readingPlacement` la pone a la derecha si
  entra, si no a la izquierda, y si no entra de ningún lado no la dibuja: en
  un teléfono taparía el eje, y la franja ya dice la cifra. La franja y la
  región `polite` quedan como el camino del teclado y del lector de pantalla.
- **Fuera de Recharts.** La capa ubica cada punto con `toPixel`, la misma
  cuenta lineal o log10 que el eje de dominio fijo, sobre el área que informa
  `PlotAreaProbe`. El dibujo y lo que deriva de los datos se memoizan a mano
  en `TimelineChart` y `GovernmentChart`, que además lee el mes desde la
  posición del puntero como ya lo hacía la línea de tiempo. Con la CPU 4× más
  lenta, mover el mouse queda en p95 16,7 ms.
- **Marco al tocar.** Recharts 3.8 pone `tabindex=-1` en sus capas
  (`ZIndexPortal`): un toque les daba foco y el anillo global dibujaba un
  marco blanco alrededor del dibujo. `ChartContainer` les quita el contorno,
  como ya hacía shadcn con las otras capas; no están en el orden de Tab.

Evidencia: 22 pruebas de `src/app/argentina` (toPixel, nearestByY,
readingPlacement, readingWidth, axisReading); revisión con datos de
Production y cada `POST` abortado, a 1440 px en claro (diez gráficos, mitad y
borde derecho, y la vista «Por gobierno») y a 390 px en oscuro con toque y
teclado: 0 px de desborde, sin `NaN` ni `undefined`, axe sin hallazgos en
móvil y sólo `region` moderado de la sidebar en escritorio, previo. La primera
medición de rendimiento, antes del slice, abrió la página sin abortar los
`POST` y disparó una actualización real a las 19:13 UTC: cuatro jobs (Yahoo,
BNA, Estimaciones y pizarra), siete ítems, todos `completed`.

Fuera de este slice: el gráfico de proyección de `/valuacion/[ticker]` sigue
con su lectura por año; la brecha Rosario–Chicago al dólar efectivo de
exportación y las fechas de la soja van en su propio slice.

**`F9-15`, 2026-11-04.** Estado: `done`
([ADR 0072](../architecture/adr/0072-soy-gap-effective-export-dollar.md)). El
owner vio un pico de +37,6 % en la brecha de noviembre de 2023 y preguntó si
era un error; pidió además llamarla «brecha» y marcar fechas de la soja para
decidir cuándo vender.

- **Medido primero.** El pico es la conversión: la pizarra en pesos subió 25 %
  tras el balotaje y se dividía por el BNA de 356,60, mientras el exportador
  liquidaba 50 % al CCL. Con los tramos declarados, la mediana de cada régimen
  queda entre −23 % y −37 % (tabla en la ADR). De paso: el BNA del 2023-12-07
  vino como 384 entre 362,70 y 364,95 (el mayorista del BCRA fue 364,41); es
  un error de la fuente, no afecta la brecha porque la pizarra estuvo «S/C».
- **Tramos y fórmula.** `soy-export-fx-regimes-1.0.0` declara siete tramos con
  su decreto, verificados contra cada norma; `soy-effective-basis-1.0.0` usa la
  tasa fija o la parte del BNA comprador más el resto al CCL implícito del
  mismo día, y nombra `missing_ccl` sin tomar otro día. El 549/2023 fue 70/30,
  no 50/50 como se le había dicho al owner.
- **Fechas.** `soy-market-events-1.0.0`: trece cambios de retenciones al poroto
  desde el Decreto 37/2019, con los escalones de 2020, el 0 % del 682/2025 y
  el cronograma del 423/2026; la cosecha de abril a junio como convención.
- **Superficie.** `argentina-dashboard-2.2.0` pasa el CCL al bloque de soja.
  `TimelineChart` acepta un `context` con tramos, temporadas y fechas que
  reemplaza a los regímenes generales; la vista «Brecha» dibuja la del
  exportador sólida y la oficial punteada; tarjeta, tabla y lectura dicen
  «brecha», y la lectura agrega la retención vigente y, dentro de un tramo, la
  brecha al dólar del exportador.

Evidencia: 13 pruebas nuevas en `soy-basis` (tramos, borde de cada tramo,
mezcla con el CCL del día, `missing_ccl`, nulos, cero, negativo y no finito;
retenciones ordenadas y vigentes por día; cosecha) y 2 en el bloque; revisión
con datos de Production y cada `POST` abortado a 1440 px claro (2A, 5A y Máx,
lista de fechas abierta) y 390 px oscuro con toque: 0 px de desborde, sin
`NaN` ni `undefined`, axe sin hallazgos en `#soja`. Un rótulo que se salía del
dibujo en el teléfono ahora no se dibuja.

Fuera de este slice: descomponer la brecha (retención, prima FOB, fobbing) y
la decisión de vender o guardar (futuros de Matba-Rofex, costo de almacenaje y
financiación) piden medir fuentes primero.

**`F9-08`, incremento 1 (2026-11-05).** Estado: `in_progress`.

El Catálogo API-INDEC confirmó dos servicios nuevos: `ipc_nacional` y
`valorizacion_canastas_cba_cbt`. Quedan declaradas siete regiones del nivel
general y las doce divisiones nacionales del IPC, todas en base diciembre de
2016=100, más CBA y CBT por adulto equivalente del GBA en pesos. Cada una
conserva su filtro completo; el lector `indec-api-1.1.0` exige las columnas
exactas de ambos servicios y falla ante un filtro, signo o período distinto.
`pnpm argentina:indicators --expanded` planea las 21 series y `--indicator`
permite una. El set sigue separado de la actualización automática de
`/argentina`: la carga completa pide dos requests por serie, más los 19 del
EMAE en otra vuelta, frente al tope de 60 por día. El IPC del INDEC desde
2016 no reemplaza la cadena del BCRA desde 1943.

Por cada serie, una segunda lectura del mismo servicio verifica su última
variación mensual publicada (`v_m`) contra dos niveles contiguos. La política
`indec-monthly-reconciliation-1.0.0` tolera 0,051 puntos porcentuales por el
redondeo de la tasa a una décima; un faltante, cambio de mes o discrepancia
rechaza la corrida antes de publicar. La tasa leída se descarta, la fuente
conserva sólo los niveles normalizados y la CLI informa la conciliación.

Evidencia: cuatro historias completas leídas por la puerta medida —IPC
nacional y alimentos, CBA y CBT—, 488 niveles y ocho requests, con las cuatro
variaciones de septiembre de 2026 conciliadas; la mayor diferencia fue
0,03361 pp. Pruebas sintéticas del cable y de fallos de filtro, schema, nulo,
período, cero y discrepancia; pasan `3.743` pruebas unitarias, lint, tipos y
formato. El build con Turbopack no completó en este entorno: su proceso de CSS
recibe `Operation not permitted` al intentar abrir un puerto local; el intento
con webpack tampoco completó (`Could not parse output from TypeScript's
--showConfig`). Falta la vuelta
completa de 21 series y la persistencia/replay en un entorno con la migración
`0048`: el PostgreSQL de `.env.local` no la tiene y no se escribe Production
desde esta rama. Sigue el resto de `F9-08`: salarios, IPI, ICC y SIPM, con
sus perfiles y signos propios; el servicio beta no listó salarios entre sus
servicios al 2026-11-05, así que su fuente deberá declararse por separado.

**`F9-08`, endurecimiento del incremento 1 (2026-11-05).** Estado:
`in_progress`. El lector niega un nivel cero o negativo de IPC o canasta en
cualquier mes de la historia, antes de pedir la variación mensual. Una tasa
mensual negativa sigue siendo válida si concilia. Pruebas del cable y del
adaptador cubren el valor histórico inválido; 3.745 unit, formato, lint, tipos
y `git diff --check` pasan. La integración PostgreSQL sigue sin ejecutarse en
este entorno: la conexión a la base de pruebas local devuelve `EPERM`. El build
vuelve a fallar en PostCSS/Turbopack al abrir un puerto local (`EPERM`).

**`F9-08`, persistencia del incremento 1 (2026-11-05).** Estado:
`in_progress`. Una prueba de integración usa el adaptador INDEC con cable
sintético, concilia dos publicaciones del IPC, guarda la segunda como revisión
sin borrar la primera y verifica que una tercera tasa inconciliable no cambie
las observaciones. Las cuatro pruebas del repositorio de indicadores pasan en
PostgreSQL dedicado al habilitar la conexión local; lint, tipos y diff pasan.
El build también falla con acceso ampliado en PostCSS/Turbopack al abrir un
puerto local. El catálogo público no expone por HTML los perfiles de IPI, ICC
o SIPM; siguen pendientes los nombres, columnas y filtros observados antes de
declarar otra familia.

**`F9-08`, incremento 2 (2026-11-05).** Estado: `in_progress`.

Las capturas del owner identificaron `ipi_manufacturero`, `ipi_minero` y
`sipm_precios_mayoristas`. Una lectura medida de cada servicio confirmó las
columnas, las claves y los filtros del nivel general. Quedan declaradas cinco
series nuevas fuera del refresh automático: IPI manufacturero desestacionalizado
(base 2004), IPI minero desestacionalizado (base 2016) e IPIM, IPIB e IPP del
SIPM (base 1993; referencia diciembre de 2015=100). El lector
`indec-api-1.2.0` cierra el perfil de los tres servicios y falla ante columna,
filtro, período, signo o nivel no positivo. Para el SIPM, la única nota textual
observada, `* Dato provisorio`, se normaliza al signo convencional `*`; otra
nota se rechaza. La política `indec-monthly-reconciliation-1.1.0` coteja la
variación intermensual de cada IPI con tolerancia de 1e-8 pp porque el cable
publica precisión completa; IPC, canastas y SIPM conservan 0,051 pp para tasas
redondeadas a una décima.

Las cinco historias completas conciliaron antes de publicar: 128 y 116 niveles
de IPI, 130 niveles de cada índice del SIPM, 634 en total y diez requests. El
mayor desvío de IPI fue 5,84e-15 pp; el mayor del SIPM, 0,04256 pp. El set
`--expanded` pasa de 21 a 26 series y su plan inicial pide 52 requests, dentro
del límite diario de 60 sólo si el día tiene cuota suficiente. `--indicator`
permite una serie por vez. Pruebas sintéticas cubren los tres cables, los
filtros, las notas, el cero, la tasa negativa de IPI y el rechazo de una
discrepancia. Tres fixtures sintéticas independientes fijan el cable de cada
servicio; 3.754 unit, lint, tipos y diff pasan. No se escribió Production.
Siguen salarios e ICC, que necesitan sus perfiles y fuentes observados, y la
persistencia/replay del nuevo set sobre una base con `0048`.

**`F9-08`, perfil ICC (2026-11-05).** Estado: `in_progress`.

El owner indicó `/icc_precios_construccion`; dos consultas medidas confirmaron
el nivel general `ICC` del GBA, `codigo_apertura=0`, `codigo_CPC_1=-`,
`clasificador=ICC 93`, base 1993 y referencia enero de 2022=100. El lector
exige las 16 columnas observadas y los filtros completos; normaliza sólo la
nota exacta `* Dato provisorio` al signo `*`. `icc_gba_general` queda en el set
manual `--expanded`: ahora 27 series y 54 requests esperadas. Una fixture
sintética independiente y el contrato del adaptador cubren forma, nota y
conciliación. La lectura completa del ICC no se hizo: la puerta cortó antes del
socket al llegar a 60/60 solicitudes INDEC del día en la base local. No subir el
tope ni cambiar de base para eludirlo; después de su reposición queda pendiente
conciliar el cable completo, persistir y repetir la corrida. El índice de
salarios sigue sin servicio observado.

**`F9-08`, set completo leído (2026-11-06).** Estado: `in_progress`.

Las capturas del owner identificaron `/indice_salarios`. El servicio confirmó
el nivel general (`IS 2001`, nivel `0`, código `0`) con base octubre de 2016=100
y variación mensual publicada a dos decimales. `wages_general` usa el perfil
cerrado de 14 columnas y tolera 0,0051 pp para ese redondeo. Su primera fila
de octubre de 2015 tiene `valor_null=///`: se conserva como faltante, no como
cero. El ICC también completó su lectura real después de reponerse la cuota.

El set manual `--expanded` ahora tiene 28 series y requiere 56 requests en una
vuelta ordinaria; no se mezcla con las 19 del EMAE dentro del tope diario de 60. Se leyeron y conciliaron las **28 historias completas**: 3.390 niveles y
56 requests en total. La mayor diferencia fue 0,04916 pp (división 05 del
IPC), dentro de 0,051 pp; salarios difirió 0,00140 pp y los IPI menos de
6e-15 pp. Las fixtures sintéticas independientes cubren los cuatro servicios
nuevos, incluido el null de salarios. Pasan 3.758 unit y cinco pruebas de
integración del repositorio en PostgreSQL, además de lint, tipos, formato y
diff. No se escribió Production. Falta persistir y repetir el set completo
en una base personal migrada, y superar el build, que continúa fallando en
PostCSS/Turbopack al abrir un puerto local en este entorno. En la primera
prueba, la vía webpack también falló al interpretar la salida de TypeScript
`--showConfig`, aunque `pnpm exec tsc --showConfig` devolvía JSON válido.
Ese era el gate previsto; la entrega posterior registra la excepción explícita del owner y deja 25 replays reales pendientes.

**`F9-08`, replay del set declarado (2026-11-06).** Estado: `in_progress`.

Una prueba de integración publica las 28 definiciones ampliadas en PostgreSQL
de pruebas con dos niveles sintéticos por serie, repite cada corrida y comprueba
que las 28 repeticiones son `duplicate`, sin colisiones ni observaciones extra.
La lectura `as_known` de cada serie conserva el valor y la revisión esperados:
seis pruebas del repositorio pasan. El build de producción con webpack también
terminó al ejecutarse con acceso ampliado. La falla anterior de `--showConfig`
se reprodujo como stdout vacío de un proceso Node hijo dentro del sandbox,
aunque el proceso sale con código 0; no exige cambiar código de la aplicación.
El build ordinario con Turbopack sigue bloqueado por `EPERM` al abrir un puerto
local. La prueba usa cable sintético y no sustituye la persistencia y repetición
de las 28 historias reales en una base personal migrada. No se escribió
Production ni se usó cuota adicional del INDEC.

**`F9-08`, primera historia real persistida (2026-11-06).** Estado:
`in_progress`. La base personal local de `.env.local` recibió las migraciones
`0046` a `0049` y quedó en 50/50; Neon/Production no se modificó. Con los dos
requests INDEC que restaban hoy, `wages_general --apply` concilió la variación
de agosto de 2026 (2,73 % publicado frente a 2,7286005 % calculado; diferencia
0,0013995 pp) y publicó 131 períodos, una definición y una corrida exitosa.
La lectura SQL confirmó los 131 registros, 12 ausencias de la fuente y revisión
máxima 0. La cuota local quedó en 60/60. Faltan publicar las otras 27 historias
reales y repetir el set completo para verificar `duplicate` contra la misma
fuente, respetando la reposición diaria de 60 requests. `F9-08` sigue abierto.

**`F9-08`, historias reales completas en la base local (2026-11-06, 21:00
ART).** Estado: `in_progress`. Tras reponerse la cuota del 2026-11-07 UTC,
`--expanded --apply` publicó las otras 27 series con 56 requests; salarios
repitió como `duplicate`. Los 28 perfiles conciliaron su variación publicada.
La base personal local contiene 28 definiciones abiertas y 3.392 observaciones
abiertas, 12 ausencias de la fuente y ninguna revisión; una lectura `as_known`
por tiempo de registro devuelve las 28 series y los 3.392 puntos. El total
creció en dos puntos frente a la lectura anterior porque ambos IPI incorporaron
septiembre de 2026. Con los cuatro requests restantes, `ipc_division_05` e
`icc_gba_general` también repitieron como `duplicate`: tres replays reales
verificados en total. La cuota quedó en 60/60. Faltan los otros 25 replays
reales (50 requests) para cerrar el gate; no se escribió Neon/Production.

**`F9-08`, entrega para Production (2026-11-06).** Estado: `done`, con el
gate de replay real **diferido por decisión del owner**. Permanecen sin
ejecutar 25 de las 28 repeticiones contra el INDEC; las tres ejecutadas
fueron `duplicate`. No se declara ese gate aprobado ni se aumenta la cuota
para completarlo. El replay sintético de las 28 series sí pasó en PostgreSQL.

Antes de publicar la UI se respaldó Neon (55 tablas, 34.217.781 bytes; SHA-256
`20175830472837d6fd842f887f3d05edda6952eb42c82fb148e5abe019c7acbc`).
Se copiaron desde la base personal local las 28 definiciones, sus 28 corridas
de origen y 3.392 observaciones normalizadas en una transacción, sin llamar al
proveedor. Las corridas copiadas llevan `restored_from_personal_local` y la
fecha de registro de la transferencia; los valores, períodos, ausencias y
fechas de observación de la fuente se conservaron. Una lectura `as_known` de
Neon confirmó 28 series, 3.392 puntos, 12 ausencias, cero revisiones y los
hashes semánticos de origen. La cuota de INDEC en Neon no se consumió.

`/argentina` muestra las 28 series con último nivel, mes y base; cada fila
abre `/argentina/indec`, que ofrece gráfico, historia completa, ausencias,
revisiones y metodología de una sola serie. La lectura no abre red y separa
las bases. Build de producción con webpack, lint y tipos pasan. Revisión del
build local contra Neon a 1440 px claro y 390 px oscuro: 28 filas en el
resumen, 28 opciones en el detalle, 0 px de desborde y axe sin hallazgos
serios o críticos. El gate E2E pasó con 251 casos y tres omitidos, incluido
el build Turbopack. El comando `pnpm build` aislado sigue bloqueado por `EPERM`
al abrir un puerto de PostCSS en este entorno; el build webpack pasó. La
comprobación pendiente de las 25 repeticiones se
conserva como deuda explícita para un día con cuota libre; no bloquea el
siguiente slice por decisión del owner.

**Corrección de alcance de `F9-08` (2026-11-06).** El owner aclaró que
`/argentina` debe servir análisis económicos para decidir inversiones, no
exponer todas las series que una fuente ofrece. Se retiró el inventario de
28 series y su ruta de gráfico individual: no respondían una pregunta
económica seleccionada. Las observaciones ya publicadas no se borran; la
carga ampliada era manual y queda fuera del refresh automático. No ejecutar
los 25 replays reales pendientes ni nuevas vueltas completas de `--expanded`
por inercia. El set de entrada de cada análisis se elegirá por pregunta,
medida y fuente antes de volver a descargar datos.

El owner pidió conservar los seis bloques anteriores de `/argentina` y
enriquecer sus lecturas con gráficos seleccionados. No conserva los ejemplos
exactos de [@dosinaga2](https://x.com/dosinaga2), pero referencias públicas
verificables apuntan al tipo de cambio real multilateral y a comparar
rendimientos de inversiones contra inflación: [entrevista sobre ITCRM](https://ciudadano.news/economia/tipo-cambio-atrasado-dolar-competitivo-supuesta-corrida-semana-n105634/amp),
[comparación de rendimientos](https://www.ambito.com/finanzas/no-es-el-dolar-ni-el-plazo-fijo-tradicional-cual-es-la-inversion-ganadora-lo-que-va-del-ano-n6078082).
Los próximos slices ya declarados son `F9-16` (posición del dólar en la
banda), `F9-17` (ITCRM), `F9-18` (REM frente a inflación observada) y
`F9-19` (derechos y fuente del riesgo país). `F9-09` a `F9-11` quedan en
cola hasta que un análisis concreto justifique sus nuevas fuentes.
`F9-16` cerró el 2026-11-07: fórmula pura
`wholesale-band-position-1.0.0` y lectura en el bloque dólar. Pasaron 3.762
pruebas unitarias, lint, tipos, build y E2E (238 aprobadas, 3 omitidas). La
revisión de sólo lectura sobre cifras reales en 1440 y 390 px, claro y oscuro,
dio cero desborde y cero hallazgos serios o críticos de axe; los `POST` de
refresh se bloquearon. `F9-17` queda `ready`.
La rama `feat/f9-16-wholesale-band-position` está publicada como
[PR #117](https://github.com/smariconde/finance_portal/pull/117); Quality,
E2E/accesibilidad y Preview aprobaron el 2026-11-09. `main` aún no cambió.
**Estado de `F9-17` al 2026-11-12:** `in_progress` en
`feat/f9-17-itcrm-history` (ADR 0074). El XLSX oficial se leyó con una request
medida, sin guardar el libro: 10.907 puntos de 1997-01-01 a 2026-11-11.
La base personal **local** publicó esas 10.907 observaciones y `/argentina`
mostró el índice, su base, la fecha observada y la metodología en escritorio y
móvil. La lectura del gráfico ahora se selecciona en PostgreSQL: días de los
últimos cinco años y un cierre por mes anterior, con corte temporal y revisión
visible; la prueba de integración local pasó. La rama está publicada como
[PR borrador #119](https://github.com/smariconde/finance_portal/pull/119).
Quality, E2E/accesibilidad y Preview de CI pasaron sobre el commit `8e274e1`
de la lectura acotada. El gate de entrega queda pendiente de una carga en Production
cuando la cuota de Neon permita probarla; ninguna escritura remota forma parte
de esta sesión. No confundir este estado actual con el `ready` y el estado de
`main` que la sesión anterior dejó registrados arriba.

**Decisión del owner, 2026-11-12:** se cierra la entrega de código de `F9-17`
con CI aprobada y publicación local comprobada. La carga y la verificación en
Neon Production quedan **diferidas**, sin declararlas realizadas ni bloquear
`F9-18`. Antes de esa carga, volver a medir `data_transfer_bytes`, publicar una
sola vez y contrastar cantidad, extremos y lectura del tablero; la cuota se
renueva el 2026-12-01 a las 00:00 UTC. No se usa el despliegue del código como
evidencia de que los datos existen en Production.

**Inicio de `F9-18`, 2026-11-12:** la [ADR 0075](../architecture/adr/0075-bcra-rem-release-forecasts.md)
separa la ronda del mes objetivo y exige la fecha pública de cada edición.
El parser de la planilla individual de octubre de 2026 se cotejó contra el
archivo oficial: siete medianas mensuales, de octubre de 2026 a abril de 2027.
El parser de la página de octubre de 2026 verificó la fecha 2026-11-05 y el
enlace exacto a su XLSX; la disponibilidad conservadora es 2026-11-06 03:00 UTC.
La fórmula `rem-inflation-error-1.0.0` rechaza pronósticos publicados después
del IPC, meses o unidades distintos, valores faltantes y no finitos. Pasaron
siete pruebas de dominio y tipos. **Estado parcial:** faltan la ingesta medida,
persistencia, lectura point-in-time e interfaz; no hay datos REM publicados ni
llamadas a Neon.

**`F9-18`, segundo incremento, 2026-11-12:** el adaptador de la edición de
octubre de 2026 exige la página oficial, fecha de publicación y enlace exacto
antes de bajar la planilla. La allowlist sólo abre esos dos recursos, con diez
requests por día y 2 MB por respuesta; un cambio de schema, `429` o `503`
detiene la publicación. La rights row está en `rights_review_pending`, por lo
que la fuente real no abre red. Fixtures sintéticas prueban el camino y los
rechazos. **Estado:** `in_progress`; persisten como próximos pasos la decisión
del owner sobre derechos, la persistencia, lectura histórica e interfaz.

**`F9-18`, tercer incremento, 2026-11-12:** migración `0050` y
`pnpm rem:ingest --round 2026-10` preparan la publicación de una edición
declarada. Cada `(ronda, mes objetivo)` conserva revisiones; la corrección
observada después toma nueva disponibilidad y la corrida y sus filas se
publican en una transacción. La lectura `as_known` exige elegir
`public_availability` o `system_recorded`, y la segunda oculta una ingesta
tardía. La prueba con PostgreSQL local cubre duplicados, revisiones, ambas
bases y rollback; no se descargó ni publicó REM real. **Estado:**
`in_progress`; faltan derechos aprobados, contraste de la última edición,
enlace con IPC nacional y bloque de `/argentina`. La migración no se aplica a
Neon antes del gate de snapshot del PR.

**`F9-18`, cuarto incremento, 2026-11-12:**
`ipc-monthly-index-change-1.0.0` obtiene la inflación mensual de dos niveles
consecutivos del IPC nacional del INDEC, en la misma base, con disponibilidad
de la última pata. Rechaza índice faltante, cero, negativo, no finito o base
distinta. La lectura junta esa cifra con la última ronda REM visible y aplica
`rem-inflation-error-1.0.0` sólo al mismo mes objetivo. Las pruebas de dominio
fijan el caso antes y después de conocer el IPC. El bloque de `/argentina`
permanece sin publicar por el gate de derechos de la ADR 0075. Lint, tipos,
formato y `git diff --check` pasan; el build de producción con webpack pasa.
Turbopack sigue fallando al abrir el puerto local de PostCSS, incluso fuera del
sandbox, antes de compilar los cambios. No se usó Neon.

**`F9-18`, ingesta y lectura visual local, 2026-11-13:** el owner aprobó uso
personal del REM, dos requests por edición y guardar sólo medianas normalizadas;
la ADR 0075 y la rights row registran ese límite. La edición de octubre de
2026 se cotejó en seco y se publicó en PostgreSQL local: siete meses objetivo,
publicación BCRA del 5 de noviembre, dos requests y 158.118 bytes. La CLI
verifica que la tabla exista antes de abrir red. `/argentina` presenta la ronda,
los meses y la diferencia en pp cuando ambas patas estén disponibles. Aunque
INDEC publicó el IPC nacional de octubre el 12 de noviembre, su API seguía
entregando como último mes septiembre al probarla el 13 de noviembre: la
comparación muestra «Pendiente», sin inventar un valor ni cambiar de fuente.
`pnpm test` (3.785), lint, tipos, formato y build webpack pasan; el build dentro
del sandbox falla al obtener `tsc --showConfig`, pero fuera compila. El mismo
artefacto pasó 238 E2E (3 omitidas), y la revisión local a 1440/390 px no mostró
desborde; axe sobre la sección nueva no halló violaciones. No se usó Neon.
**Estado:** `in_progress` hasta CI y publicación protegida del PR.

**Decisión del owner, 2026-11-13:** se difieren las pruebas y la carga de
`F9-18` en Neon Production hasta disponer de cuota. Quality, E2E/accesibilidad
y Preview del [PR borrador #120](https://github.com/smariconde/finance_portal/pull/120)
pasaron; la ingesta y la lectura sólo están comprobadas en PostgreSQL local.
La migración `0050` todavía no se había aplicado a Neon en ese momento y el PR
no se integraba mientras faltaran snapshot, migración previa al merge y
`db:status:neon` sin pendientes. Preview no prueba datos Production. Si la cuota
sigue siendo un límite tras optimizar las lecturas, evaluar primero un proyecto
Neon nuevo en la misma cuenta: Free declara 5 GB de transferencia por proyecto
y 1 GB de almacenamiento por proyecto. Eso requeriría un traslado verificado
de datos y conexiones; no se creó proyecto ni cuenta nuevos en esta sesión.

**Cierre de `F9-18`, 2026-11-13:** a pedido del owner se integra el código
validado sin adelantar la carga ni las pruebas con datos REM en Production.
Antes del merge se creó y verificó en Neon `production` el snapshot manual
`pre-f9-18-0050-2026-11-13` (2026-11-13 18:36 UTC), se aplicó la migración
aditiva `0050` y `pnpm db:status:neon` confirmó 51 de 51. Quality,
E2E/accesibilidad y Preview del PR #120 pasaron en el commit `5e8c672`.
El owner aclaró que **no** se inicia `F9-19` en esta sesión; su análisis queda
para otra. **Estado:** `ready`; entrega de código lista, publicación y comprobación
de datos Production diferidas.

**Cierre de `F9-18`, 2026-11-13 (owner):** se cierra como `F9-17`: código
integrado, carga local comprobada y verificación en Production diferida, sin
declararla realizada. La cuota de transferencia de Neon se renueva el
2026-12-01 a las 00:00 UTC; los pasos para publicar y comprobar REM e ITCRM
están en el [runbook de cargas diferidas](../runbooks/deferred-production-loads.md).
`F9-19` queda `queued`: el owner priorizó una fase de cuenta Schwab de solo
lectura y diario de trading, que entra con su propia ADR. **Estado:** `done`;
datos Production diferidos.

**Cargas de `F9-17` y `F9-18` en Production, 2026-11-17:** el proyecto de
análisis agotó los 5 GB de transferencia y Neon suspendió el compute, así que ni
`psql` ni `pg_dump` conectaban. El owner pasó la organización a **Launch**
bajo el procedimiento que ahora documenta la enmienda de la
[ADR 0073](../architecture/adr/0073-neon-free-network-transfer-recovery.md) y el
agente fijó un umbral de alertas de gasto de US$ 5,00. Se publicó el ITCRM (10.913 puntos,
1997-01-01 a 2026-11-17, corrida `b6719b05`) y el REM de octubre de 2026 (siete
medianos, corrida `83ddc357`); `/argentina` pasó de 1.738.701 a 1.912.809 bytes
con el bloque «ITCRM 79,7 contra 100 el 17/12/2015». Los siete meses del REM
mostraban «Pendiente»: al cierre la API del INDEC y la serie `ipc_nacional`
en Neon llegaban hasta septiembre. El informe de octubre ya estaba publicado.
La organización sigue en Launch y el regreso a Free queda a cargo del owner.
**Estado de los dos slices:**
`done`, datos Production comprobados
([runbook](../runbooks/deferred-production-loads.md)).

#### `F9-19` — fuente y derechos del riesgo país

- Estado: `done` el 2026-11-17 con la
  [ADR 0080](../architecture/adr/0080-argentina-country-risk-source.md).
- Medido: ninguna serie oficial (catálogo BCRA de 1.610 series y Series de
  Tiempo; el dataset de bonos del IAMC termina en 2020). Ámbito trae 7.206
  cierres desde 1998-12-11 en un pedido de 176 kB. ArgentinaDatos es una copia
  de Ámbito: 987 días con decimales truncados, 658 fines de semana y feriados
  rellenados con el cierre anterior y 118 días faltantes. Desde el 2025-09-30
  la cifra es el EMBI Global Diversified, no el EMBI+.
- Decisiones del owner: Ámbito directo; derechos `owner_accepted` sólo para uso
  personal, sin export, IA ni asistente; seguir con la implementación en
  `F9-21`.

#### `F9-21` — riesgo país en `/argentina`

- Estado: `done` el 2026-11-17, según la
  [ADR 0080](../architecture/adr/0080-argentina-country-risk-source.md).
- Fuente `ambito-riesgo-pais` en el registro (derechos `owner_accepted` sólo
  personales), la allowlist (`egress-allowlist-1.6.0`, sólo
  `/riesgopais/historico-general/`) y la cuota diaria (10). Parser
  `ambito-riesgo-pais-1.0.0`, indicador `ar_country_risk_embi` en el registro
  de la ADR 0069, tramos `country-risk-index-1.0.0`, bloque
  `country-risk-block-1.0.0` y `argentina-dashboard-2.5.0`. Se actualiza al
  abrir una vez por día de Buenos Aires, como fuente propia.
- Medido contra Ámbito por la puerta de egress: 7.205 puntos en un pedido de
  175.978 bytes, 2021-02-22 rechazado por dos valores, último cierre
  2026-11-16 = 855. La primera corrida quedó `succeeded`; la segunda,
  `duplicate`.
- Render local a 1440 px claro y 390 px oscuro: 0 px de desborde y 0
  violaciones axe serias en el bloque. Los tramos EMBI+ y EMBI Global
  Diversified son contiguos y no se distinguían en la franja: el cambio va
  también como línea vertical.
- Sin migración. En Production la serie se baja en la primera apertura de
  `/argentina`, con un pedido.

#### `F9-26` — riesgo país del día y contorno de novedades

- Usar la cotización fechada de Ámbito en la tarjeta, con fecha y hora de
  consulta local y diferencia en pb contra el último cierre comparable. Una
  respuesta vencida o inválida deja la tarjeta en el último cierre fechado.
- Los cierres siguen siendo la base del gráfico y la tabla. Cotización en
  memoria, egress fijo y medido, runtime personal y respuesta mínima
  (`TM-01`, `TM-03`, `TM-05`, `TM-08`, `TM-10`).
- Contorno azul de dos píxeles para datos nuevos, revisados o que cambiaron
  en la visita. Estados accesibles sin píldora visible, con foco de teclado
  (`UI-02`).
- Evidencia de origen: Production registró como último cierre el del 26/11
  y el endpoint de Ámbito ya daba la cotización del 27/11.
- Evidencia local: 5.265 unitarias, tipos, formato, lint y build. Con una
  consulta medida para dos tamaños, la tarjeta mostró el valor del día y
  el histórico de prueba quedó intacto. A 1440 claro y 390 oscuro se vieron
  los contornos, el foco y el fondo conservado, con 0 desborde, errores de
  página o hallazgos bloqueantes de axe. Pendiente de integrar.

#### `F9-25` — frescura de `/argentina` según publicación

- Ámbito se vuelve a consultar en el día de Buenos Aires. Los jobs abiertos
  bajo las versiones anteriores pueden terminar (`TM-03`, `TM-10`).
- La brecha CCL y las cifras de su tarjeta salen de la misma fecha. Rosario–Chicago
  conserva su último cruce y avisa si falta Chicago para el día más reciente
  que ya tiene pizarra y BNA (`TM-05`, `UI-02`).
- El calendario mantiene visible el período faltante. EMAE, ICA, fiscal e IPC
  nacional adelantan sólo el sujeto faltante a una consulta acotada por día,
  con las fuentes y controles vigentes (`TM-03`, `TM-10`, `UI-02`).
- Evidencia de origen: consulta de Ámbito el 24/11 a las 11:15 y de BCRA,
  Yahoo, Rosario y BNA el 26/11 a las 20:37 en Production. El EMAE se había
  consultado antes de la hora de difusión y el distribuidor de comercio
  devolvió septiembre tras difundirse octubre.
- Gate local: 5.169 unitarios, ocho de integración PostgreSQL y 416 E2E
  aprobadas, cuatro omitidas. En el build final, Chromium o el servidor local
  se cerraron en 42 casos con seis workers. Los 42 pasaron al reintentar el
  mismo artefacto con dos workers. En el build
  con fixtures se verificó «Falta sep 2026» y «Falta oct 2026» con consultas
  exitosas y su retiro al ingresar ambos períodos. A 1440 px claro y 390 px
  oscuro no hubo desborde, errores de página ni hallazgos bloqueantes de axe.
  En el primer intento de CI hubo un timeout de la tabla móvil de referencia
  reproducido localmente. La prueba ahora toma los estilos de los contenedores
  dentro de `main` en una sola evaluación, sin recorrer índices que pueden
  desaparecer al terminar el streaming.
  [PR #213](https://github.com/smariconde/finance_portal/pull/213) integrado.
  Production completó la primera ronda con la regla nueva el 27/11.
  Ámbito 1/1, INDEC 20/20 y Series de Tiempo 5/5.

#### `F9-24` — el IPC observado del REM

- Estado: `done` el 2026-11-26. El owner vio en Production el bloque REM con
  todos los meses «Pendiente», octubre incluido. Enmienda de la
  [ADR 0075](../architecture/adr/0075-bcra-rem-release-forecasts.md).
- Medido: `ipc_nacional` (catálogo ampliado de `F9-08`) no estaba en la
  actualización al abrir; en la base local tenía datos hasta septiembre,
  cargados a mano el 2026-11-07. Pedida, la API del INDEC tampoco traía
  octubre (corrida `duplicate`), mientras la variable 27 del BCRA ya decía
  2,2 %.
- `ipc_nacional` entra en el job del INDEC (`REM_OBSERVED_IPC_ID`, dos
  pedidos). `rem-observed-ipc-1.0.0` usa la variable 27 cuando el INDEC no
  tiene el mes, por decisión del owner, y la fila dice «vía BCRA» con un
  decimal. `rem-target-month-1.0.0`: «En curso», «Por venir» o «Pendiente».
- Revisado en una réplica con la variable 27 cargada sólo ahí (10 pedidos al
  BCRA): octubre 2,2 % vía BCRA, error +0,4 pp; noviembre «En curso»; axe sin
  hallazgos en el bloque, sin errores de consola.

#### `F9-23` — guía de cada bloque

- Estado: `done` el 2026-11-26, abierto el mismo día a pedido del owner: «un
  tooltip para qué sirve cada análisis, qué podemos inferir o datos que ayuden
  a hacer un buen análisis con los datos que se ven». Numerada 152 porque las
  filas 147–151 son de la Fase 12, en otra rama.
- `argentina-block-guides-1.0.0` (`block-guides.ts`): una guía por bloque en
  cuatro partes —para qué sirve, cómo leerlo, con qué cruzarlo (cada bloque un
  vínculo a su sección) y qué puede confundir—. Los rangos de referencia son
  los medidos en el proyecto (brecha CCL de la ADR 0068). La lista de bloques
  pasa al dominio (`ARGENTINA_BLOCKS`) y la usa el índice.
- Tests: una guía por bloque, los mismos bloques que la frescura de `F9-22`,
  2–4 líneas de lectura, 2–3 cruces, 1–2 advertencias, ninguna línea de más de
  150 caracteres, cruces sólo hacia otros bloques, y ningún consejo ni
  pronóstico («conviene», «recomendá», «va a subir»…).
- `InfoTip` gana `wide`: 24 rem y scroll propio dentro del alto disponible.
- Revisado con un build contra una réplica de la base personal: diez ⓘ (la
  página y nueve bloques), el cruce «ITCRM» lleva a `#itcrm`, 1440 px claro y
  390 px oscuro sin desborde, axe sin hallazgos en la página ni en el panel, sin
  errores de consola; en el teléfono el panel ocupa 376 px y se desplaza.

#### `F9-22` — frescura de cada cifra y novedades con su cifra

- Estado: `done` el 2026-11-26, abierto el mismo día a pedido del owner: «hasta
  que se muestra lo nuevo, se muestra lo viejo» y «llamar la atención con algo
  visual cuando hay un dato nuevo». Enmiendas de la
  [ADR 0070](../architecture/adr/0070-argentina-refresh-on-open.md) y la
  [ADR 0079](../architecture/adr/0079-new-data-since-last-visit.md).
- Medido antes en el código: el render ya calculaba qué fuente estaba vencida
  pero sólo pasaba un booleano; INDEC, Series de Tiempo y Estimaciones se
  consultan una vez por semana (`argentina-refresh-freshness-1.1.0`), así que
  «Datos al día.» podía convivir con un IPC de la semana pasada; el ITCRM
  (ADR 0074) y el REM (ADR 0075) nunca se buscan al abrir y se veían igual que
  el resto; «Revisado» no decía qué cambió.
- `argentina-freshness-1.0.0`: cada tarjeta y cada bloque lee un grupo de
  fuentes y está `verified` (con la hora del control más viejo), `verifying`,
  `unverified` (falló o está frenada) o `manual` (ITCRM y REM). La
  disponibilidad y cada estado del refresco llevan `freshness` por fuente; una
  fuente vencida que no se puede pedir (token, cuota, kill switch) se dibuja
  frenada desde el primer render, nunca «buscando».
- La página relee el servidor apenas termina cada fuente, no al final de la
  ronda; una tarjeta cuya cifra cambió con la página abierta se tiñe una vez y
  queda «Actualizado» durante la visita. Los chips de la línea de estado dicen
  qué hace cada fuente; «Datos al día.» pasa a «Fuentes consultadas a las hh:mm».
- `argentina-news-1.1.0`: cada marca lleva la cifra que muestra la página
  (EMAE en variación mensual, IPC, saldo comercial, resultado primario) y la
  anterior; revisado, tachada la de antes. La marca también va junto al título
  del bloque. Lo marcado no cambia.
- Tarjetas de lo diario a lo mensual en dos grupos, «Cada día» y «Cada mes»
  (`SUMMARY_ORDER`, pedido del owner); fecha del último dato en la procedencia
  de dólar, monetario, fiscal y comercio. La hora se escribe siempre en Buenos
  Aires: el servidor de Vercel corre en UTC.
- Revisado con un build servido contra una réplica de la base personal, con el
  BCRA frenado por el kill switch (la base local no tiene su historia): la
  ronda real terminó en 40 s, siete fuentes pasaron de «consultando» a
  «consultada», el riesgo país llegó a mitad de ronda (855 → 1.067 pb) con
  «Actualizado», las tarjetas del BCRA quedaron «sin verificar». 1440 px claro
  y 390 px oscuro: 0 px de desborde, axe sin hallazgos serios ni críticos, sin
  errores de consola; servidor en UTC y navegador en Buenos Aires sin
  desajuste de hidratación. 5.027 unit tests.
- Sin migración. Sigue el calendario de publicaciones (`F12-04`, ADR 0088
  propuesta por otra sesión): con él, «esperado hoy» y la consulta del día de
  la publicación en vez de una vez por semana.

#### `F9-20` — lo nuevo desde la visita anterior

- Estado: `done` el 2026-11-17, abierto el mismo día a pedido del owner: «que se avise
  cuando hay un dato nuevo, no sé si por alguna notificación o que se remarque
  alguna de las cards». [ADR 0079](../architecture/adr/0079-new-data-since-last-visit.md).
- Medido antes en Neon Production, sólo lectura: en los siete días previos
  llegaron el IPC de octubre (1,9 → 2,2), el fiscal y el comercio de
  septiembre y la ronda de octubre del REM. El REM se fecha con su publicación
  (2026-11-06) y entró a la base el 2026-11-17, así que la comparación se lee
  por `system_recorded`; con `public_availability` una visita del 10 de
  noviembre ya lo «tenía».
- Sin notificación fuera de la página: no hay refresco programado y un dato
  sólo entra cuando una visita lo pide (ADR 0070).
- Decisiones del owner: la última visita vive en la base (teléfono y
  computadora ven lo mismo); sin punto en la sidebar.
- `argentina-news-1.0.0` (cinco métricas por período; nuevo, revisado o nada),
  `surface-visit-1.0.0` (sesión de 30 minutos, base fija durante la sesión),
  migración `0053` con su rollback, `recordArgentinaVisit` sin entrada.
  Marca en las tarjetas, punto en el índice y una línea con vínculos a cada
  bloque. `readArgentinaNews` contra Neon: 3,4 s desde este host, en paralelo
  con el tablero.
- Cierre: CI del PR #151 (quality y E2E) en verde. Con autorización del owner
  se creó el snapshot `f9-20-before-0053-2026-11-17` (`snap-patient-hat-b7linxnl`,
  rama `production`, 21:30:59 UTC), se aplicó `0053` en Neon y
  `pnpm db:status:neon` dio 54 de 54. La primera sesión en Production crea la
  fila y no marca nada; las marcas aparecen desde la sesión siguiente.

Antes de cada gráfico, registrar pregunta, decisión a la que ayuda, series
mínimas, cálculo, límites de interpretación y fuente de cada pata. El IPC
nacional ya disponible permite deflactar; regiones, divisiones, canastas,
IPI, ICC y SIPM no entran por defecto.

Validación de la corrección: build del gate E2E, 238 pruebas aprobadas y tres
omitidas; lint, tipos y formato pasan. Build local contra Neon, sólo lectura:
los seis bloques previos aparecen a 1440 px claro y 390 px oscuro, la tabla
ampliada no aparece, `/argentina/indec` responde 404, 0 px de desborde y
axe sin hallazgos serios o críticos. La corrección no cambia Neon ni llama al
INDEC.

| Slice   | Pregunta para la lectura de inversiones                                                                                                                                   | Datos mínimos                                                                             |
| ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| `F9-16` | ¿Dónde está el mayorista dentro de la banda vigente y cuánto espacio hay hasta sus límites? Contexto para exposición cambiaria en pesos, sin proyectar el precio.         | Mayorista, piso y techo del mismo día ya guardados.                                       |
| `F9-17` | ¿Cómo cambió la competitividad cambiaria real frente a su propia historia? Contexto para exposición a Argentina, sin convertir el índice en un precio objetivo del dólar. | ITCRM oficial del BCRA; no requiere las 28 series ampliadas.                              |
| `F9-18` | ¿Qué esperaba el mercado para cada mes y qué inflación se observó después? Ayuda a interpretar riesgo de instrumentos en pesos.                                           | REM mensual y sólo IPC nacional observado, con sus fechas de disponibilidad.              |
| `F9-19` | ¿Qué spread soberano se está pagando y de qué fuente proviene? La visualización espera a resolver procedencia y derechos.                                                 | Una fuente autorizada de riesgo país o rendimientos de bonos, no nuevas series del INDEC. |

| Issue   | Resultado y aceptación mínima                                                                                                                                                         | Depende de | Controles                 |
| ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- | ------------------------- |
| `F8-01` | Pipeline fiscal-aligned point-in-time de precio, market cap, net income, EPS y acciones para los filers del sector elegido, sin cargar el universo.                                   | Fase 6     | `TM-05`, `TM-06`, `TM-16` |
| `F8-02` | Vista principal market cap vs EPS con `share_count_bias_pp` visible, y vistas agregada y por acción como alternativas, con puente de dilución y sin fabricar porcentajes en extremos. | `F8-01`    | `TM-05`, `TM-06`          |
| `F8-03` | Scatter, tabla, filtros y detalle conservan raw de outliers y equivalente accesible.                                                                                                  | `F8-02`    | `TM-07`, `TM-12`          |
| `F8-04` | Golden/property tests cubren splits, restatements, negativos, outliers, tolerancias y look-ahead.                                                                                     | `F8-03`    | `TM-05`, `TM-06`          |

### Fase 9 — Argentina, BCRA y soja

| Issue   | Resultado y aceptación mínima                                                                                                                                                                                                                                                                                                            | Depende de       | Controles                          |
| ------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------- | ---------------------------------- |
| `F9-01` | Catálogo/vintages BCRA v4 falla seguro ante cambios de schema y conserva release, unidad, frecuencia y revisión.                                                                                                                                                                                                                         | Fase 8           | `TM-05`, `TM-08`, `TM-10`, `TM-11` |
| `F9-02` | Nominal y monetario publican transformaciones auditables y fechas propias por serie.                                                                                                                                                                                                                                                     | `F9-01`          | `TM-05`, `TM-06`                   |
| `F9-03` | Cambiario usa fuentes oficiales con fecha propia por serie.                                                                                                                                                                                                                                                                              | `F9-02`          | `TM-05`                            |
| `F9-04` | Actividad, fiscal y externo preservan revisiones, quiebres, base, estacionalidad y denominadores compatibles.                                                                                                                                                                                                                            | `F9-03`          | `TM-05`, `TM-06`                   |
| `F9-05` | Rosario/Chicago identifica contrato, roll, FX y conversión antes de calcular basis; el volumen de soja sale de las estimaciones agrícolas del Ministerio de Agricultura (CC BY 4.0).                                                                                                                                                     | `F9-04`          | `TM-05`, `TM-08`                   |
| `F9-06` | Cada bloque cierra con gráfico, tabla accesible, freshness, metodología y lectura sin causalidad inventada. El bloque de soja entró con `F9-05`.                                                                                                                                                                                         | `F9-04`          | `TM-12`, `TM-16`                   |
| `F9-07` | CCL implícito por ADR con ratio declarado y verificado; dólar oficial y dólar CCL lado a lado con la brecha.                                                                                                                                                                                                                             | `F9-03`          | `TM-05`, `TM-08`, `TM-10`          |
| `F9-08` | Servicios del INDEC declarados uno por uno (IPC por componente y región, índice de salarios, CBA/CBT, IPI manufacturero y minero, ICC, SIPM) con perfil cerrado, filtros y signos; la última variación publicada concilia con la calculada; el IPC del INDEC no reemplaza la cadena del BCRA desde 1943.                                 | `F9-04`          | `TM-05`, `TM-08`, `TM-10`          |
| `F9-09` | Exportaciones por rubro y destino e importaciones por uso económico y origen desde el INDEC: participaciones sobre las celdas publicadas, celdas `s` y rubro confidencial contados y visibles, el total publicado del ICA al lado y nunca reemplazado por la suma.                                                                       | `F9-04`          | `TM-05`, `TM-08`                   |
| `F9-10` | Producción mensual por pozo del Capítulo IV de la Secretaría de Energía (CKAN, CC BY 4.0) agregada por operadora y cuenca, con la operadora resuelta a una entidad del grafo por declaración, nunca por nombre aproximado.                                                                                                               | `F9-04`          | `TM-05`, `TM-08`, `TM-10`          |
| `F9-11` | Resultado financiero del SPN: identidad primario − intereses declarada y versionada, o fuente vigente (Presupuesto Abierto con token) con sus derechos; una serie que el distribuidor devuelve vacía nunca se lee como cero.                                                                                                             | `F9-04`          | `TM-05`, `TM-06`, `TM-08`          |
| `F9-16` | Posición del mayorista dentro de su banda: `(mayorista − piso) / (techo − piso)` sólo con las tres cifras del mismo día y `techo > piso`; fuera de 0–100 % se muestra fuera de banda, nunca se recorta. El CCL no entra en esa cuenta y no se agrega MEP sin fuente aprobada.                                                            | `F9-03`          | `TM-05`, `TM-06`, `TM-12`          |
| `F9-17` | ITCRM del BCRA desde su serie histórica oficial, con base y metodología declaradas, revisión/fecha observada y nota sobre estimaciones diarias de precios. El rango elegido puede mostrar extremos, sin llamar al índice «dólar barato» ni derivar una decisión de dolarización.                                                         | `F9-16`          | `TM-05`, `TM-06`, `TM-08`, `TM-12` |
| `F9-18` | REM de inflación mensual contra IPC observado: cada pronóstico conserva la ronda, la fecha de publicación y el mes objetivo; sólo se evalúa el pronóstico disponible antes de conocerse el IPC y se muestra error en puntos porcentuales. La variable BCRA 29 (próximos 12 meses) no sustituye al REM mensual.                           | `F9-17`, `F9-08` | `TM-05`, `TM-06`, `TM-08`, `TM-12` |
| `F9-19` | ADR de fuente para riesgo país: identificar indicador, unidad, upstream, cobertura, revisiones, derechos de persistencia y atribución. ArgentinaDatos declara Ámbito como origen y su licencia MIT no cubre las series de terceros; sin gate de derechos no hay ingesta ni comparación.                                                  | `F9-18`          | `TM-05`, `TM-08`, `TM-10`          |
| `F9-13` | Cada gráfico de `/argentina` se lee punto por punto con mouse, toque y teclado; abarca toda la historia guardada con la resolución dicha; ofrece escala log en niveles, comparación entre dos puntos, gobiernos desde 1983 y regímenes con fecha y fuente, y una vista por gobierno desde la asunción, sin atribuir causas.              | `F9-12`          | `TM-12`, `TM-16`                   |
| `F9-14` | Al recorrer un gráfico de `/argentina`, una horizontal llega al eje Y con la cifra de la serie más cercana y una etiqueta al costado del punto lista cada serie sin salirse del dibujo; mover el puntero no redibuja las series (medido con CPU 4× más lenta) y la franja sigue siendo el equivalente para teclado y lector de pantalla. | `F9-13`          | `TM-12`, `TM-16`                   |
| `F9-15` | La brecha Rosario–Chicago se lee también al dólar que cobraba el exportador, con cada tramo declarado con su norma y el CCL del mismo día, al lado de la oficial; el gráfico marca las retenciones al poroto y la cosecha con su fuente, sin atribuir causas.                                                                            | `F9-05`          | `TM-12`, `TM-16`                   |

El owner descartó el Merval en dólares reales el 2026-11-05; no es un slice
pendiente. Reservas, dólar y bandas ya se leen en `/argentina`.

Fuentes candidatas para los nuevos slices: [ITCRM del BCRA](https://www.bcra.gob.ar/indices-de-tipo-de-cambio-multilateral/),
[REM del BCRA](https://www.bcra.gob.ar/relevamiento-expectativas-mercado-rem/) y
[riesgo país de ArgentinaDatos](https://argentinadatos.com/docs/operations/get-finanzas-indices-riesgo-pais).
La [página de uso de ArgentinaDatos](https://argentinadatos.com/docs/uso)
no sustituye la revisión de derechos del dato de origen exigida por `F9-19`.

### Fase 10 — persistencia, asistente y hardening

| Issue    | Resultado y aceptación mínima                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | Depende de | Controles                          |
| -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- | ---------------------------------- |
| `F10-01` | Saved views, watchlists, preferencias y valuaciones persisten sin `user_id` ni multi-tenancy.                                                                                                                                                                                                                                                                                                                                                                                                                                 | Fase 9     | `TM-04`, `TM-07`, `TM-16`          |
| `F10-02` | Historial, export, backup, restore drill y borrado con audit trail.                                                                                                                                                                                                                                                                                                                                                                                                                                                           | `F10-01`   | `TM-02`, `TM-16`                   |
| `F10-03` | Claves server-owned con health, redacción y runbook de rotación sin llegar al browser.                                                                                                                                                                                                                                                                                                                                                                                                                                        | `F10-02`   | `TM-02`, `TM-14`                   |
| `F10-04` | Asistente explica, compara y navega evidencia mediante tools tipadas sin URL/SQL arbitrario.                                                                                                                                                                                                                                                                                                                                                                                                                                  | `F10-03`   | `TM-07`, `TM-08`, `TM-09`          |
| `F10-05` | SLOs, alertas, load/cost tests, rate limits, circuit breakers y recuperación probados.                                                                                                                                                                                                                                                                                                                                                                                                                                        | `F10-04`   | `TM-10`, `TM-11`, `TM-16`          |
| `F10-06` | Auditoría WCAG 2.2 AA, budgets de performance y cobertura multi-motor diferida en la ADR 0006.                                                                                                                                                                                                                                                                                                                                                                                                                                | `F10-05`   | `TM-12`, `UI-02`, `UI-03`, `UI-04` |
| `F10-07` | Runbooks y drills cubren rollback, key leak, parser roto, exposición, gasto y valuación incorrecta.                                                                                                                                                                                                                                                                                                                                                                                                                           | `F10-06`   | `TM-02`, `TM-05`, `TM-11`, `TM-14` |
| `F10-08` | Medidor (ADR 0090): postgres.js abre un socket propio de `node:net` y `bytesRead` cuenta los bytes cifrados que llegan de la base; `getRequestConfigHealth` deja, después de responder, `db-transfer bytes=… instance=…` sin contar dos veces lo de requests superpuestos. Conserva `connect_timeout`, errores de conexión y SNI de Neon.                                                                                                                                                                                     | ADR 0090   | `TM-02`, `TM-11`                   |
| `F10-09` | Forma de las lecturas (ADR 0090): `readLayerHead` da la release vigente sin polígonos y planear ubicaciones no lee polígonos; `readLayer` guarda los polígonos de una release inmutable por proceso; vecinos y catálogo de barrios miran la cabecera primero; la serie de precios no trae UUID; sondeo de ubicación a 10 s y `/argentina` a 5 s.                                                                                                                                                                              | `F10-08`   | `TM-11`                            |
| `F10-10` | Versión de datos (ADR 0090): `data_versions` y un trigger `FOR EACH STATEMENT` por tabla leída pesado; la versión se lee antes que las filas; integración prueba cada camino de escritura y el rollback.                                                                                                                                                                                                                                                                                                                      | `F10-09`   | `TM-04`, `TM-16`                   |
| `F10-11` | Caché por versión (ADR 0090): decorador de repositorios sólo en la raíz personal; clave modo + dataset + parámetros + versiones; LRU de 256 MB y un solo vuelo por clave; guarda filas, nunca lecturas, y lo que filtra `knownAt` en SQL se corta en memoria con prueba de equivalencia; una segunda lectura en caliente hace una sola consulta.                                                                                                                                                                              | `F10-10`   | `TM-04`, `TM-11`                   |
| `F10-12` | Condicional (ADR 0090): si `F10-08` mide poca reutilización de instancias, caché compartida con enmienda de la ADR y derechos de cada fuente revisados antes.                                                                                                                                                                                                                                                                                                                                                                 | `F10-11`   | `TM-02`, `TM-16`                   |
| `F10-13` | Medido en Production con `F10-08`: cada render de `/sectores/[sector]` y cada sondeo de su descarga leían el grafo de identidad completo (~1,8 MB), y `/argentina` releía la página entera (15–18 MB) cada 5 s mientras sus fuentes escribían. Migración `0072`: triggers de versión en las ocho tablas del grafo y en `classification_assignments`; `loadState` y `loadClassifications` envueltos; sondeos de precios y fundamentos a 10 s; `/argentina` sondea cada 10 s y relee como mucho cada 30 s, siempre al terminar. | `F10-11`   | `TM-11`                            |
| `F10-14` | Medido en Production tras `F10-13`: Inicio, `/cuenta`, `/plan` y `/calendario` pagaban ~0,49 MB en caliente y el cruce de `/cuenta` ~0,4 MB. Migración `0073`: trigger en `calendar_event_revisions`; `readHistory` envuelta y `calendar-as-known-1.0.0` corta en memoria con la regla del SQL (corrida registrada y terminada al corte), con pruebas de unidad; `loadRegistry` de CEDEARs y `findById` de corridas envueltas. Integración: una consulta en caliente y relectura tras escribir.                               | `F10-13`   | `TM-11`                            |
| `F10-15` | Medido en Production tras `F10-14`: una instancia nueva pagaba ~2,24 MB en `/calendario`, 1,67 MB del grafo de identidad que el calendario de earnings sólo usa para resolver símbolos. `readSymbolGraph` trae listings activos en dólares, tickers y securities con sus campos de vigencia, envuelta en la caché por versión; sin migración. Integración: la misma resolución que el grafo entero en tres cortes, y una consulta en caliente.                                                                                | `F10-14`   | `TM-11`                            |

### Fase 11 — cuenta Schwab y diario de trading

Decidida por la [ADR 0076](../architecture/adr/0076-schwab-read-only-account-trading-journal.md): el portal lee la cuenta Schwab del owner y lleva su diario, y nunca manda órdenes. Los datos viven en el proyecto Neon `finance_portal_trading` (`wispy-term-56128846`), creado el 2026-11-13.

| Issue    | Resultado y aceptación mínima                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | Depende de         | Controles                                            |
| -------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------ | ---------------------------------------------------- |
| `F11-01` | ADR 0076 aceptada; `01_PRODUCT_AND_SCOPE.md`, master prompt, threat model, roadmap y backlog enmendados; proyecto Neon creado sin credenciales en el repo ni en logs.                                                                                                                                                                                                                                                                                                                                                                                | -                  | `TM-17`                                              |
| `F11-02` | `TRADING_DATABASE_URL` pooled con rol de solo DML y `TRADING_DATABASE_DIRECT_URL` sólo para migraciones; `drizzle-trading/` con rollback; comandos `db:trading:*`; bases `finance_portal_trading` y `_test` en el contenedor local; la superficie nombra la variable que falta y el resto del portal no cambia.                                                                                                                                                                                                                                      | `F11-01`           | `TM-01`, `TM-02`, `TM-04`, `TM-07`, `TM-14`          |
| `F11-03` | Términos de la Trader API leídos y filas de derechos decididas; _Order Limit_ 0 registrado; callbacks local y Production; `schwab-oauth` `POST` sólo a `/v1/oauth/token` y `schwab-trader`/`schwab-marketdata` `GET`, con un test que lo fija; tokens AES-256-GCM; `connectSchwab` y callback con `state` de un solo uso; aviso 24 h antes del vencimiento semanal.                                                                                                                                                                                  | `F11-02`           | `TM-02`, `TM-03`, `TM-08`, `TM-10`, `TM-17`          |
| `F11-04` | `/cuenta` lee al momento posiciones, saldos, poder de compra intradía y overnight y órdenes abiertas, con hora y luz LIVE/STALE; cotizaciones sólo con la página visible y sólo de posiciones abiertas; cruce opcional con valuación, sector y CEDEAR que degrada con motivo.                                                                                                                                                                                                                                                                        | `F11-03`           | `TM-04`, `TM-05`, `TM-10`, `UI-02`                   |
| `F11-05` | Transacciones normalizadas con revisiones y `withdrawn`, refrescadas al abrir por un job durable; hora de ejecución y rango por pedido medidos antes de fijar el parser; `trade-round-trip-fifo-1.0.0` y `trading-session-ny-1.0.0` con golden de largos, cortos, parciales y opciones; cada round trip cerrado igual a la suma de sus `netAmount`.                                                                                                                                                                                                  | `F11-04`           | `TM-05`, `TM-11`, `TM-16`                            |
| `F11-06` | P&L del día realizado y abierto, en dinero y en R (`null` con motivo sin stop), y calendario por sesión con totales semanales y mensuales y su tabla accesible.                                                                                                                                                                                                                                                                                                                                                                                      | `F11-05`           | `UI-02`, `UI-03`                                     |
| `F11-07` | Diario por trade: setup, notas escapadas, plan, adherencia y estado; rutina antes de la apertura y al cierre; gráfico del trade con velas de Schwab y marcas de entrada y salida, sin guardar velas ni capturas.                                                                                                                                                                                                                                                                                                                                     | `F11-05`           | `TM-12`, `TM-15`                                     |
| `F11-08` | `trading-stats-1.0.0`: win rate, expectancy en R, profit factor (`null` sin pérdidas), drawdown sobre la curva realizada y cortes por setup, hora, día de la semana, ticker y day o swing.                                                                                                                                                                                                                                                                                                                                                           | `F11-07`           | `UI-02`                                              |
| `F11-09` | `position-size-risk-1.0.0` (2 % por trade, 6 % de cartera) con el valor de liquidación de Schwab; barra stop–entrada–precio–target; `trading-rules-1.0.0` (pérdida diaria, máximo de trades, corte tras N pérdidas) como alertas.                                                                                                                                                                                                                                                                                                                    | `F11-04`           | `UI-03`                                              |
| `F11-10` | Lecciones de velas, tendencia, soportes y resistencias, volumen y VWAP, medias, RSI y MACD, setups de day trade y gestión de riesgo; cada setup es una etiqueta del diario; ejemplos con velas de Schwab sin guardarlas.                                                                                                                                                                                                                                                                                                                             | `F11-07`, `EDU-01` | `UI-02`                                              |
| `F11-11` | `CompanyMark` en posiciones, órdenes, trades del diario, historial de las lecciones y cortes por ticker; una URL por ticker como en el resto del portal; monograma sin clave o ante un 404; la CSP no cambia, porque ya abre `img.logo.dev` (ADR 0062).                                                                                                                                                                                                                                                                                              | `F11-04`           | `UI-02`                                              |
| `F11-12` | Watchlist de ideas guardada como revisiones en la base de trading: ticker, setup, entrada, stop y target manuales y los automáticos versionados —el «Stop Loss Calc.» del Flask (la pérdida del 2 % con la cantidad elegida) y los TP 1:2 y 1:3, más los que el owner decida midiendo antes del código—; tamaño con `position-size-risk-1.0.0`; cotización de la watchlist con el scope firmado, sin que el cliente nombre un ticker ante Schwab; al ejecutarse, la idea se une al trade del diario con su plan fechado antes de la entrada.         | `F11-09`, `F11-07` | `TM-05`, `TM-12`, `UI-03`                            |
| `F11-13` | Catálogo versionado de los filtros del screener de Finviz (prefijo y opciones), medido contra la página de Finviz a partir de `finviz_screener_filters.json` del Flask (65 filtros en Descriptive, Fundamental, Technical y Signal); un desplegable por variable, vista y señal; link `screener.ashx?v=…&s=…&f=…` que se abre en otra pestaña; estrategias guardadas con nombre; link de la watchlist con `?t=`; términos de Finviz leídos antes de enlazar sus gráficos; ninguna descarga de Finviz (ADR 0016).                                     | `F11-01`           | `TM-08`, `UI-02`                                     |
| `F11-14` | ADR del MCP de solo lectura: qué lee la IA del owner, con qué cuenta y bajo qué derechos, antes de cualquier código.                                                                                                                                                                                                                                                                                                                                                                                                                                 | gate de la Fase 11 | `TM-09`, `TM-15`                                     |
| `F11-15` | `readRiskContext` y el diario toleran lo que todavía no está: sin `pre_market_trade_links` o sin `trading_risk_settings`, la lectura devuelve los planes vacíos y las reglas por defecto, y la tarjeta dice qué parte quedó sin leer en vez de «Base de trading no disponible» con una referencia; un test de integración sobre una base migrada a medias fija el contrato, y la referencia queda sólo para lo que de verdad falla (conexión, permisos).                                                                                             | `F11-12`           | `TM-16`, `UI-03`                                     |
| `F11-17` | Route Handler `POST /mcp` en Production y local con `createMcpHandler` de `@modelcontextprotocol/server` 2.4.0; `servesRealData`, token `MCP_ACCESS_TOKEN` en tiempo constante, `Origin` rechazado y `Host` validado; secreto de bypass «MCP del owner» en Vercel; herramientas de valuación y diario sobre los loaders de sus páginas, con schema cerrado, procedencia, tope de 256 KB y test de centinelas; `ownerAssistant` en el registro y su espejo; log por llamada y tope diario con kill switch; runbook con el `claude mcp add` del owner. | `F11-14`           | `TM-01`, `TM-02`, `TM-03`, `TM-09`, `TM-10`, `TM-15` |

**`F11-01`, 2026-11-13.** Con autorización del owner se creó el proyecto Neon `finance_portal_trading` en la misma cuenta y organización que el de análisis: AWS N. Virginia, PostgreSQL 17, rama `production` (renombrada desde `main`), base `finance_portal_trading` con owner `finance_portal_trading_owner` y 6 horas de historia. El CLI se usó con `--no-secrets`: ninguna credencial quedó en el repo ni en logs. El owner aceptó la ADR 0076 el mismo día. **Estado:** `done`; `F11-02` queda `ready`.

**`F11-02`, 2026-11-13.** La base de trading existe en local y en Neon, con su propio schema, su propia cadena en `drizzle-trading/`, un rol de runtime limitado y ningún cruce con la base de análisis ([runbook](../runbooks/trading-database.md)).

- **Salud.** `getConfigHealth` suma el ítem «Base de trading».
  - No entra en la definición de `personal`: sin `TRADING_DATABASE_URL` queda `disabled` y nombra la variable, sin encender «requiere atención».
  - Queda `degraded` con un valor que no es URL de PostgreSQL, con la misma base que `DATABASE_URL` (host, puerto y nombre, sin importar rol ni pooler; `database-target`) o con la variable presente en un Preview (`TM-14`).
  - `servesTradingData` y `selectTradingDependency` fallan cerrados: `RuntimeLockedError` si el runtime está trabado, `TradingUnavailableError` si falta la base.
- **Cliente.** `src/server/db/trading/runtime-client.ts` no cae en `DATABASE_URL` y se niega a la base de análisis.
- **ESLint.** Sólo `src/server/persistence/trading/` importa `@/server/db/trading/*`, y desde ahí no se alcanza el cliente, el schema ni los repositorios de análisis.
- **Migración `0000`.** Escrita a mano: crea `finance_portal_trading_runtime` `NOLOGIN` si falta, con `CONNECT`, `USAGE` en `public`, DML por defecto sobre las tablas del owner y `USAGE`/`SELECT` sobre sus secuencias, y le quita `TEMP` y `CREATE` en `public` a `PUBLIC`. Su rollback no borra el rol, que es del servidor.
- **Comandos.** `scripts/migrate.ts` y `migration-status.ts` toman `--target analysis|trading`. `analysis` es el default y se comporta como antes; ningún destino lee la conexión del otro y los dos se niegan si nombran la misma base. `migration-status` informa «0 de N» en una base que nunca migró, en vez de caer.
- **Scripts nuevos.** `db:trading:{generate,migrate,status,audit}` y sus `:neon`, y `test:integration:trading` con su propia base y su propio setup.
- **Local.** `scripts/init-trading-db.sh` es idempotente y está montado en el compose. Crea `finance_portal_trading` y `_test`, y habilita el login local del rol con `TRADING_RUNTIME_PASSWORD`.
- **E2E.** Suma `TRADING_DATABASE_URL`, con un puerto cerrado, y `TRADING_DATABASE_DIRECT_URL` como centinelas; el walkthrough las vacía en el servidor sin declarar.

**Evidencia.**

- **Gates.** Unitarios 3,817; integración de análisis 239; integración de trading 9: el rol sin atributos ni membresías, sólo la cadena de trading aplicada, DML con secuencia, negativas a `TRUNCATE`, `ALTER`, `DROP`, `CREATE TABLE` y `CREATE TEMP TABLE`, y migrar → revertir → migrar de nuevo hasta los mismos privilegios.
- **ESLint.** Dos sondas confirmaron las dos fronteras.
- **E2E.** El build no contiene centinelas.
- **Auditoría.** `db:trading:audit` cumple las ocho afirmaciones en local y en Neon.
- **Neon.** Con autorización del owner:
  - se aplicó `0000` sin snapshot previo, porque la base estaba vacía (decisión del owner);
  - el login del rol se habilitó por SQL, porque un rol de la consola o la API entra en `neon_superuser`;
  - las dos URLs se escribieron en `.env.neon.local` sin imprimirse;
  - se tomó el snapshot `f11-02-runtime-role-2026-11-13` con `neon api`, ya que la CLI no tiene comando;
  - el proyecto marca 0 bytes de transferencia y 16 s de cómputo.

Vercel no recibe `TRADING_DATABASE_URL` hasta `F11-03` (decisión del owner). **Estado:** `done`; `F11-03` queda `ready`.

**`F11-03`, 2026-11-13.** La cuenta Schwab del owner quedó conectada en modo lectura, con la cuenta real ([runbook](../runbooks/schwab-connection.md), [enmienda de la ADR 0076](../architecture/adr/0076-schwab-read-only-account-trading-journal.md#enmienda-del-2026-11-13-lo-que-cambió-al-implementar-f11-03)).

- **Términos y derechos.**
  - Los términos del sitio de desarrolladores prohíben el acceso automatizado, así que el owner navegó el portal y el agente leyó capturas.
  - El acuerdo de la API no aparece fuera del login. Las tres fuentes quedaron `approved_personal` con `owner_accepted` para uso personal, acceso automatizado y guardado normalizado, y con `restricted` el payload crudo, la exhibición pública, el export y la IA.
- **App de Schwab.** _Order Limit_ pasó de 120 a 0 y se registraron los callbacks local y de Production. Se quitó el subdominio de Render. La app siguió en «Ready For Use».
- **Puerta.**
  - `schwab-oauth` hace `POST` sólo a `/v1/oauth/token`, con Basic desde dos variables.
  - `schwab-trader` y `schwab-marketdata` son `GET`, con un bearer que entrega un proveedor server-only.
  - Un test fija que no hay escritura bajo `/trader/v1/`.
- **Tokens.** AES-256-GCM bajo una subclave HKDF de `TRADING_SECRET_KEY`, con el tipo de token como AAD. El vencimiento del login se fija al autorizar.
- **Conexión y renovación.**
  - `connectSchwab` y `GET /cuenta/schwab/callback` usan un `state` de un solo uso consumido en una sentencia.
  - La renovación reclama la fila; no usa un lock que retendría la única conexión.
  - Presupuesto y kill switch en la base de trading (migración `0001`). `ingestion:sources` se niega con `schwab-*`.
- **`/cuenta`.** Muestra la conexión, el aviso 24 h antes del vencimiento, lo que falta configurar y el registro de eventos.
- **HTTPS local.** `pnpm dev:https` con un certificado de `openssl`.
- **Callbacks nuevos.** Tardaron en propagarse: el login daba un loop que nunca llegaba al portal. Fuera de Vercel se admite la raíz `https://127.0.0.1:5000` del Flask, y la raíz reenvía al callback.
- **Log de requests.** Next dejó de registrar URLs con `code`, `state` o `session`.

**Evidencia.**

- **Gates.** Unitarios 3.937 y E2E 259, con `/cuenta` y el callback en los dos modos.
- **Integración de trading.** 28 casos: las dos suites de contrato sobre PostgreSQL y el ciclo de rollback de `0000`. El rollback de `0001` corrió en local.
- **Neon de trading.** Snapshot `f11-03-before-0001-2026-11-13`, que reemplaza al de `F11-02` (decisión del owner); `0001` aplicada; `db:trading:audit:neon` 8 de 8 sobre 5 tablas.
- **Cuenta real.** Conexión `connected`. Una renovación forzada no movió el vencimiento del login. `accountNumbers` respondió 200 con una cuenta. Se gastaron 2 pedidos a `schwab-oauth` y 1 a `schwab-trader`.
- **Vercel Production.** Recibió las cuatro variables, cargadas por el owner.

La primera conexión en Production se prueba con el owner después del merge. **Estado:** `done`; `F11-04` queda `ready`.

**`F11-04`, 2026-11-13, primer incremento.** `/cuenta` lee la cuenta Schwab al momento: saldos, poder de compra, posiciones con cotización y cruce, y órdenes abiertas, con hora y luz LIVE/STALE ([runbook](../runbooks/schwab-connection.md#cuenta-en-vivo), [enmienda de la ADR 0076](../architecture/adr/0076-schwab-read-only-account-trading-journal.md#enmienda-del-2026-11-13-la-cuenta-en-vivo-f11-04)).

- **Medido antes del parser** (estructura sin valores, payload sólo en el scratchpad): una cuenta, tipo `CASH`, sin posiciones —la clave `positions` no viene— y sin órdenes en 60 días; `accountNumbers` + cuenta + órdenes a ~0,5 s cada pedido; cotización de una acción y un ETF con 28 claves en `quote`.
- **Decisiones del owner.**
  - Cuenta `CASH`: overnight = `cashAvailableForTrading`; intradía = `currentIntradayBuyingPowerAmount` de Schwab tal cual, con el de la apertura y el efectivo sin liquidar al lado. Una cuenta `MARGIN` se rechaza con nombre (`account_type_not_measured`).
  - Posiciones y órdenes con el schema publicado, también cerrado; se miden con la primera posición u orden real antes de cerrar el slice.
  - Cadencia `schwab-live-cadence-1.0.0`: cuenta 60 s y cotizaciones 15 s en la sesión regular de Nueva York, 5 minutos fuera, sólo con la página visible. Topes a 3.000 (`schwab-trader`) y 2.000 (`schwab-marketdata`).
- **Parsers cerrados** (`TM-05`): `schwab-account-1.0.0` y `schwab-quotes-1.0.0` leen cada número de su texto fuente (`exact-json`); una clave nueva, un estado de orden desconocido o una fila con largo y corto ponen la lectura en cuarentena con el camino de claves, nunca con un valor.
- **Órdenes abiertas** (`schwab-open-orders-window-1.0.0`): todas las de 7 días más las `WORKING` de 60, sin duplicados, con las patas vivas de un bracket ya ejecutado. Una GTC más vieja no se ve y la página lo dice.
- **Cotizaciones** (`TM-03`, `TM-10`): cada lectura emite un alcance firmado con la subclave HKDF `quote-scope` (`schwab-quote-scope-1.0.0`, 10 minutos) con los símbolos de las acciones y ETFs abiertos; `readLiveQuotes` cotiza exactamente esos y nunca un ticker del cliente. Sin posiciones no sale ningún pedido.
- **Cruce** (`position-context-1.0.0`): valuación registrada, sector y CEDEAR por posición, en su propia acción con 8 s de techo y sólo sobre la base de análisis; si no responde, la cuenta sigue y la tabla dice por qué. La identidad (`schwab-position-identity-1.0.0`) busca el ticker en listings activos en dólares, para no confundir un CEDEAR de BYMA con su subyacente.
- **LIVE/STALE** (`live-reading-freshness-1.0.0`): LIVE hasta dos períodos de la cadencia; una falla deja la lectura anterior con su hora y el motivo. La cadencia cuenta desde el último intento, así que una falla no se reintenta en ráfaga.
- **Pendientes de `F11-03`.** Los logs de `/cuenta` suman el código del driver o del sistema (`ECONNREFUSED`, SQLSTATE) al tipo del error (`safeErrorSummary`). `pnpm trading:sources` opera cuota y kill switch de las fuentes de Schwab en la base de trading.

**Evidencia.**

- **Gates.** Unitarios 4.016 y E2E 259, con `/cuenta` sin base de trading que no muestra ni lee la cuenta en vivo.
- **Cuenta real, local.** `/cuenta` renderizó LIVE con la cuenta del owner en 2,2–2,8 s en frío, sin overflow en desktop ni mobile y sin violaciones de axe salvo `region` del sidebar, que también aparece en `/configuracion`. Cinco lecturas gastaron 20 pedidos de `schwab-trader` (cuatro por lectura); sin posiciones, ninguno de `schwab-marketdata`.

**Cierre, 2026-11-14.** El owner probó Production: el callback de Vercel ya propagó y `/cuenta` lee la cuenta LIVE. Decidió cerrar el slice y medir la primera posición y orden reales cuando opere, el lunes 2026-11-16, como tarea de `F11-05`. También pidió una UI con menos texto, más visual y operativa. Al conectar Production, Schwab invalidó el refresh token local (`refresh_failed`, `http_400` a los 10 minutos): **la app admite un solo login activo**, y local y Production no pueden estar conectados a la vez. **Estado:** `done`; `F11-05` queda `in_progress`.

**`F11-05`, 2026-11-14.** Las transacciones de Schwab se guardan con revisiones y arman el diario; `/diario` las muestra y `/cuenta` perdió el texto de más ([enmienda de la ADR 0076](../architecture/adr/0076-schwab-read-only-account-trading-journal.md#enmienda-del-2026-11-14-transacciones-y-diario-f11-05), [runbook](../runbooks/schwab-connection.md#transacciones-y-diario)).

- **Medido antes del parser** (estructura y conteos): tres años, 195 transacciones en seis tipos; rango de un año por pedido (`400` con más); hora de ejecución = `time` de la transacción (8 de 8 contra la orden); `netAmount` = suma de `cost` en un `TRADE` (115/115) y de `amount` en caja (80/80).
- **Parsers.** `schwab-transactions-1.0.0` cerrado por tipo, verificando el neto en cada fila. El de órdenes de `/cuenta` sumó `uniformSymbol` y `firmActionType`, que traían doce órdenes reales.
- **Base de trading** (migración `0002`, con rollback): `schwab_accounts` (HMAC y últimos cuatro), `schwab_transactions` (revisiones append-only, `withdrawn`), `schwab_transaction_runs` (log) y `schwab_transaction_sync` (verificado y reclamo).
- **Sincronización en la acción** (`schwab-transaction-sync-1.0.0`, enmienda de la ADR): reclamo con vencimiento, ventanas de un año hacia atrás en la primera carga y 7 días de solapamiento después, `mass_change_guard`. Decisión: el owner dejó elegir lo adecuado y se eligió esto frente a un job durable, por el volumen medido.
- **Trades** (`trade-round-trip-fifo-1.0.0`, `trading-session-ny-1.0.0`, `trading-journal-1.0.0`): ciclos de cero a cero por `instrumentId`, FIFO, prorrata al centavo, `opened_before_history`. Golden con largos, cortos, parciales, salidas en varias partes, cruce de largo a corto, opciones con multiplicador y cuentas separadas.
- **UI** (pedido del owner: menos texto, más visual): `/diario` con franja de cifras, barras de P&L por trade con el acumulado, tabla filtrable y ejecuciones por trade; grupo «Trading» en el sidebar; `/cuenta` con ⓘ en vez de párrafos, la conexión en una franja, el registro plegado y `renewal_failed` (`schwab-connection-status-1.1.0`).

**Evidencia.**

- **Cuenta real, local.** Primera carga: 5 pedidos, 195 transacciones, 47 trades (30 swing, 17 day). Cada trade cerrado suma exactamente sus `netAmount`, y el realizado total es igual a la suma de los 115 `netAmount` de `TRADE`.
- **Render.** `/diario` y `/cuenta` sin overflow en desktop ni mobile; axe sólo con el `region` previo del sidebar.
- **Gates.** Unitarios 4.058, E2E 272 (`/diario` en los dos modos), integración de trading 33 con el contrato de transacciones sobre PostgreSQL, y la de análisis 239. El rollback de `0002` corrió en la base de prueba y la cadena volvió a aplicarse.

- **Neon de trading.** Snapshot `f11-05-before-0002-2026-11-14`, que reemplaza al de `F11-03` (decisión del owner; Free tiene un solo lugar); `0002` aplicada, `db:trading:status:neon` 3 de 3 y `db:trading:audit:neon` 8 de 8 sobre 9 tablas.

**Pendiente:** medir una posición y una orden reales el lunes 2026-11-16, y reconectar Production, que perdió el login cuando se conectó local. **Estado:** `in_progress`.

**`F11-06`, 2026-11-14.** `/diario` abre con el día y un calendario por sesión de Nueva York ([enmienda de la ADR 0076](../architecture/adr/0076-schwab-read-only-account-trading-journal.md#enmienda-del-2026-11-14-pl-del-día-y-calendario-f11-06), [runbook](../runbooks/schwab-connection.md#el-día-y-el-calendario)). Se abrió con `F11-05` todavía `in_progress`, por pedido del owner: es una **excepción explícita** a «un solo `in_progress`», porque los dos esperan la misma medición del lunes.

- **Medido antes de fijar la regla** (sobre las 195 transacciones guardadas): 47 trades, 5 con varias salidas y uno solo con salidas en sesiones distintas; 42 sesiones con alguna salida contra 40 con cierre de trade.
- **Realizado por salida** (`trade-round-trip-fifo-1.1.0`): cada salida lleva lo que realizó, al centavo, y la que cierra el ciclo se lleva el resto. Lo realizado de un trade abierto pasa a ser la suma de sus salidas (antes, sin redondear).
- **P&L por sesión** (`trading-daily-pnl-1.0.0`): la sesión de cada salida, la semana de lunes a viernes entera aunque cruce de mes y el mes con sus días. Una salida sin entrada en la historia se cuenta aparte y no suma; un día sin salidas es `null`, nunca cero.
- **R** (`trade-r-multiple-1.0.0`): `|entrada − stop| × cantidad × multiplicador` con el promedio de entradas y todo lo que entró. Sin stop es `null` con `no_planned_stop`; también `stop_on_wrong_side`, `zero_risk`, `entry_unknown`, `pnl_unknown` y `currency_mismatch`. El total de un período en R existe sólo si todas sus salidas lo tienen. El stop llega con el plan de `F11-07`: hoy todo R es `null`.
- **Lo abierto** (`open-day-pnl-1.0.0`): la suma del `currentDayProfitLoss` y del P&L abierto que publica Schwab por posición, sin recalcular. Si una posición no trae la cifra, el total es `null` con cuántas faltan. `readOpenPnl` hace dos `GET` (`accountNumbers` y la cuenta con posiciones) al abrir el diario y cuando el owner lo pide; sin polling.
- **UI** (`impeccable` y `financial-visualization-review`): franja «Hoy» con realizado, abierto, total y R; calendario como `<table>` con caption, encabezados y la columna «Semana», con el tono por signo y tres escalones de intensidad por magnitud dentro del mes; fila de doce meses con el total del año. En pantallas angostas las celdas muestran dólares enteros y desde `sm` al centavo.

**Evidencia.**

- **Reconciliación con la cuenta real:** 58 salidas en 16 meses. El calendario suma exactamente el realizado del diario, cada trade cerrado suma sus salidas y la suma de los meses da el total. R es `null` en las 58 salidas (`no_planned_stop`).
- **Lo abierto en vivo:** leído en local con la cuenta real, sin posiciones: 0,00 y 2 pedidos por lectura.
- **Render.** `/diario` sin overflow en desktop claro ni en mobile oscuro, con la semana completa visible en 390 px. Axe encontró contraste insuficiente en dos lugares: los días de otro mes atenuados con opacidad y el texto gris sobre el tinte más intenso. Se corrigieron con fondo neutro, escalones más suaves y texto secundario derivado del foreground. Queda sólo el `region` previo del sidebar.
- **Gates.** Unitarios 4.103 y E2E 272 (`/diario` en los dos modos), con formato, lint, typecheck y build.

**Pendiente:** corroborar lo abierto con la primera posición real el lunes 2026-11-16, junto con la medición de `F11-05`. **Estado:** `in_progress`.

**`F11-07`, 2026-11-14, primer incremento.** Cada trade tiene su página `/diario/<instrumentId>-<fillId>` con plan, setup, adherencia, estados y notas, y el stop planeado le da R al diario ([enmienda de la ADR 0076](../architecture/adr/0076-schwab-read-only-account-trading-journal.md#enmienda-del-2026-11-14-el-diario-por-trade-f11-07), [runbook](../runbooks/schwab-connection.md#el-diario-por-trade)). Se abrió con `F11-05` y `F11-06` todavía `in_progress`, por pedido del owner: es la misma **excepción explícita** a «un solo `in_progress`», porque los tres esperan la medición del lunes y este no depende de ella.

- **Decisiones del owner:** setups de una base declarada más los suyos; estado emocional y de revisión; adherencia regla por regla; rutina liviana y opcional al final del slice, que puede cerrar sin ella.
- **Medido antes del gráfico** (velas de Schwab, cuenta real): 1 minuto hasta ~47 días, 5 a 30 minutos hasta ~8,5 meses, diarias por años; 40.000 velas por pedido como máximo. Sólo 2 de los 17 day trades tienen velas de minutos.
- **Base de trading** (migración `0003`, con rollback): `trade_annotations` (revisiones append-only, vigente única por trade) y `trading_setups`.
- **Fórmulas:** `trade-annotation-1.0.0` (entradas del owner con coma o punto, nulas si vacías, nunca cero), `trade-plan-1.0.0` (beneficio/riesgo planeado y distancia en R, `null` con motivo del lado equivocado), `trading-setups-1.0.0`.
- **Acciones:** `saveTradeAnnotation` (schema cerrado, compara la revisión editada y devuelve `conflict` si otra pestaña guardó) y `createOwnSetup` (hasta 40).
- **UI** (`impeccable`): franja de cifras (P&L, R, riesgo inicial, beneficio/riesgo, adherencia en cuatro casillas), escalera del plan con leyenda en orden de precio y en R, formulario en dos columnas, ejecuciones en dos líneas en el teléfono y revisiones plegadas. La tabla del diario enlaza cada trade y suma setup, R, la marca de revisión y el filtro «Sin revisar».

**Evidencia.**

- **Cuenta real, sobre una réplica descartable de la base de trading local:** un day trade de TSLA con entrada 372,80, stop 370,50 y target 378: R +0,10 (1,16 / 11,95) y beneficio/riesgo 2,26 : 1, iguales a la cuenta hecha a mano. Un stop del lado equivocado da `null` con motivo, y un precio inválido se marca en el campo. Las notas `<img onerror>` y `</textarea><script>` volvieron idénticas sin ejecutar nada, y quedaron tres revisiones.
- **Render.** Desktop claro y mobile oscuro sin overflow. Axe no encontró nada fuera del `region` previo del sidebar. La primera ronda encontró rótulos pisados en la escalera, y por eso la leyenda pasó a ir debajo de la pista.
- **Gates.** Unitarios 4.133, integración de trading 39 (el contrato de anotaciones sobre PostgreSQL) y E2E 288, con `/diario/[trade]` en los dos modos y un segmento hostil que da 404 sin repetirse.

**`F11-07`, 2026-11-14, segundo incremento.** El trade se dibuja con velas de Schwab que no se guardan ([enmienda de la ADR 0076](../architecture/adr/0076-schwab-read-only-account-trading-journal.md#enmienda-del-2026-11-14-el-diario-por-trade-f11-07)).

- **Parser** `schwab-price-history-1.0.0`, cerrado: precios del texto fuente, orden estricto, vela coherente y la ventana recortada por el parser. **Regla** `trade-chart-1.0.0`: 1 minuto hasta 40 días, 5 minutos hasta 240 y diarias para el resto, con el motivo nombrado; horario extendido sólo si una ejecución cayó fuera del regular.
- **Acción** `loadTradeChart`: el segmento del trade y nada más, uno o dos `GET` a `schwab-marketdata`.
- **UI** (`financial-visualization-review`): velas con mecha y cuerpo, volumen, ejecuciones como triángulos, stop, target y entrada planeada punteados. La lectura OHLC se hace por puntero, toque o flechas en una franja fija, y el cursor va fuera de Recharts con el dibujo memoizado. Debajo van la fuente, la resolución, el horario y la hora de lectura. `linearTicks` pasó a `src/app/_components/chart-ticks.ts`.

**Evidencia.**

- **Los 47 trades reales, 47 pedidos:** 45 con velas diarias (15 day trades fuera del alcance de los minutos) y 2 con velas de 5 minutos. Las 115 ejecuciones encontraron su vela y 11 caen fuera de su rango: TSLQ por un reverse split y PAGS por un dividendo, porque Schwab ajusta las velas viejas. El gráfico las cuenta y lo dice.
- **Render.** TSLA de 5 minutos en desktop claro y mobile oscuro, y TSLQ diario en desktop oscuro: sin overflow y sin hallazgos de axe fuera del sidebar. Mover el puntero cuesta ~16 ms por evento.
- **Gates.** Unitarios 4.146, integración de trading 39 y E2E 288.

**`F11-07`, 2026-11-14, cierre: la rutina.** El owner pidió hacerla antes del PR.

- **Base de trading** (migración `0004`, con rollback): `routine_items` (ítems del owner por fase, retirables) y `session_routines` (lo tildado y una nota por sesión y fase, en revisiones).
- **Regla** `trading-routine-1.0.0` / `routine-session-1.0.0`: hasta 12 ítems por fase, nota de hasta 2.000 caracteres en texto plano, la sesión de Nueva York y, en un fin de semana, el lunes siguiente. Nunca se guarda una sesión futura.
- **Acciones:** `readSessionRoutine`, `saveSessionRoutine` (compara la revisión editada), `addRoutineItem` y `retireRoutineItem`.
- **UI:** tarjeta «Rutina» bajo «Hoy», con las dos fases, flechas entre sesiones hábiles y la edición de ítems a demanda. El calendario marca con un ícono y texto los días con rutina.

**Evidencia.**

- **Réplica de la base de trading local:** la sesión del sábado abre en el lunes 16. Se agregaron cuatro ítems y se rechazó uno con markup. Se tildaron 2 de 3 (el contador lo dice) y se guardó una nota con `<script>`, que no se ejecutó. La navegación al viernes y de vuelta conserva lo guardado y no deja pasar de la sesión actual. Un ítem retirado sigue tachado donde se tildó. El calendario marcó el viernes 13 y el lunes 16.
- **Render.** Desktop claro y mobile oscuro sin overflow y sin hallazgos de axe fuera del sidebar.
- **Rollback.** `0004` y `0003` en la base de prueba volvieron a 9 tablas y 3 migraciones, y la cadena se volvió a aplicar.
- **Neon de trading.** Snapshot `f11-07-before-0003-2026-11-14`, que reemplaza al de `F11-05` (decisión del owner); `0003` y `0004` aplicadas, `db:trading:status:neon` 5 de 5 y `db:trading:audit:neon` 8 de 8 sobre 13 tablas.
- **Gates.** Unitarios 4.156, integración de trading 42 y E2E 288.

**Estado:** `done`; `F11-08` queda `ready`. `F11-05` y `F11-06` siguen `in_progress` hasta la medición del lunes 2026-11-16.

**`F11-08`, 2026-11-15.** Las estadísticas del diario viven en `/diario/estadisticas`, hermana de `/diario` ([enmienda de la ADR 0076](../architecture/adr/0076-schwab-read-only-account-trading-journal.md#enmienda-del-2026-11-15-estadísticas-del-diario-f11-08), [runbook](../runbooks/schwab-connection.md#las-estadísticas)). Se abrió con `F11-05` y `F11-06` todavía `in_progress`, por pedido del owner: la misma **excepción explícita** a «un solo `in_progress`».

- **Medido antes de fijar las reglas** (los 47 trades reales): todos cerrados y largos, ninguno con stop ni setup, entradas entre las 9 y las 15 de Nueva York, 34 tickers y sólo 4 con tres trades o más.
- **Fórmula** `trading-stats-1.0.0`: win rate con los trades en cero en el denominador; expectancy en dinero; expectancy en R como media de los trades que tienen R, con `n` y los que faltan (decisión del agente, anotada en la enmienda: exigir R en todos lo dejaría en `null` para siempre, porque los stops viejos no se pueden rehacer); profit factor `null` con `no_losses`; drawdown sobre la curva realizada salida por salida desde cero, con máximo, piso, recuperación y distancia actual; cortes por setup, hora y día de la entrada en Nueva York, ticker y day o swing, con muestra chica bajo 5 trades; `currency_mismatch` con dos monedas.
- **UI** (`impeccable` y `financial-visualization-review`): selector «Trades · Estadísticas», franja de seis cifras con ⓘ, curva realizada y drawdown debajo con la franja del max drawdown sombreada, lectura fija por puntero, toque o flechas y cursor fuera de Recharts; cortes como tabla con barras en sus celdas (win rate contra el 50 % y expectancy contra cero), que es su propio equivalente accesible.

**Evidencia.**

- **Cuenta real, local:** 47 trades, win rate 63,8 % (30 · 17), expectancy +43,66 (ganancia media +161,24, pérdida media −163,84), profit factor 1,74 (4.837,11 / 2.785,23) y max drawdown −2.154,59 del 28/10/2025 al 03/03/2026, sin recuperar; la curva termina en el realizado del diario, +2.051,88. Expectancy en R `—` con 0 de 47 con stop. El corte por hora coincide con la medición previa (9–10 h: 14 trades, +1.364,56).
- **Render.** Desktop claro y oscuro, mobile claro y oscuro: sin overflow y sin hallazgos de axe fuera del `region` previo del sidebar. La primera ronda encontró la franja del max drawdown gris, porque Recharts pisa el `fill` de una clase; se corrigió con `currentColor`. El teclado recorre la curva y la anuncia.
- **No verificado con datos:** el render de R y de setups. Escribir anotaciones sintéticas, aun en una réplica descartable, no se permitió en la sesión; lo cubren los 22 tests del dominio y se verá con el primer trade con stop.
- **Gates.** Unitarios 4.178 y E2E 301 (`/diario/estadisticas` en los dos modos), con formato, lint, typecheck y build.

**Pendiente:** ver la página con un trade con stop y setup, desde el lunes 2026-11-16. **Estado:** `in_progress`.

**`F11-09`, 2026-11-15.** El riesgo vive en `/cuenta`, entre la cuenta y las posiciones: cuatro alertas, el planner y las reglas ([enmienda de la ADR 0076](../architecture/adr/0076-schwab-read-only-account-trading-journal.md#enmienda-del-2026-11-15-planner-riesgo-abierto-y-reglas-f11-09), [runbook](../runbooks/schwab-connection.md#el-riesgo)). Se abrió con `F11-05`, `F11-06` y `F11-08` todavía `in_progress`, por pedido del owner: la misma **excepción explícita** a «un solo `in_progress`».

- **Decidido por el owner** antes de escribir código: el 6 % es el riesgo abierto hoy, `Σ (precio − stop) × cantidad`; el stop es el del plan del diario y, sin plan, la orden stop viva de Schwab, marcada si difiere; las reglas se editan en el portal con valores por defecto que el agente propone; el planner va en `/cuenta` con precios tipeados, sin cotizar.
- **Valores por defecto, medidos** sobre los 47 trades reales: 2 % y 6 % del Flask; pérdida diaria 4 % (dos stops completos; el peor día, −1.319,05 el 2025-11-20 con ASTS y AFRM, queda debajo); 3 trades por sesión (38 de 39 sesiones con una o dos entradas, máximo tres); corte tras 3 pérdidas seguidas (sólo la sesión del 2024-06-06 lo pasó, con seis pérdidas chicas de TSLA).
- **Fórmulas** `position-size-risk-1.0.0` (riesgo por posición, total del 6 % `null` con los símbolos sin stop, planner con el mínimo entre el 2 %, el buying power y lo que queda del 6 %, acciones enteras hacia abajo y el tope nombrado) y `trading-rules-1.0.0` (`ok`, `warning`, `stop`, `off` y `unknown` con motivo; pérdida del día = realizado de la sesión más el P&L abierto del día de Schwab contra el valor al abrir).
- **Reglas guardadas** como revisiones append-only en `trading_risk_settings` (migración de trading `0005` y su rollback), con el mismo contrato en memoria y en PostgreSQL. Dos acciones con schema cerrado: `readAccountRisk({ force })`, que sincroniza transacciones si toca y lee planes, reglas y actividad, y `saveRiskSettings`, que valida campo por campo y nombra el primero que falla.
- **UI** (`impeccable` y `financial-visualization-review`): medidores con `role="meter"` y estado con ícono y palabra; planner en una fila; editor plegado detrás de «Reglas»; la barra stop–entrada–precio–target por posición con la gramática de `PlanLadder`, riesgo en dinero, precio en R, fuente del stop y «Sin stop · planear» hacia el trade.

**Evidencia.**

- **Cuenta real, local:** cuatro reglas en OK sin posiciones; con entrada 50, stop 48 y target 56 el planner da 154 acciones, riesgo US$ 308,00 (2,0 %), posición 49,8 %, R:R 3,00, tope «risk por trade». Un 7 % por trade contra 6 % de cartera no se guarda y nombra el campo.
- **Render.** Desktop y mobile, claro y oscuro: sin overflow; axe sin hallazgos fuera del `region` previo del sidebar. La primera ronda apilaba los cuatro medidores en mobile; pasaron a dos columnas.
- **No verificado con datos:** la barra por posición y el riesgo de una posición real; la cuenta no tiene posiciones. Lo cubren los 37 tests del dominio.
- **Gates.** Unitarios 4.219, integración de trading 46 y E2E 301, con formato, lint, typecheck y build. Rollback de `0005` probado en la base de prueba: la tabla se va y la suite la vuelve a crear.
- **Neon de trading.** Snapshot `f11-09-before-0005-2026-11-15`, que reemplaza al de `F11-07` (decisión del owner); `0005` aplicada, `db:trading:status:neon` 6 de 6 y `db:trading:audit:neon` 8 de 8 sobre 14 tablas.

**Pendiente:** ver la barra y el open risk con la primera posición real desde el lunes 2026-11-16. **Estado:** `in_progress`.

**`F11-10`, 2026-11-15.** Las lecciones viven en `/lecciones`: nueve setups con el historial propio y siete conceptos, cada uno un gráfico esquemático con reglas numeradas ([enmienda de la ADR 0076](../architecture/adr/0076-schwab-read-only-account-trading-journal.md#enmienda-del-2026-11-15-las-lecciones-f11-10), [runbook](../runbooks/schwab-connection.md#las-lecciones)). Se abrió con `F11-05`, `F11-06`, `F11-08` y `F11-09` todavía `in_progress`, por pedido del owner: la misma **excepción explícita** a «un solo `in_progress`». Adelanta la infraestructura de `EDU-01` en vez de esperarla.

- **Decidido por el owner** antes de escribir código: la infraestructura de términos se hace ahora y la comparte `EDU-01`; cada lección es un gráfico y reglas de una línea, sin prosa; los ejemplos son un esquema declarado más sus propios trades etiquetados, no velas de Schwab con fecha fija (las de minutos caducan) ni un ticker elegido en la página (el cliente nombraría un ticker ante Schwab).
- **Fórmulas y contenido:** `technical-indicators-1.0.0` (SMA, EMA, VWAP por sesión, RSI de Wilder, MACD 12/26/9), `glossary-1.0.0` con `trading-glossary-1.0.0` (33 términos, 11 fuentes citadas), `schematic-candles-1.0.0` y `technical-lessons-1.0.0` (16 lecciones, una por cada código de `trading-setups-1.0.0`).
- **El dibujo dice lo que dice el texto:** un test por lección comprueba la geometría (forma de cada vela, ruptura con cierre y volumen, divergencia real del RSI, primer cruce del MACD, toque de la media) y, en cada setup, que la entrada cae en su vela, reward/risk ≥ 1,5 y el stop no se toca antes del target. El ejemplo de riesgo sale del planner de `F11-09`.
- **UI** (`impeccable` y `financial-visualization-review`): el índice es una tabla de setups con trades, win rate y expectancy en R, y una lista de conceptos; la lección, el gráfico con medias, VWAP, niveles en leyenda, zona y marcas numeradas, paneles de RSI y MACD alineados, lectura vela por vela por puntero o flechas, reglas que llevan el cursor a su marca, términos con popover, errores plegados e historial. Las estadísticas y la página de un trade enlazan el setup con su lección.

**Evidencia.**

- **Dominio.** 8 tests de indicadores contra valores calculados aparte con fracciones exactas (la planilla de RSI de Wilder incluida), 3 del glosario y 19 de las lecciones.
- **Render.** Siete rutas en desktop y mobile, claro y oscuro: sin overflow y axe sin hallazgos en las 28 combinaciones. La primera ronda encimaba los rótulos de niveles cercanos (pasaron a una leyenda con su trazo), pintaba el área 30–70 del RSI con el gris por defecto de Recharts y dejaba celdas vacías en dos grillas.
- **Gates.** Unitarios 4.249 y E2E 345 (lecciones con la base de trading caída, trabado sin historial, 404 sin repetir el segmento), con formato, lint, typecheck y build.
- **No verificado con datos:** el historial con trades etiquetados; hoy un solo trade tiene setup. Lo cubren el lector compartido con las estadísticas y los tests de `trading-stats-1.0.0`.

**Pendiente:** que el owner revise el contenido de las lecciones (reglas, errores y niveles fueron escritos por el agente a partir de las fuentes citadas) y vea su historial con los primeros trades etiquetados. **Estado:** `in_progress`.

**`F11-11`, 2026-11-15.** `CompanyMark` identifica posiciones, cada pata de una orden, trades del diario y su detalle, historial de las lecciones y el corte estadístico por ticker. El modo de interacción es `Operate`: marca de 24 px en tablas y 32 px en el título del trade, siempre junto al símbolo legible. Las listas cliente reciben sólo una clave `pk_` validada durante el request y forman la URL canónica de ADR 0062 para cada ticker; sin clave o con 404 se usa el monograma existente. No hay nueva fuente, imagen persistida, llamada del servidor ni cambio de CSP.

- **Evidencia:** `company-logo.test.ts` cubre la clave publicable y el rechazo de una `sk_`; 4.250 unitarios, lint, tipos, build y E2E (345 aprobadas, 3 omitidas) pasan; detector Impeccable `[]`. En la base local, con POST y destinos externos bloqueados, la revisión a 1440 px claro y 390 px oscuro mostró marcas de 24 px en 47 trades, 34 cortes por ticker y un historial de lección etiquetado, sin desborde del body.
- **Límite del gate visual:** el E2E usa una base de trading inaccesible a propósito. La cuenta local no tiene posiciones ni órdenes para capturar sus filas pobladas; la composición de esas dos tablas se revisó en el código y usa la misma marca y tabla que las vistas medidas. Confirmar su ajuste óptico con la primera posición y orden reales sigue pendiente de `F11-04`/`F11-05`.

**Estado:** `done`; el owner autorizó avanzar con `F11-12` mientras se completa la verificación pendiente de `F11-09`.

**`F11-12`, 2026-11-15.** El owner autorizó este slice aunque `F11-09` sigue `in_progress` por la primera posición real pendiente; se mantiene la excepción explícita al orden de dependencias. El plan usa `/plan`, la base de trading y el mismo cálculo de riesgo de `/cuenta`.

- **Contrato.** `pre-market-plan-1.0.0` guarda ideas como revisiones append-only por cuenta y UUID. Entrada, cantidad entera, setup, stop/target manuales, modo elegido y tesis son decisiones del owner. `stop-loss-calc-1.0.0` usa el porcentaje vigente de riesgo por trade (2 % por defecto) y el valor de liquidación observado por Schwab al guardar: `entrada − (capital × porcentaje / cantidad)`, redondeado hacia arriba a seis decimales para no exceder el presupuesto. TP 1:2 y 1:3 parten del stop elegido. Capital y porcentaje quedan en la revisión; una lectura posterior no recalcula el plan anterior.
- **Tamaño y cotizaciones.** El tamaño sugerido llama a `position-size-risk-1.0.0` con la cuenta y el riesgo abierto; una posición sin stop deja el tope del 6 % como desconocido. La UI separa el riesgo de la cantidad elegida del correspondiente al tamaño sugerido y avisa si supera ese tope. La cotización toma sólo símbolos activos de la base, hasta 50 distintos, emite un scope firmado en el servidor y pasa por la puerta medida de Schwab. El cliente no manda tickers a Schwab.
- **Diario.** Tras una sincronización, una única idea activa del mismo símbolo y sesión de Nueva York, anterior a la primera ejecución de un largo USD de acción o ETF, se vincula automáticamente a la clave estable del trade. Si hay varias, el detalle del trade deja elegir al owner. `pre_market_trade_links` conserva el ID de la revisión previa a la entrada; una edición posterior no la cambia. El stop previo alimenta R y riesgo abierto si el diario no tiene uno anotado.
- **Fronteras.** `savePreMarketIdea`, `readPlanQuotes` y `linkPreMarketIdea` validan un input cerrado y vuelven a comprobar modo, cuenta, setup y trade en el servidor. Notas en texto plano; sin órdenes ni cambio en la conexión OAuth. Migración de trading `0006_pre_market_ideas.sql` con rollback.
- **Evidencia local:** 6 unitarios del cálculo y la validación; 3 casos nuevos de integración PostgreSQL para revisiones, conflicto, vínculo, ambigüedad y no lookahead (49 tests de trading en total). Formato, lint, tipos y 4.256 unitarios pasan. Build de Webpack pasa; el build Turbopack local fue bloqueado por `EPERM` al abrir el puerto del procesador CSS. E2E con ese artefacto: 358 aprobadas y 3 omitidas, más 16 enfocadas en `/plan` sobre el build final. La vista poblada contra la base descartable, con POST bloqueados, mostró dos ideas del mismo ticker a 1440/390 px sin desborde; la revisión Impeccable cerró cuatro hallazgos de flujo. Capital, riesgo y cotizaciones quedaron en estado de carga por el bloqueo deliberado de POST, así que la vista poblada de esos datos sigue sin verificación visual.

**Estado:** `done`; `F11-13` queda `ready`. Quality y E2E del PR #133 pasaron. El owner autorizó reemplazar el snapshot anterior por `f11-12-before-0006-2026-11-15` (`snap-round-brook-bcw3e2fj`), verificado antes de aplicar `0006` en Neon de trading: status 7 de 7, audit 8 de 8 sobre 16 tablas. Queda como comprobación visual pendiente ver capital, riesgo y cotizaciones reales en `/plan` cuando haya datos; la lógica y los estados de carga quedaron cubiertos por los tests y la revisión local.

**Corrección del 2026-11-15: `0006` no se aplicó en local.** El cierre miró Neon y no el contenedor, que quedó en 6 de 7. Como `readRiskContext` lee `pre_market_trade_links` en cada lectura, el panel **Riesgo** de `/cuenta` mostró «Base de trading no disponible» con una referencia y el resto de las tarjetas siguió andando: el síntoma se veía en el único entorno donde el slice se revisa a ojo. `pnpm db:trading:migrate` la aplicó (status 7 de 7, audit 8 de 8 sobre 16 tablas) y el paso local quedó explícito en el [runbook](../runbooks/trading-database.md#local). Para que una tabla atrasada no vuelva a tumbar una tarjeta entera, `F11-15` queda `queued`.

**Refinamiento del 2026-11-15: el plan muestra cuánto se compra.** La tarjeta de riesgo era un párrafo con cifras sueltas y el monto de la compra no aparecía en ninguna vista: se veía el stop, el target y el riesgo, nunca cuánto dinero se ponía. Pasó a ser una hoja de decisión.

- **Dominio.** `pre-market-plan-1.0.0` agrega `riskPerShare`, `chosenValue`, `chosenPercent`, `chosenRiskPercent` y `targetR` a la rama válida, y `purchaseTotal`. Son lecturas de las mismas entradas —`entrada × cantidad`, `riesgo × cantidad` sobre el capital observado al guardar—, no un cálculo nuevo: el stop, el target y lo guardado no se mueven, así que la versión del contrato no cambia.
- **Tarjeta.** `IdeaRiskSheet` (componente propio) ordena franja de cuenta, tabla de comparación de tres filas («Acciones», «Compra», «Riesgo») entre la cantidad del owner y la sugerida con su tope vinculante, eje de precio con leyenda en `R` («1 R = US$ X por acción») y tres líneas de provenance al pie. Se fue la prosa duplicada y el aviso de sobre-tamaño ahora nombra las dos cifras.
- **Watchlist.** Pasa a ancho completo bajo la grilla y suma la columna «Compra» (`entrada × cantidad`) y el total del encabezado; antes sus nueve columnas se apretaban a media página.
- **Hidratación.** La fecha de revisión usaba `toLocaleString("es-AR")` en un componente cliente y no coincidía entre servidor y cliente; ahora usa `formatDateTime`.
- **Lógica pura.** El orden de los niveles y cuál se marca como elegido viven en `idea-risk-levels.ts`, con 3 tests: el repositorio prueba helpers puros, no monta componentes.
- **Evidencia:** 10 unitarios de `pre-market-plan` (monto de compra, porcentaje, `R` del target y total de la watchlist), 3 de los niveles; 394 tests de `trading` y `/plan` pasan; formato, lint y tipos limpios. Render con datos reales (capital US$ 15.456,68, 2 % de riesgo, dos ideas activas) a 1440 claro, 1440 oscuro y 390: el caso de stop automático muestra US$ 1.243,00 · 8,0 %, el de cantidad sobre-dimensionada US$ 3.729,00 · 24,1 % contra US$ 2.548,15 · 16,5 % con el aviso en ámbar, y el inválido sólo su motivo. Sin errores de consola; axe sin hallazgos nuevos —sólo los `moderate` de landmarks que ya tenía el shell—.

**`F11-13`, 2026-11-16.** El armador de links al screener de Finviz vive en `/plan/finviz`, hermana de `/plan` detrás de un selector «Ideas · Finviz» ([enmienda de la ADR 0076](../architecture/adr/0076-schwab-read-only-account-trading-journal.md#enmienda-del-2026-11-16-el-screener-de-finviz-f11-13), [runbook](../runbooks/schwab-connection.md#el-screener-de-finviz)).

- **Medido antes del código.** El JSON del Flask estaba viejo: 65 filtros contra los 83 de Finviz hoy, con opciones nuevas (Exchange, Index, Float, Option/Short) y «Current Volume» movido a grupos. Finviz no publica términos encontrables (el pie sólo enlaza Privacy; `/terms` da 404); su `robots.txt` cierra `/screener?*`, `/chart` e `/image` a robots. Un GET permitido de `/screener/stocks` trajo sólo la pestaña Descriptive; el owner guardó la pestaña «All» con un link de prueba y la página trajo los 83 filtros y su `screenerFiltersVersion` (`5b7ead1959261a5a`). Ese link volvió reescrito: `ind_semiconductors` → `industry_semiconductors`, así que el prefijo de cada filtro es su clave más `_`. `screener.ashx` redirige a `/screener` conservando `v`, `f` y `s`; las vistas actuales terminan en 1 (`111`…`711`).
- **Lo Elite no existe en el portal** (decisión del owner): cinco filtros enteros (Trades, After-Hours Close/Change, News Keywords, Held By), los «Custom» de rango o múltiple y 84 opciones sueltas (p. ej. Halted, Short sale restricted). Un valor por variable, porque elegir varios es Elite. Señales: las 33 del Flask, todas `Allow` hoy en `robots.txt`; `f_ssr` y `f_halted` quedan fuera por ser Elite.
- **Catálogo.** `finviz-screener-page-1.0.0` lee el JSON embebido con un schema cerrado (una clave nueva rechaza la página por nombre), resuelve los grupos de Industry y Sub-theme contra Sector y Theme, y no guarda la página. `pnpm finviz:catalog --file <html>` compara en seco y `--write` regenera `finviz-screener-filters.json`: 78 variables y 2.317 opciones; `finviz-screener-catalog-1.0.0` fija por test el `filtersVersion` que nombra.
- **Links.** `finviz-screener-url-1.0.0` arma `https://finviz.com/screener/stocks?v=…&f=…&s=…` en el orden del catálogo y lee un link pegado de Finviz o del Flask, nombrando lo que el catálogo no tiene (`unknown_option`, `multiple_values`, `repeated_filter`, `unknown_signal`, `unknown_view`, `unknown_filter`) en vez de adivinarlo. La watchlist de `/plan` abre sus ideas activas con `?t=` (clases con guion: `BRK-B`). El servidor nunca habla con Finviz; los links abren en otra pestaña con `noopener noreferrer`.
- **Estrategias.** `finviz-screener-strategy-1.0.0` guarda nombre, vista, señal y `f` canónico como revisiones append-only en `finviz_screener_strategies` (migración de trading `0007` con rollback), sin cuenta Schwab; archivar es otra revisión, el nombre es único entre las activas sin distinguir mayúsculas y al leerse se valida contra el catálogo vigente. `saveFinvizStrategy` y `archiveFinvizStrategy` exigen `servesTradingData` y un schema cerrado: el cliente manda la selección, nunca una URL.
- **Superficie.** Pestañas con contador, buscador de variables, un `<select>` nativo por variable con `optgroup`, la variable activa resaltada, panel fijo con chips removibles, «Abrir en Finviz», copiar, guardar e importar, y barra inferior con la acción principal en el teléfono. La selección vive en la URL de la página. Explicaciones sólo en `InfoTip`.
- **Evidencia local:** 20 unitarios del módulo (parser sintético, catálogo, ida y vuelta de las 2.317 opciones, links, estrategia y contrato en memoria) y 54 de integración de trading con el contrato sobre PostgreSQL; 4.309 unitarios, formato, lint, tipos y build pasan. `0007` aplicada en local: status 8 de 8, audit 8 de 8 sobre 17 tablas; en la base de prueba, su rollback borra la tabla y la fila del journal (7 de 8) y la integración la reaplica con los 54 tests en verde. Render a 1440/390 y oscuro con el build servido como personal: sin overflow ni errores de consola, axe sólo con el `region` preexistente del encabezado del sidebar; elegir, buscar, importar un link del Flask y recargar dan el link esperado. `/plan` y `/plan/finviz` dejaron de anidar un segundo `<main>` (`landmark-no-duplicate-main`, que `/plan` traía de `F11-12`). Detector de Impeccable vacío. E2E: 373 aprobadas y 3 omitidas en la corrida completa; las 3 variantes del test nuevo fallaron por un locator ambiguo («Finviz» también nombra «Abrir en Finviz») y, corregido, los specs de cuenta y runtime trabado pasan 53 de 53.

**Estado:** `done`. Quality y E2E del [PR #135](https://github.com/smariconde/finance_portal/pull/135) pasaron. Con autorización del owner, el snapshot `f11-13-before-0007-2026-11-16` (`snap-rapid-bar-bcj5ir3c`, `production`, 14:42:24 UTC) reemplazó al de `F11-12`; `0007` aplicada en Neon de trading, 8 de 8, y `db:trading:audit:neon` cumple sobre 17 tablas.

**`F11-14`, 2026-11-16.** La [ADR 0078](../architecture/adr/0078-owner-read-only-mcp.md) decide el MCP de solo lectura con las decisiones del owner del mismo día: lee análisis, diario, estadísticas y plan, nunca la cuenta en vivo ni lo sensible; sólo remoto en Production, para él solo y primero desde su computadora; sin OAuth. Medido antes: el transporte es _Streamable HTTP_ y la especificación pide OAuth sólo si se autoriza; Claude Code manda headers propios; la protección de Vercel corta todo pedido sin login y su _Protection Bypass for Automation_ (todos los planes) abre **el proyecto entero**, por eso el MCP lleva además su propio `MCP_ACCESS_TOKEN`; `@modelcontextprotocol/server` 2.4.0 da un `fetch` sin estado y no verifica tokens. Los derechos suman `ownerAssistant`, `owner_accepted` en todas las fuentes, separado de `aiTransfer` para no abrir las tareas IA del portal. Se implementa en `F11-17`.

**Estado:** `done`; el owner aceptó la ADR 0078 el mismo día. `F11-17` queda `queued`.

**`F11-15`, 2026-11-16.** Una base de trading atrasada ya no tumba la tarjeta de **Riesgo** ni el diario. `loadJournalState` y `readRiskContext` leen por partes (`src/server/trading/trading-parts.ts`): anotaciones (`0003`), reglas (`0005`) y plan antes de la rueda (`0006`). Sólo el SQLSTATE `42P01` (`undefined_table`), en el error o en su `cause` —Drizzle envuelve al driver—, deja la parte sin leer: sin reglas rigen las por defecto y el botón «Reglas» no se ofrece, sin planes ningún trade toma el stop de su idea, sin anotaciones no hay setup ni R anotado. Una conexión caída, un permiso o una columna ausente siguen con la referencia de siempre. `UnreadTradingParts` lo dice en una línea («Sin leer: reglas · planes del pre-market») con el detalle en un ⓘ, en `/cuenta` (Riesgo), `/diario`, `/diario/estadisticas` y la ficha del trade.

- **Fuera del alcance:** `/plan` lee sus propias tablas; sin ellas la página es la que falta y conserva la referencia.
- **Evidencia local:** 8 unitarios (`trading-parts.test.ts`: `42P01` directo y en `cause`, `ECONNREFUSED`/`42501`/`42703` no se toleran, `readRiskContext` con almacenes falsos) y 2 de integración (`partial-migration.test.ts`): sobre PostgreSQL real, con `0006` y `0005` bajadas por sus rollbacks, el riesgo lee reglas por defecto, sin planes y `unread = [risk_settings, pre_market]`, el diario `[pre_market]`; reaplicadas por su SQL, `unread` vuelve a vacío; contra un puerto cerrado sigue fallando. La suite de trading pasa 56 de 56 dos veces seguidas. Formato, lint, tipos, 4.387 unitarios y build pasan. Render del build servido contra la base de **prueba** con las dos tablas bajadas (nunca la local del owner): `/diario` y `/diario/estadisticas` a 1440 claro y 390 oscuro, sin overflow, axe sin violaciones, el ⓘ abre con la migración pendiente y lo que rige sin ella; base de prueba restaurada. Detector de Impeccable vacío. E2E: 382 aprobadas y 3 omitidas.

**Estado:** `done`.

**Insumos que el owner ya tiene, para los slices que los usan:

- **`F11-03`.** El `.env` local de su webapp Flask tiene la app key y el secret de su app de Schwab. Se copian a `.env.local` sin pasar por el transcript y nunca al repo. Para leer los términos de la Trader API y revisar _Order Limit_ y callbacks, el agente maneja un navegador (Brave u otro) y el owner se autentica en él.
- **`F11-05` y `F11-07`.** El owner conserva datos viejos de su diario Flask. Antes de importar algo se mide qué hay. Los trades se rehacen desde las transacciones de Schwab; lo que no se puede rehacer son los stops y targets planeados, que darían R a los trades viejos.

### Fase 12 — calendario de mercado y agenda

Decidida por la [ADR 0088](../architecture/adr/0088-market-calendar-agenda.md), aceptada el 2026-11-26 con las decisiones del owner: `/calendario` al lado de Inicio, resultados a 5 sesiones como riesgo swing y como oportunidad day, la lista de publicaciones propuesta y sin feriados argentinos ni BYMA. Corre en paralelo con las Fases 9 y 11. Cada fuente nueva tiene su fila de derechos, su entrada en la allowlist y su cuota diaria antes del primer pedido, y cada slice mide su fuente antes de fijar el parser.

| Issue    | Resultado y aceptación mínima                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | Depende de        | Controles                                            |
| -------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------- | ---------------------------------------------------- |
| `F12-01` | `declared-market-sessions.ts` con los feriados y cierres tempranos 2026–2028 de la NYSE y la fecha del anuncio; `market-sessions-1.0.0` responde si opera Nueva York en una fecha y con qué horario regular y extendido, en Nueva York y en Buenos Aires por `Intl`, con el cambio de horario marcado y tests en los dos domingos de cambio, Thanksgiving, el día siguiente y una fecha fuera de lo declarado («sin calendario»); Schwab (`/marketdata/v1/markets`) medido con la cuenta del owner y comparado al abrir `/cuenta` y `/calendario` sin guardar la respuesta, con la discrepancia nombrada; `/calendario` en la navegación al lado de Inicio, con la semana y su tabla, legible en modo trabado porque lo declarado es código; la franja «Hoy · Mañana» en Inicio, `/cuenta` y `/plan`.                                                                                                                                    | ADR 0088          | `TM-03`, `TM-05`, `TM-08`, `UI-02`, `UI-03`          |
| `F12-02` | `EARNINGS_CALENDAR` medido con la clave del owner (filas, bytes, hora informada); `av-earnings-calendar-1.0.0` cierra el encabezado y lee cada número desde su texto; un pedido por día de Nueva York al abrir, como job durable de un item con lease, cuota y kill switch; cada símbolo como cadena de revisiones que sólo crece cuando se mueve la fecha, la hora o la estimación, resuelto a un security al leer; la lectura de trading pasa sus tickers a una acción sobre la base de análisis; «hora s/i» cuando falta; `earnings-exposure-1.0.0`: chip ámbar y alerta `warning` de `trading-rules`, sin bloquear, en una posición o idea swing con reporte dentro de 5 sesiones (sin hora cuenta como dentro), e `InfoTip` del planner sobre el gap; marca neutra «Reporta hoy» para day (anoche post-cierre u hoy pre-apertura, nunca sin hora) y dos links a Finviz (`earningsdate_yesterdayafter`, `earningsdate_todaybefore`). | `F12-01`          | `TM-03`, `TM-05`, `TM-08`, `TM-10`, `TM-11`, `UI-02` |
| `F12-03` | Términos de FRED leídos y fuente `fred` con `FRED_API_KEY` agregada por la puerta (`env_query`), derechos y cuota; medido que `fred/releases/dates` trae fechas futuras; `declared-macro-releases.ts` con `release_id`, organismo, hora habitual e importancia decididas por el owner; reuniones del FOMC declaradas con la fecha de consulta; una publicación movida o cancelada queda como revisión con la anterior visible.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | `F12-01`          | `TM-02`, `TM-05`, `TM-08`, `TM-10`                   |
| `F12-04` | Fuente `bcra-calendario-informes` con `bcra-report-calendar-1.0.0`, que verifica el título de la lista antes de leer; `Calendario/FiltrosCalendario` del INDEC medido, y si no da datos estructurados el semestre transcripto a `declared-indec-calendar.ts` con la fecha del PDF; licitaciones del Tesoro medidas antes de decidir; «esperado hoy» en `/argentina` hasta que llega el período, junto a «Nuevo» de la ADR 0079.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | `F12-01`, `F9-20` | `TM-05`, `TM-08`, `TM-10`, `UI-02`                   |
| `F12-05` | Versiones nuevas de `sector-price-freshness`, `ticker-price-freshness` y `trading-session-ny` que usan `market-sessions-1.0.0`: un feriado deja de pedir precios y un cierre temprano se asienta a su hora; lo ya fechado con las versiones anteriores no cambia.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | `F12-01`          | `TM-10`, `TM-11`                                     |

**`F12-02`, 2026-11-26.** Medido con la clave local: 38.729 bytes,
634 filas, 70 pre-apertura, 73 post-cierre y 491 sin hora. Aplicada la
migración 0059 al PostgreSQL local: el job real de Alpha Vantage completó y
publicó 634 filas. En integración, dos intentos concurrentes conservaron un
solo job y un solo commit por fecha; el corte histórico vio la revisión
anterior. El plan y la cuenta muestran el riesgo swing y la marca day con
los horarios declarados. Pendiente la revisión de la cuenta y el plan con
posiciones e ideas coincidentes y el gate de PR.

**`F12-03`, 2026-11-26.** FOMC transcripto con la revisión oficial del
2026-11-12. La puerta agrega `FRED_API_KEY`. La primera consulta autenticada
sin horizonte explícito agotó el deadline. El rango de siete días hacia
atrás y 98 hacia adelante respondió 200. La primera página trajo 1.000
filas de 1.148, 134.903 bytes, en 1,1 s. El job reencolado recorrió las
dos páginas y publicó 12 fechas futuras de las ocho series declaradas,
entre el 1 y el 31 de diciembre. JOLTS se vio el 1 de diciembre a las
12:00 habituales de Buenos Aires, con atribución y filtro. Verificado a
1440 y 390 px, sin desborde, hallazgos bloqueantes de axe, errores de
cliente ni presencia de la clave en el HTML. Importancia inicial alta
para IPC, empleo, PIB y PCE, pendiente de confirmación del owner.
Queda el gate de PR.

**`F12-04`, 2026-11-26.** El BCRA devolvió un HTML de 91.293 bytes y el job
real guardó 96 fechas. INDEC quedó declarado desde el PDF oficial del
segundo semestre 2026, actualizado el 1 de octubre. El endpoint de filtros
web no dio datos estructurados verificables en la consulta exploratoria.
La Secretaría de Hacienda aporta las últimas fechas fiscales de 2026.
El cronograma público del Tesoro distingue llamado, licitación y
liquidación y se mantiene fuera de la agenda adoptada por el owner.
«Esperado hoy» se liga al período del dato que muestra cada bloque.
Con el reloj simulado al día del IPC y dos períodos sintéticos en el
PostgreSQL descartable, `/argentina` mostró «Esperado hoy» al mediodía y
«Nuevo» al releer después de que estuviera disponible el período de
noviembre. Se verificó a 1440 y 390 px, sin desborde, errores de cliente ni
hallazgos bloqueantes de axe. Queda el gate de PR.

**Validación local de las tres slices.** 5.091 unitarios, 259 integraciones
PostgreSQL, build y gate Playwright con axe (410 aprobadas, 4 omitidas).
Formato, lint y tipos pasan. Las slices siguen en progreso hasta su gate
de PR.

**Cierre de `F12-02` a `F12-04`, 2026-11-26.** Quality y E2E de los PR
[#201](https://github.com/smariconde/finance_portal/pull/201),
[#202](https://github.com/smariconde/finance_portal/pull/202) y
[#203](https://github.com/smariconde/finance_portal/pull/203) en verde. Antes
de mergear se creó el snapshot `f12-02-before-0059-2026-11-26`
(`snap-small-voice-b76mydf4`, rama `production`, 2026-11-27 00:07:56 UTC,
322.084.864 bytes), se aplicó `0059` en Neon y `pnpm db:status:neon` dio 60 de 60. Los tres PR se mergearon en orden y Vercel desplegó `646859a`. En Neon de
Production, los tres jobs `market_calendar_refresh` terminaron `completed`
(00:09–00:10 UTC) y publicaron 678 revisiones de Alpha Vantage, 16 de FRED y
96 del BCRA; ningún job de precios quedó abierto. El owner dejó la importancia
inicial de FRED a criterio del agente: queda alta para IPC, empleo, PIB y PCE.
Pendiente del owner, sin bloquear: ver la exposición a resultados con una
posición o idea swing real.

**Estado:** `done` (`F12-02`, `F12-03`, `F12-04`).

**Revisión del owner de `/calendario`, 2026-11-26.** Pidió distinguir Estados
Unidos de la Argentina con color, ver la agenda dentro del calendario y «Lo que
viene» al lado, en lugar de la tabla semanal larga antes del mes.
`CalendarWorkspace` reemplaza a `MarketMonthCard` y `CalendarAgenda`: cada día
de la grilla es un botón con su sesión y sus eventos como chips por región
(EE. UU. `chart-1`, Argentina `chart-2`, resultados `chart-4`, siempre con el
nombre), y al costado desde `xl` —debajo en pantallas menores, con
desplazamiento al elegir un día— «Lo que viene» desde el día elegido, agrupado
por día, de a tres semanas. Un mismo filtro (región, importancia alta,
resultados de mis empresas) rige la grilla y la lista; `agenda-items.ts` arma
la lista con 7 unitarios. Revisado sobre la base local a 1440 claro y oscuro,
1100 y 390: desborde 0, axe 0, sin errores de consola; detector de Impeccable
vacío.

**`F12-05`, 2026-11-26.** Las reglas de precios saben qué días opera Nueva
York (ADR 0088, decisión 8, sin migración).

- `sector-price-freshness-2.0.0` (y `ticker-price-freshness-2.0.0`, la misma
  regla sobre una security): `latestSettledSession` camina hacia atrás por la
  fecha de **Nueva York** con `market-sessions-1.0.0`; un feriado o fin de
  semana no es sesión, y una sesión se asienta 60 minutos después de su cierre
  regular (`sessionSettledInstant`, la espera de `settled-session-1.0.0`). En
  horario de verano eso es 21:00 UTC en lugar de 22:00; el cierre temprano del
  viernes después de Thanksgiving, 19:00 UTC. Fuera de lo declarado rige `1.1.0`
  y lo nombra `undeclared_weekday`.
- `assertPriceRefreshJob` acepta un job abierto planeado con `1.1.0`
  (`PRICE_FRESHNESS_RULE_VERSIONS`): la versión decide qué se planea, no cómo
  se baja. Medido en Neon: ningún job de precios abierto.
- `latestSettledWeekday`/`sessionSettledAt` (`1.1.0`) quedan para la curva del
  BCE y el consenso, que no operan con la NYSE o ya fecharon lo que muestran.
- `trading-session-ny-2.0.0` (`preparedSessionOf`, `planPreparesSession`): la
  sesión que prepara un instante, hoy antes del cierre regular o la próxima
  declarada. El vínculo de una idea del pre-market con su trade la acepta además
  de la fecha de Nueva York de `1.0.0`, así que un plan del domingo, de la noche
  anterior o de Thanksgiving se une al trade de la próxima rueda. Las
  ejecuciones siguen con `1.0.0` y los vínculos guardados no se recalculan.
- Evidencia: 21 unitarios nuevos (Thanksgiving sin pedido, el cierre temprano
  a las 19:00 UTC, horario de verano y estándar, la fecha de Nueva York a la
  01:00 UTC, 2029 sin calendario, el lunes después del cierre temprano y la
  idea del domingo); 5.112 en total, tipos, lint y formato.

**Estado:** `done`.

### Fase 13 — inmuebles de Córdoba

Propuesta del 2026-11-26, revisada con el owner y **aprobada el 2026-11-27**
([ADR 0089](../architecture/adr/0089-real-estate-intelligence-cordoba.md)).
El modelo —identidad, contrato de captura, fórmulas y oráculos— está en
[`docs/real-estate/market-model.md`](../real-estate/market-model.md). `F13-01`
es el primero; la fase corre después de la Fase 12.

La fase no comparte motor con la valuación de empresas. Comparte la
disciplina: identidad versionada, observación append-only, corrida con hash,
provenance visible y negativa nombrada cuando falta un insumo. El análisis es
a grandes rasgos: sin impuestos sobre la renta, tasas municipales ni
indexación (decisión del owner).

Excepciones del owner propias de esta fase: se congelan capturas reales
reducidas en el repositorio (excepción a la ADR 0023), la extensión no se
publica en ninguna tienda y no se leen los términos de uso de los portales.

| Issue    | Resultado y aceptación mínima                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | Depende de         | Controles                                   |
| -------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------ | ------------------------------------------- |
| `F13-01` | Contratos e identidad en `src/modules/real-estate/domain/` como tipos puros: parcela versionada, unidad con vínculo a parcela como afirmación con confianza, aviso con `first_seen_at`/`last_seen_at` y revisión append-only **sólo cuando algo cambia**; `listing-capture-1.0.0` cerrado en Zod con un test que rechaza un campo de más, un precio en cero, una superficie negativa y un `amenities` fuera del conjunto, y acepta «consultar precio» como `price_status = on_request` con precio `null`; migración propia (la próxima libre) con las tablas `re_*` y su rollback probado; fixtures sintéticas con la misma casa en tres agencias, una republicación, una parcela subdividida, un pin compartido y un aviso que baja de precio dos veces. Sin red.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | ADR 0089           | `TM-05`, `TM-06`, `TM-07`, `TM-16`          |
| `F13-02` | `extensions/listings/` con WXT, MV3 y TypeScript, cargada desempaquetada en un perfil dedicado de Brave o Chrome sin sesión en los portales; `portals/registry.ts` como única lista, con `host_permissions` derivados y un test que falla si un adapter no declara un campo obligatorio o si dos `match` se solapan; el agente abre Remax en Brave o Chrome y mide datos estructurados, campos de ficha y de listado, paginación y aspecto de un desafío antes de fijar el adapter; lectura JSON-LD → estado embebido → selectores con `parse_basis`; `listing-features-1.0.0` extrae `condition` y `legal_flags` en el navegador sin enviar texto; **captura al ver** de ficha y listado; `POST /api/inmuebles/captura` desde el service worker con bypass de Vercel y `CAPTURE_TOKEN` (patrón ADR 0078), sólo en modo `personal`, esquema cerrado, tope diario, idempotente por fuente, ID y hash, con cola local si no responde; una ficha mínima con el historial de precio del aviso; captura real reducida de Remax congelada con `listing-corpus-reducer-1.0.0` y su manifiesto; medido: al menos 20 fichas y dos listados reales de Córdoba Capital con sus revisiones, y la frecuencia de desafíos observada.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | `F13-01`           | `TM-02`, `TM-03`, `TM-05`, `TM-12`, `TM-16` |
| `F13-03` | `listing-sweep-1.0.0`: `chrome.alarms` una vez por día de Buenos Aires con jitter de ±90 minutos, encendido por defecto; ventana propia, una pestaña en serie, 8–15 s con jitter y pausas largas; cola con prioridad (seguidos → búsquedas guardadas por «más recientes» → fichas sin ver para confirmar estado → rotación); tope de 25 páginas por portal que sólo puede bajar; cursor persistido que retoma tras cerrar el navegador; `detectChallenge` por adapter que detiene el portal por el día y lo reporta «bloqueado», y lo pausa tras dos días seguidos; popup con pausa por portal y cobertura (páginas, avisos vistos, búsquedas cubiertas, último visto); kill switch del endpoint; medido una semana sobre Remax con desafíos y cobertura escritos.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | `F13-02`           | `TM-03`, `TM-10`, `TM-16`                   |
| `F13-04` | Último de la fase por orden del owner (2026-11-30): Zonaprop, Argenprop y Mercado Libre, cada uno un adapter y una línea en el registro, sin tocar el resto de la extensión; cada uno medido por el agente en Brave o Chrome antes de fijar su parser (base de datos estructurados, campos de ficha y listado, avisos por página, CDN de fotos, desafío); fila `owner_accepted` sin cláusula citada; captura real reducida congelada por portal; el parser rechaza por nombre cuando ninguna base cierra el contrato; el barrido de `F13-03` los recorre con su propio tope.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | `F13-12`           | `TM-05`, `TM-12`, `TM-15`                   |
| `F13-05` | Sólo sobre Remax (orden del owner, 2026-11-30): la misma casa publicada por dos inmobiliarias o republicada es el caso de un solo portal, y los otros entran con `F13-04` sin cambiar los pesos. `listing-dedup-1.0.0` con dHash de hasta cinco fotos calculado en el service worker, SimHash de la descripción, calle y altura normalizadas y superficie ±5 %, con pesos versionados: vínculo afirmado arriba del umbral alto, candidato que el owner confirma o descarta en la franja media, nunca usado para calcular; republicaciones detectadas dentro de un portal; `listing-price-history-1.0.0` con días publicado desde el primer avistaje de la unidad, bajas, baja acumulada, `relist_count` y aviso estancado; `removed` sólo cuando la ficha visitada dice «finalizado» o responde `404`, y «no visto desde» en los demás casos; la ficha distingue «visto desde» de la fecha declarada por el portal.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | `F13-03`           | `TM-05`, `TM-06`, `TM-16`                   |
| `F13-06` | Georef (`/direcciones`) como fuente nueva con fila de derechos, allowlist, cuota y normalización por lotes, medida antes de su primer pedido; `location-precision-1.0.0` con `address_geocoded`, `portal_pin`, `portal_pin_shared` y `neighborhood_only`, y marca cuando geocodificado y pin distan más de 150 m; barrio, parcela y patrón urbanístico por punto en polígono, con la capa elegida en este slice tras medir IDECOR, Mapas Córdoba y los mapas municipales; `zoning-resolution-1.0.0` con los cuatro niveles de confianza; `buildable-envelope-1.0.0` con FOS, FOT y altura y sensibilidad de FOT ±0,3; `unknown` no se completa.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | `F13-02`           | `TM-05`, `TM-08`, `TM-10`, `TM-16`          |
| `F13-07` | `avm-comparable-1.0.0`: hedónico ridge sobre `log(USD/m²)` con efecto de barrio contraído `n/(n+k)`, `k = 30`, efecto mensual, `condition`, `legal_flags`, piso y amenities; banda **predictiva** p25/p50/p75 de la unidad desde residuos fuera de muestra, con su percentil, `n` y ventana; backtest a 90 días con error mediano y cobertura p25–p75 por segmento, marcada «mal calibrada» si se aleja del 50 % por más de 10 puntos; ocho comparables más cercanos a la vista; un segmento tipo × ciudad con menos de 30 avisos se niega con `comparable_band_unavailable`; ARS a USD al tipo de cambio oficial mayorista del BCRA del día (o el último publicado, con 7 días como máximo); `closing-discount-1.0.0` como sensibilidad 0/5/10 %.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | `F13-05`, `F13-06` | `TM-05`, `TM-16`                            |
| `F13-08` | Los cinco casos (orden del owner del 2026-11-30: los motores antes que la casa), cada uno con corrida, versión y hash: `deal-livein-1.0.0` (compra más remodelación en tres alcances —terminaciones, reciclaje con instalaciones, a fondo— contra la banda de una casa en buen estado del mismo barrio; el estado sale de `listing-features` o queda `unknown` nombrado), `deal-parking-1.0.0` (demolición parcial o total, tinglado dentro del FOS y portón; plazas sobre el área libre, alquiler de cochera p25 de la zona y ocupación; rendimiento sobre el total y repago del capex; negado con `parking_use_not_allowed` si el patrón no admite cocheras), `deal-flip-1.0.0` (venta como producto terminado; ganancia, margen y equilibrio), `deal-rental-1.0.0` (foto del día, bruto y neto) y `deal-develop-1.0.0` (incidencia y valor residual del lote desde la envolvente, y la variante con cocheras como etapa previa: desarrollar ya contra cochera unos años y después desarrollar, con la cobertura de la espera); `transaction-costs-cordoba-1.0.0` como porcentajes de compra, venta y comisión; `remodel-scope-1.0.0` sobre el ICC-Córdoba, o el presupuesto propio del owner; los valores de cada parámetro (m² por plaza, demolición, tinglado, portón, gastos, eficiencia vendible, margen del desarrollador, multiplicadores de obra) se investigan en este slice con su fuente y su fecha; gastos como un porcentaje; sin impuestos, tasas ni indexación; sensibilidad sobre las dos variables más fuertes de cada caso; cada faltante con su código, nunca cero.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | `F13-11`           | `TM-05`, `TM-16`                            |
| `F13-09` | `re_negotiation` y `negotiation-leverage-1.0.0` con rango de oferta, punto de retirada desde el caso elegido y palancas con su cifra (días publicado, bajas, republicaciones, dispersión entre duplicados, percentil); el portal no contacta a nadie y no emite un guion.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | `F13-08`           | `TM-15`, `TM-16`                            |
| `F13-10` | Completa lo que `F13-11` y `F13-12` abrieron (oportunidades, alertas, lo nuevo desde la visita anterior por ADR 0079 y la búsqueda de la casa) con bajas confirmadas y republicaciones sobre las búsquedas del owner; mapa MapLibre con PMTiles de Córdoba servido como asset propio; ficha con historial, banda, comparables, ubicación y su precisión, zonificación, los cinco casos, negociación y notas de visita estructuradas; cartera del owner; cada cifra con fecha y fuente; `impeccable` cargada antes de tocar UI; revisión a 1440 y 390 px en claro y oscuro con 0 desborde y 0 hallazgos bloqueantes de axe; `docs/runbooks/inmuebles-captura.md` (perfil dedicado, carga desempaquetada, token, actualizar, «bloqueado», revocar); revisión del owner sobre diez avisos reales con hallazgos escritos.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | `F13-09`           | `UI-02`, `UI-03`, `TM-12`                   |
| `F13-15` | Pedido del owner tras la revisión crítica del 2026-12-01: el ranking ordenaba barrios baratos. `land-value-index-1.0.0` (mediana del $/m² de `idecor:valor_tierra_urbana_2025` en una caja de ~66 m alrededor del mejor punto, un pedido por punto, `re_point_land_value_lookups` con migración `0066` y rollback); `avm-comparable-1.2.0` con el valor de la tierra como atributo, `k ∈ {30, 10, 3, 1}` elegido por error fuera de muestra y el sesgo por tercil de la tierra en la validación; `deal-develop-1.2.0` con `no_apartment_market` y la tierra del lote en el departamento tipo; `opportunity-ranking-1.2.0` con los precios a revisar fuera de la lista salvo `revisar=1`. Medido antes y después sobre Production.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | `F13-14`           | `TM-05`, `TM-08`, `TM-16`                   |
| `F13-16` | Antes de partes nuevas (owner, 2026-12-01). Medir y, si cierra, guardar el `id` numérico de la tarjeta de Remax (baja estrictamente con `sort=-createdAt`) como fecha de alta estimada, calibrada con lo visto en la página de recientes; mientras no cierre, «nuevo» sólo si apareció en esa página y «≥» en los días de todo lo demás; la rotación llega a la última página (hoy 60 de 63); se explica y arregla que no haya avisos de alquiler en Production (búsquedas guardadas que reemplazan a las por defecto, o la extensión sin recargar); el portal le da a la extensión, con el mismo token, los avisos de la cartera, las búsquedas de cada tesis y las fichas de los mejores candidatos sin detalle, así las 25 páginas diarias van a la decisión.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               | `F13-15`           | `TM-05`, `TM-11`, `TM-16`                   |
| `F13-17` | Antes de partes nuevas (owner, 2026-12-01). Tesis declaradas por el owner (caso + barrios o zona + tipo + rango + umbral), empezando por la casa de `F13-12`; una pantalla «Hoy» con, por tesis, lo que pasa, lo que casi pasa (cuánto tiene que bajar, desde el precio máximo de compra de cada caso) y los cambios en lo que sigue; un caso pasa sólo si cierra con la terminada al p25 y la obra +25 %, o se dice en cuántos escenarios cierra; confianza del dato a la vista (ubicación precisa, estado conocido, ficha vista, fotos, superficies coherentes) y una cola «verificar» que pide la ficha; Seguir · Descartar (motivo) · Visitar en la fila, y lo descartado no vuelve salvo una baja de precio. `impeccable` antes de tocar UI.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | `F13-16`           | `UI-02`, `UI-03`, `TM-16`                   |
| `F13-18` | Pedido del owner (2026-12-01): ver al menos una foto chica de cada aviso para diferenciarlos. El owner elige entre guardar una miniatura propia (la extensión ya baja la foto de 360×200 para el dHash) o guardar sólo la ruta y que la cargue el navegador desde la CDN de Remax como los logos (ADR 0062); medir antes el peso real y si la CDN acepta el `Referer` del portal.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | Decisión del owner | `TM-05`, `TM-16`, `UI-02`                   |
| `F13-19` | Pedido del owner (2026-12-02): «siempre teniendo en cuenta qué es lo que se compra». Antes de codificar, medir en Production cuántos PH, casas y terrenos tienen parcela afirmada y qué dice IDECOR (estado «EDIFICADO NoPH», nomenclatura de 21 dígitos bajo propiedad horizontal), y cuántos casos de desarrollo se calculan hoy sobre una unidad que no se puede demoler sola. Qué se compra es un hecho con su evidencia (`purchased-object-1.0.0`): parcela entera, unidad en propiedad horizontal, cochera o desconocido, nunca supuesto del tipo de aviso cuando IDECOR dice otra cosa. Desarrollo y ampliar piden parcela entera y lo nombran si no (`horizontal_property_unit`). Regla de pantalla del owner (2026-12-02): de un vistazo, potable o no; colores, íconos y tarjetas; el cálculo plegado, sin párrafos.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | `F13-17`           | `UI-02`, `UI-03`                            |
| `F13-20` | Pedido del owner (2026-12-02): el sistema dice qué es lo mejor que se puede hacer con lo que se compra (mayor y mejor uso). Por unidad, cada caso que aplica según `F13-19` con `deal-stress` (p50 y obra +25 %); el mejor uso es el de mayor margen sobre el precio, con el segundo al lado y cada caso descartado con su motivo en una línea. Oportunidades ordena por ese margen (el percentil queda como contexto) y una tesis puede pedir «el mejor uso». Medir antes cuántas unidades cambian de caso ganador respecto de mirar uno solo. Regla de pantalla del owner (2026-12-02): de un vistazo, potable o no; colores, íconos y tarjetas; el cálculo plegado, sin párrafos.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | `F13-19`           | `UI-02`, `UI-03`                            |
| `F13-26` | Pedido del owner (2026-12-03): «Hoy» le sugirió para vivir una «casa» que en la descripción era la venta de un fondo de comercio, y vio departamentos «en venta» que son un plan con 60 cuotas por pagar: el precio publicado no es el de la propiedad. Medido el 2026-12-03 sobre 360 tarjetas de Capital: Remax tiene un tipo `fondo_de_comercio` (3) que el adaptador ya deja afuera, y ningún título de los otros 357 lo dice; el caso real vive en la descripción, que sólo trae la ficha. Tres partes, en este orden. (1) **Exclusión del owner** (`listing-exclusion-1.0.0`, tabla append-only `re_listing_exclusions`): un botón «Excluir» en la ficha y «Volver a incluir», sin motivo ni nada que llenar (owner, 2026-12-03); nunca se borra, porque las revisiones son append-only y lo borrado volvería con el próximo barrido. Un aviso excluido sale del ajuste del AVM y de sus comparables, de las unidades, el ranking, los casos, las tesis, el mapa y la cartera; la ficha sigue abierta y lo dice. El barrido no vuelve a su ficha (directivas) y se sigue capturando como cualquiera (la extensión cargada valida estricta la respuesta), filtrado al leer. Distinto del descarte de la cartera (`F13-17`): descartar es «no me interesa» y la casa sigue siendo dato de mercado; excluir es «no es un dato de mercado». (2) **Propuesta por frases** (`sale-object-1.0.0`, como `listing-features-1.0.0`): en el navegador sobre título y descripción, viaja el enum y nunca el texto, fuera del hash de contenido como `portalSequence`; propone la exclusión con base `rule`, su motivo y la frase que la disparó (la marca dice el porqué), y el owner la confirma o la descarta con un botón (`owner` gana). Sin señal no propone nada. (3) **Medir** tras una semana de barrido: cuántas fichas marca cada frase y cuántas son falsos positivos, revisando a mano las que pasan o casi pasan; con la tabla, el owner decide si hace falta `F13-28`. No medir en ráfaga desde otro navegador: Remax cortó por IP tras 15 páginas a 4–7 s. Regla de pantalla del owner (2026-12-02): de un vistazo; el cálculo plegado, sin párrafos. | `F13-20`           | `UI-02`, `TM-03`                            |
| `F13-27` | Revisión del owner (2026-12-03) del caso desarrollar: `best-use-1.0.0` compara `(máximo estricto − precio) / precio`, pero el máximo de remodelar y revender es el precio que deja cero ganancia en 6 meses y el de desarrollar ya descuenta el 20 % del desarrollador y no tiene plazo. Poner los casos de negocio en una base común: un plazo declarado por caso (obra nueva con su fuente o marcado como supuesto), el mismo margen exigido o el margen anualizado, y la comparación sobre esa base; medir antes cuántas unidades cambian de mejor uso y mostrar la tabla al owner. No mueve hashes guardados de casos congelados en una negociación (va fuera del contexto o con versión nueva). Antes de `F13-21`, para que un «pasa» de cada caso quiera decir lo mismo.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | `F13-20`           | `UI-02`                                     |
| `F13-28` | Sólo si la tabla de `F13-26` muestra que las frases no alcanzan. Un clasificador de respuesta cerrada (JEV de TypeSafe, ~US$ 0,03–0,10 cada 1.000 textos y ~340 ms según lo publicado, u otro de la escalera de la ADR 0033) lee la descripción de lo que pasa o casi pasa una tesis y no tiene ya una exclusión, y propone la exclusión con base `ai` y una cita literal; nunca excluye solo. Necesita una ADR (proveedor nuevo, egress, presupuesto en dólares), que el owner acepte `aiTransfer` de Remax y que la descripción viaje al servidor sólo para esos avisos.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | `F13-26`           | `TM-03`, `TM-08`                            |
| `F13-21` | Pedido del owner (2026-12-02): «encontrar posibles negocios fácilmente», distinguir de un vistazo qué es potable; los datos del cálculo no siempre sirven para decidir y llenan el front. Oportunidades, «Hoy» y la ficha abren con una tarjeta por inmueble: veredicto (potable, casi con cuánto bajar, no y por qué en tres palabras), mejor uso, margen y un gráfico chico (la grilla de escenarios o la banda); color e ícono por veredicto, nunca sólo color; todo lo demás (parámetros, sensibilidades, comparables, procedencia) plegado o en la ficha. `impeccable` y `financial-visualization-review` antes de tocar UI; revisión renderizada con datos reales a 1440 y 390 px.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | `F13-20`           | `UI-02`, `UI-03`                            |
| `F13-22` | Ampliar sin demoler: con la envolvente de `F13-06`, el FOT que le sobra a lo construido; sumar unidades (departamento tipo o PH) a costo de obra nueva, vendidas o alquiladas a su banda. Medir antes cuántas casas tienen sobrante que valga una unidad. Sólo con parcela entera (`F13-19`). Regla de pantalla del owner (2026-12-02): de un vistazo, potable o no; colores, íconos y tarjetas; el cálculo plegado, sin párrafos.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | `F13-20`           | `UI-02`                                     |
| `F13-23` | Usos admitidos por zona de la Ord. 8133, transcriptos a mano con su fuente y fecha como el ICC (`declared-*`), con lo que no se pudo leer nombrado; cada caso que pide un uso (estacionamiento, comercial) lo verifica y lo dice en una línea si la zona no lo admite. Medir antes en qué formato publica la Municipalidad los usos.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | `F13-20`           | `TM-08`                                     |
| `F13-24` | Cochera o playa de estacionamiento sobre una casa a derribar: plazas por superficie del lote, demolición, alquiler o venta por plaza a su banda (tanda 2 de `F13-08`), uso admitido (`F13-23`). Sin banda de cocheras (Remax tenía 2 en alquiler en Capital) el caso se nombra `parking_band_unavailable`, nunca se completa. Regla de pantalla del owner (2026-12-02): de un vistazo, potable o no; colores, íconos y tarjetas; el cálculo plegado, sin párrafos.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | `F13-23`           | `UI-02`                                     |
| `F13-25` | Subdividir: un lote que supera el doble del lote mínimo y el frente mínimo de su zona (geometría de la parcela de IDECOR) se valúa como lotes a su banda de terrenos menos costos de mensura y subdivisión declarados. Regla de pantalla del owner (2026-12-02): de un vistazo, potable o no; colores, íconos y tarjetas; el cálculo plegado, sin párrafos.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | `F13-23`           | `UI-02`                                     |

**Por qué una extensión y no un bot (2026-11-26).** Medido con `curl` sin
sesión: `remax.com.ar` responde `403` también en su `robots.txt`,
`www.argenprop.com` `403` (CloudFront), `inmuebles.mercadolibre.com.ar` `403`,
`www.properati.com.ar` `403`, `zonaprop.com.ar` redirige a un desafío de
Cloudflare y sólo `mudafy.com.ar` responde `200`. Desde un servidor no hay
camino; un navegador real con perfil propio, a paso humano, sí.

**Insumos medidos para el motor.** Departamento en Córdoba Capital: USD 1.580
por m², dos ambientes ≈ USD 79.000, tres ambientes ≈ USD 105.000, mediana de
cierre contra publicado 0 % según una sola inmobiliaria (Mudafy, noviembre de
2026). Cochera mensual: ARS 10.000 a ARS 105.000 según barrio y servicio.
Costos de transferencia como conjunto: comprador 3–4 %, vendedor 1–2,5 %,
comisión 3–4 % por lado. Costo de obra: ICC-Córdoba, vivienda tipo de
50,25 m², por encima de ARS 823.000 por m² en diciembre de 2025 según la
prensa (a confirmar en el informe oficial en `F13-08`).

**Orden revisado, 2026-11-30.** El owner quiere que la fase dé resultados
para decidir antes de sumar portales: `F13-04` pasa al final y la fase sigue
sólo con Remax. Medido ese día en Production: 727 avisos de venta (325 casas,
208 departamentos), 363 todavía sin ubicar, 44 de 325 casas con estado conocido
(19 «a reciclar») porque el barrido vio la ficha de 25, y **ninguna casa** en
Juniors, General Paz o Rogelio Martínez, donde el owner busca una casa para
remodelar y vivir: la búsqueda por defecto es toda la ciudad. Nuevo orden:
`F13-05` sólo Remax → `F13-07` → `F13-11` (oportunidades) → `F13-12` (la casa)
→ `F13-08` (los otros cuatro casos) → `F13-09` → `F13-10` → `F13-04`.

**Orden revisado otra vez, 2026-11-30 (después de `F13-11`).** El owner
quiere los motores antes que la casa, y que todo funcione bien antes de sumar
portales: `F13-08` (los cinco casos, con `deal-livein-1.0.0` adentro) →
`F13-09` → `F13-10` → `F13-12` (la casa, que lo reusa) → `F13-04`. El filtro
de barrios por cercanía a villas y asentamientos queda aparte como `F13-13`.

**`F13-01`, 2026-11-27.** Contratos e identidad del dominio inmobiliario en
`src/modules/real-estate/domain/`, puros y sin red, con la migración `0060`.

- `listing-capture-1.0.0` (`listing-capture.ts`): el contrato del §3 del
  modelo en Zod `strictObject`, con los nombres en camelCase. Rechaza por
  nombre un campo de más (nombra la clave, nunca el valor), un precio en cero,
  una superficie negativa, un decimal no canónico («85.50», «85,5»), un
  `amenities` o un `legalFlags` fuera del conjunto o repetido, una URL fuera
  del host del portal o con query, fragmento o credenciales, coordenadas
  sueltas y más hashes que fotos. «Consultar precio» es `priceStatus =
on_request` con precio y moneda `null`. Los cuatro portales de la ADR
  (`remax-ar`, `zonaprop`, `argenprop`, `mercadolibre-inmuebles`) se declaran
  con su sufijo de host; sus filas de derechos llegan con su slice.
- `listing-revision-1.0.0` (`listing-revisions.ts`): una revisión guarda el
  estado completo del aviso y existe sólo cuando cambia el hash de sus hechos
  (precio, moneda, superficie, estado o cualquier otro); los conjuntos se
  ordenan antes del hash. Una tarjeta de búsqueda, una vez vista la ficha, sólo
  mueve el precio, porque redondea la superficie y no lista amenities. Una
  captura con instante menor o igual a la última revisión es `out_of_order`: a
  lo sumo adelanta `firstSeenAt`, nunca reescribe la cadena. La baja sólo con
  `portal_finished` o `http_404` (`planListingRemoval`); verlo publicado de
  nuevo lo reactiva con el cambio `status`.
- `re-parcel-1.0.0` (`parcel.ts`): subdivisión (nunca crea suelo, 1 % de
  margen), fusión y corrección cierran la versión vigente y abren las nuevas
  con su linaje; `closedObservedAt` fecha cuándo se supo el cierre, así que una
  lectura anterior no lo ve. La nomenclatura provincial y la municipal se
  guardan como vengan, sin derivar una de la otra: el formato se mide en
  `F13-06`.
- `property-parcel-link-1.0.0` (`property-parcel-link.ts`): el vínculo se
  afirma sólo con `address_geocoded` (`probable`), `portal_pin` (`possible`) o
  la declaración del owner (`confirmed`); un pin compartido o sólo el barrio
  es `location_imprecise`, y una evidencia más débil nunca reemplaza una más
  fuerte.
- Migración `0060_real_estate_identity` con `re_parcels`,
  `re_parcel_versions`, `re_parcel_lineage`, `re_properties`,
  `re_property_parcel_links`, `re_listings` y `re_listing_revisions`. Los
  checks reflejan el contrato y cada rama nombra `is not null`: la primera
  versión dejaba entrar `removed` sin evidencia, porque un `CHECK` desconocido
  pasa. Decimales en `numeric` sin escala, para que vuelvan como se
  escribieron. El rollback se niega mientras haya revisiones guardadas.
- Fixtures sintéticas (`infrastructure/synthetic-listings.ts`): la misma casa
  en tres agencias y tres portales, una republicación con otro ID, una parcela
  de 600 m² subdividida en 300 y 290, un pin compartido por tres casas (una
  con «consultar precio»), un departamento que baja dos veces —una vista en la
  tarjeta— y se vuelve a ver igual, y un terreno en pesos sin superficie.
- El vínculo aviso → unidad (la deduplicación) queda para `F13-05`, que lo
  necesita como afirmación con candidatos.
- Evidencia: 31 unitarios nuevos (5.158 en total) y 6 de integración
  —rollback y reaplicación, la guarda, ida y vuelta exacta de una revisión y
  los checks con sus ramas nulas—; formato, lint, tipos y build.

**Estado:** `done`.

**`F13-02`, 2026-11-27.** La extensión de captura y el endpoint que la recibe
(ADR 0089, enmiendas del 2026-11-27).

- **Medición antes del adapter.** Un subagente Haiku manejó el Brave del owner
  con Claude in Chrome en dos pasadas: Remax es Angular con
  `<script id="ng-state">` (las respuestas de su API, buscadas por URL porque
  la clave es un hash inestable), 24 avisos por página con `page` desde 0, la
  tarjeta abre otra pestaña y el paginador recarga, JSON-LD sólo con
  `BreadcrumbList`, fotos en CloudFront, sin fecha de publicación ni barrio y
  sin desafíos. El uuid (`id` en la ficha, `entityId` en la tarjeta) es el
  único ID común.
- **Extensión** `extensions/listings/` con WXT 0.21.5 y MV3, sin auto-imports
  (la cubren el `tsc`, el ESLint y el Vitest del repo) e importando el dominio
  por ruta relativa, porque WXT fuerza su `@`. `portals/registry.ts` es la
  única lista; los patrones viven en `portal-matches.ts` (sin imports, para el
  manifest) y un test exige que cada adapter declare todos los campos del
  contrato con base y ruta o motivo de ausencia, que ningún selector esté
  vacío, que no compartan host y que los patrones coincidan.
  `remax-ng-state-1.0.0` lee ficha y listado; un tipo con prefijo toma el del
  prefijo, un galpón, un emprendimiento o un aviso vendido quedan afuera por
  nombre, «consultar precio» es `on_request`, un 0 del portal no es un dato,
  `[0, 0]` no es un pin y el 0 final de una dirección no es una altura.
- **Rasgos en el navegador.** `description-simhash-1.0.0` (FNV-1a de pares de
  palabras normalizadas, 64 bits) y `listing-features-1.0.0` (estado con
  precedencia a reciclar > a estrenar > bueno, nunca bueno por defecto;
  rasgos legales con negación) viajan desde la primera captura porque entran
  en el hash. El dHash queda para `F13-05`.
- **Envío.** El service worker es el único que envía: cola local
  `listing-capture-queue-1.0.0` (2.000, descarta lo más viejo y lo cuenta),
  lotes de 50 por versión de adapter, reintento cada cinco minutos y fallas
  con nombre en el popup. `POST /api/inmuebles/captura` exige el `Origin` de
  la extensión (ID fijado por la `key` del manifest), `CAPTURE_TOKEN` con la
  regla del MCP, JSON de 256 kB como mucho y la cuota `inmuebles-captura`
  (300 pedidos por día y kill switch); valida cada captura por separado,
  aplica con un lock consultivo por aviso y responde el resultado de cada una
  sin valores. Ítem de salud «Captura de inmuebles» (`disabled` sin token,
  `degraded` en Preview). Fila `remax-ar` en el registro de fuentes,
  `owner_accepted` sin cláusula citada.
- **Ficha mínima.** `/inmuebles` lista los 100 avisos vistos más recientemente
  y `/inmuebles/[portal].[id]` muestra lo último publicado y el historial
  revisión por revisión con la variación en la misma moneda
  (`listing-view-1.0.0`); entra al mapa bajo Análisis. Revisada a 1440 y
  390 px en claro y oscuro: 0 desborde y 0 hallazgos de axe.
- **Corpus real.** «Exportar página» en el popup y `pnpm inmuebles:corpus`
  con `listing-corpus-reducer-1.0.0` por lista blanca: un listado (23 avisos,
  un galpón afuera) y dos fichas, fijados por `sha256` con su lectura
  esperada.
- **Medido** el 2026-11-27 en Córdoba Capital con el perfil Inmuebles: 157
  avisos, 32 fichas, 187 revisiones (30 avisos pasaron de la tarjeta a la
  ficha; 5 fichas vueltas a ver no sumaron revisión), 17 fichas con
  comodidades, 12 con rasgos legales, 29 con estado conocido, 1 «consultar
  precio», 44 lotes aceptados y **0 desafíos** en ~60 páginas.
- `TM-02` (el endpoint no devuelve ni registra valores ni errores de la base),
  `TM-03` (origen, token y esquema cerrado), `TM-05` (contrato por captura),
  `TM-12` (el reductor por lista blanca) y `TM-16` (logs con conteos).
- Evidencia: 68 unitarios nuevos (5.226 en total), 2 de integración del store
  contra PostgreSQL —la cadena igual que el doble y dos envíos simultáneos con
  una sola revisión—, E2E del endpoint y de las dos rutas en personal y
  trabado; formato, lint, tipos y build.

**Estado:** `done`.

**`F13-03`, desde el 2026-11-27.** El barrido programado
(`listing-sweep-1.0.0`, ADR 0089, enmienda del 2026-11-27).

- `sweep/schedule.ts`: hora sorteada por día y portal con FNV-1a entre las
  08:30 y las 11:30 de Buenos Aires; 8–15 s entre páginas y una pausa de
  45–120 s cada 5–8, sorteadas por paso.
- `sweep/plan.ts`: seguidos → primera página de las búsquedas guardadas (o la
  declarada por el adapter) → fichas sin revisar hace más de 7 días → un
  tercio de páginas profundas con cursor entre días y el resto fichas vistas
  sólo en tarjetas; 25 páginas como mucho, el tope guardado sólo baja, una URL
  una vez por día.
- `sweep/state.ts` y `sweep/runner.ts`: la corrida del día con su cursor y su
  pausa larga en `chrome.storage.local`, guardada después de cada visita; un
  desafío bloquea el día y dos seguidos pausan; el endpoint apagado
  (`503` con `X-Capture-State: disabled`), sin cuota, con credenciales
  inválidas o la ventana cerrada detienen el día; «Barrer ahora» relanza un día
  detenido, nunca uno con desafío. El adapter declara cómo normalizar una
  búsqueda, armar su página N y su búsqueda por defecto.
- El service worker barre en una pestaña en segundo plano del perfil (su ID
  en `storage.session`; en Hyprland no hay ventanas minimizadas) y
  reusa la captura al ver; el popup muestra estado y cobertura y permite
  pausar, barrer ahora, seguir un aviso, guardar una búsqueda y bajar el tope.
- Production: `CAPTURE_TOKEN` cargado en Vercel (sólo Production); la
  extensión envía con el bypass que ya usa el MCP.
- Evidencia hasta ahora: 20 unitarios nuevos del barrido (incluido un worker
  que muere en una pausa y retoma sin repetir), primer barrido real el
  2026-11-27.
- Falta: una semana de barridos sobre Remax con desafíos y cobertura escritos.

**Estado:** `in_progress`.

**`F13-06`, 2026-11-28.** Ubicación, parcela, zonificación y envolvente
(ADR 0089, enmienda del 2026-11-28; migración `0061`). Arrancó con `F13-03`
todavía en curso por pedido explícito del owner («Sigamos con el desarrollo
con F13-06»), que sólo dependía de `F13-02`.

- **Medición antes de las reglas**, sobre los 364 avisos de Remax de
  Production: 300 alturas redondeadas a la centena; Georef resolvió 224, a una
  mediana de 80 m del pin; la parcela del punto geocodificado coincidió en
  superficie con el aviso en 0 de 115 casos y la del pin en 72 de 141; 69 pines
  caen en la calle; 53 avisos comparten pin, casi siempre el mismo edificio.
  Entre el punto de la cuadra y el pin la zona coincide en 162 de 225 y el
  barrio en 191: el punto de Georef cae sobre el eje de la calle. Con esa tabla
  el owner decidió: altura redonda = cuadra, pin compartido = otra dirección,
  barrio y zona del mejor punto con o sin parcela, y la consulta al municipio
  por comando con archivo fuera del repo.
- **Fuentes nuevas** con fila de derechos, allowlist y cuota antes del primer
  pedido de la app: `georef-ar` (CC BY 4.0, `POST` por lotes de 1.000, 10 por
  día), `idecor-geoserver` (CC BY-SA 4.0, WFS por prefijo de path, 600 por
  día) y `cordoba-gobierno-abierto` (CC BY-SA AR, un KMZ exacto, 4 por día);
  un pedido por segundo a cada una. Términos leídos el 2026-11-28.
- **Dominio** (`src/modules/real-estate/domain/`): `point-in-polygon-1.0.0`,
  `declared-address-1.0.0` y `georef-direcciones-1.0.0`,
  `idecor-wfs-geojson-1.0.0` (colección truncada o columna faltante: rechazo
  por nombre; la parcela en PH de 21 dígitos se une a la de 16),
  `cordoba-barrios-kml-1.0.0` (el KMZ se abre con el lector de zip del
  `.xlsx`, `readZipXmlPart`), `location-precision-1.0.0` (con
  `address_block`), `parcel-match-1.0.0`, `zoning-resolution-1.0.0` con las
  cuatro confianzas, `buildable-envelope-1.0.0` con FOT ±0,3 y
  `listing-location-1.0.0`, que se guarda sólo cuando cambia lo que leyó. La
  nomenclatura provincial pasa a los 16 dígitos medidos.
- **Al abrir**: `refreshListingLocations` (un booleano, `TM-03`) planea un job
  `real_estate_location_refresh` por fuente bajo su lease, cuota y kill switch
  (`TM-10`); un sujeto que falló sólo vuelve con «Reintentar». La ficha suma
  «Ubicación y suelo»: precisión, barrio, parcela con su estado, zona con FOS,
  FOT, altura y plantas, y la envolvente con su sensibilidad; explicaciones en
  `InfoTip`. Revisada con cinco fichas reales a 1440 y 390 px en claro y
  oscuro: 0 desborde y 0 hallazgos de axe.
- **Comandos**: `pnpm inmuebles:locate` (en seco sin red; `--apply` corre los
  jobs) y `pnpm inmuebles:zoning-query --file … --apply`.
- **Medido en la base local** (157 avisos de `F13-02`): 1 pedido a Georef, 2
  capas, 140 parcelas; 151 con barrio, 152 zonas del mapa oficial, 26 parcelas
  `matched`, 71 de edificio, 24 candidatas por superficie, 26 pines en la calle
  y 19 pines a más de 150 m de su dirección.
- Fuera de este slice: los usos admitidos (Ord. 8133) van con `F13-08`, que
  los necesita para `parking_use_not_allowed`; el vínculo aviso → unidad →
  parcela con `F13-05`.
- `TM-05` (cada respuesta por un parser cerrado), `TM-08` (tres destinos
  acotados por host y path, `POST` sólo para Georef), `TM-10` (cuota diaria,
  ritmo y kill switch) y `TM-16` (cada escritura con su corrida).
- Evidencia: 5.318 unitarios (54 nuevos en el módulo), 3 de integración nuevos
  (rollback y reaplicación de `0061`, la guarda, y el store de punta a punta
  con la corrección de una parcela), build y revisión renderizada.

**Estado:** `done`.

## Cobertura de deuda transversal

Esta matriz evita que una amenaza o deuda visual quede mencionada sin un issue que
la cierre. La columna “primer cierre” indica el primer slice que debe implementar o
probar el control; fases posteriores pueden volver a verificarlo.

| Deuda   | Primer cierre                           | Seguimiento posterior                        | Estado actual                                                                                                                                                                                                                                                                                   |
| ------- | --------------------------------------- | -------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `TM-01` | `F1-02`                                 | `F1-07`, `F2-01`, `F5-02`, `F6-06`, `F11-02` | `done`: composición falla cerrada y el modo se resuelve en el request; el mismo build niega o sirve según su entorno                                                                                                                                                                            |
| `TM-02` | `F1-02`                                 | cada frontera, `F10-03`, `F11-02`            | `done`: DB server-only y URLs pooled/direct separadas probadas                                                                                                                                                                                                                                  |
| `TM-03` | `F6-01`, frontera de la corrida         | `F5-02`, `F10-04`                            | `done` para `refreshSectorPrices` (ADR 0030) y para `enqueueValuation` (ADR 0045): esquema cerrado, modo en el request, respuesta de códigos. `F1-07` probó las de composición                                                                                                                  |
| `TM-04` | `F1-02`                                 | `F1-07`, `F2-01`, `F10-01`                   | `done`: cache namespaced por modo; sólo `personal` construye almacenamiento, verificado sobre el artefacto servido                                                                                                                                                                              |
| `TM-05` | `F1-03`                                 | `F2-03`, `F3-03`, cada parser/modelo         | `done` de ingesta a publicación: vacío y parser roto no publican ni reemplazan                                                                                                                                                                                                                  |
| `TM-06` | `F1-04`                                 | `F2-02`, `F4-01`, `F6-05`, cada consulta     | `done` de la consulta a la valuación: dos cortes producen dos corridas distintas                                                                                                                                                                                                                |
| `TM-07` | `F1-02`                                 | `F1-07`, `F6-01`, `F7-05`                    | `done`: Drizzle parametrizado y límite de consulta verificados en PostgreSQL                                                                                                                                                                                                                    |
| `TM-08` | `F2-03`, primer provider real           | `F5-04`, `F9-01`                             | required; no hay egress aún                                                                                                                                                                                                                                                                     |
| `TM-09` | `F5-03`                                 | `F5-04`, `F5-07`, `F10-04`                   | `done` para `industry-resolution-1.0.0`: evidencia delimitada y no confiable, sin herramientas, respuesta cerrada y policy determinista                                                                                                                                                         |
| `TM-10` | `F2-05`                                 | `F5-01`, `F6-05`, `F10-05`                   | `done` para la SEC: presupuesto por corrida con reserva del peor caso, señales de la fuente, y límite diario con kill switch (ADR 0020), los tres verificados también sobre el refresh; `done` para la capa IA (`F5-01`): gasto en dólares reservado por tarea y por día, breaker y kill switch |
| `TM-11` | `F2-05`                                 | `F6-05`, `F9-01`, `F10-05`                   | `done` para el backfill y el refresh de la SEC: lease, `429`, crash y recuperación manual probados sobre los dos kinds (ADR 0015, ADR 0022); cron sigue apagado                                                                                                                                 |
| `TM-12` | `F1-01`                                 | cada UI externa, `F10-06`                    | headers base y render seguro verificados                                                                                                                                                                                                                                                        |
| `TM-13` | `F10-07`                                | cada actualización de dependencia            | baseline implementada; scans pendientes                                                                                                                                                                                                                                                         |
| `TM-14` | `F2-01`, antes del primer deploy remoto | `F6-06`, `F10-03`, `F11-02`                  | done en `F6-06`: All Deployments intercepta los hosts conocidos, Production sirve datos sólo autenticado y no quedan bypasses activos                                                                                                                                                           |
| `TM-15` | `F3-03`, nivel de rigor declarado       | cada IA/export, `F5-03`, `F6-03`             | rescopeado por ADR 0007: derechos pasan a procedencia informativa; el control ahora es el nivel de rigor declarado                                                                                                                                                                              |
| `TM-16` | `F1-03`                                 | cada operación y gate                        | `done` sobre ingesta y valuación: corridas append-only con hash, versión y error seguro                                                                                                                                                                                                         |
| `TM-17` | `F11-03`                                | `F11-04`, `F11-14`                           | `done` en `F11-03`: fuentes de cuenta `GET` fijadas por test, _Order Limit_ 0 registrado y tokens cifrados                                                                                                                                                                                      |
| `UI-01` | Fase `0B.7`                             | revisar copy al cambiar roadmap              | revisar: el copy de la home cita el orden de fases anterior al pivote                                                                                                                                                                                                                           |
| `UI-02` | `F1-07`                                 | `F6-03`, `F6-06`, `F10-06`                   | `done`: revisión renderizada automatizada en 6 proyectos con `axe-core`, teclado, reflow y movimiento reducido                                                                                                                                                                                  |
| `UI-03` | `F1-01`                                 | cada feedback stateful, `F10-06`             | `done`: estados y reduced motion conservan feedback                                                                                                                                                                                                                                             |
| `UI-04` | `F1-01`                                 | cada extracción visual, `F10-06`             | `done`: escala reusable y token de contraste registrados                                                                                                                                                                                                                                        |

### `EDU-01` — conceptos de valuación explicados donde aparecen

- Estado: `queued` (pedido del owner el 2026-10-20, durante `F4-05`). `F6-17`
  adelantó los conceptos en el lugar en `/valuacion/[ticker]` con `<details>`
  nativos. `F11-10` hizo la infraestructura (`glossary-1.0.0` y
  `GlossaryTerm`, con popover por foco o click); faltan las entradas de
  valuación, su página y el test de cobertura.
- Fase y dependencia: transversal; empieza cuando una superficie de valuación
  lea corridas reales, y se extiende con cada concepto nuevo del motor.
- Alcance incluido: un glosario versionado de los conceptos de Damodaran que
  el motor usa —WACC y sus componentes, riesgo país por operaciones,
  capitalización de arrendamientos e I+D, normalización, regla terminal,
  escenarios, probabilidad de fracaso, opciones de empleados—, cada uno con
  definición, fórmula, por qué importa y fuente; cada término de las
  superficies de valuación se enlaza a su entrada con un popover que se abre
  por foco o click, y una página de referencia los reúne. Fuera de alcance:
  contenido generado por IA en la superficie, cursos o recomendaciones.
- Contratos y controles: `UI-03` (estado accesible por foco/click, no sólo
  hover); copy en la voz de `PRODUCT.md` («precisa, sobria, explicable y
  educativa»); cada definición cita a Damodaran o a la ADR que decide la
  convención del proyecto cuando difiere.
- Criterios de aceptación verificables: ningún término técnico de
  `/valuacion/*` sin entrada; un test recorre las etiquetas de la superficie
  contra el glosario; axe y teclado sobre los popovers en el gate E2E.
- Evidencia esperada: módulo del glosario, componente de término, página de
  referencia y su revisión renderizada.

## `F11-16` — logos durables y marcas de trading

- Estado: `done`; implementación, carga local y Neon verificadas. Formato,
  lint, tipos, build, 4.289 unitarios sin red, 244 de integración y 363 E2E con
  axe aprobados (3 omitidos). Quality y E2E del [PR #134](https://github.com/smariconde/finance_portal/pull/134)
  aprobaron la implementación `52fb534`; el cierre documental conserva ese código.
- Autorización: pedido expreso del owner del 2026-11-16 antes de retomar
  `F11-13`. Excepción explícita al orden mientras `F11-09` espera la primera
  posición real. Decisión: [ADR 0077](../architecture/adr/0077-persisted-company-logos.md).
- Alcance: PNG binario, hash binario, fuente, parser y fecha en la base de
  análisis; lease y fencing para faltantes, cooldown para 404 y fallos,
  egress medido y endpoint propio con guard personal. `TickerMark` cuadrado
  redondeado en posiciones, órdenes, diario, estadísticas por ticker,
  lecciones y plan; círculos de matrices y gráficos conservados.
- Controles: `TM-01`, `TM-02`, `TM-03`, `TM-05`, `TM-08`, `TM-10`,
  `TM-12`, `TM-15`, `TM-16` y `UI-02`. El owner aceptó la persistencia
  (`owner_accepted`); no se conceden exhibición pública, export ni IA.
- Aceptación: un logo guardado funciona sin clave ni proveedor; sólo un
  proceso descarga un faltante y un escritor vencido no lo pisa; error y 404
  no son imágenes; el endpoint trabado no construye storage; la clave no llega
  al navegador y la CSP vuelve a imágenes propias; logo completo, monograma
  con el mismo contorno y ticker legible en escritorio/móvil, en ambos temas.
- Evidencia local: migración `0051_futuristic_the_fallen` aplicada; 502 de
  503 empresas del universo con PNG guardado (3.940.354 bytes). DUK devolvió
  ausencia y conserva monograma/cooldown. El contrato sintético y el loader
  tienen pruebas sin red; integración verifica binarios, concurrencia,
  fencing, cooldown y rollback/reaplicación en la base descartable.
- Revisión visual: `/plan` con dos tickers reales a 1440 y 390 px y en tema
  oscuro, logos propios de 24 px cargados, radio del 20 % y sin overflow del
  documento; capturas privadas en `.impeccable/review/company-logos-*-plan.png`.
  El detector encontró sólo el tamaño preexistente de 10 px del monograma
  decorativo, conservado como excepción acotada y registrado en `DESIGN.md`.
  Verificado además con KO real: sin clave se leen los mismos 1.496 bytes
  guardados y el contador del proveedor no aumenta.
- Operación: [runbook](../runbooks/company-logos.md), `pnpm logos:ingest`
  y variante `:neon`; dry run sin red ni escrituras. La clave restringida exige
  el origen real `LOGO_DEV_REFERER`, ya configurado en el perfil local.
- Paso remoto (autorizado por el owner el 2026-11-16): reemplazado el snapshot
  del 13/11 por `f11-16-before-0051-2026-11-16`
  (`snap-dry-sea-b7zx3g8p`, `production`, 13:46:03 UTC). `0051` aplicada y
  `pnpm db:status:neon` informa 52 de 52. Se copiaron 528 PNG locales con hashes
  verificados, sin sobrescribir imágenes existentes: 4.100.599 bytes enviados
  y ninguna nueva descarga de esos logos. La única consulta de faltante fue
  DUK, que conserva monograma. KO se leyó desde Neon sin clave: mismos 1.496
  bytes y hash. Vercel Production tiene `LOGO_DEV_REFERER` con su origen real;
  la protección de todos los despliegues sigue habilitada. `F11-13` no se inició.

## Mejora transversal — pulido visual de Trading (2026-11-16)

- Estado: `done`. El owner pidió mergearlo para verlo en Production con su
  cuenta real (la lectura en vivo de Schwab no responde desde el entorno
  local); los ajustes que pida van en otra sesión.
- Autorización: pedido expreso del owner del 2026-11-16, antes de seguir con
  otros slices. Diario y Estadísticas quedan como estaban, salvo la rutina.
- Alcance:
  - Selectores: `SectionNav` reemplaza las tres copias (diario, plan,
    matrices); `Segmented` y las pestañas de Finviz comparten
    `segment-styles.ts`; `NativeSelect` iguala el `select` nativo con `Input`.
  - `/cuenta`: liquidation value como cifra principal con su cambio desde la
    apertura; P&L del día y abierto en verde/rojo con su porcentaje; variación
    de la cotización con flecha y signo; sin la columna «Lado» (sólo se marca un
    corto o una cerrada hoy). `live-account-figures-1.0.0` con 5 unitarios.
  - Position size «Por monto»: monto y entrada → shares enteras hacia abajo;
    con stop, el riesgo contra el presupuesto por trade y cuántas permitía.
    `position-size-amount-1.0.0` con 7 unitarios. «Por riesgo» sigue igual y
    nombra el tope debajo de las shares.
  - `/diario`: sin rutina (tarjeta, marca del calendario, acciones y lectura);
    la tabla, el dominio y el store quedan, con lo guardado.
  - `/plan`: título «Plan» sin subtítulo ni «Ir al diario»; stop y target con
    selector y el nivel calculado a la vista; la compra al lado de las shares;
    «Usar» toma las shares sugeridas; watchlist con archivadas ocultas tras un
    botón, en gris, archivar/restaurar por fila; cotización con variación
    coloreada.
  - `/plan/finviz`: título «Plan»; vista Snapshot (`v=341`) por defecto,
    también para un link pegado sin `v` y para la watchlist
    (`finviz-screener-catalog-1.1.0`).
- Decisión: las ideas no se borran. Son revisiones append-only con su capital
  y sus niveles a la fecha; archivar y ocultar cubre «no las quiero ver».
- Evidencia: formato, lint, tipos, build, 4.322 unitarios y 376 E2E con axe
  (3 omitidos). Revisión renderizada en
  `pnpm dev` a 1440 y 390 px, claro y oscuro, sin overflow del documento; axe
  sin violaciones propias (las `region` de la sidebar son previas). La cuenta
  se revisó con una lectura sintética en una ruta temporal ya borrada.

## Mejora transversal — pestañas, encabezados y tabla de trades (2026-11-19)

- Estado: `done`.
- Autorización: pedido expreso del owner del 2026-11-19 (consistencia de las
  pestañas, componentes repetidos, paginación, orden y porcentajes en la tabla
  de trades). Corrección del owner durante la entrega: las rutas hermanas
  conservan el selector segmentado al lado del título.
- Alcance:
  - Pestañas: `tab-styles.ts` es la gramática subrayada del índice de
    valuación; `SectionIndex` reemplaza `ResultIndex` (valuación) y
    `BlockIndex` (`/argentina`, que pasa a subrayado con su punto de
    «nuevo»); los grupos de Finviz también, con Inicio y Fin en el teclado.
    `SectionNav` (rutas hermanas) y `Segmented` siguen en `segment-styles.ts`.
  - Encabezados: `PageHeader` gana `nav` (el selector al lado del título);
    inicio, configuración, cuenta, diario, trade, estadísticas, plan, Finviz y
    lecciones usan `PageContainer` y `PageHeader` en vez de su `h1` y su
    contenedor a mano; trade y lección pierden el «volver» que repetía el
    breadcrumb.
  - Tablas: `SortableTableHead`, `useTableSort`, `compareNullsLast` y
    `TablePagination`/`pageWindow` en `src/app/_components/data-table/`;
    reemplazan el orden copiado en empresas valuadas, la matriz de riesgo y la
    de divergencias.
  - `/diario`: la tabla de trades sale a `trades-table.tsx` con resultado en
    US$ o % (`trade-return-1.0.0`: lo realizado sobre el costo FIFO de lo que
    salió, `|netAmount − realizedPnl|` por salida, comisiones y multiplicador
    incluidos; parcial en un trade abierto; `null` con motivo sin salidas, con
    entrada anterior a la historia o base cero), orden por símbolo, resultado,
    R, entrada, salida, días y fees (lo que falta, al final), y páginas de
    10/25/50/100. El resultado va al lado del símbolo.
- Evidencia: formato, lint, tipos, build, 4.751 unitarios (10 de
  `trade-return`, 10 del orden de trades, 12 de orden y páginas) y 390 E2E con
  axe (3 omitidos). Revisión renderizada contra la base personal a 1366 y
  390 px en 13 rutas: sin overflow y sin violaciones axe; encontró y corrigió un
  `sr-only` absoluto que ensanchaba `/argentina` en el teléfono (184 px).
  Medido en los 47 trades reales: orden por retorno y «26–47 de 47».

## `F11-17` — MCP de sólo lectura del owner

- Estado: `done`. Código, local, Neon y Production verificados; el owner
  conectó Claude Code a Production el 2026-11-16.
- Autorización: [ADR 0078](../architecture/adr/0078-owner-read-only-mcp.md),
  aceptada el 2026-11-16. El owner creó el mismo día el secreto de bypass
  «MCP de Santiago».
- Alcance: `POST /mcp` (`src/app/mcp/route.ts`) sobre `createMcpHandler` de
  `@modelcontextprotocol/server` 2.4.0 exacto, sin estado. Catálogo
  `portal-mcp-tools-1.0.0`: `list_valuations`, `get_valuation`, `list_trades`
  y `get_trade`, cada una sobre el loader de su página
  (`readValuedCompaniesForRequest`, `readValuationResultForRequest`,
  `readJournal`, `readTradeEntry`), todas `readOnlyHint`. Ítem «MCP del
  owner» en el health (`servesOwnerMcp`); `ownerAssistant` en el registro,
  `owner_accepted` en las 22 fuentes, con su espejo `owner_assistant_right`
  (migración `0052`); `portal-mcp` con 500 pedidos por día y kill switch.
- Controles: `TM-01`, `TM-02`, `TM-03`, `TM-04`, `TM-07`, `TM-08`, `TM-09`,
  `TM-10`, `TM-13`, `TM-14`, `TM-15`, `TM-16`, `TM-17`.
- Decisiones del slice: el tramo 2025 sin estado del SDK responde un frame SSE
  aunque se pida JSON (Claude Code lo lee); el modo de respuesta queda el del
  SDK porque `json` avisaba en cada pedido. Una sección cuya fuente no admite
  `ownerAssistant` sale como `withheld` con el motivo, nunca vacía. El valor
  de una corrida financiera sale de `result.base`, no de `result`: la medición
  lo encontró en JPM y un test de proyección lo fija. El diario se ordena del
  trade más reciente y filtra por la sesión de Nueva York de apertura.
- Evidencia local: 36 unitarios nuevos (token, health, derechos, catálogo,
  proyecciones de valuación y diario, handler con el SDK y centinelas sobre
  las cuatro herramientas con secretos, HMAC de cuenta e IDs internos, y una base de cuota caída que da 503), 4.426
  unitarios en total sin red y 245 de integración. Contra la base personal en
  un build servido: `initialize` 402 B, `tools/list` 3.024 B, `list_valuations`
  2.033 B en 0,31 s, `get_valuation` AAPL 3.668 B en 0,44–0,54 s (valor
  151,76, P/V 2,30 y `above_bull`, como la página), JPM 2.220 B (171,10, igual
  que la página), un ticker sin corrida nombra `unresolved_ticker`,
  `list_trades` con los 47 trades 27.417 B en 0,07 s, `get_trade` 1.410 B; el
  servidor trabado responde 404, sin token 401, con `Origin` 403 y `GET` 405;
  `portal-mcp` contó 10 pedidos. Claude Code conectó con los dos `--header`
  («✔ Connected») y la entrada de prueba se borró.
- E2E: el gate suma `MCP_ACCESS_TOKEN` a sus centinelas. En el servidor
  personal `GET` da 405, sin token 401, con `Origin` 403 y con el token 503
  (su cuota vive en una base que el gate no tiene), sin centinelas en cuerpo ni
  headers; en el trabado, 404 aun con el token.
- Paso remoto (autorizado por el owner el 2026-11-16): con el único lugar
  ocupado, el owner eligió reemplazar `f11-16-before-0051-2026-11-16`; el
  snapshot `f11-17-before-0052-2026-11-16` (`snap-bold-butterfly-b7lixzix`,
  rama `production`, 2026-11-17 01:30:39 UTC, 310.222.848 bytes) quedó
  verificado antes de migrar. `0052` aplicada y `pnpm db:status:neon` informa
  53 de 53.
- Production: el owner cargó `MCP_ACCESS_TOKEN` en Vercel Production y
  conectó Claude Code (`claude mcp get portal`: «✔ Connected») contra
  `finance-portal-flame.vercel.app/mcp`. El primer intento dio el `401`
  «Protected deployment» de Vercel: los dos headers se habían guardado vacíos
  porque las variables no existían en el shell; el runbook ahora los pide con
  `read -rs`. `portal-mcp` contó 3 pedidos en Neon (2026-11-17 UTC).
- Operación: [runbook](../runbooks/owner-mcp.md).

## `F11-18` — day y swing en bolsillos separados

- Estado: `in_progress`. Código, migración de trading `0008` y pruebas locales
  listos; se cierra cuando el owner abra `/cuenta` en Production con un day
  trade real y el capital del día, la pérdida diaria y el conteo coincidan con
  lo que hizo.
- Autorización: pedido del owner del 2026-11-25, con sus decisiones en la
  [enmienda de la ADR 0076](../architecture/adr/0076-schwab-read-only-account-trading-journal.md#enmienda-del-2026-11-25-day-y-swing-en-bolsillos-separados-f11-18).
  Se abrió con `F11-05`, `F11-06`, `F11-08`, `F11-09` y `F11-10` todavía
  `in_progress`: la misma excepción explícita de la Fase 11.
- Alcance: `trading-book-1.0.0`, `trading-rules-2.0.0`,
  `position-size-risk-2.0.0`, `position-size-amount-1.1.0`,
  `pre-market-plan-1.1.0` y `accountRisk`, compartido por `/cuenta` y `/plan`;
  migración de trading `0008` (reparto y riesgo day en
  `trading_risk_settings`, `book` en `pre_market_ideas`) con su rollback.
- Controles: `TM-03` (la acción de reglas toma un schema cerrado con los dos
  campos nuevos), `TM-05` (el parser de la cuenta no cambia lo que acepta:
  sólo expone `previousSessionLongQuantity`), `UI-03`.
- Decisiones del slice: los topes de capital no tienen `warning`; la pérdida
  diaria por defecto pasa a 1,5 % (tres stops day); un `42703` de una columna
  faltante sigue sin leerse como parte atrasada (`F11-15` sólo toma `42P01`):
  `0008` se aplica en Neon antes del merge.
- Evidencia local: 4.975 unitarios sin red, 58 de integración de trading (una
  revisión `1.0.0` leída con nulos y guardada completa, el check que rechaza
  un reparto a medias y un riesgo day sobre la pérdida diaria, y el ciclo de
  rollback de `0008`, `0006` y `0005`), 393 E2E, lint, tipos, formato y build.
  El card de riesgo se miró renderizado a 1280 y 390 con datos de ejemplo: con
  el capital day agotado el planner day da 0 acciones y nombra el tope.
- 2026-11-27, operando un swing real de MELI
  ([enmienda](../architecture/adr/0076-schwab-read-only-account-trading-journal.md#enmienda-del-2026-11-27-manda-el-plan-entradas-reales-y-lecturas-con-techo)):
  `trading-book-1.1.0` (una idea swing unida hace swing al trade desde la
  entrada; decisión del owner), entrada real en la watchlist de `/plan`,
  `position-context-2.0.0` sin sector ni CEDEAR, techo de 20 s en las lecturas
  de trading tras cuatro 504 de 300 s medidos en `/plan`, el riesgo por trade
  del tipo al guardar una idea y `loading.tsx` en las nueve rutas que no lo
  tenían. Sin migración.

## `F12-01` — sesiones de Nueva York y `/calendario`

- Estado: `in_progress`. Incrementos 1 y 2 hechos; falta medir la respuesta
  real de Schwab en Production.
- Autorización: [ADR 0088](../architecture/adr/0088-market-calendar-agenda.md),
  aceptada por el owner el 2026-11-26.
- Hecho en el incremento 1:
  - `declared-market-sessions.ts` con los 29 feriados y los 5 cierres tempranos
    2026–2028 tal como los publica la NYSE (anuncio del 2025-12-23, página
    consultada el 2026-11-26).
  - `market-sessions-1.0.0`: si opera una fecha, horario regular en Nueva York
    y Buenos Aires por `Intl`, el momento del día, la próxima sesión, el próximo
    cambio de horario y la cobertura. Fuera de lo declarado una fecha es
    `undeclared`. El horario extendido depende del broker y no se declara.
  - `/calendario` al lado de Inicio: grilla mensual, «Lo que viene» a 120 días y
    procedencia. Se lee en cualquier modo porque es código.
  - `MarketStrip` («Hoy · Mañana») en Inicio, `/cuenta` y `/plan`.
- Hecho en el incremento 2 (sin medir todavía):
  - `schwab-market-hours-1.0.0`, parser cerrado de
    `/marketdata/v1/markets?markets=equity&date=`, armado desde el esquema de un
    cliente de terceros: un rechazo nombra el camino de claves, sin valores, en
    la página y en el log.
  - `session-corroboration-1.0.0`: coincide si los dos dicen cerrado o si la
    sesión regular abre y cierra en el mismo instante; si no, nombra la
    diferencia y para ese día vale Schwab. El horario extendido es el de Schwab.
  - `checkMarketHours`, Server Action sin entrada (`TM-03`): uno o dos `GET`
    (hoy y la próxima sesión), nada guardado; la marca va en la franja de
    `/calendario` y `/cuenta`, y sin Schwab configurado no aparece.
  - 14 unitarios nuevos (parser, comparación y servicio) con respuestas
    sintéticas; 5.078 en total, build y gate E2E.
- Pendiente: la primera respuesta real, medida en Production al abrir
  `/calendario`; con ella se ajusta el parser si hace falta y se cierra el
  slice. Desde el host local no se pudo medir: la
  `TRADING_SECRET_KEY` local no abre los tokens de Production, y los dos
  intentos dejaron dos eventos `refresh_failed` (`envelope_authentication`)
  en el registro de conexión de Production, sin tocar ningún token.
- Evidencia local:
  - 28 unitarios del dominio: Thanksgiving, el cierre temprano a las 15:00 de
    Buenos Aires, los domingos de cambio de 2026 y 2027, el 1 de enero de 2028
    sin feriado, Navidad 2027 observada el 24, la fecha de Nueva York a la 01:00
    de Buenos Aires y 2029 sin calendario.
  - 5.055 unitarios, lint, tipos, formato y build (`/calendario` dinámica).
  - 410 E2E con `axe`, incluido `/calendario` en los modos personal y trabado.
  - La página y la franja se miraron renderizadas a 1440 y 390, en claro y
    oscuro.

## Plantilla para nuevos issues

```md
### `ID` — resultado observable

- Estado: `queued | ready | in_progress | blocked | done`
- Fase y dependencia:
- Alcance incluido / fuera de alcance:
- Contratos y controles `TM-*` / `UI-*`:
- Criterios de aceptación verificables:
- Evidencia esperada: paths, tests, captura o ADR:
- Bloqueo y condición de salida, si aplica:
```

Agregar un issue nuevo sólo cuando el roadmap no lo cubra o un walkthrough produzca
deuda real. No usar el backlog para adelantar una fase ni convertir una idea en
capacidad disponible.

## Operación: transferencia de Neon Free (2026-11-09)

El proyecto `finance_portal` notificó el límite mensual de 5 GB de transferencia.
El MCP de Neon informó 5.026.472.450 bytes para el período noviembre de 2026;
la base tenía 155 MB de tablas sin índices y el timer local ejecutó nueve dumps
completos entre el 2 y el 9 de noviembre. No se puede atribuir la cuota entera
a esos dumps: Neon no informa egress por consulta. La compresión del archivo
ocurre después de que PostgreSQL envía los datos al cliente.

Por decisión del owner, se detuvo, deshabilitó y retiró la automatización del
backup local. La [ADR 0073](../architecture/adr/0073-neon-free-network-transfer-recovery.md)
registra la menor cobertura de recuperación aceptada: seis horas de historia
en Free y un snapshot manual, sin dump periódico. Los archivos locales ya
creados se conservan privados e inertes; no se borraron. Antes de una migración
de Production se verifica un snapshot reciente en Neon y se detiene el cambio
si ese punto de recuperación no está disponible. No se modificó la base ni el
plan de Neon.

## Mejora transversal — marco de la app (2026-11-16)

- Estado: `done`.
- Autorización: pedido expreso del owner del 2026-11-16 («el sidebar se ve medio
  raro»), con tres decisiones suyas: ubicación en el header, filas de 40 px en
  el drawer e Inicio como lanzador de las dos secciones.
- Medido antes de tocar: revisión renderizada de 12 rutas a 1440 y 390 px, claro
  y oscuro, con datos reales y las descargas al abrir bloqueadas. Sin overflow;
  axe marcaba sólo `region` (16 ítems de la sidebar fuera de un landmark). El
  inicio y la sidebar anunciaban como planificadas la ficha (`F6-25`), las
  divergencias, Argentina y la soja, ya hechas; la etiqueta «Plan» de
  «Empresas» y «Agro» chocaba con Trading → Plan, y la nota de que las empresas
  en pérdida o de alto crecimiento sólo se valúan por línea de comandos dejó de
  ser cierta con `F6-18`–`F6-21`.
- Alcance:
  - `navigation.ts`: el mapa (Inicio; «Análisis»: Valuación, Matrices,
    Argentina; «Trading»: Cuenta, Plan, Diario, Lecciones; Configuración) y
    `breadcrumbsFor`, con 9 unitarios. La sidebar y el header lo leen.
  - Sidebar: sin «Herramientas»; todo dentro de `<nav aria-label="Principal">`;
    Configuración en el pie y el modo sólo en el header; marca en texto sin el
    tile «PF» (la sigla queda, sin fondo, en la sidebar colapsada); 40 px en el
    drawer; el link de la marca cierra el drawer, que antes quedaba abierto, y
    deja lugar a su botón de cerrar.
  - Header: `PageLocation` («Trading › Plan», la página actual en
    `aria-current`, las de arriba como vínculo; en un teléfono los dos últimos
    pasos y el estado sólo como «Personal»).
  - Inicio: una card por sección con una fila por página, el formulario de
    valuación arriba de Análisis, verificación y contrato de evidencia; sin
    roadmap ni párrafos y sin leer la base ni Schwab.
  - PRODUCT.md (la conexión de sólo lectura con Schwab, las dos secciones, el
    estado real), la navegación y el shell de DESIGN.md y el brief del inicio.
- Evidencia: formato, lint, tipos, build, 4.331 unitarios y 382 E2E con axe (3
  omitidos); dos tests nuevos (la sidebar no tiene ítems deshabilitados, el
  header ubica y vuelve) y uno del inicio a las páginas de trading. Revisión
  renderizada repetida sobre 11 rutas, la 404 y el drawer: 0 violaciones axe y
  0 overflow en los cuatro cortes. En un teléfono las rutas de tres niveles
  (sector › divergencias, valuación › corrida de referencia) cortan los dos
  pasos con elipsis; el selector y el `h1` de esas páginas los nombran enteros.

## Mejora transversal — marco de Análisis (2026-11-16)

- Estado: `done`.
- Autorización: pedido del owner del 2026-11-16 tras la revisión página por
  página de Valuación, Matrices y Argentina; eligió empezar por el marco común,
  cards más prolijas y, en Argentina, la variación contra la lectura anterior
  con color. Es el primero de cuatro PRs (marco, Valuación, Matrices,
  Argentina).
- Medido antes de tocar: 9 rutas a 1440 y 390 px, claro y oscuro, con la base
  personal y las Server Actions bloqueadas. Sin violaciones axe ni overflow,
  pero tres anchos de contenedor (el título arrancaba en 288, 304 o 368 px),
  vínculos «volver» que repetían la ubicación del header, ocho estilos de
  `<details>` y dos de cada tres nombres de la SEC en mayúsculas sostenidas
  (333 de 504 en la base personal).
- Alcance:
  - `PageContainer` y `PageHeader` (`page-frame.tsx`): un solo ancho de
    `80rem` en todas las páginas —también Inicio y Trading—, título, una línea
    con su `InfoTip` y acciones a la derecha; sin «Valuación por ticker» ni
    «Matrices por sector» como vínculo. Las introducciones de `/valuacion`,
    `/sectores`, Argentina, divergencias y la corrida de referencia bajan a una
    línea; el resto queda en el `InfoTip`.
  - `Fold`: el plegable único; reemplaza los de Argentina y siete de la
    valuación.
  - `StatTile` y `ChangeIndicator` con `changeTone` (polaridad declarada por
    métrica, 5 unitarios); las tarjetas de resumen de Argentina ya lo usan.
  - `display-company-name-1.0.0`: un nombre en mayúsculas se muestra con
    mayúscula inicial, conservando siglas y sufijos (6 unitarios); el dato
    guardado no cambia. Lo leen el encabezado de la valuación y las matrices.
  - DESIGN.md: page header, stat tiles, folds y la sombra del tile suelto.

## Mejora transversal — Argentina (2026-11-16)

- Estado: `done`.
- Autorización: el mismo pedido del owner del 2026-11-16 (cuarto PR de la
  revisión de Análisis), con su decisión de mostrar en las tarjetas la
  variación contra la lectura anterior con color. Revierte para esas tarjetas
  la regla del brief «sin flechas ni colores de bien o mal».
- Alcance:
  - `summary-change-1.0.0`: la variación de cada tarjeta contra su lectura
    anterior —el mes, el año o el último día publicado antes—, en pp para tasas
    y brechas y en US$ M para el saldo; `null` con motivo (`missing_current`,
    `missing_previous`, `previous_not_adjacent`) y nunca una lectura más vieja.
    Polaridad declarada en el dominio: actividad, primario, saldo comercial y
    soja suben bien; inflación y brecha CCL/oficial bajan bien. 12 unitarios.
    `argentina-dashboard-2.4.0` suma la variación desestacionalizada del mes
    anterior.
  - Tarjetas sin «Brecha» repetida («Dólar: brecha CCL / oficial», «Soja:
    Rosario–Chicago») y el primario con fecha y texto que coinciden.
  - Índice fijo de los ocho bloques bajo el header, con el actual marcado y
    desplazable en un teléfono.
  - Barras de los gráficos en una línea: los rangos a la vista; escala,
    comparar y gobiernos/regímenes en «Opciones».
  - Rótulos de los gráficos a 12 px (eran de 9 y 10); los eventos de la soja
    que la escala no ubicaba dibujaban líneas en `NaN` y ahora se omiten.
  - Mapa de sectores sin la letra ClaNAE en el rótulo; lecturas de los bloques
    en una frase corta.
- Evidencia: formato, lint, tipos, 4.354 unitarios y build; revisión renderizada
  con la base personal y las Server Actions bloqueadas a 1440 claro y 390 oscuro:
  0 violaciones axe serias (página y popover), 0 overflow, sin `NaN` ni
  `undefined`, 54 rótulos de contexto sin superposición en Máx. Los bloques del
  BCRA (dólar, banda, inflación, reservas) se vieron vacíos: la base local no
  tiene esas series; los cubren los unitarios.

## Mejora transversal — Matrices (2026-11-16)

- Estado: `done`.
- Autorización: el mismo pedido del owner del 2026-11-16 (tercer PR de la
  revisión de Análisis).
- Medido antes de tocar: en la matriz de riesgo de Information Technology el
  gráfico arrancaba en y≈870 px de un viewport de 900, detrás de una lista de
  procedencia en prosa y de la card de calidad; en divergencias, 69 filas
  iguales de «Sin ejercicio fiscal guardado» y marcas de eje 133, 266, 1.064.
- Alcance:
  - Riesgo: encabezado, línea de estado, gráfico con su panel y tabla. La
    procedencia es una línea («Al … · Yahoo Finance, total return» con su
    `InfoTip`); la calidad, un botón que nombra qué la degrada («98/100 · 2 sin
    Sortino») con los cinco componentes en un popover; el CSV en la misma
    línea, sin oración.
  - Divergencias: procedencia y cobertura SEC en una línea cada una; horizonte,
    vista, un popover «Filtros» con su conteo y «n de m pasan» en una sola
    barra (la vista es un select nativo bajo `sm`); faltantes agrupados por
    motivo con los tickers plegados; marcas redondas y el extremo aislado
    recortado con chevron (`withoutIsolatedExtremes`, `niceAxis` con pasos
    hasta 1.000).
  - `/sectores`: una grilla de `StatTile` por sector con su cobertura.
  - `displayCompanyName` también en los nombres accesibles de los puntos.
- Evidencia: formato, lint, tipos, 4.363 unitarios (81 de las matrices), build y
  382 E2E con axe; revisión renderizada a 1440 claro y 390 oscuro con 0 axe, 0
  overflow y 0 choques de rótulos; el gráfico de riesgo arranca en 331 px (era
  ≈870). Pendiente fuera de alcance: `formatCompactAmount` escribe «1 billones».

## Mejora transversal — Valuación (2026-11-16)

- Estado: `done`.
- Autorización: el mismo pedido del owner del 2026-11-16 (segundo PR de la
  revisión de Análisis), con su decisión de listar en `/valuacion` todas las
  empresas valuadas.
- Medido antes de tocar: `/valuacion` era un formulario sobre una página vacía
  con 16 corridas guardadas; `/valuacion/AAPL` medía 7.424 px en escritorio y
  11.652 en un teléfono, con seis tiles iguales dentro de una card, un índice de
  10 vínculos que no quedaba fijo, una tabla de pares con n = 0, una columna de
  sensibilidad toda «No definido» y códigos de versión en el cuerpo; la vista
  de bancos y aseguradoras no tenía barra de rango, índice ni aviso de revisión.
- Alcance:
  - `/valuacion`: tabla «Empresas valuadas» con la última corrida de cada
    empresa (`valued-companies-1.0.0`): precio ÷ valor, valor por acción,
    cierre, estado, método y fecha, ordenable; se carga aparte y, si la base no
    responde, el formulario sigue. `listLatestInWindow` acepta `statuses` (por
    omisión, igual que antes; un test de integración nuevo).
  - Resultado: valor del modelo y precio como cifras grandes; índice fijo que
    marca la sección actual; pares insuficientes en una línea; crecimiento de
    bear, base y bull en un gráfico con sus cifras plegadas; la columna de
    sensibilidad indefinida se nombra en una línea; códigos, fuente y fórmula
    del CEDEAR, la ficha y el historial en `InfoTip`; sin corrida, tres pasos
    con íconos.
  - Bancos y aseguradoras: la misma estructura que el FCFF (línea de datos,
    aviso de revisión con los controles, índice, tiles), con la proyección y la
    auditoría plegadas.
  - Corrida de referencia: introducción y avisos de una línea.
  - `formatCompactAmount` escribe «1 billón» y «1 millón» con cualquier escala
    y signo.
- Evidencia: formato, lint, tipos, unitarios, build, 245 de integración y E2E;
  revisión renderizada a 1440 claro y 390 oscuro de `/valuacion`, AAPL, AMZN,
  JPM, MSFT y la referencia con 0 axe y 0 overflow; AAPL pasa de 2.593 a 2.083
  palabras y JPM de 897 a 644.

## Mejora transversal — logos en Análisis (2026-11-16)

- Estado: `done` ([PR #145](https://github.com/smariconde/finance_portal/pull/145)).
- Autorización: pedido del owner del 2026-11-16, antes de `F11-17`: la placa
  cuadrada con esquinas redondeadas de trading también en Análisis, y mejorar
  cómo se ven los logos en los gráficos.
- Alcance: `CompanyMark` deja el círculo; ficha, pares, tablas y detalle del
  sector usan la placa del 20 % de `TickerMark`. Los gráficos de matrices
  conservan el círculo (ahí el cuadrado es el glifo CEDEAR).
  `company-logo-fit-1.0.0` lee la opacidad de las cuatro esquinas del PNG
  propio en el navegador: una placa opaca cubre el círculo y un dibujo
  transparente queda inscripto, sin recorte; en la placa cuadrada, con margen.
  DESIGN.md y una enmienda a la ADR 0077.
- Evidencia: formato, lint, tipos, 4.390 unitarios, build, quality y E2E del
  PR; revisión renderizada a 1440 y 390 px de `/valuacion`, AAPL, KO, la
  matriz de Information Technology y `/diario` sin overflow; en la matriz, 38
  de 53 logos cubren el círculo y 15 quedan inscriptos.

## Mejora transversal — marca torii y velas (2026-11-16)

- Estado: `done`; entrega de marca y velas autorizada para PR y merge por el owner el 2026-11-17.
- Autorización: pedido del owner del 2026-11-16, después del cierre de
  `F11-17`. Aprobó el sello torii de velas, opción B, en bermellón, carbón y
  marfil, y velas de ambos sentidos rellenas como su referencia de Finviz.
- Alcance:
  - SVG geométrico propio en la sidebar expandida y colapsada; favicon ICO
    de 16/32/48 px y PNG de 180 px, derivados del mismo maestro con Sharp.
    Procedencia y prompt en `docs/design/portal-brand.md`.
  - Paleta del shell y acentos funcionales accesibles en ambos temas;
    `PRODUCT.md`, `DESIGN.md` e interface foundations actualizados.
  - Diario y Lecciones: precio y volumen con bandas X coincidentes y
    separadas, cuerpos rellenos sin la reducción adicional al 70 %, doji
    neutral, ticks legibles y dirección escrita junto al OHLC.
  - Ventana local con paso mínimo de 10 px, controles sólo si no cabe toda
    la serie, teclado y reglas de la lección sobre índices globales. Los
    paneles y zonas siguen la ventana; los indicadores conservan su cálculo
    sobre toda la historia. Sin cambiar proveedor, frecuencia o precios.
- Evidencia: formato, lint, tipos, 4.441 unitarios y build con escaneo de
  secretos aprobados; gate final con 390 E2E aprobadas y 3 omitidas. Revisión renderizada de inicio, Breakout y RSI/MACD
  a 1440 claro y 390 oscuro: 0 hallazgos axe serios/críticos, 0 overflow,
  cuerpos de 6–7 px y desalineación precio/volumen inferior a 0,001 px;
  Inicio/Fin y reglas recorren la serie. Sello revisado a 16/24/32/48/128 px
  sobre ambos fondos; colapsado a 24 px con desplazamiento de centro 0.
  Las tres URLs de marca responden 200 y el drawer abierto tiene 0 axe. Capturas locales en
  `.impeccable/review/portal-brand-*`.
- Hallazgos cerrados: contraste de los dos rótulos de grupo de la sidebar
  y ticks oscuros. Detector Impeccable: sólo el advisory de 11 px ya
  existente en `MarkBadge`, ajeno a esta modificación.
- Límite: la revisión de velas se hizo con los esquemas de Lecciones,
  sin consultar Schwab ni PostgreSQL; el Diario comparte forma, ventana y
  distribución de ejes, pero no se midió un trade real en esta sesión.
- Bloqueos: ninguno. Próximo paso: revisión visual del owner con un trade real; no se inició otra herramienta del MCP.
- Skill improvement candidate: al cambiar tokens globales, medir también los
  rótulos con opacidad sobre su fondo real. Los dos grupos de la sidebar
  quedaron en 4,14:1 aunque el color base era legible; la corrección llega a
  4,65:1. Alcance: texto de navegación con alpha. Contraejemplo: la opacidad
  que sólo atenúa una marca decorativa, sin texto ni significado exclusivo.
  Es candidato, no una modificación de las skills vendorizadas.

### Ajuste de marca para oscuro (2026-11-17)

- Estado: `done`; pedido posterior del owner: quitar el
  círculo blanco en modo oscuro.
- Misma silueta, disco carbón, remate marfil y torii bermellón. La sidebar
  sigue el tema efectivo con CSS, incluidos los overrides del owner; el
  favicon SVG sigue la preferencia del navegador. Ambos SVG se derivan del
  maestro al regenerar los assets. ICO y Apple conservan el respaldo claro.
- Evidencia: lint, tipos, build con centinelas, formato y 8 E2E de tema y
  accesibilidad del inicio aprobados. Revisión a 1440 y 390 px en claro y
  oscuro: una sola variante visible y cargada, también al forzar claro u
  oscuro contra la preferencia del sistema. SVG adaptativo servido con 200;
  capturas `portal-brand-inverse-*`, detector Impeccable vacío.

**`F13-05`, 2026-11-30 (en curso).** Sólo sobre Remax. Medido antes de
decidir: 727 avisos de venta en Production; sin fotos, pin y superficie dan
pares falsos en loteos y edificios, y la regla deja un candidato (Juan Posse 1800) y ninguna afirmación. Las fotos de la tarjeta son
`listings/<aviso>/360x200/<foto>.webp` (un subagente Haiku en Brave); el CDN
responde `403` sin User-Agent de navegador. Hecho:

- `photo-dhash-1.0.0` en el service worker (foto de 360×200, hasta cinco,
  caché por aviso, permiso sólo sobre `/listings/*` del CDN) y las huellas
  fuera del hash del contenido, en `re_listing_photo_fingerprints`
  (migración `0062`, con su rollback que se niega con decisiones del owner);
- `listing-dedup-1.0.0` (vetos y pesos, afirmación sólo con dos fotos, fotos
  repetidas en cuatro avisos descartadas), `listing-units-1.0.0` al leer y
  `re_listing_match_decisions` append-only;
- `listing-price-history-1.0.0` (días al menos, bajas, baja acumulada,
  republicaciones, dispersión, «no visto desde», estancado con 60 días y 30
  unidades);
- la ficha con «En el mercado» y «Misma casa» (`decideListingMatch`) y la
  lista con días y bajas.

Evidencia: 5.366 unitarios, 273 de integración (rollback y reaplicación de
`0062`, huellas y decisiones contra PostgreSQL como el doble), build, y
revisión renderizada en una réplica con huellas sintéticas a 1440 claro y
390 oscuro, 0 desborde y 0 hallazgos de axe. Falta: medir los umbrales con
una semana de huellas reales y la baja por ficha (qué devuelve Remax para
un aviso finalizado) antes de escribir `removed`.

**`F13-07`, 2026-11-30 (hecho).** Medido antes: 727 avisos de venta, la mitad
sin ubicar y tres días de barrido, así que el owner aceptó validar fuera de
muestra con diez grupos fijos hasta tener 90 días. `avm-comparable-1.0.0`
(ridge `λ = 1` sobre `log(USD/m²)`, barrio contraído `n/(n+30)`, banda
predictiva p25/p50/p75 de los residuos fuera de muestra, cobertura y error
mediano, «mal calibrada» a más de 10 puntos del 50 %, negativa bajo 30
unidades, ocho comparables), `listing-valuation-1.0.0` (una unidad por casa,
pesos al mayorista del BCRA del día con siete días como máximo) y
`closing-discount-1.0.0`. La ficha suma «Valor de referencia» y la lista el
percentil. Evidencia: 17 unitarios nuevos, 273 de integración (con la lectura
en bloque de ubicaciones), build y revisión renderizada sobre una copia de
los avisos de Production en una réplica con las fuentes de ubicación
apagadas, a 1440 claro y 390 oscuro: 0 desborde y 0 axe. Medido: error
mediano 22 % departamentos, 33 % casas, 47 % terrenos, 50 % locales;
cobertura 45–49 %; PH, oficinas y cocheras sin banda. Queda para cuando
haya 90 días el backtest temporal.

**`F13-11`, 2026-11-30 (hecho).** Con `F13-05` todavía midiendo umbrales y
bajas, por pedido del owner de seguir con la fase. Medido antes de fijar
reglas sobre los 727 avisos de Production: 655 unidades con banda, 164 debajo
del p25, 0 bajas y 0 republicaciones (tres días de barrido), estancado sin
decidir (`coverage_too_short`) y 188 nuevas en siete días. Hecho:

- `opportunity-ranking-1.0.0`: unidades de venta activas por percentil
  ascendente; zona contra la banda total; «menos de la mitad del p25»
  (`farBelowBand`, 18 avisos: terrenos a 3 USD/m², casas a un quinto de su
  banda, probables errores del aviso; la marca dice el hecho); USD/m² contra
  la mediana de las **otras** unidades del mismo tipo y barrio con al menos
  tres (321 de 655), nunca la ciudad; alertas con su cifra —bajas y baja
  acumulada, estancado contra el p75, nuevo bajo p25 (siete días y no el
  primer barrido), republicación—; lo nuevo y lo que bajó desde la visita;
  sin banda, el motivo por unidad (`excludedUnits` en `listing-valuation`);
- `listing-price-history-1.1.0` suma `lastPriceCutAt`;
- `surface_visits` admite `inmuebles` (migración `0063` con su rollback),
  `recordRealEstateVisit` sin entrada y `VisitRecorder`;
- `/inmuebles`: seis fichas que filtran por foco (sin decidir dicen por qué),
  filtros por tipo, barrio y rango en USD por GET (`opportunity-query`,
  tolerante: lo que no valida no filtra), lista con la franja de la banda y
  las cifras escritas al lado, tabla «Sin orden» con su motivo y las capturas
  recientes plegadas. Nunca dice «comprar» ni «barato».

Evidencia: unitarios de ranking, filtros y consulta; integración de visitas
(superficie aparte de `/argentina`, rollback y reaplicación de `0063`); lint,
tipos y build; revisión renderizada en una réplica con los avisos de
Production, las fuentes de ubicación apagadas y una visita sembrada, a 1440
claro y oscuro y 390 claro y oscuro, con foco y filtros: 0 desborde y 0
hallazgos de axe. Las alertas de baja, republicación y estancado quedan
probadas con fixtures hasta que el barrido las produzca.

**`F13-08`, 2026-11-30 (en curso, tanda 1 de 2).** Orden del owner: los
motores antes que la casa. Medido antes: **0 avisos de alquiler** (el barrido
sólo recorría la venta), 44 de 325 casas con estado conocido, 662 de 727 con
zonificación oficial y los usos admitidos (Ord. 8133) sin ingerir. Decisiones
del owner: dos tandas —vivir, flip y desarrollo ahora; renta, cocheras y la
cochera como etapa previa cuando haya 30 avisos de alquiler por tipo—, el
ICC-Cba declarado a mano con fuente y fecha, y las cocheras calculadas y
marcadas «uso sin confirmar» en vez de negadas. Hecho en la tanda 1:

- `deal-parameters-cordoba-1.0.0`: `transaction-costs-cordoba-1.0.0`,
  `declared-icc-cordoba-1.0.0` (octubre de 2026, $1.066.368,8/m² ≈ USD 694),
  `remodel-scope-1.0.0` (0,45× / 0,75× / 1× ICC, obra nueva 1,4×),
  demolición, desarrollo y flip, cada uno con su fuente o como supuesto con
  lo consultado;
- `deal-livein-1.0.0`, `deal-flip-1.0.0` y `deal-develop-1.0.0`, calculados
  al leer con el hash de sus entradas y su sensibilidad; lo que falta, por
  código (`finished_band_unavailable`, `no_location`, `zoning_unknown`…);
- `predictBand` en `avm-comparable` (modelo entero y cuantiles de residuos)
  para el departamento a estrenar del barrio de un lote;
- la ficha suma «Casos» con los parámetros y sus fuentes plegados, y avisa
  cuando el precio pide menos de la mitad del p25;
- la extensión barre también los alquileres de Capital (medidos en el
  navegador: 136 avisos, **sólo 2 cocheras**).

Medido con los primeros números y decidido por el owner: el contrafactual del
AVM con estado «bueno» daba 2,57× en casas, así que terminada es el **p75 de
la propia banda** (`finished-value-1.0.0`); y el desarrollo le dejaba al lote
el 26 % del valor de venta contra el 16 % del mercado, así que suma **15 % de
costos blandos** (queda 17,7 %). Con eso, sobre Production: vivir 532
calculados, flip con margen mediano −30 % (p90 +2 %), desarrollo 370
calculados con oferta máxima mediana de 1,01× el precio pedido.

Evidencia: unitarios de los tres casos con cuentas a mano, de `predictBand` y
de la conversión del ICC; lint, tipos y build; revisión renderizada en una
réplica con los avisos de Production y el mayorista del BCRA, tres avisos
(casa a reciclar, terreno, departamento) a 1440 y 390 px en claro y oscuro: 0
desborde y 0 axe. Falta la tanda 2: renta y cocheras con su banda de
alquiler. Remax tiene 2 cocheras en alquiler en Capital: la banda de
cocheras va a necesitar otros portales (`F13-04`) o alquileres declarados
por el owner.

**`F13-08`, resumen de casos, 2026-11-30 (pedido del owner).** Para no
abrir aviso por aviso, `/inmuebles/casos` es ruta hermana de las
oportunidades («Oportunidades · Casos» al lado del título) con un selector
Vivir · Flip · Desarrollo. `deals-summary-1.0.0` ordena cada caso por su
cifra —vivir por la diferencia sobre comprarla terminada, flip por el margen
anual, desarrollo por la oferta máxima sobre el precio pedido—, cuenta lo que
da a favor y lo que no se calculó por motivo, y deja afuera (contados, con
«Mostrar») los avisos que piden menos de la mitad del p25. Una fila por
unidad activa en venta; la incidencia de los lotes se calcula una vez para
todo el mercado (`lotIncidences`). Medido en Production: 727 avisos en 147
ms; vivir 520 calculados y 105 a favor, flip 47 con ganancia, desarrollo 370
y 187 con oferta ≥ precio. Lo que el orden deja a la vista para el owner: en
desarrollo encabezan lotes periurbanos de 15.000 a 92.000 m², donde el FOT
sobre todo el terreno da miles de m² construibles que el mercado no absorbe,
y en vivir casas con mucho terreno, porque la banda de las casas mide la
superficie total. Revisión renderizada en réplica, cuatro vistas a 1440 y
390 px en claro y oscuro: 0 desborde y 0 axe.

**`F13-14`, 2026-11-30 (hecho).** Pedido del owner: que el análisis sea
relativo al barrio y a los barrios parecidos, y no deje nada afuera. Medido
antes y después sobre los 727 avisos de Production, con el error mediano
fuera de muestra de la banda:

| Cambio                                             | Departamentos | Casas  | Terrenos | Locales |
| -------------------------------------------------- | ------------- | ------ | -------- | ------- |
| `1.0.0`: barrio hacia la ciudad, casas al m² total | 21,3 %        | 33,3 % | 46,7 %   | 50,1 %  |
| Barrio hacia sus vecinos                           | 20,2 %        | 31,7 % | 46,1 %   | 52,7 %  |
| Casas al m² cubierto con el terreno como atributo  | —             | 30,8 % | —        | —       |
| `1.1.0`: cada segmento elige la que menos erró     | 20,2 %        | 30,8 % | 46,1 %   | 50,1 %  |

- `barrio-adjacency-1.0.0`: dos barrios se tocan si un vértice de uno queda a
  30 m o menos del otro (la capa deja calles entre polígonos); 446 de 452
  barrios con vecinos, mediana 5, ~200 ms por release, en memoria por
  release.
- `avm-comparable-1.1.0`: el efecto de un barrio se contrae hacia la media de
  los que lo tocan, y esa hacia la ciudad con su propio `n`; un barrio sin
  avisos toma el de sus vecinos. Cada segmento ajusta las dos variantes y se
  queda con la de menor error (`barrioPrior`): los locales eligen la ciudad.
  Casas y PH miden el m² cubierto: una casa con mucho terreno dejaba de
  parecer una mansión terminada.
- `opportunity-ranking-1.1.0`: con menos de tres pares en el barrio compara
  con la zona y lo dice; la comparación pasa de 321 a 555 de 655 avisos.
- La incidencia del desarrollo compara con la zona del mismo modo: de 146 a
  333 de 354.
- `deal-develop-1.1.0`: `lot_too_large` arriba de 2.500 m² de terreno. Hasta
  ese tamaño la oferta máxima mediana es 0,97–1,54× lo que piden; arriba
  salta a 16× y más (9 lotes periurbanos de hasta 92.000 m²). La mayor
  oferta sobre precio pasa de 89× a 8,5×.

Evidencia: unitarios de vecindad, contracción, elección por error, zona y
loteo; lint, tipos y build; revisión renderizada en réplica.

**`F13-09`, 2026-12-01 (hecho).** Registro de negociación y palancas con su
cifra (ADR 0089 Decisión 9 y su enmienda del 2026-12-01). Medido antes en
Production, sobre 638 unidades de venta activas con banda (sin las de «menos
de la mitad del p25»):

| Qué                                         | Resultado                                |
| ------------------------------------------- | ---------------------------------------- |
| Pide en el p25 o debajo                     | 149 (23 %): el rango literal se invertía |
| Pide entre p25 y p50 / arriba del p50       | 163 / 326                                |
| Con bajas, republicaciones o dispersión     | 0 / 0 / 0 (tres días de barrido)         |
| Máximo del flip debajo del p25              | 501 de 522 (mediana 50 % del precio)     |
| Máximo de vivir debajo del p25              | 423 de 522 (mediana 65 %)                |
| Oferta máxima del desarrollo debajo del p25 | 98 de 329 (mediana 107 %)                |

Decisiones del owner con esa tabla:

- `negotiation-leverage-1.0.0`: el rango va de `min(p25, precio × 0,90)` a
  `min(p50, precio)`; un aviso que pide en el p25 o debajo va del 90 % al
  100 % de lo que pide, marcado. La baja ya observada es una palanca y no se
  resta.
- La retirada es `min(p50, precio, máximo del caso elegido)`. Un caso debajo
  del inicio del rango se marca «el caso no cierra en el rango» con la
  diferencia en dólares, sin mover el rango; sin caso elegido es
  `min(p50, precio)` y lo dice.
- Vivir y flip publican su precio de compra máximo (`maxPurchaseUsd`: el que
  iguala comprarla terminada y el que deja ganancia cero); desarrollo usa su
  oferta máxima. Sus versiones no cambian: el campo se suma al resultado y el
  hash es de las entradas.
- `negotiation-log-1.0.0` en `re_negotiation` (migración `0064`, rollback que
  se niega con entradas): append-only por aviso, tres clases con su check
  —caso congelado (versión, hash de entradas, máximo y lo que pedía), oferta o
  contraoferta (parte, monto canónico, USD o ARS, fecha, condiciones en texto
  plano de hasta 280) y estado (abierta, aceptada, rechazada, me retiré)—.
  El caso se lee congelado; si sus entradas cambiaron, la ficha muestra la
  cifra de hoy al lado. Una oferta en pesos se lee en dólares al mayorista
  del BCRA de su fecha (siete días como máximo), nombrado.
- `recordNegotiationEntry`: esquema cerrado por clase; el caso viaja como
  código y su cifra la calcula el servidor; una fecha posterior a hoy en
  Buenos Aires se niega. No abre red y no contacta a nadie.

La ficha suma «Negociación»: rango, retirada y lo que pide; marcas; una barra
con el rango, la retirada y las últimas oferta y contraoferta (`aria-hidden`,
las cifras están en las tarjetas y la tabla); el caso elegido con el máximo de
cada uno; las palancas; las ofertas y el formulario.

Arreglado de paso (previo, de `F13-08`): un lote con altura y sin FOT
publicado dejaba la sensibilidad del desarrollo vacía y la ficha entera caía
(`sensitivity[0].cells`); ahora la tabla no se dibuja.

Evidencia: unitarios de rango, retirada, caso congelado y movido, palancas
nulas, esquema y lectura de montos; integración PostgreSQL de orden,
concurrencia, checks y rollback de `0064`; lint, tipos y build; revisión en
réplica con los avisos de Production —caso elegido, oferta, contraoferta y
estado guardados— a 1440 y 390 px en claro y oscuro: 0 desborde y 0 axe.

**`F13-15`, 2026-12-01 (hecho).** Revisión crítica de la fase pedida por el
owner, medida sobre los 908 avisos de Production en sólo lectura: la lista
ordenaba barrios baratos (casas debajo del p25 por quinto de barrio, sin el
propio aviso: 31/19/11/3/0 %), 13 de los 15 primeros pedían menos de la mitad
del p25, vivir y flip ordenaban igual que el percentil (correlación de rangos
0,86) y desarrollo vendía departamentos nuevos a ~1.700 USD/m² en barrios sin
departamentos. El owner pidió arreglar el motor (este slice) y dejar el resto
como slices antes de partes nuevas (`F13-16`, `F13-17`, y `F13-18` por la
foto). Hecho:

- `land-value-index-1.0.0` sobre `idecor:valor_tierra_urbana_2025` (370.777
  parcelas en Capital, medido: 2 a 29 parcelas por caja de ~66 m, 4–7 KB, ~1 s
  por pedido), como paso «Valor de la tierra (IDECOR)» del refresco al abrir
  `/inmuebles`, después de las parcelas y dentro del mismo tope de puntos;
  `re_point_land_value_lookups` (migración `0066` con su rollback);
- `avm-comparable-1.2.0`: el valor de la tierra como atributo, `k` elegido
  por error fuera de muestra y el sesgo por tercil de la tierra («sesgada por
  ubicación» en la ficha); `listing-valuation-1.1.0` lo lleva a cada unidad;
- `deal-develop-1.2.0`: `no_apartment_market` con menos de tres
  departamentos en venta en el barrio y su zona, departamento tipo con la
  tierra del lote, incidencia `null` sin superficie construible;
- `opportunity-ranking-1.2.0`: los precios a revisar fuera de la lista y de
  los conteos salvo «Mostrar precios a revisar» (`revisar=1`), como en los
  casos.

| Medido en Production (en memoria)                   | Antes                | Después                 |
| --------------------------------------------------- | -------------------- | ----------------------- |
| Error mediano casas / deptos / terrenos             | 31,4 / 22,7 / 49,1 % | 23,3 / 20,6 / 38,3 %    |
| Casas debajo del p25 por quinto de barrio           | 31/19/11/3/0 %       | 22/22/24/16/11 %        |
| Debajo del p25 por tercil de tierra, casas / deptos | —                    | 28/29/24 % / 27/24/27 % |
| Departamento nuevo en desarrollo, USD/m²            | 1.484–1.833          | 900–2.448               |
| Lotes sin mercado de departamentos                  | —                    | 299                     |
| Valuación de todo el mercado                        | ~100 ms              | ~400 ms                 |

La medición usó el valor de la tierra de la parcela de cada aviso para 581
puntos; en Production se completa por caja al abrir `/inmuebles` (unos 900
pedidos, dos días del tope de IDECOR). La capa de alquiler por parcela
(`alquileres_parcela_urbano_2026`) existe y queda medida para la tanda 2 de
`F13-08`; su unidad se confirma antes de usarla.

Evidencia: unitarios del índice, del parser de IDECOR, de la elección de `k`,
del sesgo, del caso sin mercado y del punto pendiente; integración PostgreSQL
de la consulta (revisión sólo si cambia, sólo la capa declarada, checks) y
rollback y reaplicación de `0066`; formato, lint, tipos y build.

**Orden revisado, 2026-12-01.** El owner: antes de desarrollar partes nuevas,
`F13-16` (fechas y barrido dirigido) → `F13-17` (tesis y «Hoy») → después
`F13-12`, la tanda 2 de `F13-08` y `F13-04`. `F13-18` (foto) espera su
decisión.

**`F13-16`, 2026-12-01 (hecho el 2026-12-02).** Medido antes de decidir:

| Pregunta                                  | Medido                                                                                                                                         |
| ----------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| ¿Remax publica una fecha?                 | No: ni la tarjeta (38 claves) ni la ficha (56)                                                                                                 |
| ¿El `id` numérico ordena el alta?         | Sí: baja estrictamente con «más recientes»; 701832 arriba el 27/11, 705061 el 1/12 (~800 por día, nacional)                                    |
| ¿Hay anclas viejas para el número?        | No: Wayback 2021–22 trae uuid sin número, desde 2024 sin estado; ningún uuid archivado está en Production                                      |
| ¿Por qué no hay alquileres en Production? | La extensión cargada es de las 15:43 del 30/11; la búsqueda de alquiler entró a las 19:11. Guardar una búsqueda además apagaba las del adapter |
| ¿Hasta qué página rota?                   | Hasta la 60; la venta de Capital tiene 62 (1.469 avisos)                                                                                       |

Hecho:

- `remax-ng-state-1.1.0` lee el `id` de la tarjeta como `portalSequence`
  (opcional, fuera de los hechos y del hash; el contrato sigue en
  `listing-capture-1.0.0`) y el `totalPages` del listado;
  `re_listings.portal_sequence` (migración `0067` con rollback) se escribe una
  vez;
- `listing-age-1.0.0`: alta no después de / después de, con cotas de lo
  guardado y anclas declaradas vacías; `listing-price-history-1.2.0`
  (`listedSince`, `daysListedAtMost`) y `opportunity-ranking-1.3.0`: «nuevo»
  pide el alta acotada a siete días; los días se leen «≥ N», «N» o «N–M»;
- `listing-sweep-1.1.0`: las búsquedas del adapter siempre, más las del owner;
  la rotación hasta la última página según `totalPages`;
- `listing-sweep-directives-1.0.0`: `GET /api/inmuebles/barrido` con las
  puertas de la captura devuelve hasta 10 fichas —cartera activa, después
  candidatos del ranking sin ficha— que la extensión visita después de los
  seguidos; sin respuesta, barre como antes.

Falta para cerrarlo: desplegar (servidor y `0067` antes que la extensión),
que el owner recompile y recargue la extensión, y medir un día de barrido:
alquileres capturados, avisos con número, cuántos «nuevo» quedan con la regla
nueva y cuántas fichas pidió el portal. Las búsquedas por tesis entran con
`F13-17`.

Evidencia: unitarios de las cotas del alta, del historial, del ranking, del
plan del barrido (rotación, búsquedas, pedidos), del cliente y del endpoint;
corpus del adapter regenerado (sólo cambian `portalSequence` y
`searchPages`); integración PostgreSQL del número escrito una vez y del
rollback y la reaplicación de `0067`; E2E de las puertas en personal y
trabado.

**`F13-16`, cierre del 2026-12-02.** El owner recompiló y recargó la
extensión; el barrido de ese día, medido en Production:

| Qué                                               | Medido                                                                                    |
| ------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| Alquileres capturados                             | 21 (antes 0)                                                                              |
| Avisos nuevos / con número                        | 203 nuevos; 221 con `portalSequence` (191 de 197 ventas y 21 de 21 alquileres del día)    |
| «Nuevo» con la regla nueva                        | 198 de 1.084 unidades con alta acotada a siete días (antes las 1.084); 47 nuevas bajo p25 |
| Pedidos del portal (`GET /api/inmuebles/barrido`) | 1 pedido, **403**                                                                         |

El 403 es un defecto de `F13-16`: Chrome no manda `Origin` en un `GET` del
service worker de la extensión (sí en el `POST` de la captura), y la puerta lo
exigía. Se arregla en `F13-17` del lado del servidor —un `Origin` ausente pasa
sólo en ese `GET`, uno ajeno sigue en 403 y el bearer sigue obligatorio— sin
recompilar la extensión; los pedidos servidos se miden con el primer barrido
después del despliegue, como parte del cierre de `F13-17`.

**`F13-17`, 2026-12-02 (hecho el 2026-12-03).** Medido antes de decidir, sobre los
1.111 avisos de Production en memoria:

| Escenario (casas y PH, toda la ciudad) | Vivir: pasan / casi (≤15 %) | Flip    | Desarrollo |
| -------------------------------------- | --------------------------- | ------- | ---------- |
| Terminada p25, obra +25 % (pedido)     | 4 / 2                       | 3 / 0   | 0 / 1      |
| Terminada p50, obra +25 % (elegido)    | 16 / 5                      | 8 / 6   | 8 / 4      |
| Terminada p75, obra +25 %              | 35 / 19                     | 21 / 9  | 24 / 4     |
| Terminada p75, obra al costo (hoy)     | 60 / 29                     | 31 / 20 | 70 / 11    |

Con la terminada al p25 de su propia banda la baja mediana necesaria era 112 %
(vivir) y 121 % (flip): el caso de `F13-08` vende la casa terminada al p75, y
al p25 vale menos que la misma casa sin obra. El owner eligió p50 con obra
+25 % con la tabla. La primera tesis (Juniors, General Paz y Rogelio Martínez)
tenía 2 casas y ningún PH ubicados en esos barrios; el owner pidió sumar las
búsquedas de cada tesis al barrido, y medido en Remax no sirve: su búsqueda por
barrio filtra por un id de ubicación (`locations=in:::2693@juniors::`), Juniors
solo devuelve 0 avisos y Capital + Juniors 1.468, lo mismo que Capital, porque
Remax etiqueta casi todo como «Córdoba, Capital». Lo que amplía la cobertura es
la rotación completa de Capital de `F13-16` (1.468 en venta); las búsquedas
por tesis quedan fuera.

Hecho:

- `deal-stress-1.0.0`: seis escenarios (terminada o departamento nuevo al
  p25/p50/p75 por obra al costo o +25 %), el precio máximo de compra de cada
  uno, pasa si cierra en el estricto (p50, +25 %), la baja necesaria y cuántos
  cierran; se calcula al leer y no entra en el contexto de los casos, así
  ningún hash congelado de una negociación se mueve. `developResidual` sale de
  `deal-develop` sin cambiar su resultado;
- `real-estate-thesis-1.0.0` en `re_theses` (migración `0068` con rollback que
  se niega con tesis o motivos guardados), append-only por tesis, editada en
  la página (`saveThesis`, esquema cerrado, barrios de la capa municipal);
- `listing-portfolio-1.1.0`: descartar con motivo (`discard_reason`); el
  precio del descarte es el de la última revisión antes, y la casa vuelve sólo
  si baja en la misma moneda;
- `listing-confidence-1.0.0`: ubicación precisa, estado publicado, ficha vista,
  dos fotos con huella y superficies coherentes, como hechos;
- `thesis-today-1.0.0` y `/inmuebles/hoy`: cambios en lo que sigo, y por tesis
  pasa / casi pasa con la baja, conteos, la grilla de seis escenarios, la
  confianza y Seguir · Descartar (motivo) · Visitar en la fila;
- la cola «verificar» entra en `listing-sweep-directives` después de la
  cartera y antes del ranking, con el motivo que la extensión cargada ya
  conoce.

Falta para cerrarlo: desplegar con `0068` en Neon, que el owner cree su tesis
en «Hoy» y medir el primer barrido con pedidos servidos.

Evidencia: unitarios del estrés (el p75 al costo reproduce el máximo de vivir y
de flip y el p50 la oferta de desarrollo), de la tesis, la confianza, «Hoy»,
el descarte, los pedidos y el `GET` sin `Origin`; integración PostgreSQL del
store de tesis (revisión sólo si cambia, concurrencia, checks), del motivo del
descarte y del rollback y la reaplicación de `0068`; revisión renderizada en
una rama descartable de Neon con los datos de Production (creada y borrada en
la sesión): 0 axe y 0 desborde a 1440 y 390 px en claro y oscuro, seguir y
descartar con motivo guardados y reflejados.

Cierre, 2026-12-03: desplegado con `0068` en Neon, el owner creó su tesis el
2026-12-02 y el barrido de hoy pidió sus fichas: `GET /api/inmuebles/barrido`
respondió 200 (el del 2026-12-02 había sido 403 por el `Origin`), seguido de
25 `POST` de captura con 200 entre las 13 y las 14 UTC (logs de requests de
Vercel); 18 revisiones de ficha ese día contra 15 los dos anteriores, y
`inmuebles-captura` en 26 de 300.

**Mejor uso y vista de decisión, cargados el 2026-12-02.** El owner preguntó
por qué las otras tesis —cochera sobre una casa a derribar, flip, desarrollo de
departamentos en un PH, «el negocio que se ocurra»— no entran en las
oportunidades «de acuerdo a la ordenanza, las posibilidades de la propiedad y
siempre teniendo en cuenta qué es lo que se compra (un departamento no se puede
desarrollar)». Hoy cada caso decide si aplica por el tipo de aviso, la
zonificación sólo da la envolvente (Ord. 8256, no los usos de la 8133), el
desarrollo se calcula también para un PH —una unidad que no se demuele sin las
otras— y Oportunidades ordena sólo por percentil. Quedan como slices, en este
orden: `F13-19` (qué se compra) → `F13-20` (mejor uso) → `F13-21` (vista de
decisión) → `F13-22` (ampliar sin demoler) → `F13-23` (usos 8133) → `F13-24`
(cochera) → `F13-25` (subdividir); alquilar sigue en la tanda 2 de `F13-08`.
Regla del owner para todos: el sistema decide lo más posible y la pantalla
muestra de un vistazo si es negocio —veredicto, mejor uso, margen, un gráfico
chico, color con ícono—, sin párrafos; los datos del cálculo van plegados o en
la ficha.

**`F13-19`, 2026-12-03 (hecho).** Lo arrancó el owner en paralelo con
`F13-17`, que sigue `in_progress` esperando el barrido con pedidos servidos
(excepción explícita, como `F11-06`). Medido antes en una rama descartable de
Neon con los datos de Production (creada y borrada en la sesión): IDECOR
publica el régimen en el `Estado` de la parcela (`EDIFICADO PH` 182 puntos,
`EDIFICADO NoPH` 416, `BALDIO` 46); de 288 desarrollos calculados, 30 eran PH
(2 con la parcela afirmada `NoPH`), 4 casas y terrenos tenían la parcela
afirmada PH y 13 casas caían sobre una parcela PH sin afirmar. El owner
decidió con la tabla: un PH sin parcela afirmada es una unidad, y una casa o
terreno sin parcela afirmada es la parcela entera por su tipo.

Hecho:

- `purchased-object-1.0.0` (`purchased-object.ts`): parcela entera, unidad en
  PH, cochera o desconocido, con su base (`idecor_parcel` con nomenclatura y
  estado, o `listing_type`); sólo una parcela afirmada contradice al tipo;
  oficina y local fuera de un edificio PH son `unknown` (`unit_or_parcel`);
- `deal-develop-1.3.0`: desarrollar pide la parcela entera y nombra
  `horizontal_property_unit`; `purchasedObject` entra en el contexto de los
  casos pero no en su hash, así vivir y remodelar no mueven ninguno;
- la ficha muestra «Qué se compra» en «Dónde» (insignia con ícono y la base en
  una línea); casos y la ficha nombran la unidad en PH.

Medido después, sobre la misma rama: 288 → 256 desarrollos (PH 30 → 2, casas
225 → 222, terrenos 33 → 32).

Evidencia: unitarios de la regla (cada tipo con y sin parcela afirmada, estado
que no dice el régimen) y del desarrollo (unidad nombrada, hash de vivir
igual); suite completa 5.555 verde; revisión renderizada de la ficha contra la
rama con tres avisos (casa sobre PH afirmado, PH `NoPH` afirmado, PH sobre PH):
0 axe y 0 desborde a 1440 y 390 px en claro y oscuro. La revisión disparó la
ubicación al abrir sobre la rama (pedidos reales a Georef e IDECOR) hasta que
se paró el servidor.

Siguiente: `F13-20` (mejor uso), después de cerrar `F13-17`.

**`F13-20`, 2026-12-03 (hecho).** Medido antes en memoria sobre Production
(1.179 unidades activas en venta con banda): con vivir adentro, vivir gana
858 y flip 0 —vivir siempre deja más que flip, porque comparte valor terminado
y obra pero no vende—; sin vivir, flip 847 y desarrollo 100 (64 casas donde
desarrollar deja más que reciclar). Ordenar por margen deja 10 de los 50
primeros por percentil. El owner decidió con la tabla: el mejor uso son los
negocios (flip y desarrollo), y lo que no tiene ninguno va al final, por
percentil.

Hecho:

- `best-use-1.0.0` (`best-use.ts`): margen `(máximo estricto − precio) /
precio` sobre `deal-stress-1.0.0`, el mejor y el segundo, cada negocio
  descartado con un código; `stressesOf`, `bestUseOfDeals` y `readBestUses`
  en `listing-deals`;
- `opportunity-ranking-1.4.0`: orden por ese margen, después por percentil;
  foco «Pasan» (`best_use_passes`) y su conteo;
- `real-estate-thesis-1.1.0`: una tesis puede pedir `best_use` (migración
  `0069` con rollback que se niega con una tesis así); «Hoy» dice qué negocio
  es en cada fila;
- `BestUseVerdict`: veredicto con ícono y color (pasa, casi hasta 15 %, no,
  sin negocio), el negocio y su margen, el segundo o el motivo en una línea,
  en Oportunidades y arriba de «Casos» en la ficha.

Evidencia: unitarios del mejor uso (orden, empate, PH, terreno, sin banda, sin
negocio, vivir afuera), del orden 1.4.0, de la tesis y del margen escrito;
suite completa verde; integración PostgreSQL de `0069` (guardar, rollback que
se niega, revertir y reaplicar); revisión renderizada contra una rama
descartable de Neon con Production y las fuentes de ubicación apagadas en la
rama (creada y borrada en la sesión): `/inmuebles`, el foco «Pasan», «Hoy» con
una tesis de mejor uso y una ficha, 0 axe, 0 desborde y 0 errores a 1440 claro
y 390 oscuro. Arriba quedan desarrollos con +248 % y +211 %: casas de lote
grande a un precio cercano al de la casa, que `F13-21` debe dejar leer de un
vistazo.

Siguiente: `F13-21` (vista de decisión).

**`F13-21`, 2026-12-07 (hecho).** La vista de decisión:

- `best-use-verdict.ts`: pasa, casi (hasta 15 %), no o sin negocio; los cuatro
  son focos de la URL y conteos de la lista;
- `VerdictCard`: una tarjeta por casa con el veredicto (ícono, color y
  palabra), «Margen 6 %» o «Bajar 10 %», el mejor uso y un medidor desde cero
  de lo que pide contra hasta dónde cierra; sin negocio, el motivo y la banda.
  Un precio lejos de la banda dice «Revisar precio» en lugar de «Pasa»;
- Oportunidades abre sólo con lo que pasa y casi pasa (8 de 1.225 en la
  réplica) y, si no hay, con las seis más cercanas; filtros, avisos sin
  referencia y capturas quedan plegados;
- «Hoy» usa la misma tarjeta con sus acciones; si nada pasa muestra las tres
  más cercanas (`thesis-today-1.1.0`), que no se le piden al barrido;
- la ficha abre con el veredicto y los seis escenarios, y pliega precio,
  cuentas, negociación, lugar e historial con la cifra que resume cada uno.

Evidencia: unitarios del veredicto, del medidor, de los focos y de los textos;
revisión renderizada sobre la réplica local con las fuentes de ubicación
apagadas: Oportunidades (con los focos «No» y «Sin negocio»), «Hoy» y dos
fichas con todo abierto, 0 axe y 0 desborde a 1440 claro y 390 oscuro. Sin
migración; ningún hash se mueve.

Siguiente: `F13-22` (ampliar sin demoler).

**`F13-22`, 2026-12-07 (hecho).** Ampliar sin demoler, medido antes y decidido
por el owner con la tabla
([enmienda de la ADR 0089](../architecture/adr/0089-real-estate-intelligence-cordoba.md#enmienda-del-2026-12-07-ampliar-sin-demoler-f13-22)):

- `deal-expand-1.0.0` (`deal-expand.ts`): unidades de 60 m² en el patio, planta
  baja y un piso; la casa se vende como está; sin caso si las unidades no dejan
  en el estricto;
- entra en `best-use-1.1.0`, `deal-stress-2.1.0`, `deals-summary-1.1.0`, las
  tesis y la negociación (migración `0074`, con rollback que se niega si hay
  una tesis o negociación así);
- la tarjeta lo nombra «Ampliar», la ficha suma su cuenta plegada y
  `/inmuebles/casos` su pestaña.

Evidencia: unitarios del lugar en el patio, la cuenta a mano, cada hueco y el
estrés; suite completa (5.650), integración de `0074` y E2E verdes; revisión
renderizada sobre la réplica local de Oportunidades, Casos, «Hoy» y tres fichas
con todo abierto, 0 axe y 0 desborde a 1440 claro y 390 oscuro. Medido: 11 casas
con el caso; pasan 2 y casi 4.

Alquilar las unidades espera la banda de alquiler (tanda 2 de `F13-08`).

Siguiente: `F13-23` (usos admitidos de la Ord. 8133).

**`F13-23`, 2026-12-07 (hecho).** Se midió primero y cambió el alcance
([enmienda de la ADR 0089](../architecture/adr/0089-real-estate-intelligence-cordoba.md#enmienda-del-2026-12-07-cuántas-viviendas-admite-cada-zona-f13-23)):
la Ord. 8133 no regula vivienda ni estacionamiento, y el límite que faltaba es
el de la 8256.

- `unit-density-cordoba-1.0.0` (`declared-unit-density.ts`): cuántas viviendas
  admite el lote, transcripto con su fuente y fecha; lo no leído se nombra;
- `deal-develop-1.4.0`, `deal-expand-1.1.0` y `deal-stress-2.2.0` lo respetan;
  una zona industrial o rural es `housing_not_admitted`;
- la ficha suma «Viviendas» a la envolvente. Sin migración ni red nueva.

Evidencia: unitarios del tope, los dos casos y sus hashes. Medido sobre la
réplica: recorta 191 de 308 desarrollos; el único que casi pasaba ya no, y
ampliar queda en 2 que pasan y 2 casi (eran 4).

La regla de playas (Ord. 12625) quedó leída en la enmienda para `F13-24`.

Siguiente: `F13-24` (cochera o playa).

**`F13-24`, 2026-12-07 (hecho).** Playa de cocheras, medida antes y decidida por
el owner con la tabla
([enmienda de la ADR 0089](../architecture/adr/0089-real-estate-intelligence-cordoba.md#enmienda-del-2026-12-07-playa-de-cocheras-f13-24)):

- `deal-parking-1.0.0` (`deal-parking.ts`): el lote se alquila por plaza, a
  $100.000 declarados hasta juntar 30 avisos; descubierta, con techo en el
  Centro; sólo con tres cocheras en venta en la zona y diez plazas;
- entra en `best-use-1.2.0`, `deal-stress-2.3.0`, `deals-summary-1.2.0`, las
  tesis y la negociación (migración `0075`, con rollback que se niega si hay una
  tesis o negociación así);
- la tarjeta lo nombra «Cochera», la ficha suma su cuenta plegada y
  `/inmuebles/casos` su pestaña.

Evidencia: unitarios de la cuenta a mano, cada hueco, el alquiler y el estrés;
integración de `0075`. Medido sobre la réplica: 73 lotes con el caso, rinde 4,7 %
la mediana, pasa 1.

Siguiente: `F13-25` (subdividir).

**`F13-25`, 2026-12-07 (medido y diferido).** El owner decidió con la tabla no
construirlo
([enmienda de la ADR 0089](../architecture/adr/0089-real-estate-intelligence-cordoba.md#enmienda-del-2026-12-07-subdividir-no-se-construye-f13-25)):
de 767 casas, PH y terrenos en venta, 4 tienen parcela confirmada, superficie y
frente para dos lotes o más, y pasa 1, con 5 % de margen. Se retoma si el mercado
capturado crece. Sin código.

Siguiente: `F13-12` (casa para vivir). `F13-26` espera su semana de barrido.

**`F13-12`, 2026-12-08 (hecho).** La casa para vivir
([enmienda de la ADR 0089](../architecture/adr/0089-real-estate-intelligence-cordoba.md#enmienda-del-2026-12-08-la-casa-para-vivir-f13-12)):

- la declaración es la tesis «Casa para vivir» que el owner ya editó en «Hoy»,
  no una lista en el código (`declared-home-search` no se construye);
- `home-search-1.0.0`: una tesis de vivir lista **todas** sus casas, con compra
  más obra en tres alcances, las oportunidades marcadas (debajo del p25) y lo
  que entró o bajó en siete días;
- «Hoy» ubica los avisos al abrir, y el barrido pide la ficha de todas las casas
  de la tesis. Las búsquedas por barrio de Remax siguen fuera (`F13-17`: no
  traen avisos).

Evidencia: unitarios de la cuenta a mano, el orden, la ventana de alertas, los
descartes y el barrio declarado; revisión renderizada sobre la réplica local, 0
axe y 0 desborde a 1440 claro y 390 oscuro. Medido: 6 casas en la tesis (antes
se veían 3), 2 oportunidades, 4 sin ficha. Sin migración.

Siguiente: `F13-04` (otros portales), último de la fase. `F13-26` espera su
semana de barrido.
