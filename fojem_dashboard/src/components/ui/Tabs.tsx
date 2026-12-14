import { cn } from "../../lib/utils";

export interface TabItem<T extends string> {
  id: T;
  label: string;
  /** Nombre d'éléments en attente dans l'onglet (masqué à 0). */
  badge?: number | null;
}

/** Onglets soulignés, avec compteur d'éléments en attente. */
export function Tabs<T extends string>({
  tabs,
  value,
  onChange,
  label,
}: {
  tabs: TabItem<T>[];
  value: T;
  onChange: (id: T) => void;
  label: string;
}) {
  return (
    <div role="tablist" aria-label={label} className="flex gap-1 overflow-x-auto overflow-y-hidden shadow-[inset_0_-1px_0_#E4E3EC]">
      {tabs.map((t) => {
        const active = value === t.id;
        return (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(t.id)}
            className={cn(
              "inline-flex items-center gap-2 px-3.5 h-11 text-sm font-medium border-b-2 whitespace-nowrap transition-colors",
              active
                ? "border-primary text-primary"
                : "border-transparent text-ink-secondary hover:text-ink-primary hover:border-line-strong",
            )}
          >
            {t.label}
            {t.badge !== undefined && t.badge !== null && t.badge > 0 && (
              <span
                className={cn(
                  "min-w-5 h-5 px-1.5 rounded-full text-xs font-semibold inline-flex items-center justify-center tabular",
                  active ? "bg-primary text-white" : "bg-primary-surface text-primary",
                )}
              >
                {t.badge}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
