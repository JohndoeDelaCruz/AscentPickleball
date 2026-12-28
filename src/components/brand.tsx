import Link from "next/link";
import Image from "next/image";

export function Brand({
  light = false,
  compact = false,
  showName = false,
  sizes,
}: {
  light?: boolean;
  compact?: boolean;
  showName?: boolean;
  sizes?: string;
}) {
  return (
    <Link
      href="/"
      className={`brand ${light ? "brand-light" : ""}`}
      aria-label="Ascent Pickleball home"
    >
      <Image
        src="/ascent-logo.png"
        width={144}
        height={144}
        alt="Ascent Pickleball Courts"
        sizes={sizes ?? (light ? "144px" : compact ? "48px" : "(max-width: 850px) 58px, 68px")}
        loading={light ? "lazy" : "eager"}
        className="brand-image"
      />
      {showName && <span className="brand-wordmark"><span className="brand-name">Ascent Pickleball</span></span>}
    </Link>
  );
}
