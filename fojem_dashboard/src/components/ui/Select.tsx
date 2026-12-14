import type { SelectHTMLAttributes } from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "../../lib/utils";

/** Liste déroulante native (clavier et lecteurs d'écran gratuits), avec un chevron à la marque. */
export function Select({ className, ...props }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <span className={cn("relative inline-flex", className?.includes("w-full") && "w-full")}>
      <select
        className={cn(
          "appearance-none h-10 pl-3.5 pr-9 rounded-sm border border-line bg-surface text-sm text-ink-primary outline-none transition-colors cursor-pointer",
          "hover:border-line-strong focus:border-primary focus:ring-2 focus:ring-primary/15",
          className,
        )}
        {...props}
      />
      <ChevronDown
        size={16}
        className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-ink-muted"
        aria-hidden="true"
      />
    </span>
  );
}
