import { SectionNav } from "@/app/_components/section-nav";

/** Las oportunidades y el resumen de casos son rutas hermanas (`F13-08`). */
export function RealEstateNav({
  current,
}: {
  readonly current: "opportunities" | "deals";
}) {
  return (
    <SectionNav
      label="Secciones de inmuebles"
      current={current}
      items={[
        { key: "opportunities", label: "Oportunidades", href: "/inmuebles" },
        { key: "deals", label: "Casos", href: "/inmuebles/casos" },
      ]}
    />
  );
}
