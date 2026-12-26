---
version: 2
slug: "src-app-patrimonio-renta-fija-page-tsx"
primary_target: "src/app/patrimonio/renta-fija/page.tsx"
related_targets:
  [
    "src/app/patrimonio/renta-fija/_components/flow-chart.tsx",
    "src/app/patrimonio/renta-fija/_components/payments-card.tsx",
    "src/app/patrimonio/renta-fija/_components/maturities-card.tsx",
  ]
---

# Cobros de renta fija

- Scope: `/patrimonio/renta-fija`, lo que falta cobrar, lo cobrado y los vencimientos (`F16-07`).
- Visitor mode: Operate.
- Audience: los dos titulares, cuando entra un pago o para saber cuándo entra el próximo.
- Job: leer cuánto y cuándo se cobra, si llegó lo prometido y qué escalón está vacío.
- Content: barras por trimestre y renta por mes; lo que no se pudo calcular; pagos; vencimientos y escalera.
- Direction: renta y capital por color; fijo liso y estimado rayado, siempre también en texto. Cada estado lleva ícono y palabra.
- Constraints: un dividendo nunca se promete. Lo que falta se nombra, nunca es cero. En `/calendario` no van importes.
- Unresolved: ver un cobro real de renta conciliado.
