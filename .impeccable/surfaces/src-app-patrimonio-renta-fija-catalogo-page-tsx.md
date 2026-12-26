---
version: 2
slug: "src-app-patrimonio-renta-fija-catalogo-page-tsx"
primary_target: "src/app/patrimonio/renta-fija/catalogo/page.tsx"
related_targets:
  [
    "src/app/patrimonio/renta-fija/catalogo/_components/catalog-workspace.tsx",
    "src/app/patrimonio/renta-fija/catalogo/_components/yield-chart.tsx",
  ]
---

# Renta fija

- Scope: `/patrimonio/renta-fija/catalogo`, las ON, los bonos y las letras que más operan (`F16-04`).
- Visitor mode: Operate.
- Audience: los dos titulares, que quieren comparar qué rinde lo que se puede comprar hoy.
- Job: elegir una familia, ver TIR contra plazo con lo que ya se tiene marcado y abrir una emisión.
- Content: selector de seis familias, un gráfico y una tabla que es su equivalente completo.
- Direction: una familia por vez, porque un dólar y un peso nunca comparten eje. Lo que ya se tiene se distingue por forma y color; los códigos se escriben sólo donde entran.
- Curva: una línea por grupo comparable (en bonos, el Tesoro por ley: llena la argentina, cortada la extranjera). Dice a cuántos puntos queda cada emisión, nunca que convenga.
- Constraints: lo que no compite por TIR (poco líquido, dudoso o sin dato) no se dibuja, se cuenta y queda en la tabla con su motivo. Cada precio dice si es operado o pedido. Nunca dice «barato» ni recomienda.
- Medida: cada familia nombra la suya (TIR, TIR real, TIR en dólares, margen sobre TAMAR) en el eje, la tabla y la lectura. Un dual va en una sola familia, marcado, y no entra en la curva.
- Unresolved: mínimo de compra.
