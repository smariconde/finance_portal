# Conectar Ahorros con Balanz

`/ahorros` muestra la cuenta personal de Balanz del owner. Balanz no ofrece una API pública,
así que la cartera la lee una extensión del navegador mientras el owner está dentro de su
cuenta ([ADR 0094](../architecture/adr/0094-personal-savings-balanz-extension.md)). No hay
que abrir ninguna sección ni completar nada.

## Qué hace y qué no

- Corre sólo en `clientes.balanz.com` y le pide a Balanz **una sola consulta**, la cartera
  del día (`extensions/savings/capture/balanz-routes.ts`; un test fija la lista).
- Usa la sesión ya abierta. La credencial queda en la memoria de esa pestaña: no se guarda y
  no llega al resto de la extensión ni a Torii. La contraseña y el ingreso no se leen.
- Lee como mucho una vez por hora, con la pestaña a la vista. Si Balanz rechaza el pedido,
  espera seis horas.
- A Torii le manda la cartera reducida. Torii guarda la última de cada día y, de la cuenta,
  sólo un HMAC. Una cuenta distinta de la primera se rechaza.

## Puesta en marcha

1. **La clave.** Generarla y ponerla en `SAVINGS_TOKEN`, distinta de cualquier otra:

   ```bash
   openssl rand -base64 32 | tr '+/' '-_' | tr -d '='
   ```

   Va en `.env.local` y en Production de Vercel, nunca en Preview. También hace falta la base
   de las cuentas y `TRADING_SECRET_KEY` ([runbook](trading-database.md)).

2. **La tabla.** `pnpm db:trading:migrate` y, para Production, `pnpm db:trading:migrate:neon`
   antes de mergear.
3. **La extensión.** `pnpm extension:savings:build`. En el navegador donde se usa Balanz,
   abrir la página de extensiones, activar el modo desarrollador y cargar desempaquetada
   `extensions/savings/.output/chrome-mv3`. Si estaba la de medición, quitarla.
4. **La conexión.** Tocar el ícono y, en «Conexión con Torii», poner la dirección, la clave y,
   si es Production, el bypass de Vercel.
5. Entrar a Balanz. Si ya estaba abierto, recargar la página.

En `/ahorros`, «Última lectura» tiene que decir «Hoy» y «Coincide con Balanz».

## Si algo no anda

El popup dice qué pasó:

| Dice                                      | Qué hacer                                                                   |
| ----------------------------------------- | --------------------------------------------------------------------------- |
| Falta la conexión con Torii               | Completar el paso 4.                                                        |
| Abrí Balanz en esta pestaña y recargala   | La pestaña a la vista no es Balanz, o es de antes de instalar la extensión. |
| Se cerró la sesión de Balanz              | Volver a ingresar y tocar «Actualizar ahora».                               |
| Balanz rechazó el pedido                  | Esperar: la extensión no insiste hasta la hora que muestra.                 |
| Balanz cambió su respuesta                | Nombra el campo. Queda la última lectura buena; hay que ajustar el lector.  |
| Clave o bypass inválido                   | Revisar el paso 4.                                                          |
| Torii no recibe lecturas (falta su clave) | Falta `SAVINGS_TOKEN` en ese entorno, o el runtime está trabado.            |
| Torii no disponible, o sin conexión       | Nada: la lectura queda en el navegador y se reintenta cada 15 minutos.      |
| Es otra cuenta de Balanz                  | Torii sigue una sola cuenta. No guardó nada de la otra.                     |

## Apagarla

- **Una vez:** desactivar la extensión en el navegador.
- **Desde Torii:** `pnpm trading:sources --source balanz-ahorros --disable --reason "…" --apply`.
  Tope: 60 lecturas por día.
- **Clave filtrada:** cambiar `SAVINGS_TOKEN`. Sólo permite mandar una lectura, no leer nada.
