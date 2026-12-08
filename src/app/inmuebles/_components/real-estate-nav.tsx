import { SectionNav } from "@/app/_components/section-nav";

/** «Hoy» con las tesis (`F13-17`), el mercado —tarjetas, tabla o mapa— y la cartera (`F13-10`). */
export function RealEstateNav({
  current,
}: {
  readonly current: "today" | "opportunities" | "portfolio";
}) {
  return (
    <SectionNav
      label="Secciones de inmuebles"
      current={current}
      items={[
        { key: "today", label: "Hoy", href: "/inmuebles/hoy" },
        { key: "opportunities", label: "Oportunidades", href: "/inmuebles" },
        { key: "portfolio", label: "Cartera", href: "/inmuebles/cartera" },
      ]}
    />
  );
}
