/**
 * Couleurs Bokkoo pour ce qui ne passe pas par Tailwind : marqueurs Leaflet
 * (HTML en chaîne), graphiques Recharts (props SVG). Mêmes valeurs que
 * tailwind.config.js.
 */
export const COLORS = {
  brand: "#27247F",
  brandDeep: "#1C1A5E",
  citron: "#C9F04B",
  papier: "#F6F6F1",
  brume: "#E6E5F3",
  surface: "#FFFFFF",
  ink: "#15142C",
  inkSecondary: "#4A4870",
  inkMuted: "#625F86",
  line: "#E4E3EC",
  success: "#12805C",
  danger: "#D92D20",
  warning: "#B54708",
} as const;

/**
 * Graphiques : série unique en indigo « graphique » (#4B47C6), un cran plus
 * clair que l'indigo du logo pour rester dans la bande de luminosité des
 * séries (validée avec le skill dataviz, voir chartColors.ts). Grille et
 * axes en retrait, texte en encre.
 */
export const CHART = {
  series: "#4B47C6",
  grid: COLORS.line,
  axis: COLORS.inkMuted,
  label: COLORS.ink,
  labelSecondary: COLORS.inkSecondary,
} as const;
