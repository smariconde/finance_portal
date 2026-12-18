import { cn } from "@/lib/utils";

/** El nombre del producto, en un solo lugar. */
export const BRAND_NAME = "Torii Financiero";

/**
 * El sello torii: la versión clara y la inversa, y el tema efectivo elige cuál
 * se ve (la sidebar sigue el tema aunque el owner fuerce uno distinto al del
 * sistema). Es decorativo: el nombre lo da el texto o el enlace que lo rodea.
 */
export function BrandSeal({ className }: { readonly className?: string }) {
  return (
    <>
      {/* eslint-disable-next-line @next/next/no-img-element -- SVG local estático, sin optimización raster. */}
      <img
        src="/brand/portal-mark.svg"
        alt=""
        width={128}
        height={128}
        className={cn("shrink-0 dark:hidden", className)}
      />
      {/* eslint-disable-next-line @next/next/no-img-element -- Variante SVG local derivada del mismo maestro. */}
      <img
        src="/brand/portal-mark-dark.svg"
        alt=""
        width={128}
        height={128}
        className={cn("hidden shrink-0 dark:block", className)}
      />
    </>
  );
}

/**
 * «Torii» con el peso de la marca y «Financiero» como apellido, en el color del
 * texto secundario: se lee el nombre de un vistazo y el sello hace el resto.
 */
export function BrandWordmark({ className }: { readonly className?: string }) {
  return (
    <span className={cn("tracking-tight whitespace-nowrap", className)}>
      <span className="font-semibold text-foreground">Torii</span>{" "}
      <span className="font-normal text-muted-foreground">Financiero</span>
    </span>
  );
}
