import Image from "next/image";

import { cn } from "@/lib/utils";
import type { RealEstatePortal } from "@/modules/real-estate/domain/listing-capture";
import { PORTAL_LABELS } from "@/modules/real-estate/domain/listing-view";

/**
 * El ícono de cada portal, servido desde el repo: pedírselo al portal le
 * contaría cada visita y abriría la CSP. Un portal sin ícono lleva su inicial.
 */
const PORTAL_ICONS: Readonly<Partial<Record<RealEstatePortal, string>>> = {
  "remax-ar": "/portals/remax-ar.png",
  "lavoz-clasificados": "/portals/lavoz-clasificados.png",
};

export function PortalIcon({
  portal,
  decorative = false,
}: {
  readonly portal: RealEstatePortal;
  /** Con el nombre escrito al lado, el ícono no lo repite. */
  readonly decorative?: boolean;
}) {
  const src = PORTAL_ICONS[portal];
  const label = PORTAL_LABELS[portal];
  const shape = "size-4 shrink-0 rounded-sm ring-1 ring-foreground/15";
  return src === undefined ? (
    <span
      {...(decorative
        ? { "aria-hidden": true }
        : { role: "img", "aria-label": label, title: label })}
      className={cn(
        shape,
        "inline-flex items-center justify-center bg-muted text-xs font-semibold text-foreground",
      )}
    >
      {label.charAt(0)}
    </span>
  ) : (
    <Image
      src={src}
      alt={decorative ? "" : label}
      title={decorative ? undefined : label}
      width={16}
      height={16}
      unoptimized
      className={shape}
    />
  );
}

/** Dónde está publicada una casa: un ícono por portal (`F15-14`). */
export function PortalMarks({
  portals,
  className,
}: {
  readonly portals: readonly RealEstatePortal[];
  readonly className?: string;
}) {
  if (portals.length === 0) return null;
  return (
    <span className={cn("inline-flex shrink-0 items-center gap-1", className)}>
      <span className="sr-only">Publicado en </span>
      {portals.map((portal) => (
        <PortalIcon key={portal} portal={portal} />
      ))}
    </span>
  );
}
