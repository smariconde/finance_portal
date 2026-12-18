---
name: "Torii Financiero"
description: "Workspace financiero familiar para investigación reproducible y trazable."
colors:
  background: "#faf9f7"
  foreground: "#293638"
  card: "oklch(1 0 0)"
  card-foreground: "#293638"
  popover: "oklch(1 0 0)"
  popover-foreground: "#293638"
  primary: "#a32f18"
  primary-foreground: "#fffdf8"
  secondary: "#f1efec"
  secondary-foreground: "#364143"
  muted: "#f1efec"
  muted-foreground: "#5f686a"
  accent: "#fce9e2"
  accent-foreground: "#832b1d"
  destructive: "oklch(0.577 0.245 27.325)"
  border: "#e5e2de"
  input: "#e5e2de"
  ring: "#bd4227"
  sidebar: "#f4f2ef"
  sidebar-foreground: "#293638"
  sidebar-primary: "#a32f18"
  sidebar-primary-foreground: "#fffdf8"
  sidebar-accent: "#f9e3da"
  sidebar-accent-foreground: "#832b1d"
  sidebar-border: "#e5e2de"
  sidebar-ring: "#bd4227"
  positive: "#036b4d"
  positive-surface: "#ecf8f1"
  positive-border: "#a7dcc0"
  positive-fill: "#059669"
  negative: "#a51a1a"
  negative-surface: "#fdf0ee"
  negative-border: "#f4c1bb"
  negative-fill: "#dc2626"
  warning: "#92400e"
  warning-surface: "#fdf6e3"
  warning-border: "#f3d58a"
  warning-fill: "#c26508"
  info: "#1a44c2"
  info-surface: "#eef4fd"
  info-border: "#bcd3f5"
  info-fill: "#2563eb"
typography:
  headline:
    fontFamily: '"Archivo Variable", "Segoe UI", sans-serif'
    fontSize: "1.5rem"
    fontWeight: 600
    lineHeight: "2rem"
    letterSpacing: "-0.025em"
  title:
    fontFamily: '"Archivo Variable", "Segoe UI", sans-serif'
    fontSize: "1rem"
    fontWeight: 500
    lineHeight: 1.375
    letterSpacing: "normal"
  body:
    fontFamily: '"Archivo Variable", "Segoe UI", sans-serif'
    fontSize: "0.875rem"
    fontWeight: 400
    lineHeight: "1.25rem"
    letterSpacing: "normal"
  body-large:
    fontFamily: '"Archivo Variable", "Segoe UI", sans-serif'
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: "1.5rem"
    letterSpacing: "normal"
  label:
    fontFamily: '"Archivo Variable", "Segoe UI", sans-serif'
    fontSize: "0.75rem"
    fontWeight: 500
    lineHeight: "1rem"
    letterSpacing: "normal"
rounded:
  sm: "calc(0.75rem * 0.6)"
  md: "calc(0.75rem * 0.8)"
  lg: "0.75rem"
  xl: "calc(0.75rem * 1.35)"
  2xl: "calc(0.75rem * 1.7)"
spacing:
  1: "0.25rem"
  2: "0.5rem"
  3: "0.75rem"
  4: "1rem"
  6: "1.5rem"
  8: "2rem"
components:
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.primary-foreground}"
    typography: "{typography.body}"
    rounded: "{rounded.lg}"
    padding: "0 0.625rem"
    height: "2rem"
  button-outline:
    backgroundColor: "{colors.background}"
    textColor: "{colors.foreground}"
    typography: "{typography.body}"
    rounded: "{rounded.lg}"
    padding: "0 0.625rem"
    height: "2rem"
  input:
    backgroundColor: "transparent"
    textColor: "{colors.foreground}"
    typography: "{typography.body}"
    rounded: "{rounded.lg}"
    padding: "0.25rem 0.625rem"
    height: "2rem"
  card:
    backgroundColor: "{colors.card}"
    textColor: "{colors.card-foreground}"
    typography: "{typography.body}"
    rounded: "{rounded.xl}"
    padding: "1rem"
  alert:
    backgroundColor: "{colors.card}"
    textColor: "{colors.card-foreground}"
    typography: "{typography.body}"
    rounded: "{rounded.lg}"
    padding: "0.5rem 0.625rem"
  status-badge:
    backgroundColor: "transparent"
    textColor: "{colors.foreground}"
    typography: "{typography.label}"
    rounded: "2rem"
    padding: "0.125rem 0.5rem"
    height: "1.25rem"
  sidebar-item-active:
    backgroundColor: "{colors.sidebar-accent}"
    textColor: "{colors.sidebar-accent-foreground}"
    typography: "{typography.body}"
    rounded: "{rounded.md}"
    padding: "0.5rem"
    height: "2rem"
  table:
    backgroundColor: "transparent"
    textColor: "{colors.foreground}"
    typography: "{typography.body}"
    rounded: "{rounded.sm}"
    padding: "0.5rem"
---

# Design System: Torii Financiero

## Overview

**Creative North Star: "Workspace financiero familiar"**

Torii Financiero es un workspace operativo, sobrio y reconocible. La interfaz usa convenciones estándar de software financiero —sidebar, header compacto, cards, tablas, campos y estados explícitos— para que el owner pueda orientarse sin aprender una gramática propia. La personalidad aparece en el contenido financiero en español, la densidad numérica y la provenance visible, no en una composición experimental.

Desde la decisión del owner del 2026-11-16, el sistema trabaja con carbón y neutros cálidos, blanco para superficies contenidas y bermellón para interacción. El sello torii combina bermellón, carbón y marfil; su geometría y procedencia viven en [la especificación de marca](docs/design/portal-brand.md). La jerarquía es corta, los controles son compactos y los radios moderados. El modo claro y el oscuro conservan los mismos roles semánticos; el tema sigue al sistema y el owner puede fijarlo desde el header (`data-theme` en `<html>`, aplicado antes de pintar); la información importante nunca depende sólo del color.

**Key Characteristics:**

- Shell estándar con sidebar colapsable, drawer mobile y header compacto.
- Cards, alertas y tablas convencionales con bordes o rings suaves.
- Bermellón funcional sobre carbón y neutros cálidos, con color de estado siempre acompañado por icono y texto.
- Archivo Variable en toda la interfaz y numerales tabulares para datos comparables.
- Profundidad progresiva: respuesta, estado, provenance y detalle permanecen conectados.
- Densidad legible en escritorio y reflow directo en mobile.

## Colors

La paleta es semántica: fondos y superficies neutrales sostienen el trabajo; el bermellón identifica interacción y los colores de estado sólo califican información explícita.

### Primary

- **Bermellón funcional** (`colors.primary`): acciones primarias, iconos de énfasis y señales interactivas. Su foreground garantiza contraste en controles rellenos.

### Neutral

- **Fondo de workspace** (`colors.background`): lienzo continuo detrás del shell y del contenido.
- **Texto principal** (`colors.foreground`): títulos, valores y lectura prioritaria.
- **Superficie de card** (`colors.card`): agrupación convencional de una decisión o bloque de información.
- **Superficie secundaria** (`colors.muted`): filas activas suaves, código, placeholders y fondos auxiliares.
- **Texto secundario** (`colors.muted-foreground`): contexto, metadata y explicaciones.
- **Borde suave** (`colors.border`): separación entre regiones, filas y controles.
- **Sidebar neutral** (`colors.sidebar`): plano persistente de navegación, separado del contenido sin contraste teatral.

### Tertiary

- **Destructivo** (`colors.destructive`): errores o acciones destructivas; no se usa para variación financiera ordinaria.
- **Estados** (`colors.positive`, `colors.negative`, `colors.warning`, `colors.info`): positivo (ganancia, target, `ready`), negativo (pérdida, stop, dato faltante), aviso (`degraded`, cierre temprano, sin actualizar) e información (`planned`, dato nuevo). Cada uno tiene cuatro roles: texto (`text-positive`), superficie (`bg-positive-surface`), borde (`border-positive-border`) y relleno para barras, puntos y líneas (`bg-positive-fill`, que también se tiñe: `bg-positive-fill/20`). Lo neutral (`disabled`) usa `muted`. Viven en `globals.css` con su valor oscuro.
- **Contraste medido, no supuesto:** el texto de cada estado llega a 4,5:1 contra todos los fondos del tema —`accent` y `sidebar-accent` incluidos—, contra su propia superficie y sobre un tinte de hasta 25 % de su relleno; el relleno llega a 3:1 contra fondo, card y `muted`. `src/app/theme-tokens.test.ts` lo recalcula en los dos temas y niega cualquier tono de la paleta de Tailwind (`text-amber-700`, `bg-emerald-600`, `var(--color-red-600)`) en un componente. Blanco y negro quedan para las placas de logos y los overlays.

**The Functional Accent Rule.** El bermellón funcional señala acción y selección; no se distribuye como decoración. El azul de información y las paletas categóricas conservan sus roles propios.

**The State Is Never Color Alone Rule.** Cada estado combina color con icono y etiqueta legible.

## Typography

**Display Font:** Archivo Variable (con Segoe UI y sans-serif como fallback)

**Body Font:** Archivo Variable (con Segoe UI y sans-serif como fallback)

**Label Font:** Archivo Variable (con Segoe UI y sans-serif como fallback)

**Character:** Una sola familia sans variable mantiene continuidad entre navegación, lectura y cifras. El contraste surge de peso, tamaño y color semántico; no existe una voz editorial separada ni una tipografía display ornamental.

### Hierarchy

- **Headline** (`typography.headline`): título de página en mobile; sube a `1.875rem` desde el breakpoint `md` sin cambiar de carácter.
- **Title** (`typography.title`): títulos de cards, secciones y decisiones operativas.
- **Body** (`typography.body`): densidad principal para tablas, controles, descripciones y navegación.
- **Body Large** (`typography.body-large`): introducciones de página en pantallas medianas o mayores.
- **Label** (`typography.label`): metadata, fases, estados y rótulos compactos.

La clase utilitaria `.numeric` aplica numerales tabulares y alineados a valores comparables. El código de configuración conserva una voz monoespaciada sólo para nombres técnicos.

**The Numbers Align Rule.** Los valores comparables usan numerales tabulares antes de recibir cualquier énfasis cromático.

**The Short Hierarchy Rule.** Una página usa un único `h1`, títulos de card sobrios y texto secundario; no introduce titulares de landing dentro del workspace.

## Layout

El shell ocupa el viewport completo. En escritorio, la sidebar mide `16rem` expandida y `3rem` colapsada; desde `md` (`48rem`) permanece lateral. En mobile se convierte en un drawer de `18rem`. El header sticky mide `3.5rem` y mantiene trigger, ubicación y estado operativo en la primera línea.

El contenido se centra en un máximo de `80rem`, con padding de `1rem`, `1.5rem` desde `md` y `2rem` desde `lg` (`64rem`). Las páginas usan una columna principal con gaps de `1.5rem`; los resúmenes pasan a tres columnas desde `md`, y las composiciones asimétricas sólo entran cuando el ancho `xl` (`80rem`) las sostiene. El footer es discreto y se apila en mobile.

Las tablas conservan semántica nativa y overflow horizontal. Los grids se apilan; no se comprimen valores, estados o provenance hasta volverlos ilegibles. Los ítems del drawer mobile miden `2.5rem` y el trigger `2.75rem`.

**The Familiar First Rule.** Sidebar, header, cards, tablas y formularios siguen convenciones shadcn/Base UI antes de crear un patrón propio.

**The Wide Content Scrolls Rule.** Una tabla ancha conserva columnas, encabezados y desplazamiento horizontal; no reduce texto y cifras hasta perder legibilidad.

## Elevation & Depth

El sistema es plano por defecto y separa niveles mediante color semántico, borde y ring. Las cards usan un ring de `1px` con el foreground al `10%`; no flotan. La excepción es el stat tile suelto, que lleva `shadow-xs` para despegarse del fondo del workspace. La sidebar se distingue por su propio neutral y borde. El drawer mobile es la excepción estructural: usa overlay tenue y `shadow-lg` para comunicar modalidad. El header sticky puede usar transparencia y blur leve para conservar legibilidad al desplazar contenido, nunca como vidrio decorativo.

**The Containment Before Elevation Rule.** Borde, ring y superficie resuelven la agrupación cotidiana; la sombra se reserva para overlays y paneles modales.

## Shapes

La raíz de radios es `0.75rem`. Controles estándar usan el radio `lg`; elementos compactos derivan `md` o `sm`; las cards usan `xl`. Los badges de estado son cápsulas compactas porque agrupan icono y etiqueta en una sola unidad reconocible. Los bordes son finos y los iconos Lucide mantienen una geometría simple.

**The Moderate Radius Rule.** El sistema usa esquinas suaves y consistentes: ni radios cero como identidad ni contenedores excesivamente redondeados.

**The Pill Has a Role Rule.** Las cápsulas pertenecen a badges y estados breves; botones, campos, cards y bloques de contenido conservan radios moderados.

## Components

Las primitivas son componentes shadcn editables construidos sobre Base UI. Se reutilizan antes de introducir una nueva abstracción visual.

### Buttons

- **Shape:** radio `lg`, texto `0.875rem` medium y altura base de `2rem`; las variantes compactas bajan a `1.75rem` o `1.5rem`.
- **Primary:** fondo bermellón funcional, texto de contraste y hover por reducción de opacidad. El claro usa un tono más oscuro que la marca para sostener también el contraste del hover.
- **Outline:** fondo del workspace, borde semántico y hover sobre muted.
- **Focus / Active:** borde ring más halo de `3px`; el estado activo desplaza `1px` vertical cuando no abre un popup.
- **Disabled:** bloquea interacción y usa opacidad al `50%`.

### Inputs

- **Style:** altura de `2rem`, radio `lg`, borde input y fondo transparente en claro.
- **Focus:** borde ring más halo de `3px` al `50%`.
- **Disabled / Invalid:** fondo input atenuado y opacidad al `50%`; invalid usa destructive con halo, nunca sólo color.

### Badges & Status

- **Badge:** altura de `1.25rem`, tipografía de `0.75rem`, cápsula compacta y borde opcional.
- **StatusMark:** variantes `ready`, `degraded`, `disabled` y `planned`; cada una incluye icono Lucide, etiqueta y tratamiento claro/oscuro.
- **Usage:** disponibilidad y modo operativo, no metadata arbitraria.

### Cards / Containers

- **Corner Style:** radio `xl`.
- **Background:** card semántica con texto card-foreground.
- **Boundary:** ring suave de `1px`; no sombra en reposo.
- **Internal Padding:** `1rem` por defecto y `0.75rem` en cards pequeñas.
- **Usage:** una decisión, resumen o bloque real por card; las filas internas usan divisores cuando comparten contexto.

### Page header

- **Estructura:** `PageHeader` (`src/app/_components/page-frame.tsx`): título, a lo sumo una línea que lo precisa —lo demás va en un `InfoTip` al final de esa línea— y las acciones a la derecha («Volver a valuar», el estado de la sincronización, el selector de una matriz). Debajo, si hace falta, una línea de datos de la página (fecha, método) y, al lado del título, el selector de rutas hermanas (`nav`, ver **Tabs**).
- **Todas las páginas (2026-11-19):** inicio, configuración, cuenta, diario, trade, estadísticas, plan, Finviz y lecciones usan `PageContainer` y `PageHeader`; ninguna arma su `h1` ni su contenedor a mano.
- **Sin «volver»:** el header del shell ya dice dónde está el owner; la página no repite el paso de arriba como vínculo.
- **Ancho:** `PageContainer` y todas las páginas usan el mismo contenedor de `80rem`, así el título arranca en el mismo lugar en cada sección.

### Stat tiles

- **Uso:** una cifra con su rótulo para la lectura rápida (`StatTile`, `src/app/_components/stat-tile.tsx`). `card` va suelto en la página con ring y `shadow-xs` —la única sombra en reposo del sistema, para separarlo del fondo del workspace—; `inset` va dentro de una card con fondo `muted/50` y sin borde: nunca una card adentro de otra.
- **Tamaños:** `sm` (`1.25rem`) en una grilla de seis, `default` (`1.5rem`) y `lg` (`1.875rem`) para la cifra que manda en la página. La cifra no se parte en dos líneas.
- **Cambio:** `ChangeIndicator` escribe la variación contra la lectura anterior con flecha, signo y color. Qué sentido es verde lo declara la métrica (`higher_is_better`, `lower_is_better` o `neutral`, sin color); el color nunca es el único canal.

### Folds

- **Uso:** lo que se lee a demanda —la tabla equivalente, la metodología, las citas— va en `Fold` (`src/app/_components/fold.tsx`): `<details>` nativo, chevron que gira y resumen en `primary`. Es el único plegable de las superficies de análisis; la auditoría de una corrida conserva `AuditGroup` porque lleva título y resumen.

### Alerts

- **Style:** grid compacto, borde, radio `lg` y padding de `0.5rem 0.625rem`.
- **Meaning:** icono, título y descripción explican alcance o condición operativa.
- **Color:** un fondo de acento suave es informativo y contextual, no una variante decorativa universal.

### Tables

- **Structure:** tabla semántica de ancho completo dentro de un contenedor con overflow horizontal.
- **Density:** headers de `2.5rem`; celdas con `0.5rem` de padding y contenido sin wrap por defecto.
- **State:** divisores horizontales y hover muted al `50%`; filas seleccionadas usan muted.
- **Financial data:** valores comparables usan `.numeric`; estado y provenance viajan en columnas explícitas.
- **Order (2026-11-19):** una columna ordenable usa `SortableTableHead` (`src/app/_components/data-table/`): el estado vive en `aria-sort` del `th`, el botón ocupa el rótulo y en una columna de cifras la flecha va a la izquierda para alinear con los números. Lo que no tiene la cifra queda al final en los dos sentidos (`compareNullsLast`), nunca leído como cero. `useTableSort` declara con qué sentido arranca cada columna: texto de A a Z, fechas y cifras de mayor a menor.
- **Pages (2026-11-19):** una lista que crece sin tope —los trades del diario— se pagina con `TablePagination` al pie de la card: «1–25 de 47 trades» (anunciado con `aria-live`), «Por página» nativo (10/25/50/100) y los cuatro saltos con nombre. Filtrar, ordenar o cambiar la unidad vuelve a la primera página; `pageWindow` acota la página pedida a las que existen.

### Plan risk sheet

Implementada en `src/app/plan/_components/idea-risk-sheet.tsx` (`F11-12`).

- **Purpose:** responde una sola pregunta antes de la rueda —cuánto se compra y cuánto se arriesga— y ordena la lectura: primero el monto de la compra, después los niveles de precio y al final la cantidad elegida contra la sugerida. No repite la frase del plan: la tarjeta es la hoja de decisión.
- **Context strip:** capital, riesgo por trade y riesgo abierto contra su tope, como lista de hechos sobre un divisor. Si la cuenta o las reglas no se leyeron, la franja se reemplaza por la condición y las cifras de la cantidad elegida siguen visibles.
- **Comparison table:** tres filas fijas —Acciones, Compra, Riesgo— y dos columnas —«Tu cantidad» y «Sugerido · {tope vinculante}»—, para que las cifras se comparen sin releer. La compra va en `text-base font-semibold` porque es el monto que se pone; cada importe lleva su porcentaje del capital en una línea secundaria, nunca en la misma línea.
- **Price axis:** stop en rojo, entrada como círculo `foreground`, TP 1:2 y 1:3 en esmeralda. Un TP de referencia se dibuja a media altura y con texto atenuado; el elegido queda a altura plena y dice «elegido». El dibujo es `aria-hidden` y la leyenda de abajo repite cada forma, ordenada por precio y no por rol, para que dos niveles cercanos no se pisen.
- **R unit:** la leyenda mide cada nivel desde la entrada en `R` y cierra con «1 R = US$ X por acción». Sin esa unidad, «1:2» es una etiqueta que no se puede verificar.
- **Over-size:** la cantidad que supera el tope se dice en ámbar con las dos cifras —la propia y la sugerida—; el aviso no reescribe la cantidad del owner.
- **Provenance:** versiones de contrato, fórmula del stop automático y «no envía órdenes» viven en tres líneas `text-xs` al pie, no en el cuerpo.

### Data marks

Implementadas en `src/app/valuacion/_components/run/data-marks.tsx`.

- **Purpose:** `StatusMark` califica la disponibilidad de una capacidad; las data marks califican la naturaleza de un dato. Son dimensiones distintas y no se mezclan: si no, “listo” significa dos cosas en la misma página.
- **Families:** estado de corrida (`Calculada`, `Requiere revisión`, `Rechazada`), naturaleza del dato (`Hecho reportado`, `Supuesto`, `Ausencia declarada`), estado de claim y antigüedad (`Vigente`, `Envejecido`, `Vencido`, `Posterior a la valuación`).
- **Origen del juicio (`F6-03`):** `Derivado por regla`, `Propuesta de IA` y `Declaración del owner` comparten el ámbar de `Supuesto` porque son juicio, no dato; el icono y la etiqueta dicen quién juzgó. `Dato de referencia` (una release fechada de un tercero, hoy Damodaran) es neutral, como `Ausencia declarada`, y se distingue por icono y etiqueta.
- **Anatomy:** icono Lucide, etiqueta legible y prefijo `sr-only` que nombra la dimensión calificada. La antigüedad agrega su distancia en días como cifra tabular.
- **Color:** verde, ámbar, rosa, azul y neutral sólo acompañan al icono y al texto; nunca son el único canal.
- **Secondary text on a tinted badge:** la distancia en días se distingue por **peso**, nunca por opacidad. Un `opacity-80` sobre las superficies ámbar y esmeralda bajaba ese texto por debajo de 4.5:1 y lo detectó el gate de `F1-07`. Sobre una superficie teñida, atenuar no es un canal disponible.

### Range bar

Implementada en `src/app/valuacion/[ticker]/_components/verdict-panel.tsx` (`F6-17`).

- **Purpose:** ubicar el precio respecto del rango del modelo. Es un dibujo `aria-hidden`: la misma información está escrita en la frase de arriba y en la leyenda de abajo.
- **Header (2026-11-16):** encima de la barra, cuatro `StatTile` `inset` dentro de la card: valor del modelo y precio en `lg` —el par que manda—, price/value y rigor en `sm`. P/E y EV/EBIT no se repiten: viven en la ficha y en los pares.
- **Marks:** pista `muted`; rango pesimista–optimista en `--chart-1` al 35 %; valor central como trazo vertical `--chart-1`; precio como círculo `foreground` con anillo. La forma distingue cada marca, y la leyenda repite la forma al lado de su cifra.
- **Labels:** sólo el precio se rotula sobre la barra y, cerca de un borde, se alinea hacia adentro. El resto vive en la leyenda, para que dos marcas cercanas no se pisen a 390 px.

### History small multiples

Implementados en `src/app/valuacion/[ticker]/_components/history-charts.tsx` (`F6-17`).

- **Structure:** una `figure` por métrica con título, unidad y una frase de lectura que también es el nombre accesible (`role="img"`). Grilla de una, dos o tres columnas.
- **Encoding:** barras desde cero con `ReferenceLine` en cero, así que un negativo cae debajo de la línea. La cifra va escrita sobre cada barra en `text-xs` tabular, sin la unidad, que está en el subtítulo. El último ejercicio va a opacidad plena y los anteriores al 55 %. No hay tooltip.
- **Missing:** un año sin dato no tiene barra y su frase lo nombra. Una tabla única repite las cifras con «Sin dato» y su motivo.

### Concept and audit group

- **Concept** (`concept.tsx`): «¿Qué es …?» como `<details>` nativo en texto `primary`, con la explicación en `muted-foreground` de ancho de prosa. Se abre con teclado o click, sin JavaScript.
- **Audit group** (`audit-group.tsx`): `<details>` con chevron que rota, título y resumen de una línea, separados por divisores. No es una card: adentro van las cards de la auditoría. Un ancla a su `id` lo abre.

### Sensitivity matrix

Implementada en `src/app/valuacion/_components/run/sensitivity-matrix.tsx`.

- **Structure:** tabla semántica con `th scope="col"` por parámetro horizontal y `th scope="row"` por parámetro vertical; `caption` declara unidad, moneda, rango y paso de ambos ejes.
- **Encoding:** el importe se escribe en la celda. El tinte —`color-mix(in oklab, var(--chart-1) N%, var(--card))`— ordena las celdas de menor a mayor y no comunica nada por sí solo.
- **Ramp:** intensidades `0 / 6 / 11 / 16 / 22 %`, asignadas por **posición en el orden** y no por rango lineal, para que un escenario extremo no aplaste al resto. El tope de `22 %` es un valor medido: más tinte baja el texto de delta por debajo de 4.5:1 en tema claro. Cambiarlo obliga a volver a medir.
- **Undefined cells:** una celda fuera del modelo declara `No definido` con su motivo; no queda vacía, no cae a cero y no hereda el valor vecino. Una **columna entera** fuera del modelo con el mismo motivo —un crecimiento terminal por encima de la libre de riesgo— no se dibuja: una línea debajo la nombra con su valor y su motivo (2026-11-16). El `caption` es `sr-only` y la lectura de la grilla vive en el ⓘ del encabezado.
- **Base case:** la celda que reproduce el caso base se marca con `ring` y etiqueta. Cuando el snapshot no la contiene, no se marca ninguna y la página lo explica.

### Tabs

Gramática en `src/app/_components/tab-styles.ts` (la del índice del resultado de valuación, extendida al resto el 2026-11-19 a pedido del owner).

- **Purpose:** las pestañas subrayadas recorren **partes de una misma página**: secciones de una página larga (`SectionIndex`: el resultado de valuación, el tablero argentino) y grupos de un panel (Finviz, `role="tablist"` con flechas, Inicio y Fin). Las **rutas hermanas** (`SectionNav`: Trades · Estadísticas, Ideas · Finviz, Riesgo · Divergencias) conservan el selector compacto de `segment-styles.ts`, al lado del título para no ocupar una fila (decisión del owner, 2026-11-19); para **elegir un valor** —rango, escala, filtro, unidad— está `Segmented`, con la misma gramática.
- **Look:** rótulos `text-sm` sobre una línea de base de 1 px y la elegida en `foreground` medium con un subrayado `primary` de 2 px. La línea de base es una sombra interior del contenedor, así el subrayado la tapa sin márgenes negativos; la lista es `relative` para que un `sr-only` de una pestaña fuera de la vista no ensanche la página.
- **Rutas hermanas:** `PageHeader` las pone en la misma línea que el título (`nav`), con `aria-current="page"`; con un título largo —la pregunta de una matriz— van a la derecha (`actions`).
- **Índice de secciones:** pegado debajo del header del shell (`sticky top-14`), fondo traslúcido y línea de base de borde a borde; un `IntersectionObserver` marca la primera sección que cruza el tercio superior (`aria-current="location"`). Cada pestaña puede llevar una marca al final (el punto de «nuevo» de `/argentina`). Las anclas usan `scroll-mt-28` o más. Sin JavaScript sigue siendo una lista de anclas.
- **Mobile:** una sola línea que se desplaza de costado, sin barra; la marcada se trae a la vista moviendo sólo el `scrollLeft` de la lista, sin desplazamiento suave con `prefers-reduced-motion`. Targets de `2.75rem`.

### Scenario paths

Implementado en `src/app/valuacion/_components/run/scenario-path-chart.tsx` (2026-11-16).

- **Purpose:** un driver que cambia año por año (revenue growth) se dibuja en vez de escribirse como diez cifras por fila. La tabla de drivers dice de dónde a dónde va (`6,6 % → 4,0 %`) y la tabla plegada da cada año.
- **Encoding:** bear con guiones `--chart-5`, base sólida y más gruesa `--chart-1`, bull punteada `--chart-2`; el trazo distingue cada escenario y la leyenda lo repite. Sin animación, sin puntos.
- **Reading:** franja fija arriba con las tres cifras del año activo, por mouse, toque o flechas, como la proyección.

### Risk scatter

Implementado en `src/app/sectores/[sector]/_components/` (`F7-05`). Es el primer chart real del portal y el primer uso de Recharts, vía el `ChartContainer` de shadcn.

- **Division of labor:** Recharts dibuja ejes, grilla, líneas de referencia y la recta; los puntos son una capa propia montada con `useXAxisScale`/`useYAxisScale`, porque cada punto es un `role="button"` enfocable con un nombre accesible que dice todo lo que diría un tooltip. No hay tooltip de hover: el detalle vive en un panel `aria-live` que se llena por foco, click o desde la tabla.
- **Marks:** círculo hueco (neutral), cuadrado relleno `--chart-1` (pertenencia, p. ej. CEDEAR), rombo `foreground` para la referencia. La forma lleva el significado y el color lo refuerza.
- **Logos en la matriz (`F6-27`):** marca circular de 24 px con el mismo recurso propio de logo que la ficha y monograma al faltar la imagen. El gráfico conserva el círculo porque el cuadrado ya significa CEDEAR en los puntos sin logo. Desde 2026-11-16 (`company-logo-fit-1.0.0`) una placa de fondo lleno hasta las esquinas cubre el círculo entero, como un avatar; un dibujo sobre transparente se ajusta al cuadrado inscripto sobre blanco, nunca recortado. Hasta leer las esquinas se ve la placa sola. CEDEAR suma un anillo de 2,5 px e insignia cuadrada; en grupos densos se conserva el punto geométrico y se muestra el logo al seleccionarlo. La referencia S&P 500 queda encima de las marcas con un rombo de 26 px, centro calado y placa sólida con su nombre. Logos y rótulos reservan el espacio de la referencia; ningún rótulo se fuerza sobre otra marca.
- **Marca de empresa fuera del gráfico:** desde 2026-11-16 `CompanyMark` usa en ficha, pares, tablas y detalle del sector la misma placa cuadrada con radio del 20 % que trading, con el logo entero (`contain`): una placa de fondo lleno ocupa todo el cuadrado y un dibujo sobre transparente lleva margen (`company-logo-fit-1.0.0`). El monograma conserva el mismo contorno cuando no hay imagen. El detalle seleccionado muestra una frase literal del Item 1 del 10-K, con fecha y enlace a la SEC, cuando ya fue extraída y guardada. Sin extracto, explica la falta y ofrece el perfil externo de Finviz.
- **Marca de trading (`F11-16`, 2026-11-16):** `TickerMark` usa una placa cuadrada con radio del 20 %, de 24 px junto al ticker en cuenta, órdenes, diario, estadísticas, lecciones y plan; de 32 px en la cabecera del trade. Logo completo con `contain`, fondo blanco en ambos temas y monograma con idéntico contorno al faltar. Los gráficos conservan sus círculos; desde 2026-11-16 el resto de la app comparte esta placa. Todas las superficies comparten el PNG durable servido por el portal (ADR 0077), sin imágenes ni claves de terceros en el navegador. El monograma decorativo de 24 px conserva su tamaño existente de 10 px; es una excepción acotada a la escala tipográfica y siempre acompaña un ticker legible.
- **Trading (`F11-11`):** la marca de 24 px antecede al ticker en posiciones, cada pata de una orden, trades, historial de una lección y cortes por ticker; el encabezado del trade usa 32 px. Texto y cifras mantienen su jerarquía, y la marca decorativa usa la misma URL por ticker y el mismo monograma de la ficha. La clave publicable se valida en el servidor antes de llegar a las listas cliente que se refrescan.
- **Lines:** cruce punteado `muted-foreground` en la referencia; recta de ajuste `--chart-4` rotulada como ajuste, nunca como valor justo, con su `n` en la leyenda.
- **Out of range:** el punto se dibuja en el borde con un chevron hacia afuera; el valor exacto queda en el panel y en la tabla.
- **Labels:** `text-xs`, sin superponerse, medidos con `measureText`; los puntos que se tapan comparten una etiqueta («GOOG · GOOGL») y un grupo sin lugar se suma al vecino más cercano con `+n`.
- **Axes:** dominio robusto redondeado a un paso limpio; las marcas se formatean con los decimales justos (`1`, `0,5`, `0,25`). Más allá de 100 el paso sigue 200, 250, 500, 1.000. En divergencias, antes del dominio robusto se sacan los extremos aislados —el salto al vecino supera el rango del resto—, que se dibujan en el borde con chevron.
- **Equivalent table:** mismas cifras sin recorte, ordenable por columna con `aria-sort`, números antes que texto para que el mobile lea la respuesta sin desplazar, y los `null` con su motivo e icono, nunca un cero.
- **Quality reading:** un botón en la línea de provenance dice la nota y, en una palabra, lo que la degrada («98/100 · 2 sin Sortino»); su panel muestra completitud, frescura, comparabilidad, validación interna y acuerdo no evaluable con pesos y denominadores. La nota no absorbe ni oculta el panel de `null`.
- **Provenance line:** debajo del título, una línea: fecha del corte, fuente y un ⓘ con fórmula, base, población y versiones; a la derecha la calidad y el CSV. Nada de grillas de prosa antes del gráfico.
- **Missing by reason:** lo que no se dibuja se agrupa por motivo con su cuenta; más de doce tickers se pliegan. Dos paneles de faltantes lado a lado no se estiran a la misma altura.

### Sector heatmap

Implementado en `src/app/argentina/_components/sector-heatmap.tsx` (`F9-06`).

- **Structure:** tabla semántica, no un dibujo: `th scope="row"` por sector con su nombre —la letra ClaNAE queda en el `title`, no en el rótulo— y `th scope="col"` por mes, del más reciente al más viejo, para que en mobile lo último publicado se vea sin desplazar. Filas ordenadas por el último mes. La región con scroll es enfocable; el caption completo es `sr-only` y una línea corta va arriba, fuera del scroll, para que en un teléfono no se corte.
- **Encoding:** la variación interanual va escrita con signo en cada celda. El tinte —`color-mix(in oklab, var(--chart-2 | --chart-5) N%, var(--card))`— sólo la refuerza: `--chart-2` sobre cero, `--chart-5` bajo cero, intensidades `0 / 6 / 11 / 16 / 22 %` por magnitud (1, 3, 6 y 10 puntos). El tope es el de la grilla de sensibilidad; axe midió 0 problemas de contraste en claro y oscuro.
- **Missing:** un mes sin dato o sin su mes del año anterior escribe su motivo («Sin dato», «Período incompleto»), nunca un cero ni una celda vacía.

### Time-series blocks

Implementados en `src/app/argentina/_components/` (`F9-06`).

- **Block:** una `section` con card: la pregunta como `h2`, la lectura en una frase corta sin causalidad («Agosto de 2026: +0,1 % …»), la fuente y la última fecha en una línea a la vista; después el gráfico, la tabla equivalente y la metodología, estas dos en `Fold`. Los códigos de versión van sólo en la metodología o en un `InfoTip`.
- **Block index (2026-11-16; pestañas desde 2026-11-19):** con más de seis bloques, el `SectionIndex` compartido (ver **Tabs**) con el bloque que se lee en `aria-current="location"` y el punto de «nuevo» al final de cada pestaña. Las secciones llevan `scroll-mt-32` para no quedar bajo el índice.
- **Summary change (2026-11-16, decisión del owner):** cada tile de la lectura rápida lleva `ChangeIndicator` con la diferencia contra su lectura anterior (`summary-change-1.0.0`: el mes, el año o el último día publicado antes; un hueco es un motivo, nunca un salto a una lectura más vieja). En pp para tasas y brechas, en la unidad propia para un saldo; redondeado antes de decidir la flecha, así «0,0 pp» no lleva color. La polaridad la declara la métrica en el dominio.
- **Fechas de las tarjetas (`F9-25`):** la brecha CCL muestra las dos cotizaciones del día que se compara. Si falta Chicago para un día más reciente con Rosario y BNA, la tarjeta de soja nombra el cierre pendiente. «Falta [mes]» usa el token de advertencia y ocupa el lugar del tilde de consulta cuando ya venció la fecha esperada.
- **Novedades en tarjetas (`F9-26`):** contorno de dos píxeles con `info-fill` durante la visita para dato nuevo, revisado o actualizado. El fondo y la distribución conservan sus valores. El resumen accesible anuncia el cambio y el foco de teclado usa su propia marca.
- **Charts:** Recharts sin animación. Líneas sólidas para la serie principal, punteadas para tendencia; la banda cambiaria es un área sombreada con borde punteado; barras desde cero con línea del cero visible. La leyenda repite el trazo (línea), el relleno (cuadrado) o la banda. Un punto sin dato corta la línea; en una serie diaria, el trazo cruza los nulos entre dos datos a lo sumo a una semana (las filas son la unión de fechas de las series), y la lectura y la tabla siguen diciendo «Sin dato». Los ticks lineales van en pasos de 1, 2, 2,5 o 5 por potencia de diez. Una escala se reduce sólo para el dibujo y el título dice la unidad («miles de millones de US$»); la tabla conserva la cifra exacta.
- **Reading a point (`F9-13`, decisión del owner del 2026-11-03, reemplaza «sin tooltip»):** una franja fija arriba del gráfico muestra la fecha, la presidencia, el régimen y la cifra de cada serie del punto activo, o, sin ninguno, el último punto que tiene alguna cifra. El punto sale de la posición del puntero, nunca del índice de Recharts, que en un click es el de su último movimiento; se activa con mouse, con toque o arrastre (`touch-pan-y` deja el desplazamiento vertical a la página) y con las flechas sobre el gráfico enfocable (Mayúscula salta diez; Inicio y Fin). Lo que se anuncia al lector de pantalla sale sólo del teclado, por una región `polite` aparte.
- **Crosshair (`F9-14`, decisión del owner del 2026-11-04):** sobre el punto activo, una línea vertical, los puntos de cada serie y una horizontal punteada hasta el eje Y para la serie más cercana al puntero (la primera con el teclado), con su cifra en un rótulo sobre el eje, un decimal más fino que los ticks. Al costado del punto, una etiqueta con la fecha, la presidencia y la cifra de cada serie, la más cercana en negrita; va a la derecha si entra entera en el dibujo y si no a la izquierda, y si no entra de ningún lado —un teléfono— no se dibuja, porque taparía el eje y la franja ya dice la cifra. Es una capa aparte, fuera del árbol de Recharts y `aria-hidden`: mover el puntero no redibuja las series. La franja sigue siendo el camino del teclado y del lector de pantalla.
- **Range and resolution:** botones excluyentes con `aria-pressed` (1A … Máx). Hasta cinco años una serie diaria va día por día; más allá, al cierre de cada mes, y la barra lo dice («Diario», «Cierre de cada mes», más «· log» en escala logarítmica). Los ticks del eje se adaptan al rango: meses, trimestres, años o lustros. La tabla plegada muestra las filas del rango a la vista.
- **Toolbar (2026-11-16):** una línea: los rangos a la vista y, al lado, «Opciones» (`ChartOptions`, popover de Base UI; en un teléfono sólo el ícono, con nombre accesible) con la escala, «Comparar dos puntos» y las marcas de contexto como `OptionToggle` con `aria-pressed`. Un punto `primary` en el botón dice que alguna opción salió de su valor inicial; elegir comparar cierra el popover para que el próximo click fije A. A 390 px la barra ocupa una o dos líneas (antes, cuatro).
- **Scale:** «Lineal | Log» sólo en niveles, dentro de «Opciones». Si el rango tiene valores en cero o negativos, Log se deshabilita y una línea debajo dice por qué. En log, los ticks son 1-2-5 por década.
- **Compare two points:** con «Comparar dos puntos» activo, el primer click o Enter fija A y el segundo B (líneas `--primary` rotuladas A y B). Un panel dice el tiempo entre los dos y, por serie, A → B con su variación porcentual (nivel) o su diferencia en pp (tasa o saldo), y aclara que describe, no explica.
- **Context marks:** las presidencias son franjas alternadas al 7 % con su nombre en el margen superior y una línea punteada en la asunción; los regímenes, barras al 22 % por encima (`--chart-3` el cambiario, `--chart-4` el estadístico, en otro carril porque se superponen). Todos los rótulos del dibujo —marcas, nombres al final de cada gobierno, cifra sobre el eje— van en `text-xs` (12 px), en la escala tipográfica: las barras miden 14 px, los carriles 16 y el margen superior 54. Nunca tapan la serie, se pueden ocultar, y una lista plegada repite cada marca con sus fechas y su norma.
- **Series context (`F9-15`):** un gráfico puede traer sus propias fechas en lugar de los regímenes generales: tramos rotulados en el primer carril (el dólar del exportador de la soja, `--chart-3`), temporadas en el segundo (la cosecha, `--chart-2`) y fechas puntuales como líneas punteadas `--chart-5` sobre el dibujo (retenciones), rotuladas sólo si el nombre no pisa el anterior ni se sale del dibujo. Las presidencias siguen; la franja y la etiqueta dicen el tramo y la última fecha vigente; la lista plegada da cada una con su norma.
- **By government:** el eje son los meses de mandato y 100 (o 0) es la base declarada. Botones `aria-pressed` eligen hasta seis gobiernos; cada línea lleva su nombre al final para no depender del color, y la del gobierno en curso es más gruesa. La tabla da la base, los meses 12, 24, 36 y 48 y el último, y nombra el motivo de cada gobierno que no se puede comparar.

### Velas de Diario y Lecciones

- **Forma (2026-11-16, decisión del owner):** cuerpo relleno verde o rojo entre apertura y cierre, mecha de mínimo a máximo de 1 px; doji como trazo horizontal neutral, sin inventar un cuerpo. La franja OHLC dice «Alcista», «Bajista» o «Sin cambio» además de los números. Los tonos de precio son independientes de la marca.
- **Ancho:** precio y volumen tienen ejes X categóricos coincidentes pero separados, para que Recharts no los distribuya como dos barras vecinas. Separación lateral del 16 %, sin una segunda reducción del cuerpo; tope de 14 px. Volumen centrado bajo su vela, sin modificar OHLC ni frecuencia.
- **Densidad:** ventana local con paso mínimo de 10 px por vela; conserva todas las filas disponibles. Botones, slider rotulado y lectura «Velas n–m de total» sólo cuando no cabe toda la serie. Flechas, Inicio/Fin y las reglas de una lección mueven la selección global y la ventana la sigue. El cursor, las marcas, los paneles de indicadores y las zonas comparten la ventana; los indicadores se calculan sobre la historia completa antes de recortar su dibujo.
- **Ejes y estados:** ticks en `muted-foreground` explícito, en ambos temas. Se conservan fuente, resolución, fecha de lectura, ajustes de Schwab, ejecuciones, planes, negativas y faltantes. No se agrega una llamada ni persistencia.

### Calendario

Implementado en `src/app/calendario/_components/` (2026-11-27, decisión del owner).

- **Regiones:** EE. UU. en rojo (`--region-us`) y la Argentina en celeste (`--region-ar`), por sus banderas; el azul de `--chart-1` quedaba demasiado cerca del celeste. El color nunca va solo: cada punto o chip lleva el nombre de la región. Los chips son el tinte al 12–20 % con texto `foreground`; axe midió 0 problemas de contraste en claro y oscuro.
- **Earnings:** fuera del mes, en su propia semana y a todo el ancho: el día es la columna y adentro van dos subcolumnas, «Before open» y «After close», separadas por una línea más tenue y más corta que el borde sólido entre días (el día manda), con el logo (`TickerMark` `md`, 32 px; a 48 px la semana se hacía muy alta) y el ticker debajo, dos por fila donde entran; lo que la fuente no ubica en la sesión va en una franja «Sin hora» con logos chicos. Las empresas seguidas van primero y su ticker en negrita. Más de ocho por subcolumna se pliegan en «+N más». La tabla aparece desde `lg` con un mínimo de 40rem (si no entra, se desplaza); debajo, un día por bloque con las dos subcolumnas lado a lado. La celda no muestra el EPS estimado: en columnas angostas cortaba el ticker, y una cifra cortada engaña.

### Navigation

- **Desktop:** sidebar de `16rem`, colapsable a iconos de `3rem`; shortcut `Ctrl/Cmd+B` y tooltips cuando está colapsada. El rail de arrastre queda fuera del árbol de accesibilidad: duplicaba el nombre del trigger sin agregar ninguna capacidad para teclado o lector de pantalla.
- **Mobile:** drawer lateral de `18rem`; al elegir una ruta se cierra, y `Escape` lo cierra. Los tooltips **no** existen en este ancho: son una afordancia de puntero, y su trigger capturaba `Escape` antes de que llegara al drawer.
- **Items:** altura base de `2rem` (`2.5rem` en el drawer, decisión del owner del 2026-11-16: los `2.75rem` dejaban la lista suelta), radio `md`, icono de `1rem`; activo y hover usan sidebar-accent y el activo sube a `font-medium`. La lista vive en `<nav aria-label="Principal">`.
- **Brand (2026-11-16):** sello torii de velas bermellón/carbón sobre disco marfil, 28 px junto al nombre y 24 px al colapsar. En oscuro se invierten disco y remate a carbón/marfil, conservando el bermellón. Las variantes y el favicon SVG adaptativo se derivan de la misma geometría; sin tile exterior ni efectos. El enlace dice «Torii Financiero, inicio». Desde el 2026-12-18 el producto se llama **Torii Financiero** (pedido del owner): `BrandSeal` y `BrandWordmark` (`src/app/_components/brand.tsx`) son la única fuente del sello y del nombre; «Torii» en semibold y color de texto, «Financiero» en peso normal y `muted-foreground`. Inicio abre con el sello a 48/56 px y el nombre como h1.
- **Information architecture:** Inicio arriba, sin grupo; «Análisis» (Valuación, Matrices, Argentina) y «Trading» (Cuenta, Plan, Diario, Lecciones); Configuración en el pie. El mapa vive en `src/app/_components/navigation.ts` y lo leen la sidebar y la ubicación del header. La ficha de la empresa está en `/valuacion/[ticker]` y la soja en `/argentina`: no quedan ítems «planificados», y uno nuevo entra recién cuando su página existe.

### Shell

- **Header:** sticky, compacto y separado por borde; contiene trigger, ubicación y estado del modo. La ubicación (`PageLocation`) es `sección › página › detalle` con la página actual en `aria-current` y las de arriba como vínculo; en un teléfono quedan los dos últimos pasos. Una ruta que el mapa no conoce muestra el nombre del portal.
- **Skip link:** oculto fuera de foco y visible al navegar por teclado.
- **Footer:** advertencia educativa y descripción del modo sin competir con el contenido.
- **Motion:** sidebar y drawer usan transiciones cortas; `prefers-reduced-motion` reduce sus duraciones a `0.01ms` y desactiva smooth scroll.

### Refusal surfaces

Dos superficies dicen que no: `RuntimeLockedNotice`, cuando el entorno no probó ser privado, y la 404 en `src/app/not-found.tsx`. Comparten forma a propósito, para que una negativa se reconozca como tal.

- **Shape:** una sola card dentro de `max-w-3xl`, con `h1` en el título e icono Lucide inline.
- **Content:** qué pasó, por qué, y la única acción que saca del estado. La negativa nombra la configuración faltante por nombre y nunca por valor; la 404 no adivina un destino ni ofrece una búsqueda que el portal todavía no puede resolver.
- **Not a reduced product.** Ninguna de las dos muestra una versión recortada de lo que habría detrás. Un estado de error que parece funcionar es cómo se pasa por alto una configuración equivocada.

**The Evidence Travels With the Result Rule.** Fuente, fecha, unidad, moneda, transformación y estado permanecen junto al resultado que explican.

**The Card Has a Job Rule.** Una card agrupa una decisión o bloque real; no envuelve cada línea, etiqueta o gráfico por decoración.

**The Fact and the Assumption Are Never Interchangeable Rule.** Un hecho reportado, un supuesto del modelo y una ausencia declarada llevan marcas distintas y no comparten tabla. Un valor faltante nunca aparece como un cero.

**The Tint Is Measured Rule.** Un fondo teñido que sostiene texto declara su contraste medido sobre los tokens de ambos temas. El valor va escrito; el color sólo lo refuerza.

## Do's and Don'ts

### Do:

- **Do** empezar con primitivas shadcn/Base UI existentes y sus variantes implementadas.
- **Do** usar bermellón para interacción y mostrar estados con icono, texto y color.
- **Do** mantener numerales tabulares, fechas, unidades, moneda y provenance junto a los datos.
- **Do** conservar el shell compacto, los gutters responsivos y el overflow horizontal de tablas.
- **Do** usar cards para agrupaciones reales y divisores para filas relacionadas dentro de una misma card.
- **Do** revisar tema claro y oscuro, teclado, foco, reflow y `prefers-reduced-motion`.

### Don't:

- **Don't** recuperar la “Mesa de calibración”, el rail editorial, titulares de landing o registros lineales como identidad del producto.
- **Don't** imponer radios cero ni oponerse a cards, badges o patrones shadcn convencionales.
- **Don't** usar gradientes decorativos, neón, vidrio, blur ambiental, icon tiles o estética de terminal de trading.
- **Don't** convertir cada etiqueta o control en una píldora; resérvala para badges y estados breves.
- **Don't** usar color como único canal de estado ni presentar capacidades planificadas como disponibles.
- **Don't** separar un resultado financiero de su fecha, unidad, moneda, fuente o transformación.
