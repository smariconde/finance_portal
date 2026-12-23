import { SectionNav } from "@/app/_components/section-nav";

/** El estado del sistema, los números de inmuebles (`F13-32`), los titulares del patrimonio (`F16-02`) y la transferencia de la base (`F15-05`). */
export function SettingsNav({
  current,
}: {
  readonly current: "system" | "real-estate" | "wealth" | "transfer";
}) {
  return (
    <SectionNav
      label="Secciones de configuración"
      current={current}
      items={[
        { key: "system", label: "Sistema", href: "/configuracion" },
        {
          key: "real-estate",
          label: "Inmuebles",
          href: "/configuracion/inmuebles",
        },
        {
          key: "wealth",
          label: "Patrimonio",
          href: "/configuracion/patrimonio",
        },
        {
          key: "transfer",
          label: "Transferencia",
          href: "/configuracion/transferencia",
        },
      ]}
    />
  );
}
