import type { InputHTMLAttributes } from "react";
import { Search, X } from "lucide-react";
import { cn } from "../../lib/utils";

/** Champ de recherche avec loupe et bouton pour effacer. */
export function SearchInput({
  className,
  value,
  onClear,
  ...props
}: InputHTMLAttributes<HTMLInputElement> & { value: string; onClear?: () => void }) {
  return (
    <span className={cn("relative inline-flex w-full sm:w-72", className)}>
      <Search
        size={16}
        className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-muted"
        aria-hidden="true"
      />
      <input
        type="search"
        value={value}
        className={cn(
          "h-10 w-full pl-9 pr-9 rounded-sm border border-line bg-surface text-sm text-ink-primary outline-none transition-colors",
          "placeholder:text-ink-muted hover:border-line-strong focus:border-primary focus:ring-2 focus:ring-primary/15",
          "[&::-webkit-search-cancel-button]:appearance-none",
        )}
        {...props}
      />
      {value && onClear && (
        <button
          type="button"
          onClick={onClear}
          aria-label="Effacer la recherche"
          className="absolute right-1.5 top-1/2 -translate-y-1/2 w-7 h-7 rounded-full flex items-center justify-center text-ink-muted hover:bg-bg hover:text-ink-primary"
        >
          <X size={14} aria-hidden="true" />
        </button>
      )}
    </span>
  );
}
