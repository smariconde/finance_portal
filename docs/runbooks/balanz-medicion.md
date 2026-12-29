# Medir qué recibe la página de Balanz

Es el primer paso de `F17-01`: saber si la cartera de Balanz se puede leer desde el
navegador, y qué trae, antes de construir `/ahorros`. La extensión sólo guarda un archivo en
la computadora del owner: no tiene permisos, no conoce la dirección de Torii y no manda nada.

## Qué guarda y qué no

- **No lee** el ingreso, la sesión ni los datos de la persona: esas respuestas ni se copian.
  Tampoco mira lo que la página manda, donde viaja la contraseña.
- **De la cartera** guarda los valores, sin nombre, mail, CUIT ni número de cuenta.
- **De lo demás** guarda sólo los nombres de los campos y su tipo, sin valores.

El archivo tiene montos y tenencias. Va en una carpeta fuera del repositorio y no se sube a
ningún lado.

## Pasos

1. Compilar: `pnpm extension:savings:build`.
2. En el navegador donde se usa Balanz, abrir la página de extensiones, activar el modo
   desarrollador y cargar desempaquetada la carpeta `extensions/savings/.output/chrome-mv3`.
3. Entrar a Balanz. Si ya estaba abierto, recargar la página.
4. Abrir **Mi cartera**, y después movimientos, resultados y rendimiento, si están. Pasar de
   una a otra con el menú de Balanz: recargar la página borra lo medido hasta ahí.
5. Tocar el ícono de la extensión y **Guardar medición**. Tiene que decir que vio al menos
   una respuesta de cartera.
6. Anotar el total y el efectivo que muestra la pantalla en ese momento.
7. Si Balanz ofrece bajar tenencia, movimientos o resultados, bajarlos el mismo día.

Al terminar, la extensión se puede quitar.

## Si dice que no vio la cartera

Recargar la página con la extensión ya instalada y volver a entrar a Mi cartera. Si sigue
igual, guardar la medición lo mismo: la lista de rutas alcanza para saber cómo se llama lo
que falta.
