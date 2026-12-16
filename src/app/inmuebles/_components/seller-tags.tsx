import { Badge } from "@/components/ui/badge";
import type { SellerTag } from "@/modules/real-estate/domain/listing-capture";

export const SELLER_TAG_LABELS: Readonly<Record<SellerTag, string>> = {
  owner_direct: "Dueño directo",
  urgent: "Urgente",
  swap: "Permuta",
};

/**
 * Lo que dice el vendedor (`listing-features-1.1.0`), apagado: son etiquetas
 * sin peso, no mueven el veredicto.
 */
export function SellerTagBadges({
  tags,
}: {
  readonly tags: readonly SellerTag[];
}) {
  return tags.map((tag) => (
    <li key={tag}>
      <Badge
        variant="outline"
        className="text-muted-foreground"
        title="Lo dice el aviso; no cambia el veredicto"
      >
        {SELLER_TAG_LABELS[tag]}
      </Badge>
    </li>
  ));
}
