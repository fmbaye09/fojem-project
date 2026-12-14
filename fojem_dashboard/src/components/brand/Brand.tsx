import { cn } from "../../lib/utils";

/** Icône de l'appli : le « b » du logo, tête papier et point citron, sur l'indigo. */
export function BrandMark({ size = 32, className }: { size?: number; className?: string }) {
  return (
    <svg
      viewBox="0 0 64 64"
      width={size}
      height={size}
      className={cn("shrink-0", className)}
      aria-hidden="true"
    >
      <rect width="64" height="64" rx="14" fill="#27247F" />
      <circle cx="23.4" cy="18.4" r="5.3" fill="#F6F6F1" />
      <path d="M23.4 20v17.7" stroke="#F6F6F1" strokeWidth="5.6" strokeLinecap="round" />
      <circle cx="33.5" cy="37.7" r="10.3" fill="none" stroke="#F6F6F1" strokeWidth="5.6" />
      <circle cx="33.5" cy="37.7" r="4.1" fill="#C9F04B" />
    </svg>
  );
}

/**
 * Logo « bokkoo » tracé d'un seul trait, point citron dans le dernier « o ».
 * `tone="light"` pour un fond indigo (trait papier), `"dark"` pour un fond
 * clair (trait indigo ; le point citron reste réservé au fond sombre, il
 * devient indigo sur fond clair).
 */
export function Wordmark({
  height = 24,
  tone = "light",
  className,
}: {
  height?: number;
  tone?: "light" | "dark";
  className?: string;
}) {
  const stroke = tone === "light" ? "#F6F6F1" : "#27247F";
  const dot = tone === "light" ? "#C9F04B" : "#27247F";
  return (
    <svg
      viewBox="0 2 318 72"
      height={height}
      width={(height * 318) / 72}
      role="img"
      aria-label="Bokkoo"
      className={cn("shrink-0", className)}
    >
      <path
        d="M4 12A6 6 0 0 0 16 12A6 6 0 0 0 4 12M10 19L10 50A20 20 0 0 0 50 50A20 20 0 0 0 10 50M70 50A20 20 0 0 0 110 50A20 20 0 0 0 70 50M130 6L130 70M150 30L130 52L152 70M172 6L172 70M192 30L172 52L194 70M214 50A20 20 0 0 0 254 50A20 20 0 0 0 214 50M274 50A20 20 0 0 0 314 50A20 20 0 0 0 274 50"
        fill="none"
        stroke={stroke}
        strokeWidth="8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="294" cy="50" r="8" fill={dot} />
    </svg>
  );
}
