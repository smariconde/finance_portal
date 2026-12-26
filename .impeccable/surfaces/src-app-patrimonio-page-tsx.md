---
version: 2
slug: "src-app-patrimonio-page-tsx"
primary_target: "src/app/patrimonio/page.tsx"
related_targets:
  [
    "src/app/patrimonio/_components/holdings-table.tsx",
    "src/app/patrimonio/_components/idle-cash-card.tsx",
    "src/app/patrimonio/_components/wealth-cuts.tsx",
    "src/app/patrimonio/_components/wealth-sync.tsx",
  ]
---

# Patrimonio

- Scope: `/patrimonio`, las cuentas de IOL de la familia como una sola cartera (`F16-03`).
- Visitor mode: Operate.
- Audience: el owner y el otro titular, que quieren saber cuánto hay, cuánto está parado y en qué.
- Job: leer el total en dólares, ver lo que está sin invertir y abrir una tenencia por titular.
- Content: cuatro cifras (total, sin invertir y una por cuenta), tabla de tenencias y «Cómo se reparte» con cuatro cortes.
- Plata quieta (`F16-08`): una fila por cuenta y moneda con lo libre y lo que dejaría cada salida en el plazo exacto, siempre con el día del dato. Sin nada libre, la tarjeta no aparece. Lo que falta se dice; nunca se recomienda una salida.
- Direction: la misma mesa que Cuenta; la barra va dentro de la celda, así la tabla es su propio equivalente accesible. Un solo tono: el color no dice la clase.
- Resultado: valor menos costo en pesos, con flecha, signo y color; nunca se llama rendimiento.
- Constraints: el titular es un filtro en la URL, no el orden. Lo explicativo va en un ⓘ. Un dato que falta es «—» o «Sin clasificar», nunca cero. Un total sin todas las cuentas dice «Total parcial» y a quién le falta.
- Unresolved: evolución y rendimiento entran con `F16-09`; vencimientos, con `F16-07`.
