---
version: 2
slug: "src-app-patrimonio-renta-fija-emisores-page-tsx"
primary_target: "src/app/patrimonio/renta-fija/emisores/page.tsx"
related_targets:
  [
    "src/app/patrimonio/renta-fija/emisores/_components/issuer-list.tsx",
    "src/app/patrimonio/_components/wealth-frame.tsx",
  ]
---

# Emisores

- Scope: `/patrimonio/renta-fija/emisores`, las empresas que emiten ON como deudoras (`F16-06`).
- Visitor mode: Operate.
- Audience: los dos titulares, antes de prestarle a una empresa o de renovar.
- Job: ver cuánto debe cada una, con qué lo paga y si viene mejor o peor.
- Content: una fila por empresa con cuatro datos y su balance; la evolución, sus ON y las fuentes, plegadas. Primero las que ya están en cartera.
- Direction: relaciones en palabras («3,0 veces»), sin gráfico: son seis balances y la tabla se lee sola.
- Constraints: sin puntaje, semáforo ni orden por «calidad». Ámbar sólo para una calificación vencida o intereses sin cubrir, siempre con texto. Un dato que falta dice por qué. Un grupo se nombra y nunca presta sus números.
- Unresolved: tope por grupo económico en el plan.
