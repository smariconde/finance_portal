import { SectionNav } from "@/app/_components/section-nav";

/** El estado del sistema y los números de inmuebles (`F13-32`). */
export function SettingsNav({
  current,
}: {
  readonly current: "system" | "real-estate";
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
      ]}
    />
  );
}
