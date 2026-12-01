import { SectionNav } from "@/app/_components/section-nav";

/** Las oportunidades, el resumen de casos (`F13-08`) el mapa y la cartera (`F13-10`) son rutas hermanas. */
export function RealEstateNav({
  current,
}: {
  readonly current: "opportunities" | "map" | "deals" | "portfolio";
}) {
  return (
    <SectionNav
      label="Secciones de inmuebles"
      current={current}
      items={[
        { key: "opportunities", label: "Oportunidades", href: "/inmuebles" },
        { key: "map", label: "Mapa", href: "/inmuebles/mapa" },
        { key: "deals", label: "Casos", href: "/inmuebles/casos" },
        { key: "portfolio", label: "Cartera", href: "/inmuebles/cartera" },
      ]}
    />
  );
}
