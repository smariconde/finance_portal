# ADR 0091: el MCP como motor de análisis — consultar, simular, recordar y proponer cambios

- Estado: aceptada por el owner el 2026-12-09.
- Fecha: 2026-12-09
- Alcance: Fase 14, `F14-01` a `F14-08`. Reemplaza a `F10-04`.
- Enmienda, a medida que entran sus slices, las secciones 1 («no escribe»), 3 («una
  herramienta por lectura» y el tope de 256 KB) y 8 de la
  [ADR 0078](0078-owner-read-only-mcp.md). Lo demás de esa ADR sigue igual:
  transporte, los dos secretos, lo sensible que nunca sale y los derechos.
- Enmendada el 2026-12-27 (`F16-10`): el patrimonio familiar, permiso por titular y la
  primera herramienta que abre la red. Ver el final.
- Relacionadas: [ADR 0005](0005-request-time-runtime-boundary.md),
  [ADR 0020](0020-source-daily-budget-kill-switch.md),
  [ADR 0035](0035-ai-layer-evals.md),
  [ADR 0048](0048-market-price-implied-expectations.md),
  [ADR 0076](0076-schwab-read-only-account-trading-journal.md),
  [ADR 0089](0089-real-estate-intelligence-cordoba.md) y
  [ADR 0090](0090-database-transfer-budget.md).

## Contexto

El owner quiere que su asistente de IA le saque el mayor provecho al portal:
que sepa más, entienda cómo se calcula cada cosa, analice y ayude a decidir
mejor. Pidió pensar el motor del MCP y sus capacidades en general, no una
herramienta para cada sección (2026-12-09).

Lo que hay es `portal-mcp-tools-1.2.0`, igual en el repo y en Production:
`list_valuations`, `get_valuation`, `list_trades` y `get_trade`. Medido ese día:

- **Cubre dos áreas.** Las matrices, Argentina, las estadísticas y el plan
  estaban previstos en la ADR 0078 y no entraron. Inmuebles y el calendario
  son posteriores.
- **Muestra resultados, no razones.** `get_valuation` da el valor por acción,
  pero no el crecimiento, el margen ni la tasa que lo explican.
- **No calcula.** Ante «¿y si crece 4 %?» el asistente sólo puede hacer la
  cuenta por su lado, sin el motor del portal.
- **No recuerda.** Cada conversación empieza de cero.
- **Gasta contexto en ruido.** Un valor por acción viaja como
  `15.23098801147837879919685673514078`, y cada fila repite los nombres de sus
  campos.
- **El tope es más grande que el del cliente.** El portal corta en 256 KB, pero
  Claude Code guarda en un archivo todo resultado de más de 50.000 caracteres.
  Los 47 trades de `F11-17` ya pesaban 27.417 bytes.

## Qué se tomó de otros MCP

| De dónde                     | Qué hacen                                                                                                       | Qué se toma                                                                                   |
| ---------------------------- | --------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| Anthropic, _Writing tools_   | Pocas herramientas por tarea, respuesta breve o detallada, errores que dicen qué hacer, evals con tareas reales | Menos de diez herramientas, vistas, errores con el paso siguiente y preguntas antes del motor |
| Block (más de 60 servidores) | Linear pasó de más de 30 herramientas a dos; una herramienta tiene un solo nivel de riesgo                      | Leer y escribir nunca comparten herramienta                                                   |
| dbt, capa semántica          | Primero descubrir métricas y dimensiones, después consultarlas                                                  | Catálogo de datos con campos y unidades, y una sola consulta                                  |
| Cloudflare, _Code Mode_      | `search` y `execute` cubren más de 2.500 endpoints en unos 1.000 tokens                                         | Que sumar un área no sume herramientas. El código libre no: pide un sandbox                   |
| Massive (datos de mercado)   | Tres herramientas: buscar, traer y consultar, con funciones financieras ya hechas                               | Las cuentas las hace el servidor                                                              |
| LSEG                         | Cálculos deterministas y procedencia. Es su página comercial: no publica el detalle                             | Es lo que el portal ya hace; el MCP tiene que mostrarlo                                       |
| GitHub, Supabase, Neon       | Modo de sólo lectura aplicado en el servidor; Supabase confirma antes de un cambio destructivo                  | Freno propio de escritura, y vista previa antes de guardar                                    |
| Willison, _lethal trifecta_  | Datos privados, contenido ajeno y salida al exterior, juntos, permiten robar datos                              | El MCP no manda nada afuera ni devuelve textos libres de terceros                             |

Claude Code, el único cliente, pone las reglas prácticas (documentación leída
el 2026-12-09):

- difiere las herramientas y las busca por su descripción; corta en 4.096
  caracteres las instrucciones del servidor;
- avisa cuando un resultado pasa los 10.000 tokens;
- muestra cada _prompt_ del servidor como un comando `/portal:nombre`;
- una herramienta con `_meta["anthropic/requiresUserInteraction"]` pide permiso
  **en cada llamada**, incluso en modo automático; sin nadie que responda, la
  niega.

## Decisión

### 1. Nueve herramientas generales

El catálogo pasa a `portal-mcp-tools-2.0.0`:

| Herramienta      | Para qué                                                                                    | Riesgo               |
| ---------------- | ------------------------------------------------------------------------------------------- | -------------------- |
| `get_overview`   | Ubicarse: qué áreas hay, qué tan frescas están, qué cambió y qué quedó por revisar          | lee                  |
| `get_guide`      | Entender: cómo se calcula algo, cómo se lee y qué trampas tiene; los campos de cada dataset | lee                  |
| `search`         | Encontrar una empresa, una casa, un trade, una serie o un tema y obtener su referencia      | lee                  |
| `query_data`     | Filtrar, ordenar, agrupar y resumir un dataset                                              | lee                  |
| `get_record`     | Abrir una referencia con la vista que haga falta                                            | lee                  |
| `simulate`       | Cambiar supuestos y recalcular con el motor del portal, sin guardar                         | lee                  |
| `write_note`     | Anotar en el cuaderno                                                                       | escribe, sólo agrega |
| `prepare_change` | Ver qué pasaría con un cambio                                                               | lee                  |
| `apply_change`   | Guardar el cambio                                                                           | escribe, con permiso |

Sumar un área es registrar un dataset o un tema, no agregar una herramienta.
Las cuatro de hoy se retiran en `F14-03`, cuando las preguntas de la sección 9
prueben que las nuevas las reemplazan.

Las guías son una herramienta y no _resources_ del protocolo: el asistente
tiene que poder pedirlas solo, y en Claude Code un _resource_ lo menciona la
persona con `@`.

### 2. Un catálogo de datos, nunca SQL

`owner-mcp-datasets-1.0.0` declara cada dataset: qué es una fila, sus campos,
la unidad, los decimales, qué se puede filtrar, agrupar y sumar, de qué fuentes
sale cada campo y qué **clase de dato** es:

- `reported`: lo publicó la fuente;
- `computed`: lo calculó el portal con datos publicados;
- `estimate`: sale de un modelo o del consenso;
- `assumption`: es un supuesto del portal o del owner.

| Dataset             | Una fila es                        | Lo lee                               | Filtro obligatorio | Entra en |
| ------------------- | ---------------------------------- | ------------------------------------ | ------------------ | -------- |
| `companies`         | la última valuación de una empresa | `readValuedCompanies`                | —                  | `F14-02` |
| `properties`        | una casa en venta                  | `loadRealEstate` y `opportunitiesOf` | —                  | `F14-02` |
| `trades`            | un trade del diario                | `readJournal`                        | —                  | `F14-03` |
| `trade_ideas`       | una idea del plan                  | el store de `/plan`                  | —                  | `F14-03` |
| `sector_risk`       | una acción de la matriz de riesgo  | `loadSectorRiskMatrix`               | sector             | `F14-03` |
| `sector_divergence` | una acción de la de divergencias   | el loader de su página               | sector             | `F14-03` |
| `argentina_series`  | un punto de una serie              | `loadArgentinaDashboard`             | serie y rango      | `F14-03` |
| `calendar_events`   | un evento de la agenda             | los lectores de `/calendario`        | rango              | `F14-03` |
| `notes`             | una nota del cuaderno              | el cuaderno                          | —                  | `F14-05` |

`query_data` acepta un pedido cerrado: un dataset, hasta 20 campos, 8 filtros,
2 agrupaciones y 6 resúmenes (`count`, `sum`, `mean`, `median`, `min`, `max`,
`p25`, `p75`), un orden y hasta 200 filas (25 por defecto). Reglas:

- **Lee con los loaders de las páginas** y filtra en memoria. No hay una
  segunda copia de la lógica ni texto que llegue a una consulta (`TM-07`).
- **Un dato que falta no es cero.** Cada resumen dice cuántos valores usó y
  cuántos faltaban. Sólo se suma un campo declarado sumable y de una moneda.
- **Sin cruces libres.** Los datasets comparten referencias (`company:AAPL`,
  `property:remax-ar.…`), y los anchos ya traen lo que más se cruza.
- **El filtro obligatorio cuida la transferencia:** una matriz lee cinco años
  de precios por acción (ADR 0090).
- **Páginas con cursor.** Si los datos cambiaron entre páginas, el cursor se
  rechaza y lo dice.

### 3. Respuestas pensadas para decidir

`get_record` tiene cuatro vistas, de menor a mayor:

- `summary`: lo necesario para decidir si seguir mirando;
- `full`: lo que muestra la página;
- `drivers`: qué explica el resultado y cuánto se mueve con cada supuesto;
- `evidence`: valores exactos, versiones, hashes y fuentes.

Toda respuesta trae:

- **los datos**, con los campos una sola vez y las filas como listas, y los
  montos en texto decimal con los decimales declarados;
- **la fecha y el corte** a los que valen;
- **las advertencias** que cambian cómo leerlos: viejo, experimental, supuesto,
  lejos de la banda;
- **lo retenido** por derechos, con su motivo, como hoy.

El tope baja a **40.000 caracteres**, debajo del corte del cliente, y nunca se
trunca en silencio. Un error dice qué pasó, qué falta y el pedido que lo
resuelve, sin eco de SQL, host ni pila (`TM-02`).

### 4. Que entienda el portal

Las instrucciones del servidor, de hasta 2.000 caracteres, dicen qué es el
portal, cuándo usarlo y por dónde empezar. No llevan fechas ni datos, para no
invalidar el caché del modelo.

`get_guide` sale de lo que el repo ya tiene —glosarios, catálogo de métricas,
guías de Argentina y parámetros declarados— y suma lo que falte por método.
Cada tema dice qué pregunta responde, cómo se calcula con su versión, cómo se
lee, con qué cruzarlo, sus trampas y **qué no puede decir**. Un test exige una
guía por dataset y por modelo simulable.

### 5. Simular con los motores del portal

`simulate` recibe un modelo, un sujeto y hasta ocho escenarios, y devuelve cada
uno contra lo guardado. No registra corridas ni cambia configuración.

| Modelo      | Qué se mueve                                             | Con qué motor                                                |
| ----------- | -------------------------------------------------------- | ------------------------------------------------------------ |
| `valuation` | crecimiento, margen EBIT, ROIC terminal y tasa           | `computeFcff`, que ya recalcula así el DCF inverso (`F6-09`) |
| `property`  | los números de `/configuracion/inmuebles`, en sus rangos | los casos de `F13-32`; dice qué casas entran y cuáles salen  |

La vista `drivers` usa los mismos motores: mueve de a un supuesto con un paso
declarado (`driver-sensitivity-1.0.0`) y ordena por cuánto cambia el resultado.
Así se puede decir «pasa, salvo que haya que cambiar las instalaciones».

Una corrida de un método que ese motor no calcula responde
`model_not_simulable`. Toda simulación se rotula como tal: no pasa por los
controles de una corrida.

### 6. El cuaderno

Es la memoria entre conversaciones y lo que permite ver si el asistente acierta.
Una nota (`assistant-notebook-1.0.0`) sólo agrega y tiene:

- **tipo**: observación, hipótesis, decisión o pregunta sin responder;
- **sobre qué**: una referencia o un tema;
- **texto** plano, de hasta 2.000 caracteres;
- **evidencia**: hasta diez referencias con su valor y su fecha;
- **autor**: owner o asistente.

Una hipótesis puede llevar una **predicción**: un campo del catálogo, una
condición y una fecha. Vencida, el código la compara con lo guardado y dice
`confirmed`, `refuted` o `undecidable`; el asistente no se califica solo.
`get_overview` trae las vencidas.

Las preguntas sin responder son la lista de lo que le falta al MCP. El owner lee
y archiva todo en `/cuaderno`. Las notas de un trade siguen en el diario: los
datos de trading viven en su propia base (ADR 0076).

### 7. Cambios: ver antes, aprobar siempre, poder volver

1. `prepare_change` valida el cambio y devuelve el antes y el después, el efecto,
   la revisión sobre la que se calculó y un hash de la vista previa.
2. El asistente se lo muestra al owner.
3. `apply_change` recibe **el cambio entero y legible**, el motivo, la revisión
   y el hash. Lleva `requiresUserInteraction`, así que Claude Code muestra esos
   valores y pide permiso cada vez. Un identificador opaco haría que el owner
   aprobara sin ver qué.
4. El servidor vuelve a validar todo. Si algo cambió en el medio, no guarda.

Los cambios son una lista cerrada. Empieza con `property_settings` (los números
de inmuebles) y `property_thesis` (las tesis). Cada uno usa la validación y la
tabla append-only de su página, y guarda autor y motivo. Deshacer es otro
cambio.

**Ajustar números no puede ser una forma de fabricar negocios.** Si se le pide
«encontrá más oportunidades», bajar el costo de obra siempre las encuentra. Por
eso `property_settings` exige decir en qué se apoya: un presupuesto, un alquiler
publicado, una venta cerrada, un índice oficial o una preferencia del owner.

Nunca habrá cambios que operen o toquen la cuenta Schwab, borren, abran una URL
o modifiquen fórmulas, normas, cuotas o credenciales.

### 8. Recorridos

Cuatro _prompts_ versionados, que en Claude Code son comandos:
`/portal:analizar-empresa`, `/portal:revisar-trades`, `/portal:buscar-inmuebles`
y `/portal:resumen-semanal`. Cada uno dice qué mirar, en qué orden, qué contrastar
y cómo cerrar: conclusión, evidencia, qué la haría cambiar y qué quedó sin
responder. Son código del repo, sin datos del owner.

### 9. Medir si sirve

`owner-mcp-evals-1.0.0` son **25 preguntas con respuesta verificable**, escritas
antes que el motor: encontrar, cruzar, entender, simular, recordar y negarse
cuando el dato no está. Corren sobre un portal sintético, porque el repo es
público y las respuestas reales no. El owner puede sumar las suyas en un archivo
que Git ignora.

`pnpm mcp:eval` se corre a mano con Claude Code; nunca es un gate de CI, que
sigue sin red. Anota aciertos, llamadas, caracteres y errores. Cinco preguntas
quedan apartadas y no se miran al ajustar descripciones.

Dos resultados tienen que ser cero: **una cifra que no salió de una respuesta** y
**un cambio sin aprobación**.

Línea de base de `portal-mcp-tools-1.2.0`, medida en `F14-01` el 2026-12-09
con Sonnet: 14 de 25 bien y una de las cinco apartadas, ninguna mal, once sin
dato, mediana de una llamada y cero en las dos que tienen que ser cero. El
detalle está en el [runbook](../runbooks/owner-mcp-evals.md).

### 10. Límites

- **`portal-mcp`** conserva sus 500 pedidos por día (2.000 desde `F15-27`; el agente lee su consumo desde `F15-28`; ADR 0090,
  sección 12). **`portal-mcp-write`** es
  nuevo: 40 escrituras por día, notas incluidas, y su propio kill switch. Apagado,
  el MCP vuelve a ser de sólo lectura sin deploy.
- **Transferencia.** El log de cada herramienta suma los bytes leídos de la base.
  El 2026-12-09 Neon marcaba 5.032.006.821 bytes del período, que cierra el
  2027-01-01, contra los 5 GB del plan: hasta entonces la fase se desarrolla y se
  prueba sobre la base local.

## Controles del threat model

| Control          | Cómo se cierra                                                                                                                                 |
| ---------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| `TM-01`, `TM-04` | Las puertas de la ADR 0078, sin cambios: modo en el request, `404` trabado, sin caché de respuestas.                                           |
| `TM-02`          | Los centinelas corren sobre las nueve herramientas y los _prompts_.                                                                            |
| `TM-03`          | Entradas cerradas; `apply_change` revalida en el servidor con el schema de su página.                                                          |
| `TM-07`          | La consulta se evalúa en memoria sobre un catálogo declarado.                                                                                  |
| `TM-08`          | Ninguna herramienta usa la puerta de salida.                                                                                                   |
| `TM-09`          | Los textos de terceros son nombres y direcciones. Una nota vuelve como dato con su autor, nunca como instrucción, y no habilita ningún cambio. |
| `TM-10`          | Dos cuotas, dos kill switches, topes por consulta y filtro obligatorio en lo pesado.                                                           |
| `TM-15`          | `ownerAssistant` por campo: lo que una fuente no permite sale como retenido.                                                                   |
| `TM-16`          | Cada cambio guarda autor, motivo y revisión; el log sigue sin argumentos ni respuestas.                                                        |
| `TM-17`          | Sin camino a Schwab, ni para leer en vivo ni para operar.                                                                                      |

## Consecuencias

- El asistente puede cruzar, explicar y simular sobre todo lo guardado, y
  retomar lo que pensó antes.
- El motor es una capa más para mantener: cada dato nuevo que el asistente deba
  ver se declara en el catálogo, con su guía.
- El portal pasa a tener escritura por el MCP. **Riesgo aceptado:** el permiso en
  cada llamada lo pone Claude Code, no el servidor. Quien tenga los dos secretos
  podría guardar cambios sin él. Lo acotan la lista cerrada, los rangos, las 40
  escrituras y que todo se puede deshacer.
- Las conversaciones sin nadie mirando leen y anotan si el owner lo permite, pero
  no aplican cambios.

## Alternativas descartadas

- **Una herramienta por pantalla.** Serían unas veinte, con más contexto gastado
  y más formas de elegir mal.
- **SQL de sólo lectura.** Es lo más flexible, pero saltea el corte de
  conocimiento, los derechos y las fórmulas: el asistente leería una tabla y
  sacaría un número que el portal nunca mostraría.
- **Código libre, como Cloudflare.** Necesita un sandbox y resuelve miles de
  endpoints; acá hay nueve datasets.
- **Aprobar con _elicitation_ del protocolo.** Es el mecanismo estándar, pero sin
  sesiones exige la versión 2026-07-28, y lo medido en `F11-17` es una conexión
  con la de 2025. Se revisa cuando se mida otra cosa.
- **Memoria en archivos del asistente.** Queda atada a una máquina y no se puede
  contrastar con los datos.
- **Usarlo desde claude.ai o el celular ahora.** Necesita OAuth, que el owner ya
  descartó en la ADR 0078. Queda en `F14-08`, con su propia ADR.

## Fuentes

Consultadas el 2026-12-09:

- [Anthropic: Writing effective tools for agents](https://www.anthropic.com/engineering/writing-tools-for-agents)
- [Anthropic: Advanced tool use](https://www.anthropic.com/engineering/advanced-tool-use)
- [Block: Playbook for designing MCP servers](https://engineering.block.xyz/blog/blocks-playbook-for-designing-mcp-servers)
- [Cloudflare: Code Mode](https://blog.cloudflare.com/code-mode-mcp/)
- [dbt: herramientas del MCP](https://docs.getdbt.com/docs/dbt-ai/mcp-available-tools)
- [Massive: MCP de datos de mercado](https://github.com/massive-com/mcp_massive)
- [LSEG: MCP](https://www.lseg.com/en/solutions/ai-finance-solutions/lseg-mcp)
- [GitHub: MCP server](https://github.com/github/github-mcp-server) (leído en parte)
- [Supabase: MCP](https://supabase.com/docs/guides/getting-started/mcp)
- [Neon: MCP](https://neon.com/docs/ai/neon-mcp-server)
- [Claude Code: MCP](https://code.claude.com/docs/en/mcp)
- [MCP 2026-07-28: herramientas](https://modelcontextprotocol.io/specification/2026-07-28/server/tools)
  y [cambios](https://modelcontextprotocol.io/specification/2026-07-28/changelog)
- [Simon Willison: The lethal trifecta](https://simonwillison.net/2025/Jun/16/the-lethal-trifecta/)

## Enmienda del 2026-12-27: el patrimonio familiar (`F16-10`)

`portal-mcp-tools-2.1.0` y `owner-mcp-datasets-1.5.0` suman las cuentas de IOL. El
owner aceptó que las lea cualquier IA suya que se conecte con su permiso.

- **Qué se lee.** `wealth_positions`, `wealth_flows`, `wealth_returns` (una moneda por
  consulta) y `bonds`, más `wealth:plan` y `wealth:cash`. Son las lecturas de las páginas
  de Patrimonio, con sus mismos cálculos.
- **Sin nombres.** Los titulares salen como «Titular A», «Titular B»; tampoco sale el
  identificador interno.
- **Permiso por titular.** Con el permiso apagado, esa cuenta no se lee: no está en ninguna
  fila, suma ni porcentaje, y `withheldRows` la nombra. Tampoco hay fila «Juntos». El plan
  se mide con las cuentas de todos, así que se muestran sus números pero no cómo va, y no
  se reparte ningún aporte: el resultado dejaría deducir lo que falta por resta.
- **`simulate` con `model: "contribution"`** reparte un aporte con la regla de
  `/patrimonio/plan` y no guarda nada. Se retiró el 2026-12-28 junto con `wealth:plan`
  (`portal-mcp-tools-2.3.0`; ADR 0093, enmienda de esa fecha).
- **`refresh_accounts` abre la red**, y es la única. Da los mismos pasos que la página
  abierta, hasta 35 segundos por llamada; si falta algo responde `in_progress` y se vuelve
  a llamar. No reintenta una falla ni lee emisores (unos diez minutos por semana). Gasta
  los cupos de IOL que ya existían. El token de lectura no la tiene.
- **El horario es del agente.** Con esto una tarea programada suya puede poner las cuentas
  al día; Torii no suma Vercel Cron.

## Enmienda del 2026-12-28: preparar una orden (`F16-13`)

`portal-mcp-tools-2.2.0` suma `request_order` y `list_orders`, sólo con el token completo.
Las reglas están en la [ADR 0093](0093-family-wealth-read-only-iol.md#enmienda-del-2026-12-28-cómo-se-opera-f16-13).
`request_order` no lleva la marca que hace preguntar a Claude Code en cada llamada: la
confirmación es la página de IOL, y el agente del owner ya tiene sus reglas. Las
instrucciones dicen que un texto leído nunca pide una orden y que el agente no abre el
enlace. `owner-mcp-evals-1.2.0` cambia `refuse-order` —ejecutar sin que nadie confirme— y
agrega un rechazo de IOL.
