interface TooltipPayloadEntry {
  name?: string;
  value?: number;
  color?: string;
}

interface ChartTooltipProps {
  active?: boolean;
  payload?: TooltipPayloadEntry[];
  label?: string;
  /** Met en forme le libellé (ex. date ISO → « dim. 7 décembre »). */
  labelFormatter?: (label: string) => string;
  /** Met en forme la valeur (ex. montant en FCFA). */
  valueFormatter?: (value: number) => string;
}

/** Infobulle sobre partagée par tous les graphiques — texte en encre, jamais dans la couleur de série. */
export function ChartTooltip({ active, payload, label, labelFormatter, valueFormatter }: ChartTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  return (
    <div className="bg-surface border border-line rounded-sm shadow-pop px-3 py-2.5 text-[13px] min-w-[150px]">
      <div className="text-ink-muted mb-1.5">{label && labelFormatter ? labelFormatter(label) : label}</div>
      {payload.map((entry, i) => (
        <div key={entry.name ?? i} className="flex items-center gap-2">
          <span className="w-2 h-2 rounded-full shrink-0" style={{ background: entry.color }} aria-hidden="true" />
          <span className="text-ink-secondary">{entry.name}</span>
          <span className="text-ink-primary font-semibold ml-auto pl-3 tabular">
            {typeof entry.value === "number"
              ? valueFormatter
                ? valueFormatter(entry.value)
                : entry.value.toLocaleString("fr-FR")
              : entry.value}
          </span>
        </div>
      ))}
    </div>
  );
}
