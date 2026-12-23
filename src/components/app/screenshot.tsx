import { cn } from "cn";
import Image, { type StaticImageData } from "next/image";

/**
 * A picture of the app that follows the light or dark setting.
 * Both load lazily, so the browser only downloads the one it shows.
 */
export function Screenshot({
  light,
  dark,
  alt,
  sizes,
  zoom,
  className,
}: {
  light: StaticImageData;
  dark: StaticImageData;
  alt: string;
  sizes: string;
  /** On phones, show the left part larger instead of the whole picture very small. */
  zoom?: boolean;
  className?: string;
}) {
  const shared = { sizes, placeholder: "blur" as const };
  const size = cn("h-auto w-full", zoom && "max-sm:w-[145%] max-sm:max-w-none");
  return (
    <div className={cn("overflow-hidden rounded-xl border bg-background", className)}>
      <Image {...shared} alt={alt} src={light} className={cn(size, "dark:hidden")} />
      <Image {...shared} alt={alt} src={dark} className={cn(size, "hidden dark:block")} />
    </div>
  );
}
