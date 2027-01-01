# ADR 0089: inmuebles de Córdoba — captura desde el navegador del owner y negocio a grandes rasgos

- Estado: aceptada (2026-11-27), propuesta el 2026-11-26 y revisada con el
  owner antes de aprobarla
- Fecha: 2026-11-27
- Alcance: Fase 13, `F13-01` a `F13-10`.
- Relacionadas: [ADR 0004](0004-personal-first-runtime.md) (runtime personal),
  [ADR 0005](0005-request-time-runtime-boundary.md) (el modo se resuelve en el
  request), [ADR 0009](0009-egress-boundary.md) (puerta de salida),
  [ADR 0018](0018-lighter-observation-rows.md) (una fila guarda sólo lo que no
  puede reconstruir), [ADR 0020](0020-source-daily-budget-kill-switch.md)
  (cuota diaria y kill switch), [ADR 0023](0023-frozen-sec-extracts-rights.md)
  (extractos congelados; esta ADR le hace una excepción),
  [ADR 0065](0065-bcra-monetary-catalog-vintages.md) (series del BCRA y tipo
  de cambio mayorista),
  [ADR 0078](0078-owner-read-only-mcp.md) (segundo secreto y bypass de Vercel
  para una superficie del owner), [ADR 0079](0079-new-data-since-last-visit.md)
  (lo nuevo desde la visita anterior), [ADR 0083](0083-consensus-estimates-forward-pe.md)
  (revisión sólo cuando algo cambia).

## Contexto

El 2026-11-26 el owner pidió sumar al portal una sección de inversión
inmobiliaria en Córdoba Capital: juntar avisos de venta de casas,
departamentos y terrenos, guardarlos y decidir con números:

1. **Si el precio está bien** para su ubicación y su tipo, y si viene bajando.
2. **Qué se puede construir** ahí según la normativa municipal.
3. **Qué conviene hacer**: cocheras mensuales, remodelar y revender, remodelar
   para vivir (Juniors, Rogelio Martínez), alquilar, o demoler y desarrollar.
   Y con qué margen se puede negociar.

Es un análisis **a grandes rasgos**: decide si un inmueble merece que el owner
lo mire en serio. Impuestos sobre la renta, tasas municipales, indexación de
contratos y la operatoria fina quedan afuera; el owner los analiza por su
cuenta cuando un caso le interesa.

El portal hoy valúa **empresas que cotizan**. Un inmueble no tiene filings ni
precio de mercado continuo. Lo que se comparte es la disciplina: identidad
versionada, observación con su fecha, fórmula determinista con versión y hash,
y provenance a la vista.

### La restricción que ordena el diseño

Los portales argentinos no publican API de avisos. Lo medido el 2026-11-26
con `curl` sin sesión:

| Host                            | `robots.txt`                  | Lectura de la búsqueda            |
| ------------------------------- | ----------------------------- | --------------------------------- |
| `remax.com.ar`                  | `403 {"message":"Forbidden"}` | `403`                             |
| `zonaprop.com.ar`               | `301` a Cloudflare            | Cloudflare challenge              |
| `www.argenprop.com`             | `403` (CloudFront)            | `403`                             |
| `inmuebles.mercadolibre.com.ar` | `403`                         | `403`                             |
| `www.properati.com.ar`          | `403`                         | `403`                             |
| `mudafy.com.ar`                 | `200`, 660 bytes              | `200`, con `sitemap_listings.xml` |

Desde un servidor no hay camino. Desde un navegador real, sí: el mismo que el
owner usa para mirar avisos.

## Antecedentes

- **PropertyWebScraper** (código abierto) mantiene mapas de campos por portal y
  extensiones que capturan la página que el usuario ya abrió: el parser vive en
  el repositorio y el servidor recibe un objeto cerrado.
- **WXT** (MIT, 0.21.x) es el framework por defecto para extensiones MV3:
  entrypoints por archivo, Vite y salida para Chrome y Brave desde el mismo
  código. Plasmo lleva más de un año sin release.
- **AVM inmobiliarios** publican una banda, no un número. La banda es lo que se
  copia.
- **El Observatorio del Mercado Inmobiliario de IDECOR** releva ofertas desde
  2017 y publica mapas de valor de la tierra urbana y de alquileres. Es un
  oráculo y un insumo posibles; se mide cuando toque su slice.

## Decisión 1 — uso personal, en el navegador del owner, sin que el portal lo distinga

La extensión es de **uso personal** y los datos son del owner. Por decisión
del owner no se leen ni se citan los términos de uso de los portales: la
extensión mira lo que el owner miraría, al ritmo en que lo miraría, en su
propio navegador. Las filas de esas fuentes en el registro son
`owner_accepted`, sin cláusula citada, y `publicDisplay`, `export` y
`aiTransfer` quedan `restricted`: los datos no salen del portal personal.

El objetivo operativo es **pasar desapercibido**, y eso se logra pareciéndose
a una persona, no peleando con el sitio:

- **Perfil dedicado** de Brave o Chrome, sin sesión iniciada en ningún portal:
  un bloqueo no puede alcanzar la cuenta de Mercado Libre ni la de Mercado
  Pago del owner.
- **Una pestaña, en serie, a paso humano**, con pausas largas intercaladas y
  sin ráfagas.
- **Un desafío detiene ese portal por el día.** Un Cloudflare challenge o un
  CAPTCHA significan que el sitio ya sospecha; insistir es lo que convierte una
  sospecha en un bloqueo. No se resuelven desafíos, no se usan proxies, no se
  rota IP ni se falsea la huella del navegador: no por pudor, sino porque son
  exactamente las señales que delatan a un robot.

## Decisión 2 — extensión WXT/MV3, cargada desempaquetada, nunca en una tienda

`extensions/listings/` con WXT, TypeScript y Manifest V3, cargada como
extensión desempaquetada en el perfil dedicado de Brave o Chrome. No se publica
en la Chrome Web Store: no hace falta revisión, política de privacidad ni
permisos mínimos para un tercero. Actualizar es `pnpm extension:build` y
«Recargar» en `brave://extensions`.

### Cómo lee una página

Cada adapter lee en orden y declara qué base usó (`parse_basis`):

1. **JSON-LD** (`schema.org`) si la página lo publica.
2. **Estado embebido** de la aplicación (`__NEXT_DATA__`,
   `__PRELOADED_STATE__` o equivalente).
3. **Selectores de CSS** (`portal-selectors-1.0.0`), como último recurso.

Los datos estructurados cambian mucho menos que el HTML. Si ninguna base cierra
el contrato, la captura se rechaza por nombre y lo ya guardado sigue
leyéndose.

### El agente mira el portal antes de escribir su parser

Antes de fijar un adapter, el agente abre el portal en Brave o Chrome
—Playwright con el navegador instalado y un perfil propio, o Claude in
Chrome— y mide: qué datos estructurados hay, qué campos publica la ficha y
cuáles el listado, cuántos avisos por página, cómo pagina, cómo se ve un
desafío. Lo medido queda en el slice y se congela como captura reducida
(Decisión 10).

### Captura al ver y barrido programado

- **Captura al ver** (`F13-02`). Todo aviso o listado que el owner abre en el
  perfil se captura.
- **Barrido programado** (`F13-03`), encendido por defecto, en su propio slice
  y sólo después de medir con la captura al ver con qué frecuencia aparecen
  desafíos. `chrome.alarms` una vez por día de Buenos Aires con jitter de ±90
  minutos; una ventana propia; prioridad por cola —avisos seguidos, búsquedas
  guardadas por «más recientes», fichas sin ver hace tiempo para confirmar su
  estado, y el resto rotando—; tope de **25 páginas por portal por día** que
  sólo puede bajar; cursor persistido, así que un Chrome cerrado a mitad del
  barrido retoma desde ahí; cobertura medida y mostrada.

  Tres interruptores independientes: el popup, el tope guardado y el kill
  switch del endpoint. Un desafío detiene el portal por el día («bloqueado»);
  dos días seguidos bloqueado lo pausan hasta que el owner lo reactive.

### Cómo se agrega un portal

Un adapter y una línea en `portals/registry.ts`, que es la única lista. El
manifest deriva los `host_permissions` de ahí. Un test falla si un adapter no
declara un campo obligatorio del contrato, si su `match` se solapa con otro o
si un selector obligatorio está vacío.

### Envío

`POST /api/inmuebles/captura`, con el patrón de dos secretos de la ADR 0078:
bypass de Vercel y `Authorization: Bearer <CAPTURE_TOKEN>`. Lo envía el
service worker, nunca el content script. Sólo en modo `personal`, esquema
cerrado, tope diario de filas, idempotente por
`(fuente, id externo, hash del contenido)`, y sin componer nada en un runtime
trabado. Si el endpoint no responde, la extensión encola y reintenta después.
Alternativa sin red: exportar un JSON y `pnpm inmuebles:import`.

## Decisión 3 — cuatro identidades; una revisión sólo cuando algo cambia

Con la misma lógica que `legal_entity → security → listing → listing_symbol`:

- **`re_parcel`**: la parcela catastral, versionada. Una subdivisión o fusión
  cierra una versión y abre otra.
- **`re_property`**: la unidad que se vende (casa, departamento, terreno,
  cochera). Su vínculo con la parcela es una **afirmación con confianza**
  (Decisión 6), porque casi ningún aviso publica la nomenclatura.
- **`re_listing`**: el aviso, con clave `(fuente, id externo)`. Lleva su
  `first_seen_at` y su `last_seen_at`.
- **`re_listing_revision`**: append-only, y **sólo cuando algo cambia**
  (precio, moneda, superficie, estado o hash del contenido). Volver a ver un
  aviso igual sólo mueve `last_seen_at`.

Dos reglas de ausencia:

- **No aparecer en un barrido no es una baja.** El barrido es parcial. Un aviso
  pasa a `removed` sólo cuando su ficha responde «finalizado» o `404`; lo que
  no se vio queda como «no visto desde».
- **Una republicación no es un aviso nuevo para el análisis.** Cuando el mismo
  inmueble vuelve con otro ID, la deduplicación lo une y los días publicados
  cuentan desde la primera aparición. La republicación misma es una palanca de
  negociación.

## Decisión 4 — deduplicación con huellas calculadas en el navegador

La misma casa publicada por tres agencias se reconoce con huellas que la
extensión calcula y envía, sin guardar texto ni fotos:

- **dHash** de las primeras fotos, calculado en el service worker con la CDN
  de fotos del portal en `host_permissions`.
- **SimHash** de la descripción normalizada, que tolera la reescritura de
  cada agencia.
- **Dirección normalizada** por Georef y superficie.

`listing-dedup-1.0.0` puntúa con pesos versionados; arriba del umbral alto
afirma el vínculo; en la franja media deja un candidato que el owner confirma
o descarta desde la ficha. La dispersión de precios entre duplicados es una
señal propia.

## Decisión 5 — el precio publicado no es el precio de cierre

Todo lo capturado es **precio de oferta**. El motor de comparables devuelve un
**intervalo predictivo para esa unidad** —p25, p50 y p75 de USD/m² dados sus
atributos— y el percentil del aviso dentro de él. No es la distribución del
barrio ni un «precio objetivo». La banda se valida contra avisos que el modelo
no vio: un rango p25–p75 tiene que contener alrededor de la mitad de ellos.
Junto a la banda van los ocho comparables más cercanos, con sus diferencias,
porque para negociar se usan avisos concretos y no coeficientes.

El descuento de cierre es un supuesto (`closing-discount-1.0.0`) y cada caso
se muestra con 0, 5 y 10 %. Mudafy midió una mediana de 0 % en noviembre de
2026, pero es una sola inmobiliaria.

## Decisión 6 — ubicación: la dirección con número manda

La ubicación perfecta no existe, pero una dirección con número alcanza para
cruzar la parcela, el barrio y la ordenanza:

1. Dirección con altura → **Georef** (`/direcciones`, provincia Córdoba,
   departamento Capital), que normaliza la calle y devuelve coordenadas. Es una
   fuente nueva del servidor: entra en el registro, la allowlist y la cuota
   antes de su primer pedido, y normaliza en lotes.
2. El pin del portal, si existe, es otra evidencia. Un pin compartido por
   muchos avisos es el centro del barrio, no la casa.
3. Punto en polígono contra las capas de barrio, parcela y patrón urbanístico.

`location-precision-1.0.0` nombra el resultado: `address_geocoded`,
`portal_pin`, `portal_pin_shared` o `neighborhood_only`. Una distancia grande
entre el geocodificado y el pin se marca. El barrio sale del polígono, nunca
del texto que escribió la agencia.

## Decisión 7 — la zonificación declara su confianza y alimenta la envolvente

`zoning-resolution-1.0.0` devuelve patrón urbanístico, FOS, FOT, altura máxima
y usos admitidos, con la norma, la fecha de observación y su confianza:
`official_query` (el owner consultó al municipio), `official_map` (capa
publicada por el municipio o IDECOR), `corridor_inferred` o `unknown`. Sólo
`official_query` es documento oficial y la ficha lo dice. `unknown` no se
completa: el caso se muestra con sensibilidad de FOT.

`buildable-envelope-1.0.0` convierte eso en metros construibles. Es el insumo
del caso desarrollo y lo que hace comparable un terreno con una casa vieja.

Qué capa se lee —IDECOR, Mapas Córdoba o los mapas que el municipio digitalizó
con IDECOR— se mide en el slice.

## Decisión 8 — cinco casos, deterministas y a grandes rasgos

Cada caso es una corrida con versión y hash y una sensibilidad sobre sus dos
variables más fuertes. Las fórmulas viven en
[`docs/real-estate/market-model.md`](../../real-estate/market-model.md).

- **`deal-parking-1.0.0`**: inversión baja sobre el **lote**: demoler parte
  o toda la construcción, tinglado dentro del FOS, portón y autos. Plazas,
  alquiler de cochera de la zona y ocupación; rendimiento sobre el total y
  repago de lo invertido encima del lote. Sólo si el patrón admite cocheras.
- **`deal-flip-1.0.0`**: compra, obra y tenencia contra la venta como producto
  **terminado**; ganancia, margen y precio de equilibrio.
- **`deal-livein-1.0.0`**: lo que cuesta la casa terminada contra comprar una
  ya hecha en la misma zona, en dólares y en meses de alquiler.
- **`deal-rental-1.0.0`**: rendimiento bruto y neto de alquilarla hoy.
- **`deal-develop-1.0.0`**: demoler y construir lo que admite la parcela.
  **Incidencia** (USD por m² construible) y **valor residual del lote** (lo
  máximo que conviene pagar). Es lo que dice si una casa vale más como terreno.
  Con una **etapa previa de cocheras** opcional: comprar, explotar el lote con
  el tinglado unos años y desarrollar después, comparado con desarrollar ya y
  con cuánto de la espera paga la cochera.

Simplificaciones deliberadas:

- Costos de compra y de venta como **dos porcentajes** con su rango medido
  (`transaction-costs-cordoba-1.0.0`), más la comisión. Sin desglose por
  impuesto.
- Gastos operativos como **un porcentaje** del ingreso. Sin impuestos sobre la
  renta, sin tasas municipales y sin indexación.
- Costo de obra anclado en el **ICC-Córdoba** (costo por m² de la Dirección
  General de Estadística y Censos) con un multiplicador por alcance
  (`remodel-scope-1.0.0`). Los valores de cada parámetro se investigan al
  hacer el slice, no se fijan antes.
- Un monto en pesos pasa a dólares al **tipo de cambio oficial mayorista del
  BCRA** (Comunicación A 3500) guardado por la Fase 9: el del día o el último
  publicado antes, con 7 días como máximo, y se nombra. Decisión del owner: el
  oficial antes que el CCL.

## Decisión 9 — la negociación se registra; el portal no contacta a nadie

`re_negotiation` guarda ofertas, contraofertas, fechas y resultado.
`negotiation-leverage-1.0.0` calcula un rango de oferta, un punto de retirada
y las palancas con su cifra: días publicado, bajas, republicaciones,
dispersión entre duplicados y percentil en la banda. Son cifras con origen; no
hay guion ni mensajes.

## Decisión 10 — excepción a la ADR 0023: capturas reales reducidas en el repositorio

Por decisión del owner, esta fase congela **capturas reales** de cada portal
en el repositorio como oráculo del parser, aunque los portales no tengan
derechos `allowed`. Es una excepción acotada a la Fase 13: cada captura pasa
por un reductor versionado (`listing-corpus-reducer-1.0.0`) que borra
teléfonos, correos, nombres de particulares, URLs de fotos y scripts que no
son datos, y queda fijada por `sha256` en un manifiesto con su fecha. La ADR
0023 sigue valiendo para todo lo demás.

## Decisión 11 — la superficie abre con lo que cambió

`/inmuebles` abre con lo nuevo desde la visita anterior (patrón ADR 0079):
avisos nuevos debajo del p25 de su banda, bajas de precio, republicaciones y
bajas confirmadas, filtrado por las búsquedas del owner. La ficha suma notas
de visita estructuradas (humedad, estructura, orientación, ruido), que
alimentan el alcance de obra.

El mapa es MapLibre con un archivo **PMTiles** de Córdoba servido como asset
propio: sin teselas de terceros en cada render, sin cuota y sin egress. Las
capas de IDECOR, si se usan, las carga el navegador como overlay.

## Decisión 12 — base de análisis, módulo propio

Tablas `re_*` en la base de análisis con la próxima migración libre, y
`src/modules/real-estate/` como dominio puro: no importa el motor de empresas
ni frameworks. No va a la base de trading. El endpoint de captura es una
frontera nueva y su superficie entra al threat model en `F13-02`.

## Fuera de alcance

- Comprar, vender, alquilar o contactar a nadie.
- Tasaciones con validez legal o bancaria: todo es _screening_ y se rotula así.
- Impuestos sobre la renta, IVA, Ingresos Brutos, tasas municipales,
  indexación de alquileres y sendero de tipo de cambio: son operatoria y el
  owner los mira por su cuenta.
- Publicar la extensión en una tienda.
- Alquiler temporario, fideicomisos y pozo: candidatos, no slices.
- Otras ciudades.
- Publicar o exponer los datos fuera del portal personal.

## Decisiones del owner

2026-11-26:

1. La captura es una extensión sobre el navegador del owner, no un bot en un
   servidor.
2. Los casos que importan son cocheras, remodelar y revender, y remodelar para
   vivir; la renta tradicional se suma como costo de oportunidad.
3. Alcance: Córdoba Capital, casas, departamentos y terrenos.
4. Empezar por Remax y sumar portales midiendo cada uno.
5. Es una fase especial, separada del motor de empresas.
6. El barrido programado va encendido por defecto, con tope, jitter y pausa.
7. Agregar un portal es un adapter y una línea en el registro.

2026-11-27:

8. Se congelan capturas reales reducidas en el repositorio (Decisión 10).
9. La extensión es de uso personal: sin tienda ni política de privacidad.
10. Una revisión sólo cuando algo cambia.
11. No se leen los términos de uso de los portales; la extensión los navega
    como el owner, sin que lo distingan.
12. Sin impuestos, tasas ni indexación: el análisis es a grandes rasgos.
13. La ubicación sale de la dirección con número, cruzada con el mapa y la
    ordenanza.
14. El barrido programado va en un slice propio, después de la captura al ver,
    y lo más robusto posible; el agente usa Brave o Chrome para medir cada
    portal antes de fijar su parser.
15. Qué fuente oficial se usa para parcelas, zonificación y valor de la tierra
    se decide en el slice que la necesita.
16. Fase aprobada el 2026-11-27.
17. Los pesos pasan a dólares al tipo de cambio oficial mayorista del BCRA,
    no al CCL.
18. Los valores de los parámetros (m² por plaza, costos de demolición y
    tinglado, eficiencia vendible, margen del desarrollador, gastos,
    multiplicadores de obra) se investigan durante la fase, en el slice que
    los usa.

## Consecuencias

- La Fase 13 comparte con la valuación de empresas sólo las convenciones.
- Un portal que cambia sus datos estructurados o su HTML rompe su adapter por
  nombre; lo guardado sigue con su fecha.
- Si Chrome está cerrado o el barrido apagado, el mercado se congela y la
  ficha lo dice: la frescura es una consecuencia de la captura.
- Ninguna cifra de un caso es una tasación: es la cuenta mínima para decidir
  si vale la pena mirar más.
- La zonificación nunca es verdad: es una lectura fechada con confianza, y un
  FOT mal leído se ve en la sensibilidad.

## Enmienda del 2026-11-27: el agente mide con Claude in Chrome (`F13-02`)

Decisión del owner al arrancar `F13-02`. La Decisión 2 dejaba abierto cómo mira
el agente un portal («Playwright … o Claude in Chrome»); queda así:

- **Claude in Chrome primero**, en el Brave del owner. Un Playwright que
  arranca un navegador limpio es lo que un portal distingue de una persona;
  la extensión de Claude maneja el Brave de todos los días. Playwright con
  `/usr/bin/brave` y un perfil propio queda como alternativa.
- **El perfil del owner, con sus sesiones**, para medir. La regla del perfil
  dedicado sin sesión (Decisión 1) se deja de lado **para la medición del
  agente** en esta fase: es poca navegación, a paso humano, y no hace clic en
  contactar ni en formularios. La extensión de captura sigue la Decisión 1.
- **Un modelo de bajo costo navega**: la medición la hace un subagente Haiku
  que extrae con `javascript_tool` (JSON-LD, estado embebido, selectores,
  pedidos de red) y escribe los extractos en el scratchpad de la sesión, nunca
  en el repositorio; el agente principal lee sólo esos archivos para fijar el
  adapter. Un desafío no se resuelve: el subagente saca la captura y termina.
- Brave no es un navegador que Claude Code configure solo: el manifiesto del
  host nativo (`com.anthropic.claude_code_browser_extension.json`) que
  `claude --chrome` escribe en `~/.config/google-chrome/NativeMessagingHosts/`
  se copia a `~/.config/BraveSoftware/Brave-Browser/NativeMessagingHosts/`.

## Enmienda del 2026-11-27: la captura al ver, medida en Remax (`F13-02`)

Lo que el slice fijó al construir la extensión y el endpoint:

- **Remax es Angular con render en el servidor.** Cada página trae
  `<script id="ng-state">` con las respuestas de su propia API ya resueltas
  —`findBySlug/<slug>` en la ficha, `findAllWithEntrepreneurships` con 24
  avisos en el listado—, bajo claves que son hashes inestables: el adapter las
  busca por la URL `u`. JSON-LD sólo trae un `BreadcrumbList`, así que la base
  es `embedded_state` (`remax-ng-state-1.0.0`). La tarjeta abre la ficha en
  otra pestaña y el paginador recarga: leer el estado al cargar alcanza, sin
  interceptar pedidos.
- **El ID es el uuid del aviso** (`id` en la ficha, `entityId` en la
  tarjeta); el `id` numérico de la tarjeta no existe en la ficha. Remax no
  publica fecha de publicación ni barrio, redondea la altura a la centena
  («Rincón 1900») y usa `floors` para el edificio, no la unidad: `floor` queda
  `null`. Un tipo con prefijo (`departamento_penthouse`, `casa_duplex`) toma
  el del prefijo; un galpón queda afuera por nombre.
- **El endpoint acepta sólo a la extensión.** `POST /api/inmuebles/captura`
  exige `Origin: chrome-extension://<ID>`, con el ID fijado por la `key`
  pública del manifest (sin clave privada: una extensión desempaquetada no se
  firma), además del bypass de Vercel y `CAPTURE_TOKEN` (otro token que el del
  MCP, validado con su misma regla). Una página web no puede mandar ese
  origen aunque robe el token. A diferencia del MCP, que rechaza todo
  `Origin`, acá el origen es la credencial de la extensión.
- **Lotes de hasta 50 capturas**, cada una validada por separado: una rota se
  rechaza nombrando campo y motivo y las demás se aplican. El tope diario es
  de pedidos (`inmuebles-captura`, 300 por día, 15.000 avisos como mucho) y es
  también el kill switch. Reenviar es idempotente (`out_of_order`), así que
  un fallo a mitad de lote se resuelve reenviando el lote entero.
- **La cola local** (`listing-capture-queue-1.0.0`) guarda hasta 2.000
  capturas, descarta lo más viejo si se llena y lo cuenta, y reintenta cada
  cinco minutos con `chrome.alarms`. El popup muestra la cola, el último
  envío o su falla con nombre, y las páginas, avisos, rechazos y desafíos del
  día.
- **SimHash y rasgos ya en `F13-02`.** `description-simhash-1.0.0` y
  `listing-features-1.0.0` se calculan en el navegador desde la primera
  captura, porque entran en el hash del contenido: agregarlos después habría
  creado una revisión espuria por aviso. Los dHash de las fotos quedan para
  `F13-05`, que decide cómo entran sin revisar todo lo guardado.
- **El corpus lo exporta la extensión.** «Exportar página» en el popup baja la
  página tal como la leyó el adapter; `pnpm inmuebles:corpus` la pasa por
  `listing-corpus-reducer-1.0.0`, que trabaja con **lista blanca** (sólo las
  claves que el parser lee, sin descripción, contacto ni URLs de fotos) y la
  fija por `sha256` junto con su lectura esperada.

Medido el 2026-11-27 en Córdoba Capital, entre el subagente (dos pasadas de
medición) y el owner en el perfil Inmuebles: 157 avisos de los listados, 32
fichas, 187 revisiones, 0 desafíos y 44 envíos aceptados.

## Enmienda del 2026-11-27: el barrido programado (`F13-03`)

`listing-sweep-1.0.0` vive en la extensión, no en el servidor: el servidor
nunca sale a un portal. Lo que el slice fijó:

- **La hora** se sortea por día y portal con un hash (FNV-1a), no con
  `Math.random`, entre las 08:30 y las 11:30 de Buenos Aires: un service worker
  que se reinicia no cambia la hora. Una alarma cada 15 minutos pregunta si
  toca; si Brave estaba cerrado a esa hora, el barrido corre al abrirlo ese
  mismo día. Un día que pasó entero no se recupera.
- **El paso**: 8 a 15 s entre páginas y, cada 5 a 8 páginas, una pausa de 45 a
  120 s, también sorteados por paso. Un service worker MV3 muere tras 30 s sin
  eventos, así que las esperas cortas corren en el worker y las pausas largas
  quedan anotadas en la corrida y las despierta `chrome.alarms`.
- **El plan** del día se arma al empezar y se guarda con su cursor: seguidos,
  primera página de las búsquedas guardadas (o la declarada por el adapter si
  no hay ninguna), fichas sin revisar hace más de 7 días y, con lo que sobra,
  un tercio de páginas profundas (con un cursor que sigue al día siguiente) y
  el resto fichas vistas sólo en una tarjeta. Nunca más de 25 páginas por
  portal; el tope guardado sólo baja. Seguidos hasta 20, búsquedas hasta 10.
- **Una pestaña en segundo plano**, no una ventana propia (corrección del
  owner el mismo día, en Omarchy): en Hyprland no hay ventanas minimizadas y
  una ventana nueva entra en el mosaico del escritorio. La pestaña se abre sin
  foco en una ventana del perfil Inmuebles —una ventana nueva sólo si el
  perfil no tiene ninguna— y su ID vive en `storage.session`, porque el worker
  que despierta de una pausa larga no tiene memoria: la primera versión
  perdía el ID y abría una ventana por página. El barrido reusa la captura al
  ver: espera el mismo `page_read` o `challenge_seen` del content script de
  esa pestaña (30 s como mucho, cada espera con su propio plazo); las
  pestañas del owner nunca cuentan como visitas del barrido. Cerrar la
  pestaña del barrido lo detiene por el día.
- **Frenos**: el owner pausa desde el popup; un desafío bloquea el portal por
  el día y dos días seguidos lo pausan hasta reactivarlo; el endpoint apagado
  responde `503` con `X-Capture-State: disabled`, y eso, un tope diario
  agotado, un token o bypass inválido o la ventana cerrada por el owner
  detienen el barrido del día. «Barrer ahora» no espera la hora sorteada y
  relanza un día detenido, nunca uno con desafío.
- **Cobertura** en el popup: estado, páginas y avisos del día, búsquedas
  cubiertas, seguidos, la ficha más vieja sin revisar y los avisos conocidos.

En Production la extensión necesita el bypass de Vercel además de
`CAPTURE_TOKEN`; el que ya usa el MCP del owner sirve.

## Enmienda del 2026-11-28: ubicación, parcela y zonificación (`F13-06`)

Medido antes de fijar las reglas, sobre los 364 avisos de Remax guardados en
Production, y decidido con el owner a la vista de la tabla:

- **La altura de Remax es la cuadra.** 300 de 364 direcciones traen la altura
  redondeada a la centena («Rincón 900»); Georef resuelve 224 y el punto queda
  a una mediana de 80 m del pin (p90 238 m). En casas, PH y terrenos con
  terreno publicado, la parcela del punto geocodificado coincidió en
  superficie (±10 %) en **0 de 115** casos; la del pin, en 72 de 141. Decisión
  del owner: una altura múltiplo de 100 es `address_block` —ubica la cuadra y
  el barrio, nunca la parcela— y el pin propio manda. Una altura exacta sigue
  siendo `address_geocoded`, como decía la Decisión 6. La designación de lote
  o manzana no se le pregunta a Georef: confundió «Mza 111» con «MENDOZA 111».
- **Pin compartido** es el mismo pin en avisos con **otra** dirección (el
  centro de un country: Docta, «Manzana 108», «Colectora RN 20»); el mismo pin
  con la misma dirección es el mismo edificio y sigue siendo `portal_pin`
  (decisión del owner).
- **La parcela se afirma sólo si coincide.** `parcel-match-1.0.0`: una parcela
  bajo el punto con la superficie del aviso a ±10 % es `matched`; un
  departamento, oficina, local o cochera toma la parcela del edificio
  (`building_parcel`); una superficie que no coincide (cocientes de hasta
  1.577×: parcelas madre de countries) queda candidata y la envolvente usa el
  terreno del aviso. 69 de 364 pines caen en la calle, sin parcela. El owner
  pidió que el barrio y la zona se lean igual: salen del mejor punto que haya,
  con o sin parcela.
- **Capas elegidas.** IDECOR publica la Ocupación del Suelo de la
  Municipalidad (`idecor:CBA_Ordenanza_8256`, 600 polígonos, 2,4 MB, FOS en
  porcentaje, FOT, altura y «Planta Baja + N pisos») y el parcelario
  provincial (`idecor:parcelas`, nomenclatura de 16 dígitos y superficie),
  ambos por WFS bajo CC BY-SA 4.0. La 8256 se baja entera como release cada 30
  días y el punto en polígono corre en código; la parcela se consulta por
  punto. IDECOR no tiene barrios de Capital: los publica la Municipalidad
  (Catastro, «Mapa de barrios 2023», 485 polígonos, CC BY-SA AR), también como
  release. Mapas Córdoba es el visor de IDECOR; no se lee aparte.
- **La zona de un punto de cuadra es inferida.** El punto de Georef cae sobre
  el eje de la calle, que suele ser el límite entre dos zonas: medido sobre
  225 cuadras, la zona coincide con la del pin en 162. `zoning-resolution-1.0.0`
  da `official_map` sólo a un punto que ubica la parcela y cae en un polígono;
  `corridor_inferred` cuando todos los polígonos a 25 m son de la misma zona
  (153 de 225, el 86 % igual a la del pin); `unknown` con las candidatas
  nombradas si hay varias. Un convenio urbanístico (Ord. 12077) no aporta
  parámetros: la capa los trae en cero o cruzados. `official_query` es la
  consulta del owner al municipio, cargada con `pnpm inmuebles:zoning-query`
  desde un archivo fuera del repositorio (decisión del owner).
- **La envolvente usa los pisos publicados.** La fórmula de la altura de la
  ADR no reproducía los pares de la capa; los pisos se leen del texto y sólo
  sin él salen de la altura con 3,5 m de planta baja y 2,8 m por piso (9 de 11
  pares). El área central no publica FOT: ahí manda la altura.
- **Al abrir.** `/inmuebles` y la ficha piden lo pendiente con
  `refreshListingLocations` (un booleano), un job durable por fuente
  (`real_estate_location_refresh`, migración `0061`) bajo su lease, su cuota y
  su kill switch; una lectura nueva sólo cuando cambia lo que leyó.

La nomenclatura provincial que asumía `F13-01` con guiones no se publica en
ningún lado: es de 16 dígitos corridos, y una parcela en propiedad horizontal
se publica además con 21 (los 16 y cinco del régimen), que se unen a la misma.

## Enmienda del 2026-11-30: la misma casa y su historial, sólo sobre Remax (`F13-05`)

El owner reordenó la fase el 2026-11-30: primero resultados para decidir,
sólo con Remax; Zonaprop, Argenprop y Mercado Libre (`F13-04`) quedan al
final. La deduplicación se arma con un solo portal —la misma casa publicada
por dos oficinas de Remax, o republicada— y los pesos no cambian cuando
entren los otros.

**Medido antes de decidir.** En Production había 727 avisos de venta, todos
de Remax. Sin fotos, el pin y la superficie solos dan pares falsos: en los
loteos de Docta, Valle Cercano o Manantiales varios terrenos de 250 m²
comparten el pin del barrio cerrado, y en un edificio dos unidades iguales
comparten dirección y metros. Con la regla de abajo y sin huellas de fotos,
los 727 avisos dejan **un** candidato (dos avisos de Juan Posse 1800, misma
oficina, mismo precio y metros) y ninguna afirmación. Remax no publica la
fecha de publicación (`publishedAt` sigue `null`), así que los días publicados
son siempre «al menos».

**Las fotos, medidas en Brave por un subagente.** La tarjeta muestra
`listings/<aviso>/360x200/<foto>.webp` y la ficha la misma foto en 860×440,
con otro recorte. El CDN (`d1acdg20u0pmxj.cloudfront.net`) responde `403` a
un cliente sin User-Agent de navegador y `200` al del navegador. Decisiones:

- `photo-dhash-1.0.0`: el service worker baja **siempre la foto de 360×200**
  —la ficha y el listado dan la misma huella—, hasta cinco por aviso en el
  orden del portal, la decodifica con `OffscreenCanvas`, la pasa a luma
  entera y la reduce a 9×8 por promedio de celda (no por vecino más
  cercano, que depende del tamaño). El permiso de host es
  `https://d1acdg20u0pmxj.cloudfront.net/listings/*` y nada más. Una caché
  por aviso evita bajar dos veces las mismas fotos; ninguna URL ni foto sale
  de la extensión. Una foto que no baja se omite.
- **Las huellas no son un hecho del aviso.** Una foto recomprimida mueve un
  bit sin que el aviso cambie, y si entraran en el hash del contenido cada
  aviso guardado ganaría una revisión espuria. `factsOf` las deja vacías
  —como en todas las revisiones anteriores, así ningún hash guardado
  cambia— y se guardan en `re_listing_photo_fingerprints` (migración
  `0062`), append-only, con fila nueva sólo cuando cambian.
- `listing-dedup-1.0.0` compara dentro de la misma operación y tipo. Primero
  **vetos**: superficie cubierta o de terreno fuera de ±5 %, ambientes o
  dormitorios distintos, pines a más de 1 km. Después pesos: cada foto en
  común (dHash a ≤ 8 bits) 0,35 hasta dos, descripción en común (SimHash a
  ≤ 6 bits) 0,20, superficie 0,15, mismo precio 0,15, pines a ≤ 30 m 0,10,
  mismos ambientes 0,05. Con 0,85 **y** dos fotos en común se afirma; desde
  0,45 es candidato. Sin fotos no hay afirmación. Una foto que aparece en
  cuatro avisos o más (el frente de un edificio, el render de un loteo) y
  una foto lisa no son evidencia. Los umbrales son **provisionales** hasta
  medirlos sobre los dHash reales del barrido.
- `listing-units-1.0.0`: una unidad es un componente conexo de los pares
  afirmados que el owner no descartó y de los que confirmó. Se calcula al
  leer —no hay identidad de unidad guardada que quede vieja—; las
  decisiones del owner son revisiones append-only en
  `re_listing_match_decisions`, con el par ordenado. Un candidato no entra en
  ninguna cifra.
- `listing-price-history-1.0.0` por unidad: días publicado desde el primer
  avistaje de cualquiera de sus avisos (hasta la última baja si todos se
  dieron de baja), bajas dentro de cada cadena y republicaciones más
  baratas de la misma oficina, baja acumulada en la moneda del precio
  actual, republicaciones (misma oficina, mismo portal), dispersión entre los
  activos y «no visto desde» a los siete días. Dos oficinas con precios
  distintos no son una baja: son dispersión. Estancado exige 60 días de
  barrido y 30 unidades activas del tipo; hasta entonces es `null` con su
  motivo.

La ficha muestra «En el mercado» y «Misma casa» (los avisos unidos y los
candidatos, con «Es la misma» / «Es otra» por `decideListingMatch`, una
Server Action con dos claves de aviso y la decisión); la lista suma días y
bajas.

Queda abierto en `F13-05`: medir los umbrales con una semana de huellas
reales, y la baja por ficha. Un aviso cuya ficha ya no está publicada hoy se
cuenta como `status_not_published` y no viaja; qué devuelve Remax para un
aviso finalizado (otro `listingStatus`, un `404` o una redirección) se mide
cuando el barrido visite una ficha así, antes de escribir `removed`.

## Enmienda del 2026-11-30: el valor de referencia (`F13-07`)

**Medido antes de decidir.** En Production, 727 avisos de venta de Remax, la
mitad todavía sin ubicar: 325 casas (150 con barrio, en 99 barrios), 208
departamentos (117 con barrio, en 30), 85 terrenos, 38 locales, 28 PH, 24
oficinas y 19 cocheras. Con tres días de barrido no hay backtest a 90 días.

**Decisión del owner (2026-11-30):** mientras no haya historia, la banda se
valida fuera de muestra con diez grupos fijos (FNV-1a de la clave del aviso):
cada grupo se predice con el modelo de los otros nueve, y la cobertura de un
grupo se mide con la banda que sale de los residuos de los demás. El
backtest temporal a 90 días se suma cuando haya 90 días; mientras tanto la
página dice qué validación usó.

`avm-comparable-1.0.0` ajusta por segmento (tipo × ciudad, sólo venta) un
ridge con `λ = 1` sobre `log(USD/m²)`: log de la superficie de su base
(cubierta en departamentos, oficinas, locales y cocheras; total en casas y
PH; de terreno en terrenos), log del terreno en casas y PH, ambientes, baños,
cocheras, antigüedad, piso, amenities, estado, rasgos legales y mes. Un
atributo que falta toma la media y prende su indicador, nunca cero. El barrio
es la media de los residuos contraída con `n / (n + 30)`, alternada tres
veces con el ridge. Corre en `number`, como los indicadores técnicos, y lo
que sale en dólares se redondea a enteros.

`listing-valuation-1.0.0` arma una unidad por casa (`listing-units-1.0.0`)
con su precio vigente más bajo entre los avisos activos y los atributos del
aviso que lo pide; los pesos pasan a dólares al mayorista del BCRA
(variable 5) del día del precio o del último publicado antes, hasta siete
días (`fx_unavailable` si no). Lo que no entra se cuenta por motivo. La ficha
muestra lo que pide, la referencia (p50), la banda p25–p75 en dólares y por
m², el percentil, el descuento de cierre 0/5/10 % (`closing-discount-1.0.0`)
y los ocho comparables más cercanos con superficie dentro de ±30 %; la lista
suma el percentil.

Medido en Production con la ubicación de hoy: error mediano del p50 de 22 %
en departamentos, 33 % en casas, 47 % en terrenos y 50 % en locales, con
cobertura de 45 a 49 %; PH (faltan 2), oficinas (6) y cocheras (11) no
publican banda. Un barrio con pocos avisos tira la referencia hacia la
ciudad: en Alberdi (14 avisos) un departamento queda con referencia de
1.099 USD/m² cuando sus comparables piden 1.100–1.971. El error tendría que
bajar con los 363 avisos que faltan ubicar.

## Enmienda del 2026-11-30: la superficie abre con oportunidades (`F13-11`)

La Decisión 11 se cumple sin mapa y antes de las búsquedas guardadas como
filtro, que llegan con `F13-12` y `F13-10`. `opportunity-ranking-1.0.0`
ordena las unidades de venta activas por su percentil en la banda de
`avm-comparable-1.0.0` y dice por qué una unidad sin banda no tiene orden.
Cada fila lleva su zona (debajo del p25, p25–p50, p50–p75, arriba del p75),
el USD/m² contra la mediana de las **otras** unidades del mismo tipo y barrio
—con tres como mínimo; menos, o sin barrio, se nombra y nunca cae a la
ciudad—, los días publicado y las bajas.

Las alertas llevan su cifra: bajas y baja acumulada, estancado contra el p75
de su segmento (sólo cuando `staleness` decide), nuevo bajo p25 (primer
avistaje en siete días y no en el primer día del barrido, que vio lo que ya
estaba) y republicación. Lo nuevo desde la visita usa `surface_visits`
(ADR 0079) con la superficie `inmuebles` (migración `0063`): una unidad vista
por primera vez, o con una baja, después de la línea de base;
`listing-price-history-1.1.0` suma `lastPriceCutAt` para eso. La primera
sesión no marca nada.

Medido antes en Production, los extremos del orden eran avisos con precios
imposibles (un terreno a 3 USD/m²). En vez de esconderlos, una marca factual
—«menos de la mitad del p25», 18 de 655— los separa a la vista; el orden no
cambia. La página nunca dice «comprar» ni «barato».

## Enmienda del 2026-11-30: los motores de inversión, tanda 1 (`F13-08`)

Los motores van antes que la casa (owner). `F13-08` se parte en dos tandas
porque no había un solo aviso de alquiler: vivir, flip y desarrollo ahora;
renta, cocheras y la cochera como etapa del desarrollo cuando el barrido
—que ahora también recorre los alquileres de Capital— junte 30 por tipo.
Remax tiene 2 cocheras en alquiler en Capital, así que esa banda depende de
`F13-04` o de alquileres que declare el owner.

Los parámetros son código declarado (`deal-parameters-cordoba-1.0.0`), cada
uno con su fuente o como supuesto con lo consultado; el ICC-Cba se transcribe
a mano cada mes, sin fuente automática (owner). Los casos se calculan al leer
con el hash de sus entradas; una corrida guardada llega cuando el owner elige
un caso (`F13-09`).

Dos decisiones del owner con la tabla medida corrigen el modelo §11: la casa
terminada pide el **p75 de su propia banda** (`finished-value-1.0.0`), porque
el contrafactual del AVM con estado «bueno» daba 2,57× en casas con 44
avisos de estado conocido; y el desarrollo suma **15 % de costos blandos**,
porque sin ellos el lote se llevaba el 26 % del valor de venta contra el 16 %
que piden los lotes de Córdoba. El uso de cochera (Ord. 8133) se marcará
«sin confirmar» en lugar de negar el caso.

## Enmienda del 2026-11-30: el modelo por zona (`F13-14`)

El owner pide que el análisis sea relativo al barrio y a los barrios
parecidos. Un barrio con pocos avisos ya no se contrae directo hacia la
ciudad: `avm-comparable-1.1.0` lo contrae hacia la media de los barrios que
lo tocan (`barrio-adjacency-1.0.0`, desde la capa municipal), y esa hacia la
ciudad. Para no imponer la regla donde no sirve, cada segmento ajusta las dos
variantes y se queda con la de menor error mediano fuera de muestra: los
locales eligen la ciudad. Casas y PH miden el m² cubierto con el terreno como
atributo. Las comparaciones de USD/m² y de incidencia usan la zona cuando el
barrio no llega a tres pares, diciendo cuál usaron, y un lote de más de 2.500 m²
se nombra como loteo en vez de leerse como un edificio. Las cifras medidas
están en el backlog.

## Enmienda del 2026-12-01: la negociación medida (`F13-09`)

**Medido antes de decidir.** En Production, 638 unidades de venta activas con
banda: 149 (23 %) pedían ya en el p25 o debajo, así que el rango literal
«del p25 al precio» quedaba invertido en una de cada cuatro; ninguna tenía
todavía bajas, republicaciones ni dispersión; y el precio de compra máximo
del flip caía debajo del p25 en 501 de 522 (el de vivir, en 423).

**Decisiones del owner (2026-12-01):**

- Rango de `min(p25, precio × 0,90)` a `min(p50, precio)`; pidiendo en el p25
  o debajo, del 90 % al 100 % del precio, marcado. La baja observada es una
  palanca y no se resta.
- Retirada `min(p50, precio, máximo del caso elegido)`. Si el caso queda
  debajo del inicio del rango se marca con la diferencia y el rango no se
  mueve: es la cifra que dice que ese caso no cierra a un precio negociable.

El caso elegido se **congela** en `re_negotiation` (versión, hash de entradas,
máximo y precio al elegirlo), así la retirada no se mueve sola mientras dura
la negociación; si las entradas cambian, la ficha muestra la cifra de hoy al
lado y elegirlo otra vez la pone al día. Es la «corrida guardada» que la
enmienda de `F13-08` dejaba para este slice. La cifra viaja del servidor,
nunca del navegador.

## Enmienda del 2026-12-01: cartera, visitas y mapa (`F13-10`)

**Decisiones del owner (2026-12-01):**

- **Cartera = avisos que sigue.** `re_portfolio` (migración `0065`) guarda por
  aviso, append-only, la etapa —sigo, visité, negocio, compré, descarté— y las
  visitas. Con visitas y sin etapa elegida, la etapa leída es «visité». Las
  bajas confirmadas y las republicaciones se leen por aviso seguido
  (`portfolio-view-1.0.0`); las búsquedas guardadas viven en la extensión y
  las declaradas llegan con `F13-12`.
- **Las visitas sugieren la obra.** Cinco rubros cerrados (humedad,
  estructura, instalaciones, orientación, ruido), cada uno `null` si no se
  miró. `visit-remodel-scope-1.0.0`: estructura comprometida o humedad grave
  → a fondo; fisuras, humedad leve o instalaciones viejas → reciclaje; los
  tres rubros que deciden la obra vistos y sanos → terminaciones. Sin ver los
  tres, la visita sólo **sube** el alcance que pide el estado publicado. Un
  alcance elegido por el owner pisa la regla. Vivir y flip lo usan y dicen de
  dónde salió; las visitas cuentan para toda la casa (`listing-units`). El
  contexto de los casos sólo gana `visitScope` cuando hay visita, así que los
  hashes de los casos congelados por `F13-09` no se mueven.
- **El mapa se sirve como archivo propio.** Un extracto PMTiles del build de
  Protomaps (OpenStreetMap, ODbL) recortado a la capital hasta el zoom 14
  (2,9 MB) se commitea en `public/maps/` con sus tipografías Noto Sans (OFL) y
  el worker de MapLibre, copiado del paquete y verificado byte a byte. No hay
  proveedor nuevo, ni salida a la red, ni cambio en la CSP: el navegador lee
  por rangos del mismo origen. `cordoba-basemap-1.0.0` fija build, recorte y
  hash; un test lo recalcula. Se regenera a mano (runbook).

`/inmuebles/mapa` dibuja los mismos avisos y filtros que la lista
(`listing-map-1.0.0`): una casa es un punto con la ubicación más precisa de
sus avisos; la cuadra o un pin repetido se dibujan huecos; lo que sólo tiene
barrio se cuenta, nunca se ubica en el centro del barrio. El tono es el lugar
en la banda en un solo color, y la tabla equivalente lleva lo mismo que cada
punto.

## Enmienda del 2026-12-01: el modelo por ubicación (`F13-15`)

Una revisión crítica de la fase, pedida por el owner, midió sobre los 908
avisos de Production (sólo lectura) que la lista ordenaba **barrios baratos**,
no precios: con `k = 30` y una mediana de un aviso por barrio, el barrio casi
no pesaba en el modelo. Las casas del quinto de barrios más baratos caían
debajo del p25 el 31 % de las veces y las del quinto más caro el 0 % (nivel del
barrio medido sin el propio aviso; lo esperado es ~25 % en todos). La
cobertura global de 49 % no lo mostraba, porque es un promedio. El caso de
desarrollo vendía departamentos nuevos a 1.484–1.833 USD/m² en cualquier lote,
incluidos 306 de 459 lotes de barrios sin un solo departamento publicado. El
owner pidió arreglar el motor antes de seguir con partes nuevas.

- **Valor de la tierra de IDECOR como atributo.** El mismo WFS que ya da
  parcelas y zonificación publica `idecor:valor_tierra_urbana_2025`: la
  valuación unitaria de la tierra urbana ($/m²) de la valuación masiva
  provincial, para 370.777 parcelas de Capital. `land-value-index-1.0.0` toma
  la mediana de las parcelas que tocan una caja de ~66 m alrededor del mejor
  punto de cada aviso —también una cuadra o un pin compartido: es un índice de
  ubicación, no la parcela—, un pedido por punto como la parcela (medido: 2 a
  29 parcelas, 4–7 KB, ~1 s). Se guarda en `re_point_land_value_lookups`
  (migración `0066`, append-only por punto y capa). Entra al modelo como `log`
  con su indicador «falta»; es pesos de la valuación y nunca se pasa a
  dólares. Antes de codificar, el residuo del modelo correlacionaba 0,47 con
  ese valor en casas y 0,68 en terrenos.
- **`k` elegido por error.** `avm-comparable-1.2.0` ajusta cada segmento con
  `k` en `30, 10, 3, 1` y las dos contracciones (ciudad y vecinos), y se
  queda con la de menor error mediano fuera de muestra, como ya se elegía la
  contracción. Estimado desde los datos, `k` ronda 1.
- **Sesgo por ubicación.** La validación suma la parte que cae debajo del p25
  de los otros grupos por tercil del valor de la tierra; un tercil a más de
  10 puntos del 25 % marca la banda «sesgada por ubicación». Se mide con 30
  avisos por tercil o más.
- **Desarrollo con mercado.** `deal-develop-1.2.0` pide tres departamentos en
  venta en el barrio y los que lo tocan (`no_apartment_market` si no) y valúa
  el departamento tipo con el valor de la tierra del lote. Una incidencia sin
  superficie construible es `null`, nunca cero.
- **Los precios a revisar salen de la lista.** `opportunity-ranking-1.2.0`
  deja fuera de la lista y de sus conteos los avisos que piden menos de la
  mitad del p25, salvo `revisar=1`, como ya hacían los casos: con el modelo
  nuevo eran 15 de los 15 primeros.

Medido sobre Production en memoria, con el valor de la tierra de la propia
parcela para 581 puntos (Production lo completa por caja al abrir
`/inmuebles`):

| Segmento      | `1.1.0` | `k` elegido | `k` + tierra |
| ------------- | ------- | ----------- | ------------ |
| Casas         | 31,4 %  | 24,1 %      | 23,3 %       |
| Departamentos | 22,7 %  | 21,9 %      | 20,6 %       |
| Terrenos      | 49,1 %  | 40,5 %      | 38,3 %       |
| Locales       | 48,3 %  | 40,9 %      | 41,3 %       |
| PH            | 32,0 %  | 25,3 %      | 25,8 %       |

Casas debajo del p25 por quinto de barrio: 31/19/11/3/0 % → 22/22/24/16/11 %;
por tercil de la tierra, 28/29/24 % en casas y 27/24/27 % en departamentos. El
departamento nuevo del caso de desarrollo pasa a 900–2.448 USD/m² según la
zona; 299 lotes quedan `no_apartment_market` y 2 de 216 calculados dan una
oferta máxima mayor o igual a lo que piden. La valuación de todo el mercado
pasa de ~100 ms a ~400 ms por lectura (mediana de cinco).

La capa `idecor:alquileres_parcela_urbano_2026` («Valor Unitario de Alquiler
enero/26 ($/m²)», 369.937 parcelas de Capital, 7.900–12.500 $/m² entre p10 y
p90 en las parcelas de los avisos) puede destrabar el caso de renta sin
esperar avisos de alquiler, pero su metadato no dice si es mensual ni sobre
qué superficie: se confirma antes de usarla en la tanda 2 de `F13-08`. Pedirla
junto con la de tierra en un solo `GetFeature` devolvió `500`.

## Enmienda del 2026-12-01: fechas reales y barrido dirigido (`F13-16`)

Medido antes de decidir, en Brave y sobre Production:

- **Remax no publica ninguna fecha.** Ni la tarjeta (38 claves) ni la ficha
  (56) traen una clave de fecha. Lo único ordenado es el `id` numérico de la
  tarjeta: un contador **nacional** que baja estrictamente con
  `sort=-createdAt` (705061 → 704121 en la primera página de Capital el
  2026-12-01; 124894 → 21319 en la última). El 2026-11-27 la primera página
  empezaba en 701832: unos 800 números por día en todo el país.
- **No hay anclas archivadas.** El archivo de Wayback de 2021–2022 trae el
  estado con los uuid (todavía no existía el número) y desde 2024 sólo guarda
  el cascarón de la aplicación, sin estado. Ningún uuid archivado está entre
  los 908 avisos de Production.
- **Cero alquileres en Production.** La extensión cargada es una compilación
  del 2026-11-30 15:43; la búsqueda de alquiler por defecto entró a las 19:11.
  Además, con `listing-sweep-1.0.0` guardar una búsqueda apagaba las del
  adapter.
- **La rotación no llegaba al final**: cortaba en la página 60 y la venta de
  Capital tiene 62 (1.469 avisos).
- **Remax frena los pedidos rápidos**: un `fetch` sin cookies respondió `202`
  con cuerpo vacío. La extensión navega como el owner y no lo nota; nada del
  servidor le pega a Remax.

Decisiones:

1. **El número es el reloj, no un hecho.** `remax-ng-state-1.1.0` lo lee de la
   tarjeta como `portalSequence`, un campo opcional de la captura fuera de
   los hechos y del hash del contenido (el contrato sigue en
   `listing-capture-1.0.0`: subirlo movía el hash de cada aviso). Se guarda
   una vez en `re_listings.portal_sequence` (migración `0067`).
2. **Cotas, no estimaciones** (`listing-age-1.0.0`). Alta no después del
   primer avistaje de cualquier aviso con número mayor o igual; alta después
   del comienzo del último día barrido antes de ese, porque la primera página
   de «más recientes» se visita todos los días. Sin número, o sin un día
   barrido antes, no hay cota inferior. Las anclas declaradas
   (`DECLARED_SEQUENCE_ANCHORS`) existen y están vacías.
3. **«Nuevo» es un alta acotada a siete días** (`listing-price-history-1.2.0`,
   `opportunity-ranking-1.3.0`): un aviso viejo que la rotación encuentra por
   primera vez ya no sale como nuevo. Los días se leen «≥ N», «N» o «N–M».
4. **Las búsquedas del adapter siempre**, más las del owner; la rotación usa
   `totalPages` de cada listado (`listing-sweep-1.1.0`).
5. **El portal dice qué mirar.** `GET /api/inmuebles/barrido?source=<portal>`,
   con las puertas de la captura (modo, `Origin` de la extensión,
   `CAPTURE_TOKEN`, el tope de `inmuebles-captura`), devuelve hasta 10 fichas
   (`listing-sweep-directives-1.0.0`): la cartera activa que el owner sigue,
   visitó o negocia, y después los avisos de las unidades mejor ubicadas en su
   banda cuya ficha nunca se leyó. La extensión las visita después de los
   seguidos; si el portal no responde, barre como antes. Las búsquedas de cada
   tesis entran con `F13-17`.

Orden de despliegue: el servidor primero (el contrato estricto de Production
rechaza una captura con `portalSequence`), migración `0067` en Neon antes del
merge, y recién después el owner recompila y recarga la extensión.

### Enmienda del 2026-12-02: tesis y «Hoy» (`F13-17`)

Contexto medido en Production (1.111 avisos, en memoria): con la terminada al
p25 de su propia banda y la obra +25 %, pasaban 4 casas de 514 en toda la
ciudad y la baja mediana necesaria era 112 %, porque el caso de `F13-08` vende
la casa terminada al p75 y al p25 vale menos que la misma casa sin obra. La
búsqueda por barrio de Remax no amplía la cobertura: filtra por un id de
ubicación, Juniors devuelve 0 avisos y Capital + Juniors lo mismo que Capital.
Además, el primer barrido con la extensión nueva pidió las fichas dirigidas y
recibió 403: Chrome no manda `Origin` en un `GET` del service worker.

Decisiones:

1. **Pasa es un mercado peor, no el caso de hoy** (`deal-stress-1.0.0`). Seis
   escenarios —terminada (o departamento nuevo) al p25, p50 o p75 por la obra
   al costo o +25 %— con el precio máximo de compra de cada uno. Pasa si cierra
   en p50 con la obra +25 % (owner, con la tabla); si no, se dice la baja hasta
   ese máximo y en cuántos de los seis cierra. Se calcula al leer, fuera del
   contexto de los casos: ningún hash congelado de una negociación se mueve.
2. **Una tesis es del owner y se edita en la página** (`real-estate-thesis-1.0.0`,
   `re_theses`, migración `0068`): caso, barrios de la capa municipal con o sin
   los que los tocan, tipos, rango en dólares y el umbral de «casi pasa»;
   revisiones append-only, archivar también. La de `F13-12` es la propuesta
   inicial del formulario, no se guarda sola.
3. **Descartar dice por qué y no borra** (`listing-portfolio-1.1.0`). El motivo
   es de un conjunto cerrado; el precio del descarte no se guarda, es el de la
   última revisión antes, y la casa vuelve a «Hoy» sólo si baja en la misma
   moneda (`thesis-today-1.0.0`). Una etapa viva en cualquier aviso de la casa
   pesa más que un descarte.
4. **La confianza del dato son hechos** (`listing-confidence-1.0.0`): ubicación
   precisa, estado publicado, ficha vista, dos fotos con huella, superficies
   coherentes. Lo que pasa o casi pasa sin ficha va a la cola «verificar», que
   entra en los pedidos del barrido después de la cartera y antes del ranking,
   con el motivo `candidate_without_detail` que la extensión cargada ya valida.
5. **Las búsquedas por tesis no entran**: la de Remax por barrio no trae
   avisos (decisión 5 de la enmienda de `F13-16` corregida). La cobertura sale
   de rotar todo Capital.
6. **El `GET` de pedidos acepta un `Origin` ausente**; uno ajeno sigue en 403 y
   el bearer sigue obligatorio. La captura (`POST`) no cambia.

### Enmienda del 2026-12-03: qué se compra (`F13-19`)

Contexto medido en Production (2026-12-02, una rama descartable de Neon,
1.111 avisos): IDECOR publica el régimen en el `Estado` de la parcela
—`EDIFICADO PH` en 182 puntos, `EDIFICADO NoPH` en 416, `BALDIO` en 46—, así
que la fila de 21 dígitos que `parseParcelsAt` colapsa no hace falta. De 288
casos de desarrollo calculados, 30 eran PH (unidades que no se demuelen sin
las otras) y sólo 2 de esos tenían la parcela afirmada como `NoPH`; 4 casas y
terrenos tenían la parcela afirmada como PH, y otras 13 casas caían sobre una
parcela PH **sin** afirmar (un punto por cuadra o un pin compartido suele caer
en la del vecino).

Decisiones (owner, con la tabla):

1. **Qué se compra es un hecho con su base** (`purchased-object-1.0.0`):
   parcela entera, unidad en propiedad horizontal, cochera o desconocido, con
   la base `idecor_parcel` (la parcela afirmada y su estado) o `listing_type`.
   Sólo una parcela afirmada habla del aviso.
2. **Casa y terreno**: la parcela entera, salvo que la afirmada sea PH. **PH**:
   una unidad, salvo que la afirmada no sea PH. **Departamento**: una unidad
   siempre. **Oficina y local**: unidad en un edificio PH afirmado; si no,
   desconocido (`unit_or_parcel`). **Cochera**: cochera.
3. **Desarrollar pide la parcela entera** (`deal-develop-1.3.0`): una unidad se
   nombra `horizontal_property_unit`. Ampliar (`F13-22`) usará la misma regla.
   Qué se compra no entra en el hash de los casos: vivir y remodelar no lo
   leen, y un desarrollo calculado siempre es sobre la parcela entera.

Medido después: 288 → 256 desarrollos (PH 30 → 2, casas 225 → 222, terrenos
33 → 32).

### Enmienda del 2026-12-03: el mejor uso (`F13-20`)

Contexto medido en Production (2026-12-03, en memoria, 1.179 unidades activas
en venta con banda, sin los precios a revisar), con el escenario estricto de
`deal-stress-1.0.0` (terminada o departamento nuevo al p50, obra +25 %):

| Tipo                    | Unidades | Con algún caso | Gana vivir / flip / desarrollo | Gana flip / desarrollo (sin vivir) | Pasan |
| ----------------------- | -------- | -------------- | ------------------------------ | ---------------------------------- | ----- |
| Casa                    | 530      | 530            | 477 / 0 / 53                   | 466 / 64                           | 26    |
| Departamento            | 334      | 334            | 334 / 0 / 0                    | 334 / 0                            | 8     |
| PH                      | 47       | 47             | 47 / 0 / 0                     | 47 / 0                             | 0     |
| Terreno                 | 142      | 36             | 0 / 0 / 36                     | 0 / 36                             | 8     |
| Local, oficina, cochera | 126      | 0              | —                              | —                                  | 0     |

Vivir le ganó a flip en las 911 unidades con los dos: comparten el valor
terminado y la obra, y vivir se compara contra comprarla terminada sin
vender. Ordenar por margen en lugar de percentil deja 10 de los 50 primeros.

Decisiones (owner, con la tabla):

1. **El mejor uso es un negocio** (`best-use-1.0.0`): flip o desarrollo, el de
   mayor margen `(máximo estricto − precio) / precio`, con el segundo al lado
   y cada negocio descartado con un código (el primer hueco del caso o el
   motivo del estrés). Vivir no compite; sigue siendo el caso de la ficha y de
   la tesis que lo pide. Renta, cochera, ampliar y subdividir entran acá
   cuando existan.
2. **Oportunidades ordena por ese margen** (`opportunity-ranking-1.4.0`); lo
   que no tiene negocio va después, por percentil, que queda como contexto en
   la fila. Un foco «Pasan» filtra lo que cierra en el estricto. El orden
   también decide qué candidatos sin ficha pide el barrido.
3. **Una tesis puede pedir el mejor uso** (`real-estate-thesis-1.1.0`,
   `best_use` en `re_theses`, migración `0069` con rollback que se niega con
   una tesis así guardada).

Pantalla (regla del owner): veredicto con ícono y color —pasa, casi (hasta
15 % de baja), no, sin negocio—, el negocio y su margen escritos; el segundo o
el motivo en una línea. Un margen de −100 % o menos se escribe «no cierra».

### Enmienda del 2026-12-03: lo que no es una venta (`F13-26`)

Contexto: «Hoy» sugirió para vivir una «casa» que en la descripción era la
venta de un fondo de comercio, y el owner vio departamentos «en venta» que son
un plan con 60 cuotas por pagar. El precio publicado no es el de la propiedad
y, además de un falso positivo, ese aviso entra como comparable y baja la
banda de su barrio. Medido el 2026-12-03 sobre 360 tarjetas de venta en
Capital (15 de 62 páginas: Remax cortó por IP las pedidas a 4–7 s): Remax
tiene un tipo propio `fondo_de_comercio` (3), que el adapter ya dejaba afuera
desde `F13-02`; ningún título de los otros 357 dice fondo de comercio, llave,
derechos, nuda propiedad ni cuota parte. El caso vive en la descripción, que
sólo trae la ficha.

Decisiones (owner):

1. **Excluir, nunca borrar, con un botón** (`listing-exclusion-1.0.0`,
   migración `0070`, `re_listing_exclusions`, append-only por aviso). Las
   revisiones son append-only y un aviso borrado volvería con el próximo
   barrido. El owner excluye o vuelve a incluir **sin motivo ni nada que
   llenar** (owner, 2026-12-03: un primer diseño con motivo cerrado era
   «sobreingeniería»); su última decisión gana siempre. El motivo sólo existe
   en la propuesta de la regla, que dice por qué sospecha. El rollback se
   niega mientras haya una decisión del owner.
2. **Excluir no es descartar.** Descartar (`listing-portfolio-1.1.0`) es «no me
   interesa» y la casa sigue siendo mercado; excluir es «no es un dato de
   mercado». `readListingMarket` saca el aviso **antes de deduplicar**: no
   forma unidad, no ajusta el AVM ni es comparable, no entra en el ranking,
   los casos, las tesis, el mapa, la cartera ni las directivas del barrido, y
   la ubicación no gasta pedidos en él. La cobertura y las edades del barrido
   lo siguen contando. La ficha se abre, lo dice y ofrece deshacerlo.
3. **La captura no cambia de contrato.** La extensión cargada valida la
   respuesta con un enum estricto: un resultado `excluded` la rompería. Un
   aviso excluido se sigue capturando como cualquiera (revisiones baratas, que
   hacen exacto un «es una venta» posterior) y se filtra al leer.
4. **La regla propone, nunca excluye** (`sale-object-1.0.0`, adapter
   `remax-ng-state-1.2.0`). Frases estrechas sobre título y descripción,
   calculadas en el navegador; viaja el motivo y el código de la frase, nunca
   el texto, en `saleObject`, fuera de los hechos y del hash de contenido como
   `portalSequence`. Una ficha manda la señal o `null` («leída sin frase», que
   retira una propuesta); una tarjeta sólo manda una señal de su título.
   Quedan afuera a propósito un «llave» suelto («llave en mano») y «anticipo
   y cuotas» (un pozo publica el precio entero). Oportunidades y «Hoy» marcan
   la propuesta con un enlace a la ficha, donde se confirma o se descarta.
5. **Medir antes de una IA** (`F13-28`, condicional): tras una semana de
   barrido, cuántas fichas marca cada frase y cuántas son falsos positivos.
   Nunca más en ráfaga desde otro navegador.

### Enmienda del 2026-12-07: el mejor uso en una base común (`F13-27`)

Revisión del owner (2026-12-03): en `deal-stress-1.0.0` el máximo estricto
del flip es el precio de ganancia cero en 6 meses, y el del desarrollo es el
residual del lote con el 20 % del desarrollador aplicado sólo sobre el lote,
sin plazo. Un «pasa» no quería decir lo mismo en los dos.

Contexto medido el 2026-12-07 sobre una réplica local de las tablas `re_*` y
del mayorista del BCRA de Production (994 unidades activas en venta con algún
negocio, 273 con los dos), con un retorno anual exigido igual a los dos
negocios sobre todo lo invertido —compra y obra al principio, venta al final—:

| Base                                  | Mejor flip / desarrollo | Cambian | Pasan (flip / desarrollo) |
| ------------------------------------- | ----------------------- | ------- | ------------------------- |
| `deal-stress-1.0.0`                   | 902 / 92                | —       | 26 (7 / 19)               |
| 10 % anual, desarrollo en 24 meses    | 929 / 65                | 27      | 15 (6 / 9)                |
| 15 % anual, desarrollo en 24 meses    | 936 / 58                | 34      | 9 (6 / 3)                 |
| 15 % anual, desarrollo en 30 meses    | 941 / 53                | 39      | 7 (6 / 1)                 |
| 20 % anual, desarrollo en 24–36 meses | 942–951 / 43–52         | 40–49   | 6 (6 / 0)                 |

Ordenar por el margen anualizado al precio pedido se descartó: mueve 220
unidades al desarrollo sólo porque una pérdida repartida en 30 meses anualiza
más chica que la misma pérdida en 6.

Decisiones (owner, con la tabla):

1. **15 % anual en dólares a los dos negocios, desarrollo en 30 meses** (unos
   6 de permisos, 18 de obra y 6 de venta), flip en sus 6 meses
   (`business-terms-cordoba-1.0.0`, supuesto declarado).
2. **El máximo estricto de un negocio** (`deal-stress-2.0.0`) es el precio que
   deja a lo invertido crecer a ese retorno en su plazo: flip
   `(venta neta / 1,15^(6/12) − obra) / factor de compra`; desarrollo
   `(ventas / 1,15^(30/12) − obra nueva con costos blandos − demolición) /
factor de compra`, sin el 20 % del desarrollador, que la exigencia
   reemplaza. Vivir no cambia: no vende.
3. **Los casos no se mueven**: el máximo de ganancia cero del flip y la oferta
   residual del desarrollo siguen en la ficha y en lo congelado de una
   negociación; el estrés se calcula al leer y no entra en ningún hash.
   `best-use-1.0.0` compara el mismo margen sobre el estricto nuevo.

Medido con el código sobre la réplica: mejor uso flip 941 y desarrollo 53;
pasan 6 (todos flips) y casi pasan 6. El desarrollo que la tabla daba por
pasado queda en casi con la demolición sin descontar.

### Enmienda del 2026-12-07: ampliar sin demoler (`F13-22`)

Contexto medido sobre la misma réplica local: de 611 casas y PH activos en
venta, 506 tienen parcela entera y envolvente; en 379 el construible que sobra
alcanza para una unidad de 60 m² y en 220 entra en el patio; con tres o más
departamentos en venta en la zona quedan 215 y 110. Una unidad nueva cubre su
obra 25 % más cara y el 15 % anual en 18 meses sólo donde el departamento nuevo
pide más de unos 1.913 USD/m² (la mediana es 1.584): 15 casas en el patio, 37 si
también se construye sobre la casa.

| La casa                | Dónde          | Tope | Pasan | Casi |
| ---------------------- | -------------- | ---- | ----- | ---- |
| Se remodela y se vende | Patio          | —    | 0     | 0    |
| Se vende como está     | Patio          | 2    | 2     | 3    |
| Se vende como está     | Patio          | 4    | 4     | 4    |
| Se vende como está     | Patio          | —    | 6     | 5    |
| Se vende como está     | También encima | —    | 17    | 9    |

Decisiones (owner, con la tabla):

1. **La casa se vende como está**, sin obra, a lo que se pagó o a su p50 si es
   menor; su valor baja por el patio que ocupan las unidades, con el mismo
   modelo de su tipo.
2. **Sólo en el patio, planta baja y un piso con escalera**, las unidades que
   entren en el terreno (`deal-expand-1.0.0`, `expansion-cordoba-1.0.0`): el FOS
   libre da las unidades por planta, hasta dos plantas o las de la zona, sin
   pasar el construible que sobra. Los avisos no dicen las plantas de la casa:
   se la supone de una, que es lo conservador.
3. **Compite sólo si las unidades dejan plata** en el escenario estricto
   (`units_leave_nothing`): si no, le ganaría al flip en casi todas sólo por
   revender la casa a lo que se pagó.
4. El plazo, 18 meses, es un supuesto declarado del proyecto.

El caso entra en el mejor uso (`best-use-1.1.0`), en el estrés
(`deal-stress-2.1.0`: las unidades se mueven entre p25 y p75, la casa no), en
Casos, en las tesis (`real-estate-thesis-1.2.0`) y en la negociación (migración
`0074`). Ningún hash de los otros casos se mueve.

Medido con el código: 11 casas con el caso, mejor uso en las 11; pasan 2 y casi 4. El resultado depende de lo que pida el departamento nuevo: los seis
departamentos del Cerro de las Rosas se leen a 3.258 USD/m².

### Enmienda del 2026-12-07: cuántas viviendas admite cada zona (`F13-23`)

Contexto medido. La Ord. 8133 regula sólo usos industriales y asimilables:
IDECOR publica su capa y la Municipalidad una planilla de 596 filas de
actividades por patrón, sin ninguna playa de estacionamiento ni vivienda. Ningún caso
depende de ella. La que sí los limita es la propia Ord. 8256: el punto 4 de
cada zona dice cuántas viviendas admite el lote, y los casos sólo leían FOS, FOT
y altura.

| Réplica local              | Sin tope | Con tope |
| -------------------------- | -------- | -------- |
| Desarrollos con caso       | 311      | 308      |
| Desarrollos que casi pasan | 1        | 0        |
| Ampliar: pasan             | 2        | 2        |
| Ampliar: casi              | 4        | 2        |

El tope recorta 191 de los 308 desarrollos. Suponer cloaca, o departamentos más
grandes en vez de menos metros, da los mismos veredictos.

Decisiones:

1. **`unit-density-cordoba-1.0.0`** transcribe a mano el tope de cada zona del
   [texto actualizado del Digesto](https://static.cordoba.gov.ar/DigestoWeb/pdf/0c0c8b06-2a43-463d-bb81-f0e252b101b0/TEX_8256.pdf)
   (archivo del 2017-06-02): m² de parcela por unidad, el redondeo del Art. 42,
   las dos por parcela del Art. 26 y la vivienda colectiva desde su superficie.
   Las zonas A a D y APH no ponen tope; L, M, N y N1 no admiten departamentos
   (`housing_not_admitted`); otra ordenanza es `not_read`, sin tope y nombrada.
2. **La cloaca no se supone**: ninguna fuente guardada dice qué lote la tiene.
   La ficha dice «más con cloaca» donde puede subir el tope.
3. **`deal-develop-1.4.0`** construye a lo sumo ese tope en departamentos tipo;
   la incidencia sigue sobre la envolvente, como la mediana del barrio.
   **`deal-expand-1.1.0`** cuenta la casa que queda como una.
4. **La capa 8133 no se baja** hasta que un caso la necesite. No se leen las
   parcelas frentistas a Patrón Id, los retiros ni los topes posteriores al
   texto de 2017.

Los hashes de vivir y remodelar no se mueven; los de desarrollo y ampliar
sí, y una negociación congelada lo muestra.

Para `F13-24`: la playa no se decide por zona sino por la
[Ord. 12625](https://static.cordoba.gov.ar/DigestoWeb/pdf/6d7ef0a5-d636-46f7-b926-c076cef202fc/TEX_12625.pdf),
desde diez vehículos: factibilidad de Tránsito, ninguna nueva sobre vía
selectiva, ingreso a 15 m de la esquina, boxes de 4,50 × 2,40 m (una parte de
5,00 × 2,50 m), y techo rígido si cobra por hora o está en el radio céntrico.
Una mensual fuera de ese radio puede ser descubierta, con 3 m de ingreso.

### Enmienda del 2026-12-07: playa de cocheras (`F13-24`)

Contexto medido sobre la réplica local: hay 34 cocheras en venta y **una** en
alquiler, así que no hay banda. Sin pedir que haya cocheras cerca, lo que más
rendía eran terrenos baldíos del borde de la ciudad. Con tres en venta en el
barrio o los que lo tocan quedan 73 lotes de 250 a 2.500 m², al 15 % anual:

| Alquiler por plaza | Descubierta: pasan | Rinde (mediana) | Con techo: pasan |
| ------------------ | ------------------ | --------------- | ---------------- |
| $70.000            | 0                  | 3,3 %           | 0                |
| $100.000           | 1                  | 4,7 %           | 0                |
| $130.000           | 4                  | 6,1 %           | 1                |

Decisiones (1 y 2 del owner, con la tabla):

1. **Alquiler declarado de $100.000** por plaza (70 y 130 mil a los lados), como
   el ICC, hasta que haya 30 avisos propios de alquiler; ahí manda su banda.
   Reemplaza el `parking_band_unavailable` previsto.
2. **Descubierta, con techo sólo en el Centro**: es lo que pide la Ord. 12625 a una playa
   mensual. El «radio céntrico» del Código de Edificación no se leyó: se
   aproxima con el barrio Centro.
3. **Sólo donde hay mercado**: tres cocheras en venta en la zona
   (`no_parking_market`) y diez plazas (`lot_too_small`), el tamaño desde el
   que rige la ordenanza.
4. **No se vende**: el precio máximo es el alquiler neto sobre el 15 % anual,
   menos la obra (`deal-parking-1.0.0`). Plazas, ocupación, gastos y obra son
   supuestos declarados (`parking-cordoba-1.0.0`).

Entra en el mejor uso (`best-use-1.2.0`), el estrés (`deal-stress-2.3.0`: se
mueve el alquiler), Casos, las tesis y la negociación (migración `0075`). Ningún
hash de otro caso se mueve.

Medido con el código: es el mejor uso de 62 lotes; pasa 1, de 88 plazas en un
barrio con tres cocheras publicadas. El caso supone que todas se alquilan al
85 %: no mide cuántas absorbe la zona. La cochera como espera de un desarrollo
no se calculó: rinde mucho menos que lo exigido.

### Enmienda del 2026-12-07: subdividir no se construye (`F13-25`)

Contexto. La [Ord. 8060](https://static.cordoba.gov.ar/DigestoWeb/pdf/20386653-d9ad-4cc1-a995-e9e627c82bed/TEX_8060.pdf)
fija el frente y la superficie mínimos de cada lote por zona (Arts. 6 y 100) y
hasta diez lotes sin obras de infraestructura (Dec. 340/96). IDECOR publica esa
capa (`idecor:CBA_Ordenanza_8060_Modificaciones`, 361 polígonos, 2 MB), y el frente
se lee en los lados de la parcela que tocan el borde de su manzana.

Medido sobre la réplica local:

| Filtro                                    | Avisos |
| ----------------------------------------- | ------ |
| Casas, PH y terrenos activos en venta     | 767    |
| Al menos el doble de la superficie mínima | 45     |
| Además, parcela confirmada por superficie | 13     |
| Además, frente para dos lotes o más       | 4      |
| Pasan al 15 % anual en 12 meses           | 1      |

El plazo y los gastos (US$ 3.000 más 1.500 por lote, 25 % más caros en el
estricto) son supuestos. Cada lote se valúa con el modelo de terrenos:

| Aviso                          | Lotes | Margen |
| ------------------------------ | ----- | ------ |
| Villa Belgrano, 9.046 m²       | 10    | 5 %    |
| Bajo Palermo, 1.387 m²         | 2     | −24 %  |
| Rural de 34.000 m²             | 5     | −41 %  |
| Camino a San Carlos, 30.000 m² | 2     | −53 %  |

El frente es lo que decide: los lotes de barrio son angostos y largos (9 a 13 m),
y sin leerlo una casa de General Bustos parecía pasar. El acceso por pasillo
(Art. 107) no se calculó; la zona 1 no lo admite (Art. 132). El único que pasa
depende de cuánto más pide por m² un lote chico, que el modelo aprendió de 155
terrenos.

Decisión (owner, con la tabla): **no se construye**. Una capa, la geometría de
parcelas y una migración no se justifican por cuatro avisos. Se retoma si el
mercado capturado crece, desde esta medición.

### Enmienda del 2026-12-08: la casa para vivir (`F13-12`)

Contexto medido sobre la réplica local (avisos hasta el 2026-12-06): en Juniors,
General Paz, Rogelio Martínez y Jardín Espinosa —que el owner sumó a su tesis—
hay 7 casas y PH en venta, 6 dentro de su rango de precio; las 7 con barrio por
punto y 5 sin la ficha leída. Con `deal-stress` ninguna pasa ni casi pasa, así
que «Hoy» mostraba las 3 más cercanas con un «No».

Decisiones:

1. **La declaración es la tesis del owner.** `declared-home-search` no se
   construye: la tesis de `F13-17` ya dice tipos, barrios y rango, y el owner la
   edita en la página.
2. **Una tesis de vivir lista todo** (`home-search-1.0.0`). Vivir no es un
   negocio que pasa o no: cada casa dice compra con gastos más obra en los tres
   alcances, con las cuentas de `deal-livein-1.0.0` y sin pedir banda. El orden
   es el percentil; «oportunidad» es pedir menos que el p25. Una casa sin
   precio, superficie o banda también se lista, con lo que le falta nombrado.
3. **El barrio es el de la capa municipal**; sin punto vale el que declara el
   aviso, marcado.
4. **Las alertas son una ventana de siete días**, no «desde la visita»: la
   visita es de toda la sección, y abrir Oportunidades las habría consumido.
5. **El barrido pide la ficha de todas** las casas de la tesis, y «Hoy» ubica
   los avisos al abrir: una casa recién capturada no tiene barrio hasta
   ubicarla.

### Enmienda del 2026-12-08: enterarse de las bajas (`F13-29`)

El owner pidió una revisión crítica de la fase y que una baja de precio «se deba
saber bien». Medido sobre la réplica (1.363 avisos hasta el 2026-12-06): 1.126
se vieron un solo día, 464 no se ven desde el 28 de noviembre y en diez días el
barrido encontró **una** baja, de un dólar. La causa es el orden del plan:
`listing-sweep-1.1.0` visitaba toda ficha con más de siete días antes de rotar,
sin tope, y con diez pedidos del portal y dos primeras páginas alcanza con trece
fichas viejas para no rotar nunca más.

Decisiones:

1. **Media jornada son listados** (`listing-sweep-1.2.0`). Un listado trae el
   precio de 24 avisos por el costo de una ficha. Con doce o trece páginas por
   día la ciudad entera (69) se relee en unos seis, antes de los siete que hacen
   un «no visto».
2. **La ficha es para lo que nadie vio.** Un aviso que apareció en un listado
   tiene su precio al día aunque su ficha sea vieja; el que no apareció en diez
   días —la rotación ya dio la vuelta— se busca en su ficha, que confirma la
   baja del portal o el precio. Cuatro lugares por día como mínimo, aunque el
   portal pida diez.
3. **Una baja es de al menos 1 %** (`listing-price-history-1.3.0`), y la última
   se guarda entera para mostrarla: de cuánto a cuánto y cuándo.

El tope de 25 páginas por día no se toca: Remax corta por IP las ráfagas.

### Enmienda del 2026-12-08: negocios con cuentas realistas (`F13-30`)

El owner pidió variables «realistas y no muy exageradas en costo», sin
desarrollar ni construir caro y sin cerrarse posibilidades: «capaz negociando, o
no gastando tanto, el negocio funciona». La revisión encontró cuatro supuestos
que se contradecían:

- **obra cara.** 0,45/0,75/1 × ICC son 312/520/694 USD/m²; lo publicado para
  2026 va de 50 a 400 (una guía de CABA) y de 250 a 550 (las cámaras del rubro);
- **una sola reventa.** Toda casa remodelada se vendía al p75, se gastara poco o
  mucho; y en el escenario estricto, al p50, como si la obra no valiera nada;
- **sin estado publicado, cocina y baños.** Dos tercios de los avisos se ven
  sólo en el listado y pagaban una obra que nadie midió;
- **nadie alquila.** Los cinco casos vendían o construían, y el barrido ya
  juntaba alquileres.

Decisiones, medidas sobre la réplica local (1.218 unidades en venta):

1. **Escalera de obras** (`remodel-scope-2.0.0`): 0,20/0,45/0,75 × ICC —139, 312
   y 520 USD por m² cubierto—, un punto entre las dos fuentes. Sin estado
   publicado es un lavado de cara; «a reciclar» es cocina y baños, y la integral
   la decide una visita (`visit-remodel-scope-1.1.0`). El flip dura 6, 8 o 10
   meses según la obra.
2. **La reventa es la que deja la obra** (`resale-value-1.0.0`): 4, 15 o 25 %
   sobre lo que piden las parecidas, sin pasar nunca su p75. Vivir se compara con
   comprar esa misma casa con la obra hecha.
3. **Alquilar es un caso** (`deal-rent-1.0.0`): casa, PH, departamento o cochera.
   Los 83 alquileres de vivienda guardados forman un segmento propio
   (`listing-valuation-1.2.0`; error mediano 19,4 %, cobertura 49 %). Pide tres
   alquileres parecidos cerca (`no_rent_market`): sin eso el modelo extrapolaba y
   ganaban las casas enormes. Exige 8 % neto: el Colegio de Corredores publica
   5,2 % para Córdoba y los avisos dan 5,3 % en la mediana, así que deja lo que
   rinde bien por encima del mercado. La playa conserva el 15 % del owner.
4. **El modelo no confunde «no leído» con «no tiene»** (`avm-comparable-1.3.0`):
   los atributos que sólo trae la ficha entran si al menos la mitad del segmento
   la tiene leída. Antes, un aviso sin ficha valía distinto por no tenerla.
5. **Un precio de puros unos es «sin precio».** USD 111.111, el que se carga para
   no publicar ninguno, abría la lista como el mejor negocio.

| Pasan / a negociar (hasta 15 %) | Antes | Ahora   |
| ------------------------------- | ----- | ------- |
| Todas                           | 6     | 81 / 90 |
| Remodelar y vender              | 6     | 53      |
| Alquilar                        | —     | 27      |
| Playa                           | 0     | 1       |
| Desarrollar o ampliar           | 0     | 0       |

Que 81 pasen no son 81 negocios: los precios son pedidos, la obra no se vio y el
error mediano ronda el 20 %. Es la lista de por dónde empezar a mirar.

Consecuencias: `deal-parameters-cordoba-2.0.0` mueve el hash de todos los casos,
así que una negociación con caso congelado muestra su cifra al lado de la de
hoy. La migración `0076` sólo agrega `rent` a dos checks. La ficha muestra una
fila por cuenta y una sola forma de leer los escenarios: las cuatro tablas de
sensibilidad propias de cada caso se van.

Fuentes leídas: [RE/MAX Premium](https://remax-premium.com.ar/blog/flipping-inmobiliario-en-caba/),
[Informe Construcción](https://www.informeconstruccion.com/amp/noticias/2026/10/29/9690-flipping-inmobiliario-cuanto-cuesta-reformar-un-departamento-y-que-arreglos-pueden-generar-mayor-ganancia);
las de cada parámetro están en `deal-parameters.ts`.

### Enmienda del 2026-12-08: una sola lista y la foto (`F13-31`, `F13-18`)

El owner pidió una interfaz «lean, sin tanto texto e intuitiva, nada de cosas
repetidas», poder ordenar las columnas, que las bajas se sepan bien y una imagen
por aviso. La sección tenía seis páginas; tres —Oportunidades, Casos y Mapa—
mostraban las mismas casas con otro recorte, y Casos ordenaba cada negocio por
una cifra distinta de la que decide la tarjeta: margen anual, oferta máxima o
diferencia contra comprarla terminada.

Decisiones:

1. **Una lista, tres vistas.** `/inmuebles` es tarjetas o tabla y
   `/inmuebles/mapa` es la misma lista con los mismos filtros en la URL. Se van
   `/inmuebles/casos`, `deals-summary-1.0.0` y la tabla de capturas recientes; el
   caso que se buscaba ahí es el filtro «Negocio». Quedan tres pestañas: Hoy,
   Oportunidades y Cartera.
2. **La tabla se ordena por columna** (`opportunity-ranking-1.5.0`): margen,
   precio, USD/m², contra las parecidas, hasta cuánto cierra, última baja, fecha
   y días publicado. El orden es estable, viaja en la URL y lo que no tiene el
   dato va al final en los dos sentidos.
3. **La baja se lee entera:** de cuánto a cuánto, qué porcentaje y qué día, en la
   tarjeta, la tabla, la cartera y la ficha. «Hoy» abre con las de los últimos
   siete días, la más grande primero. Esa ventana es fija: abrir otra página no
   la consume.
4. **El mapa usa el veredicto de la lista** (`listing-map-1.1.0`), no la zona de
   la banda: un punto y su tarjeta no pueden decir cosas distintas.
5. **El barrido sigue al mejor negocio.** Los avisos que el portal le pide a la
   extensión salían por percentil, no por el margen que ordena la lista desde
   `F13-20`; ahora los arma la misma función (`load-real-estate.ts`).
6. **De la foto se guarda sólo la URL** (migración `0077`, adapter
   `remax-ng-state-1.3.0`) y la baja el navegador del portal que la publica,
   sin `Referer`. Guardar una miniatura son unos
   20 kB por aviso que cruzarían Neon en cada apertura, y lo que limita a Neon
   es la transferencia
   ([ADR 0090](0090-database-transfer-budget.md)). Queda fuera de los hechos y
   del hash: una foto nueva no es una revisión.

La CSP abre en `img-src` exactamente la carpeta de avisos de esa CDN, la misma
constante que valida la captura: una URL de otro lugar rechaza el aviso. Esto
enmienda el «URLs de fotos» que no salían de la extensión y el `img-src` cerrado
de la [ADR 0077](0077-persisted-company-logos.md). El costo aceptado es que la
CDN ve qué fotos se miran y desde qué IP; si deja de servirlas, la tarjeta
muestra un ícono y nada más cambia.

### Enmienda del 2026-12-08: negocios y renta, con los números del owner (`F13-32`)

El owner pidió poder cambiar cómo se calculan los negocios —«un inmueble en
alquiler con que dé un 5 % anual está bien»— y que eso no tape las demás
opciones. Medido sobre la réplica (1.217 unidades): con la renta en 5 % y
alquilar compitiendo con los negocios, 46 de los 50 primeros eran alquileres.
Tener un departamento y cobrar no es lo mismo que comprar, hacer y vender, y
pedirles la misma vara deja a uno de los dos sin sentido.

Decisiones:

1. **Dos lecturas de la misma lista** (`best-use-2.0.0`,
   `opportunity-ranking-1.6.0`). **Negocios**: remodelar y revender, desarrollar,
   ampliar y playa, por margen. **Renta**: alquilar, por lo que rinde neto.
   Comparten filtros, vistas y URL. La playa se queda en Negocios al 15 %: es una
   obra con un riesgo propio, no un departamento alquilado. Las fichas que se le
   piden al barrido alternan una de cada lectura.
2. **La renta pedida baja de 8 a 5 %** (`rental-cordoba-1.1.0`), que es lo que
   rinde un alquiler en Córdoba según lo publicado y según los avisos.
3. **Los números son del owner** (`deal-settings-1.0.0`, migración `0078`).
   `/configuracion/inmuebles` edita lo que se pide, los costos, los plazos y qué
   negocios se miran. Se guarda **sólo lo que cambió**, como revisión: lo demás
   sigue saliendo de `deal-parameters` y un valor del portal que mejora sigue
   llegando. Antes de guardar muestra cuántas unidades pasarían, con la misma
   lectura que hace la lista.
4. **No se edita lo que es medición o norma:** el modelo de valor, la ordenanza,
   los mínimos de avisos parecidos y el precio a revisar. Cambiarlos no es una
   preferencia, es otra respuesta.
5. **Cada hash suma sólo lo que lo mueve.** Un cambio del owner entra en el hash
   de los casos que lo usan y en ninguno más, así cambiar el alquiler no mueve
   una negociación congelada por remodelar. Sin cambios, los hashes y los precios
   máximos de los otros cinco casos son idénticos a los de antes (1.257 avisos).

| Con los valores del portal | Pasan | A negociar | No  | Sin cuenta |
| -------------------------- | ----- | ---------- | --- | ---------- |
| Negocios                   | 59    | 80         | 840 | 238        |
| Renta                      | 202   | 78         | 125 | 812        |

Consecuencias: las dos Server Actions nuevas reciben un esquema cerrado —códigos
y números dentro de su rango— y resuelven el modo en el pedido; la previa no
escribe. Guardar con otra pestaña abierta se rechaza por revisión
(`conflict`), no se pisa. Una revisión con un valor fuera de rango hoy se lee sin
ese valor. El costo es una fila más por apertura.

### Enmienda del 2026-12-08: un aviso que ya no está (`F13-33`)

El owner abrió una publicación y la página estaba caída: ¿se excluye? No:
excluir dice «esto no es una venta» y «Ya no está» dice «era una venta y
terminó». El dominio tenía `removed` desde `F13-01` y nada lo escribía, así que
un aviso caído seguía en la lista para siempre; el ejemplo del owner figuraba como
«Pasa», con 24 % de margen.

Medido en Remax: un aviso caído **no responde `404`**. El documento es `200`, su
`ng-state` trae la respuesta de `findBySlug` sin datos, con código `500` y «No se
encuentra propiedad con slug …», y después la página salta a la portada sin
recargar. Tampoco trae el identificador: sólo se conoce la dirección.

Decisiones:

1. **El owner lo dice con un botón** (`recordListingStatus`, evidencia
   `owner_declared`), sin motivo que llenar, y lo deshace con «Sigue publicado».
2. **El barrido lo lee solo.** `remax-ng-state-1.4.0` da de baja únicamente con
   esa respuesta para la ficha que se pidió (`portal_not_found`); una página que
   no se entiende no es una baja. Como no hay identificador, la baja viaja por la
   URL canónica (`listing-removal-request-1.0.0`), por `POST /api/inmuebles/captura`
   y con sus mismos controles.
3. **Una baja es una revisión, nunca un borrado** (`listing-removal-1.0.0`). El
   aviso sale de la lista, el mapa y los comparables y conserva su historia. Verlo
   publicado otra vez lo reactiva, y una baja anterior a la última vez que se lo
   vio no cuenta (`out_of_order`).
4. **El barrido no insiste** (`listing-sweep-1.3.0`): lo dado de baja sale de su
   índice y una ficha que no se pudo leer no se vuelve a pedir por diez días.
5. **No verlo sigue sin ser una baja.** 459 de 1.371 avisos llevan diez días sin
   verse, y sin visitarlos no se sabe cuáles terminaron y cuáles esperan su turno en
   la rotación.

Consecuencias: la migración `0079` sólo amplía un check, y su rollback se niega
mientras haya bajas con las evidencias nuevas. La extensión vieja sigue andando
con el servidor nuevo; la nueva necesita al servidor desplegado antes. Si Remax
cambia el slug de un aviso, el viejo se lee como baja hasta que una página de
búsqueda lo muestre, unos seis días.

### Enmienda del 2026-12-11: un veredicto que se pueda creer (`F15-01`)

Un agente conectado por el MCP auditó la lista y tenía razón: ordenar por margen
con un modelo de 20–40 % de error pone arriba los avisos donde el modelo más se
equivoca. En la réplica, el primero era una casa a US$803 con 4.129 % de margen,
y 9 de los 20 primeros por margen eran precios, tipos o superficies mal cargados.
Además la UI dejaba afuera `farBelowBand` y el MCP lo contaba como «pasa».

Decisiones:

1. **«Revisar» va antes del ranking** (`listing-quality-1.0.0`), con un código
   por motivo: `far_below_band`; `bottom_percentile_unseen` (percentil ≤ 5 sin
   la ficha vista); `surfaces_incoherent` (`listing-confidence`); y
   `below_land_value`, el único que no depende del AVM. En una parcela entera,
   el precio se compara con el valor de la tierra de IDECOR del punto por el
   lote, a la relación mercado/VUT de los terrenos en venta
   (`land-value-plausibility-1.0.0`: mediana de 0,000802 USD por peso, n = 101,
   con 30 terrenos como mínimo). Marca lo que pide menos de un tercio de su
   tierra: 11 de 592, y una casa en parcela entera pide p05 0,83× su tierra.
2. **«Revisar» no es «pasa» ni «casi» en ningún lado.** La lista
   (`opportunity-ranking-1.7.0`, «Revisar» último y fuera de los focos salvo
   `revisar=1`), «Hoy» (`thesis-today-1.2.0`, `home-search-1.2.0`), el mapa, el
   MCP (`verdict = review`, `reviewReasons`) y el barrido. Un test compara las
   cuentas de la página con las del dataset `properties`. Si lo único que falta
   es la ficha y la casa pasaría, el barrido la pide como
   `candidate_without_detail`, después de cartera y tesis. El resto de «Revisar»
   no se barre.
3. **El título marca el veredicto sin moverlo** (`listing-title-1.0.0`). Sólo
   boleto o posesión es una advertencia sobre el veredicto (posesión gana);
   sucesión lleva su propia marca.
4. **Si no publica estado, se dice qué pasa con la obra completa.** El caso
   sigue presupuestando terminaciones, sin que se mueva ningún alcance ni hash.
   Si con la obra completa el veredicto es otro, la tarjeta dice «Si está bien».
   Medido: 116 de las 145 que pasaban o casi no publican estado, y en 115 el
   veredicto cambia. Por eso se reabre «leer la obra» de `F14-08`.
5. **Frases nuevas en el navegador** (`listing-features-1.1.0`). «A demoler»,
   «ideal constructora», «lote con casa» y «valor lote» se leen como estado a
   reciclar. «Dueño directo», «urgente» y «permuta» son etiquetas sin peso:
   viajan fuera de los hechos y del hash, como `portalSequence`
   (`remax-ng-state-1.5.0`, `re_listings.seller_tags`, migración `0082`). Una
   ficha las reemplaza, una tarjeta las suma y una captura tardía no las mueve.
6. **Ubicación como filtro y como orden** (`location-tier-1.0.0`). Es el tercil
   del valor de la tierra entre los puntos guardados, con 30 como mínimo.
   Medido: 178.555 y 466.990 ARS/m². No pesa en el margen.

Consecuencias: de 65 «pasa» y 80 «casi» quedan 40 y 77, y 28 van a «Revisar».
Ningún hash de un caso se movió. Una captura sin etiquetas sigue valiendo, así
que la extensión vieja anda con el servidor nuevo. La nueva necesita al servidor
desplegado y la `0082` aplicada.

### Enmienda del 2026-12-16: evaluar una vez por cambio (`F15-03`)

Cada superficie de inmuebles —la lista, el mapa, «Hoy», la cartera, la ficha,
las directivas del barrido y el dataset `properties` del MCP— lee el mercado
entero y recalcula valor, negocios, mejor uso y «Revisar» en cada render. En la
réplica (1.242 unidades) eso son 6,7 MB en frío y unos 600 ms de cálculo. La
caché por versión (ADR 0090) sólo ayuda mientras nada escribe, y cada captura del
barrido escribe. El owner adelantó `F15-03` para bajar el consumo antes de
`F15-02`.

Decisiones:

1. **Una corrida de evaluación** (`real-estate-evaluation-1.0.0`) es un job
   durable `real_estate_evaluation`, de un ítem. Corre bajo el lease, el tope
   diario (24) y el kill switch de la fuente interna `inmuebles-evaluacion`,
   que no sale a la red. Lee el mercado una vez, con las mismas funciones que
   el render, y publica en una transacción `re_evaluation_runs` (corte, versión
   de cada tabla que leyó y hash de contenido) y una fila por unidad
   en `re_unit_evaluations`. Una corrida a medias nunca se publica. Se guardan
   las últimas siete corridas (dos desde `F15-29`) y se borran las anteriores en
   la misma transacción.
2. **Qué la dispara.** Abrir una superficie pregunta, con la misma acción que
   pone al día las ubicaciones: si alguna tabla que la corrida leyó cambió de
   versión y no hubo capturas en los últimos 15 minutos, se encola. Así, un
   barrido en curso no dispara una corrida por página. También se encola
   enseguida tras una decisión del owner que cambia la evaluación: números de
   Configuración (formulario o MCP), excluir o incluir, confirmar o descartar
   un par, una visita o una tesis. Toda corrida que termina se publica, aunque
   diga lo mismo que la anterior: es la que registra las versiones leídas, y
   sin ella la próxima apertura volvería a encolar. Su hash de contenido
   (`content_hash`) dice si dos corridas leen igual.
3. **La fila guarda lo que se muestra.** Las columnas sirven para filtrar,
   ordenar y contar: veredicto, mejor uso, margen, baja pedida, percentil,
   precio, tipo, barrio, tercil de ubicación y `passing_since`. Un `jsonb` lleva
   la lectura de la unidad con su mejor uso sin los seis escenarios (sólo los
   lee la ficha), más lo que la tarjeta y el mapa toman del aviso: dirección,
   foto, propuesta de exclusión, etiquetas del vendedor y punto. «Desde la
   última visita» se calcula al leer, con la línea de base del owner y las
   fechas guardadas. Los días publicados son los del momento de la corrida.
4. **Las superficies leen la última corrida completa** y dicen de cuándo es.
   Mientras hay una encolada, muestran «Actualizando» y se releen al
   publicarse. La ficha sigue calculando su casa en vivo, porque necesita los
   escenarios, los comparables y la negociación.
5. **Paridad.** Un test compara, unidad por unidad, la corrida con la lectura en
   vivo sobre los datos sintéticos. En la réplica, el veredicto, el mejor uso y
   el margen coinciden en todas las unidades.

Medido en la réplica (1.248 unidades): una corrida tarda 2,2–2,4 s y publica
2,8 MB; la lista y el mapa leen la corrida en 2,8 MB en frío y nada en caliente,
contra los 6,7 MB del mercado entero, y la caché sólo se invalida cuando se
publica otra corrida, no con cada captura. Paridad: 0 diferencias de veredicto,
mejor uso o margen en las 1.248.

Va en dos tramos. Primero la lista, el mapa, las directivas y el MCP, que es lo
que más se lee; después «Hoy» y la cartera, cuyas tesis y etapas la corrida
también publica. La ficha queda en vivo. Las alertas de `F15-04` van a leer la diferencia entre dos
corridas.

**Tramo 2** (`real-estate-evaluation-1.1.0`, migración `0084`). La corrida
publica en su propia columna (`re_evaluation_runs.today`) lo que «Hoy» y la
cartera muestran: las tesis con su estrés y su mejor uso sin escenarios, la
vista de la cartera, las bajas de la semana y, sólo de las casas que esas
páginas nombran, dirección, foto, propuesta de exclusión y última baja. Las dos
páginas leen esa columna y nada más del mercado. Una corrida de otra versión no
cuenta como al día: se rehace al abrir, sin esperar al barrido. Una acción del
owner en la página (seguir, descartar, una tesis) encola otra corrida y la
página vuelve a preguntar en cada render hasta mostrarla. Medido en la réplica:
«Hoy» lee 26 KB contra 6,7 MB, la corrida sigue en 2,3 s, y las tesis, la
cartera y las bajas guardadas son iguales a las leídas en vivo; de «Seguir» a la
página con la corrida nueva, 10,5 s.

**Tramo 3** (`real-estate-evaluation-1.2.0`, migración `0085`). La lista y el
mapa no necesitan la fila entera de cada casa para filtrar, contar, ordenar y
dibujar: veredicto, mejor uso con sólo lo que decide (`passes`, la baja pedida,
el margen de cada negocio, la renta y el máximo), alertas por tipo, motivos de
«Revisar», p50, fechas, tercil y punto. La corrida publica ese índice en su
propia columna (`re_evaluation_runs.index_brotli`), JSON en brotli y base64
—`best` y `second` van por su tipo, porque siempre son opciones de `options`—,
y la lista trae las filas enteras sólo de las casas que muestra (`readUnits`).
Filtro, orden, veredicto y mapa son las mismas funciones, genéricas sobre la
forma mínima, así que no hay dos implementaciones. El índice entra en la
corrida pero no en su hash: se deriva entero de las filas, que sí están. Las
directivas del barrido toman el resumen del índice. Medido en la réplica (1.248
unidades): la lista en frío lee 153 KB de índice más 72 KB de las 30 casas
mostradas, contra 2,8 MB; el mapa, sólo el índice. Paridad sobre los datos
reales: 704 de 704 combinaciones de visita, filtro, «Revisar» y orden dan los
mismos conteos, veredictos y orden que las filas enteras. Comprimir cuesta
~2 s dentro del job y descomprimir 8 ms.

**Tramo 4** (`real-estate-evaluation-1.3.0`, migración `0086`). El dataset
`properties` del asistente pide más que la lista —banda entera, percentil,
título, ambientes, estado—, así que la corrida publica sus filas ya armadas en
otra columna (`re_evaluation_runs.assistant_brotli`), con los nombres de sus
campos: si el catálogo cambia de forma, las filas guardadas no se leen y el MCP
vuelve a la corrida entera hasta la próxima. `get_record` trae la fila entera
de esa sola casa. Las filas se derivan de las unidades y no entran en el hash.
Medido en la réplica: una consulta a `properties` lee 135 KB contra 2,8 MB y un
registro suma 2,7 KB; las 1.248 filas y el registro de una casa en sus tres
vistas son iguales a los armados desde la corrida entera.

### Enmienda del 2026-12-18: el primer portal nuevo, Clasificados La Voz (`F13-04`)

El owner ordenó los portales por dueños directos medidos: La Voz primero
(1.575 particulares en 15.865 avisos de venta en la ciudad). El agente lo midió
en Brave a 20 s por carga, después de que el owner pasó a mano el desafío de
Cloudflare que había aparecido una vez; en nueve cargas no volvió.

Medido:

- **La ficha** (`/avisos/inmuebles/<tipo>/<id>/<slug>`) trae el aviso entero en
  el payload RSC de Next.js, repartido en `<script>` sin atributos
  `self.__next_f.push([1, "…"])`: dirección con calle y altura, lat/lng,
  `created_at`, superficie total y cubierta, antigüedad, piso, cocheras,
  condición, tipo de anunciante y catastro (nomenclatura, zona, FOS y FOT, que
  este tramo no lee).
- **El listado** (`/inmuebles/<subrubro>?…`) no trae sus resultados en el
  documento: trae 24 «súper destacados» de toda la provincia y de cualquier
  operación, y los resultados llegan después por `fetch` a `/api/search` (24 por
  página, `meta.last_page`). La tarjeta trae descripción completa, precio,
  barrio, lat/lng, `user.role_name` (Particular, Inmobiliaria, Comercio),
  dormitorios, baños y una sola superficie.
- No hay orden por «más recientes»: el orden es destaque y renovación, y
  `publish_date` es la renovación (casi todo dice «hoy»). El `id` crece con el
  alta, pero sin ese orden las cotas de `listing-age-1.0.0` no valen: no se manda
  como `portalSequence`; la fecha de alta de la ficha es `publishedAt`.
- «Superficie Total» es el lote en una casa (lo dicen dos descripciones) y la
  unidad en un departamento. La cubierta sólo está en la ficha, y en el
  departamento medido no estaba.
- Las fotos están en `cdncla.lavoz.com.ar`, en 800×450 bajo `resizeImage/`.

Decisiones:

1. **Leer al pasar lo que la página pidió** (`fetch-capture-1.0.0`). Un content
   script no ve la respuesta de un `fetch` de la página, y pedirla otra vez sería
   un pedido propio, que la extensión no hace (Decisión 2). Un script mínimo
   corre en el mundo de la página desde `document_start`, sólo donde el registro
   declara rutas de captura, envuelve `fetch` y guarda una copia (`clone()`) de
   las respuestas correctas de esas rutas —hoy sólo `/api/search` de La Voz—,
   hasta cuatro y 4 MB cada una. El content script se las pide por `postMessage`,
   acepta sólo mensajes de su propia ventana y con la forma cerrada, y espera
   hasta 10 s a que llegue la de su página (`readyWhen`); sin ella el adapter
   rechaza por nombre (`search_response_missing`). Nada más cruza: ni otras
   rutas, ni encabezados, ni cookies.
2. **El adapter** `lavoz-next-1.0.0` lee la ficha del payload RSC (las filas se
   juntan y el objeto `{"id":<id>,…}` con `created_at` se lee respetando las
   comillas; `$$` es un `$` escrito por RSC y cualquier otra referencia queda
   ausente) y la tarjeta de `/api/search`. Mapea sólo los tipos medidos
   —`casa`, `departamento`, `terreno`, por el segmento de la URL—; el resto queda
   afuera por nombre.
3. **El particular** lleva la etiqueta `owner_direct` (sin peso, `F15-01`) y su
   nombre nunca viaja; una inmobiliaria o un comercio es la `agency`.
4. **El barrido** recorre primero los particulares (casas y departamentos en
   venta en la ciudad), después todo el subrubro, con la regla de `F13-29`. Los
   alquileres, los terrenos (`/inmuebles/terrenos` no filtra) y la baja de una
   ficha esperan a medirse.
5. **El corpus** congela una ficha y un listado reducidos por
   `listing-corpus-reducer-1.1.0`, que suma La Voz con su propia lista blanca
   —sin descripción, contacto, catastro, avisos del mismo vendedor, URLs de
   fotos ni el nombre de un particular— y reduce Remax exactamente como `1.0.0`.
6. **El servidor** suma el portal al check de `re_listings` (migración `0089`),
   la fila `lavoz-clasificados` del registro (`owner_accepted`, sin cláusula
   citada) y su CDN a `img-src`. Nada del modelo cambia: `listing-dedup` se mide
   con avisos de los dos portales antes de afirmar un par entre ellos.

Un departamento de La Voz sin superficie cubierta no entraría al modelo de
departamentos, que valúa por cubierta. Decisión del owner del mismo día: lo
simple, la total en su lugar cuando la cubierta falta (en todo lo que no es casa
ni terreno, donde la total es el lote); la cubierta publicada siempre gana.

Medido después, el mismo día, a 20 s por carga y sin desafío: cada subrubro se
lista en `/inmuebles/<plural>` —venta en la ciudad: terrenos y lotes 1.875 (79
páginas), locales 667, cocheras 381, oficinas 472— y un plural que no existe
(`/terrenos`, `/otros`) muestra todo sin filtrar; alquiler es
`operacion=alquiler` (4.313 departamentos, 180 páginas, en pesos). El adapter
lee además `local`, `cochera` y `oficina`, y el rol `Desarrollista` es una
`agency`. El barrido sigue a los particulares de casas, departamentos y
terrenos, después cada subrubro entero, los alquileres (la banda de renta) y
por último locales, cocheras y oficinas. Las bajas: un aviso finalizado se sigue
sirviendo con `is_publish: false` («Aviso Finalizado») y viaja como
`portal_finished`; un id que no existe responde 200 con el `notFound()` de Next
(`NEXT_HTTP_ERROR_FALLBACK;404`) y viaja como `portal_not_found`. La ficha
ignora el tipo y el slug de la URL —el id 5300000 pedido como casa era un
camión—, así que la baja va por la URL del propio aviso y sólo si es de
inmuebles. `listing-removal-request-1.0.0` acepta las dos evidencias, que el
servidor ya guardaba.

### Enmienda del 2026-12-19: evaluar con ubicación (`F15-11`)

Medido ese día en Production: el barrido de La Voz terminó a las 12:22 y el
aviso de fin de barrido evaluó en el acto, con 518 unidades nuevas sin parcela
ni valor de la tierra, porque la ubicación (`F13-06`) sólo se pedía al abrir
`/inmuebles`. Al abrirla se ubicó, IDECOR llegó a su tope de 600 y ninguna
corrida volvió a evaluar: la lista quedó con veredictos de unidades sin lugar.
El owner prefiere esperar: «prefiero que las evaluaciones estén hechas bien,
con ubicación».

`located-evaluation-1.0.0` encadena los dos workers. El fin del barrido y la
apertura de una superficie que ya tiene una corrida publicada piden primero la
ubicación (el mismo paso idempotente de `F13-06`); si está al día —nada por
pedir, o lo que queda ya falló y espera «Reintentar»— evalúan como antes. Si no,
contestan `waiting_locations` y, después de la respuesta, ubican en hasta cuatro
pasadas (Georef destapa puntos que la pasada siguiente ubica) y evalúan con el
mismo disparador. Una fuente sin cuota o apagada detiene la cadena sin evaluar;
la página lo dice con la hora en que vuelve la cuota y deja de sondear, y el
próximo barrido o visita sigue. Sin corrida publicada se evalúa enseguida, y una
decisión del owner (`owner_change`) también: no mueve ubicaciones. Las alertas
de Telegram (`F15-04`) siguen a la corrida publicada, así que tampoco salen con
unidades sin ubicar. Ninguna versión de la evaluación ni de sus hashes se mueve.

### Enmienda del 2026-12-19: el perfil edificable (`F15-12`)

El owner pidió un croquis de lo que admite la zona de una casa o un terreno, sólo
donde se construye. Medido ese día:

- Los PDF que la capa de IDECOR nombra en `enlace_grafico` (149 de 600
  polígonos) están en el almacenamiento de IDECOR,
  `obs-idecor-mapas-docs.obs.sa-argentina-1.myhuaweicloud.com/muni_cba/ord_8256/`:
  los 51 archivos distintos responden `200`. Sólo tienen gráfico las zonas
  centrales y de renovación (A, A1, APH1, APH2, B, C1–C5, D y E de la 8256, más
  los perfiles de la 8057, la 10006 y la 10998).
- G1, F3, H1 y las demás residenciales no tienen gráfico porque su volumen es
  una caja (FOS, FOT y altura); su retiro de frente es «según Art. 9°», que
  remite a las ordenanzas de cada calle.
- El retiro por calle está por parcela en la capa municipal
  `Planeamiento/LineaFrente_RLE2022` de `gis.cordoba.gob.ar` (323.371 frentes:
  0 m en 84 mil, 3 m en 79 mil, 4 m en 40 mil; 92 mil con `999`, «Consultar en
  la Dir. Plan. Urbano»). Se cruza con la nomenclatura provincial
  (circunscripción-sección-manzana-parcela): 10 de 12 parcelas probadas. IDECOR
  no la republica. El centro de manzana sí está en IDECOR
  (`CBA_Centro_de_Manzana_8256`, 721 manzanas).
- De 619 casas y terrenos con zona en la réplica, manda el FOT en 578: el
  escalonado sólo cambia los m² en unas 35, las zonas sin FOT.

Primer tramo, sin migración ni hash que se mueva:
`zoning-profiles-8256-1.0.0` transcribe a mano los doce gráficos de la 8256
—altura sobre la línea de edificación, retiro desde la línea o desde el eje de
calle, altura «no superable», variantes y plano a 45°— y un test exige que cada
uno llegue a la altura y las plantas que publica la capa. `zoning-profile-1.0.0`
lo lee al renderizar: escalonado, caja (con el gráfico sin transcribir enlazado,
si hay uno) o sin perfil (sin zona, o una zona que no publica altura). La ficha
dibuja el corte junto a la envolvente, con la altura a escala, el fondo
esquemático y el PDF oficial al lado; un retiro medido desde el eje de calle se
nombra y no se convierte, porque nada guardado dice el ancho de la calle. La
envolvente y los casos no cambian.

El owner descartó el retiro de frente por parcela (una fuente municipal nueva)
y el centro de manzana: sobreingeniería para un croquis. La envolvente con el
escalonado pasa a `F15-13`: en la última corrida de la réplica (1.248 unidades)
ningún desarrollo pasa ni casi pasa, así que contar menos m² no mueve ningún
veredicto hasta que el desarrollo pueda pasar.

### Enmienda del 2026-12-19: el desarrollo paga en su momento (`F15-13`)

Medido antes de codificar en la réplica local de Production (1.248 unidades,
314 con caso de desarrollo), el desarrollo no pasa en ninguna variante: ni con
la obra pagada en su momento, ni sin el sobrecosto, ni con preventa, ni con el
residual clásico sin tiempo (3 de 314). La causa es el precio, no el tiempo:
construir con costos blandos cuesta 1.117 USD por m² construido, 1.551 USD/m²
de lista vendible antes de pagar lote, margen o tiempo, y el departamento nuevo
vale una mediana de 1.168 USD/m² en los barrios donde hay lotes y casas. Los
departamentos marcados nuevos piden 1,16× su banda, así que el sobreprecio de a
estrenar (15 %) se sostiene. Donde el residual es positivo (General Paz, C1)
los lotes piden 1,7× él; en Alberdi y Alta Córdoba piden unos 40 USD por m²
construible: el mercado tampoco los precia para construir. La preventa no se
puede medir, porque la descripción de los avisos no se guarda.

Decisión del owner con esa tabla: corregir el modelo y no calibrarlo para que
algo pase. Sin migración:

- `build-schedule-cordoba-1.0.0`: en desarrollar y ampliar, el lote y la
  demolición se pagan el primer día, la obra con sus costos blandos pareja
  entre el 20 y el 80 % del plazo (6 a 24 de 30 meses, lo que ya declaraba
  `business-terms-cordoba-1.0.0`) y la venta al final, todo descontado al
  retorno exigido en forma cerrada (`scheduledWorksDiscount`). Sin curva S y
  sin preventa.
- `verdict-terms-1.1.0`: la obra nueva se estresa con `newWorksOverrun` (10 %),
  la reforma y la playa siguen con `worksOverrun` (25 %). Fuente: el CPAU
  estima las contingencias en 5 % y pide subirlas en refacciones; las
  calculadoras suman 10–15 %. Editable en Configuración como los demás.
- `deal-stress-4.0.0`, `deal-breakeven-1.1.0` y `deal-expand-1.2.0` (la obra en
  su momento y el umbral de `units_leave_nothing` con el colchón de obra
  nueva). Los casos de desarrollo y sus hashes no se mueven; los de ampliar sí,
  y no había ninguna negociación congelada en Production.
- `buildable-envelope-1.1.0`: con perfil transcripto, cada planta (3,5 m la
  baja, 2,8 m los pisos) se retira lo que dice su escalón o el plano a 45° y su
  planta se achica en esa proporción sobre un fondo esquemático de 20 m, el
  del croquis; un retiro desde el eje de calle resta media calle de 8 m. Vale
  la variante que deja más, y la torre de perímetro libre no se cuenta.
  `heightBasis` aparece sólo cuando se usa, así la envolvente de una caja no
  cambia ni mueve ningún hash.
- `real-estate-evaluation-1.5.0` rehace las corridas guardadas.

Costo de obra (1,4× ICC) y retorno (15 %) quedan como estaban. Después, en la
réplica: ningún desarrollo pasa (la baja mediana necesaria baja de 303 a
212 %), ampliar pasa de 3 casos a 10 y 2 pasan, 8 unidades cambian de mejor
uso o veredicto y 11 envolventes cambian (C5 y APH1, −2,5 % de m²). El día que
el departamento nuevo suba o el ICC baje, el desarrollo va a aparecer solo.

### Enmienda del 2026-12-19: el barrio declarado y otra localidad (`F13-04`)

El owner encontró en «Oportunidades» una casa de Capilla del Monte publicada en
La Voz como si estuviera en Córdoba. Medido en Production (consultas mínimas):
el aviso 5573215 era sólo tarjeta, sin dirección ni barrio, con un pin propio
en General Paz; la búsqueda de La Voz respeta `ciudad=cordoba`, así que es un
error del anunciante que sólo el título delata. 7 de 569 URL de La Voz nombran
otra localidad (dos falsos positivos por la calle Santa Rosa). Además, 29
avisos de La Voz comparten el pin de geocodificación «Córdoba» de Google
(−31,420083 / −64,188776) y, aunque se leían `portal_pin_shared`, el barrio
salía del punto: todos en Centro, aunque declaran Tejas 3 o Las Delicias. En
toda la base, 39 de 52 avisos con pin compartido declaran otro barrio.

Decisiones del owner, sin cambiar `listing-location-1.0.0`:

- `declared-barrio-1.0.0`: un pin compartido no ubica. Si el barrio que el
  aviso declara coincide con uno solo de la capa municipal (nombre normalizado,
  con o sin «Barrio», «B°»), la lectura pasa a `neighborhood_only` con ese
  barrio, sin punto ni zona, y lleva `barrioBasis: "declared"`; si no
  coincide, el pin compartido queda como estaba y nunca se inventa un barrio.
  Un aviso `neighborhood_only` gana su barrio por la misma regla. El hash de
  entrada suma la versión sólo para esas dos precisiones, así que ninguna otra
  lectura se rehace. La valuación no vuelve al pin crudo de un barrio
  declarado.
- `sale-object-1.1.0`: «otra localidad» (`other_locality`) es un motivo más de
  propuesta de exclusión, leído **sólo en el título** contra una lista
  declarada de localidades de la provincia, salvo cuando lo precede «camino
  a», «ruta», «a 20 minutos de», «calle» y parecidos. Quedan fuera los nombres
  que también son barrios o calles de Capital (Santa Rosa, Villa Belgrano, San
  Francisco). Como las demás, la propone el navegador y el owner la confirma
  con un botón; nunca excluye sola. Migración `0090` amplía el check de
  `re_listing_exclusions`. En el corpus congelado acierta un aviso de Remax:
  «Venta casa 2 dorm en Docta Malagueño».

Un aviso ya capturado recibe la propuesta en su próxima captura; las lecturas
de pin compartido se rehacen en la próxima ubicación, sin red. Se despliega el
servidor y `0090` antes de recargar la extensión.

### Enmienda del 2026-12-21: en qué portales está una casa (`F15-14`)

El owner pidió ver de dónde sale cada casa. Cada vista de inmuebles lleva un
ícono por portal donde la casa **sigue activa**; un aviso dado de baja no cuenta.
Los íconos se sirven desde `public/portals/`, nunca del portal: pedírselos le
contaría cada visita y abriría la CSP. Identifican la fuente, sin otro uso de la
marca. `real-estate-evaluation-1.6.0` guarda los portales de una casa sólo cuando
no son únicamente el que ya dice su clave, así que casi no suma bytes (3 de 2.132
casas están en dos portales). Una corrida anterior muestra el portal de la clave.

### Enmienda del 2026-12-21: encontrar y auditar una casa por el MCP (`F15-15`)

El owner analizó un departamento con un agente y el MCP no alcanzó: `search` no
encontraba la dirección ni el enlace, y las cifras de un negocio no se podían
rehacer. Decisión del owner: el motor **no** gana un simulador por casa; publica
con qué se armó cada cifra y el agente prueba una oferta con su propia cuenta. Se
reabre sólo si se mide que se equivoca.

- **Evidencia por casa** (`unit-evidence-1.0.0`): avisos con enlace, expensas e
  historial de precios, posibles duplicados, ubicación, dólar, muestra y error de
  los modelos de venta y alquiler, y el desglose de cada negocio
  (`deal-ledger-1.0.0`) en base y estricto. El máximo sale de la misma función que
  el veredicto. La publica la corrida (`real-estate-evaluation-1.7.0`) en
  `re_unit_evaluations.evidence_brotli` (migración `0091`), fuera del hash y de
  toda lectura que no sea auditar esa casa. Una corrida anterior responde
  `evidence_not_published`, sin completar nada.
- **Búsqueda** (`property-search-1.0.0`): calle y altura sin «al» ni «N°»; la
  misma cuadra vale menos, porque RE/MAX redondea la altura; otra altura no
  coincide. Un enlace se reduce a su URL canónica o a su número y **nunca se
  abre**. Un aviso repetido lleva a su casa.
- **Comparables** (`property_comparables`, `owner-mcp-datasets-1.2.0`): de a una
  casa, en el grupo más estrecho en que entra cada una —directos, respaldo local,
  resto de la muestra— y los alquileres aparte. Sin ella ni sus avisos repetidos;
  un duplicado sin confirmar se marca, no se esconde.
- La descripción y la galería siguen sin guardarse: va el enlace.

### Enmienda del 2026-12-21: alquileres limpios (`F15-16`)

La renta de una casa sale de un modelo sobre los alquileres publicados, y ese
modelo mezclaba lo que no es un alquiler mensual a dos años. Medido sobre una copia de
Production de ese día (136 casas en alquiler con precio y superficie):

- un monoambiente de 20 m² a **USD 280.000**, pesos cargados como dólares;
- dos departamentos de **44.675 y 74.221 m²**, un punto decimal perdido;
- **once amoblados**, que piden más por los muebles;
- ningún temporario: La Voz los publica con otra operación («Temporario»), que
  el adaptador ya dejaba afuera por nombre.

Decisión:

- **`rental-terms-1.0.0`** lee cómo se alquila —temporario, amoblado o sin
  muebles— en el título y la descripción, en el navegador: viaja el código, nunca
  el texto. «Cocina amoblada», «con o sin muebles» y «no se acepta temporario» no
  cuentan. Va fuera de los hechos y del hash (`re_listings.rental_terms`,
  migración `0092`; `remax-ng-state-1.6.0`, `lavoz-next-1.1.0`). Un aviso ya
  guardado se lee por su URL, que repite el título. Uno que no lo dice es
  `unknown`, explícito, y entra al modelo: son casi todos.
- **Lo imposible se nombra** (`MONTHLY_RENT_BOUNDS`): un total fuera de USD
  100–20.000 por mes es `implausible_rent`; un total posible con el m² fuera de USD
  1,5–50 es `implausible_area`. Lo real va de 290 a 6.000 y de 3,3 a 22,1: los
  límites separan lo imposible, no lo caro.
- **Un valor por noche nunca se lee como mensual**: lo temporario queda afuera
  siempre, y el que no lo dice cae debajo de los límites.
- **Lo amoblado va aparte** (`listing-valuation-1.3.0`): ni en el modelo ni entre
  los parecidos del barrio. El MCP lo muestra en su grupo (`rental_furnished`) y
  `rentModel.leftOut` cuenta lo que quedó afuera y por qué
  (`owner-mcp-datasets-1.3.0`, `unit-evidence-1.1.0`).

| Modelo de alquiler             | Antes  | Después |
| ------------------------------ | ------ | ------- |
| Casas en la muestra            | 136    | 122     |
| Error mediano fuera de muestra | 17,3 % | 14,6 %  |
| Cobertura de la banda (50 %)   | 49,3 % | 50,8 %  |
| Ancho mediano (p75 ÷ p25)      | 1,43   | 1,37    |

De 563 viviendas en venta con renta calculada, 27 dejan de tenerla porque les
quedan menos de tres alquileres parecidos cerca (`no_rent_market`). En las otras
536 el alquiler p50 baja 2,4 % en la mediana, y en 388 se mueve más de 10 %. Al
precio pedido, 70 pasan a rendir el 5 % neto y 70 dejan de hacerlo.

La muestra todavía tiene casas ofrecidas para uso comercial (un salón de fiestas,
un piso de oficinas, un coworking): son pocas y no estaban en el alcance.

### Enmienda del 2026-12-21: dormitorios y pares de la zona (`F15-17`)

El modelo usa ambientes, que La Voz no publica en ningún aviso y Remax cuenta de
varias maneras para un mismo departamento de un dormitorio. Medido sobre la copia
de Production de ese día, con los diez grupos del modelo y otros nueve
repartos; el error mediano fuera de muestra, promedio de los diez:

| Segmento (avisos)   | Ambientes | Dormitorios | Los dos |
| ------------------- | --------- | ----------- | ------- |
| Departamentos (468) | 19,1 %    | 20,3 %      | 18,7 %  |
| Casas (666)         | 20,5 %    | 20,5 %      | 20,5 %  |
| PH (69)             | 18,5 %    | 19,8 %      | 19,3 %  |
| Alquileres (122)    | 14,9 %    | 15,2 %      | 14,9 %  |

La cobertura queda entre 48 y 50 % en todos. Con los dos, los departamentos
mejoran en nueve de diez repartos, pero el sesgo se corre: debajo del p25 caen
25 % de los de un dormitorio (antes 29) y 34 % de los de tres (antes 26).

Decisión del owner, con la tabla:

- **El modelo no se toca** (`avm-comparable-1.3.0`): 0,4 puntos en un solo
  segmento no compensan mostrar más baratos los de tres dormitorios.
- **`zone-pairs-1.0.0`**: al lado del p50, la mediana por m² de las viviendas en
  venta del mismo tipo y dormitorios, superficie ±20 %, en el barrio y los que lo
  tocan, llevada a la superficie de la casa. Pide cinco pares; con menos dice
  cuántos hay. Contra toda la ciudad no servía: en casas erraba 38,5 %.
- **Avisa desde 25 %** y no cambia ni el valor ni el veredicto, porque los pares
  erran más que el modelo (departamentos 19,5 contra 17,3 %; casas 22,1 contra
  16,3 %), también donde más difieren.
- La lista marca sólo lo que pasa o casi con un negocio que **vende la casa**
  (flip o ampliar) y cuyos pares piden menos. Demoler o alquilar no usa ese p50.

Medido: 484 de 1.203 viviendas tienen cinco pares; 62 los tienen 25 % o más por
debajo y 92 por encima; la lista marca 34. El MCP lleva `pairsUsd`, `pairsCount`,
`pairsGapPct` y `pairsNotice`, e `isPair` en `property_comparables`
(`owner-mcp-datasets-1.4.0`): su grupo `direct` ya era otra cosa, los ocho más
cercanos con ±30 % de superficie. Sin migración; `opportunity-ranking-1.8.0` y
`real-estate-evaluation-1.9.0`. El mercado se agrupa una vez por corrida, así
ninguna casa se compara con la cartera entera.

### Enmienda del 2026-12-22: la playa supuesta y la obra sin visita (`F15-19`)

Un agente usó el MCP para analizar una casa a refaccionar y propuso una docena de
cambios al portal. La mayoría pide que el portal sepa lo que sólo se ve en la
calle, y queda para un asistente mirando una casa concreta. Se toman dos que
valen para cualquier casa. Migración `0093`.

- **La playa supuesta.** `no_parking_market` cuenta cocheras en venta cerca: mide
  oferta, no demanda, y su falta borraba el caso entero. `parkingCase` sigue
  `unavailable` con ese motivo, y lleva además `assumed` —la cuenta completa—
  sólo cuando es el único. No compite en el mejor uso, ni en tesis, alertas,
  negociación o corridas de evaluación, así que `deal-parking-1.0.0` no cambia de
  versión ni mueve un hash. La ficha la muestra última, como «Supuesto», sin
  veredicto y con el alquiler por plaza que la haría cerrar. La condición de
  verdad sigue siendo `F15-07`.
- **La obra sin visita** (`owner-remodel-scope-1.0.0`, `listing-portfolio-1.2.0`).
  Una tercera clase de entrada en `re_portfolio`, `scope`, guarda la obra que el
  owner elige por las fotos o lo que le contaron, o `null` para volver a la
  automática. Vale para la unidad: manda la última elección en cualquiera de sus
  avisos. Pisa la regla de la visita, y sólo la reemplaza otra elección, en la
  ficha o en una visita posterior. No pone el aviso en la cartera ni inventa una
  visita. `visit-remodel-scope-1.1.0` queda igual. La ficha muestra remodelar y
  vender con las tres obras a la vez, porque en un aviso sin estado publicado el
  veredicto depende de eso.

### Enmienda del 2026-12-22: búsquedas por turnos (`F15-20`)

El caso de la playa deja el alquiler declarado cuando hay 30 cocheras en alquiler
propias, y La Voz sólo las barría en venta. Sumar búsquedas no era gratis: la
primera página de cada una se lee todos los días y sale del cupo de 13 listados,
así que con 11 búsquedas quedaban 2 páginas de rotación por día y con 13,
ninguna: las casas y los departamentos habrían dejado de releerse.

`listing-sweep-1.5.0` agrega `turnSearches` al adapter: búsquedas que cambian
poco y comparten dos páginas por día, cada una por su página siguiente. La vuelta
sale de la fecha, sin estado que guardar; un día sin barrido se recupera en la
vuelta siguiente. En La Voz se turnan cocheras y locales en alquiler, y cocheras,
locales y oficinas en venta, que dejan de leerse a diario. Remax no usa turnos.
La rotación de La Voz pasa de 2 a 3 páginas por día. Los locales en alquiler se
guardan y hoy ningún caso los lee.

### Enmienda del 2026-12-22: la demanda de una playa (`F15-07`)

La playa pedía tres cocheras en venta en el barrio o los que lo tocan (`F13-24`). Eso
mide oferta: de los 94 lotes donde se calculaba, algunos no tenían un solo edificio
cerca. Medido en Production sobre 482 lotes donde entra una playa y las cocheras en
venta con ubicación:

| Unidades en edificios a 300 m | p10 | p25 | p50   |
| ----------------------------- | --- | --- | ----- |
| Cocheras en venta             | 186 | 582 | 1.973 |
| Lotes donde entra una playa   |     |     | 8     |

| Mínimo exigido | Lotes con caso | Cierran |
| -------------- | -------------- | ------- |
| 100            | 96             | 11      |
| 200            | 72             | 8       |
| 300            | 56             | 7       |
| 500            | 43             | 5       |

«Cierran» es la cuenta de la playa; el veredicto manda parte de esos lotes a «revisar» por
su precio.

Decisiones:

1. **Demanda es gente en edificios** (`parking-demand-1.0.0`): 300 unidades a 300 m, en
   tres edificios o más. Un edificio es una parcela en propiedad horizontal con ocho
   cuentas o más y hasta 100 m² de tierra por cuenta; sin ese tope entran los barrios
   cerrados, y sin los tres edificios, un complejo solo. Con los dos filtros quedan 50
   lotes. Una cuenta es a veces una cochera o un local: mide densidad, no hogares.
2. **La fuente es IDECOR**, un pedido cada 30 días en el job de ubicación. Se guarda el
   centro y la cantidad de unidades de cada edificio, agrupados en celdas de un
   kilómetro (112 KB); ni la nomenclatura ni la valuación. Migración `0094`.
3. **Lo que no se sabe se nombra**: sin la capa, sin punto o con el pin que comparten
   varios avisos, `parking_demand_unknown`; con la capa y sin edificios,
   `low_parking_demand`. En los dos, si es lo único que falta, la ficha muestra la playa
   como «Supuesto» (`F15-19`): un hospital también llena una playa y no es un edificio.
4. **La demanda decide si hay caso, no el orden**: la lista sigue por lo que deja el
   negocio. Entra en el hash de la playa (`deal-parking-1.1.0`) y en ningún otro.
5. **No se suma OpenStreetMap**: 359 playas y 271 lugares que atraen autos agregaban dos
   lotes y ningún negocio. Tampoco la variante de alquilar el lote: de 27 alquileres con
   lugar para diez plazas, ninguno con la superficie bien cargada deja más de USD 1.127
   por mes antes de la obra.

`no_parking_market` queda para alquilar una cochera suelta (`deal-rent-1.0.0`), que sigue
pidiendo avisos parecidos cerca.

### Enmienda del 2026-12-28: novedades y filtros (`F15-21`)

«Nuevo» pide el alta acotada por el número del portal (`F13-16`) y La Voz no lo
publica: sus 523 casas vistas por primera vez en la semana no eran novedad ni salían
en «Desde tu visita».

Decisiones:

1. **«Apareció» no es «Nuevo».** Dice que el barrido la vio por primera vez, con su
   fecha; no que se publicó ese día. Lo que un portal ya tenía el primer día de su
   barrido no cuenta.
2. **Una novedad dura siete días**: empezó a pasar (`passingSince`), bajó o apareció.
   Las bajas anteriores se ven ordenando por «Mayor baja».
3. **«Para mirar hoy»** es lo que pasa o se negocia y además cambió. No es otro
   veredicto: no mueve el orden, las tesis ni las alertas.
4. **Un filtro por un dato que el aviso no publica lo deja afuera**, nunca lo cuenta
   como cero.

### Enmienda del 2026-12-28: lo que sólo espera su ficha (`F15-22`)

La tarjeta de La Voz trae el terreno pero no la superficie cubierta. `surfacesCoherent`
devolvía falso cuando faltaba, así que casi toda La Voz estaba en «Revisar» por una
contradicción que nadie había publicado.

Decisiones:

1. **Faltar no es contradecirse.** `listing-quality-1.1.0` separa
   `surfaces_incoherent` de `area_missing`. El veredicto guardado sigue siendo
   `review` (sin migración): sin superficie no hay negocio que creer.
2. **Con la ficha sin leer se cuenta aparte** (`detail_pending`, «Falta la ficha»), y
   no en «A revisar». Con la ficha leída y sin superficie, sí se revisa.
3. **El orden no es un valor.** `pending-details-1.0.0` compara lo que pide con la
   mediana de lo que piden las del mismo tipo y dormitorios en su barrio y los que lo
   tocan, con cinco como mínimo. Debajo del 30 % de la mediana va al final: suele ser un
   anticipo. No entra en ninguna banda ni caso.
4. **El barrido** las pide después de lo que pasa o se negocia, con el motivo que la
   extensión cargada ya acepta.

### Enmienda del 2026-12-28: barrios coloreados (`F15-23`)

El owner quiere ver si un punto está en un buen sector. «Bueno» se lee como **caro por
la misma propiedad**; no mide seguridad ni servicios, y la página lo dice.

Decisiones:

1. **La misma propiedad en todos los barrios.** `barrio-prices-1.0.0` toma el modelo del
   segmento sin su barrio ni el valor de su tierra: lo que un aviso pide de más o de
   menos es del lugar. La referencia es una casa de 120 m² en un lote de 300, o dos
   ambientes de 50 m². El barrio vale la mediana de esas diferencias.
2. **Prestar sólo donde acierta.** Con menos de tres avisos propios, casas y tierra se
   leen por los barrios que lo tocan (cinco avisos entre todos) y se distinguen (`F15-26`). Los
   departamentos no: leídos por sus vecinos no aciertan (0,05).
3. **Los terrenos usan la valuación provincial**, en pesos por m² de la valuación, nunca
   pasada a dólares.
4. **Es contexto.** No entra en ningún caso, veredicto, orden ni alerta.
5. **La corrida publica los valores**, comprimidos con el índice, y la página simplifica
   la capa municipal en memoria: dónde cae un punto se sigue decidiendo con el polígono
   entero.
6. **El encuadre** deja afuera el 2 % más lejano de cada lado: unos pocos pines mal
   puestos abrían el mapa sobre el campo.

### Enmienda del 2026-12-28: una casa se puede valuar por su lote (`F15-24`)

`F15-22` dejó 591 casas de La Voz esperando su ficha. El owner lo corrigió: el portal
publica de otra manera y sus datos tienen que servir. La tarjeta dice lote,
dormitorios, baños, barrio y precio; sólo falta lo cubierto.

Decisiones:

1. **La banda sale del lote.** `lot-valuation-1.0.0` ajusta el mismo modelo sobre el
   precio por m² de lote de todas las casas que lo publican. No usa metros estimados,
   así que su error es el que se mide: 28,9 % en La Voz contra 20,8 % del modelo por
   m² cubierto. La banda es más ancha y la página lo muestra tal cual.
2. **Los metros se estiman aparte** (error mediano 17,2 %), sólo para la obra y el
   USD/m². Van con `≈`, la marca «m² estimados» y su p25–p75.
3. **Una estimada no enseña**: queda fuera del modelo por m² cubierto, de los
   comparables, de los pares de la zona, de la mediana del barrio y del mapa.
4. **Puede pasar.** Compite por su margen como las demás. La regla del percentil bajo
   sin ficha (`F15-01`) sigue mandando a «Revisar» lo más dudoso, y el barrido pide
   primero la ficha de lo que pasa o casi: los metros publicados reemplazan a los
   estimados.
5. **Sólo casas.** En un departamento, un local o una cochera, La Voz publica la
   superficie de la unidad o ninguna: sin ella siguen en «Falta la ficha».

### Enmienda del 2026-12-28: una pregunta por pantalla (`F15-25`)

`F15-21` puso «Para mirar hoy» en Oportunidades, al lado de una pestaña que se llama
«Hoy» y que ya listaba las bajas de la semana. Decisiones:

1. **«Hoy» responde qué cambió**: lo que se sigue, las novedades que pasan o se
   negocian y las tesis. Oportunidades responde qué hay: abre en la lista.
2. **Una sola cuenta.** «Novedades» de «Hoy» usa el índice y el filtro de
   Oportunidades (`needsAttention`), así que los números coinciden siempre.
3. **«Desde tu visita» se lee en «Hoy»** y abre la lista filtrada. Abrir cualquiera de
   las dos pantallas cuenta como visita.

### Enmienda del 2026-12-28: el mapa se lee (`F15-26`)

1. **Color liso, sin trama.** Lo estimado por los barrios de al lado lleva el nombre en
   cursiva: es la mayoría de los barrios, y una trama sobre tantos se confunde con las
   calles. El panel y la tabla lo siguen diciendo con palabras.
2. **Los nombres son los de nuestra capa**, uno por barrio, en el tramo interior más
   ancho (`label-point-1.0.0`). Los de OpenStreetMap eran otros y se quitan.
3. **El mapa base va en los grises del tema**: suelo, calles, agua y parques no compiten
   con el tono del barrio, y los edificios sueltos no se dibujan.
