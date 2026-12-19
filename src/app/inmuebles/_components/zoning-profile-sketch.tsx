import { CircleAlert, ExternalLink } from "lucide-react";

import { InfoTip } from "@/app/_components/info-tip";
import {
  PROFILE_DEPTH_M,
  STREET_HALF_WIDTH_M,
} from "@/modules/real-estate/domain/buildable-envelope";
import {
  ZONING_PROFILES_SOURCE,
  ZONING_PROFILES_VERSION,
  type ProfileTier,
  type ProfileVariant,
} from "@/modules/real-estate/domain/declared-zoning-profiles";
import {
  ZONING_PROFILE_VERSION,
  type ZoningProfile,
} from "@/modules/real-estate/domain/zoning-profile";
import { formatAmount } from "@/modules/valuation/domain/display-format";

/**
 * El croquis del perfil edificable (`F15-12`): un corte con la altura a escala
 * y el fondo esquemático. Sólo para casas y terrenos. La lista de escalones
 * debajo es su equivalente en texto.
 */
export function ZoningProfilePanel({
  profile,
}: {
  readonly profile: ZoningProfile;
}) {
  return (
    <div className="rounded-lg border bg-card p-4">
      <h3 className="mb-3 flex flex-wrap items-center gap-1.5 text-sm font-medium">
        Perfil
        <InfoTip title="Cómo se lee">
          <p>
            Un corte del lote: la altura a escala, el fondo esquemático. A la
            izquierda la calle.
          </p>
          <p>
            Los escalones salen de los gráficos de la Ord. 8256 transcriptos a
            mano ({ZONING_PROFILES_SOURCE.transcribedOn}); el gráfico oficial
            manda.
          </p>
          <p>
            Reglas <code className="font-mono">{ZONING_PROFILE_VERSION}</code> y{" "}
            <code className="font-mono">{ZONING_PROFILES_VERSION}</code>.
          </p>
        </InfoTip>
      </h3>
      {profile.status === "unavailable" ? (
        <p className="text-sm text-muted-foreground">
          {profile.reason === "zoning_unknown"
            ? "Sin zona: no hay perfil que dibujar"
            : "La zona no publica altura"}
        </p>
      ) : (
        <div className="flex flex-col gap-3">
          <div className="grid gap-4">
            {profile.status === "stepped" ? (
              profile.variants.map((variant, index) => (
                <VariantFigure
                  key={index}
                  variant={variant}
                  label={
                    profile.variants.length > 1 ? `Variante ${index + 1}` : null
                  }
                  pattern={profile.pattern}
                />
              ))
            ) : (
              <VariantFigure
                variant={{
                  tiers: [
                    {
                      setbackM: 0,
                      setbackBasis: "building_line",
                      heightM: profile.heightM,
                      floors: profile.floors ?? 0,
                    },
                  ],
                  plane45: "none",
                }}
                label={null}
                pattern={profile.pattern}
                frontByStreet
              />
            )}
          </div>
          {profile.status === "stepped" && !profile.agreesWithLayer ? (
            <p className="flex items-center gap-1.5 text-xs text-warning">
              <CircleAlert aria-hidden="true" className="size-3.5" />
              La capa publica otra altura que el gráfico
            </p>
          ) : null}
          {profile.status === "box" && profile.graphic === "not_transcribed" ? (
            <p className="flex items-center gap-1.5 text-xs text-warning">
              <CircleAlert aria-hidden="true" className="size-3.5" />
              Dibujado como caja: el gráfico oficial puede escalonar
            </p>
          ) : null}
          <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
            {profile.officialUrl === null ? (
              <span>Sin gráfico oficial: la zona es una caja</span>
            ) : (
              <a
                className="inline-flex items-center gap-1 text-foreground underline underline-offset-4"
                href={profile.officialUrl}
                rel="noreferrer"
                target="_blank"
              >
                {profile.status === "stepped"
                  ? `Gráfico ${profile.graphic}${profile.profile === null ? "" : ` · Perfil ${profile.profile}`}`
                  : "Gráfico oficial"}
                <ExternalLink aria-hidden="true" className="size-3" />
                <span className="sr-only">(se abre en otra pestaña)</span>
              </a>
            )}
            <span>Municipalidad de Córdoba vía IDECOR</span>
          </p>
        </div>
      )}
    </div>
  );
}

const meters = (value: number) =>
  `${formatAmount(String(value), { scale: Number.isInteger(value) ? 0 : 2 })} m`;

/** «PB + 3»: plantas totales en la forma de la ordenanza. */
const floorsLabel = (floors: number) =>
  floors <= 0 ? null : floors === 1 ? "PB" : `PB + ${floors - 1}`;

const setbackLabel = (tier: ProfileTier, underPlane = false) =>
  underPlane
    ? "bajo el plano a 45°"
    : tier.setbackBasis === "street_axis"
      ? `a ${meters(tier.setbackM)} del eje de calle`
      : tier.setbackM === 0
        ? "sobre la línea"
        : `retirado ${meters(tier.setbackM)}`;

// Geometría del croquis, en unidades del viewBox.
const VIEW_W = 300;
const VIEW_H = 190;
const GROUND_Y = 170;
const TOP_Y = 18;
const LINE_X = 62;
const REAR_X = 222;
/**
 * El fondo esquemático entre la línea y el fondo: el mismo sobre el que la
 * envolvente mide los retiros (`buildable-envelope-1.1.0`).
 */
const DEPTH_M = PROFILE_DEPTH_M;

function VariantFigure({
  variant,
  label,
  pattern,
  frontByStreet = false,
}: {
  readonly variant: ProfileVariant;
  readonly label: string | null;
  readonly pattern: string;
  readonly frontByStreet?: boolean;
}) {
  const top = variant.tiers.at(-1)!;
  const hasPlane = variant.plane45 !== "none";
  const ceiling = top.heightM * (hasPlane ? 1.35 : 1.12);
  const ky = (GROUND_Y - TOP_Y) / ceiling;
  const kx = (REAR_X - LINE_X) / DEPTH_M;
  const y = (heightM: number) => GROUND_Y - heightM * ky;
  const x = (tier: ProfileTier) =>
    LINE_X +
    (tier.setbackBasis === "street_axis"
      ? Math.max(0, tier.setbackM - STREET_HALF_WIDTH_M)
      : tier.setbackM) *
      kx;
  const rearX = variant.freePerimeter
    ? REAR_X - (top.heightM / 5) * kx * 0.5
    : REAR_X;

  // El contorno: sube por la línea, escalona hacia atrás y baja por el fondo.
  const points: string[] = [`${LINE_X},${GROUND_Y}`];
  variant.tiers.forEach((tier, index) => {
    const tierX = x(tier);
    if (index > 0) {
      const previous = variant.tiers[index - 1]!;
      if (variant.plane45 === "from_line_top") {
        // El plano a 45° desde el borde de la línea hasta la máxima, con la
        // escala vertical también en horizontal para que se vea a 45°.
        const rise = tier.heightM - previous.heightM;
        points.push(`${tierX + rise * ky},${y(tier.heightM)}`);
        return;
      }
      points.push(`${tierX},${y(previous.heightM)}`);
    }
    points.push(`${tierX},${y(tier.heightM)}`);
  });
  points.push(`${rearX},${y(top.heightM)}`, `${rearX},${GROUND_Y}`);

  const title = `Perfil ${pattern}${label === null ? "" : `, ${label.toLowerCase()}`}`;
  const description = variant.tiers
    .map(
      (tier, index) =>
        `${setbackLabel(tier, index > 0 && variant.plane45 === "from_line_top")}, hasta ${meters(tier.heightM)}${floorsLabel(tier.floors) === null ? "" : ` (${floorsLabel(tier.floors)})`}`,
    )
    .join("; ");
  const id = `profile-${pattern}-${label ?? "unica"}`.replace(/[^\w-]/gu, "-");

  return (
    <figure className="flex flex-col gap-2">
      {label === null ? null : (
        <figcaption className="text-xs font-medium text-muted-foreground">
          {label}
        </figcaption>
      )}
      <svg
        viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
        role="img"
        aria-labelledby={`${id}-title ${id}-desc`}
        className="h-auto w-full max-w-md text-foreground"
      >
        <title id={`${id}-title`}>{title}</title>
        <desc id={`${id}-desc`}>{description}</desc>

        {/* El terreno y la vereda. */}
        <line
          x1={8}
          x2={VIEW_W - 8}
          y1={GROUND_Y}
          y2={GROUND_Y}
          className="stroke-muted-foreground"
          strokeWidth={1}
        />
        <text
          x={10}
          y={GROUND_Y + 13}
          className="fill-muted-foreground text-[9px]"
        >
          calle
        </text>

        {/* El retiro de frente de una caja: el de la calle. */}
        {frontByStreet ? (
          <g>
            <rect
              x={LINE_X - 20}
              y={TOP_Y}
              width={20}
              height={GROUND_Y - TOP_Y}
              className="fill-muted"
            />
            <text
              x={LINE_X - 10}
              y={TOP_Y + 6}
              textAnchor="end"
              transform={`rotate(-90 ${LINE_X - 10} ${TOP_Y + 6})`}
              className="fill-muted-foreground text-[8px]"
            >
              retiro según la calle
            </text>
          </g>
        ) : null}

        {/* La línea de edificación. */}
        <line
          x1={LINE_X}
          x2={LINE_X}
          y1={TOP_Y - 6}
          y2={GROUND_Y}
          className="stroke-muted-foreground"
          strokeWidth={0.75}
          strokeDasharray="3 3"
        />

        {/* El volumen que admite. */}
        <polygon
          points={points.join(" ")}
          className="fill-primary/10 stroke-primary"
          strokeWidth={1.5}
          strokeLinejoin="round"
        />

        {/* El plano límite a 45° sobre las fachadas. */}
        {variant.plane45 === "over_facades" ? (
          <polyline
            points={(() => {
              const start = x(top);
              const half = (rearX - start) / 2;
              const rise = Math.min(half / ky, ceiling - top.heightM);
              return [
                `${start},${y(top.heightM)}`,
                `${start + rise * ky},${y(top.heightM + rise)}`,
                `${rearX - rise * ky},${y(top.heightM + rise)}`,
                `${rearX},${y(top.heightM)}`,
              ].join(" ");
            })()}
            className="fill-none stroke-primary"
            strokeWidth={1}
            strokeDasharray="4 3"
          />
        ) : null}

        {/* «No superable»: la altura máxima. */}
        <line
          x1={LINE_X}
          x2={REAR_X + 6}
          y1={y(top.heightM)}
          y2={y(top.heightM)}
          className="stroke-foreground"
          strokeWidth={0.5}
          strokeDasharray="1 2"
        />

        {/* Cada escalón con su altura y plantas, a la derecha. */}
        {variant.tiers.map((tier) => (
          <g key={`${tier.heightM}`}>
            <line
              x1={REAR_X + 4}
              x2={REAR_X + 10}
              y1={y(tier.heightM)}
              y2={y(tier.heightM)}
              className="stroke-muted-foreground"
              strokeWidth={0.75}
            />
            <text
              x={REAR_X + 13}
              y={y(tier.heightM) + 3}
              className="numeric fill-foreground text-[10px] font-medium"
            >
              {meters(tier.heightM)}
            </text>
            {floorsLabel(tier.floors) === null ? null : (
              <text
                x={REAR_X + 13}
                y={y(tier.heightM) + 14}
                className="numeric fill-muted-foreground text-[9px]"
              >
                {floorsLabel(tier.floors)}
              </text>
            )}
          </g>
        ))}

        <text
          x={LINE_X + 3}
          y={TOP_Y - 8}
          className="fill-muted-foreground text-[8px]"
        >
          línea de edificación
        </text>
      </svg>
      <ol className="flex flex-col gap-0.5 text-xs">
        {variant.tiers.map((tier, index) => (
          <li
            key={`${tier.heightM}`}
            className="flex flex-wrap justify-between gap-x-3"
          >
            <span className="text-muted-foreground">
              {frontByStreet
                ? "Caja"
                : setbackLabel(
                    tier,
                    index > 0 && variant.plane45 === "from_line_top",
                  )}
            </span>
            <span className="numeric font-medium">
              {meters(tier.heightM)}
              {floorsLabel(tier.floors) === null
                ? null
                : ` · ${floorsLabel(tier.floors)}`}
            </span>
          </li>
        ))}
        {variant.plane45 !== "none" ? (
          <li className="text-muted-foreground">
            {variant.plane45 === "from_line_top"
              ? "Plano a 45° desde el borde de la línea"
              : "Plano límite a 45° sobre las fachadas"}
          </li>
        ) : null}
        {variant.freePerimeter ? (
          <li className="text-muted-foreground">
            Perímetro libre: retiros de 1/5 de la altura
          </li>
        ) : null}
        {frontByStreet ? (
          <li className="text-muted-foreground">
            Retiro de frente según la calle (Art. 9°)
          </li>
        ) : null}
      </ol>
    </figure>
  );
}
