/** Libellés français des rôles d'administration (clé = `admin_roles.name`). */
export const ROLE_LABELS: Record<string, string> = {
  super_admin: "Super administrateur",
  support: "Support",
  finance: "Finance",
};

export function roleLabel(name: string | null | undefined): string {
  if (!name) return "—";
  return ROLE_LABELS[name] ?? name;
}

/** Initiales d'un nom (« Awa Ndiaye » → « AN »). */
export function initialsOf(name: string | null | undefined): string {
  const parts = (name ?? "").trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  const first = parts[0][0] ?? "";
  const last = parts.length > 1 ? parts[parts.length - 1][0] ?? "" : "";
  return (first + last).toUpperCase();
}

/**
 * Types de transaction, vus côté plateforme (clé = `transactions.type`).
 * Le crédit des chauffeurs (recharge, commission réservée puis prélevée ou
 * rendue, bonus) est décrit dans le plan « commission sur crédit prépayé ».
 */
export const TRANSACTION_TYPE_LABELS: Record<string, string> = {
  commission: "Commission prélevée",
  commission_hold: "Commission réservée",
  commission_release: "Commission rendue",
  recharge: "Recharge de crédit",
  bonus: "Bonus de bienvenue",
  bonus_expiry: "Bonus expiré",
  payout: "Retrait chauffeur",
  refund: "Retrait rendu",
  adjustment: "Ajustement",
  referral_bonus: "Bonus de parrainage",
  payment: "Ancien gain de course",
};

export function txTypeLabel(type: string): string {
  return TRANSACTION_TYPE_LABELS[type] ?? type;
}

export const PAYMENT_METHOD_LABELS: Record<string, string> = {
  wallet: "Crédit Bokkoo",
  wave: "Wave",
  orange_money: "Orange Money",
  free_money: "Free Money",
  cash: "Espèces",
  card: "Carte",
};

export const TX_STATUS_LABELS: Record<string, string> = {
  completed: "Réussie",
  pending: "En attente",
  failed: "Échouée",
};

export const PAYOUT_STATUS_LABELS: Record<string, string> = {
  pending: "À payer",
  processed: "Payé",
  rejected: "Refusé",
};
