---
version: 2
slug: "src-app-ahorros-historia-page-tsx"
primary_target: "src/app/ahorros/historia/page.tsx"
related_targets:
  [
    "src/app/ahorros/page.tsx",
    "src/app/patrimonio/rendimiento/_components/returns-panels.tsx",
  ]
---

# Historia de los ahorros

- Scope: `/ahorros/historia`, lo que pasó en la cuenta de Balanz del owner (`F17-03`, ADR 0094).
- Visitor mode: Operate.
- Audience: el owner, que quiere saber si sus ahorros rinden, sin cargar nada.
- Job: leer cuánto puso, cuánto ganó y si le fue mejor que a la alternativa; después, mirar qué cobró y qué se movió.
- Content: el período (botones, un año o dos fechas), que cambia las cifras, el gráfico y las alternativas; cuatro cifras, el gráfico de lo puesto contra lo que vale, las alternativas, lo cobrado por mes, lo que falta cobrar y los movimientos con un filtro.
- Direction: los mismos paneles que el rendimiento de Patrimonio. En «Cobrado en doce meses» sólo aparecen los meses y las columnas que tuvieron algo.
- Constraints: dólares y pesos cobrados no se suman entre sí. Un movimiento sin reconocer se cuenta a la vista y no entra en ninguna suma. Mientras falte historia se dice desde qué día hay.
