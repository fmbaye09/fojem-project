import { useEffect, useId, useRef, type ReactNode } from "react";
import { X } from "lucide-react";
import { motion, AnimatePresence, useReducedMotion } from "framer-motion";

export function Modal({
  open,
  onClose,
  title,
  size = "md",
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  /** "lg" pour les contenus riches (ex. revue de documents avec aperçus). */
  size?: "md" | "lg";
  children: ReactNode;
}) {
  const titleId = useId();
  const reduce = useReducedMotion();
  const dialogRef = useRef<HTMLDivElement>(null);

  // Le focus entre dans la fenêtre à l'ouverture et revient à l'élément
  // d'origine (la ligne cliquée, le bouton) à la fermeture.
  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement as HTMLElement | null;
    dialogRef.current?.focus();
    return () => previous?.focus?.();
  }, [open]);

  // Échap ferme la fenêtre, comme partout ailleurs.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center px-4">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.15 }}
            className="absolute inset-0 bg-ink-primary/45"
            onClick={onClose}
          />
          <motion.div
            ref={dialogRef}
            tabIndex={-1}
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            initial={reduce ? { opacity: 0 } : { opacity: 0, y: 10, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={reduce ? { opacity: 0 } : { opacity: 0, y: 6, scale: 0.99 }}
            transition={{ duration: 0.16, ease: "easeOut" }}
            className={`relative bg-surface rounded-lg shadow-pop w-full outline-none ${
              size === "lg" ? "max-w-3xl" : "max-w-lg"
            } max-h-[88vh] overflow-y-auto`}
          >
            <div className="sticky top-0 z-10 bg-surface flex items-center justify-between gap-3 px-6 h-16 border-b border-line">
              <h2 id={titleId} className="text-base font-semibold text-ink-primary truncate">
                {title}
              </h2>
              <button
                type="button"
                onClick={onClose}
                aria-label="Fermer"
                className="w-9 h-9 -mr-2 rounded-sm flex items-center justify-center text-ink-muted hover:text-ink-primary hover:bg-bg transition-colors"
              >
                <X size={18} />
              </button>
            </div>
            <div className="p-6">{children}</div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
