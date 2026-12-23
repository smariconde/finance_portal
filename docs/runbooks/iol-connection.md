# Conexión con IOL

Runbook de `F16-02` ([ADR 0093](../architecture/adr/0093-family-wealth-read-only-iol.md)).
Cada titular conecta su cuenta desde `/configuracion/patrimonio`. Torii sólo lee:
la puerta admite `POST` en `/auth/token` y `GET` en `/broker/accounts/`,
`/broker/assets/` y `/broker/market-data/`, y un test fija esa lista.

El repositorio es público. No pegues acá, en un issue ni en una captura el
nombre de un titular, su usuario, un número de cuenta ni un monto.

## Qué hace falta

La base de trading y su clave, las mismas de
[Schwab](schwab-connection.md). IOL no agrega variables.

| Variable               | Para qué                                                            |
| ---------------------- | ------------------------------------------------------------------- |
| `TRADING_DATABASE_URL` | Guarda titulares, conexiones selladas y eventos                     |
| `TRADING_SECRET_KEY`   | Deriva la subclave que sella los tokens y la que identifica cuentas |

Si falta alguna, la página dice cuál y el resto del portal sigue.

Antes de desplegar, aplicá la migración `0009`:

```bash
pnpm db:trading:status:neon    # sólo lectura; sale con 1 si falta alguna
pnpm db:trading:migrate:neon
```

## Conectar

1. En `/configuracion/patrimonio`, agregá al titular con un nombre y la moneda en
   la que opera.
2. El titular escribe su usuario y su contraseña de IOL, y decide si el asistente
   puede leer lo suyo.
3. La página queda en «Conectada» con su vencimiento.

La contraseña viaja una vez, a IOL, y no se guarda ni se loguea. Del usuario
queda un HMAC, que impide dos cosas: conectar otra cuenta sobre el mismo titular
y usar la misma cuenta en dos titulares.

Torii renueva la conexión al usarla. IOL cambia el refresh token en cada uso y el
nuevo dura 30 días; nadie midió todavía si hay un tope desde el login. La página
avisa tres días antes.

## Desconectar, apagar el asistente y borrar

- **Desconectar** borra los tokens guardados. IOL no documenta cómo revocarlos de
  su lado: si sospechás una filtración, cambiá también la contraseña en IOL.
- **Asistente:** se prende sólo al conectar y se apaga cuando quieras.
- **Borrar** quita al titular, su conexión y sus eventos en una transacción. Queda
  una fila con la fecha, sin decir de quién era.

## La cartera

`/patrimonio` muestra lo guardado y después le pide a IOL sólo lo que falta. La
primera vez trae un año de patrimonio y todos los movimientos que IOL entregue,
así que tarda más; la página se va completando sola.

- **«Falta una parte»**: el ⓘ dice de quién, qué y el código. «Reintentar» vuelve a
  pedir sólo lo que falló.
- **`schema_changed:…`**: IOL cambió una respuesta. Lo que sigue al código es el
  camino de claves; con eso se corrige el parser, sin mirar valores.
- **`http_400:…`**: IOL rechazó el pedido. Lo que sigue es el parámetro que nombró.
- **«No coincide con IOL»**: el ⓘ da la diferencia en pesos.
- **`mass_change_guard`**: más de un décimo de los movimientos dejó de venir y no se
  escribió nada. Mirá en IOL si es cierto antes de tocar algo; no hay un comando
  para aceptarlo.

## Kill switch y cuota

Los topes son 100 pedidos por día para `iol-oauth` y 700 para `iol-api`, sumando
las dos cuentas. Se administran en la base de trading:

```bash
pnpm trading:sources
pnpm trading:sources --source iol-oauth --disable --reason "…" --apply
pnpm trading:sources --source iol-api --disable --reason "…" --apply
```

Apagar `iol-oauth` frena logins y renovaciones; apagar `iol-api`, las lecturas.

## Si algo falla

| Qué dice la página                     | Qué hacer                                                                                      |
| -------------------------------------- | ---------------------------------------------------------------------------------------------- |
| IOL no aceptó el ingreso               | Revisá usuario y contraseña. Una cuenta con segundo factor puede responder lo mismo: sin medir |
| IOL no respondió como se esperaba      | Es transitorio. El código al lado dice la causa                                                |
| Este titular ya tiene otra cuenta      | Usá el usuario de la primera vez, o borrá al titular y creálo de nuevo                         |
| Reconectar                             | IOL rechazó la renovación. Torii deja de llamar hasta un login nuevo                           |
| No se pudo guardar, con una referencia | Buscá esa referencia en el log; trae el tipo de error, nunca un valor                          |

## Qué falta medir

- Si los saldos por plazo son tramos o acumulados: si son acumulados, «No coincide
  con IOL» lo va a decir.
- El login con segundo factor.
- Cuánto vive de verdad un refresh token. La primera renovación en Production dio
  `401` unas cuatro horas y media después del login. Si se repite, comparar en
  `wealth_connection_events` cuánto pasó desde `connected` o `access_refreshed`.
