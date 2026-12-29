# ADR 0094: ahorros personales — la cartera de Balanz, leída por una extensión

- Estado: aceptada (2026-12-29)
- Fecha: 2026-12-29
- Alcance: Fase 17, `F17-02` y `F17-03`.
- Relacionadas: [ADR 0076](0076-schwab-read-only-account-trading-journal.md) (la base de las
  cuentas), [ADR 0078](0078-owner-read-only-mcp.md) (derechos del asistente),
  [ADR 0089](0089-real-estate-intelligence-cordoba.md) (la otra extensión),
  [ADR 0093](0093-family-wealth-read-only-iol.md) (patrimonio familiar).

## Contexto

El owner quiere seguir en Torii sus ahorros personales, que están en Balanz, sin cargar nada
a mano. No se encontró una API ni un MCP oficial, y los mails sólo traen un enlace. Son una
cartera aparte: no suman a Trading ni a Patrimonio.

Se midió con `balanz-measure-1.0.0` sobre la cuenta real, sin guardar nada en el repositorio:

- La página pide todo por `fetch`, a su propia dirección, en JSON. No hizo falta escuchar
  `XMLHttpRequest`.
- **Cartera** (`estadodecuenta`): tenencias con cantidad, precio, costo promedio y resultado;
  efectivo por moneda y plazo; dólar MEP y cable. Llega con sólo abrir Mi cartera.
- **Movimientos** (`movimientos`): los del período elegido, tres meses por defecto. El
  `.xlsx` que baja Balanz trajo los de toda la cuenta, y en esos tres meses los dos coinciden
  fila por fila.
- **Evolución** (`evoluciondecartera`): el valor de cada día hábil en dólares desde la
  apertura.
- **Pagos futuros** (`bonos/flujoproyectado`): renta y amortización de los bonos en cartera.

Las cuentas cierran: tenencias más efectivo da el total de Balanz, con menos de un peso de
redondeo, en la medición y en la pantalla; la suma de los movimientos da el efectivo de cada
moneda al centavo; y la de compras, ventas y dividendos en acciones da la cantidad de cada
tenencia, sin ninguna diferencia.

## Decisión

1. **Una extensión aparte** (`extensions/savings/`), sólo en `clientes.balanz.com`. Al owner
   le alcanza con estar dentro de su cuenta: la extensión pide sola lo que falta, sin que
   tenga que abrir cada sección (pedido suyo del 2026-12-29). Con estos límites:
   - Sólo `GET`, y sólo a una lista cerrada de rutas de consulta: cartera, movimientos,
     evolución y pagos de bonos. Un test la fija. Ninguna ruta de órdenes, transferencias ni
     datos personales.
   - Usa la sesión que el owner ya abrió. La credencial se toma de un pedido de consulta de
     la propia página, vive en la memoria de esa pestaña y no se guarda, no pasa al resto de
     la extensión ni llega a Torii. La contraseña y el ingreso no se leen nunca.
   - Pide de a una ruta por vez y pocas veces por día. Si Balanz contesta que no, se detiene
     y no insiste.
2. **La cartera es la fuente de lo que se tiene; los movimientos, de cómo se llegó.** Cada
   lectura los concilia y muestra la diferencia, sin corregir ninguna de las dos.
3. **La historia entra una vez**, con el `.xlsx`. Después la
   completan los movimientos que pide la extensión, desde la última lectura.
4. **Reglas de los movimientos,** medidas:
   - Una operación en dólares son dos filas con el mismo boleto: la operación, y sus costos
     en pesos con precio `-1`. La cantidad cuenta una sola vez.
   - En un dividendo en efectivo o una renta, la cantidad nunca suma a la tenencia.
   - Los aportes y retiros son los recibos de cobro y comprobantes de pago sin ticker; con
     ticker, un recibo es un cobro de esa especie.
   - «Dólares C.V. 7000», «Dólares» y cable son tres saldos distintos.
   - Un tipo de movimiento desconocido se nombra y no entra en ninguna suma.
5. **El total se calcula en pesos** y se pasa a dólares con el MEP que publica Balanz. No se
   usa el total en dólares de Balanz: suma el dólar cable uno a uno con el MEP.
6. **Los números se leen de su texto original**, nunca a través de un `double`.
7. **Se guardan los datos leídos, no la respuesta entera**, en tablas propias de la base de
   las cuentas. El número de cuenta se guarda sólo como HMAC, y una cuenta distinta se
   rechaza.
8. **Torii recibe en una dirección propia**, con su clave, tope diario e interruptor, y exige
   el `Origin` de esta extensión.
9. **Derechos:** `owner_accepted`, sólo uso personal. Los términos de Balanz no se leyeron
   por decisión del owner del 2026-12-29: es su cuenta y se leen sólo sus datos. Publicar,
   exportar y mandar a la IA de Torii quedan `restricted`; el asistente del owner puede
   leerla.

## Consecuencias

- Ahorros se actualiza cuando el owner entra a su cuenta de Balanz. La página dice de cuándo es el dato y
  avisa cuando está viejo.
- La API no está documentada: si Balanz la cambia, la lectura se rechaza entera, se nombra
  qué cambió y queda lo anterior.
- El rendimiento se puede calcular desde la apertura, con aportes y valor diario propios de
  Balanz. Es `F17-03`.

## Descartado

Guardar la contraseña, leer los mails, una hoja mantenida a mano, y leer sólo lo que la
página muestra: obligaría al owner a recorrer las secciones cada vez.

## Enmienda del 2026-12-29 (`F17-02`)

- **Se abre una sola ruta, la cartera.** Movimientos, evolución y pagos de bonos se suman a la
  lista con `F17-03`, que es quien los usa.
- **La sesión se reconoce en una consulta que la propia página hace al entrar.** De ese pedido
  se copian tres encabezados y el número de cuenta, y sólo si Balanz lo aceptó.
- **Cadencia** (`savings-capture-cadence-1.0.0`): una lectura por hora como mucho, con la
  pestaña a la vista. Un rechazo (403 o 429) pausa seis horas y el botón no lo saltea; otra
  falla, media hora.
- **La lectura espera en el navegador** hasta que Torii la recibe. La reemplaza la siguiente.
- **La variación del día** es la que informa Balanz, y no se muestra si ese día entró o salió
  plata: no está medido cómo la cuenta.
- **Los saldos en dólares** entran por lo que valen en pesos. El cable en dólares MEP no es su
  nominal, y por eso el total puede diferir del que Balanz muestra en dólares.

## Enmienda del 2026-12-29 (`F17-03`)

- **Tres rutas:** se suman `evoluciondecartera` y `movimientos`. `bonos/flujoproyectado` no se
  abre: los pagos se calculan con las fichas que Torii ya lee de IOL, igual que en Patrimonio,
  y las emisiones de Ahorros se suman a las que se siguen.
- **La historia no entra con el `.xlsx`** (reemplaza a la Decisión 3): la trae la extensión, sin
  que el owner suelte ningún archivo. Una vez por día pide la evolución y los movimientos
  desde catorce días antes de lo último leído. La primera vez sigue hacia atrás, en ventanas de
  90 días —el rango que la página usa por defecto—, hasta la apertura de la cuenta.
- **Cadencia** (`savings-capture-cadence-1.1.0`): de a una consulta, con cinco segundos entre
  una y otra. Primero la cartera. Una falla en la historia la pausa seis horas y no frena a la
  cartera; un rechazo de Balanz frena todo.
- **Contrato** (`savings-history-1.0.0`): va por la misma dirección, con la misma clave y tope,
  y de a una parte. Tablas propias, migración de trading `0021`.
- **Los aportes se deducen.** Balanz publica el valor de cada día y lo ganado: lo que cambió el
  valor y no la ganancia es lo que entró o salió, en dólares y valuado por Balanz. Menos de
  US$ 5 es redondeo. Así una transferencia de títulos no cuenta como ganancia. El día en curso
  no entra, un feriado repite el último cierre, y un hueco de más de diez días corta el cálculo.
- **El rendimiento** usa el cálculo de Patrimonio (`wealth-twr-daily`, `wealth-xirr`), con el
  valor en dólares de Balanz. Es el único número en dólares suyo que se usa, y por eso el
  último día puede diferir un poco del total de la cartera.
- **Un movimiento no tiene número propio:** su identidad es su contenido más su orden entre los
  iguales. Uno que deja de venir dentro de una ventana se retira; si serían más de un cuarto,
  no se escribe nada (`mass_change`).
