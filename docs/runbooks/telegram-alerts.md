# Alertas de inmuebles por Telegram

[ADR 0092](../architecture/adr/0092-real-estate-telegram-alerts.md), `F15-04`.
El servidor manda **un** mensaje por corrida de evaluación con novedades al
chat del owner. Con Brave cerrado no hay barrido y no llega nada.

## Crear el bot (una vez, lo hace el owner)

1. En Telegram, abrir **@BotFather**, mandar `/newbot`, elegir un nombre y un
   usuario que termine en `bot`. BotFather responde con el **token**
   (`123456789:AA…`). No se pega en el chat con el agente ni en el repo.
2. Abrir el bot nuevo y mandarle cualquier mensaje (`/start`): un bot no puede
   escribirle a alguien que nunca le escribió.
3. Saber el **chat id**: en el navegador,
   `https://api.telegram.org/bot<token>/getUpdates` muestra el mensaje de recién
   con `"chat":{"id":…}`. Ese entero es el chat id. (El portal nunca llama a
   `getUpdates`: la puerta sólo admite `sendMessage`.)

## Configurar

En Vercel, Production (nunca Preview, `TM-14`):

```bash
vercel env add TELEGRAM_BOT_TOKEN production    # pega el token
vercel env add TELEGRAM_CHAT_ID production      # pega el entero
```

Después, un deploy. En local van en `.env.local`, pero el barrido escribe en
Production: las alertas reales salen de ahí.

La primera corrida después de configurar no lista nada: guarda la base y manda
«Alertas activas» con cuántas casas pasan, casi pasan y seguís. Desde la
siguiente llega lo que cambie.

## Operar

```bash
pnpm ingestion:sources --source telegram-bot                                   # uso de hoy (tope 12)
pnpm ingestion:sources --source telegram-bot --disable --reason "…" --apply    # apaga las alertas
pnpm ingestion:sources --source telegram-bot --enable --reason "…" --apply
```

Cada corrida deja una fila en `re_alert_deliveries` (`baseline`, `empty`,
`sent`, `failed` con su código). El log de Vercel dice
`real estate alerts status=… lines=…`. Un envío `failed` no mueve la base: la
próxima corrida manda lo de las dos.

## Si el token se filtra

`/revoke` en BotFather, el token nuevo en Vercel y un deploy. Un token filtrado
sólo deja mandar mensajes a ese chat.

## Los avisos del patrimonio (`F16-10`)

Usan el mismo bot. Salen después de leer las cuentas de IOL, al abrir Patrimonio o cuando
el agente llama a `refresh_accounts`: cobro demorado, tope del plan pasado, cuenta a
reconectar y plata sin invertir antes de tres días o más sin liquidación. Nunca llevan
montos, instrumentos ni nombres. Cada hecho se avisa una vez (un tope, una vez por mes);
lo avisado queda como hash en `wealth_alerts`, en la base de trading. El log dice
`wealth alerts status=… count=…`.
