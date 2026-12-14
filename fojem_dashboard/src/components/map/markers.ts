import L from "leaflet";
import { COLORS } from "../../lib/theme";

/**
 * Marqueurs Leaflet Bokkoo, partagés par la carte en direct, la fiche SOS et
 * le simulateur. Des pictogrammes SVG (jamais d'emoji : rendu différent
 * selon le système), aux couleurs de la marque. Leaflet attend du HTML en
 * chaîne : les couleurs viennent donc de lib/theme.ts, pas de Tailwind.
 */

// Tracés Lucide (licence ISC), 24 × 24, trait 2.
const CAR_PATH =
  '<path d="M19 17h2c.6 0 1-.4 1-1v-3c0-.9-.7-1.7-1.5-1.9C18.7 10.6 16 10 16 10s-1.3-1.4-2.2-2.3c-.5-.4-1.1-.7-1.8-.7H5c-.6 0-1.1.4-1.4.9l-1.4 2.9A3.7 3.7 0 0 0 2 12v4c0 .6.4 1 1 1h2"/><circle cx="7" cy="17" r="2"/><path d="M9 17h6"/><circle cx="17" cy="17" r="2"/>';
const FLAG_PATH =
  '<path d="M4 22V4a1 1 0 0 1 .4-.8A6 6 0 0 1 8 2c3 0 5 2 7.3 2a6 6 0 0 0 3.6-1.2 1 1 0 0 1 1.6.8v10.4a1 1 0 0 1-.4.8A6 6 0 0 1 16.4 16c-3 0-5-2-7.3-2A6 6 0 0 0 4 15.5"/>';
const USER_PATH = '<circle cx="12" cy="8" r="4"/><path d="M5 21a7 7 0 0 1 14 0"/>';

function glyph(paths: string, color: string, size: number): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths}</svg>`;
}

function disc({
  size,
  bg,
  border = COLORS.surface,
  borderWidth = 2.5,
  inner = "",
  ring,
  className = "",
}: {
  size: number;
  bg: string;
  border?: string;
  borderWidth?: number;
  inner?: string;
  ring?: string;
  className?: string;
}): L.DivIcon {
  const html = `<div class="${className}" style="
    width:${size}px;height:${size}px;border-radius:9999px;box-sizing:border-box;
    display:flex;align-items:center;justify-content:center;
    background:${bg};border:${borderWidth}px solid ${border};
    box-shadow:0 2px 6px rgba(21,20,44,.28)${ring ? `,0 0 0 5px ${ring}` : ""};
    font:700 10px/1 Outfit,system-ui,sans-serif;color:#fff;letter-spacing:.02em;
  ">${inner}</div>`;
  return L.divIcon({ className: "", html, iconSize: [size, size], iconAnchor: [size / 2, size / 2] });
}

/** Voiture en route : disque indigo, voiture citron (le point du logo). */
export function carMarker(selected = false): L.DivIcon {
  return disc({
    size: selected ? 38 : 32,
    bg: COLORS.brand,
    inner: glyph(CAR_PATH, COLORS.citron, selected ? 20 : 17),
    ring: selected ? "rgba(39,36,127,.22)" : undefined,
  });
}

/** Trajet pas encore parti : point de départ, anneau indigo sur blanc. */
export function departureMarker(selected = false): L.DivIcon {
  return disc({
    size: selected ? 22 : 18,
    bg: COLORS.surface,
    border: COLORS.brand,
    borderWidth: selected ? 6 : 5,
    ring: selected ? "rgba(39,36,127,.18)" : undefined,
  });
}

/** Arrivée : petit drapeau encre. */
export function arrivalMarker(): L.DivIcon {
  return disc({ size: 24, bg: COLORS.ink, borderWidth: 2, inner: glyph(FLAG_PATH, COLORS.surface, 12) });
}

/** Alerte SOS : disque rouge « SOS », halo qui pulse (sauf mouvement réduit). */
export function sosMarker(): L.DivIcon {
  return disc({ size: 36, bg: COLORS.danger, inner: "SOS", ring: "rgba(217,45,32,.25)", className: "bk-sos-marker" });
}

/** Personne (passager ou chauffeur) sur la fiche SOS ou le simulateur. */
export function personMarker(color: string = COLORS.brand): L.DivIcon {
  return disc({ size: 26, bg: color, borderWidth: 2, inner: glyph(USER_PATH, COLORS.surface, 13) });
}

/** Point simple coloré (arrêt, point de passage). */
export function dotMarker(color: string, size = 14): L.DivIcon {
  return disc({ size, bg: color, borderWidth: 2.5 });
}

/** Couleurs des tracés. */
export const ROUTE = {
  live: COLORS.brand,
  planned: "#5E5BA8",
  sos: COLORS.danger,
} as const;
