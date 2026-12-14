import type { HTMLAttributes, KeyboardEvent, ReactNode, TdHTMLAttributes, ThHTMLAttributes } from "react";
import { cn } from "../../lib/utils";

/**
 * Tableau de liste Bokkoo : en-tête discret sur fond papier, lignes aérées,
 * défilement horizontal sur petit écran. Une ligne cliquable s'ouvre aussi
 * au clavier (Entrée ou Espace).
 */
export function Table({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <div className="overflow-x-auto">
      <table className={cn("w-full min-w-[640px] text-sm", className)}>{children}</table>
    </div>
  );
}

export function Th({ className, align, ...props }: ThHTMLAttributes<HTMLTableCellElement> & { align?: "left" | "right" }) {
  return (
    <th
      scope="col"
      className={cn(
        "px-5 py-2.5 text-xs font-medium text-ink-muted bg-bg/70 border-b border-line whitespace-nowrap",
        align === "right" ? "text-right" : "text-left",
        className,
      )}
      {...props}
    />
  );
}

export function Td({ className, align, ...props }: TdHTMLAttributes<HTMLTableCellElement> & { align?: "left" | "right" }) {
  return <td className={cn("px-5 py-3.5 align-middle", align === "right" && "text-right", className)} {...props} />;
}

export function Tr({ className, onClick, ...props }: HTMLAttributes<HTMLTableRowElement>) {
  const clickable = !!onClick;
  return (
    <tr
      className={cn(
        "border-b border-line last:border-0",
        clickable && "cursor-pointer transition-colors hover:bg-bg/70 focus-visible:bg-primary-surface/50 outline-none",
        className,
      )}
      onClick={onClick}
      tabIndex={clickable ? 0 : undefined}
      onKeyDown={
        clickable
          ? (e: KeyboardEvent<HTMLTableRowElement>) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                e.currentTarget.click();
              }
            }
          : undefined
      }
      {...props}
    />
  );
}
