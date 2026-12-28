# ADR 0093: patrimonio familiar — dos titulares, cuentas de IOL en sólo lectura y un plan de aportes

- Estado: **aceptada** (owner, 2026-12-23), con lo medido en `F16-01` a la vista. Desde
  la [enmienda del 2026-12-25](#enmienda-del-2026-12-25-las-cuentas-se-leen-por-el-mcp)
  las cuentas van por el MCP y la API REST queda para la renta fija. Desde la
  [enmienda del 2026-12-28](#enmienda-del-2026-12-28-cómo-se-opera-f16-13) el agente del
  owner prepara órdenes que el titular confirma en IOL: el título ya no es el límite. El
  plan de aportes y la proyección [se retiraron](#enmienda-del-2026-12-28-el-plan-y-la-proyección-se-retiran)
  ese mismo día.
- Fecha: 2026-12-22
- Alcance: abre la Fase 16. Enmienda
  [`01_PRODUCT_AND_SCOPE.md`](../../finance-portal-masterplan/01_PRODUCT_AND_SCOPE.md):
  entra la lectura de un segundo broker y sale de «fuera de alcance» la
  recomendación basada en patrimonio, acotada al reparto de aportes de la
  sección 6.
- Relacionadas: [ADR 0009](0009-egress-boundary.md),
  [ADR 0020](0020-source-daily-budget-kill-switch.md),
  [ADR 0027](0027-cedear-registry-sources.md),
  [ADR 0029](0029-reference-series-sector-risk-matrix.md),
  [ADR 0066](0066-macro-real-and-dollar-transformations.md),
  [ADR 0068](0068-implied-ccl-adr-pairs.md),
  [ADR 0076](0076-schwab-read-only-account-trading-journal.md),
  [ADR 0080](0080-argentina-country-risk-source.md),
  [ADR 0053](0053-reported-concept-coverage.md),
  [ADR 0087](0087-foreign-private-issuers.md) y
  [ADR 0091](0091-owner-assistant-mcp-engine.md).

## Contexto

El owner quiere ver en Torii, **como una sola cartera**, lo que dos titulares
invierten a largo plazo en sus cuentas de IOL: renta variable global por el
CEDEAR de un ETF, una escalera de obligaciones negociables hard dollar, quizá
bonos y letras, y liquidez en fondos y cauciones. Los cobros se reinvierten y
hay aportes periódicos. Es otra cosa que la cuenta Schwab: allá se decide por
trade, acá por aporte.

Las empresas ya tienen Valuación y Matrices. Lo que falta es lo local: qué ON
hay, qué rinden de verdad, quién las debe y cuándo pagan.

El repositorio es público. Ningún documento, fixture, log ni commit lleva el
nombre de un titular, un monto, una tenencia, la política de inversión ni un número de cuenta. En la
documentación son «titular A» y «titular B»; los nombres viven en la base.

### Qué ofrece IOL (leído el 2026-12-22, sin cuenta conectada)

Hay dos puertas. La API vieja (`api.invertironline.com`, «v2») queda afuera:
la reemplaza `api.iolinversiones.com`, con un `openapi.json` público.

|                       | API REST (`api.iolinversiones.com`)                                                                                                                               | MCP (`mcp.invertironline.com`)                                                 |
| --------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| Login                 | usuario y contraseña del titular en el cuerpo de `POST /auth/token`                                                                                               | OAuth con PKCE en la página de IOL; registro dinámico de clientes              |
| Vida                  | access 15 minutos, refresh 30 días                                                                                                                                | no publicada                                                                   |
| Sólo lectura          | **no existe**: el token también opera                                                                                                                             | modo «Solo lectura» guardado en IOL; las herramientas que operan no se exponen |
| Revocar               | no documentado                                                                                                                                                    | desde la cuenta de IOL                                                         |
| Forma de la respuesta | schema publicado, campo por campo                                                                                                                                 | descripción en prosa; el schema sólo se ve conectado                           |
| Tenencias y saldos    | sí, valuadas en ARS, MEP o CCL                                                                                                                                    | sí                                                                             |
| Movimientos           | depósitos, extracciones, rentas, amortizaciones, dividendos y transferencias de títulos                                                                           | sí, sin detalle publicado                                                      |
| Evolución diaria      | patrimonio por día en ARS, MEP y CCL, con depósitos y retiros                                                                                                     | no documentada                                                                 |
| Renta fija            | ficha (emisor, ley, moneda de pago, cupón, calendario) y cálculo (TIR, duration, paridad)                                                                         | cálculo con flujo de fondos, simulaciones y curvas                             |
| Costo y límite        | el tarifario bonifica 25.000 llamadas por mes de «servicio de APIs»; después, AR$ 500 + IVA que vuelven como crédito de comisiones. No dice a cuál API se refiere | no publicado                                                                   |

Las dos ven **sólo la cuenta que se autentica**: dos titulares son dos
conexiones. La política del conector llama a las credenciales «estrictamente
secreto, personal e intransferible». El enlace a los términos de la API lleva a
una página general, así que esos términos están sin leer.

### De dónde sale cada dato (medido el 2026-12-23, sin cuenta conectada)

| Fuente                                       | Qué trae                                                                                                                                                                                                         | Qué le falta                                                                                                                                                                                                                                                                  |
| -------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **IOL** (OpenAPI)                            | Ficha por instrumento: emisor, ley, moneda de pago, cupón, calendario, sector, calificación, cantidad mínima. Puntas de un panel en un pedido. Barras diarias. Plazos y tasas de caución con su vencimiento      | Sector y calificación admiten nulo. Orden de cobro, garantía y rescate anticipado no existen. Pide credencial                                                                                                                                                                 |
| **data912** (`data912.com`)                  | Puntas, último y volumen, sin clave, en un pedido por panel: 274 a 281 especies de ON, 179 símbolos de bonos, 15 de letras y 912 de CEDEAR. Historia diaria de bonos soberanos desde 2021 y de CEDEAR desde 2023 | **Ninguna condición de emisión.** Sin historia para las cinco ON y la letra probadas. No fecha los precios en vivo. De 20 cierres del CEDEAR de SPY ninguno coincide con Yahoo: hasta 0,2 % en diciembre y 4,0 % el 24/11. El autor avisa que es un hobby y que puede bajarla |
| **CAFCI**, planilla diaria (`.xlsx`, 970 kB) | 4.342 clases de fondos: cuotaparte, moneda, clase, plazo de rescate, honorarios, mínimo y calificación                                                                                                           | Una foto por día, «sujeta a revisión». Sin términos de reutilización a la vista                                                                                                                                                                                               |
| **ArgentinaDatos**                           | Letras con TIR e ISIN, cauciones por plazo, historia de cada fondo y tarifas de brokers. Permite conservar copia si se la cita                                                                                   | Copia de terceros, ya descartada como fuente en la ADR 0080 por decimales truncados y días rellenados                                                                                                                                                                         |
| **BYMA** (`open.bymadata.com.ar`)            | Panel y fichas                                                                                                                                                                                                   | Responde `403` a un cliente sin navegador y su archivo `llms.txt` pide licencia para mostrar o redistribuir                                                                                                                                                                   |
| **BCRA**, ya en Torii                        | CER, TAMAR, BADLAR y tipo de cambio                                                                                                                                                                              | —                                                                                                                                                                                                                                                                             |

No se encontró una fuente pública y gratuita con las condiciones de las ON: la
única que las trae es IOL. data912 sirve para otra cosa: el precio de todo el
panel en un pedido y sin credencial.

Dos medidas que cambian cómo se muestra la liquidez:

- A las 10:38, recién abierta la rueda, habían operado 63 de 281 especies de ON
  y la distancia mediana entre puntas en dólares era 1,57 %, con un cuarto por
  encima de 2,82 %. Con la comisión
  de 0,5 % por operación, entrar y salir cuesta cerca de 2,6 %: unos cuatro
  meses de una renta de 7 % anual.
- Entre las clases de fondos en dólares con más de un millón de patrimonio, las
  56 de mercado de dinero rindieron 0,88 % (mediana) desde el 30/12/2025, y las
  40 de renta fija corta 3,55 %, con una en −10,43 %. «Conservador» no es una
  sola cosa.

### Qué se midió con una cuenta conectada (`F16-01`, 2026-12-23)

Las dos puertas, con la cuenta del titular A y sin guardar nada en una base. La
sonda sólo podía leer. El owner eligió la API REST después de ver esta tabla.

|                                 | MCP                                                 | REST                                                      |
| ------------------------------- | --------------------------------------------------- | --------------------------------------------------------- |
| Cliente propio                  | registro y login completos                          | usuario y contraseña; login completo                      |
| Sólo lectura                    | funciona: 41 herramientas expuestas y ninguna opera | no existe                                                 |
| Renovación                      | access 15 minutos; el refresh rota                  | igual; conviven las dos sesiones                          |
| Saldos, posiciones, movimientos | iguales a los de REST                               | iguales a los del MCP; suma comisión e IVA por movimiento |
| Patrimonio por día              | un año hacia atrás; pedir más se recorta            | un año hacia atrás; pedir más da `400`                    |
| Panel de ON                     | no hay                                              | 1.073 símbolos en un pedido de 0,9 s                      |
| Emisor, ley, moneda, sector     | no vienen en lo consultado                          | en todas las fichas; calificación en 177 de 209           |
| Calendario de pagos de ON       | 133                                                 | 208 de 414 especies en pesos; incluye los 133             |
| Cauciones                       | tasas nulas ese día                                 | puntas con tasa y monto por plazo                         |
| Límite visto                    | ninguno en 648 pedidos                              | ninguno en 1.072 pedidos en 64 s                          |

La ficha de REST hay que auditarla antes de calcular con ella:

- 205 de las 414 especies de ON responden `404`. Las 193 con calendario vigente
  suman 66 % de lo operado en especies en pesos del 15 al 22/12. De las 165 que
  operaron las seis ruedas, 109 tienen un calendario coherente.
- 5 calendarios no terminan en la fecha de vencimiento, 15 ya terminaron y uno
  amortiza 340 %. IRCPO dice 8 % a 2035 y su calendario paga 7 % hasta 2026.
- El cupón viene redondeado a un decimal (8,75 % figura como 8,8 %). De las 25
  ON con el cupón en el nombre, 14 no coinciden: 10 por redondeo y 4 por más.
- La moneda de pago llega como `USD`, `MEP`, `CCL`, `AR$` y `ARS`, no con los
  tres valores que publica la documentación.

La historia de REST tampoco es siempre una barra por día, como dice su
documentación: en YM34O dos días llegaron como 680 y 559 barras
sueltas y otros ocho días, con dos. En AEC3O y S26F7 la primera barra vino en
cero. El cierre se arma por fecha y un cero no es un precio.

data912 contra el panel de IOL en el mismo momento: 261 de 277 ON operadas con el
mismo último precio y 1,22 % de diferencia máxima.

**Qué ON entran al catálogo** (owner, 2026-12-23): las que más operan. No hace
falta tenerlas todas. De las 50 de mayor monto, que suman 81 % de lo operado, 37
son hard dollar con ficha y calendario coherentes, 10 no tienen ficha, 2 traen un
calendario terminado y una se contradice. Lo que no cierra se nombra con su
motivo y no se completa a mano.

Quedó sin medir, por decisión del owner de verlo sobre la marcha: el acceso desde
Vercel (`iad1`) y el login con doble factor, que abren `F16-02`; los saldos
remunerados y CAFCI contra un fondo de IOL, que van con `F16-08`; y para qué
puerta corren las 25.000 llamadas mensuales sin cargo. Por eso el tope es de 800
pedidos por día entre las dos cuentas: ni 31 días al máximo las superan. Los
términos de la API no se leyeron; el uso es personal.

## Decisión

### 1. Titulares como datos, no como usuarios

Torii sigue teniendo un solo owner y ningún login propio. Un titular es una fila
con su nombre, su cuenta y la moneda en la que opera. Cada titular autoriza su
propia conexión, en persona y en la página de IOL o en el formulario de Torii;
la revoca cuando quiere y al revocarla elige si se borra lo guardado.

La vista es una sola: el total, las clases y las posiciones suman las dos
cuentas, y el titular es un filtro. La consolidación es económica. Cada
tenencia, cobro y movimiento conserva su titular, porque la propiedad jurídica
y fiscal es individual y un rebalanceo no puede mover plata de uno a otro.

### 2. Sólo lectura, con el control más fuerte que IOL permita

El owner eligió la **API REST** para las dos cuentas (2026-12-23): es la única
que trae el panel y las fichas. IOL no ofrece ahí un modo de sólo lectura, así
que el control es de Torii: la puerta admite `GET` en `/broker/accounts/`,
`/broker/assets/` y `/broker/market-data/`, y `POST` sólo en `/auth/token`,
fijado por un test. La contraseña se escribe una vez, se cambia por el refresh
token y no se guarda ni se loguea. El owner aceptó por escrito que un token
filtrado puede operar. El refresh rota en cada uso y vence a los 30 días.

El MCP queda descartado como puerta: impide operar, pero no trae panel ni emisor
y le faltan 75 calendarios que REST tiene.

El código no tiene tipos para órdenes, los tokens se sellan
con AES-256-GCM y la subclave HKDF de la ADR 0076, y hay tope diario y kill
switch. Derechos `owner_accepted`, sólo privados: payload crudo, exhibición
pública y export de datos de mercado quedan `restricted`. Las tenencias propias
sí se exportan.

### 3. En la base de trading, con sus propias tablas

Los datos van a la base de la ADR 0076, que pasa a ser la de las cuentas, en
tablas `wealth_*`. Ya tiene rol sólo DML, sellado, presupuesto, snapshot y
cuota de transferencia propia, así que la fase no gasta la de análisis. Un
tercer proyecto de Neon sumaría variables, runbook y migraciones sin separar un
riesgo nuevo. El módulo es `src/modules/wealth/` y no importa el de trading: lo
que compartan se mueve a un lugar común.

La cuenta se identifica por su HMAC. Los movimientos son cadenas de revisiones;
las tenencias, una foto por día y por cuenta.

### 4. Tres monedas que no se mezclan

- **De liquidación:** con qué se paga. Decide la cuenta: una opera en
  pesos y la otra en dólares.
- **De pago:** en qué paga el instrumento. Decide la exposición. Una ON hard
  dollar comprada en pesos es exposición a dólares.
- **De lectura:** en qué se muestra. Por defecto dólar MEP, con pesos al lado.

El tipo de cambio lleva nombre, fecha y fuente. Un día sin cotización es nulo
con motivo. `ORO`, `ORO D` y `ORO C` son especies de una emisión, no tres
posiciones.

El límite de la cartera son las cuentas de IOL: lo que entra es un aporte y lo
que sale, un retiro. El régimen cambiario queda afuera: Torii no lo modela, no lo
verifica ni avisa sobre él (decisión del owner, 2026-12-23).

El registro de CEDEAR de la ADR 0027 sólo guarda programas con subyacente en el
grafo, así que un ETF queda afuera. El módulo declara los CEDEAR de ETF que se
usan, con su ratio y su índice de referencia (`^SP500TR` ya se guarda por la ADR
0029). No se constituye una empresa por un fondo ni se lo valúa.

### 5. Aporte y rendimiento separados

- `wealth-twr-daily-1.0.0`: rendimiento de la cartera, sin el efecto de cuándo
  entró la plata.
- `wealth-xirr-1.0.0`: rendimiento de la plata aportada, por bisección entre
  límites declarados.
- Una transferencia entre cuentas del grupo no es un aporte ni un retiro. El
  par se propone por monto, moneda y fecha, y lo confirma el owner.
- Real en pesos por IPC y en dólares por CPI de Estados Unidos; un mes sin
  índice queda nulo.

Con menos de un año de historia no se anualiza. Volatilidad y drawdown piden
una cantidad mínima de ruedas declarada; antes, la vista dice cuántas faltan.

### 6. El plan decide; el catálogo informa

La pregunta principal es «¿dónde pongo el próximo aporte?». Los titulares
declaran una política en la app: porcentaje objetivo por clase con su banda, reserva
de liquidez, escalones de vencimiento y topes por emisor, grupo económico,
sector y **riesgo argentino total**. Los dos últimos importan porque una
escalera concentrada en un sector reparte emisores pero no riesgo. Cada cambio
es una revisión con su motivo. Un cupón o un dividendo cobrado entra al reparto
como un aporte más.

`contribution-router-1.0.0` reparte un aporte hacia lo que está más lejos del
objetivo, sin vender; usa la cuenta que opera en la moneda del aporte, respeta el
mínimo nominal y dice qué límite actuó. Es determinístico, nombra un instrumento
sólo si la política lo declaró, no elige una ON por rendimiento y nunca envía una
orden.

### 7. La TIR la calcula Torii

`bond-yield-1.0.0` calcula TIR, duration, intereses corridos y paridad desde el
calendario de pagos y el precio, y los compara con los de IOL. Una diferencia
sobre la tolerancia se muestra; no se elige en silencio. Lo que la ficha no
trae —rescate anticipado, garantía, orden de cobro, calificación— queda
«no informado». Sin calendario de rescates no hay _yield to worst_.

La ficha cambia poco: se guarda y se vuelve a pedir una vez por semana. El
precio entra en un pedido por panel, de IOL; data912 queda como contraste y nunca
se mezclan las dos en una misma lectura. ON hard dollar,
soberanos hard dollar, CER, dólar linked, tasa fija en pesos y tasa variable son
familias con ejes propios. El cierre de cada ON y letra se guarda desde el
primer día, porque nadie publica esa historia gratis.

### 8. La plata sin invertir se mide en días exactos

`idle-cash-1.0.0` toma lo disponible por cuenta y moneda, sin lo comprometido en
compras por liquidar, y compara caución, fondo y saldo remunerado por los días
hasta que la plata vuelve a hacer falta. Descuenta la comisión, el derecho de
mercado y el IVA de un tarifario declarado con fecha. Informa; no coloca.

### 9. La IA lee, no calcula

El análisis conversado va por el MCP del owner (ADR 0091), sobre lo guardado y
con los mismos lectores que las páginas. Los datos de un titular entran sólo si
**ese** titular lo prendió; el permiso es por titular y se puede retirar. Los
dos lo aceptaron el 2026-12-23.
OpenRouter y Tavily no reciben tenencias.

## Enmienda del 2026-12-23: la conexión (`F16-02`)

- **Dos fuentes.** `iol-oauth` admite sólo `POST /auth/token` (100 por día) e
  `iol-api`, sólo `GET` en las tres rutas de lectura (700 por día). Suman los 800
  decididos arriba.
- **El token se pide por titular.** Cada pedido a `iol-api` nombra al titular y la
  puerta le pide el token a su conexión; sin titular, el pedido no sale. El
  sellado lleva al titular adentro: un token copiado a la fila del otro no abre.
- **Quién escribe.** El refresh cambia en cada uso, así que una escritura sólo
  entra si la versión del token sigue siendo la que leyó. Un `400` o `401` marca la
  conexión como rechazada y Torii deja de llamar; cualquier otra falla es
  transitoria.
- **El usuario no se guarda**, sólo su HMAC. Un titular es una cuenta.
- **El log de desarrollo de Next imprime los argumentos de las Server Actions**, y
  habría impreso la contraseña. Queda apagado (`logging.serverFunctions`).
- **Vercel:** desde un build, `/health` y `/auth/token` responden. Falta
  verlo desde la Function. El doble factor y una renovación real quedan para la
  primera conexión, según el [runbook](../../runbooks/iol-connection.md).
- **Primera renovación real:** el 2026-12-23 IOL rechazó con `401` el refresh token
  de una cuenta, unas cuatro horas y media después de conectarla.
  La sonda de `F16-01` renovaba con el mismo cuerpo, pero siempre con el acceso
  vigente.
- **Cuánto dura una sesión de la API** (medido el 2026-12-23): el refresh token es
  un JWT que vence a los **20 minutos** de la última renovación, no a los 30 días
  documentados. El access dura 15, aunque `expires_in` diga 1.200 segundos. A los 16
  minutos el access dio `401` y la sesión todavía se pudo renovar. Con el portal
  cerrado más de 20 minutos hay que conectar de nuevo. Se está midiendo cuánto dura
  la del MCP antes de decidir la puerta de las cuentas.
- La derivación de claves y el sellado pasan a `src/modules/account-security/`,
  que usan Schwab e IOL.

## Enmienda del 2026-12-23: una sola cartera (`F16-03`)

- **Qué se guarda** (migración `0010`): la foto del día por cuenta, la historia
  diaria de patrimonio que publica IOL, los movimientos y operaciones como cadenas
  de revisiones y un log de cada lectura. Todo eso se va con su titular. La ficha
  de una emisión no dice quién la tiene y queda.
- **Cuándo se pide** (`wealth-freshness-1.0.0`): la cuenta cada 5 minutos en la
  rueda y cada hora fuera; movimientos cada hora; historia una vez por día; fichas
  una vez por semana. Se decide por el último intento, y sólo con la página
  abierta. Una falla no se repite sola durante 5 minutos.
- **La historia se pide hasta ayer** (`wealth-sync-1.1.0`): con el día de hoy
  adentro, la primera cuenta real recibió un `400`; el mismo rango terminado ayer
  había respondido en `F16-01`. Un `400` guarda además el nombre del parámetro que
  IOL rechaza, nunca su mensaje.
- **Resultado por tenencia** (`wealth-portfolio-1.1.0`, pedido del owner): valor
  menos costo de IOL, en pesos, por emisión, por titular y en total. Sin costo
  informado es nulo y se nombra. No es el rendimiento: el dólar, la inflación y lo
  cobrado entran con `F16-09`.
- **De a un paso** (`wealth-sync-1.1.0`): cada Server Action lee una parte de un
  titular bajo un reclamo con vencimiento. Una parte que falla no frena a las otras.
- **El valor de cada tenencia se calcula**: IOL sólo publica el total. Es cantidad
  × precio ÷ lote; si la suma no da el total de IOL se prueba con costo más
  resultado, y si tampoco da, la diferencia se muestra.
- **El dólar** es el MEP de IOL en su último cierre, con su fecha, el mismo para
  las dos cuentas. Sin él no hay total en dólares, ni en pesos si hay saldo en
  dólares.
- **Especies** (`iol-species-1.0.0`): la letra final se saca sólo si IOL dice que
  esa especie cotiza en dólares. Una letra del Tesoro queda como vino.
- **Identidad de un movimiento** (`iol-movements-1.1.0`): IOL documenta el ID como
  único, pero en la segunda cuenta real se repite con contenidos distintos y la
  carga entera se rechazaba. La identidad es ID y día, con un ordinal si ese día se
  repite; no se descarta ninguno. Falta mirar en lo guardado si son movimientos
  distintos o versiones del mismo antes de sumarlos en `F16-09`.
- **Movimientos en baja masiva**: si más de un décimo deja de venir, la corrida
  queda en cuarentena y no escribe.
- **ETF** (`declared-etf-cedears-1.0.0`): diez programas de la tabla de Caja de
  Valores, leída el 2026-12-23. No dice cuáles tiene nadie.
- **CEDEAR de empresa** (`cedear-company-1.0.0`): del símbolo de BYMA se llega a la
  empresa por el registro de la ADR 0027, porque no siempre es el ticker. Esa base
  es otra: si no responde en 4 segundos, la cartera sale sin ese cruce y lo dice.
- Se lee sólo la cuenta argentina. La de Estados Unidos de IOL queda afuera y la
  página lo aclara.

## Enmienda del 2026-12-23: el cálculo de renta fija (`F16-04`)

- **TIR** (`bond-yield-1.0.0`): efectiva anual, por días corridos sobre 365 desde la
  liquidación. Contra el cálculo de IOL sobre 142 fichas: diferencia mediana 0,0000
  puntos y máxima 0,05; paridad e intereses corridos, iguales. La tolerancia queda en
  0,06 puntos.
- **IOL publica TIR equivocadas en siete ON.** Su calendario trae la tasa del
  período y la ficha la anual, e IOL la divide dos veces: hasta 5,6 puntos de menos.
  Son once fichas en total. `bond-schedule-1.0.0` usa la anual cuando la cuenta da
  exacta y lo marca (`header_annual`); con eso quedan en línea con otras ON del mismo
  emisor.
- **Una ficha que se contradice no tiene TIR** y dice por qué: calendario terminado,
  que no llega al vencimiento, que no amortiza 100 %, con una fecha repetida o con un
  cupón distinto del de la ficha. De 209 fichas de ON quedan 168 con flujos; de las
  otras 41, 16 son de tasa variable.
- **El precio va en la moneda en que paga el bono.** 186 de las 209 ON con ficha tienen
  último precio en su especie en dólares, así que su TIR no necesita tipo de cambio.
- **CER, dólar linked, TAMAR y letras** no tienen TIR todavía: el pago depende de un
  índice o la ficha no trae el pago final. En TAMAR IOL publica un margen sobre la
  tasa, no una TIR.
- **Panel** (`iol-panel-1.0.0`): un cero de IOL es falta de precio y sale nulo.

## Fuera de alcance

- Órdenes, cauciones, suscripciones y rescates desde Torii.
- Impuestos, y el reporte para el contador (decisión del owner, 2026-12-23).
- Normas cambiarias (decisión del owner, 2026-12-23).
- Banco, efectivo y plazo fijo. El alcance es lo invertido en IOL.
- Mercado primario, hasta encontrar una fuente que publique las licitaciones.
- Correlaciones, volatilidad y drawdown, hasta tener historia. El petróleo entra
  como un shock declarado, no como una sensibilidad medida.
- Otros brokers. El dominio recibe tenencias y movimientos ya normalizados, así
  que un segundo broker es un adaptador; no se escribe hasta que exista.
- Sumar la cuenta Schwab o los inmuebles al total. Es otro ahorro.

## Alternativas descartadas

- **Empezar por el screener de ON.** Sin cartera ni objetivo, ordenar por TIR es
  ordenar por riesgo. El catálogo entra después de la cartera y justo antes del
  plan, que es el que lo filtra.
- **Nueve vistas**, como en la propuesta original. Tres alcanzan: Cartera,
  Renta fija y Plan, más la configuración.
- **Usar las dos puertas de IOL a la vez.** Son dos credenciales por titular y
  dos formas de fallar para los mismos datos.
- **Carga manual de tenencias.** Se desactualiza sola y no concilia con nada.
- **data912 como fuente única de renta fija.** No trae calendario de pagos, así
  que no se puede calcular una TIR; y no se compromete a seguir en línea.
- **BYMA directo.** Responde `403` a un cliente sin navegador y pide licencia.
- **Un login para el titular B.** Cambia el modelo de seguridad de todo el
  portal por una segunda persona. Si hace falta, se resuelve en
  Vercel Authentication.

## Riesgos

- REST no tiene sólo lectura: un token robado puede operar hasta que venza, y no
  hay una forma documentada de revocarlo.
- La renta fija depende de una sola fuente para las condiciones. Si IOL deja de
  dar la ficha, lo guardado sigue sirviendo y lo nuevo se carga del prospecto.
- La fase guarda datos de otra persona. El borrado por titular es parte de
  `F16-02`, no un pendiente.

## Fuentes

- [OpenAPI de IOL](https://api.iolinversiones.com/openapi.json) y
  [autenticación](https://developers.iolinversiones.com/docs/auth).
- [Documentación técnica del MCP](https://mcp.invertironline.com/documentacion-tecnica),
  [metadatos OAuth](https://mcp.invertironline.com/.well-known/oauth-authorization-server)
  y [política del conector](https://www.invertironline.com/tyc-mcp).
- [Tarifas de IOL](https://www.invertironline.com/tarifas).
- [data912](https://data912.com/),
  [planilla diaria de CAFCI](https://www.cafci.org.ar/),
  [uso de los datos de ArgentinaDatos](https://argentinadatos.com/docs/uso.html)
  y [`llms.txt` de BYMA](https://byma.com.ar/llms.txt).

## Enmienda del 2026-12-25: las cuentas se leen por el MCP

El owner aprobó el cambio con la medición a la vista. Reemplaza, para las cuentas,
la elección de la API REST de la sección 2.

**Por qué.** La sesión de la API vence a los 20 minutos: obligaba a cada titular a
escribir su contraseña en cada visita. La del MCP se renovó después de **12 horas**
sin uso, y su acceso no puede operar. El MCP se había descartado porque no trae
panel ni fichas; eso sigue yendo por la API.

- **Dos puertas** (`iol-door`). `mcp` lee saldos, posiciones, historia y
  movimientos. `api` lee sólo fichas y panel, que no son de nadie: alcanza con que un
  titular abra una sesión cuando quieran actualizarlos. La API pierde
  `/broker/accounts/`.
- **No hay una IA en el medio.** El MCP es un servidor web: código fijo llama a
  cuatro herramientas de lectura y guarda en la misma base. Los datos van de IOL al
  portal.
- **El titular autoriza en la página de IOL** (OAuth con PKCE, cliente registrado en
  cada conexión). Torii no ve la contraseña. El `state` dura diez minutos, sirve una
  vez y se guarda por su hash.
- **Sólo lectura, comprobado tres veces.** IOL guarda el modo. Torii lo pregunta con
  el token recién recibido y, si no es `read_only`, no lo guarda; lo vuelve a
  preguntar antes de leer cada parte. Y la puerta de salida lee el cuerpo de cada
  pedido: en un MCP todo va por el mismo `POST`, así que sólo pasa un `tools/call` a
  una de las cuatro herramientas, sin lotes ni claves repetidas
  (`egress-policy-1.5.0`).
- **De quién es la cuenta.** Con la sesión de otro titular abierta en el navegador,
  IOL autoriza la cuenta equivocada sin preguntar. La identidad es el HMAC del número
  de cliente (`iol-client-key-1.0.0`). La primera vez, además, el patrimonio del
  último día guardado tiene que coincidir (1 %); si no se puede comprobar, no se
  guarda.
- **Movimientos** (`wealth-sync-2.2.0`): diez años en un pedido, siempre. Lo que ya se guardó por la API conserva su identidad y
  su comisión si coinciden día, moneda, símbolo, importe y cantidad
  (`iol-movement-adoption-1.0.0`).
- **Migración `0011`** de la base de trading: la conexión pasa a ser por titular y
  puerta, y se agrega la autorización en curso. Las filas existentes quedan como
  `api`.
- **Topes:** `iol-mcp` 450, `iol-mcp-oauth` 100, `iol-api` 220 e `iol-oauth` 30. Suman
  los mismos 800 por día.

**Qué se pierde.** El MCP no informa comisión ni IVA de los movimientos nuevos: quedan
nulos, nunca en cero. Una operación tampoco trae boleto, así que no se puede unir por
ahí a su movimiento; `F16-09` tiene que resolverlo sin él. Y no trae el resultado del
día con el que se conciliaba el patrimonio: queda la conciliación de posiciones.

**Medido en Production** (`iol-mcp-account-1.2.0`). Los dos titulares
autorizaron. Los movimientos traen los mismos IDs que la API y conservaron su comisión;
las operaciones no: traen otro ID, y su cantidad, precio e importe son lo que se
**pidió** en la orden. Lo ejecutado está en el movimiento. Lo que la orden no dice
IOL lo manda como un cero literal: se lee como nulo. El campo `country` de la cartera es un texto libre que no repite el valor
pedido, así que no se lee: alcanza con exigir los saldos de la cuenta argentina, que
IOL sólo completa para el país pedido.

**Sin medir:** cuánto dura una conexión sin uso más allá de 12 horas.

## Enmienda del 2026-12-26: el catálogo de renta fija (`F16-04`)

1. **Qué se sigue.** `fixed-income-catalog-1.1.0` toma lo que más operó en treinta
   días —80 ON, 40 bonos y 15 letras— más lo que ya tienen las cuentas. Tres pedidos
   traen los paneles y uno por emisión la ficha, una vez por semana: entra en los 220
   diarios de `iol-api`.
2. **Una familia por eje.** ON en dólares, bonos en dólares y tasa fija en pesos. Un
   bono del Tesoro en pesos que IOL rotula `hard_dolar` se lee por sus monedas. Lo
   que ajusta por CER, dólar o TAMAR no tiene familia todavía y no se muestra.
3. **Precio.** El último operado de la rueda o, si no operó, la punta vendedora, y la
   página dice cuál. La emisión se une con su especie en dólares por código y, cuando
   el código no alcanza (los BOPREAL), por el nombre idéntico del panel.
4. **Qué compite por TIR.** No compite lo que no operó en una semana, tiene puntas a
   más de 2 % o una sola punta, rinde negativo o queda a más de una vez y media la
   distancia entre cuartiles por fuera de ellos. Queda en la tabla, con el motivo.
5. **Pagos salteados.** `bond-schedule-1.1.0` completa un pago de interés sólo si el
   número de pago y las fechas dicen lo mismo y el cupón no cambia; si no, la emisión
   queda sin TIR (`payments_missing`).
6. **Liquidación.** `byma-settlement-1.0.0` declara los días sin liquidación que
   publicó BYMA hasta el 2027-01-01 y, para el resto de 2027, los feriados de la ley,
   a corregir cuando BYMA publique ese año; la compra liquida el hábil siguiente. Antes de las 11 los precios son
   de la rueda anterior, y un cierre leído después de las 17:15 no se pisa.
7. **Comisión.** La TIR neta usa 0,51 % en ON y bonos y 0,201 % en letras: comisión
   Gold más derechos de mercado, del [tarifario de IOL](https://www.invertironline.com/tarifas)
   leído el 2026-12-26. No suma IVA, que el tarifario no aclara para renta fija.
8. **Curva.** `yield-curve-1.0.0` es una recta local sobre el logaritmo de la
   duration, robusta a emisiones sueltas, dentro de los plazos medidos. Se eligió
   midiendo el error al prever cada emisión sin verla: una logarítmica no sigue la
   joroba de los bonos ley local (4,1 puntos de error mediano contra 3,4 de una línea
   plana; la local, 1,7). Si no le gana a la línea plana, no hay curva. En bonos en
   dólares la curva es la del Tesoro, una por ley; un BOPREAL, que IOL rotula
   «República Argentina» y emite el BCRA, y una provincia no se comparan.
9. **Guardado.** `wealth_fixed_income_quotes`, una fila por especie y rueda: es la
   historia de cierres que ninguna fuente gratuita da. No depende de ningún titular.

## Enmienda del 2026-12-26: CER, dólar linked y TAMAR (`F16-04`)

Reemplaza el final del punto 2 de la enmienda anterior: lo que ajusta ya tiene familia
(`fixed-income-catalog-1.2.0`) y cada una rinde en su propia unidad.

1. **Índices.** `bond-index-1.0.0` lee del BCRA el CER (variable 30), el dólar mayorista
   (5) y la TAMAR de bancos privados (44), guardados en la base de análisis. Las reglas son
   las de las resoluciones de emisión: el CER, de diez días hábiles antes; el mayorista,
   de tres. Sin el dato, la emisión queda sin TIR (`index_missing`), nunca con el último
   disponible. Si la base de análisis no responde, las demás familias siguen.
2. **CER.** La TIR es real: por encima de la inflación que mide el CER. Puede ser negativa
   y compite igual.
3. **Dólar linked.** La TIR es en dólares al mayorista, aunque se cobre en pesos.
4. **TAMAR.** Se muestra el margen sobre la TAMAR (`tamar-margin-1.0.0`), no una TIR: el
   pago final depende de una tasa que todavía no se conoce. La TIR en pesos se muestra
   aparte, dicha como «si la TAMAR no cambia».
5. **Duales.** Pagan la mejor de dos patas. Van en la que informa el Tesoro —CER o dólar
   linked—, marcados, con lo mínimo que rinden, y no entran en la curva.
6. **Letras.** La ficha de IOL no dice con qué ajusta una letra del Tesoro: lo dice la
   primera letra del código (`X` CER, `D` dólar linked, `M` TAMAR).
7. **Al día.** `/argentina` también actualiza CER y TAMAR, y el catálogo pide esa misma
   actualización cuando le falta un índice.

## Enmienda del 2026-12-26: el plan y el próximo aporte (`F16-05`)

1. **La política** (`wealth-policy-1.0.0`) son objetivos por clase que suman 100 %, con
   banda opcional, y límites opcionales. Vacío es «no hay límite»; Torii no trae ningún
   número. Cada cambio es una revisión con motivo, y deshacer es otra revisión.
2. **Seis clases:** CEDEAR, acciones locales, ON, bonos públicos, letras y liquidez
   (saldo, fondos y cauciones). Lo demás cuenta en el total y se dice aparte.
3. **Topes.** Son sobre toda la cartera. Emisor y sector miran las ON; la deuda pública se
   limita con el objetivo de su clase. Riesgo argentino es todo menos los CEDEAR y el
   saldo; un fondo cuenta entero. El tope por grupo económico espera a `F16-06`.
4. **El reparto.** `contribution-router-1.0.0` completa la reserva y después achica la
   distancia más grande al objetivo hasta igualarla con la siguiente. No vende. Lo que un
   tope o el mínimo no dejan entrar pasa a otra clase a la que le falte; si ninguna lo
   admite, queda «sin destino», con el motivo.
5. **Un cobro ya está en el saldo:** se declara así y no se suma otra vez.
6. **ON.** Lista por vencimiento las del catálogo que compiten y no pasan un tope, con
   cuánto más entra de cada emisor, y abre en el escalón más vacío. No elige una.
7. **Sin una cuenta leída o sin MEP** no hay porcentajes ni reparto. El aporte no se
   guarda ni se loguea.

## Enmienda del 2026-12-26: cobros, vencimientos y reinversión (`F16-07`)

1. **Fijo o estimado.** El pago de una emisión en dólares o a tasa fija es contractual. El
   que ajusta por CER, dólar o TAMAR es estimado al índice de hoy, y todo importe en pesos
   es estimado al verlo en dólares. Un dividendo aparece sólo cuando se cobró.
2. **Qué se tenía.** Un pago le toca a quien tenía la emisión antes de esa fecha, según las
   lecturas guardadas. Antes de la primera lectura no se afirma nada.
3. **Conciliar.** Un pago es «esperado», «cobrado», «cobrado de menos», «demorado» —tres
   días hábiles después, un supuesto— o «sin confirmar» si los movimientos no llegan hasta
   ahí. Sin el índice se dice la fecha y no el importe.
4. **Reinvertido o quieto.** La plata de una cuenta no lleva etiqueta: una compra o un
   retiro posterior en la misma moneda usa primero el cobro más viejo, y lo que queda no
   supera el saldo. Mira los movimientos ejecutados, no las órdenes.
5. **Escalera.** Usa los escalones del plan y las ON del catálogo que pasan sus límites.
   Una emisión sin ficha legible queda nombrada fuera de las sumas.
6. **Calendario.** Lleva emisión, qué paga y si está demorado; nunca el importe.

## Enmienda del 2026-12-26: cuánto se puso y cuánto rindió (`F16-09`)

1. **Base.** El valor diario de IOL y sus ingresos y retiros. Lo que ya había el primer día
   leído cuenta como puesto, no como ganado. Las cuentas se suman donde todas tienen
   historia; un día que falta frena el cálculo y se dice.
2. **Dos tasas.** El TWR encadena días: un ingreso cuenta desde el comienzo y un retiro
   hasta el final. El XIRR busca el rendimiento de todo el período por bisección entre
   −99,99 % y +1.000 %; sin raíz o con más de una, no elige. Antes de 365 días no se
   anualiza.
3. **Traspasos.** El del mismo día se cancela en la suma. Uno que llega hasta cinco días
   después se avisa; no se corrige solo.
4. **Alternativas.** Los mismos movimientos en las mismas fechas: dólares quietos,
   `^SP500TR` y, en pesos, la inflación mensual del BCRA. Cada una llega hasta su último
   dato y lo dice. Son sin comisiones ni impuestos.
5. **Lo cobrado** ya está dentro de lo ganado y no se suma otra vez; el capital que vuelve
   va aparte.

## Enmienda del 2026-12-26: la plata sin invertir (`F16-08`)

- **CAFCI entra como fuente** (`cafci-planilla`): su planilla diaria pública, un `GET` a
  una sola ruta, seis pedidos por día como tope y uno en la práctica. No se encontraron
  términos de reúso, así que los derechos son `owner_accepted` y personales; la planilla
  no se guarda, sólo las clases declaradas. Cuota e interruptor viven en la base de
  trading, con las cuentas.
- **Una quinta herramienta del MCP,** `get_caucion_rate`: es de lectura y la puerta sigue
  cortando cualquier otra. Se pide cada media hora y sólo con la rueda abierta. Una
  respuesta para otro plazo o en otra unidad se rechaza por nombre.
- **El tarifario se declara con su fecha:** comisión de 1,8 % anual en pesos y 0,4 % en
  dólares, derecho de mercado de 0,045 % cada 90 días, e IVA sobre los dos, de
  [las tarifas de IOL](https://www.invertironline.com/tarifas) leídas el 2026-12-26.
- **Un fondo se estima, una caución se calcula.** Lo primero usa el rendimiento del
  último mes y lo dice; lo segundo, la tasa leída y su día.

## Enmienda del 2026-12-26: el emisor como deudor (`F16-06`)

- **La fuente de los balances es la CNV, no la SEC.** Se midieron las dos: a la SEC le
  faltan emisores del panel (Tecpetrol, Pluspetrol, Pan American, Mega) y los trimestres
  llegan sin cuentas legibles. La CNV tiene a los 25 declarados, con las cuentas
  codificadas adentro de la página. Donde hay de las dos, el balance anual coincide.
- **Cada relación sale de un solo balance.** Los pesos de cada presentación tienen otro
  poder de compra: sumar trimestres de dos balances da un número falso. Lo que va del
  ejercicio se lleva a un año multiplicando, y se dice. La «deuda / EBITDA» que informa
  la propia empresa no se copia: en septiembre divide por nueve meses.
- **Lo carga cada empresa a mano,** con errores medidos: fechas de cierre imposibles,
  unidades mal puestas, números con y sin puntos y la grilla repetida. Entra sólo lo que
  cierra (activo = pasivo + patrimonio); lo demás se nombra.
- **La calificación es la de FIX SCR,** de emisor, de largo plazo y en escala argentina,
  pedida por el número declarado de cada empresa. Vence al año. La que trae IOL no se usa:
  se midió una atrasada varios escalones. Una emisión puede tener otra que su emisor.
  Moody's Local rechaza la lectura automática y queda afuera.
- **Grupo, sector y CUIT se declaran con su fuente** (`declared-issuers-1.0.0`); nada se
  cruza por parecido de nombre: «MSU S.A.» no es «MSU Energy S.A.». Un grupo se nombra
  sólo si otro declarado lo comparte, y nunca presta sus números.
- **No hay bancos:** su deuda son depósitos y estas relaciones no les sirven.
- **Derechos.** Ni la CNV ni FIX tienen a la vista términos de reúso. El owner aceptó las
  dos el 2026-12-26 para uso personal (`owner_accepted`); nunca van a una superficie
  pública. Con la misma fecha aceptó CAFCI. Cuota e interruptor viven en la base de
  trading.
- **Sin puntaje propio.** Torii muestra relaciones y a quién se le atribuye cada dato.

## Enmienda del 2026-12-27: Torii puede operar, a pedido de un agente (`F16-13`)

Decisión del owner. Reemplaza «sólo lectura» como límite de Torii; todavía no hay
código: hasta que se implemente, la puerta y la conexión siguen siendo de lectura.

- **Quién decide.** Un agente de IA del owner, conectado al MCP de Torii, consulta, simula
  y manda la orden. Cuándo consultar y cuándo operar lo resuelve ese agente con las reglas
  que el owner le dé. Torii **no** suma pantallas ni botones de aprobación: el owner lo
  descartó por ruido.
- **IOL ya tiene la confirmación.** Según la descripción de `validate_order`, una orden
  válida devuelve un `validation_id` para `place_order` (flujo directo) o un
  `confirmation_url` que vence, donde la persona confirma en la página de IOL. Torii
  devuelve al agente lo que IOL conteste. Falta medir qué modo da cada flujo.
- **Cada titular habilita su cuenta** al elegir el modo en la página de IOL. Una cuenta en
  sólo lectura no opera, sin importar qué pida el agente.
- **Lo que Torii sí cuida, sin pantalla.** Una orden por pedido, con un identificador que
  impide mandarla dos veces; un envío sin respuesta no se repite: se consulta su estado.
  Cada orden queda registrada. Fuente propia, con cupo e interruptor. Las herramientas que
  operan existen sólo para el token que viaja en un encabezado, nunca para el de lectura,
  que puede ir en la dirección.
- **La ruta es el MCP de IOL.** La puerta suma por nombre las herramientas medidas; la API
  REST sigue en `GET`.
- **Riesgo aceptado.** Un agente con acceso directo puede operar mal, por error o porque
  un texto lo engañó, y Torii no lo frena. Con el flujo de confirmación de IOL ese riesgo
  baja sin agregar nada a la app.
- **Las tenencias llegan al proveedor del agente.** Sigue valiendo el permiso por titular:
  apagado, sus filas no salen.
- **`F16-10` va primero** y suma que el agente pueda pedir una actualización de las
  cuentas: el horario lo pone su tarea programada, así que no hace falta Vercel Cron.

## Enmienda del 2026-12-28: «Al día» habla de las cuentas (`F16-03`, `F16-06`)

La primera lectura de emisores en Production tardó unos 30 segundos por empresa y dejaba
«Actualizando» más de diez minutos con las cuentas ya leídas en diez segundos. La página
ahora termina las cuentas, dice «Al día» y sigue con los emisores aparte, releyéndose una
sola vez al final. Sin ninguna tasa de caución leída, el motivo es `not_asked` (se pide de
11 a 17, con rueda), no que IOL no la informó.

## Enmienda del 2026-12-28: qué pasa si (`F16-11`)

`/patrimonio/escenarios` lee la cartera guardada con otros supuestos
(`wealth-scenarios-1.0.0`). No hay migración, tabla ni pedido de red: el servidor arma a
qué reacciona cada tenencia y el navegador recalcula al escribir, así que ningún supuesto
viaja ni se guarda.

1. **Un bono en dólares se descuenta pago por pago**: valor guardado × P(TIR + suba) ÷
   P(TIR). La TIR sale del precio al que IOL lo valúa, pasado a MEP, y no del catálogo,
   que puede ser de otra rueda. Sin cambios el factor es exactamente 1.
2. **La suba suma cada cosa una vez**: tasa de Estados Unidos, más el riesgo país si es
   público o el spread de las ON si es privado, más el extra del petróleo si el emisor
   produce petróleo o le da servicio. El spread se mide sobre esa tasa.
3. **El petróleo usa una lista declarada** (`oil-issuers-1.0.0`, por CUIT) además del
   sector de IOL, que rotula «Energía» a varias petroleras. No toca acciones ni CEDEAR.
4. **Los pesos pierden lo que sube el dólar.** El CER recupera la parte que se declara que
   pasa a precios y el dólar linked, toda: supone que el mayorista sube igual que el MEP.
5. **Acciones y CEDEAR** caen lo que se escribe, en dólares. Nunca una beta.
6. **Un default paga el recupero sobre el capital y los corridos**, no sobre el precio. Si
   no se puede calcular lo que debe, va sobre el valor de hoy y la fila lo dice. El emisor
   en default no recibe además los otros cambios.
7. **Lo que no se puede revaluar queda igual y se nombra.** Un fondo se mueve sólo con su
   moneda, porque no se lee qué tiene adentro. Tampoco se revalúa una TIR fuera de −5 a
   100 %: es algo que vence en días o una ficha que no va con el precio.

Los seis de entrada (`scenario-presets-1.0.0`) son supuestos redondos y editables, no una
medición: +1 punto de tasas; +5 de riesgo país con +2 en las ON; +30 % del dólar con la
mitad a precios; −30 % en acciones y CEDEAR; +3 puntos a las petroleras; y el mayor emisor
privado sin pagar, con 35 % de recupero. Quedan afuera las tasas en pesos, el arrastre
automático de un escenario a otro (se combinan a mano) y el default de todo un grupo.

## Enmienda del 2026-12-28: cómo se opera (`F16-13`)

Medido con el owner presente y sin mandar ninguna orden. El MCP de IOL (v3.4.4) tiene tres
modos que cada titular elige en su página:

| Modo                    | Qué ofrece IOL                                                                   | Torii                      |
| ----------------------- | -------------------------------------------------------------------------------- | -------------------------- |
| «Sólo lectura»          | Leer                                                                             | Lee; no prepara órdenes    |
| «Confirmar operaciones» | Validar devuelve un enlace; las herramientas que mandan una orden **no existen** | Lee y prepara              |
| «Automático»            | Mandar sin confirmar                                                             | No lee ni prepara: rechaza |

1. **Torii prepara y el titular confirma en la página de IOL.** `validate_order` responde un
   enlace de un solo uso que vence a los **tres minutos**, un rechazo con sus mensajes o el
   pedido de una declaración jurada. Torii pasa eso al agente. No hay pantalla ni botón en
   Torii, como pidió el owner. «Automático» queda afuera por nombre: los términos de IOL
   (9.5) prohíben mandar una orden sin una confirmación explícita previa.
2. **Sólo herramientas que validan.** La fuente `iol-mcp-orders` admite `validate_order`,
   `validate_caucion`, `validate_fci_subscription` y `validate_fci_redemption`, con 30
   pedidos por día e interruptor propio; salen de los 450 de `iol-mcp`, que baja a 420, y el
   total sigue en 800. Cancelar, poner un stop, aceptar una declaración o cambiar el modo
   quedan afuera: IOL los ejecuta en el momento, sin enlace.
3. **Una orden por pedido** (`iol-orders-1.0.0`). El agente manda un `requestId`; el pedido
   se anota en `wealth_order_requests` **antes** de llamar (migración `0017` de la base de
   trading). El mismo identificador no vuelve a salir. La misma orden con otro identificador
   tampoco, mientras su enlace se pueda confirmar: confirmar dos la duplicaría.
4. **Una respuesta perdida no se reintenta.** Validar no manda nada: si quedó un enlace,
   nadie lo vio y vence solo. `list_orders` muestra lo pedido y las operaciones que IOL tiene
   de la última semana, que es donde se ve si una orden entró.
5. **El enlace no se guarda ni se loguea.** Quien lo tiene confirma. Sólo se acepta uno de
   `/confirm/` en el host de IOL: el de `/settings/` cambia el modo de la cuenta.
6. **Quién puede pedir.** El token completo y un titular con el permiso prendido, que se
   vuelve a mirar al anotar. El token de lectura no ve estas herramientas.
7. **Qué se puede pedir.** Compra o venta a mercado o con límite, colocar una caución y
   suscribir o rescatar un fondo. Sin stops ni caución tomadora. `rationale`, que IOL pide
   para su analítica, no se manda.

**Sin medir:** la respuesta de la caución y de los fondos. IOL describe la misma que la de
una orden; otra forma da `schema_changed` y no entrega nada.

Leer acepta los modos «Sólo lectura» y «Confirmar operaciones»; el código `not_read_only`
pasa a ser `access_mode_refused`.

## Enmienda del 2026-12-28: a dónde llegamos (`F16-12`)

`/patrimonio/proyeccion` proyecta la cartera guardada más un aporte por mes, en dólares de
hoy (`wealth-projection-1.0.0`). El navegador recalcula al escribir y sólo «Guardar»
escribe: una revisión append-only en `wealth_projections` (migración `0018` de la base de
trading), de la cartera junta, sin motivo que completar.

1. **Los números los declaran los titulares.** Torii no trae ninguno puesto. Al lado va lo
   que se sabe (`projection-references-1.0.0`): el S&P 500 con dividendos en la historia
   guardada, la prima implícita más la tasa de Damodaran, la TIR de los bonos en dólares
   que se tienen, la mediana de las ON del catálogo y los fondos de liquidez en dólares.
   Una referencia que falta no se muestra. La meta de inflación es la que publica la
   Reserva Federal; sigue sin haber fuente de inflación de Estados Unidos.
2. **Tres casos, siempre en orden.** Cada clase tiene que rendir igual o más de un caso al
   siguiente, y al menos una tiene que variar: nunca sale una línea sola.
3. **La cuenta.** El rendimiento se escribe en dólares corrientes y se le descuentan la
   inflación y el costo por año. El aporte entra a fin de mes, crece con la inflación y
   paga la compra, igual que un cobro reinvertido. No cuenta impuestos.
4. **El reparto** es el objetivo del Plan y se mantiene siempre; sin Plan, el de hoy.
5. **Cobros** son el dividendo y todo lo que rinden la renta fija y la liquidez.
   Gastarlos deja el capital de la renta fija quieto en dólares corrientes, así que la
   inflación lo achica: la página lo muestra.
6. **Objetivos.** Un capital o una renta por mes en tantos años. La renta es lo que se puede
   sacar sin que el capital pierda poder de compra. Lo que falta es aporte extra por mes,
   desde ahora; si el caso no le gana a la inflación, ningún aporte alcanza y se dice.
7. **Sin todas las cuentas leídas o sin MEP** no hay proyección: partir de un total parcial
   daría un camino falso.

El asistente todavía no lee la proyección. Quedan afuera un aporte que cambie en el tiempo,
retiros y un reparto distinto según los años que falten.

## Enmienda del 2026-12-28: el plan y la proyección se retiran

El owner probó `/patrimonio/plan` y `/patrimonio/proyeccion` con las cuentas conectadas y
decidió sacarlos: pedían cargar demasiados números y mostraban información que no usa. Los
análisis y los planes los hacen sus agentes de IA, que leen Torii por el MCP. Esta enmienda
reemplaza la decisión 6 y las enmiendas de `F16-05` y `F16-12`.

1. **Qué sale.** Las dos páginas, la política de los titulares, el reparto de aportes, los
   topes, los escalones de vencimiento y los supuestos de rendimiento. En «Renta fija» sale
   la tarjeta «Escalera de ON», que dependía del plan.
2. **En el MCP** (`portal-mcp-tools-2.3.0`) salen `wealth:plan` y `simulate` sobre un aporte.
   El agente arma el plan con lo que ya lee: tenencias, cobros, rendimiento, plata quieta y
   bonos. `request_order` no cambia.
3. **En Telegram** (`wealth-alerts-1.1.0`) sale el aviso de un tope pasado. Quedan el cobro
   demorado, la cuenta a reconectar y la plata quieta.
4. **La base.** La migración `0019` de la base de trading borra `wealth_policies` y
   `wealth_projections`, y se niega si alguna tiene filas. Se aplica **después** del deploy,
   porque el código anterior las lee. `wealth_alerts` sigue admitiendo `limit`, por lo que ya
   se avisó.
5. **Hacia adelante.** Una pantalla de patrimonio funciona sin que haya que completar nada.
   Antes de sumar un formulario, se mira si alcanza con darle el dato al agente.
