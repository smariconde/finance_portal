# ADR 0093: patrimonio familiar — dos titulares, cuentas de IOL en sólo lectura y un plan de aportes

- Estado: **propuesta** (2026-12-22, ajustada el 2026-12-23 con el objetivo del
  owner). La acepta el owner al cerrar `F16-01`, con la tabla de lo medido.
- Fecha: 2026-12-22
- Alcance: abre la Fase 16. Al aceptarse enmienda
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

`F16-01` mide las dos puertas y el owner elige **una** por cuenta. La preferida
es el MCP como transporte, porque es la única en la que IOL impide operar y en
la que Torii nunca ve una contraseña. Se elige REST sólo si al MCP le falta
algo que la fase necesita y no se puede reconstruir.

- **Si es MCP:** OAuth con PKCE; la puerta de egress admite `POST` a un único
  recurso y **mira qué herramienta se pide**: sólo una lista declarada de
  lectura, fijada por un test. Al conectar y en cada sesión se comprueba que
  ninguna herramienta que opera esté expuesta; si aparece una, la conexión se
  corta con `write_tools_exposed`.
- **Si es REST:** la puerta admite `GET` en `/broker/accounts/`,
  `/broker/assets/` y `/broker/market-data/`, y `POST` sólo en `/auth/token`.
  La contraseña se escribe una vez, se cambia por el refresh token y no se
  guarda ni se loguea. Queda aceptado por escrito que un token filtrado puede
  operar.

En los dos casos el código no tiene tipos para órdenes, los tokens se sellan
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
precio entra en un pedido por panel, de IOL o de data912 según lo que mida
`F16-01`, y nunca se mezclan las dos en una misma lectura. ON hard dollar,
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

- El MCP está pensado para asistentes. IOL puede cambiar sus herramientas o no
  admitir un cliente propio; `F16-01` lo prueba antes de construir encima.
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
