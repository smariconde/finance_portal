import { SectionNav } from "@/app/_components/section-nav";

/** «Hoy» con las tesis (`F13-17`), las oportunidades, el resumen de casos (`F13-08`) el mapa y la cartera (`F13-10`) son rutas hermanas. */
export function RealEstateNav({
  current,
}: {
  readonly current: "today" | "opportunities" | "map" | "deals" | "portfolio";
}) {
  return (
    <SectionNav
      label="Secciones de inmuebles"
      current={current}
      items={[
        { key: "today", label: "Hoy", href: "/inmuebles/hoy" },
        { key: "opportunities", label: "Oportunidades", href: "/inmuebles" },
        { key: "map", label: "Mapa", href: "/inmuebles/mapa" },
        { key: "deals", label: "Casos", href: "/inmuebles/casos" },
        { key: "portfolio", label: "Cartera", href: "/inmuebles/cartera" },
      ]}
    />
  );
}
