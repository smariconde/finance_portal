# Captura de inmuebles

La extensión del perfil Inmuebles de Brave lee cada ficha y listado de un
portal declarado que se abre y los envía al portal
([ADR 0089](../architecture/adr/0089-real-estate-intelligence-cordoba.md)).
Este runbook cubre instalarla, conectarla, actualizarla, frenarla, revocarla,
congelar una página como corpus y regenerar el mapa base de `/inmuebles/mapa`.

## Perfil dedicado

Un perfil de Brave sin sesión en ningún portal: un bloqueo no puede alcanzar
la cuenta de Mercado Libre ni la de Mercado Pago.

1. Ícono de perfil (arriba a la derecha) → **Añadir perfil** → «Inmuebles».
2. Sin sincronizar ni iniciar sesión en ningún portal desde ese perfil.

## Instalar

```sh
pnpm extension:build
```

En el perfil Inmuebles: `brave://extensions` → **Modo desarrollador** →
**Cargar desempaquetada** → `extensions/listings/.output/chrome-mv3`. El ID
tiene que ser `gmhcgoihkkneboibeanlkemldaalnikk`: lo fija la `key` del
manifest, y el endpoint rechaza cualquier otro origen.

## Conectar

El endpoint existe sólo en modo `personal` con `CAPTURE_TOKEN` válido
(base64url de al menos 32 bytes):

```sh
openssl rand -base64 32 | tr '+/' '-_' | tr -d '='
```

- **Local**: `CAPTURE_TOKEN=…` en `.env.local` y `pnpm dev`. En el popup,
  **Conexión**: portal `http://127.0.0.1:3000/`, el token y el bypass vacío.
- **Production**: `CAPTURE_TOKEN` en las variables de Production de Vercel
  (nunca en Preview, `TM-14`). En el popup: portal
  `https://finance-portal-flame.vercel.app/`, el token y el secreto de bypass
  de Vercel.

El popup se cierra al cambiar de ventana: cargar la conexión en dos vueltas
(portal y token, **Guardar**; después el bypass, **Guardar**), porque un campo
vacío conserva lo guardado. El bypass que ya usa el MCP del owner sirve:

```sh
python3 -c "import json,os;print(json.load(open(os.path.expanduser('~/.claude.json')))['mcpServers']['portal']['headers']['x-vercel-protection-bypass'],end='')" | wl-copy
curl -s -o /dev/null -w "%{http_code}\n" -H "x-vercel-protection-bypass: $(wl-paste)" https://finance-portal-flame.vercel.app/api/inmuebles/captura
```

`405` es un bypass válido (la ruta sólo acepta `POST`); `302` o `401` es que
Vercel no lo aceptó y el pedido no llegó al portal. El token de Production
está en `.env.capture-production.local` (ignorado por git):
`wl-copy < .env.capture-production.local`.

El ítem «Captura de inmuebles» de `/configuracion` dice si la ruta está
abierta. Copiar el token sin mostrarlo:

```sh
grep '^CAPTURE_TOKEN=' .env.local | cut -d= -f2 | wl-copy
```

Un campo vacío al guardar conserva el secreto anterior: el popup nunca lo
muestra.

## Usar

Navegar el portal a paso humano. Cada página que carga se lee sola; nada se
pide por fuera de lo que el owner abre. El popup muestra:

| Campo        | Qué dice                                                      |
| ------------ | ------------------------------------------------------------- |
| En cola      | Capturas que esperan al endpoint; «descartadas» si se llenó   |
| Último envío | Cuándo el endpoint aceptó un lote                             |
| Estado       | «Al día» o la falla con nombre                                |
| Hoy          | Páginas, avisos, desafíos y rechazos por portal (día de BA)   |
| Resultados   | Avisos nuevos, revisiones, vistos sin cambios, fuera de orden |

Lo guardado se ve en `/inmuebles`.

## Fallas

| Estado en el popup                         | Qué hacer                                                                |
| ------------------------------------------ | ------------------------------------------------------------------------ |
| Falta la conexión                          | Completar **Conexión**                                                   |
| Token o bypass inválido                    | Revisar `CAPTURE_TOKEN` y el bypass; recargar la extensión no hace falta |
| El portal no sirve capturas (modo o token) | El runtime no es `personal` o no tiene `CAPTURE_TOKEN`                   |
| Tope diario alcanzado                      | Esperar al día siguiente (UTC); lo visto queda en la cola                |
| Portal no disponible / Sin red             | Nada: reintenta cada cinco minutos, o **Enviar ahora**                   |
| Lote rechazado por su forma                | Un adapter roto: ver el log `listing-capture` con su `X-Request-Id`      |

Un **desafío** (Cloudflare, captcha) no se resuelve: se cierra la pestaña. El
popup lo cuenta; dos días seguidos es motivo para dejar el portal.

## Un aviso que ya no está

En la ficha del portal, **Ya no está**: el aviso sale de la lista, el mapa y los
comparables y conserva su historia. **Sigue publicado** lo deshace. No es
**Excluir**, que es para lo que nunca fue la venta de una propiedad.

El barrido lo hace solo cuando Remax contesta «No se encuentra propiedad con
slug …»; el popup lo cuenta en **dados de baja**. Si el aviso reaparece en una
búsqueda, vuelve solo.

## Barrido programado

`listing-sweep-1.5.0`: una vez por día, entre las 08:30 y las 11:30 de Buenos
Aires, la extensión abre una pestaña en segundo plano (sin foco) y recorre hasta 25 páginas por
portal a paso humano. Orden: los seguidos, las fichas que pide el portal
(`GET /api/inmuebles/barrido`: la cartera activa y los mejores candidatos sin
ficha, hasta 10), la primera página de cada búsqueda —las del adapter, venta
y alquiler en Capital, **siempre**, más las guardadas—, fichas de lo que nadie vio
en diez días y la rotación, que llega a la última página de cada búsqueda. La mitad
de las páginas va a búsquedas. Una ficha que no se pudo leer no se repite por diez
días.
Las búsquedas que cambian poco —en La Voz, cocheras, locales y oficinas— se turnan:
dos páginas por día entre todas, cada una por la siguiente.
Si el portal no responde los pedidos, barre igual sin ellos. Necesita Brave abierto con el perfil Inmuebles; si a esa
hora estaba cerrado, corre al abrirlo ese mismo día.

| En el popup             | Qué hace                                                                  |
| ----------------------- | ------------------------------------------------------------------------- |
| Pausar / Reanudar       | Frena el barrido del portal hasta reanudarlo                              |
| Barrer ahora            | Corre sin esperar la hora; relanza un día detenido, nunca uno con desafío |
| Reactivar tras desafíos | Aparece después de dos días seguidos con desafío                          |
| Seguir este aviso       | En una ficha: se revisa todos los días (hasta 20)                         |
| Guardar esta búsqueda   | En un listado: se suma a las del adapter, por «más recientes» (hasta 10)  |
| Páginas por día         | Baja el tope de 25; nunca lo sube                                         |

Cerrar la pestaña del barrido lo detiene por el día. Un desafío bloquea el
portal por el día; dos días seguidos lo pausan.

### «Bloqueado hoy» y «Detenido»

El popup dice por qué se cortó el barrido del día:

| Estado                                 | Causa                                               | Qué hacer                                                             |
| -------------------------------------- | --------------------------------------------------- | --------------------------------------------------------------------- |
| Bloqueado hoy: desafío del portal      | Cloudflare o un captcha en una página               | Nada: no se resuelve ni se relanza. Mañana vuelve a su hora           |
| Pausado: desafíos dos días seguidos    | Dos días seguidos con desafío                       | Abrir el portal a mano; si navega normal, **Reactivar tras desafíos** |
| Detenido: captura apagada en el portal | El kill switch (`503`, `X-Capture-State: disabled`) | Ver **Frenar**; **Barrer ahora** después de habilitarla               |
| Detenido: tope diario del portal       | `inmuebles-captura` llegó a 300 en el día UTC       | Esperar; lo visto queda en la cola                                    |
| Detenido: token o bypass inválido      | `401`/`403` del portal o de Vercel                  | Ver **Revocar**: el token del popup no es el del entorno              |
| Detenido: el portal no recibe capturas | Runtime no `personal` o sin `CAPTURE_TOKEN`         | Revisar el entorno del portal                                         |
| Detenido: se cerró la ventana          | Se cerró la ventana del barrido                     | **Barrer ahora**                                                      |

Un día **bloqueado** nunca se relanza con **Barrer ahora**: insistir contra un
desafío es lo que hace que un portal cierre la puerta.

## Frenar

```sh
pnpm ingestion:sources --source inmuebles-captura --disable --reason "…" --apply
```

## Revocar

Si el token pudo filtrarse o se deja de usar un perfil:

1. Generar uno nuevo:

   ```sh
   openssl rand -base64 32 | tr '+/' '-_' | tr -d '='
   ```

2. Reemplazar `CAPTURE_TOKEN` en `.env.local` (y reiniciar `pnpm dev`) o en las
   variables de Production de Vercel y redesplegar. Desde ese momento el token
   viejo recibe `401`.
3. En el popup, **Conexión**: pegar el nuevo y **Guardar**. Lo que se capturó
   mientras tanto quedó en la cola y se envía solo.

Para dejar de recibir capturas sin rotar nada alcanza con **Frenar**. Quitar la
extensión de `brave://extensions` borra su cola y su configuración.

## Actualizar

Después de cambiar el código de la extensión: `pnpm extension:build` y ↻ en
`brave://extensions`. **Una compilación vieja sigue andando sin avisar**: la
búsqueda de alquiler entró el 2026-11-30 a las 19:11 y la extensión cargada
era de las 15:43, así que Production tuvo cero alquileres hasta recargarla.

Reiniciar Brave **no** alcanza, ni siquiera subiendo `version`: el perfil sigue
corriendo el service worker que tiene guardado (`Service Worker/ScriptCache`) y
Preferences conserva la versión vieja. El 2026-12-19 La Voz no barrió porque la
caché era del 18/12 a las 12:11, previa al adapter, después de dos reinicios. La
recarga ↻ en `brave://extensions` (perfil «Inmuebles»), o sin tocar el navegador:
cerrarlo (`pkill -x brave`), apartar `Profile 1/Service Worker` —sólo guarda
workers; la cola y el token viven en `Local Extension Settings`—,
`systemctl --user restart omarchy-browser-prewarm.service` y
`brave --profile-directory="Profile 1"`. Así barrió La Voz ese mismo día. Para comprobarlo:
`sweep:<portal>` de cada adaptador aparece en el storage de la extensión en el
primer chequeo después de su hora.

Cuando el cambio toca lo que la captura manda (como `portalSequence` en
`F13-16`), el orden es servidor primero —con su migración en Neon—, y recién
después compilar y recargar: el contrato de Production es estricto y rechaza
un campo que no conoce.

Lo mismo con `coverPhotoUrl` (`F13-18`, adapter `remax-ng-state-1.3.0`):
migración `0077` primero. Las fotos aparecen a medida que el barrido vuelve a ver
cada aviso, unos seis días para toda la ciudad.

Lo mismo con las bajas (`F13-33`, adapter `remax-ng-state-1.4.0`): migración
`0079` y servidor primero.

Lo mismo con `rentalTerms` (`F15-16`, adapters `remax-ng-state-1.6.0` y
`lavoz-next-1.1.0`): migración `0092` y servidor primero.

Lo mismo con `saleObject` (`F13-26`, adapter `remax-ng-state-1.2.0`):
migración `0070` en Neon y servidor desplegados antes de recargar la
extensión. Para ver qué propone la regla después de un barrido:

```sql
select reason, phrase, count(*)
from re_listing_exclusions
where basis = 'rule' and decision = 'propose'
group by 1, 2 order by 3 desc;
```

Para comprobar que la extensión cargada es la nueva, contar después del
barrido del día:

```sql
select r.operation, count(distinct r.listing_id),
       count(distinct l.listing_id) filter (where l.portal_sequence is not null)
from re_listing_revisions r join re_listings l using (listing_id)
where r.recorded_at > now() - interval '1 day'
group by 1;
```

Con la extensión nueva aparecen avisos `rent` y avisos con número.

## Congelar una página como corpus

1. En la página abierta, **Exportar página** en el popup (queda en
   Descargas).
2. En seco y después escribiendo:

   ```sh
   pnpm inmuebles:corpus --file ~/Downloads/remax-ar-….json --name casa-centro
   pnpm inmuebles:corpus --file ~/Downloads/remax-ar-….json --name casa-centro --write
   ```

3. Revisar el `.expected.json` contra la página y buscar contacto en el
   archivo reducido antes de commitear. El exportado crudo no se copia: borrarlo
   de Descargas.

## Mapa base

`/inmuebles/mapa` dibuja los avisos sobre un extracto propio de Córdoba
(`cordoba-basemap-1.0.0`): Protomaps sobre OpenStreetMap (ODbL), servido desde
`public/maps/` por rangos HTTP del mismo origen, sin proveedor de teselas ni
cambios en la CSP. Se regenera a mano, rara vez (calles nuevas, otro recorte):

```sh
gh release download --repo protomaps/go-pmtiles --pattern 'go-pmtiles_*_Linux_x86_64.tar.gz'
tar xzf go-pmtiles_*_Linux_x86_64.tar.gz pmtiles
./pmtiles extract https://build.protomaps.com/AAAAMMDD.pmtiles public/maps/cordoba.pmtiles \
  --bbox=-64.33,-31.54,-64.04,-31.29 --maxzoom=14
sha256sum public/maps/cordoba.pmtiles && stat -c %s public/maps/cordoba.pmtiles
```

`AAAAMMDD` es un build reciente de `build.protomaps.com`. Después, actualizar
`build`, `sha256` y `bytes` (y `bounds` si cambió el recorte) en
`src/modules/real-estate/domain/cordoba-basemap.ts`: un test recalcula el hash
y lee la cabecera. El extracto de 2026-11-30 pesa 2,9 MB.

Las tipografías (`public/maps/fonts/`, Noto Sans, SIL OFL) vienen de
`protomaps/basemaps-assets`; el estilo no usa sprites. El worker de MapLibre
(`public/maps/maplibre-gl-worker.mjs`) es copia exacta del paquete instalado:
al actualizar `maplibre-gl`, el test falla hasta copiarlo de nuevo:

```sh
cp node_modules/maplibre-gl/dist/maplibre-gl-worker.mjs public/maps/
```
