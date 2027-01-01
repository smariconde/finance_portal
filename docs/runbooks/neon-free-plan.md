# Volver al plan free de Neon

[ADR 0090](../architecture/adr/0090-database-transfer-budget.md), `F15-05`.
El plan free de Neon trae por mes **5 GB de transferencia**, 100 CU-hora de
cómputo y 1 GB de almacenamiento; al pasar la transferencia suspende la base
hasta el mes siguiente. El portal se pasó el 2026-12-11, el owner subió a
Launch el 2026-12-16 y quería volver el 2027-01-01. Ese día **no se cumplía**: la
semana del 25 al 31 midió 1.328 MB en Neon (5,7 GB a 30 días). `F15-29` bajó lo que
leen la ubicación y la evaluación de inmuebles; hay que medir siete días completos
desde su deploy.

## Cuándo bajar

Las cuatro, mirando `/configuracion/transferencia` y la consola de Neon:

1. **Siete días contados.** La pestaña dice «contado desde el …»; hacen falta
   siete días completos desde ahí.
2. **Ritmo de un mes ≤ 3,5 GB.** Es la meta, el 70 % del límite: deja 1,5 GB
   para un mes con más uso que la semana medida.
3. **El contador no se queda corto.** El portal cuenta lo que el runtime bajó,
   trabajos incluidos desde `F15-29`, y no los comandos corridos a mano. Comparar la semana con el historial por hora de
   Neon (abajo): si Neon marca más de un 15 % por encima, buscar qué falta
   antes de bajar.
4. **Cómputo y almacenamiento.** En la consola, el cómputo del mes a ritmo de
   30 días bajo 80 CU-hora (con la base despierta todo el día se midieron
   2,8–3,2 por día, ~90 al mes) y el almacenamiento bajo 0,8 GB (367 MB el
   2026-12-17, 503 MB el 2027-01-01 antes de dejar dos evaluaciones).

Si se cumplen, el owner baja el plan desde la consola de Neon (Billing). El
agente no cambia planes.

## Cómo medir con Neon mientras dure Launch

```bash
ORG=$(neon projects get flat-cherry-38721879 --output json | jq -r '.org_id // .project.org_id')
neon api "/consumption_history/v2/projects?org_id=$ORG&from=<desde>Z&to=<hasta>Z&granularity=hourly&project_ids=flat-cherry-38721879&metrics=public_network_transfer_bytes,compute_unit_seconds" \
  | jq '[.projects[0].periods[].consumption[] | {t: .timeframe_start, mb: ((.metrics[] | select(.metric_name=="public_network_transfer_bytes") | .value) / 1e6)}]'
```

Correrlo desde el checkout (mise fija Node 22) y nunca con `--output` que
imprima cadenas de conexión. En el plan free esta API no responde: desde ahí
la única cifra es la del portal y la consola.

## Achicar el archivo

Borrar filas deja el espacio libre para la tabla pero no lo devuelve. Después de un
borrado grande, `VACUUM FULL <tabla>` con `DATABASE_DIRECT_URL` lo devuelve; bloquea
esa tabla unos segundos.

## Lo que no hacer

- **Medir contra Production o contra una branch de Neon.** Gasta la misma
  cuota: una revisión en memoria contra Neon bajó cientos de MB. Medir en la
  base local o en una réplica (`finance_portal_replay`).
- **Ráfagas de deploys.** Cada deploy arranca instancias nuevas, y cada una
  paga su primera lectura entera de lo que abra (`/argentina` ~20 MB, un
  sector 4–13 MB).
- **Dejar un agente consultando el MCP sin tope.** Desde `F15-05` lo acota
  `mcp-transfer-budget` (300 MB por día desde `F15-27`; todos los días a tope serían
  9 GB por mes): al llegar, cada herramienta
  responde `transfer_budget_exhausted` y el resto sigue.
- **Cargas grandes a Neon a fin de mes.** Una carga inicial (una serie entera,
  un sector nuevo) cuesta lo que pesa más lo que la primera lectura baje;
  hacerla al principio de un mes deja margen.

## Si llega un aviso

- **70 %:** abrir `/configuracion/transferencia` y la tabla por día; buscar el
  día alto en `vercel logs` (`db-transfer bytes=…`) si todavía está en la
  ventana del log. Con el plan free, bajar el uso del resto del mes.
- **90 %:** al llegar a 5 GB Neon suspende la base y todo el portal muestra
  «Base personal no disponible» hasta el 1.º. Si hace falta seguir, el owner
  sube de plan; si no, evitar abrir `/argentina` y las matrices y apagar el
  MCP (`pnpm ingestion:sources --source portal-mcp --disable --reason "…" --apply`).

Los avisos salen por el bot de [alertas de inmuebles](telegram-alerts.md): sin
`TELEGRAM_BOT_TOKEN` y `TELEGRAM_CHAT_ID` quedan como «Sin bot» en la pestaña.
