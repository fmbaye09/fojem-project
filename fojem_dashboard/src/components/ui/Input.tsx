import type { InputHTMLAttributes } from "react";
import { cn } from "../../lib/utils";

export function Input({ className, ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      className={cn(
        "h-10 px-3.5 rounded-sm border border-line bg-surface text-sm text-ink-primary outline-none transition-colors",
        "placeholder:text-ink-muted hover:border-line-strong focus:border-primary focus:ring-2 focus:ring-primary/15",
        "disabled:bg-bg disabled:text-ink-muted",
        className,
      )}
      {...props}
    />
  );
}
