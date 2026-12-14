import { cn } from "../../lib/utils";

export interface FilterChip<T extends string> {
  id: T;
  label: string;
  /** Nombre affiché à côté du libellé (masqué si absent). */
  count?: number | null;
}

/**
 * Filtre rapide à choix unique : remplace une liste déroulante quand il y a
 * peu d'options (tout est visible, un clic suffit).
 */
export function FilterChips<T extends string>({
  options,
  value,
  onChange,
  label,
  className,
}: {
  options: FilterChip<T>[];
  value: T;
  onChange: (id: T) => void;
  label: string;
  className?: string;
}) {
  return (
    <div role="group" aria-label={label} className={cn("flex flex-wrap items-center gap-1.5", className)}>
      {options.map((o) => {
        const active = o.id === value;
        return (
          <button
            key={o.id}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(o.id)}
            className={cn(
              "h-8 px-3 rounded-full text-[13px] font-medium border transition-colors whitespace-nowrap",
              active
                ? "bg-primary border-primary text-white"
                : "bg-surface border-line text-ink-secondary hover:border-line-strong hover:text-ink-primary",
            )}
          >
            {o.label}
            {o.count != null && <span className={cn("ml-1.5 tabular", active ? "text-white/75" : "text-ink-muted")}>{o.count}</span>}
          </button>
        );
      })}
    </div>
  );
}
