---
version: 2
slug: "src-app-patrimonio-rendimiento-page-tsx"
primary_target: "src/app/patrimonio/rendimiento/page.tsx"
related_targets:
  ["src/app/patrimonio/rendimiento/_components/returns-chart.tsx"]
---

# Rendimiento del patrimonio

- Scope: `/patrimonio/rendimiento`, cuánto se puso y cuánto rindió (`F16-09`).
- Visitor mode: Operate.
- Audience: los dos titulares, para saber si la plata está rindiendo y contra qué.
- Job: separar lo aportado de lo ganado y compararlo con no haber hecho nada.
- Content: cuatro cifras, el gráfico, las alternativas y lo cobrado por mes.
- Direction: lo puesto es una superficie escalonada y lo que vale, una línea; la distancia es lo ganado. Cada tasa dice en una línea qué responde.
- Constraints: sin un año no se anualiza. Nunca un cero por un dato que falta. Una alternativa que no llega a hoy dice hasta cuándo llega.
- Unresolved: inflación de Estados Unidos; volatilidad y caída máxima (`F16-11`).
