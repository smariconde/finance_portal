# Registro de fuentes

- Estado: contrato implementado; ningún proveedor real está integrado
- Versión: 0.3
- Fecha de revisión técnica: 2026-08-21
- Implementación: [`src/modules/ingestion/domain/source-registry-entry.ts`](../../src/modules/ingestion/domain/source-registry-entry.ts)
  y la tabla `source_registry` de [`src/server/db/schema.ts`](../../src/server/db/schema.ts)
- Política operativa: [`provider-use-matrix.md`](provider-use-matrix.md)
- Próximo gate relacionado: ADR de modos `personal | demo` y exposición de datos

## Propósito

Este registro identifica datasets y proveedores antes de que se conviertan en una
dependencia del producto. Separa viabilidad técnica de autorización contractual:
que una URL sea pública o que un endpoint responda no prueba que el plan concreto
permita automatización, persistencia, exportación o exposición a una IA.

Las filas de este documento son candidatas. Ninguna tiene estado
`approved_for_spike` o `active`; por lo tanto, este registro no autoriza llamadas,
creación de cuentas, uso de credenciales, compras ni persistencia de payloads.
La matriz de uso registra evidencia y límites propuestos, pero tampoco eleva por sí
sola el estado de aprobación.

## Estados

### Estado técnico

- `proposed`: fuente identificada, todavía sin revisión primaria actual.
- `technical_reviewed`: documentación primaria, dataset o endpoint comprobado.
- `spike_ready`: contrato técnico, schema esperado y fixture planificada.
- `integrated`: adaptador y contract tests aprobados para la fase activa.
- `suspended`: integración detenida por schema, calidad, licencia o seguridad.

### Estado de aprobación

- `rights_unreviewed`: no se revisó el plan o aviso legal aplicable.
- `rights_review_pending`: existe evidencia inicial, pero faltan condiciones
  concretas de automatización, cache, retención, derivados o exportación.
- `approved_for_spike`: el owner aprobó una prueba pequeña y su presupuesto.
- `approved_personal`: permitido para la instancia personal dentro de límites
  registrados.
- `approved_public_demo`: permitido para una demo anónima; por defecto ningún
  dataset live recibe este estado.
- `rejected`: no cumple derechos, cobertura, calidad, costo o seguridad.

El estado técnico no eleva el estado de aprobación automáticamente.

## Schema requerido

`sourceRegistryEntrySchema` es la frontera runtime y la tabla `source_registry`
espeja sus invariantes: cada derecho es una columna con default `unknown`, un
estado `approved_*` exige `rights_reviewed_at`, y `approved_public_demo` exige
`public_display_right = 'allowed'`. `evaluateIngestionRights` aplica el gate
**antes** de contactar al proveedor, de modo que una fuente sin revisión no
genera tráfico, no sólo deja de persistir.

Cada entrada ejecutable del `source_registry` contiene como mínimo:

```ts
type SourceRegistryEntry = {
  sourceId: string;
  displayName: string;
  owner: string;
  canonicalUrl: string;
  documentationUrls: string[];
  datasets: string[];
  endpoints: string[];
  authentication: "none" | "api_key" | "account" | "other";
  applicablePlan: string | null;
  rateLimit: string | null;
  attribution: string | null;
  expectedCadence: string;
  freshnessTarget: string;
  timezone: string | null;
  units: string[];
  currencies: string[];
  parserVersion: string | null;
  fixturePolicy: string;
  fallbackSourceIds: string[];
  rights: {
    personalUse: "unknown" | "allowed" | "restricted";
    automatedAccess: "unknown" | "allowed" | "restricted";
    rawStorage: "unknown" | "allowed" | "restricted";
    normalizedStorage: "unknown" | "allowed" | "restricted";
    derivedStorage: "unknown" | "allowed" | "restricted";
    publicDisplay: "unknown" | "allowed" | "restricted";
    export: "unknown" | "allowed" | "restricted";
    aiTransfer: "unknown" | "allowed" | "restricted";
    ownerAssistant: "unknown" | "allowed" | "restricted";
  };
  technicalStatus: string;
  approvalStatus: string;
  reviewedAt: string | null;
  rightsReviewedAt: string | null;
  reviewEvidence: string[];
  retentionClasses: Array<"R0" | "R1" | "R2" | "R3" | "R4">;
  quotaPolicyId: string | null;
  ownerNotes: string;
};
```

Una revisión de derechos **no vence**: `rightsReviewedAt` dice cuándo se decidió y
esa decisión rige hasta que el owner la cambie (owner, 2026-12-21). La columna
`rights_review_due_at` quedó sin uso, en `null`.

`unknown` falla cerrado. No equivale a permiso. Si el raw no puede persistirse,
las observaciones usan `raw_value_status=license_restricted` y conservan hash,
identificador y transformación permitidos; nunca se omite el hecho silenciosamente.
Las clases, hard caps y preguntas pendientes están definidas en la
[matriz operativa](provider-use-matrix.md).

## Declaraciones de corporate actions (`F2-04`, incremento 3b)

La fuente SEC suma el dataset explícito `sec.company-tickers-exchange` para
corroborar cambios de ticker declarados. La evidencia se descarga por el mismo
endpoint aprobado; no hay un host nuevo ni retención de payload. Una tabla con filas
rechazadas no permite confirmar que el ticker anterior desapareció. Las adquisiciones
usan `sec.submissions`, dos 8-K y un `425` compartido. La decisión del owner queda
separada mediante `decidedBy`, fecha, motivo y hash en los términos del evento
([ADR 0014](../architecture/adr/0014-declared-corporate-events.md)).

## Inventario prioritario

| Source ID                 | Dataset y uso previsto                                                                                                        | Fase | Estado técnico       | Aprobación              | Observaciones                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| ------------------------- | ----------------------------------------------------------------------------------------------------------------------------- | ---- | -------------------- | ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `sec-edgar`               | identidad CIK, submissions, filings y XBRL/companyfacts                                                                       | 2    | `integrated`         | `approved_personal`     | Universo, companyfacts, verificación de sucesiones de emisor, ratios de split de `companyconcept` y evidencia de traspasos, delistings y renombres en `submissions` integrados detrás del gate de derechos y del egress; User-Agent con contacto real y 2 req/s ([ADR 0010](../architecture/adr/0010-sec-xbrl-ingestion.md), [ADR 0011](../architecture/adr/0011-issuer-succession-reporting-lineage.md), [ADR 0012](../architecture/adr/0012-stock-splits-share-basis.md), [ADR 0013](../architecture/adr/0013-listing-events-dated-evidence.md)); companyfacts se guarda en la ventana de cinco ejercicios de la [ADR 0017](../architecture/adr/0017-sec-history-window.md); `rawStorage`, `publicDisplay` y `export` pasaron a `allowed` el 2026-09-18 para congelar extractos reales como oráculo de regresión, y `aiTransfer` sigue sin revisar a propósito ([ADR 0023](../architecture/adr/0023-frozen-sec-extracts-rights.md)) |
| `comafi-cedear`           | registro CEDEAR: programas, ISIN, código CV y ratio                                                                           | 7    | `integrated`         | `approved_personal`     | emisor de 364 programas; sus términos **prohíben** almacenar y el owner decidió proceder con la cláusula citada, derechos en `owner_accepted` ([ADR 0027](../architecture/adr/0027-cedear-registry-sources.md)); JSON de la tabla de programas; sólo el símbolo local de la planilla, reconciliado por ISIN y código (ADR 0056)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| `caja-valores-cedear`     | registro CEDEAR: programas, ISIN, código CV y ratio                                                                           | 7    | `integrated`         | `approved_personal`     | segundo emisor autorizado por la CNV; sin términos publicados, derechos en `owner_accepted` ([ADR 0027](../architecture/adr/0027-cedear-registry-sources.md)); tabla HTML de la página de CEDEAR, una request por corrida                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| `iso-mic-register`        | catálogo versionado de Market Identifier Codes                                                                                | 2    | `technical_reviewed` | `rights_review_pending` | ISO 10383 identifica venues; pin por publicación y fecha efectiva, no por nombre comercial                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `datahub-sp500-pddl`      | snapshot versionado del universo de desarrollo                                                                                | 2    | `spike_ready`        | `approved_personal`     | PDDL 1.0 permite el export personal de clasificación y membresía (`export: allowed`, F7-06); upstream Wikipedia, no prueba membresía oficial; pin por hash/fecha                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `alpaca-market-data`      | precios y barras históricas EOD del modo personal                                                                             | 2    | `technical_reviewed` | `rights_review_pending` | candidato, no integración; plan Basic y retención deben revisarse antes del spike                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `bcra-itcrm-xlsx`         | serie histórica diaria oficial del ITCRM, base 17/12/2015=100                                                                 | 9    | `integrated`         | `approved_personal`     | Libro XLSX oficial: sólo columna ITCRM, 10.907 puntos observados el 2026-11-12; conserva revisiones desde la descarga. Crudo restringido, normalizado permitido, uso personal no comercial con atribución al BCRA. Fuente en `F9-17`; sin ingesta automática ni export.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| `bcra-monetarias-v4`      | catálogo, observaciones y metodología monetaria                                                                               | 9    | `integrated`         | `approved_personal`     | v4 es la versión vigente; v3 deprecada desde 2026-02-28. Catálogo y metodología completos (1.610 variables) y observaciones del set declarado de 35 Principales Variables, con definición versionada por variable y revisiones por punto; acceso automatizado `allowed` por la página de APIs, uso no comercial con cita, crudo, exhibición pública e IA `restricted` ([ADR 0065](../architecture/adr/0065-bcra-monetary-catalog-vintages.md))                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `bcra-cambiarias-v1`      | maestro de monedas y cotizaciones diarias                                                                                     | 9    | `integrated`         | `approved_personal`     | Estadísticas Cambiarias v1: cotización publicada por el BCRA de USD, EUR, BRL y CNY desde 1992, sin metodología publicada; paginada por cotización, copias de un día unidas y días con valores distintos rechazados; mismos derechos que la monetaria ([ADR 0067](../architecture/adr/0067-bcra-official-fx-quotes.md))                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| `argentina-series-tiempo` | totales del ICA, IMIG (resultado primario e intereses) y PIB nominal anual                                                    | 9    | `integrated`         | `approved_personal`     | distribuidor de datasets CC BY 4.0 (ICA 74, IMIG 452, PIB 9); el EMAE ya no se lee de acá porque quedó una revisión atrás del INDEC, y el resultado financiero mensual viene vacío aunque su metadata llega a agosto de 2026 ([ADR 0069](../architecture/adr/0069-argentina-activity-fiscal-external.md))                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| `indec-api`               | Catálogo API-INDEC: EMAE, IPC por siete regiones y doce divisiones, CBA/CBT, IPI manufacturero y minero, SIPM, ICC y salarios | 9    | `integrated`         | `approved_personal`     | token JWT de la cuenta del owner (12 meses) que agrega la puerta; PostgREST de 1.000 filas sin fechas de publicación, así que la disponibilidad es la observación; los signos convencionales viajan con cada punto; IPC, canastas, IPI, SIPM, ICC y salarios concilian la última variación mensual publicada (`F9-08`); comercio exterior desagregado queda para su propio slice ([ADR 0069](../architecture/adr/0069-argentina-activity-fiscal-external.md))                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `bna-fx`                  | divisas del BNA, tipo comprador: el dólar de la pizarra de Rosario                                                            | 9    | `integrated`         | `approved_personal`     | CSV de `DescargarPorFecha`, la historia desde 2002 en una request; términos de uso personal, derechos en `owner_accepted` ([ADR 0071](../architecture/adr/0071-soy-basis-sources.md))                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| `alpha-vantage`           | consenso de EPS por ejercicio (FY1 y FY2) para el P/E forward y el PEG                                                        | 6    | `integrated`         | `approved_personal`     | `EARNINGS_ESTIMATES` con la clave gratis del owner (25/día) que la puerta agrega como `apikey`; la disponibilidad es la captura, cadenas de revisiones por ejercicio ([ADR 0083](../architecture/adr/0083-consensus-estimates-forward-pe.md))                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `iol-oauth`               | sesión de 20 minutos en `/auth/token`, sólo para la renta fija                                                                | 16   | `spike_ready`        | `approved_personal`     | Implementada en `F16-02` ([ADR 0093](../architecture/adr/0093-family-wealth-read-only-iol.md))                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `iol-api`                 | panel, fichas y cierres de ON, bonos y letras                                                                                 | 16   | `spike_ready`        | `approved_personal`     | API REST medida en `F16-01`; desde el 2026-12-25 no lee cuentas. Las fichas se validan antes de calcular ([ADR 0093](../architecture/adr/0093-family-wealth-read-only-iol.md))                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `iol-mcp-oauth`           | registro, autorización de cada titular y renovación del acceso al MCP de IOL                                                  | 16   | `spike_ready`        | `approved_personal`     | Implementada en `F16-02`; falta la primera autorización desde Production ([ADR 0093](../architecture/adr/0093-family-wealth-read-only-iol.md))                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `iol-mcp`                 | saldos, posiciones, historia y movimientos de las cuentas de dos titulares                                                    | 16   | `spike_ready`        | `approved_personal`     | MCP de IOL, medido en `F16-01`; lo lee `F16-03` ([ADR 0093](../architecture/adr/0093-family-wealth-read-only-iol.md))                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| `iol-mcp-orders`          | validación de órdenes, caución y fondos pedidas por el agente del owner                                                       | 16   | `spike_ready`        | `approved_personal`     | Medida el 2026-12-28 sin mandar ninguna orden; falta la caución y los fondos ([ADR 0093](../architecture/adr/0093-family-wealth-read-only-iol.md))                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| `cafci-planilla`          | cuotaparte, costo, rescate y calificación de las clases declaradas de los fondos de IOL                                       | 16   | `spike_ready`        | `approved_personal`     | Planilla diaria pública de CAFCI, medida en `F16-08` ([ADR 0093](../architecture/adr/0093-family-wealth-read-only-iol.md))                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `cnv-emisoras`            | cuentas de los balances anuales y del último trimestre de los emisores declarados                                             | 16   | `spike_ready`        | `approved_personal`     | Páginas públicas de la CNV, medidas en `F16-06` ([ADR 0093](../architecture/adr/0093-family-wealth-read-only-iol.md))                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| `fix-scr`                 | calificación de emisor de largo plazo, fecha y perspectiva                                                                    | 16   | `spike_ready`        | `approved_personal`     | Página pública por empresa, medida en `F16-06` ([ADR 0093](../architecture/adr/0093-family-wealth-read-only-iol.md))                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `balanz-ahorros`          | tenencias, saldos, MEP, valor diario y movimientos de la cuenta personal del owner                                            | 17   | `spike_ready`        | `approved_personal`     | La página de Balanz, leída por la extensión del owner y medida en `F17-01` ([ADR 0094](../architecture/adr/0094-personal-savings-balanz-extension.md))                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `ambito-riesgo-pais`      | riesgo país (spread EMBI de J.P. Morgan) en puntos básicos                                                                    | 9    | `integrated`         | `approved_personal`     | histórico de cierres de Ámbito desde 1998 en una request; sin términos publicados, derechos en `owner_accepted` sólo personales ([ADR 0080](../architecture/adr/0080-argentina-country-risk-source.md))                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| `bcr-cac-pizarra`         | pizarra de soja de la Cámara Arbitral en ARS/t                                                                                | 9    | `integrated`         | `approved_personal`     | exportación `.xlsx` de la consulta histórica, desde 2000 en una request; sin términos publicados, derechos en `owner_accepted` ([ADR 0071](../architecture/adr/0071-soy-basis-sources.md))                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `magyp-estimaciones`      | Estimaciones Agrícolas: superficies, producción y rendimiento de soja por campaña                                             | 9    | `integrated`         | `approved_personal`     | `POST` de formulario sin credencial; sin licencia declarada, conciliado en cada corrida contra el CSV CC BY ([ADR 0071](../architecture/adr/0071-soy-basis-sources.md))                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| `magyp-datos-abiertos`    | serie anual de soja CC BY 4.0, para conciliar                                                                                 | 9    | `integrated`         | `approved_personal`     | un archivo, una campaña detrás de Estimaciones                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `damodaran-current-data`  | ERP implícita, CRP, betas por industria y spreads por rating                                                                  | 3    | `integrated`         | `approved_personal`     | tres páginas HTML y el `.xlsx` del riesgo país —países y regiones de la misma descarga, ADR 0034—, una request cada uno; releases con disponibilidad igual a la observación y filas normalizadas, nunca la página ([ADR 0032](../architecture/adr/0032-damodaran-reference-datasets.md))                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| `openrouter`              | modelos para propuestas cualitativas estructuradas                                                                            | 5    | `integrated`         | `approved_personal`     | `POST /api/v1/chat/completions` con credencial que agrega la puerta; ZDR, `data_collection=deny`, `require_parameters` y `max_price` fijados en código por request; escalera `ai-model-ladder-1.0.0`; gasto reservado en USD por tarea y por día (`F5-01`, [ADR 0033](../architecture/adr/0033-ai-layer-industry-resolution.md))                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `tavily`                  | búsqueda con extracto como segunda evidencia                                                                                  | 5    | `integrated`         | `approved_personal`     | plan gratuito; allowlist `POST /search` con credencial que agrega la puerta y 10 requests/día; consulta con nombre de empresa e industrias candidatas, nunca datos del owner; integrada en `F5-04` como último recurso de la industria, sin abrir nunca la URL de un resultado ([ADR 0033](../architecture/adr/0033-ai-layer-industry-resolution.md))                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |

## Inventario diferido

| Source ID          | Uso posible                                      | Fase | Estado técnico       | Aprobación              | Condición de entrada                                                                           |
| ------------------ | ------------------------------------------------ | ---- | -------------------- | ----------------------- | ---------------------------------------------------------------------------------------------- |
| `indec-direct`     | releases y series cuya fuente primaria sea INDEC | 6    | `proposed`           | `rights_unreviewed`     | elegir datasets y contratos concretos, no tratar el portal completo como un endpoint           |
| `byma-cedear`      | contexto oficial de negociación CEDEAR           | 2    | `proposed`           | `rights_unreviewed`     | definir si aporta datos estructurados o evidencia documental                                   |
| `openfigi`         | reconciliación secundaria de identificadores     | 2    | `technical_reviewed` | `rights_review_pending` | mapping puede devolver múltiples instrumentos; exigir scope/MIC y revisión de matches ambiguos |
| `chicago-soy-feed` | contrato/futuro de soja Chicago                  | 6    | `proposed`           | `rights_unreviewed`     | seleccionar feed con licencia y política de roll; no hay candidato aprobado                    |
| `mep-ccl-feed`     | referencias MEP/CCL                              | 6    | `proposed`           | `rights_unreviewed`     | exige fuente contractual y metodología visible                                                 |

## Evidencia primaria revisada

### SEC EDGAR

La [documentación oficial de EDGAR](https://www.sec.gov/search-filings/edgar-application-programming-interfaces)
describe submissions, XBRL company facts, frames y archivos bulk; indica que las
APIs públicas no requieren key y que el acceso automatizado debe cumplir la
política de la SEC. El diseño usará CIK como identidad, accession y fechas de
filing/acceptance como lineage, y validará una muestra XBRL con Arelle/EFM y DQC.

### Identidad y mercados

La [SEC advierte](https://www.sec.gov/search-filings/edgar-search-assistance/accessing-edgar-data)
que sus asociaciones CIK, ticker y exchange se actualizan periódicamente pero no
garantizan exactitud ni alcance. Se usarán para candidatos de búsqueda, no para
crear joins irreversibles.

ISO publica el estándar [ISIN 6166](https://www.iso.org/standard/78502.html) para
instrumentos y el [registro MIC 10383](https://www.iso20022.org/market-identifier-codes)
para venues. El [mapping de OpenFIGI](https://www.openfigi.com/api/documentation)
conserva variantes de scope y puede devolver múltiples candidatos; será una ayuda
secundaria, nunca un árbitro automático. La semántica completa vive en el
[modelo de identidad](identity-model.md).

### Alpaca

La [comparación oficial de planes](https://docs.alpaca.markets/us/docs/about-market-data-api)
publica para Trading API Basic cobertura de acciones y ETF de EE.UU., históricos
desde 2016 y 200 llamadas históricas por minuto. Basic ofrece IEX en tiempo real;
el [endpoint de barras](https://docs.alpaca.markets/us/reference/stockbarsingle-1)
acepta `iex` y `sip`, paginación, `asof` y ajustes.

El repositorio conserva `ALPACA_DATA_FEED=iex` como default seguro de configuración.
El uso de SIP demorado para EOD, los derechos de retención y el presupuesto del
plan concreto quedan abiertos para la matriz contractual. Ningún documento debe
confundir el default del endpoint con el entitlement de la cuenta.

### CEDEAR y universo

Hay **dos emisores** de CEDEAR autorizados por la CNV, Banco Comafi y Caja de
Valores, y el registro lee a los dos (`F7-03`,
[ADR 0027](../architecture/adr/0027-cedear-registry-sources.md)). Ninguna de las
dos publicaciones es un historial ni fecha lo que publica: el registro toma la
observación como vigencia, supersede lo que cambia y retira lo que el emisor deja
de listar. Comafi publica el mismo registro dos veces —el JSON que alimenta su
tabla y una planilla descargable— y no coinciden; la publicación de registro es el
JSON, por la razón medida que da la ADR.
Desde `F6-08` ([ADR 0056](../architecture/adr/0056-cedear-peso-value.md)),
la planilla aporta sólo la identificación local, corroborada por ISIN y código
contra el JSON. Son dos requests medidas de Comafi; ni el libro ni el JSON se
guardan. Caja aporta la columna «Símbolo BYMA». Ambos abren listings `XBUE` en
ARS con símbolos versionados y disponibilidad igual a la observación.
Yahoo entrega el cierre ARS `<símbolo>.BA` sobre la security CEDEAR: mismo
contador y derechos `owner_accepted` que la acción. No se incorpora un feed CCL;
la referencia implícita usa los dos cierres del mismo día y el ratio vigente.

El [dataset S&P 500](https://github.com/datasets/s-and-p-500-companies)
declara PDDL y campos como ticker, sector y CIK, pero su fuente operativa es
Wikipedia. Se acepta sólo como universo de desarrollo versionado, no como prueba
de membresía oficial ni fuente de fundamentales.

### Argentina

El [catálogo de APIs del BCRA](https://www.bcra.gob.ar/apis-banco-central/)
publica Estadísticas Monetarias v4 y la deprecación de Principales Variables v3.
La [API Series de Tiempo](https://www.argentina.gob.ar/datos-abiertos/api-series-de-tiempo)
agrega indicadores oficiales de múltiples organismos; la fuente y metodología de
cada serie siguen siendo parte de su identidad.

El [histórico de divisas del BNA](https://www.bna.com.ar/Cotizador/MonedasHistorico)
y la [pizarra de la Cámara Arbitral de Cereales](https://www.cac.bcr.com.ar/es/precios-de-pizarra)
son referencias candidatas para FX y Rosario. La pizarra expresa precios spot en
ARS/t y explica que su conversión informativa usa divisa comprador BNA; el portal
persistirá ambos insumos y el descalce de fecha si existiera.

### Riesgo e IA

Desde `F4-05` ([ADR 0040](../architecture/adr/0040-failure-probability-employee-options.md))
la misma fuente suma únicamente `pc/fcffsimpleginzu.xlsx` para su tabla por
rating (`damodaran.failure-rates`). Se verifica y descarta el libro, se guardan
siete filas normalizadas con diez horizontes y la observación fecha la release.
Desde `F6-21` ([ADR 0063](../architecture/adr/0063-derived-growth-valuation.md))
se suma `margin.html` para el margen operativo ajustado por arrendamientos e
I+D, con una release de 96 industrias observada el 2026-10-28. El presupuesto
de proceso es de siete archivos y el diario sigue en 20.

Los [datasets actuales de Damodaran](https://pages.stern.nyu.edu/~adamodar/New_Home_Page/datacurrent.html)
publican fecha de actualización y datasets de ERP, riesgo país, betas y costos de
capital. Cada descarga futura se guarda como snapshot versionado, no como un
valor global sin fecha.

OpenRouter documenta [structured outputs](https://openrouter.ai/docs/guides/features/structured-outputs),
[routing con ZDR](https://openrouter.ai/docs/guides/routing/provider-selection) y
[controles de data collection](https://openrouter.ai/docs/guides/privacy/data-collection).
Esas capacidades técnicas no aprueban transferir datos del owner. Desde la
[ADR 0033](../architecture/adr/0033-ai-layer-industry-resolution.md) cada
pedido las exige en código, y `F5-01` puso allowlist, credencial, tope diario,
gasto en dólares y breaker antes de la primera llamada. Qué puede viajar a un
modelo lo decide el `aiTransfer` de cada fuente de origen, comprobado por
`ai-transfer-1.0.0` al armar cada prompt (`F5-03`); el primer dataset que viaja es
`sec.annual-report-documents`, secciones dirigidas del último 10-K: `sec-edgar` pasó a
`allowed` (copiar con cita), y Damodaran, Yahoo, Comafi y Caja siguen sin
poder viajar.

`F6-21` lee además la nota fiscal del 10-K conocido al corte mediante dos
solicitudes SEC medidas como máximo. Conserva sólo el hecho monetario, la fecha,
el identificador documental y la regla de uso cuando puede conciliar un único
saldo; no almacena el HTML. El extracto reducido de MU 2026 queda como fixture
SEC bajo la excepción de corpus de la ADR 0023 y reproduce una negativa por
jurisdicciones no conciliadas.

## Contrato de observación

Toda observación persistida incluye:

- `source_id` y URL o identificador documental;
- `as_of`, `available_at`, `fetched_at` y fecha de publicación/filing si aplica;
- período, frecuencia, timezone, unidad y moneda;
- `raw_value`, `normalized_value` y `raw_value_status`;
- concepto original, taxonomía o campo de origen;
- transformación y parser versionados;
- vintage, restatement y relación con la versión anterior;
- content hash, flags de calidad e `ingestion_run_id`.

La ausencia de un campo obligatorio produce rechazo, quarantine o quality flag
según el metric catalog. Nunca se repara con cero o una estimación silenciosa.

El envelope mínimo que valida staging ya existe en
[`staged-record.ts`](../../src/modules/ingestion/domain/staged-record.ts). Los
campos que se asignan en la publicación —identidad interna, revisión,
`recorded_at` e `ingestion_run_id` del dato— los agrega `F1-04` en
[`publish-observations.ts`](../../src/modules/observations/application/publish-observations.ts)
y quedan persistidos en la tabla `observations`.

«Incluye» se cumple por la fila o por su corrida: `source_id` y la versión del
parser se leen de `ingestion_runs`, y el ID externo del registro se reconstruye
con la regla de la fuente en vez de guardarse
([ADR 0018](../architecture/adr/0018-lighter-observation-rows.md)). Una fuente que
no pueda reconstruir su ID externo necesita otra decisión antes de publicar.

## Fixtures y modo demo

La fixture vigente vive en
[`demo-ingestion-fixtures.ts`](../../src/modules/ingestion/infrastructure/demo-ingestion-fixtures.ts)
y describe a `FixtureCo`, una empresa inexistente. Sus datasets ejercitan lote
completo, parcial, vacío, parser roto y fuente caída; el proveedor que los sirve
es [`fake-dataset-provider.ts`](../../src/modules/ingestion/infrastructure/fake-dataset-provider.ts),
que no importa cliente HTTP alguno.

- Fixtures de demo son sintéticas, deterministas, sanitizadas y versionadas.
- No son recordings ni copias de payloads del modo personal.
- Un fixture conserva formas y edge cases necesarios, no términos o marcas
  innecesarios del proveedor.
- Unit tests no usan red.
- Contract tests live futuros son pequeños, explícitos y no reemplazan fixtures.
- Si una licencia no permite conservar raw, tampoco se usa ese raw como fixture.

### Extractos reales congelados

Una fixture sintética prueba que el parser hace lo que creemos; no prueba que el
cable sea como creemos. Esa segunda mitad la cubre un **corpus congelado**, y la
[ADR 0023](../architecture/adr/0023-frozen-sec-extracts-rights.md) lo autoriza por
ahora sólo para `sec-edgar`. Un corpus no es un recording, y se distingue por
cuatro propiedades que tienen que valer a la vez:

1. es un extracto **elegido** de la fuente, no lo que pasó por una corrida del
   modo personal;
2. está **reducido** por una versión declarada del reductor, que dice qué tiró;
3. viene con **manifiesto**: URL, instante de descarga, bytes y `sha256`;
4. la fuente tiene sus derechos revisados en `allowed` para conservar y
   redistribuir.

Congelar no es cachear: el corpus se descarga una vez, entra por un diff revisable
y no vuelve a la red. Los derechos son por fuente: que una parezca abierta no
alcanza —`datahub-sp500-pddl` declara PDDL y `rawStorage` sigue en `unknown`—.

## Gate para elevar una fuente

Antes de `approved_for_spike` se debe cumplir la
[matriz operativa](provider-use-matrix.md#gate-para-cambiar-una-fila-a-approved_for_spike)
y además:

1. elegir dataset, endpoint y plan concretos;
2. registrar términos, licencia, atribución, cache, retención, derivados, export y
   transferencia a IA sin reemplazar `unknown` por inferencias;
3. definir presupuesto, rate limit interno, timeout, paginación y backoff;
4. especificar schema Zod, fixture, identidad y contrato point-in-time;
5. documentar fallback, freshness, reconciliación y failure modes;
6. obtener aprobación del owner para la prueba y cualquier costo o cuenta externa.

Después del spike, una ADR decide adopción, presupuesto y estrategia de salida.
Si los datos live fueran a mostrarse en una URL anónima, se abre un gate nuevo de
display, redistribución y alcance regulatorio.

## REM mensual (`F9-18`, 2026-11-12)

`bcra-rem-release` está en `integrated / approved_personal` para
`bcra.rem-monthly-inflation`. La edición de octubre de 2026 tiene página y
planilla oficiales verificadas; el adaptador acepta sólo esa ronda, exige la
fecha pública y el enlace exacto. El owner aprobó el 2026-11-13 sólo uso
personal, dos requests por edición y medianas normalizadas. El destino y el
presupuesto están declarados por separado:
dos requests por edición, diez por día, máximo 2 MB por respuesta, sin redirects.
No se conserva HTML ni XLSX, ni se exporta. Una nueva ronda requiere comprobar su página,
planilla y forma antes de ampliar la allowlist. Fuente y decisión:
[ADR 0075](../architecture/adr/0075-bcra-rem-release-forecasts.md).

## Logos persistidos (`F11-16`, 2026-11-16)

La fuente `logo-dev` y el dataset `logo-dev.company-logo` se integran por pedido
expreso del owner, que sustituye la decisión de no guardar de ADR 0062 con la
[ADR 0077](../architecture/adr/0077-persisted-company-logos.md). Sus derechos
de uso personal, automatización y almacenamiento llevan `owner_accepted`.
Exhibición pública, export, derivados e IA permanecen `restricted`.

Se conserva un PNG validado, hash, fuente, fecha y parser en una tabla propia
de activos visuales. No es una observación ni participa de snapshots financieros.
El símbolo es un localizador del proveedor, no una FK de identidad. La fuente
se sincroniza en el registro antes de la primera descarga medida. Endpoint,
cuota, límites y recuperación están en el [runbook](../runbooks/company-logos.md).

## Decisiones abiertas

- Alpaca IEX versus SIP demorado para el job EOD y los derechos del plan concreto.
- Fecha efectiva de los cambios de ratio CEDEAR: los emisores la publican en avisos
  a tenedores que el registro todavía no lee; hasta entonces un cambio se supersede
  al observarlo (ADR 0027).
- Cobertura point-in-time de foreign filers, ADRs e IFRS.
- Feed licenciado y política de roll para Chicago.
- Fuente contractual para MEP/CCL.
- Política de raw, cache y export por fuente argentina.
- Datos exactos que podrían transferirse a OpenRouter o Tavily en Fase 7.

## `ownerAssistant` (ADR 0078)

Desde `F11-17` el registro tiene una dimensión más: si los datos de la fuente
pueden llegar al asistente de IA que el owner usa por el MCP de sólo lectura
([ADR 0078](../architecture/adr/0078-owner-read-only-mcp.md), sección 6). Es
`owner_accepted` en todas las fuentes registradas por decisión del owner del
2026-11-16 («uso personal: el asistente del owner lee lo que el owner ya ve»),
y está separada de `aiTransfer`, que sigue gobernando las tareas IA propias del
portal. Cada sección de una respuesta del MCP declara sus fuentes; si alguna
dice `restricted` o `unknown`, o no tiene fila, la sección sale con el motivo
(`owner-assistant-1.0.0`). El espejo en PostgreSQL es la columna
`owner_assistant_right` (migración `0052`).
