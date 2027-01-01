# ADR 0090: transferencia de la base acotada — medir, leer lo que se usa y no releer lo que no cambió

- Estado: aceptada (2026-12-04)
- Fecha: 2026-12-04
- Alcance: Fase 10, `F10-08` a `F10-12`; enmiendas de `F15-03`, `F15-05`, `F15-27`, `F15-28` y `F15-29` (secciones 9 a 14).
- Relacionadas: [ADR 0004](0004-personal-first-runtime.md) (runtime
  personal), [ADR 0005](0005-request-time-runtime-boundary.md) (el modo se
  resuelve en el request), [ADR 0057](0057-neon-hosted-postgres.md) (PostgreSQL
  personal en Neon), [ADR 0070](0070-argentina-refresh-on-open.md) y
  [ADR 0030](0030-sector-prices-on-open.md) (las superficies se ponen al día al
  abrirse), [ADR 0089](0089-real-estate-intelligence-cordoba.md) (inmuebles).

## Contexto

El 2026-12-04 el proyecto Neon de Production (`free_v3`) marcó
`data_transfer_bytes = 4,57 GB` contra los **5 GB de transferencia por mes**
del plan free. El almacenamiento no era el problema: la rama `production`
ocupaba 340 MB (límite 1 GB) y la de trading 33 MB. El owner decidió que la
plataforma tiene que vivir en el plan free.

Lo que se factura es lo que **llega por el cable** al cliente —Vercel en
`iad1`, la misma región, cuenta igual—, no las filas que el servidor recorre.
Medido sobre los datos de Production, con el tamaño textual de lo que cada
consulta devuelve tal como la hace el código:

| Superficie                                                                                         | Qué lee por render                                                                                                        | Aprox.   |
| -------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- | -------- |
| Cada página de `/inmuebles` (lista, ficha, casos, hoy, cartera, mapa) y las directivas del barrido | avisos 0,45 MB, revisiones 1,5 MB, ubicaciones 1,6 MB, valor de la tierra 1,25 MB, capa de barrios con polígonos 1,6–2 MB | ~6–7 MB  |
| `LocationRefresh` al abrir, cuando planea                                                          | estado de ubicación ~1 MB y **las dos capas con polígonos** 3,7 MB                                                        | ~5 MB    |
| `/argentina`, y otra vez con cada relectura por fuente                                             | patas del CCL desde 2000 (14 MB), indicadores con toda su historia (12 MB), series del BCRA                               | ≥ 25 MB  |
| `/sectores/[sector]`                                                                               | cinco años de precios de 45–70 securities a ~160 B por fila                                                               | ~9–14 MB |
| `/valuacion/[ticker]`                                                                              | la última corrida de cada par, con su snapshot (~70 kB cada una)                                                          | ~3–4 MB  |

En las últimas 12 horas del log de Vercel hubo ~60 vistas de `/inmuebles` y
hermanas, 10 de `/argentina` y 9 de `/sectores`, y 285 `POST /inmuebles` en
una sola hora: un job de ubicación sondeado cada 3 s. Neon no tenía
`pg_stat_statements` y su historial diario es de un plan pago, así que el
reparto exacto no se pudo medir: de ahí el primer slice.

El patrón que lo explica es deliberado y correcto: cada render lee lo
guardado y el dominio calcula, puro, con el corte del request. Lo que sobra es
**releer historias enteras que no cambiaron** desde la vista anterior y
**traer columnas o polígonos que la página no usa**.

## Decisión

### 1. Medir el cable (`F10-08`)

El cliente de runtime le da a postgres.js un socket propio de `node:net`
(opción `socket`) y suma su `bytesRead`. Ese contador es del socket **crudo**,
así que cuenta los bytes cifrados aunque la sesión suba a TLS: medido contra
Neon, 100 KB de texto leyeron 100.537 B. No se escucha `data`: postgres.js
quita los listeners del socket crudo al envolverlo. El socket se devuelve sin
esperar `connect` (postgres.js escribe enseguida y `net.Socket` encola), de
modo que `connect_timeout` sigue acotando la espera; se le pone `host` porque
TLS lo manda como SNI y Neon elige el endpoint por ese nombre. Probado: una
conexión rechazada sigue siendo `ECONNREFUSED` y un host mudo
`CONNECT_TIMEOUT` a los 3 s.

`getRequestConfigHealth` —la puerta por la que pasa toda superficie y toda
acción— registra con `after()` una línea `db-transfer bytes=… instance=…`
después de responder. El log de runtime de Vercel ya trae la ruta. Requests
superpuestos del mismo proceso no se cuentan dos veces: la suma de las líneas
es exactamente lo leído y el reparto entre ellos es aproximado. La instancia
dice cuánto reutiliza Vercel un proceso, que es lo que decide cuánto rinde una
caché en memoria.

### 2. Leer lo que la página usa (`F10-09`)

- **Capas:** `readLayerHead` da la release vigente y cuándo se bajó la capa,
  sin polígonos. Planear ubicaciones —al abrir y en cada lote de Georef— sólo
  necesita eso. Los polígonos los lee quien resuelve lecturas.
- **Polígonos por release:** una release es inmutable (tiene su hash de
  contenido), así que `readLayer` guarda sus polígonos en el proceso por
  `releaseId` (las cuatro últimas). No necesita versión.
- **Vecinos y catálogo de barrios:** miran la cabecera primero y no bajan la
  capa si ya calcularon esa release. Antes la bajaban entera y después
  miraban la caché.
- **Precios:** la serie lee fecha, cierre y moneda; el `security_id` ya es el
  pedido y la corrida no se usa (dos UUID eran la mitad de cada fila).
- **Sondeos:** ubicación de 3 s a 10 s; `/argentina` sondea y relee la página
  como mucho cada 5 s (eran 2 s y 3 s). Se mantiene que las cifras de una
  fuente llegan sin esperar a la más lenta (`F9-22`).

El contexto de pares de la valuación usa el snapshot de cada corrida por
muchas rutas: recortarlo cambiaría el dominio. `valuation_runs` sólo se
escribe cuando el owner valúa, así que lo resuelve mejor la caché del punto 4.
Los indicadores y el CCL ya leen sólo columnas que el dominio usa.

### 3. Versión de datos en PostgreSQL (`F10-10`)

Una tabla `data_versions(table_name, version)` y un trigger
`AFTER INSERT OR UPDATE OR DELETE … FOR EACH STATEMENT` en cada tabla leída
pesado suben la versión con una secuencia. Al vivir en la base, cubre todo
camino de escritura —comandos, jobs, Server Actions, el endpoint de la
extensión— sin que el código tenga que acordarse; el costo es una escritura
por sentencia. La versión se lee **antes** que las filas: si una escritura cae
en el medio, las filas quedan bajo la versión vieja y el request siguiente
relee. Nunca sirve un dato viejo; a lo sumo lee una vez de más.

### 4. Caché de lectura por versión (`F10-11`)

Un decorador de repositorios en `src/server/read-cache/`, construido sólo por
la raíz de composición personal. Clave: modo + dataset + parámetros + vector de
versiones; LRU de 256 MB por bytes estimados; un solo vuelo por clave.

- **Guarda filas, nunca lecturas.** El dominio recalcula con el `now` del
  request: «Esperado hoy», frescura, el `as_of` de hoy y todo corte `knownAt`.
  Sin escrituras, las filas son idénticas, así que no hay look-ahead posible.
- Donde un repositorio filtra `available_at <= knownAt` en SQL, el conjunto
  depende del corte y la clave cambiaría en cada request: esas lecturas
  **no** se envuelven. Hoy son `chartObservations` y `latestPublishedPeriods`
  de los indicadores (ITCRM y riesgo país, unos cientos de KB); si pesan, se
  cortan en memoria con una prueba de equivalencia antes de envolverlas.
- `locked` no la construye (`getRuntimeReadCache` se niega); ningún dato sale
  del proceso.
- Lo guardado se congela en profundidad: un valor compartido que alguien
  mutara fallaría a la vista en vez de corromper otra página.
- Prueba de regresión (integración): con la caché caliente, cada lectura
  envuelta hace exactamente una consulta —la de versiones—, devuelve lo mismo
  que el repositorio directo y relee tras una escritura en cualquiera de sus
  tablas.

Envueltas en el primer incremento, cada una con **todas** sus tablas (una de
más sólo baja los aciertos; una de menos serviría un dato viejo; los joins
con `ingestion_runs` leen `recorded_at`, que nunca se actualiza):

| Lectura                                                     | Tablas                                                                                      |
| ----------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| `readMarket`                                                | avisos, revisiones, huellas de fotos, decisiones de pares, exclusiones                      |
| `readState`, `listListingLocations`, `listLandValueLookups` | las de ubicación, geocodificación, parcelas, valor de la tierra, zonificación y exclusiones |
| `allObservationsOf`                                         | observaciones y definiciones de indicadores                                                 |
| `listObservations`, `listSeriesDefinitions`                 | observaciones y definiciones del BCRA                                                       |
| `listLegCloses`                                             | patas del CCL                                                                               |
| `loadSeries`, `loadEvents`, `loadBenchmarkSeries`           | precios, eventos y referencia                                                               |
| `listLatestInWindow`                                        | corridas de valuación                                                                       |

El tamaño de una entrada se estima en tres veces lo que bajó del cable
(texto del protocolo frente a objetos de JS). Cada faltante deja
`read-cache miss dataset=… bytes=…` en el log; un acierto no baja nada.

### 5. Caché compartida, condicional (`F10-12`)

Sólo si `F10-08` mide que Vercel casi no reutiliza instancias. Guardaría datos
fuera del proceso, así que pide enmendar esta ADR y revisar los derechos de
cada fuente antes (los términos de Comafi prohíben almacenar su contenido).

### 6. Medido en Production y ajustado (`F10-13`, 2026-12-04)

Con `F10-08`–`F10-11` desplegados, el owner abrió `/inmuebles`, una ficha,
`/sectores`, una matriz y `/argentina`, y el log de runtime dio:

| Qué                                                                   | Bytes                                 | Lectura                                                       |
| --------------------------------------------------------------------- | ------------------------------------- | ------------------------------------------------------------- |
| `/inmuebles` después de la primera vista                              | 0,8–1,5 MB, sin faltantes del mercado | la caché acierta; lo que queda es la ubicación recién escrita |
| Ficha de un aviso                                                     | 102 KB                                | antes ~11 MB                                                  |
| `/sectores/[sector]`, cada render y cada sondeo de 3 s de su descarga | ~1,8 MB                               | el grafo de identidad entero, sin caché                       |
| `/argentina` mientras se pone al día                                  | 15–18 MB por relectura, tres en 35 s  | cada pata del CCL y cada serie que entra mueve una versión    |
| Sondeo de `/argentina`                                                | 0,5–0,6 MB                            | corridas de ingesta, que cambian justo entonces               |

Casi todos los renders los sirvió **una** instancia, así que la caché del
proceso alcanza: `F10-12` queda `deferred` hasta que una medición diga otra
cosa. Ajustes de `F10-13`:

- Migración `0072`: el trigger de versión en las ocho tablas que lee
  `loadState` y en `classification_assignments`; `loadState` y
  `loadClassifications` envueltos (no cortan por el corte en SQL).
- Sondeos de la descarga de precios y de fundamentos de `/sectores`: 10 s
  (eran 2 s más la acción).
- `/argentina`: sondea cada 10 s y, mientras sus fuentes escriben, relee la
  página como mucho cada 30 s; siempre una vez al terminar. Las cifras siguen
  llegando sin recargar, pero en una o dos lecturas y no en una por fuente.

Medido de nuevo con `0072` desplegada (owner, 2026-12-04): Inicio pagó
2,03 MB en una instancia nueva —el grafo, 1,5–1,65 MB— y 0,49 MB en caliente;
`/cuenta`, 0,49 MB por render; el sondeo de `/argentina`, 17 KB. Esta vez la
sesión pasó por cinco instancias: cada una nueva paga ~2 MB por superficie una
sola vez, lo que todavía no justifica `F10-12`. Lo que queda en caliente en
Inicio, `/cuenta`, `/plan` y `/calendario` es el calendario y el registro de
CEDEARs, que cortan por el corte en SQL o no estaban envueltos: `F10-14`.

### 7. El calendario, el registro de CEDEARs y cada corrida (`F10-14`, 2026-12-04)

Lo que quedaba en caliente en Inicio, `/cuenta`, `/plan` y `/calendario`
(~0,49 MB por render) y en la acción de cruce de `/cuenta` (~0,4 MB):

| Lectura                                | Qué pesaba                                                                        | Ahora                                                                                                                                                                                                 |
| -------------------------------------- | --------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Calendario (earnings, FRED, BCRA)      | 1.179 revisiones de earnings (~190 KB de JSON) cortadas por `knownAt` en SQL      | Migración `0073`: trigger en `calendar_event_revisions`; `readHistory` trae la historia del dataset y `calendar-as-known-1.0.0` corta en memoria con la misma regla (registrada y terminada al corte) |
| Instante de la última captura          | una fila                                                                          | `readObservedAt`, sin caché: una captura sin cambios no escribe revisiones                                                                                                                            |
| `loadRegistry` de CEDEARs              | los 163 programas y ratios en cada render del calendario y de la valuación        | envuelta; sus tablas tienen versión desde `0072`                                                                                                                                                      |
| `findById` de una corrida de valuación | ~80 KB por corrida: el cruce de `/cuenta` una por posición, el historial hasta 20 | envuelta por ID; una corrida no cambia y `valuation_runs` ya tiene versión                                                                                                                            |

La historia del calendario hace join con `ingestion_runs` sólo por estado e
instantes, que una corrida nunca cambia, y la corrida se escribe en la misma
transacción que sus revisiones. El job de captura sigue leyendo sin caché.

Medido en Production el 2026-12-04 con el owner: Inicio y `/cuenta` bajaron de
~0,49 MB a ~0,1 MB por render en caliente. Una instancia nueva todavía paga
~2,24 MB en `/calendario`, y 1,67 MB de eso es el grafo de identidad entero, que
el calendario de earnings sólo usa para resolver símbolos. Una visita cayó en
tres instancias nuevas a la vez: el arranque en frío pesa más que lo medido en
`F10-13`, y lo ataca `F10-15`.

### 8. Resolver símbolos sin el grafo entero (`F10-15`, 2026-12-05)

El calendario de earnings —en Inicio, `/cuenta`, `/plan` y `/calendario`—
leía el grafo de identidad completo (`loadState` con la historia, 1,67 MB en
Production) sólo para pasar los símbolos por `resolvePositionIdentity`.
`readSymbolGraph` trae de tres tablas lo que esa resolución usa: listings
activos en dólares (el dominio filtra fila por fila por esas dos columnas, así
que filtrar en SQL no cambia la respuesta), tickers y securities, cada una con
sus campos de vigencia y conocimiento, sin hashes, fuentes, entidades,
identificadores, membresías ni programas. Va en la caché por versión con esas
tres tablas. Medido en la base local: 1,86 MB → 0,44 MB de JSON. Las matrices
y la valuación siguen leyendo el grafo entero, que necesitan.

Medido en Production el 2026-12-05: la lectura bajó de 1,67 MB a 0,48 MB por
instancia nueva; Inicio en frío pasó de 2,12 MB a 0,93 MB y `/calendario` de
2,24 MB a 1,17 MB. Cada deploy arranca instancias nuevas, así que también paga
esas lecturas una vez por instancia.

### 9. Inmuebles: evaluar una vez por cambio (`F15-03`, 2026-12-16)

Medido en la réplica de inmuebles (1.242 unidades), una lectura en frío de
`loadRealEstate` baja 6,7 MB:

| Lectura                                                  | MB   |
| -------------------------------------------------------- | ---- |
| Ubicación vigente de cada aviso (`listListingLocations`) | 1,63 |
| Avisos con sus revisiones (`readMarket`)                 | 1,38 |
| Valor de la tierra por punto                             | 1,14 |
| Mayorista del BCRA, historia entera                      | 0,91 |
| Planeo de ubicaciones (`readState`, en cada apertura)    | 1,76 |

En caliente baja 1,8 KB, pero cada captura del barrido mueve la versión de
`re_listings`, así que la primera vista después de un barrido (y cada instancia
nueva y cada deploy) vuelve a pagar todo, además de ~600 ms de cálculo. La
decisión está en la enmienda del 2026-12-16 de la ADR 0089: una corrida por
cambio publica una fila por unidad, y la lista, el mapa, «Hoy», la cartera, el
barrido y el MCP leen esa fila. `re_evaluation_runs` y `re_unit_evaluations`
entran a `DATA_VERSIONED_TABLES` y su lectura va por la caché: cambian sólo
cuando se publica una corrida. Desde el tramo 3 la lista y el mapa leen un índice
comprimido de la corrida (153 KB en frío) y las filas enteras sólo de las casas
que se muestran (72 KB para 30), y desde el tramo 4 el asistente lee las filas
de `properties` ya armadas (135 KB); el planeo de ubicaciones que abre la página
(`readState`, 1,76 MB en frío por cada versión nueva) queda como el mayor costo
de abrir `/inmuebles`.

### 10. Leer sólo lo que cambió (`F15-05`, 2026-12-18)

El owner subió a Launch el 2026-12-16 y quiere volver al plan free el
2027-01-01. Medido en Production con el historial por hora de Neon
(`/consumption_history/v2/projects`, que el plan pago habilita) y el log de
runtime de Vercel:

| Qué                                             | Medido                                                  |
| ----------------------------------------------- | ------------------------------------------------------- |
| Transferencia del 16 y del 17                   | 104 y 114 MB: ~3,2–3,4 GB a 30 días, contra 3,5 de meta |
| Cómputo con la base siempre despierta (16 → 17) | 2,8–3,2 CU-h por día: ~90 de las 100 del plan free      |
| Media hora de navegación del owner (2026-12-18) | ~98 MB                                                  |
| `/argentina` al abrirse                         | 3 relecturas de ~19 MB mientras sus fuentes escriben    |
| `/sectores/[sector]` después de su descarga     | 4–13 MB: las 70 series enteras otra vez                 |

Dos causas, las dos de este ADR:

- **La versión es por tabla.** Un punto nuevo del BCRA invalida las 35 series;
  un cierre nuevo de una pata, las 20 patas; un cierre de una security, todas.
  La caché acertaba entre escrituras y releía todo con cada una.
- **La ventana estaba en la clave.** Las matrices piden los cinco años hasta el
  `as_of` y el CCL hasta la fecha efectiva: las dos se mueven cada día, así que
  cada día era otra entrada.

Decisión:

- **Lectura por diferencia** (`tail-merge.ts`). Para las tablas donde una fila
  nunca se borra y sólo cambia una vez su `superseded_at` —cierres y eventos de
  precios, la referencia, las patas del CCL, las observaciones del BCRA y de
  los indicadores (verificado: ningún `update` ni `delete` fuera de ese
  cierre)— la caché guarda las filas por partición y, cuando la versión se
  mueve, pregunta en **un** snapshot (`repeatable read`, sólo lectura) cuántas
  filas y cuántas revisiones cerradas hay hasta la última fecha guardada de
  cada partición, y trae las posteriores. Si las cuentas coinciden, lo
  guardado es idéntico (no se borra, no se edita, y una revisión o un cierre
  mueven alguna cuenta: en los indicadores, cuya fila no lleva el cierre, la
  revisión inserta su fila en el mismo período y la misma transacción); si no,
  esa partición se relee entera. Nunca se arma un valor que la lectura entera
  no daría: una prueba con 200 historias al azar y una de integración por
  repositorio (punto nuevo, punto viejo revisado, retiro, historia completada
  hacia atrás) comparan siempre con el repositorio directo.
- **Series enteras, cortadas en memoria.** Precios y referencia se guardan por
  security o índice enteros (techo de 10.000 ruedas) y las patas sin la fecha
  efectiva; la ventana se corta en memoria con la misma regla inclusiva y el
  mismo techo, y el corte se recuerda mientras viva la entrada.
- **La memoria se estima por el valor** (`estimateRetainedBytes`), no por lo que
  bajó el socket mientras cargaba: con cargas en paralelo, cada una de las 70
  series de un sector se anotaba con lo de todas (212 MB estimados) y la caché
  desalojaba el CCL y los indicadores. El log pasa a ser
  `read-cache miss|delta dataset=… memory=…`.

Medido en una réplica local de la base personal con un día nuevo de datos, con
las mismas filas que la lectura entera:

| Lectura                           | Entera   | Por diferencia |
| --------------------------------- | -------- | -------------- |
| Patas del CCL (20)                | 8.030 KB | 3 KB           |
| Indicadores (62)                  | 8.032 KB | 66 KB          |
| 70 series de precios de un sector | 3.190 KB | 44 KB          |

Una instancia nueva sigue pagando la primera lectura entera; lo que se elimina
es releer todo con cada escritura. El contador por día, los avisos y el tope de
bytes del MCP siguen en `F15-05`.

### 11. Contar el mes y acotar el MCP (`F15-05`, 2026-12-18)

El log de Vercel dura 30 minutos (runtime) o 12 horas (requests) en Hobby, y
el mes de Neon se mide en semanas; el historial por hora de Neon sólo lo da
el plan pago, que el owner deja el 2027-01-01. Decisión:

- **`database_transfer_days`** (migración `0088`): por día UTC y `scope`
  (`runtime`, `mcp`), los bytes y las respuestas. Lo escribe el mismo `after()`
  que deja `db-transfer bytes=…`, con un upsert que devuelve el mes en la
  misma ida y vuelta (unos cientos de bytes). Lo que esa escritura baja se
  atribuye a la respuesta siguiente, así la suma sigue siendo exacta. `mcp` es
  una parte de `runtime`, sumada desde el `dbBytes` de cada herramienta. No
  cuenta los comandos corridos a mano ni lo que un job lee después de la
  última respuesta de su instancia: Neon puede marcar más, nunca menos.
- **`database-transfer-month-1.0.0`**: el mes desde lo guardado. Un día antes
  del primer registro es `null`, nunca cero; el ritmo es el promedio por día
  contado por los días del mes —la proyección a fin de mes cuando se contó el
  mes entero, y la medida de la meta (promedio × 30 ≤ 3,5 GB) mientras no—,
  sin proyección en las primeras seis horas.
- **Avisos al 70 % y al 90 %** del límite de 5 GB, uno por mes y umbral, por
  el bot de ADR 0092 (`telegram-bot`, que ya tenía tope y kill switch). La
  fila de `database_transfer_alerts` se reclama antes de mandar, así dos
  instancias que cruzan juntas avisan una vez; uno que falló o quedó sin bot
  se reclama otra vez después de una hora. El envío de Telegram pasó a
  `notifications/application/telegram-message.ts`, compartido con las
  alertas de inmuebles, que no cambian.
- **`mcp-transfer-budget-1.0.0`**: 50 MB por día UTC para lo que el MCP baja de
  la base. Entre el token y el tope de pedidos, un día agotado respondía (hasta `F15-28`) `429`
  `transfer_budget_exhausted` con `Retry-After` hasta la medianoche UTC, sin
  gastar un pedido de `portal-mcp`; sin poder leer el contador responde `503`.
  El resto del portal sigue sirviendo. Es el control que faltó el 2026-12-11:
  el tope de 500 pedidos no acota bytes.
- **`/configuracion/transferencia`**: el mes contra el límite con sus marcas
  (meta 3,5 GB, aviso del 90 %), el ritmo, el MCP de hoy contra su tope, los
  avisos y una tabla por día con la barra en la celda, su propio equivalente
  accesible. Es una pestaña aparte porque `/configuracion` promete no abrir la
  base y es la única página que sirve con el runtime trabado.

Bajar al free sigue el runbook
[volver al plan free](../../runbooks/neon-free-plan.md): siete días contados
con un ritmo de un mes de hasta 3,5 GB.

### 12. El MCP de todos los días (`F15-27`, 2026-12-29)

Con 50 MB el owner, su único usuario, se quedaba sin MCP a mitad del día: 55 MB
el 28 con 27 consultas y 64 MB el 29 con 20, contra 77 y 49 pedidos de 500. Eran
dos cosas además del número:

- **La lista de empresas leía todo.** `get_overview` y `search` la usan, y en una
  instancia nueva bajaba 5,39 MB: el grafo de identidad entero y la serie entera de
  precios de cada empresa, para un nombre y un cierre. Ahora pide sólo esos
  sujetos (con todas sus versiones; el corte sigue en memoria) y el cierre de ese
  día, sin la caché, que guarda enteros. Medido contra Neon con 27 empresas: 2,15 MB
  y la misma lista. Lo que queda son las corridas.
- **Las llamadas en paralelo se contaban dos veces.** Cada herramienta restaba el
  contador del proceso antes y después, así que dos que esperaban la misma lectura
  la sumaban las dos. `createTransferAttribution` la cuenta una, como ya hacía el
  total del runtime.
- **Topes:** `mcp-transfer-budget-1.1.0` pasa a 300 MB por día y `portal-mcp` a 2.000
  pedidos. Frenan a un agente en loop, no el uso de un día: un día desbocado cuesta
  el 6 % de los 5 GB. No acotan el mes: 300 MB todos los días serían 9 GB, y de eso
  avisan los umbrales del 70 % y el 90 %. Las escrituras (40) y las órdenes de IOL
  (30) no cambian: nunca se agotaron.

### 13. El agente sabe lo que gasta (`F15-28`, 2026-12-29)

- **`argentina_series` lee sólo lo pedido.** El MCP cargaba `/argentina` entera para
  responder una serie. `ARGENTINA_SERIES_NEEDS` declara qué usa cada una y
  `narrowArgentinaSources` le entrega vacío a la página lo demás, sin ir a la base: la
  cuenta es la misma. Medido contra Neon en un proceso nuevo: la página entera, 17,2 MB;
  dólar, reservas, inflación y EMAE juntos, 2,3 MB; el CCL, 8,3 MB. Las 26 series dan
  los mismos puntos de las dos formas. El dólar oficial y las bandas salen los días con
  cotización oficial. Una serie retenida no se lee.
- **El valor de la tierra viaja sin las parcelas.** El índice usa los $/m² y la consulta
  traía además la nomenclatura de cada parcela: 2,99 → 0,45 MB en 2.595 puntos. Lo
  aprovechan `simulate`, `prepare_change`, la evaluación y la ficha.
- **El agente ve el consumo.** `dailyUsage` va siempre en `get_overview` y, desde el
  70 %, en toda respuesta. Con los bytes agotados el MCP ya no corta la conexión con un
  `429`, que el agente leía como una caída: conecta, y cada herramienta responde
  `transfer_budget_exhausted` con la hora en que vuelve, sin leer nada. Esos pedidos
  cuentan en `portal-mcp`, que sigue acotando un loop.
- **Las instrucciones dicen qué es caro**, no «no abuses»: qué lecturas pesan, juntar
  escenarios y series, y no volver a pedir lo que ya está en la conversación. Un agente
  puede ignorarlas; lo que obliga es el tope.

### 14. Inmuebles por huella, copia para arrancar y contador completo (`F15-29`, 2027-01-01)

El 2027-01-01, antes de volver al plan free, la semana del 25 al 31 midió 1.328 MB
en Neon contra 681 MB en el contador del portal: 5,7 GB a 30 días, arriba del
límite. El faltante y el gasto tenían el mismo origen, la cadena que ubica y evalúa
después de cada barrido, que crece con cada aviso (unos 120 nuevos por día).

- **El contador perdía los trabajos.** Cada respuesta contaba desde su propio
  comienzo, así que lo leído entre dos respuestas no se anotaba nunca. Ahora se
  anota todo lo que el proceso bajó y nadie anotó, en cada respuesta y al terminar
  cada trabajo (`flushDatabaseTransfer`, `afterResponse`; una prueba exige que
  ningún trabajo use `after` directo). Siguen afuera los comandos de terminal y lo
  que baje un trabajo que la plataforma corta por tiempo.
- **Lectura por huella.** Neon factura lo que la base manda, no lo que recibe. El
  portal manda la clave y la huella de cada fila que tiene (`hashtextextended` de la
  fila entera) y la base contesta las que difieren y las que ya no están, en una
  consulta. A diferencia de la lectura por diferencia de la sección 10, no supone
  que la tabla sólo crezca: los avisos se editan cada vez que el barrido los ve. Son
  siete tablas (avisos, revisiones, fotos, lecturas de ubicación, direcciones,
  parcelas y valor de la tierra), cada una una sola vez por proceso.
- **Copia para arrancar.** Una instancia nueva tenía que bajar todo. Después de
  evaluar, cada tabla que se alejó de su copia (100 filas o el 5 %) se guarda
  comprimida en `read_checkpoints` (migración `0095`); una instancia nueva baja la
  copia y la diferencia. La copia es una caché: nunca decide un valor, y una vieja,
  rota o de otra forma (las columnas pedidas) sólo hace bajar más.
- **Dos corridas de evaluación** en lugar de siete: la vigente y la anterior. Siete
  ocupaban 125 MB de 457.

Medido en una copia local de Production (3.727 avisos), con el mismo hash de
evaluación antes y después:

| Lectura                                    | Antes    | Ahora   |
| ------------------------------------------ | -------- | ------- |
| Estado de ubicación tras cada escritura    | 4,17 MB  | 0,01 MB |
| Evaluación después de un barrido           | 9,04 MB  | 0,16 MB |
| Estado y evaluación en una instancia nueva | 15,03 MB | 4,20 MB |

## Alternativas descartadas

- **Pasar a un plan pago o a otro proveedor gratuito:** el owner quiere free,
  y los planes free comparables también limitan la transferencia; el patrón de
  lectura tiene que ser eficiente igual.
- **`"use cache"` de Next con tags:** guarda en la infraestructura de Vercel
  (es el punto 5) y su invalidación depende de que cada escritor llame a
  `revalidateTag`; un comando de terminal no puede.
- **Tablas derivadas (CCL diario, cierres de mes):** contradicen «las
  transformaciones son lecturas» (ADR 0066) y la caché da el mismo ahorro sin
  un segundo dato que mantener.
- **Compresión del protocolo:** PostgreSQL 17 no la ofrece.

## Consecuencias

- Un trabajo después de la respuesta se agenda con `afterResponse`, no con `after`.
- Toda lectura nueva de una tabla grande tiene que decidir su forma y si entra
  a la caché; un render que relee una historia entera sin necesidad es un bug
  de costo.
- Medir «en memoria sobre Production» o una revisión renderizada contra una
  rama de Neon también gasta transferencia: se prefiere la base local o una
  réplica ya copiada.
- La transferencia se sigue con el log `db-transfer` y con
  `neon projects get <id> --output json | jq .data_transfer_bytes`.
