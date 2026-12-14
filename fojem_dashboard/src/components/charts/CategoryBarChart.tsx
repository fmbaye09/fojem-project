import { Bar, BarChart, Cell, LabelList, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { CHART } from "../../lib/theme";
import { ChartTooltip } from "./ChartTooltip";

export interface CategoryDatum {
  key: string;
  label: string;
  value: number;
  color: string;
}

/**
 * Barres horizontales pour une répartition par catégorie (statut, méthode,
 * type...) — préférées au camembert : comparer des longueurs est plus
 * honnête que comparer des angles, et les noms de statut sont longs.
 * Étiquette de valeur directe sur chaque barre (obligatoire : 4 des 6
 * couleurs de la palette catégorielle sont sous 3:1 de contraste sur fond
 * blanc — voir chartColors.ts — donc jamais la couleur seule).
 */
export function CategoryBarChart({ data }: { data: CategoryDatum[] }) {
  const height = Math.max(data.length * 38 + 8, 60);
  // Largeur des libellés selon le plus long : pas de vide à gauche des
  // barres quand les noms sont courts (« Ouverts »), pas de coupure quand
  // ils sont longs.
  const longest = data.reduce((n, d) => Math.max(n, d.label.length), 0);
  const labelWidth = Math.min(170, Math.max(56, Math.round(longest * 7.4) + 14));
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={data} layout="vertical" margin={{ top: 4, right: 44, left: 4, bottom: 4 }} barCategoryGap={10}>
        <XAxis type="number" hide domain={[0, "dataMax"]} />
        <YAxis
          type="category"
          dataKey="label"
          width={labelWidth}
          tickLine={false}
          axisLine={false}
          tick={{ fontSize: 13, fill: CHART.labelSecondary }}
        />
        <Tooltip cursor={{ fill: "#E6E5F3", opacity: 0.5 }} content={<ChartTooltip />} />
        <Bar dataKey="value" name="Nombre" radius={[0, 4, 4, 0]} maxBarSize={20} isAnimationActive={false}>
          {data.map((d) => (
            <Cell key={d.key} fill={d.color} />
          ))}
          <LabelList
            dataKey="value"
            position="right"
            formatter={(v: unknown) => (typeof v === "number" ? v.toLocaleString("fr-FR") : String(v ?? ""))}
            style={{ fontSize: 13, fill: CHART.label, fontWeight: 600 }}
          />
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}
