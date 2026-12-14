import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { ChartTooltip } from "./ChartTooltip";
import { CHART } from "../../lib/theme";
import { longDay, shortDay, type DailyPoint } from "../../lib/series";

export type TimeseriesPoint = DailyPoint;

/**
 * Colonnes par jour, une seule série. Des comptes journaliers sont des
 * quantités discrètes : une colonne par jour se lit mieux qu'une courbe
 * lissée, et un jour à zéro reste visible comme tel. Trajets et montants ont
 * des échelles différentes : chacun son graphique, jamais deux axes Y. Axe Y
 * toujours ancré à 0.
 */
export function TimeseriesChart({
  data,
  color = CHART.series,
  name,
  valueFormatter,
  tooltipFormatter,
  height = 220,
}: {
  data: DailyPoint[];
  color?: string;
  name: string;
  /** Graduations de l'axe Y. */
  valueFormatter?: (v: number) => string;
  /** Valeur complète dans l'infobulle. */
  tooltipFormatter?: (v: number) => string;
  height?: number;
}) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={data} margin={{ top: 8, right: 4, left: 0, bottom: 0 }} barCategoryGap="22%">
        <CartesianGrid vertical={false} stroke={CHART.grid} />
        <XAxis
          dataKey="date"
          tickFormatter={shortDay}
          tick={{ fontSize: 12, fill: CHART.axis }}
          axisLine={{ stroke: CHART.grid }}
          tickLine={false}
          minTickGap={28}
        />
        <YAxis
          tick={{ fontSize: 12, fill: CHART.axis }}
          axisLine={false}
          tickLine={false}
          width={44}
          allowDecimals={false}
          domain={[0, "auto"]}
          tickFormatter={valueFormatter}
        />
        <Tooltip
          cursor={{ fill: "#E6E5F3", opacity: 0.6 }}
          content={<ChartTooltip labelFormatter={longDay} valueFormatter={tooltipFormatter ?? valueFormatter} />}
        />
        <Bar dataKey="value" name={name} fill={color} radius={[4, 4, 0, 0]} maxBarSize={22} isAnimationActive={false} />
      </BarChart>
    </ResponsiveContainer>
  );
}
