import { DatabaseZap } from "lucide-react";

import { SectionNav } from "@/app/_components/section-nav";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

/** Las vistas de Patrimonio (ADR 0093). */
export function WealthNav({
  current,
}: {
  readonly current:
    | "portfolio"
    | "returns"
    | "fixed-income"
    | "scenarios"
    | "plan"
    | "projection";
}) {
  return (
    <SectionNav
      label="Vista"
      current={current}
      items={[
        { key: "portfolio", label: "Cartera", href: "/patrimonio" },
        {
          key: "returns",
          label: "Rendimiento",
          href: "/patrimonio/rendimiento",
        },
        {
          key: "fixed-income",
          label: "Renta fija",
          href: "/patrimonio/renta-fija",
        },
        {
          key: "scenarios",
          label: "Escenarios",
          href: "/patrimonio/escenarios",
        },
        { key: "plan", label: "Plan", href: "/patrimonio/plan" },
        {
          key: "projection",
          label: "Proyección",
          href: "/patrimonio/proyeccion",
        },
      ]}
    />
  );
}

/** Las caras de la renta fija: lo que se cobra, lo que hay y quién lo debe. */
export function FixedIncomeNav({
  current,
}: {
  readonly current: "flows" | "catalog" | "issuers";
}) {
  return (
    <SectionNav
      label="Renta fija"
      current={current}
      items={[
        { key: "flows", label: "Cobros", href: "/patrimonio/renta-fija" },
        {
          key: "catalog",
          label: "Catálogo",
          href: "/patrimonio/renta-fija/catalogo",
        },
        {
          key: "issuers",
          label: "Emisores",
          href: "/patrimonio/renta-fija/emisores",
        },
      ]}
    />
  );
}

export function Notice({
  title,
  icon,
  children,
}: {
  readonly title: string;
  readonly icon?: React.ReactNode;
  readonly children: React.ReactNode;
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle as="h2" className="flex items-center gap-2">
          {icon}
          {title}
        </CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-2 text-sm text-muted-foreground">
        {children}
      </CardContent>
    </Card>
  );
}

export function DatabaseNotice({ reference }: { readonly reference: string }) {
  return (
    <Notice
      title="Base de trading no disponible"
      icon={<DatabaseZap className="size-4 shrink-0" aria-hidden="true" />}
    >
      <p>
        Referencia{" "}
        <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-xs">
          {reference}
        </code>
      </p>
    </Notice>
  );
}
