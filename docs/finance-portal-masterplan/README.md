# Masterplan portable: portal financiero inteligente

Este directorio es un kit de arranque para crear un portal financiero personal en Next.js. El codigo puede ser publico, pero la instancia con datos y claves reales es de un unico owner: se ejecuta localmente o en un deployment protegido. Una demo anonima usa fixtures y no llama proveedores. No es una especificacion para copiar la app Streamlit actual: conserva sus mejores ideas y las redisena como un producto web modular y trazable.

## Resultado buscado

El producto debe responder preguntas concretas:

- Que empresas cumplen determinados ratios y como cambiaron en 2 o 5 anos.
- Cuales de esas empresas tienen CEDEAR activo y cual es su ratio de conversion.
- En que empresas el EPS crecio mas rapido que la capitalizacion de mercado.
- Cuanto vale una empresa bajo un metodo adecuado a su tipo y ciclo de vida.
- Que esta mostrando el regimen macro argentino y que datos sostienen esa lectura.
- Que supuestos, fuentes, fechas y riesgos explican cada resultado.

La IA propone, clasifica, investiga y explica. El codigo deterministico descarga, normaliza, calcula, valida y guarda. Ningun numero de valuacion debe depender de que un LLM haga aritmetica libre.

## Como usar este kit

1. Mantener este directorio en `docs/finance-portal-masterplan/`. Si se copia con otro nombre, actualizar primero todas las rutas del prompt maestro.
2. Abrir una sesion nueva del agente en la raiz del repo.
3. Pegar el contenido de `00_MASTER_PROMPT.md`.
4. Ejecutar una sola fase o slice vertical acotado por sesion. No pedir todas las fases ni todas las secciones completas en un unico cambio.
5. Actualizar el estado, checklist y evidencia en `06_PHASED_ROADMAP.md` al cerrar cada sesion.
6. No iniciar una fase nueva hasta cumplir el gate de la actual; una excepcion requiere ADR y motivo verificable.

## Perfil operativo

- Un solo owner, sin registro, login propio, roles, multi-tenancy ni BYOK.
- Claves en variables server-only; nunca en el navegador ni en el repositorio publico.
- Postgres conserva precios, fundamentales, preferencias y valuaciones entre sesiones. El cache de Next.js acelera lecturas, pero no es la fuente durable.
- `localStorage` puede guardar preferencias visuales o borradores; `sessionStorage` no guarda datos financieros ni credenciales.
- Modo `personal`: datos reales en localhost o deployment protegido. Modo `demo`: fixtures deterministas y URL publica segura.

## Mapa de documentos

- `00_MASTER_PROMPT.md`: prompt inicial autocontenido para la sesion especial.
- `01_PRODUCT_AND_SCOPE.md`: producto, usuarios, preguntas, limites y rutas.
- `02_ARCHITECTURE.md`: arquitectura, modulos, contratos y persistencia.
- `03_DATA_AND_PROVENANCE.md`: fuentes, adaptadores, CEDEAR, Argentina y trazabilidad.
- `04_VALUATION_SYSTEM.md`: motor Damodaran, seleccion de metodo, IA y controles.
- `05_UX_UI.md`: experiencia, paginas, graficos y accesibilidad.
- `06_PHASED_ROADMAP.md`: fases, entregables, gates y definicion de terminado.
- `07_AGENT_AND_SKILLS.md`: AGENTS.md, skills externas y skills propias.
- `08_QUALITY_SECURITY_OPERATIONS.md`: pruebas, seguridad, costos y operacion.
- `09_ENVIRONMENT_AND_DEPLOY.md`: variables, setup y despliegue Vercel.
- `10_DECISIONS_AND_SOURCES.md`: decisiones ya tomadas y bibliografia primaria.

## Documentos derivados

- [`../architecture/adr/0091-owner-assistant-mcp-engine.md`](../architecture/adr/0091-owner-assistant-mcp-engine.md): Fase 14, aceptada el 2026-12-09 — el MCP como motor de análisis: consultar, simular, recordar y proponer cambios.
- [`../architecture/adr/0089-real-estate-intelligence-cordoba.md`](../architecture/adr/0089-real-estate-intelligence-cordoba.md): Fase 13, inmuebles de Córdoba Capital — extensión de uso personal en Brave o Chrome, identidades separadas, ubicación por Georef, banda predictiva de comparables, zonificación por parcela y cinco casos de negocio a grandes rasgos. Aprobada el 2026-11-27.
- [`../real-estate/market-model.md`](../real-estate/market-model.md): identidad, contrato de captura `listing-capture-1.0.0`, fórmulas de los cinco casos, costos de compra y venta de Córdoba y oráculos del dominio inmobiliario.

- [`../design/portal-brand.md`](../design/portal-brand.md): sello torii de velas aprobado por el owner, paleta bermellón/carbón/marfil, procedencia y regeneración del favicon.

- [`../architecture/adr/0077-persisted-company-logos.md`](../architecture/adr/0077-persisted-company-logos.md): logos PNG guardados en PostgreSQL por pedido del owner y cuadrados redondeados en trading, conservando círculos en matrices y gráficos.
- [`../runbooks/company-logos.md`](../runbooks/company-logos.md): descarga inicial, entorno, migración y recuperación de los logos.

- [`../architecture/adr/0076-schwab-read-only-account-trading-journal.md`](../architecture/adr/0076-schwab-read-only-account-trading-journal.md): cuenta Schwab de solo lectura y diario de trading, en una base Neon aparte; las órdenes quedan inalcanzables por construcción.
- [`../architecture/adr/0075-bcra-rem-release-forecasts.md`](../architecture/adr/0075-bcra-rem-release-forecasts.md): ronda y mes objetivo del REM, fecha de publicación, comparación con IPC observado y límites del libro histórico.
- [`../architecture/adr/0074-bcra-itcrm-history.md`](../architecture/adr/0074-bcra-itcrm-history.md): fuente oficial del ITCRM, lectura de la planilla, revisiones observadas y límites de interpretación.
- [`../architecture/adr/0057-neon-hosted-postgres.md`](../architecture/adr/0057-neon-hosted-postgres.md): Neon elegido para PostgreSQL personal; configuración del CLI/MCP, conexiones separadas y traslado verificable de la base.
- [`../runbooks/protected-deployment.md`](../runbooks/protected-deployment.md): preparación de `F6-06`, protección de todos los hosts antes de conectar datos, PostgreSQL hosteada y walkthrough real.
- [`../backlog/README.md`](../backlog/README.md): tracker ejecutable con orden, dependencias, criterios de aceptación y trazabilidad de deuda.
- [`../architecture/adr/0001-stack-cache-postgres.md`](../architecture/adr/0001-stack-cache-postgres.md): decision aceptada sobre stack, Cache Components y conexiones PostgreSQL.
- [`../architecture/adr/0002-runtime-modes-persistence-exposure.md`](../architecture/adr/0002-runtime-modes-persistence-exposure.md): modos efectivos, persistencia durable y limite de exposicion de datos.
- [`../architecture/adr/0003-decimal-arithmetic-valuation-engine.md`](../architecture/adr/0003-decimal-arithmetic-valuation-engine.md): aritmetica decimal del motor, precision, redondeo y fronteras de serializacion.
- [`../product/prd.md`](../product/prd.md): requisitos de producto, modos, alcance, métricas y criterios de aceptación.
- [`../architecture/system.md`](../architecture/system.md): límites ejecutables, flujos, dependencias, cache y persistencia objetivo.
- [`../data/source-registry.md`](../data/source-registry.md): contrato del registro e inventario de fuentes candidatas sin aprobaciones implícitas.
- [`../data/provider-use-matrix.md`](../data/provider-use-matrix.md): matriz de derechos, cache, retención, cuotas y gates antes de cualquier spike real.
- [`../data/identity-model.md`](../data/identity-model.md): separación entity/security/listing/symbol, programas depositarios y resolución de identidad.
- [`../data/point-in-time-contract.md`](../data/point-in-time-contract.md): vigencia, conocimiento, revisiones, consultas as-known y snapshots reproducibles.
- [`../architecture/adr/0044-reit-affo-nav.md`](../architecture/adr/0044-reit-affo-nav.md): REIT de propiedades con AFFO conciliado, crecimiento financiado y NAV independiente; experimental y screening.
- [`../valuation/reit-oracle.md`](../valuation/reit-oracle.md): caja de equity y capitalización de `reval.xls`, más perpetuidad con reinversión.
- [`../architecture/adr/0043-revenue-margin-survival.md`](../architecture/adr/0043-revenue-margin-survival.md): pérdidas/alto crecimiento con convergencia, impuestos, fondos y supervivencia; experimental y screening.
- [`../valuation/revenue-margin-oracle.md`](../valuation/revenue-margin-oracle.md): conciliación con `higrowth.xls` y perpetuidad diferida con escudo fiscal finito.
- [`../architecture/adr/0042-cycle-normalized-fcff.md`](../architecture/adr/0042-cycle-normalized-fcff.md): normalización de ciclo para cíclicas y commodities, con snapshot explícito y rigor screening.
- [`../valuation/cycle-normalization-oracle.md`](../valuation/cycle-normalization-oracle.md): comparación con `normearn.xls`, diferencia de ponderación y oráculo de perpetuidad.
- [`../valuation/methodology.md`](../valuation/methodology.md): política numérica, selección de métodos, FCFF, checks y reproducibilidad.
- [`../security/threat-model.md`](../security/threat-model.md): activos, fronteras, amenazas, controles y gates de seguridad por fase.
- [`../design/interface-foundations.md`](../design/interface-foundations.md): autoridad de artefactos, wireframe ejecutable, tokens y deuda visual conocida.
- [`../agent/skills-inventory.md`](../agent/skills-inventory.md): skills locales aprobadas, acciones auditadas y candidatos diferidos.
- [`../runbooks/database-migrations.md`](../runbooks/database-migrations.md): conexiones pooled/direct, generación, aplicación, prueba y rollback de migraciones.

- [`../runbooks/declared-corporate-events.md`](../runbooks/declared-corporate-events.md): declaraciones de adquisición y ticker, dry run, aplicación y recuperación.
- [`../runbooks/ingestion-backfill.md`](../runbooks/ingestion-backfill.md): backfill durable de companyfacts, paradas, lease, recuperación manual y rollback.

## Principios no negociables

1. Fuente y fecha visibles para todo dato importante.
2. Unidades, moneda, periodo fiscal y politica de ajustes forman parte del dato.
3. Formulas puras, versionadas y cubiertas por tests.
4. Los supuestos de IA usan salida estructurada, limites economicos y evidencia.
5. Fallas de un proveedor degradan una seccion; no rompen todo el portal.
6. Secretos solo en servidor, nunca con prefijo `NEXT_PUBLIC_`.
7. El MVP es un monolito modular. Se extrae un servicio solo cuando una metrica real lo justifica.
8. No hay recomendaciones personalizadas ni ejecucion de operaciones.
9. Cada fuente debe permitir uso personal y la persistencia necesaria; redistribucion solo importa si algun dia se habilitan datos reales en una URL anonima.
10. Cada fase termina con una version desplegable.
11. Empresa, instrumento, clase, listing y programa depositario son identidades distintas.
12. Reproducible significa recalcular un snapshot persistido; volver a consultar una IA no promete la misma respuesta.
13. Publicar el codigo no equivale a publicar los datos: una demo publica no expone payloads ni endpoints del modo personal.

## Estado actual

Las fases 0, 1, 2, 7, 3, 5, 4, 6 y 8 están cerradas, y el seguimiento `F6-25`
de la ficha de empresa también. La Fase 9 está en curso: `F9-01` cerró el
catálogo y los vintages del BCRA, `F9-02` sus lecturas en pesos constantes y en
dólares, `F9-03` las cotizaciones oficiales de Estadísticas Cambiarias, `F9-07` el
CCL implícito por ADR al lado del oficial. `F9-04`, `F9-05`, `F9-06`, `F9-12` y `F9-13`
también están cerrados. El estado
operativo y el historial de sesiones viven en `06_PHASED_ROADMAP.md`; el orden
ejecutable vive en `../backlog/README.md`.
La existencia de una página o documento no demuestra avance.
