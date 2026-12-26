---
version: 2
slug: "src-app-patrimonio-plan-page-tsx"
primary_target: "src/app/patrimonio/plan/page.tsx"
related_targets:
  [
    "src/app/patrimonio/plan/_components/contribution-card.tsx",
    "src/app/patrimonio/plan/_components/plan-status.tsx",
    "src/app/patrimonio/plan/_components/policy-card.tsx",
  ]
---

# Plan de patrimonio

- Scope: `/patrimonio/plan`, la política de los titulares y a dónde va el próximo aporte (`F16-05`).
- Visitor mode: Operate.
- Audience: los dos titulares, el día que aportan o cobran algo.
- Job: escribir un monto y leer cuánto va a cada clase, en qué cuenta y por qué.
- Content: el aporte arriba, después objetivo contra realidad y límites, y al final los números del plan con su historia.
- Direction: la barra es lo que hay y la raya, el objetivo; vive en la celda, así la tabla es su equivalente. Sin plan guardado, el formulario es la página.
- Constraints: ningún número sugerido ni de ejemplo en los campos. Las ON van por vencimiento, nunca por rendimiento. Lo que no tiene destino se dice con su motivo. Nunca dice «comprar» como orden.
- Unresolved: tope por grupo económico (`F16-06`) y nominal mínimo por ON.
