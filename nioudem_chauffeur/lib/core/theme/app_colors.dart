import 'package:flutter/material.dart';

/// Palette Bokkoo Pro (app chauffeur) : la même identité « Le Trait » que
/// l'app voyageur, officielle depuis le 11 décembre 2026. L'indigo du logo
/// pour ce qu'on doit toucher (bouton principal, élément choisi, repères),
/// le citron du point (la voiture) seulement sur l'indigo, une encre indigo
/// très sombre pour le texte, des cartes blanches sur un fond papier. Seule
/// l'icône change : tuile citron et « b » indigo.
///
/// Les noms historiques (primary, surface, textPrimary…) sont conservés :
/// tous les écrans basculent sur la nouvelle palette sans changer d'API.
class AppColors {
  AppColors._();

  // ── Marque ──────────────────────────────────────────────────────────────

  /// Indigo du logo : bouton principal, élément choisi, repère d'arrivée.
  static const Color brand = Color(0xFF27247F);

  /// Citron du point du logo. Jamais sur fond clair (1,2:1 sur blanc) :
  /// seulement sur [brand] ou un fond sombre.
  static const Color citron = Color(0xFFC9F04B);

  /// Papier : fond des écrans, trait du logo sur l'indigo.
  static const Color papier = Color(0xFFF6F6F1);

  /// Texte et icônes posés sur [brand] : le citron (9,7:1).
  static const Color onBrand = citron;

  /// Indigo très pâle (« brume ») : élément choisi, pastille de marque.
  static const Color brandSurface = Color(0xFFE6E5F3);

  /// Indigo en texte sur fond clair (12,8:1 sur blanc).
  static const Color brandText = brand;

  /// Encre : texte principal, icônes, boutons sombres.
  static const Color ink = Color(0xFF15142C);

  // ── Rôles historiques ───────────────────────────────────────────────────

  /// Couleur interactive des icônes, liens, contours actifs et éléments
  /// choisis : l'indigo du logo. Le texte reste à l'encre.
  static const Color primary = brand;

  /// Indigo appuyé (bouton pressé, en-tête sombre).
  static const Color primaryGlow = Color(0xFF1C1A5E);
  static const Color primaryLight = Color(0xFF5E5BA8);
  static const Color primarySurface = brandSurface;
  static const Color onPrimary = Colors.white;

  /// Accent de marque sur fond clair (étoiles, repères, pastilles) : l'indigo.
  static const Color accent = brand;
  static const Color accentLight = brandSurface;

  /// Décompte urgent (départ imminent) : orange brûlé, lisible sur fond
  /// clair (5,2:1), entre l'ambre « bientôt » et le rouge « en retard ».
  static const Color urgent = Color(0xFFC2410C);
  static const Color urgentSurface = Color(0xFFFFEFE4);

  static const Color danger = Color(0xFFD92D20);
  static const Color dangerSurface = Color(0xFFFEECEB);
  static const Color success = Color(0xFF12805C);
  static const Color successSurface = Color(0xFFE6F6EF);
  static const Color amber = Color(0xFFB54708);
  static const Color amberSurface = Color(0xFFFFF4E5);

  /// Fond des écrans (papier) et des cartes (blanc).
  static const Color background = papier;
  static const Color surface = Color(0xFFFFFFFF);

  static const Color textPrimary = ink;
  static const Color textSecondary = Color(0xFF4A4870);

  /// Texte discret : 5,5:1 sur le papier, 4,7:1 sur la brume.
  static const Color textMuted = Color(0xFF625F86);

  /// Onglets inactifs de la barre du bas.
  static const Color navInactive = textMuted;

  /// Pastille « places disponibles » et badge « vérifié ».
  static const Color seatBadge = success;

  static const Color border = Color(0xFFE1E0EC);
  static const Color borderStrong = Color(0xFFC7C5DB);

  /// Remplissage des champs et des boutons secondaires.
  static const Color muted = Color(0xFFEFEEF5);

  static const Color shimmerBase = Color(0xFFE6E5EF);
  static const Color shimmerHighlight = Color(0xFFF5F5FA);

  // ── Dégradés (désormais unis) ───────────────────────────────────────────
  // Les écrans qui posaient du blanc sur ces dégradés gardent leur contraste.

  static const LinearGradient brandGradient = LinearGradient(colors: [brand, brand]);

  /// Écran de démarrage : indigo du logo, trait papier, point citron.
  static const LinearGradient splashGradient = LinearGradient(colors: [brand, brand]);
  static const LinearGradient sunriseGradient = LinearGradient(colors: [surface, surface]);

  // ── Ombres ──────────────────────────────────────────────────────────────

  static const Color neuLight = Color(0x00FFFFFF);
  static const Color neuDark = Color(0x1415142C);

  /// Carte posée sur le fond : ombre douce, à peine visible.
  static const List<BoxShadow> neuShadow = [
    BoxShadow(color: Color(0x0F15142C), offset: Offset(0, 2), blurRadius: 8),
  ];

  static const List<BoxShadow> neuShadowSm = [
    BoxShadow(color: Color(0x0D15142C), offset: Offset(0, 1), blurRadius: 3),
  ];

  /// Élément flottant au-dessus de la carte (feuille, boutons ronds).
  static const List<BoxShadow> floatingShadow = [
    BoxShadow(color: Color(0x2415142C), offset: Offset(0, 6), blurRadius: 20),
  ];

  static const List<BoxShadow> glowShadow = [];

  // ── Identité de l'app ───────────────────────────────────────────────────
  // Jetons qui distinguent l'app voyageur de l'app chauffeur ; les widgets
  // partagés ne lisent que ceux-ci.

  /// Ancien fond des en-têtes : les en-têtes sont désormais blancs.
  static const LinearGradient headerGradient = LinearGradient(colors: [surface, surface]);

  /// Bouton d'action principal : indigo plein, texte citron.
  static const LinearGradient ctaGradient = LinearGradient(colors: [brand, brand]);
  static const List<BoxShadow> ctaShadow = [];

  /// Onglet actif de la barre du bas.
  static const Color navActive = brand;

  /// Icône de l'app chauffeur, le « b » du logo en négatif de l'app
  /// voyageur : tuile citron, lettre et point (la voiture) indigo.
  static const Color iconTile = citron;
  static const Color iconGlyph = brand;
  static const Color iconDot = brand;

  // ── Décorations ─────────────────────────────────────────────────────────

  static const BoxDecoration cardDecoration = BoxDecoration(
    color: surface,
    borderRadius: BorderRadius.all(Radius.circular(16)),
    border: Border.fromBorderSide(BorderSide(color: border)),
  );

  /// Carte principale des listes.
  static const BoxDecoration softCardDecoration = BoxDecoration(
    color: surface,
    borderRadius: BorderRadius.all(Radius.circular(20)),
    border: Border.fromBorderSide(BorderSide(color: border)),
  );

  static const BoxDecoration modalDecoration = BoxDecoration(
    color: surface,
    borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
    boxShadow: [
      BoxShadow(color: Color(0x1F15142C), blurRadius: 24, offset: Offset(0, -4)),
    ],
  );
}
