# Inmuebles de Córdoba: identidad, captura y motor

- Fecha: 2026-11-27 (revisión de la propuesta del 2026-11-26)
- Fase: 13, `F13-01` a `F13-10`
- Decisión: [ADR 0089](../architecture/adr/0089-real-estate-intelligence-cordoba.md)
- Estado: aprobada por el owner el 2026-11-27

Este documento fija el modelo del dominio. Las razones —por qué una extensión,
por qué una banda— están en la ADR 0089. Acá van identidades, contratos,
fórmulas y límites.

## 1. Qué responde y qué no

Responde, con lo observado y su fecha:

1. ¿Este aviso está caro o barato para lo que es y donde está?
2. ¿Su precio viene bajando, hace cuánto está publicado, lo republicaron?
3. ¿Qué se puede construir en esa parcela y con qué certeza?
4. ¿Qué rinde como cochera, como flip, como casa para vivir, en alquiler o
   demolida y desarrollada?
5. ¿Con qué margen se puede negociar?

No responde cuánto vale con validez legal, a cuánto se cerró, ni los
impuestos, tasas o ajustes de la operatoria. Es _screening_ a grandes rasgos
y así se rotula.

## 2. Identidad

| Tabla                 | Qué es                                   | Clave                                                      | Versionado                                       |
| --------------------- | ---------------------------------------- | ---------------------------------------------------------- | ------------------------------------------------ |
| `re_parcel`           | Parcela catastral                        | Nomenclatura (provincial y municipal como alias entre sí)  | `re_parcel_version` con `valid_from`/`valid_to`  |
| `re_property`         | Unidad vendible                          | Surrogate; vínculo a parcela como afirmación con confianza | El vínculo se versiona; la unidad no             |
| `re_listing`          | Aviso de un portal                       | `(source_id, external_id)`                                 | `first_seen_at`, `last_seen_at` y estado de vida |
| `re_listing_revision` | Lo que cambió de un aviso en un instante | `(listing_id, revision_number)`                            | Append-only, **sólo cuando algo cambia**         |

Reglas:

- **El ticker de este dominio es `(fuente, id externo)`.** Un precio o una
  dirección nunca son clave.
- **Una revisión sólo cuando cambia** precio, moneda, superficie, estado o
  hash del contenido. Ver un aviso igual mueve `last_seen_at` y nada más.
- **No verlo no es una baja.** `removed` sólo cuando la ficha visitada dice
  «finalizado», responde `404` o contesta que la propiedad no existe, o cuando el
  owner marca «Ya no está» (`F13-33`). Lo demás es «no visto desde
  `last_seen_at`». Verlo publicado otra vez lo reactiva.
- **Una parcela que se subdivide o se fusiona** cierra una versión y abre otra.
- **Una fila guarda sólo lo que no puede reconstruir** (ADR 0018): ni el texto
  de la descripción, ni las fotos, ni el contacto. De la portada, sólo su URL
  (`F13-18`).

## 3. Contrato de captura `listing-capture-1.0.0`

Cerrado: un campo fuera del contrato rechaza la captura. En el código
(`src/modules/real-estate/domain/listing-capture.ts`) cada campo va en
camelCase (`externalId`, `priceStatus`, …).

```
source              portal declarado en el registro
external_id         identificador del aviso en el portal
canonical_url       URL sin parámetros de seguimiento
page_kind           listing_detail | search_result
parse_basis         json_ld | embedded_state | dom
operation           sale | rent
property_type       house | apartment | ph | land | parking | office | retail
price_amount        decimal > 0, o null con price_status
price_status        published | on_request
price_currency      USD | ARS
expenses_amount     opcional
expenses_currency   opcional
covered_area_m2     opcional
total_area_m2       opcional
land_area_m2        opcional (casas y terrenos)
rooms               opcional
bedrooms            opcional
bathrooms           opcional
parking_spaces      opcional
age_years           opcional
floor               opcional
amenities           conjunto cerrado: pool | gym | sum | security | grill | elevator | balcony | garden
condition           new | good | to_renovate | unknown
legal_flags         conjunto cerrado: credit_eligible | deed | boleto_only | succession | possession
address_declared    texto tal como lo publica el portal
neighborhood        texto tal como lo publica el portal
latitude            opcional, sólo si el portal la publica
longitude           opcional
agency              opcional
published_at        opcional, fecha declarada por el portal
description_simhash 64 bits del texto normalizado
photo_dhashes       hasta 5 dHash de 64 bits
photo_count         entero
captured_at         instante de la captura
```

`condition` y `legal_flags` se extraen **en el navegador** con reglas
versionadas (`listing-features-1.0.0`: «a reciclar», «a estrenar», «apto
crédito», «escriturado», «boleto», «sucesión», …). Viaja el enum, nunca el
texto. Un campo que el portal no publica queda `null`, nunca en cero. Un precio
en ARS se guarda en ARS.

Lo que **no** entra: texto de la descripción, teléfono, correo, cookies ni
encabezados. De las fotos viajan las huellas y, desde `F13-18`, la URL de la
portada (`coverPhotoUrl`, fuera del hash del contenido).

## 4. Extensión

### Adapters

Cada portal es un adapter con `slug`, `match`, `selectors`, `parseListing`,
`parseSearchPage` y `detectChallenge`. Lee JSON-LD, después estado embebido y
después selectores, y declara `parse_basis`. `portals/registry.ts` es la única
lista y de ahí salen los `host_permissions`, incluida la CDN de fotos para los
dHash.

Antes de fijar un adapter, el agente abre el portal en Brave o Chrome y mide
qué datos estructurados hay, qué campos trae la ficha y cuáles el listado,
cuántos avisos por página, cómo pagina y cómo se ve un desafío.

### Barrido programado `listing-sweep-1.0.0`

- Perfil dedicado, sin sesión en ningún portal, ventana propia.
- Una vez por día de Buenos Aires, jitter de ±90 minutos.
- Una pestaña, en serie, 8–15 s entre páginas con jitter y una pausa larga cada
  pocas páginas.
- Tope de **25 páginas por portal por día**; una ficha cuenta como página. El
  tope guardado sólo puede bajar el declarado en código.
- Cola con prioridad: avisos seguidos → búsquedas guardadas por «más
  recientes» → fichas sin ver hace más de N días (para confirmar estado) →
  rotación del resto.
- Cursor persistido: si el navegador se cierra, retoma.
- `detectChallenge` detiene el portal por el día («bloqueado»); dos días
  seguidos lo pausan hasta que el owner lo reactive.
- Cobertura publicada: páginas visitadas, avisos vistos, búsquedas cubiertas,
  antigüedad del último visto.

### Envío

Desde el service worker a `POST /api/inmuebles/captura`, idempotente por
`(source, external_id, content_hash)`, con cola local si el endpoint no
responde.

## 5. Deduplicación `listing-dedup-1.0.0`

Puntaje con pesos versionados sobre:

- distancia de Hamming entre `photo_dhashes` (la mejor evidencia entre
  agencias);
- distancia entre `description_simhash`;
- calle y altura normalizadas por Georef;
- superficie dentro de ±5 %, mismo tipo y mismos ambientes.

Arriba del umbral alto el vínculo se afirma; en la franja media queda
**candidato** y el owner lo confirma o lo descarta desde la ficha; un candidato
nunca entra en un cálculo. El mismo mecanismo detecta **republicaciones**
dentro de un mismo portal.

`duplicate_spread_pct = (max_precio − min_precio) / min_precio`.

Implementado en `F13-05` (enmienda del 2026-11-30 de la ADR 0089): vetos por
superficie (±5 %), ambientes, dormitorios y pines a más de 1 km; pesos foto
0,35 (hasta dos), descripción 0,20, superficie 0,15, mismo precio 0,15, pines a
≤ 30 m 0,10 y ambientes 0,05; afirmado con 0,85 y dos fotos, candidato desde
0,45. Las huellas de fotos (`photo-dhash-1.0.0`, la foto de 360×200 de la
tarjeta) viven aparte de las revisiones, y la unidad se calcula al leer
(`listing-units-1.0.0`). Umbrales provisionales hasta medirlos.

## 6. Historial y señales

| Señal                  | Definición                                                                            |
| ---------------------- | ------------------------------------------------------------------------------------- |
| `days_listed`          | Desde el primer avistaje de la unidad (republicaciones incluidas) a hoy o a `removed` |
| `price_cut_count`      | Revisiones con precio menor al anterior                                               |
| `price_cut_total_pct`  | `(precio_inicial − precio_actual) / precio_inicial`                                   |
| `relist_count`         | Republicaciones unidas por la deduplicación                                           |
| `last_change_at`       | Última revisión con precio distinto                                                   |
| `is_stale`             | `days_listed` sobre el p75 de su segmento y sin cambios                               |
| `avm_percentile`       | Percentil del precio en la banda (§8)                                                 |
| `duplicate_spread_pct` | §5                                                                                    |

Implementado como `listing-price-history-1.0.0`: una baja es un precio menor
en la misma cadena o una republicación más barata de la misma oficina; dos
oficinas con precios distintos son dispersión, no baja; `is_stale` exige 60
días de barrido y 30 unidades activas del tipo.

`days_listed` es una cota inferior. Cuando el portal declara `published_at`,
se muestran las dos y se nombra la diferencia.

## 7. Ubicación `location-precision-1.0.0`

1. Dirección con altura → Georef `/direcciones` (provincia Córdoba,
   departamento Capital, lotes de hasta 1.000 por `POST`) → calle normalizada
   y coordenadas. Una designación de lote o manzana no se pregunta.
2. Pin del portal, si existe.
3. Punto en polígono: barrio (Municipalidad), zona (Ord. 8256 de IDECOR) y,
   sólo si el punto ubica la parcela, la parcela bajo el punto (IDECOR).
4. Valor de la tierra alrededor del mejor punto, también de una cuadra o un pin
   compartido (`land-value-index-1.0.0`, `F13-15`): IDECOR, un pedido por
   punto, dentro del mismo tope diario que las parcelas.

| Precisión           | Qué significa                                                   | Parcela |
| ------------------- | --------------------------------------------------------------- | ------- |
| `address_geocoded`  | Dirección con altura exacta que Georef resolvió                 | sí      |
| `portal_pin`        | El pin del portal, no repetido con otra dirección               | sí      |
| `address_block`     | Altura múltiplo de 100 resuelta: la cuadra (Remax redondea)     | no      |
| `portal_pin_shared` | El mismo pin en avisos con otra dirección: el centro de la zona | no      |
| `neighborhood_only` | Sólo el texto del barrio                                        | no      |
| `unlocated`         | Nada                                                            | no      |

Si el pin y lo que resolvió Georef están a más de 150 m, se marca. La parcela
(`parcel-match-1.0.0`) se afirma con la superficie del aviso a ±10 %
(`matched`) o, en un departamento, oficina, local o cochera, como la del
edificio (`building_parcel`); si no coincide queda candidata
(`area_mismatch`). El barrio y la zona salen del mejor punto, con o sin
parcela. Medido el 2026-11-28 y decidido con el owner: ver la enmienda de la
ADR 0089 de esa fecha.

## 8. Comparables `avm-comparable-1.0.0`

### Modelo

Hedónico sobre `log(USD/m²)`:

```
log(p/m²) = β₀ + efecto_barrio + efecto_mes
          + β₁·log(m²) + β₂·ambientes + β₃·baños + β₄·cocheras
          + β₅·antigüedad + β₆·piso + Σ β·amenity + Σ β·condition + Σ β·legal_flag + ε
```

Ridge con `λ` fijo y declarado. El efecto de un barrio se contrae hacia la
ciudad con `n/(n+k)`, `k = 30`, y la ficha dice «barrio con pocos avisos»
cuando `n < 30`. La superficie es la cubierta para departamentos y la total
para casas y terrenos (`surface_basis`). Los avisos en ARS pasan a USD al tipo de
cambio oficial del día de su revisión (§10).

### Banda

Intervalo **predictivo** de la unidad: predicción × cuantiles 25/50/75 de los
residuos fuera de muestra de su segmento. Salen `p25`, `p50` y `p75` de USD/m²,
el percentil del precio publicado, `n` y la ventana.

### Negativas

- Un segmento (tipo × ciudad) con menos de 30 avisos no publica banda:
  `comparable_band_unavailable`, con cuántos faltan.
- Un barrio con pocos avisos sí publica, contraído y dicho.

### Backtest

Se ajusta sin los últimos 90 días y se miden dos cosas por segmento:

- error absoluto porcentual mediano del `p50`;
- **cobertura**: qué fracción de los avisos no vistos cae en p25–p75. Si se
  aleja del 50 % por más de 10 puntos, la banda se publica marcada «mal
  calibrada».

**Mientras no haya 90 días** (owner, 2026-11-30, `F13-07`): la misma medición
fuera de muestra con diez grupos fijos; el backtest temporal se suma después.

### Comparables a la vista

Los ocho avisos más cercanos del mismo tipo, con superficie dentro de ±30 % y
en la ventana, con distancia, precio, USD/m² y en qué difieren.

### Descuento de cierre

`closing-discount-1.0.0`: cada caso se muestra con 0, 5 y 10 %. La medición de
Mudafy (mediana 0 %, noviembre de 2026) se cita como la de una sola
inmobiliaria.

### Por zona (`avm-comparable-1.1.0`, `F13-14`)

El barrio se contrae hacia sus vecinos (`barrio-adjacency-1.0.0`: un vértice a
30 m o menos) y ellos hacia la ciudad; cada segmento se queda con esa variante
o con la de la ciudad según cuál erró menos fuera de muestra (`barrioPrior`).
Casas y PH miden el m² cubierto con el terreno como atributo. Las
comparaciones contra la mediana usan la zona —el barrio y sus vecinos— cuando
el barrio no llega a tres pares.

### Por ubicación (`avm-comparable-1.2.0`, `F13-15`)

Con `k = 30` y una mediana de un aviso por barrio, el barrio casi no pesaba y
la lista ordenaba barrios baratos (ver la enmienda de la ADR 0089 del
2026-12-01). Desde `1.2.0`:

- **Valor de la tierra.** `land-value-index-1.0.0`: la mediana del $/m² de
  `idecor:valor_tierra_urbana_2025` de las parcelas que tocan una caja de
  ~66 m alrededor del mejor punto del aviso, un pedido por punto
  (`re_point_land_value_lookups`). Entra como `log(valor)` con su indicador
  «falta»; es un índice en pesos de la valuación, nunca un precio en dólares.
- **`k` elegido.** Cada segmento ajusta `k ∈ {30, 10, 3, 1}` con la
  contracción hacia la ciudad y hacia los vecinos y se queda con la de menor
  error mediano fuera de muestra (`barrioShrinkK`).
- **Sesgo por ubicación.** Por tercil del valor de la tierra, la fracción que
  cae debajo del p25 de los otros grupos; a más de 10 puntos del 25 % la
  banda se marca «sesgada por ubicación». Pide 30 avisos por tercil.

| Segmento      | `1.1.0` | `1.2.0` |
| ------------- | ------- | ------- |
| Casas         | 31,4 %  | 23,3 %  |
| Departamentos | 22,7 %  | 20,6 %  |
| Terrenos      | 49,1 %  | 38,3 %  |

Error mediano fuera de muestra en Production el 2026-12-01, con el valor de la
tierra de la parcela del aviso para 581 puntos.

## 9. Zonificación y envolvente

### `zoning-resolution-1.0.0`

```
patron_urbanistico   código del patrón o perfil («8256-G1», «8057-PERFIL X»)
fos                  fracción (la capa publica porcentaje)
fot                  factor
height_max_m         altura máxima
floors_max           plantas, planta baja incluida («Planta Baja + 2 pisos» = 3)
ordinance            norma original y modificatoria
observed_at          la release de la capa o la consulta
confidence           official_query | official_map | corridor_inferred | unknown
evidence             el polígono de la capa o la referencia de la consulta
```

- `official_query`: la consulta del owner al municipio por esa parcela
  (`pnpm inmuebles:zoning-query`). Es el único documento oficial.
- `official_map`: un punto que ubica la parcela cae en un solo polígono.
- `corridor_inferred`: un punto de cuadra o un pin en la calle con una sola
  zona a 25 m.
- `unknown`: sin punto, pin compartido, fuera de la capa o varias zonas a
  25 m (se nombran las candidatas). No se completa con el promedio del barrio.

Un cero de la capa es «no publicado»; un convenio urbanístico no aporta
parámetros. Los usos admitidos (`8133`) quedan para `F13-08`, que los necesita
para `parking_use_not_allowed`.

### `buildable-envelope-1.0.0`

```
planta_max   = fos × area
total_fot    = fot × area
por_altura   = planta_max × plantas
construible  = min(total_fot, por_altura)
```

Las plantas son las publicadas; sin ese texto, `floor((altura − 3,5) / 2,8) + 1`.
Sin FOT manda la altura (el área central); sin FOS no hay envolvente. El área
es la de la parcela si coincide, la del aviso si no, y la de la parcela sin
verificar si el aviso no publica terreno. Sensibilidad: FOT ±0,3. Se calcula
al leer, nunca se guarda.

## 10. Costos y conversiones

`transaction-costs-cordoba-1.0.0`, a grandes rasgos y con el rango medido en
2026:

| Parámetro        | Por defecto | Rango   | Qué incluye                        |
| ---------------- | ----------- | ------- | ---------------------------------- |
| `buy_cost_pct`   | 3,5 %       | 3–4 %   | Sellos, escribano, certificados    |
| `sell_cost_pct`  | 1,75 %      | 1–2,5 % | Sellos y certificados del vendedor |
| `commission_pct` | 3,5 %       | 3–4 %   | Comisión inmobiliaria, por lado    |

Un cambio de ley o de criterio es una versión nueva.

**Costo de obra** (`remodel-scope-2.0.0`, `F13-30`): costo por m² del
ICC-Córdoba del mes, pasado a USD al tipo de cambio oficial del día, por el
alcance: lavado de cara 0,20×, cocina y baños 0,45×, integral 0,75×, obra nueva
1,4×. Cada alcance deja una reventa distinta (`resale-value-1.0.0`): 4, 15 o
25 % sobre el p50 de las parecidas, nunca más que su p75.

**Pesos a dólares:** tipo de cambio oficial mayorista del BCRA (Comunicación
A 3500, variable 5), guardado por la Fase 9: el del día o el último publicado
antes, con 7 días como máximo (un aviso visto un sábado usa el viernes). Más
viejo que eso, `fx_unavailable`. Es una decisión del owner: el oficial antes
que el CCL.

**Parámetros que se investigan en `F13-08`.** Superficie por plaza
(`m2_por_plaza`), costos de demolición y de tinglado por m², portón, piso e
iluminación, porcentaje de gastos operativos, eficiencia vendible, margen del
desarrollador y multiplicadores de obra. Ninguno tiene un valor fijado antes
de ese slice; cada uno entra con su fuente y su fecha.

## 11. Los casos

> Desde `F13-30` mandan `deal-parameters-cordoba-2.0.0` y la
> [enmienda de la ADR 0089](../architecture/adr/0089-real-estate-intelligence-cordoba.md#enmienda-del-2026-12-08-negocios-con-cuentas-realistas-f13-30):
> vivir, remodelar y vender, alquilar, desarrollar, ampliar y playa, con una sola
> sensibilidad para todos (valor bajo, medio o alto × obra al costo o 25 % más
> cara). Desde `F13-32` alquilar se lee aparte de los negocios y el owner cambia
> estos números en `/configuracion/inmuebles`
> ([enmienda](../architecture/adr/0089-real-estate-intelligence-cordoba.md#enmienda-del-2026-12-08-negocios-y-renta-con-los-números-del-owner-f13-32)).
> Lo que sigue es cómo se llegó.

Todos: costo en USD, corrida con hash y sensibilidad sobre sus dos variables
más fuertes. `gastos_pct` es un porcentaje del ingreso que el owner puede
cambiar; no hay impuestos ni tasas.

**Medido en `F13-08` (2026-11-30).** Los parámetros viven en
`deal-parameters-cordoba-1.0.0` (`src/modules/real-estate/domain/deal-parameters.ts`),
cada uno con su fuente o marcado como supuesto: ICC-Cba de octubre de 2026,
$1.066.368,8/m² ≈ USD 694 al mayorista del 30/10; obra por alcance 0,45× /
0,75× / 1× ICC y obra nueva 1,4×; demolición USD 30/m²; vendible 80 %;
margen del desarrollador 20 %; **costos blandos 15 %** sobre la obra nueva;
flip de seis meses. Dos decisiones del owner con la tabla medida:

- **Terminada = p75 de la propia banda** (`finished-value-1.0.0`), no el
  contrafactual del modelo con estado «bueno»: con 44 avisos de estado
  conocido el modelo daba terminada ÷ a reciclar = 2,57× en casas. La cifra
  al p50 se muestra al lado. Donde abajo dice `p50_terminado`, léase el p75
  de la banda del propio aviso.
- **Costos blandos del 15 %:** sin ellos el lote se llevaba el 26 % del valor
  de venta contra el 16 % que piden 370 lotes de Production; con ellos, 17,7 %.

Los casos se calculan al leer, con el hash de sus entradas (`inputHash`); no
se guarda una corrida hasta que el owner elija un caso (`F13-09`).

### `deal-parking-1.0.0` — cocheras mensuales con tinglado

> Lo implementado en `F13-24` difiere: descubierta salvo en el Centro, alquiler
> declarado y sin etapa de espera, y sólo con edificios cerca
> (`parking-demand-1.0.0`, `F15-07`). Manda la
> [enmienda de la ADR 0089](../architecture/adr/0089-real-estate-intelligence-cordoba.md#enmienda-del-2026-12-07-playa-de-cocheras-f13-24).

La idea del owner: una inversión baja sobre el **lote**, no sobre la casa.
Se demuele parte o toda la construcción, se pone un tinglado y un portón y
entran autos. Puede ser el destino final o una **etapa de espera** que paga el
lote hasta un desarrollo mayor (§11, `deal-develop-1.0.0` con etapa previa).

```
area_libre      = area_lote − cubierta_que_queda               # demoler todo → cubierta_que_queda = 0
tinglado_m2     = min(tinglado_declarado, fos × area_lote)     # la cubierta nueva no pasa el FOS
plazas          = floor(area_libre / m2_por_plaza)             # con circulación y maniobra (§10)
capex           = demolido_m2 × costo_demolicion_m2
                + tinglado_m2 × costo_tinglado_m2
                + porton + piso_e_iluminacion
costo_total     = precio × (1 + buy_cost_pct + commission_pct) + capex
ingreso_mes     = plazas × alquiler_cochera_p25 × ocupacion
noi_anual       = ingreso_mes × 12 × (1 − gastos_pct)
rendimiento     = noi_anual / costo_total
repago_capex    = capex / noi_anual                             # años en recuperar lo invertido sobre el lote
```

- `m2_por_plaza` incluye circulación y maniobra en un lote abierto; un garaje en planta con rampas es otro caso y no entra.
- `demolido_m2`, `tinglado_declarado` y los costos unitarios se investigan
  en `F13-08` (§10) y el owner los ajusta por caso; el tinglado va por m² de
  cubierta, el portón como un monto.
- Que el uso admita cocheras (`uses_allowed`) es condición: sin eso el caso se
  niega con `parking_use_not_allowed`. Si un tinglado computa o no para el FOS
  se confirma en la consulta del municipio; mientras tanto se toma el FOS como
  tope, que es lo conservador.
- `alquiler_cochera_p25` es la banda de avisos de cochera en alquiler de la
  zona: el p25. El rango medido en Córdoba va de ARS 10.000 a ARS 105.000 por
  mes; un promedio de ciudad sería el error más caro del caso.

Dos lecturas: **rendimiento sobre el total** (lote incluido), que dice si la
cochera se sostiene sola como inversión final, y **repago del capex**, que dice
cuánto tarda en volver lo que se puso encima del lote. Sensibilidad: ocupación
60/75/90 % × alquiler p25/p50/p75.

### `deal-flip-2.0.0` — remodelar y revender

```
costo_total   = precio × (1 + buy_cost_pct + commission_pct) + obra
venta_neta    = reventa(alcance) × (1 − descuento) × (1 − sell_cost_pct − commission_pct)
ganancia      = venta_neta − costo_total
margen        = ganancia / costo_total
margen_anual  = (1 + margen)^(12 / meses) − 1
equilibrio    = costo_total / (m² × (1 − descuento) × (1 − sell_cost_pct − commission_pct))
```

`reventa(alcance)` es `resale-value-1.0.0` (§10); dura 6, 8 o 10 meses.

### `deal-livein-2.0.0` — remodelar para vivir

```
costo_propio  = precio × (1 + buy_cost_pct + commission_pct) + obra
alternativa   = reventa(alcance) × (1 − descuento) × (1 + buy_cost_pct + commission_pct)
diferencia    = costo_propio − alternativa          # negativo = ahorra
```

Sin IRR: responde «¿esta casa en Juniors me sale más o menos que una con la
obra hecha en Juniors?», en dólares.

### `deal-rent-1.0.0` — alquilarla

```
neto_anual    = alquiler_mes × 12 × ocupacion × (1 − gastos_pct)
renta_neta    = neto_anual / (precio × (1 + buy_cost_pct + commission_pct) + obra)
precio_maximo = (neto_anual / 8 % − obra) / (1 + buy_cost_pct + commission_pct)
```

El alquiler sale del modelo de los alquileres de vivienda guardados —sin los
amoblados, los temporarios ni los imposibles (`rental-terms-1.0.0`)—, y sólo con
tres parecidos cerca (`no_rent_market`). Una cochera en venta usa el alquiler de
la playa y no lleva obra. Es una foto del día: sin indexación ni sendero de tipo
de cambio.

### `deal-develop-1.0.0` — demoler y desarrollar

```
construible     = buildable-envelope (§9)
vendible        = construible × eficiencia            # se investiga en F13-08
ventas_netas    = vendible × p50_nuevo × (1 − descuento) × (1 − sell_cost_pct − commission_pct)
costo_obra      = construible × costo_m2_obra_nueva × (1 + blandos) + demolicion
residual        = (ventas_netas − costo_obra) / (1 + margen_desarrollador)
oferta_maxima   = residual / (1 + buy_cost_pct + commission_pct)
incidencia      = precio / construible                  # USD por m² construible
```

`p50_nuevo` sale de la banda de departamentos a estrenar de la zona. Desde
`deal-develop-1.2.0` (`F13-15`) el departamento tipo se valúa con el valor de
la tierra del lote, y sin tres departamentos en venta en el barrio y los que
lo tocan el caso se nombra `no_apartment_market`: no hay evidencia de que ahí
se vendan departamentos. La
incidencia del aviso se compara con la mediana de incidencia de los terrenos y
casas a demoler del mismo barrio. `margen_desarrollador` se investiga en
`F13-08`. Sensibilidad: FOT ±0,3 × precio nuevo p25/p50/p75. Sin
zonificación, el caso se muestra sólo como sensibilidad sobre FOT.

#### Con cocheras como etapa previa

El owner puede comprar hoy, explotar el lote como cochera `años_espera` años y
desarrollar después. A grandes rasgos y a precios de hoy (sin crecimiento ni
inflación):

```
noi_espera        = noi_anual_cochera × años_espera
costo_entrada     = precio × (1 + buy_cost_pct + commission_pct) + capex_cochera
residual_luego    = residual con demolicion ya pagada       # el tinglado se desarma, sin valor de rescate
resultado_espera  = residual_luego + noi_espera − costo_entrada
resultado_ya      = residual − precio × (1 + buy_cost_pct + commission_pct)
cobertura_espera  = noi_anual_cochera / costo_entrada      # cuánto paga la cochera por año de espera
```

Se muestran juntos **desarrollar ya** y **cochera y después desarrollar**, con
`cobertura_espera` a la vista: es la cifra que dice si la cochera paga la
espera o sólo la hace más larga. Sensibilidad: `años_espera` 2/5/10 × alquiler
de cochera p25/p50/p75.

## 12. Negociación

`re_negotiation` (`negotiation-log-1.0.0`) guarda por aviso, append-only:
fecha, parte, monto, moneda, condiciones, el caso elegido con su cifra
congelada y el resultado (`open`, `accepted`, `rejected`, `withdrawn`).

`negotiation-leverage-1.0.0`:

- Rango de oferta: de `min(p25, precio × 0,90)` a `min(p50, precio)`. Un
  aviso que pide en el `p25` o debajo va del 90 % al 100 % de lo que pide,
  marcado; la baja ya observada es una palanca y no se resta (owner,
  2026-12-01: el rango literal se invertía en 149 de 638 avisos).
- Punto de retirada: `min(p50, precio, máximo del caso elegido)` —vivir: el
  precio que iguala comprarla terminada; flip: el que deja ganancia cero;
  desarrollo: su oferta máxima—, con el caso congelado al elegirlo. Un caso
  debajo del inicio del rango se marca con la diferencia; el rango no se
  mueve.
- Palancas con su cifra: días publicado, bajas, republicaciones, dispersión
  entre duplicados y percentil en la banda.

## 12 bis. Cartera, visitas y mapa

`re_portfolio` (`listing-portfolio-1.0.0`) guarda por aviso, append-only, la
etapa del owner y sus visitas: humedad (`none`/`minor`/`severe`), estructura
(`sound`/`minor_cracks`/`compromised`), instalaciones (`current`/`dated`),
orientación (ocho rumbos), ruido (`low`/`moderate`/`high`), un alcance elegido
y notas en texto plano de hasta 500 caracteres. Un rubro no mirado es `null`.

`visit-remodel-scope-1.1.0`, sobre la visita más reciente de la casa (sin visita,
«a reciclar» es `systems` y todo lo demás `finishes`):

| Visita                                             | Alcance                |
| -------------------------------------------------- | ---------------------- |
| Alcance elegido por el owner                       | el elegido             |
| Estructura comprometida o humedad grave            | `full`                 |
| Fisuras, humedad leve o instalaciones viejas       | `systems`              |
| Humedad, estructura e instalaciones vistas y sanas | `finishes`             |
| Alguno de los tres sin mirar                       | sólo sube el publicado |

Orientación y ruido no mueven la obra. Sin visita, los casos usan el estado
publicado (`good`/`new` → terminaciones, el resto → reciclaje).

`portfolio-view-1.0.0` marca por aviso seguido el precio movido desde que se
sigue (misma moneda), la baja confirmada por la ficha, la republicación y
«no visto desde». `listing-map-1.0.0` pone una casa por punto con la
ubicación más precisa de sus avisos y cuenta lo que no tiene punto por motivo.

## 12 ter. Lo que no es una venta

`re_listing_exclusions` (`listing-exclusion-1.0.0`) guarda por aviso,
append-only, dos bases: el owner (`exclude` o `include`, un botón, sin motivo)
y la regla (`propose` con motivo y frase de `sale-object-1.0.0`, `clear`).
Gana la última del owner; sin ella, una propuesta sólo se marca con su porqué.

| Motivo de la regla  | Qué se vende                           | Frases                                                         |
| ------------------- | -------------------------------------- | -------------------------------------------------------------- |
| `business_goodwill` | Un negocio, no el inmueble             | fondo de comercio, valor/derecho de llave, venta de negocio    |
| `partial_price`     | Una posición con saldo por pagar       | faltan/restan/quedan … cuotas, saldo de cuotas, plan de ahorro |
| `rights_transfer`   | Derechos sobre un boleto o un contrato | cesión de boleto/derechos/posición, venta de derechos          |
| `bare_ownership`    | La propiedad sin el uso                | nuda propiedad, usufructo                                      |
| `fractional_share`  | Una parte indivisa                     | cuota parte, parte/porcentaje indiviso                         |

Un aviso excluido no es mercado: sale antes de la deduplicación y, con eso,
del AVM, los comparables, las unidades y todo lo que se lee de ellas.

## 13. Lo que falta y cómo se nombra

| Código                        | Qué falta                                                    |
| ----------------------------- | ------------------------------------------------------------ |
| `zoning_unknown`              | Parcela sin zonificación; el caso va con sensibilidad de FOT |
| `location_imprecise`          | Sin dirección con número ni pin propio; sin parcela          |
| `comparable_band_unavailable` | Menos de 30 avisos del segmento                              |
| `no_apartment_market`         | Menos de 3 departamentos en venta en el barrio y su zona     |
| `parking_use_not_allowed`     | El patrón urbanístico no admite cocheras en esa parcela      |
| `no_rent_market`              | Menos de 3 alquileres parecidos en el barrio y su zona       |
| `remodel_scope_undeclared`    | Sin alcance de obra ni presupuesto propio                    |
| `surface_missing`             | El aviso no publica superficie                               |
| `price_on_request`            | «Consultar precio»                                           |
| `price_currency_ambiguous`    | El aviso mezcla monedas                                      |
| `fx_unavailable`              | No hay tipo de cambio oficial en los 7 días previos          |

Nunca se completa con cero, con el promedio de la ciudad ni con otro barrio.

## 14. Oráculos

1. **Fixtures sintéticas** con los bordes: superficie nula, precio en ARS,
   «consultar precio», parcela sin zonificación, la misma casa en tres agencias,
   una republicación, un pin compartido.
2. **Capturas reales reducidas** de cada portal, congeladas en el repositorio
   por excepción del owner a la ADR 0023 (ADR 0089, Decisión 10):
   `listing-corpus-reducer-1.0.0` borra teléfonos, correos, nombres de
   particulares, URLs de fotos y scripts que no son datos; un manifiesto fija
   cada archivo por `sha256` con su fecha y su `parse_basis`.
3. **El backtest** de §8: error y cobertura contra avisos que el modelo no vio.

La suite no abre red (`tests/setup/no-network.ts`). La extensión se prueba
con Playwright cargándola desempaquetada sobre las fixtures y las capturas
congeladas.
