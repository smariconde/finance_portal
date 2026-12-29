import type { Route } from "next";
import Link from "next/link";

import { SectionNav } from "@/app/_components/section-nav";
import { Notice } from "@/app/patrimonio/_components/wealth-frame";

/** Las dos vistas de los ahorros (ADR 0094). */
export function SavingsNav({
  current,
}: {
  readonly current: "portfolio" | "history";
}) {
  return (
    <SectionNav
      label="Vista"
      current={current}
      items={[
        { key: "portfolio", label: "Cartera", href: "/ahorros" },
        { key: "history", label: "Historia", href: "/ahorros/historia" },
      ]}
    />
  );
}

export function MissingSetup() {
  return (
    <Notice title="Falta configuración">
      <Link
        href={"/configuracion" as Route}
        className="w-fit rounded-sm font-medium text-primary underline-offset-4 outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        Ver qué falta
      </Link>
    </Notice>
  );
}

export function NoReadings() {
  return (
    <Notice title="Todavía no hay lecturas">
      <p>Entrá a Balanz en el navegador que tiene la extensión: llega sola.</p>
    </Notice>
  );
}
