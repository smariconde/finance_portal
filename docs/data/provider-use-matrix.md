# Matriz de uso personal, cache, retención y cuotas

- Estado: baseline de gobierno; ningún proveedor real está aprobado ni integrado
- Versión: 0.1
- Revisión primaria: 2026-08-21
- Próxima revisión: antes de cada `approved_for_spike`. Una aceptación no vence
  por tiempo (owner, 2026-12-21)
- Registro relacionado: [`source-registry.md`](source-registry.md)
- Alcance: instancia de un solo owner en `personal`; `demo` usa únicamente fixtures

## Decisión del owner del 2026-08-25

El owner declaró que la aplicación **no tendrá deployment público** y que todo el
uso es particular ([ADR 0004](../architecture/adr/0004-personal-first-runtime.md)).
Eso cambia qué preguntas siguen abiertas en esta matriz:

- Las columnas de **demo pública** y **redistribución** dejan de aplicar: no existe
  una superficie anónima que pueda publicar un dato de tercero. Lo que se conserva
  es la columna de uso e ingesta personal.
- El owner aprueba el **scraping de Comafi** para obtener programas y ratios de
  CEDEAR, y el uso de **Yahoo Finance** para precios, tipo de cambio y granos, ambos
  para consumo personal. Ninguno de los dos cobra ni requiere cuenta.
- Lo que **sigue vigente** es todo lo que protege al propio proyecto: no commitear
  payloads capturados ni credenciales al repositorio público, respetar cuotas y
  backoff para no hacerse bloquear, y conservar provenance y versión de parser para
  poder auditar de dónde salió cada número.
- El presupuesto sigue siendo **cero**: ninguna fuente elegida cobra. Si una fuente
  futura exige pago, es una decisión nueva y explícita.

**Hallazgo del 2026-09-21, al preparar `F7-01`.** Se revisaron los términos de las
candidatas de precios antes de escribir su ADR, y el resultado reordenó la Fase 7:

- **Tiingo** parecía la mejor candidata —contrato explícito, licencia de uso
  personal, y un endpoint que devuelve OHLC sin ajustar con `divCash` y
  `splitFactor` fechados en una sola request— hasta leer sus ToU. El §1.6(a)
  **prohíbe al plan gratuito persistir el dato en una base**, que es literalmente
  lo que `F7-01` construye. La página de precios no lo dice; sólo los términos. Es
  el mismo error que `F2-06` ya había documentado en sentido inverso: la
  conclusión de derechos vive en los términos, no en la página del producto, y no
  vale hasta que baja a la fila del registro.
- **Yahoo** funciona técnicamente —una request sin credencial devuelve 1.254
  cierres diarios y 20 dividendos fechados— pero no concede nada: no hay contrato.
- El resto del panorama gratuito tiene la misma forma: o prohíbe persistir, o no
  concede nada.

Por eso la Fase 7 arrancó por `F7-02`, que no necesita precios.

**Decisión del owner del 2026-09-22.** Entre pagar un plan, incumplir un contrato
aceptado o usar una fuente sin contrato, eligió **Yahoo**
([ADR 0026](../architecture/adr/0026-daily-prices-source.md)). El razonamiento que
queda registrado: aceptar los términos de Tiingo para después violar una cláusula
concreta expone más que no tener contrato —hay cuenta, identidad y una key que
cortan sin aviso, y el incumplimiento quedaría escrito en un repositorio
público—, y da lo mismo que Yahoo con un contrato roto encima.

Eso obligó a una decisión de vocabulario: el gate de ingesta exige `allowed`, y
marcar así a Yahoo habría corrompido el significado del valor del que depende todo
el gate. Los derechos ganaron `owner_accepted` —«nadie lo concede; el owner
decidió proceder igual»—, que habilita una corrida pero **nunca** una superficie
pública.

<a id="cedear"></a>

**Hallazgo del 2026-09-23, al preparar `F7-03`.** La aprobación del 2026-08-25 decía
«scraping de Comafi». Al medirla aparecieron tres cosas que la cambiaban:

- **hay dos emisores**, no uno: la CNV autoriza a Banco Comafi y a Caja de Valores,
  y no comparten ningún subyacente. Contra el S&P 500 del grafo personal, Caja de
  Valores es el único emisor de F, UAL, MU, OXY, UBER, PANW, MOS y ABNB: un registro
  sólo de Comafi diría de esas ocho que no tienen CEDEAR, y una tabla parcial no
  prueba una ausencia;
- **Comafi prohíbe almacenar, por escrito.** Sus
  [términos legales](https://www.comafi.com.ar/1759-Terminos-Y-Condiciones-Legales-De-Banco-Comafi.note.aspx)
  y el pie de la página de programas dicen «Prohibida la duplicación, distribución o
  almacenamiento en cualquier medio». No es un «no se concede», como Yahoo: es una
  prohibición, y la aprobación era anterior a leerla;
- **Caja de Valores no publica términos** de uso para su sitio: ni concede ni
  prohíbe.

**Decisión del owner del 2026-09-23.** Usar **las dos fuentes**, las dos en
`owner_accepted`, con la cláusula de Comafi citada en su fila del registro en vez de
resumida ([ADR 0027](../architecture/adr/0027-cedear-registry-sources.md)). Lo que
se guarda son hechos normalizados —programa, ISIN, código de Caja de Valores, ratio
y subyacente resuelto—; ningún payload, y las fixtures de los tests son sintéticas.

Las filas de abajo conservan su revisión de términos como registro histórico. Su
columna de resultado se relee bajo esta decisión.

## Propósito

Esta matriz convierte términos, avisos legales y límites técnicos en restricciones
ejecutables para el portal. Registra por fuente qué uso puede defenderse con evidencia
primaria, qué persistencia necesita el producto y qué presupuesto interno deberá aplicar
el adaptador. No es asesoramiento legal ni sustituye el plan o contrato que el owner
acepte en el futuro.

Completar este documento no autoriza una integración. Todas las fuentes permanecen en
`rights_review_pending` o `rights_unreviewed` hasta que el owner apruebe un spike
concreto. Crear una cuenta, aceptar términos, pagar, usar una credencial o descargar un
payload real exige ese gate posterior.

## Regla de decisión

- `confirmado`: una fuente primaria vigente cubre el uso indicado.
- `condicional`: el permiso depende del plan, dataset, atribución o configuración.
- `desconocido`: la evidencia revisada no lo dice; falla cerrado.
- `restringido`: la evidencia lo prohíbe o el producto decidió no hacerlo.

Una página pública, un botón de descarga o un endpoint funcional no convierten
`desconocido` en `confirmado`. Ante conflicto, manda el contrato o plan concreto más
restrictivo. El estado se degrada a `suspended` cuando cambian los
términos o no puede reconstruirse la evidencia.

## Clases de persistencia del portal

| Clase                | Contenido                                                                            | Retención local objetivo                                                                      | Cache de Next.js                            | Borrado                                                                     |
| -------------------- | ------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------- | ------------------------------------------- | --------------------------------------------------------------------------- |
| `R0 transient`       | buffer necesario para validar y normalizar                                           | memoria o staging cifrado; máximo 24 horas y fuera de backups                                 | nunca                                       | automático al publicar o fallar la corrida                                  |
| `R1 operations`      | requests, páginas, bytes, latencia, status, backoff y costo; sin secretos ni payload | 90 días móviles                                                                               | nunca                                       | mantenimiento futuro y borrado manual                                       |
| `R2 source snapshot` | documento o payload raw permitido, hash, parser y provenance                         | vida de la instancia para reproducibilidad; sin TTL silencioso                                | nunca como almacenamiento                   | manual o por obligación contractual; conservar tombstone/hash si se permite |
| `R3 normalized`      | observaciones, identidades, mappings, transformaciones y derivados permitidos        | vida de la instancia o hasta borrado manual                                                   | sólo DTO derivado, separado por modo y tags | borrado explícito con invalidación de dependencias                          |
| `R4 AI trace`        | evidence IDs, input minimizado, política, routing, costo y output aceptado           | output aceptado junto al snapshot; intentos no aceptados 90 días; prompt completo desactivado | nunca                                       | manual, incluidas copias locales controladas                                |

`R2` sólo existe si la fila permite raw. Si no, la observación usa
`raw_value_status=license_restricted` y conserva únicamente identificadores, hashes y
transformaciones autorizados. Backups heredan la misma política y no extienden un plazo
contractual.

La cache de Next.js es derivada y descartable. No contiene respuestas raw, credenciales,
documentos licenciados ni datos que puedan cruzar `personal | demo`. Invalidarla nunca
borra Postgres ni reinicia un presupuesto.

## Matriz de derechos y retención

| Fuente                    | Uso personal y automatización                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | Persistencia local propuesta                                                                                                                                                                                     | Export, demo pública y transferencia a IA                                                                                                                                                                                                      | Resultado de 0B.4                                                                                                                                                     |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `sec-edgar`               | Confirmado: acceso público, API sin key, copia y redistribución con cita; automatización sujeta a Fair Access y User-Agent responsable.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | `R2 + R3`: filings, submissions y company facts versionados durante la vida de la instancia.                                                                                                                     | Export personal permitido con cita. La demo seguirá usando fixtures. IA queda condicional al data map de Fase 7.                                                                                                                               | Elegible para gate del owner; aún no `approved_for_spike`.                                                                                                            |
| `datahub-sp500-pddl`      | Confirmado bajo PDDL 1.0 para el paquete publicado. Su upstream es Wikipedia y no prueba membresía oficial.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | `R2 + R3`: un snapshot por commit/hash y fecha; no se reescribe.                                                                                                                                                 | PDDL 1.0 admite export personal de la clasificación y membresía con atribución; la demo usa fixture propio y el dataset sólo define un universo de desarrollo.                                                                                 | Elegible para gate del owner con pin exacto.                                                                                                                          |
| `openfigi`                | Confirmado para FIGI/Open Symbology: uso, almacenamiento y redistribución sin fee; los identificadores de terceros enviados al mapping conservan sus restricciones.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | `R3`; descartar raw después de normalizar salvo fixture sanitizada autorizada.                                                                                                                                   | Export de FIGI permitido. No exportar identificadores propietarios de otra fuente por inferencia.                                                                                                                                              | Elegible como reconciliación secundaria, nunca árbitro automático.                                                                                                    |
| `bcra-itcrm-xlsx`         | El aviso legal del BCRA permite reutilización informativa, educativa o académica con cita y prohíbe uso comercial sin autorización. Descarga automática del XLSX acotada por decisión del owner para `F9-17`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | `R3`: sólo la columna ITCRM normalizada, con versiones observadas; el libro no se conserva.                                                                                                                      | Atribuir BCRA y fecha observada. Sin demo público, export ni transferencia a IA.                                                                                                                                                               | `approved_personal` para la instancia privada; revisión de derechos 2027-05-12.                                                                                       |
| `bcra-monetarias-v4`      | Confirmado para integración automatizada y desarrollos internos. El aviso permite reutilización informativa, educativa o académica con cita, contexto íntegro y sin fin comercial.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | `R2 + R3`: catálogo, metodología y observaciones fechadas; conservar revisiones. El aviso no fija TTL.                                                                                                           | Atribuir “BCRA” y fecha de descarga. Uso comercial requiere autorización; demo live e IA quedan restringidos.                                                                                                                                  | `approved_personal` desde el 2026-11-02 ([ADR 0065](../architecture/adr/0065-bcra-monetary-catalog-vintages.md)); revisión de derechos hasta el 2027-05-01.           |
| `bcra-cambiarias-v1`      | Mismo aviso legal que Estadísticas Monetarias, enlazado por la página de APIs para cada API: reutilización informativa, educativa o académica con cita, contexto íntegro y sin fin comercial.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | `R2 + R3`: cotizaciones diarias fechadas de USD, EUR, BRL y CNY; conservar revisiones.                                                                                                                           | Atribuir “BCRA” y fecha de descarga. Uso comercial requiere autorización; demo live e IA quedan restringidos.                                                                                                                                  | `approved_personal` desde el 2026-11-03 ([ADR 0067](../architecture/adr/0067-bcra-official-fx-quotes.md)); revisión de derechos hasta el 2027-05-01.                  |
| `argentina-series-tiempo` | Confirmado por dataset: ICA (74), IMIG (452) y PIB a precios corrientes (9) se publican bajo CC BY 4.0, verificado en la metadata de cada serie el 2026-11-03. La fuente primaria (INDEC, Secretaría de Hacienda) queda nombrada en cada definición.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | `R3`: observaciones normalizadas con revisión por punto; sin respuesta cruda.                                                                                                                                    | Atribuir «Datos Argentina» y el organismo de cada serie. IA restringida.                                                                                                                                                                       | `approved_personal` desde el 2026-11-03 ([ADR 0069](../architecture/adr/0069-argentina-activity-fiscal-external.md)); revisión de derechos hasta el 2027-05-03.       |
| `indec-api`               | Confirmado: el Catálogo API-INDEC permite «copiar, reutilizar o redistribuir» citando la fuente primaria; acceso automatizado con cuenta gratuita y token JWT de 12 meses.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | `R3`: observaciones normalizadas con su signo convencional; sin respuesta cruda.                                                                                                                                 | Citar «Fuente: INDEC» y el servicio de datos consultado. IA restringida.                                                                                                                                                                       | `approved_personal` desde el 2026-11-03 ([ADR 0069](../architecture/adr/0069-argentina-activity-fiscal-external.md)); revisión de derechos hasta el 2027-05-03.       |
| `damodaran-current-data`  | Los términos autorizan el uso «as part of your regular occupation or research» con atribución y prohíben revender los datos. No mencionan la descarga automatizada: el owner la aceptó el 2026-10-02, acotada a cuatro archivos ([ADR 0032](../architecture/adr/0032-damodaran-reference-datasets.md)); desde la [ADR 0034](../architecture/adr/0034-operations-weighted-country-risk.md) el riesgo país es el `.xlsx`, que nunca se guarda. La [ADR 0040](../architecture/adr/0040-failure-probability-employee-options.md) agrega Ginzu para la tabla de fracaso, también sin guardar el libro. El owner autorizó `margin.html` como séptimo archivo para `F6-21` ([ADR 0063](../architecture/adr/0063-derived-growth-valuation.md)); sólo se conservan el margen operativo ajustado y la cantidad de empresas por industria. | `R3`: filas normalizadas por release, con la etiqueta publicada y la observación como disponibilidad. La página **no** se conserva (`rawStorage: restricted`).                                                   | Export personal con atribución. Display público e IA restringidos.                                                                                                                                                                             | `approved_personal`; acceso automatizado en `owner_accepted`, el resto `allowed` según los términos.                                                                  |
| `iso-mic-register`        | Confirmados download y calendario mensual; la publicación fomenta procesamiento automatizado. No se identificó licencia de reutilización.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | Nada real hasta aclarar derechos. Diseño: `R2 + R3` por publicación y fecha efectiva.                                                                                                                            | Export, redistribución e IA desconocidos.                                                                                                                                                                                                      | `blocked_rights`; consultar a la Registration Authority o hallar licencia.                                                                                            |
| `alpaca-market-data`      | Confirmados API, cobertura y cuota de Trading API Basic. El acuerdo individual prohíbe reproducir, distribuir, vender o explotar comercialmente market data sin consentimiento. Retención y derivados no quedan claros.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | Sólo `R0 + R1` para una prueba autorizada; no persistir barras reales hasta confirmar por escrito `R2/R3`, duración y obligaciones al terminar el plan.                                                          | Export y demo live restringidos. IA desconocida y deshabilitada.                                                                                                                                                                               | `blocked_rights`; la persistencia histórica es condición de adopción.                                                                                                 |
| `yahoo-finance`           | **Sin concesión contractual.** El endpoint no está documentado como API pública y los términos de Yahoo no autorizan la extracción automatizada; que responda `200` no convierte `desconocido` en `confirmado`. El owner decidió usarlo igual el 2026-09-22 para consumo personal, con la decisión fechada y motivada ([ADR 0026](../architecture/adr/0026-daily-prices-source.md)), y el 2026-11-03 también para las patas del CCL implícito por pares ADR ([ADR 0068](../architecture/adr/0068-implied-ccl-adr-pairs.md)).                                                                                                                                                                                                                                                                                                    | `R1 + R3`: cierres crudos y eventos fechados. El payload **no** se conserva (`rawStorage: restricted`).                                                                                                          | Export personal. Display público e IA restringidos: una decisión del owner asume un riesgo propio y no fabrica un derecho frente a terceros.                                                                                                   | `approved_personal` con derechos en `owner_accepted`, nunca `allowed`.                                                                                                |
| `tiingo-eod`              | **Restringido para este producto en el plan gratuito.** Los ToU (§1.6(a), actualizados el 2026-08-05) prohíben al Starter Plan «write, save, archive, back up, or otherwise retain Tiingo Data in any persistent or durable storage», nombrando **bases de datos** entre los sistemas alcanzados; sólo permiten memoria volátil o cache no persistente durante la operación. El plan pago (Power, USD 30/mes individual) sí permite persistir mientras está activo.                                                                                                                                                                                                                                                                                                                                                             | Nada real en el plan gratuito: la tabla de precios de `F7-01` es exactamente lo que §1.6(a) prohíbe. Con plan pago, `R3` mientras la suscripción siga activa.                                                    | Export y display a terceros restringidos («internal use means you may not display or share the data with another person or organization»). Los _Derived Products_ (§1.6(c)) se pueden conservar si no permiten reconstruir el dato subyacente. | `blocked_rights` en el plan gratuito, por la misma razón que Alpaca: **la persistencia es la condición de adopción**. Elegible sólo como decisión de gasto explícita. |
| `comafi-cedear`           | **Prohíbe almacenar, por escrito**: «Prohibida la duplicación, distribución o almacenamiento en cualquier medio». Emite 364 de los programas. El owner decidió usarlo igual el 2026-09-23, con la cláusula citada ([ADR 0027](../architecture/adr/0027-cedear-registry-sources.md)).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | `R3`: programa y ratio versionados, CEDEAR como security propia. El JSON y la planilla **no** se conservan (`rawStorage: restricted`). La planilla sólo corrobora el símbolo local por ISIN y código (ADR 0056). | Export personal. Display público e IA restringidos.                                                                                                                                                                                            | `approved_personal` con derechos en `owner_accepted`, nunca `allowed`.                                                                                                |
| `caja-valores-cedear`     | Sin términos publicados para el sitio: ni concede ni prohíbe. Es el segundo emisor autorizado por la CNV (59 programas). El owner decidió usarlo el 2026-09-23 ([ADR 0027](../architecture/adr/0027-cedear-registry-sources.md)).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               | `R3`: programa y ratio versionados, CEDEAR como security propia. El HTML **no** se conserva (`rawStorage: restricted`).                                                                                          | Export personal. Display público e IA restringidos.                                                                                                                                                                                            | `approved_personal` con derechos en `owner_accepted`, nunca `allowed`.                                                                                                |
| `bna-fx`                  | Los términos permiten descargar «para uso personal y privado» y prohíben reproducir, modificar o transmitir sin autorización escrita. El `GET` de descarga responde sin sesión. El owner decidió usarlo el 2026-11-04 porque es el dólar con el que la Cámara Arbitral convierte su pizarra ([ADR 0071](../architecture/adr/0071-soy-basis-sources.md)).                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | `R1 + R3`: divisa comprador normalizada por día. El CSV **no** se conserva.                                                                                                                                      | Export, display público e IA restringidos.                                                                                                                                                                                                     | `approved_personal` con derechos en `owner_accepted`.                                                                                                                 |
| `alpha-vantage`           | Licencia «personal, non-commercial» que incluye de forma explícita «investment analysis, research, testing, monitoring, and any other activities that are private and individual in nature»; no prohíbe guardar. Plan gratis de 25 requests/día con la clave del owner. El owner la eligió el 2026-11-18 ([ADR 0083](../architecture/adr/0083-consensus-estimates-forward-pe.md)).                                                                                                                                                                                                                                                                                                                                                                                                                                              | `R3`: consenso por ejercicio (FY1 y FY2) como cadena de revisiones; los trimestres se cuentan y se descartan. La respuesta **no** se conserva.                                                                   | Export, display público e IA restringidos; asistente del owner `owner_accepted`.                                                                                                                                                               | `approved_personal`.                                                                                                                                                  |
| `ecb-data-portal`         | Aviso legal del ECB: «users of this website may make free use of the information obtained directly from it», citando al ECB como fuente y diciendo si el dato se modificó; uso en documentos vendidos con aviso. La API SDMX se ofrece para acceso automatizado. Leído el 2026-11-25 ([ADR 0087](../architecture/adr/0087-foreign-private-issuers.md)).                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | `R2 + R3`: los últimos diez días hábiles del rendimiento par a 10 años de la curva AAA, como release de referencia; la respuesta no se conserva.                                                                 | Atribuir «European Central Bank (ECB)» y decir que se pasó de porcentaje a fracción.                                                                                                                                                           | `approved_personal` con derechos `allowed`.                                                                                                                           |
| `ambito-riesgo-pais`      | Sin términos accesibles: el pie dice «Términos y condiciones de uso» sin enlace y «Todos los derechos reservados». El índice EMBI es de J.P. Morgan, que exige licencia para redistribuirlo. El histórico de cierres trae la serie desde 1998 en una respuesta JSON. El owner decidió usarla sólo en el portal personal el 2026-11-17 ([ADR 0080](../architecture/adr/0080-argentina-country-risk-source.md)).                                                                                                                                                                                                                                                                                                                                                                                                                  | `R1 + R3`: cierre diario normalizado en puntos básicos; el valor del día no se lee. La respuesta **no** se conserva.                                                                                             | Export, display público, IA y asistente del owner restringidos.                                                                                                                                                                                | `approved_personal` con derechos en `owner_accepted`.                                                                                                                 |
| `iol-oauth`               | Login de cada titular con su usuario y contraseña, en el cuerpo de un `POST` a `/auth/token`. Misma decisión del owner que `iol-api` ([ADR 0093](../architecture/adr/0093-family-wealth-read-only-iol.md)).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | Los tokens, sellados por titular en la base de trading. La contraseña **no** se guarda.                                                                                                                          | Nada se muestra ni se exporta.                                                                                                                                                                                                                 | `approved_personal` con derechos en `owner_accepted`.                                                                                                                 |
| `iol-api`                 | Cuentas propias de los dos titulares con sus credenciales. Los términos de la API no se leyeron: el enlace público lleva a una página general y el owner decidió seguir, porque el uso es personal, el 2026-12-23 ([ADR 0093](../architecture/adr/0093-family-wealth-read-only-iol.md)). El token también puede operar; Torii sólo admite `GET`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | `R1 + R3`: tenencias, movimientos, fichas y cierres normalizados en la base de trading. La respuesta **no** se conserva.                                                                                         | Las tenencias propias se exportan; datos de mercado, display público e IA restringidos. El asistente del owner, con permiso de cada titular.                                                                                                   | `approved_personal` con derechos en `owner_accepted`.                                                                                                                 |
| `bcr-cac-pizarra`         | Sin términos publicados; el sitio dice «Todos los derechos reservados». La exportación de la consulta histórica trae la pizarra desde 2000 en una planilla. El owner decidió usarla el 2026-11-04 ([ADR 0071](../architecture/adr/0071-soy-basis-sources.md)).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | `R1 + R3`: precio pizarra normalizado por día de operación; `S/C` como nulo. La planilla **no** se conserva.                                                                                                     | Export, display público e IA restringidos.                                                                                                                                                                                                     | `approved_personal` con derechos en `owner_accepted`.                                                                                                                 |
| `magyp-estimaciones`      | Sin licencia declarada en el sitio de Estimaciones Agrícolas; la misma serie, de la misma dirección, se publica CC BY 4.0 una campaña atrás. El owner decidió usarlo el 2026-11-04 conciliando cada corrida con ese archivo ([ADR 0071](../architecture/adr/0071-soy-basis-sources.md)).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | `R1 + R3`: superficies, producción y rendimiento por campaña. El CSV **no** se conserva.                                                                                                                         | Export, display público e IA restringidos.                                                                                                                                                                                                     | `approved_personal` con derechos en `owner_accepted`.                                                                                                                 |
| `magyp-datos-abiertos`    | Confirmado: CC BY 4.0 declarada en el dataset de soja de datos.magyp.gob.ar (2026-11-04).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | Ninguna: se lee para conciliar Estimaciones y se descarta.                                                                                                                                                       | Export con atribución; display público e IA restringidos.                                                                                                                                                                                      | `approved_personal`.                                                                                                                                                  |

BYMA, Chicago y MEP/CCL no heredan derechos de estas filas. IPC y canastas del INDEC entraron con `F9-08` incremento 1 y dos rutas
exactas en la allowlist. Cada servicio restante entra con su slice y su fila.
Entran como `rights_unreviewed` cuando se elija un dataset y endpoint concretos.

## Matriz de cuotas y presupuesto interno

`bcra-rem-release` (`F9-18`) tiene diez requests por día y dos por ronda
declarada: página de publicación y planilla enlazada. No hay cuota externa
publicada; el tope es prudencia interna. La [ADR 0075](../architecture/adr/0075-bcra-rem-release-forecasts.md)
separa el dato observado del informe crudo. El owner aprobó el 2026-11-13 uso
personal y persistencia de medianas normalizadas; la automatización acotada
figura como `owner_accepted`. `rawStorage`, `derivedStorage`, `publicDisplay`,
`export` y `aiTransfer` están `restricted`; la atribución al BCRA es obligatoria.

Los límites internos son hard caps, no metas de consumo. Se aplican por fuente y entorno,
incluyen reintentos y quedan por debajo de la cuota publicada cuando existe. Un page view
tiene presupuesto de proveedor igual a cero.

| Fuente                                                                       | Límite externo evidenciado                                                                                                                                 | Hard cap interno inicial                                                                                                                                                                                          | Cadencia y unidad de trabajo                                                                                                                                                                                                                                                                                             | Acción al alcanzar límite                                                                                                                                                                                                                                       |
| ---------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `sec-edgar`                                                                  | máximo Fair Access: 10 requests/s agregadas                                                                                                                | 2 requests/s, concurrencia 1 y 1.000 requests/run —implementados en `F2-03`—; **2.000 requests/día por fuente, contados en PostgreSQL** —`F2-05` inc. 3—; hasta 64 archivos históricos de submissions por empresa | backfill por empresa como job durable con lease por fuente y reserva de 66 requests por empresa (ADR 0015); submissions detecta cambios; company facts sólo para CIK cambiados                                                                                                                                           | pausar el job con `not_before`, persistir cursor y reanudar con backoff —implementado en `F2-05`—; agotado el día, la corrida para y el contador se repone a las 00:00Z; el owner puede frenar la fuente con `pnpm ingestion:sources --disable`; nunca rotar IP |
| `datahub-sp500-pddl`                                                         | sin cuota publicada para el archivo                                                                                                                        | 2 requests/run, 4 por proceso y **10 requests/día**; 1 snapshot/día; objetivo mensual o manual                                                                                                                    | commit conocido, hash y publicación atómica                                                                                                                                                                                                                                                                              | conservar snapshot anterior y marcar check fallido                                                                                                                                                                                                              |
| `openfigi` sin key                                                           | mapping: 25 requests/min y 10 jobs/request; search: 5 requests/min                                                                                         | mapping: 12/min; search: 2/min; máximo 250 jobs/run                                                                                                                                                               | batching por identificador + MIC; sólo candidatos ambiguos                                                                                                                                                                                                                                                               | respetar headers/`429`; checkpoint sin aceptar match ambiguo                                                                                                                                                                                                    |
| `bcra-itcrm-xlsx`                                                            | sin cuota publicada                                                                                                                                        | 2 segundos entre requests, concurrencia 1 y **10 descargas/día** internas                                                                                                                                         | una descarga del XLSX histórico por corrida manual; el archivo se descarta                                                                                                                                                                                                                                               | `429` o `503` detiene la corrida; no se modifica lo guardado                                                                                                                                                                                                    |
| `bcra-monetarias-v4`                                                         | control por IP sin cifra; páginas de catálogo 1.000, datos 3.000 y metodología 250                                                                         | 2 segundos entre requests (30/min), concurrencia 1, 500 requests/run y **300 requests/día** —implementados en `F9-01`—                                                                                            | catálogo y metodología: 9 requests por corrida; series: historia entera la primera vez y una página (3.000 puntos) después                                                                                                                                                                                               | un `429` o `503` corta la corrida con su `Retry-After`, sin reintentar; lo guardado no se toca                                                                                                                                                                  |
| `bcra-cambiarias-v1`                                                         | control por IP sin cifra; `limit` de 10 a 1.000, contado en cotizaciones                                                                                   | 2 segundos entre requests (30/min), concurrencia 1, 500 requests/run y **100 requests/día** —implementados en `F9-03`—                                                                                            | maestro: 1 request; monedas: historia entera la primera vez (30 requests las cuatro) y una página (1.000 cotizaciones) después                                                                                                                                                                                           | un `429` o `503` corta la corrida con su `Retry-After`, sin reintentar; lo guardado no se toca                                                                                                                                                                  |
| `argentina-series-tiempo`                                                    | cuota contractual no confirmada                                                                                                                            | 2 segundos entre requests, concurrencia 1, 50 requests/run y **50 requests/día** —implementados en `F9-04`—                                                                                                       | una página por serie (hasta 1.000 períodos): 8 requests por vuelta del set declarado                                                                                                                                                                                                                                     | `429` o `503` corta la corrida con su `Retry-After`; lo guardado no se toca                                                                                                                                                                                     |
| `indec-api`                                                                  | la FAQ remite a «límites por tipo de cuenta» que los términos no publican                                                                                  | 1,5 segundos entre requests, concurrencia 1, 60 requests/run y **60 requests/día** —implementados en `F9-04`—                                                                                                     | EMAE: 19 requests por vuelta; `F9-08` declara 28 series de IPC, canastas, IPI, SIPM, ICC y salarios, con dos requests por serie (nivel y variación publicada), 56 por vuelta. Una vuelta de ambos sets excedería el tope diario de 60: se ejecutan en días separados; el set nuevo aún no entra en el refresh automático | `401`/`403` corta la corrida nombrando el token vencido; `429` o `503` corta con su `Retry-After`                                                                                                                                                               |
| `damodaran-current-data`                                                     | sin cuota publicada                                                                                                                                        | 1 request/s, concurrencia 1 y 7 requests/run; **20 requests/día por fuente**, contados en PostgreSQL                                                                                                              | siete archivos, a mano; el `.xlsx` del riesgo país se actualiza varias veces por año y su nombre se fija en código                                                                                                                                                                                                       | el tope diario corta la corrida; el owner puede frenar la fuente con `pnpm ingestion:sources --disable`                                                                                                                                                         |
| `iso-mic-register`                                                           | publicación mensual, sin cuota publicada                                                                                                                   | 1 archivo por release y máximo 2 requests/run                                                                                                                                                                     | preferir CSV; pin de publicación y fecha efectiva                                                                                                                                                                                                                                                                        | no automatizar hasta resolver derechos                                                                                                                                                                                                                          |
| `alpaca-market-data` Basic                                                   | 200 requests históricos/min; histórico desde 2016; últimos 15 minutos restringidos                                                                         | 100 requests/min, concurrencia 2 y 1.000 requests/run                                                                                                                                                             | barras `1Day` multi-symbol, paginación y job EOD                                                                                                                                                                                                                                                                         | breaker al 80% del cap interno o primer `429`; conservar cursor/snapshot                                                                                                                                                                                        |
| `yahoo-finance`                                                              | sin cuota publicada                                                                                                                                        | 1 request/s, concurrencia 1 y 600 requests/run; **700 requests/día por fuente**, contados en PostgreSQL                                                                                                           | una request por security trae cinco años de cierres más splits y dividendos; job a mano, nunca programado                                                                                                                                                                                                                | el tope diario para la corrida y el contador se repone a las 00:00Z; el owner puede frenar la fuente con `pnpm ingestion:sources --disable`                                                                                                                     |
| `comafi-cedear` / `caja-valores-cedear`                                      | sin cuota publicada                                                                                                                                        | 1 request/s, concurrencia 1 y 5 requests/run; **10 requests/día por fuente**, contados en PostgreSQL                                                                                                              | Comafi: dos requests (JSON y símbolo local de la planilla); Caja: una request; job a mano, semanal o ante un aviso del emisor                                                                                                                                                                                            | el tope diario corta la corrida; el owner puede frenar cada fuente con `pnpm ingestion:sources --disable`                                                                                                                                                       |
| `openrouter`                                                                 | pago por uso sobre el crédito prepago de la clave                                                                                                          | 1 request/s, concurrencia 1; **100 requests/día** y **USD 0,10 por tarea, USD 1,00 por día UTC**, reservados antes de cada llamada en PostgreSQL (`ai-spend-1.0.0`)                                               |
| `tavily`                                                                     | plan gratuito: 1.000 créditos/mes; búsqueda básica = 1                                                                                                     | **10 requests/día por fuente**, contados en PostgreSQL; sólo búsqueda básica                                                                                                                                      |
| `alpha-vantage`                                                              | plan gratis: 25 requests/día                                                                                                                               | 1,5 segundos entre requests, concurrencia 1, 25 requests/run y **25 requests/día** —implementados en `F6-29`—                                                                                                     |
| `ecb-data-portal`                                                            | sin cuota publicada                                                                                                                                        | 1 segundo entre requests, concurrencia 1, 4 requests/run y **20 requests/día** —implementados en `F6-55`—                                                                                                         |
| `ambito-riesgo-pais`                                                         | sin cuota publicada                                                                                                                                        | 2 segundos entre requests, concurrencia 1, 2 requests/run y **10 requests/día** —implementados en `F9-21`—                                                                                                        |
| `iol-oauth`                                                                  | No publicado                                                                                                                                               | **100 requests/día** entre todos los titulares (`F16-02`); un login o una renovación es un request                                                                                                                | Al conectar y al vencer el access token de 15 minutos                                                                                                                                                                                                                                                                    | La página lo nombra; un rechazo no se reintenta hasta un login nuevo                                                                                                                                                                                            |
| `iol-api`                                                                    | 25.000 llamadas mensuales sin cargo según el tarifario, sin decir para qué puerta ni si es por cuenta; ningún límite visto en 1.072 pedidos en 64 segundos | 1 segundo entre requests, concurrencia 1 y **700 requests/día** entre las dos cuentas (`F16-02`), que con `iol-oauth` suman 800                                                                                   | Al abrir: cuenta, saldos y panel; fichas una vez por semana, sólo de las ON que más operan                                                                                                                                                                                                                               | Se detiene y muestra lo guardado con su fecha                                                                                                                                                                                                                   |
| `bcr-cac-pizarra` / `bna-fx` / `magyp-estimaciones` / `magyp-datos-abiertos` | sin cuota publicada                                                                                                                                        | 2 segundos entre requests, concurrencia 1, 10 requests/run y **20 requests/día por fuente** —implementados en `F9-05`—                                                                                            |

Headers más restrictivos siempre mandan. Cada intento futuro escribe en
`provider_usage`: fuente, plan, operación, requests, páginas, filas, ventana, bytes,
status, latencia, costo/créditos, retry, `Retry-After`, cursor y breaker. Los contadores
no se reinician por redeploy ni por invalidar cache.

Desde la [ADR 0020](../architecture/adr/0020-source-daily-budget-kill-switch.md) los
topes diarios de esta tabla son ejecutables: `SOURCE_DAILY_REQUEST_BUDGETS` los declara
en código y `ingestion_source_budgets` los cuenta por fuente y día UTC, compartido por
todos los procesos. **Una fuente que no figure en esa constante no emite ninguna
llamada**, aunque esté en la allowlist de egress y tenga derechos aprobados. El owner
puede bajar un tope o frenar una fuente con `pnpm ingestion:sources`; subirlo es un
cambio de código. Cambiar una cifra de esta tabla obliga a cambiar la constante en el
mismo diff.

## Logos guardados (`F11-16`, 2026-11-16)

`logo-dev` es una fuente personal de imágenes por decisión expresa del owner
([ADR 0077](../architecture/adr/0077-persisted-company-logos.md)). Uso personal,
automatización, raw y almacenamiento normalizado son `owner_accepted`;
derivados, exhibición pública, export e IA son `restricted`. La imagen validada
se conserva en la base privada, sin vencimiento automático. No se publica en Git.

El techo interno es 600 requests por día UTC, compartido por endpoint y CLI,
con kill switch; una request por faltante, sin redirects, 8 segundos y 256 KiB.
La respuesta debe ser un PNG de 128 × 128 px, decodificado y recodificado. Un
404 se recuerda un día y una falla transitoria cinco minutos. El render de la
página sigue sin llamar proveedores; su petición separada de imagen puede
descargar ese faltante. Una imagen guardada no vuelve a llamar a logo.dev.

El navegador recibe sólo el recurso propio. La clave y el origen configurado
permanecen en el servidor. El proveedor ve el símbolo pedido y el origen real
de la aplicación cuando la clave restringe dominios. No recibe cuenta, trades,
tesis, saldos ni datos financieros. Ver el [runbook](../runbooks/company-logos.md).

## Consenso de analistas

`F6-29`, [ADR 0083](../architecture/adr/0083-consensus-estimates-forward-pe.md).
`EARNINGS_ESTIMATES` de Alpha Vantage, un pedido por ticker valuado, al abrir su
valuación una vez por día de Nueva York. La clave viaja como parámetro `apikey`
que agrega la puerta (`env_query`); ningún log lleva la query. La respuesta no
fecha nada: la disponibilidad es la captura y el P/E forward histórico empieza
en la primera. El EPS del consenso puede ser ajustado, no el GAAP de la SEC. Se
cita «Alpha Vantage».

## Calendario de publicaciones

- `alpha-vantage` comparte los mismos derechos y los 25 pedidos diarios del
  consenso. El calendario de resultados conserva el símbolo de la fuente y las
  revisiones de fecha, franja y estimación para uso personal. La respuesta cruda
  se descarta.
- `fred` usa la [API de fechas](https://fred.stlouisfed.org/docs/api/fred/releases_dates.html)
  y sus [términos](https://fred.stlouisfed.org/docs/api/terms_of_use.html). El
  portal conserva en privado las fechas normalizadas de ocho publicaciones
  oficiales, con atribución y el aviso de FRED. La puerta agrega
  `FRED_API_KEY` y el límite interno es de ocho pedidos al día. El payload,
  la redistribución, la exportación y la transferencia a IA quedan restringidos.
- `bcra-calendario-informes` conserva fechas normalizadas del [calendario
  oficial](https://www.bcra.gob.ar/calendario-de-informes/) para uso no comercial
  con atribución al BCRA, según su [aviso legal](https://www.bcra.gob.ar/aviso-legal/).
  Dos pedidos por día UTC como tope interno. La vista programa uno por día de
  Buenos Aires.

## Riesgo país

`F9-21`, [ADR 0080](../architecture/adr/0080-argentina-country-risk-source.md).
La cifra es el spread de la Argentina en el EMBI de J.P. Morgan (EMBI+ hasta el
2025-09-29, EMBI Global Diversified desde el 2025-09-30), leído del histórico
de cierres de Ámbito. ArgentinaDatos se descartó por calidad: es una copia de
Ámbito con decimales truncados, fines de semana rellenados y días faltantes, y
sus términos no cambian la licencia de la serie de terceros. Se cita «J.P.
Morgan (EMBI), vía Ámbito»; nada de la serie sale del portal personal.

`F9-26` lee el valor del día desde `/riesgopais/variacion` para la tarjeta
personal, con fecha de Ámbito y hora de consulta. La cache en memoria vence en
cinco minutos. La cotización tiene su propio presupuesto de 24 pedidos por
día UTC y comparte el freno del histórico. Los valores intradiarios quedan
fuera de almacenamiento permanente y de exportación.

## Ubicación de los avisos inmobiliarios

`F13-06`, [ADR 0089](../architecture/adr/0089-real-estate-intelligence-cordoba.md)
(enmienda del 2026-11-28). Tres fuentes públicas, todas con licencia libre y
leídas el 2026-11-28:

| Fuente                     | Qué se lee                                                                             | Licencia     | Tope diario | Ritmo      |
| -------------------------- | -------------------------------------------------------------------------------------- | ------------ | ----------- | ---------- |
| `georef-ar`                | `POST /direcciones` en lotes de hasta 1.000                                            | CC BY 4.0    | 10          | 1 pedido/s |
| `idecor-geoserver`         | WFS: la capa 8256 y los edificios en PH, enteros cada 30 días, y una parcela por punto | CC BY-SA 4.0 | 600         | 1 pedido/s |
| `cordoba-gobierno-abierto` | El KMZ de barrios 2023 cada 30 días                                                    | CC BY-SA AR  | 4           | 1 pedido/s |

Georef está en alfa y no define cuotas abiertas; IDECOR prohíbe sobrecargar la
plataforma; ninguna publica un número, así que el ritmo es propio. Se guardan
la calle normalizada y el punto, los polígonos de las capas y la parcela
(nomenclatura, superficie, estado); de los edificios, sólo el centro y la
cantidad de unidades (`F15-07`); nunca la cuenta ni la valuación fiscal.
Atribución en la ficha: «Georef (CC BY 4.0), IDECOR (CC BY-SA 4.0) y
Municipalidad de Córdoba».

## Servicios que reciben datos del portal

### OpenRouter

- Aprobado para uso personal el 2026-10-02 por la
  [ADR 0033](../architecture/adr/0033-ai-layer-industry-resolution.md): tope de
  100 requests/día, USD 0,10 por tarea y USD 1,00 por día UTC, en código y en
  PostgreSQL, más el límite de crédito de la clave en la cuenta. Antes de eso
  estaba diferido con presupuesto efectivo `USD 0`.
- Ejecutable desde `F5-01` (2026-10-15): cada llamada reserva su peor caso
  —bytes del pedido al precio máximo de entrada más `max_tokens` al de salida—
  en `ai_spend_ledger` antes de salir y lo liquida con `usage.cost`; un
  transporte cortado o un costo no informado siguen contando el peor caso. El
  owner baja el tope del día con `pnpm ingestion:sources --spend-limit`, nunca
  lo sube. Medido con `pnpm ai:smoke`: los tres escalones contestaron bajo ZDR
  por USD 0,000123, 0,000041 y 0,000374, entre 11 y 23 veces menos que su reserva.
- OpenRouter declara no conservar prompts/respuestas salvo opt-in, pero guarda metadata.
  ZDR debe exigirse por request y sólo enruta a endpoints compatibles; su definición
  permite cache implícita en memoria.
- `data_collection=deny`, allowlist de modelos/proveedores y prompt logging desactivado
  son requisitos acumulativos.
- No se envían raw licenciados, documentos privados, credenciales, portfolios, datos
  personales ni texto que otra fuente prohíba transferir.
- Localmente se usa `R4`; el replay usa el output aceptado y no invoca nuevamente IA.
- Techo candidato no aprobado: USD 0,25/request, USD 2/día, USD 10/mes,
  20 requests/día y concurrencia 1. El menor límite entre key, guardrail y app manda.

### Tavily

- Aprobado para uso personal el 2026-10-02 por la
  [ADR 0033](../architecture/adr/0033-ai-layer-industry-resolution.md) en el plan
  gratuito (1.000 créditos/mes, sin tarjeta): búsqueda básica, tope de 10
  requests/día, sólo cuando el 10-K no alcanzó. Antes de eso estaba diferido con
  presupuesto efectivo `USD 0`.
- Alcanzable desde `F5-01` (allowlist, credencial y tope diario), sin llamada
  todavía: la primera es `F5-04`.
- Researcher publica 1.000 créditos/mes; search básico cuesta 1 y advanced 2. Development
  publica 100 requests/min, pero términos y privacidad permiten procesamiento amplio del
  input y compartir queries con índices de terceros.
- Sólo se permitirían queries públicas, allowlist de dominios,
  `include_answer=false` e `include_raw_content=false`. Nunca datos del owner, tesis
  privadas, prompts internos ni payloads de otro proveedor.
- Persistencia local: URL, título, fecha, hash y fragmento breve; no una copia íntegra ni
  el output como dato financiero.
- Techo candidato no aprobado: 10 requests/min, 10 créditos/día y 100/mes. Advanced,
  Extract, Crawl y Research permanecen deshabilitados hasta un gate específico.

## Confirmaciones obligatorias antes de los primeros spikes

### Alpaca

El owner debe conservar evidencia del plan y obtener respuesta escrita o contractual a:

1. si un usuario individual no profesional puede guardar barras diarias históricas en una
   base privada y por cuánto tiempo;
2. si puede conservar normalizados, ajustes de corporate actions y derivados;
3. si puede mostrarlos al mismo owner en localhost/deployment protegido y exportar un CSV
   exclusivamente personal;
4. qué cambia entre IEX y SIP demorado para EOD;
5. qué debe borrarse al cancelar o cambiar el plan.

Si no se permite `R3` durante la vida de la instancia, Alpaca se rechaza: volver a pedir
históricos en cada sesión contradice la arquitectura y el presupuesto.

### ISO MIC

Se necesita identificar términos o una confirmación sobre automatización, snapshots,
normalización, atribución, export personal y plazo de retención. La ausencia de respuesta
no habilita scraping; obliga a elegir una alternativa o mantener la capacidad `disabled`.

## Gate para cambiar una fila a `approved_for_spike`

1. Dataset, endpoint, plan y versión de términos están identificados.
2. La revisión primaria está registrada y sus URLs/hash están registrados.
3. Raw, normalizados, derivados, export, display e IA tienen valor no ambiguo.
4. El owner aprueba cuenta, términos, costo máximo y alcance de la prueba.
5. Existen schema Zod, fixture permitida, identidad, point-in-time y casos de `429`,
   timeout, parcial y cambio de schema.
6. El adaptador implementa hard cap, uso durable, backoff, cursor y breaker.
7. La prueba no publica datos live ni los mezcla con fixtures de `demo`.
8. Existe estrategia de salida: export autorizado, borrado, reemplazo y snapshot válido.

Una ADR posterior al spike decide `approved_personal`, presupuesto y fallback.

## Evidencia primaria revisada

- SEC: [API EDGAR](https://www.sec.gov/search-filings/edgar-application-programming-interfaces),
  [Fair Access](https://www.sec.gov/filergroup/announcements-old/new-rate-control-limits) y
  [difusión](https://www.sec.gov/about/privacy-information).
- Alpaca: [planes](https://docs.alpaca.markets/us/docs/about-market-data-api),
  [barras](https://docs.alpaca.markets/us/v1.1/reference/stockbarsingle-1) y
  [acuerdos](https://alpaca.markets/disclosures).
- DataHub/PDDL: [repositorio](https://github.com/datasets/s-and-p-500-companies) y
  [PDDL 1.0](https://opendatacommons.org/licenses/pddl/).
- OpenFIGI: [API](https://www.openfigi.com/api/documentation),
  [términos](https://www.openfigi.com/docs/terms-of-service) y
  [FAQ](https://www.openfigi.com/docs/faqs).
- ISO MIC: [registro oficial](https://www.iso20022.org/market-identifier-codes).
- BCRA: [APIs](https://www.bcra.gob.ar/apis-banco-central/) y
  [aviso legal](https://www.bcra.gob.ar/aviso-legal/).
- Datos Argentina: [Series de Tiempo](https://www.datos.gob.ar/dataset/jgm_3/archivo/jgm_3.13)
  y [dato abierto](https://www.datos.gob.ar/acerca/seccion/Glosario).
- Caja: [listado CEDEAR](https://cajadevalores.com.ar/Servicios/Cedears).
- BNA: [histórico](https://www.bna.com.ar/Cotizador/MonedasHistorico).
- BCR/CAC: [pizarra](https://www.cac.bcr.com.ar/es/precios-de-pizarra).
- Damodaran: [reglas de uso](https://pages.stern.nyu.edu/~adamodar/New_Home_Page/guide.html).
- OpenRouter: [ZDR](https://openrouter.ai/docs/guides/features/zdr),
  [data collection](https://openrouter.ai/docs/guides/privacy/data-collection),
  [guardrails](https://openrouter.ai/docs/guides/features/guardrails/overview) y
  [términos](https://openrouter.ai/terms/).
- Tavily: [créditos](https://docs.tavily.com/documentation/api-credits),
  [rate limits](https://docs.tavily.com/documentation/rate-limits),
  [términos](https://www.tavily.com/terms) y [privacidad](https://www.tavily.com/privacy).
