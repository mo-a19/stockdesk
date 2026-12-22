"use client";

import { cn } from "cn";
import { useState } from "react";

export function ProductThumb({ name, src, className }: { name: string; src: string | null; className?: string }) {
  const [broken, setBroken] = useState<string | null>(null);
  const box = cn("size-10 shrink-0 rounded-md border bg-muted", className);
  if (src && src !== broken) {
    return (
      // Product pictures can come from any website, so they can't use next/image.
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={src}
        alt=""
        loading="lazy"
        referrerPolicy="no-referrer"
        onError={() => setBroken(src)}
        className={cn(box, "object-cover")}
      />
    );
  }
  return (
    <span aria-hidden="true" className={cn(box, "flex items-center justify-center font-semibold text-muted-foreground")}>
      {name[0]?.toUpperCase()}
    </span>
  );
}
