import { Settings2 } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";

import { SectionNav } from "@/app/_components/section-nav";
import { buttonVariants } from "@/components/ui/button";

/**
 * «Hoy» con las tesis (`F13-17`), el mercado —tarjetas, tabla o mapa— y la
 * cartera (`F13-10`); al lado, los números con que se calcula (`F13-32`).
 */
export function RealEstateNav({
  current,
}: {
  readonly current: "today" | "opportunities" | "portfolio";
}) {
  return (
    <>
      <SectionNav
        label="Secciones de inmuebles"
        current={current}
        items={[
          { key: "today", label: "Hoy", href: "/inmuebles/hoy" },
          { key: "opportunities", label: "Oportunidades", href: "/inmuebles" },
          { key: "portfolio", label: "Cartera", href: "/inmuebles/cartera" },
        ]}
      />
      <Link
        href={"/configuracion/inmuebles" as Route}
        aria-label="Con qué números se calcula"
        title="Con qué números se calcula"
        className={buttonVariants({ variant: "ghost", size: "icon" })}
      >
        <Settings2 aria-hidden="true" />
      </Link>
    </>
  );
}
