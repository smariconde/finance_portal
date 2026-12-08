"use client";

import { ImageOff } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { cn } from "@/lib/utils";

/**
 * La foto de portada de un aviso (`F13-18`, ADR 0089): se guarda sólo su URL y
 * la baja el navegador del portal que la publica, sin decirle desde dónde se
 * mira. Nunca por `next/image`, que la pediría y la guardaría el servidor.
 * Es decorativa: la dirección va siempre al lado.
 */
export function ListingPhoto({
  url,
  className,
}: {
  readonly url: string | null;
  readonly className?: string;
}) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const image = useRef<HTMLImageElement>(null);

  // Un error que llegó antes de hidratar no dispara `onError`.
  useEffect(() => {
    const node = image.current;
    if (node?.complete && node.naturalWidth === 0) setFailedUrl(url);
  }, [url]);

  return (
    <span
      aria-hidden="true"
      className={cn(
        "flex shrink-0 items-center justify-center overflow-hidden bg-muted text-muted-foreground/60",
        className,
      )}
    >
      {url !== null && failedUrl !== url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          ref={image}
          src={url}
          alt=""
          width={360}
          height={200}
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => setFailedUrl(url)}
          className="size-full object-cover"
        />
      ) : (
        <ImageOff className="size-5" />
      )}
    </span>
  );
}
