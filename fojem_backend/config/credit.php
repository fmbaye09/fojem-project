<?php

return [
    /*
    |--------------------------------------------------------------------------
    | Crédit prépayé des chauffeurs
    |--------------------------------------------------------------------------
    |
    | Les passagers paient le chauffeur en espèces ; Bokkoo prélève sa
    | commission sur un crédit que le chauffeur recharge (voir WalletService
    | et CommissionCalculator). Le taux, le plancher et le plafond sont des
    | réglages du dashboard (platform_settings), par zone.
    |
    */

    // Offert à la validation du dossier chauffeur, non retirable, utilisé en premier.
    'welcome_bonus' => (int) env('CREDIT_WELCOME_BONUS', 5000),
    'welcome_bonus_months' => 1,
    // Le chauffeur est prévenu quelques jours avant la fin de son bonus.
    'bonus_reminder_days' => 3,

    // Sous ce seuil, le chauffeur est invité à recharger.
    'low_threshold' => 1000,

    // Commission arrondie à ce pas (FCFA).
    'rounding' => 25,

    'min_recharge' => 2000,
    'min_payout' => 2000,
    // Un retrait au plus sur cette période.
    'payout_interval_days' => 7,
];
