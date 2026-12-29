---
version: 2
slug: "src-app-ahorros-page-tsx"
primary_target: "src/app/ahorros/page.tsx"
related_targets:
  [
    "src/app/patrimonio/_components/holdings-table.tsx",
    "src/app/patrimonio/_components/wealth-cuts.tsx",
  ]
---

# Ahorros

- Scope: `/ahorros`, la cuenta personal de Balanz del owner (`F17-02`, ADR 0094).
- Visitor mode: Operate.
- Audience: el owner, que quiere saber cuánto tiene ahorrado y en qué, sin cargar nada.
- Job: leer el total en dólares, ver lo que está sin invertir y saber de cuándo es el dato.
- Content: tres cifras (total con la variación del día, sin invertir por moneda, última lectura), tabla de tenencias y «Cómo se reparte».
- Direction: la misma mesa que Patrimonio, con sus componentes; cambia la fuente, no el idioma visual.
- Constraints: es otra cartera, así que nunca aparece un total de Patrimonio ni de Trading. La página no tiene botones: se actualiza sola desde la extensión. Pasados siete días avisa. Si no coincide con Balanz, lo dice.
- Navigation: «Cartera · Historia», con `/ahorros/historia` (`F17-03`).
