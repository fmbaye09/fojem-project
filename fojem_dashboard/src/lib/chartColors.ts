// Palette catégorielle Bokkoo pour les répartitions par statut ou catégorie
// (3 à 6 classes). Validée avec le validateur du skill dataviz :
//
//   node scripts/validate_palette.js \
//     "#4B47C6,#f47230,#00b894,#f2a600,#ee7fac,#008a17" --mode light
//
// -> PASS : bande de luminosité, plancher de chroma, séparation daltonisme
// (paire adjacente la plus faible ΔE 11,8) et vision normale (ΔE 20,5).
// Le contraste sur fond blanc est en WARN pour 4 teintes (orange, aqua,
// jaune, magenta) : c'est permis seulement parce que chaque graphique qui
// les utilise affiche une étiquette de valeur directe sur chaque barre
// (jamais la couleur seule). Pas de mode sombre dans le dashboard.
//
// Le premier créneau est l'indigo « graphique » de Bokkoo (CHART.series),
// les suivants sont les teintes de référence du skill.
export const CATEGORICAL_COLORS = [
  "#4B47C6", // 1 — indigo Bokkoo (graphiques)
  "#F47230", // 2 — orange
  "#00B894", // 3 — aqua
  "#F2A600", // 4 — jaune
  "#EE7FAC", // 5 — magenta
  "#008A17", // 6 — vert
] as const;

/**
 * Attribue une couleur à chaque entrée d'une liste de catégories fixes,
 * dans un ordre stable (jamais par rang/valeur) : la même clé de statut
 * obtient toujours la même couleur d'un rendu à l'autre, y compris quand
 * une catégorie a un compte de zéro ou est absente de la réponse API.
 */
export function colorForCategory(orderedKeys: readonly string[], key: string): string {
  const idx = orderedKeys.indexOf(key);
  return CATEGORICAL_COLORS[idx % CATEGORICAL_COLORS.length] ?? CATEGORICAL_COLORS[0];
}
