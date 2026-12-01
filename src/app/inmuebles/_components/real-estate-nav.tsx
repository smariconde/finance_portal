import { SectionNav } from "@/app/_components/section-nav";

/** Las oportunidades, el resumen de casos (`F13-08`) y la cartera (`F13-10`) son rutas hermanas. */
export function RealEstateNav({
  current,
}: {
  readonly current: "opportunities" | "deals" | "portfolio";
}) {
  return (
    <SectionNav
      label="Secciones de inmuebles"
      current={current}
      items={[
        { key: "opportunities", label: "Oportunidades", href: "/inmuebles" },
        { key: "deals", label: "Casos", href: "/inmuebles/casos" },
        { key: "portfolio", label: "Cartera", href: "/inmuebles/cartera" },
      ]}
    />
  );
}
