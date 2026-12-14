import Image from "next/image";

/** Shared Flexi brand artwork, with transparent backgrounds and contrasting light/dark variants. */
export function FlexiBrandIcon({className = "size-10", variant = "purple"}: {className?: string; variant?: "purple" | "white"}) {
  return <Image src="/flexi_icon.svg" alt="Flexi" width={141} height={152} className={`shrink-0 object-contain ${variant === "white" ? "brightness-0 invert" : ""} ${className}`} />;
}
