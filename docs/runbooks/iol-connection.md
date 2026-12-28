# Conexión con IOL

Runbook de `F16-02` ([ADR 0093](../architecture/adr/0093-family-wealth-read-only-iol.md)).
Todo se hace desde `/configuracion/patrimonio`. Torii lee, y desde `F16-13` prepara las
órdenes que pide el agente del owner; las confirma el titular en la página de IOL.

El repositorio es público. No pegues acá, en un issue ni en una captura el
nombre de un titular, su usuario, un número de cuenta ni un monto.

## Dos accesos

|                | Cuenta                                             | Renta fija                                      |
| -------------- | -------------------------------------------------- | ----------------------------------------------- |
| Qué lee        | Saldos, posiciones, historia y movimientos         | Fichas de bonos y ON, iguales para todos        |
| Por dónde      | MCP de IOL                                         | API REST de IOL                                 |
| Cómo se entra  | En la página de IOL                                | Usuario y contraseña en Torii                   |
| Quién          | Cada titular, una vez                              | Cualquiera, cuando quieran actualizar           |
| Cuánto dura    | Se renovó tras 12 horas sin uso; sin tope conocido | 20 minutos desde el último uso                  |
| ¿Puede operar? | Según el modo que eligió el titular en IOL         | El acceso podría; la puerta de Torii no lo deja |

## Qué hace falta

La base de trading y su clave, las mismas de
[Schwab](schwab-connection.md). IOL no agrega variables.

| Variable               | Para qué                                                            |
| ---------------------- | ------------------------------------------------------------------- |
| `TRADING_DATABASE_URL` | Guarda titulares, conexiones selladas y eventos                     |
| `TRADING_SECRET_KEY`   | Deriva la subclave que sella los tokens y la que identifica cuentas |

Si falta alguna, la página dice cuál y el resto del portal sigue.

Antes de desplegar, aplicá las migraciones que falten:

```bash
pnpm db:trading:status:neon    # sólo lectura; sale con 1 si falta alguna
pnpm db:trading:migrate:neon
```

## Conectar una cuenta

1. Agregá al titular con un nombre y la moneda en la que opera.
2. **Cerrá la sesión de IOL de otra persona en ese navegador**, o usá una ventana
   privada. Si quedó abierta, IOL autoriza esa cuenta sin preguntar.
3. «Conectar», elegir si el asistente puede leer lo suyo, y «Ir a IOL».
4. El titular ingresa en la página de IOL y autoriza. El modo es de su cuenta: ver
   [Operar desde el agente](#operar-desde-el-agente).
5. IOL vuelve a Torii, que comprueba el modo y de quién es la cuenta antes de guardar
   nada. La fila queda en «Conectada».

La autorización sirve una vez y vence a los diez minutos. Fuera de Vercel sólo
funciona por https en esta máquina: `pnpm dev:https`.

Del número de cliente queda un HMAC, que impide conectar otra cuenta sobre el mismo
titular o la misma cuenta en dos titulares.

## Actualizar la renta fija

«Renta fija» → usuario y contraseña de IOL. Abre 20 minutos de lectura de precios
y fichas; después abrí `/patrimonio/renta-fija/catalogo` y dejala abierta hasta que
termine: la primera vez son unos 140 pedidos. La contraseña viaja una vez, a IOL, y no se guarda ni se
loguea.

## Desconectar, apagar el asistente y borrar

- **Desconectar** borra los tokens guardados de los dos accesos. El de la cuenta se
  revoca además desde IOL. La API no documenta cómo: si sospechás una filtración,
  cambiá la contraseña.
- **Asistente:** se prende sólo al conectar la cuenta y se apaga cuando quieras.
- **Borrar** quita al titular, sus conexiones y todo lo leído en una transacción.
  Queda una fila con la fecha, sin decir de quién era.

## La cartera

`/patrimonio` muestra lo guardado y después le pide a IOL sólo lo que falta. La
primera vez trae un año de patrimonio y diez años de movimientos; la página se va
completando sola.

- **«Falta una parte»**: el ⓘ dice de quién, qué y el código. «Reintentar» vuelve a
  pedir sólo lo que falló.
- **`access_mode_refused`** (antes `not_read_only`): la cuenta está en «Automático» o en
  un modo desconocido. No se leyó nada; cambialo en IOL. No hace falta reconectar.
- **`schema_changed:…`**: IOL cambió una respuesta. Lo que sigue al código es el
  camino de claves; con eso se corrige el parser, sin mirar valores.
- **`error_tool`**: IOL rechazó la consulta. Su mensaje no se guarda.
- **«No coincide con IOL»**: el ⓘ da la diferencia en pesos.
- **`mass_change_guard`**: más de un décimo de los movimientos dejó de venir y no se
  escribió nada. Mirá en IOL si es cierto antes de tocar algo; no hay un comando
  para aceptarlo.

Los movimientos leídos por el MCP no traen comisión ni IVA: quedan sin informar.

## Operar desde el agente

Torii no tiene pantalla para esto. El agente, con el token completo del MCP, llama a
`request_order` y recibe un enlace de IOL.

1. El titular pone su cuenta en **«Confirmar operaciones»** en la página de IOL. Con «Sólo
   lectura», Torii lee y no prepara nada; con «Automático», tampoco lee.
2. Tiene prendido el permiso del asistente en `/configuracion/patrimonio`.
3. El agente consulta, y **recién cuando el titular está listo** pide la orden: el enlace
   vence a los tres minutos y sirve una vez.
4. El titular lo abre, revisa y confirma en IOL. Sin eso no hay orden.
5. `list_orders` dice si IOL la tiene.

- **`link_open`**: ya hay un enlace vigente para esa misma orden. Esperá a que venza.
- **`already_requested`**: ese `requestId` ya se usó. No se volvió a pedir.
- **`failed`**: IOL no dio una respuesta que sirva. No se reintenta sola y no hay orden.
- **Frenar todo:** `pnpm trading:sources --source iol-mcp-orders --disable --reason "…" --apply`.
  Las lecturas siguen.

Cancelar, poner un stop o aceptar una declaración jurada se hace en IOL.

## Kill switch y cuota

Topes por día, sumando las cuentas: `iol-mcp` 420, `iol-mcp-orders` 30,
`iol-mcp-oauth` 100, `iol-api` 220 e `iol-oauth` 30. Se administran en la base de trading:

```bash
pnpm trading:sources
pnpm trading:sources --source iol-mcp --disable --reason "…" --apply
```

Apagar `iol-mcp-oauth` frena autorizaciones y renovaciones; `iol-mcp`, las lecturas
de cuentas y de la tasa de caución; `iol-oauth` e `iol-api`, lo mismo para la renta fija.
Los fondos comunes son otra fuente, `cafci-planilla`, con 6 pedidos por día. Los
balances de los emisores salen de `cnv-emisoras` (260) y sus calificaciones de
`fix-scr` (40).

## Si algo falla al conectar

| Qué dice la página                    | Qué hacer                                                                                      |
| ------------------------------------- | ---------------------------------------------------------------------------------------------- |
| La autorización venció o ya se usó    | Empezá de nuevo, en el mismo navegador de principio a fin                                      |
| El acceso quedó en «Automático»       | En IOL elegí «Sólo lectura» o «Confirmar operaciones» y volvé a conectar                       |
| Se autorizó otra cuenta               | Cerrá la sesión de IOL en ese navegador y repetí                                               |
| No se pudo comprobar de quién es      | IOL no devolvió la historia, o le falta el último día guardado. Probá más tarde                |
| IOL no aceptó el ingreso (renta fija) | Revisá usuario y contraseña. Una cuenta con segundo factor puede responder lo mismo: sin medir |
| Reconectar                            | IOL rechazó la renovación. Torii deja de llamar hasta una conexión nueva                       |
| Una referencia al lado del mensaje    | Buscala en el log; trae el resultado o el tipo de error, nunca un valor                        |

## Qué falta medir

- La respuesta de IOL a una caución y a un fondo.
- Cuánto aguanta una conexión sin uso más allá de 12 horas.
- Si los saldos por plazo son tramos o acumulados: si son acumulados, «No coincide
  con IOL» lo va a decir.
