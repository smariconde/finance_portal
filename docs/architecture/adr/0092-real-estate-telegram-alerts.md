# ADR 0092: alertas de inmuebles por Telegram — un mensaje por barrido, desde el servidor

- Estado: aceptada (2026-12-17)
- Fecha: 2026-12-17
- Alcance: Fase 15, `F15-04`.
- Relacionadas: [ADR 0009](0009-egress-boundary.md) (la puerta de red),
  [ADR 0020](0020-source-daily-budget-kill-switch.md) (tope diario y kill
  switch), [ADR 0033](0033-ai-layer-industry-resolution.md) (la puerta agrega
  la credencial), [ADR 0083](0083-consensus-estimates-forward-pe.md) (clave en
  la URL), [ADR 0089](0089-real-estate-intelligence-cordoba.md) (inmuebles y
  su enmienda de `F15-03`: la corrida de evaluación),
  [ADR 0090](0090-database-transfer-budget.md) (transferencia de la base).

## Contexto

El owner quiere enterarse de lo que cambia en el mercado de Córdoba sin abrir
el portal: lo que entra en «pasa» o «casi», lo que baja de precio entre lo que
sigue y lo que se va. Desde `F15-03` el mercado se evalúa una vez por cambio y
la corrida publica una fila por casa, así que comparar dos corridas es barato.

Dos hechos condicionan el diseño:

1. **Las novedades salen del barrido**, y el barrido corre en la extensión de
   Brave: con Brave cerrado no entra nada nuevo. El mensaje, en cambio, lo
   manda el servidor —el token no vive en el navegador—.
2. **La evaluación se encolaba sólo al abrir una página** (o con una decisión
   del owner), y al abrirla esperaba 15 minutos sin avistajes. Sin otro
   disparador la alerta llegaría recién al abrir `/inmuebles`, que es
   justamente lo que se quiere evitar.

Telegram ofrece un Bot API gratuito: un `POST` a
`https://api.telegram.org/bot<token>/sendMessage` con el `chat_id` y el texto.
El token **va en la ruta**, una forma de credencial que la puerta no conocía.

## Decisión

1. **Un destino, no una fuente.** `telegram-bot` entra al registro con
   `approved_personal` y derechos que sólo permiten el uso personal y el
   acceso automatizado: no se guarda nada de lo que Telegram responde, nada se
   muestra, exporta ni pasa a un modelo. Lo que sale —el mensaje— revela qué
   busca el owner, y por eso el envío es una decisión suya, no algo que la
   fuente conceda (`TM-15`).

2. **Un quinto tipo de credencial, `env_path`.** La allowlist admite un solo
   recurso exacto, `POST /sendMessage` en `api.telegram.org`, sin query ni
   redirects. El adaptador pide esa ruta **sin** el token; la puerta la
   autoriza así, lee `TELEGRAM_BOT_TOKEN` y recién después antepone
   `/bot<token>`. Un token con `/`, `%`, `.`, `?` o `#` se rechaza, así no
   puede cambiar a qué recurso apunta el pedido. En la cadena, en un log y en
   un error sólo aparece la ruta autorizada; si el transporte cita la URL, el
   token se reemplaza por `[redacted]` antes de subir (`TM-02`, `TM-08`).

3. **Tope y kill switch.** `telegram-bot` declara 12 pedidos por día: un
   mensaje por corrida con novedades, y hay a lo sumo una corrida por barrido
   o decisión del owner. `pnpm ingestion:sources --source telegram-bot
--disable` apaga las alertas sin tocar nada más (`TM-10`).

4. **El `chat_id` es una variable**, `TELEGRAM_CHAT_ID`, un entero; viaja en el
   cuerpo. Sin token o sin `chat_id` el paso no hace nada ni abre la tabla.

5. **Al publicarse una corrida, un mensaje** (`real-estate-alerts-1.0.0`). El
   ejecutor de la evaluación llama al paso de alertas después de publicar; una
   falla ahí no deshace ni falla la corrida. El paso compara la corrida con la
   **última base avisada**, no con la anterior, y dice, en este orden:
   - lo que entró en «pasa» o «casi», y lo que subió de «casi» a «pasa», con
     su negocio, hasta dónde cierra, su precio y el enlace a la ficha;
   - lo que entró en cada tesis del owner;
   - las bajas de precio, en la misma moneda, de lo que el owner sigue y de los
     candidatos;
   - lo que el owner sigue y ya no está.

   Lo que deja de pasar no se avisa: se ve al abrir la lista. Sin novedades no
   hay mensaje. Cada sección muestra hasta 8 líneas y el mensaje no pasa de
   3.800 caracteres (Telegram corta en 4.096): si no entra, se muestran menos
   líneas y se dice cuántas quedaron afuera; ninguna línea se corta. El texto
   va en el HTML de Telegram con todo lo del aviso escapado —dirección, barrio,
   nombre de la tesis— (`TM-12`), sin vista previa de enlaces.

6. **Deduplicado por corrida, con base móvil.** `re_alert_deliveries` guarda
   una fila por corrida (`run_id` primario): repetir el paso no repite el
   mensaje. La fila guarda el estado comparado (candidatos, seguidas y tesis:
   unos KB) sólo mientras es la última base; el texto del mensaje no se
   guarda, sólo su SHA-256. Un envío que falla queda `failed` sin estado y la
   base no se mueve: la próxima corrida dice lo de las dos. La primera corrida
   con Telegram configurado **no lista nada** —sería el mercado entero—: guarda
   la base y manda un mensaje corto con los conteos, que confirma que las
   alertas llegan.

7. **La extensión avisa que terminó.** Cuando un barrido termina entero y la
   cola de capturas y bajas quedó vacía, la extensión hace
   `POST /api/inmuebles/evaluacion`, sin cuerpo ni query, con las mismas
   puertas que la captura (modo, `Origin` de la extensión, `CAPTURE_TOKEN` y
   el tope de `inmuebles-captura`). El servidor encola la evaluación con el
   disparador `sweep_end`, que no espera los 15 minutos quietos, y la corre
   después de responder. Un aviso que no llega queda pendiente para el
   próximo vaciado. Una captura suelta del owner navegando no avisa: espera a
   la próxima apertura o al próximo barrido.

8. **Una segunda pasada a la tarde** (`listing-sweep-1.4.0`): tras una mañana
   que terminó entera, la extensión lee las dos primeras páginas de «más
   recientes» de venta a una hora sorteada entre las 17:00 y las 19:00 de
   Buenos Aires (la misma semilla determinista que la mañana), sin directivas
   ni fichas. Termina con su propio aviso, y por lo tanto con su corrida y su
   alerta. Un desafío o un endpoint apagado a la mañana no se insisten a la
   tarde.

## Consecuencias

- Con Brave cerrado no hay barrido, no hay novedades y no llega nada; con
  Brave abierto llegan a lo sumo dos mensajes por día más los que dispare una
  decisión del owner.
- La evaluación por fin de barrido suma una corrida por pasada, dentro del
  tope de 24 de `inmuebles-evaluacion`; leer la base de alertas es una fila de
  unos KB.
- Un token filtrado deja mandar mensajes al chat del owner y nada más: el bot
  no lee nada y la puerta no admite otro método. Revocarlo es `/revoke` en
  BotFather.
- La aceptación pide una semana de mensajes reales escrita en la evidencia:
  hasta entonces `F15-04` sigue en curso.

## Enmienda del 2026-12-27: avisos del patrimonio (`F16-10`)

El mismo bot, cupo e interruptor avisan de las cuentas de IOL (`wealth-alerts-1.0.0`).

- **Qué avisa** (el tope del plan se retiró el 2026-12-28, con el plan): un cobro de renta
  fija demorado, un tope del plan pasado, una cuenta que
  hay que volver a conectar y, el último día hábil antes de tres días o más sin
  liquidación, que hay plata sin invertir.
- **IOL no publica cuándo vence su acceso**, así que no se puede avisar antes: se avisa
  cuando ya hay que reconectar.
- **Sin montos, instrumentos ni nombres.** «Un emisor pasó el tope del plan.» El detalle
  está en Torii.
- **Una vez por hecho.** Se guarda sólo un hash y la clase en `wealth_alerts` (base de
  trading, `0016`). Un tope que sigue pasado se repite una vez por mes. Si Telegram falla,
  se libera y sale la próxima vez.
- **Cuándo corre:** después de poner las cuentas al día, por la página o por
  `refresh_accounts`. Sin una visita ni una tarea del agente no llega nada.
