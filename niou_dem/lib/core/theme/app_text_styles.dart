import 'package:flutter/material.dart';
import 'package:google_fonts/google_fonts.dart';
import 'app_colors.dart';

/// Typographie : une seule famille, Outfit, la police de l'identité Bokkoo,
/// géométrique et ronde comme le trait du logo, lisible en petite taille. La
/// hiérarchie vient de la taille et de la graisse, pas de polices différentes.
class AppTextStyles {
  AppTextStyles._();

  static TextStyle _outfit(double size, FontWeight weight, {Color? color, double? height, double? spacing}) =>
      GoogleFonts.outfit(
        fontSize: size,
        fontWeight: weight,
        color: color ?? AppColors.textPrimary,
        height: height,
        letterSpacing: spacing,
      );

  /// Grand titre d'écran (« Où allez-vous ? »).
  static TextStyle get display => _outfit(28, FontWeight.w800, height: 1.15, spacing: -0.6);

  static TextStyle get title1 => _outfit(22, FontWeight.w700, height: 1.25, spacing: -0.4);

  static TextStyle get title2 => _outfit(18, FontWeight.w700, height: 1.3, spacing: -0.2);

  static TextStyle get bodyLarge => _outfit(16, FontWeight.w400, height: 1.5);

  static TextStyle get bodyLargeSemibold => _outfit(16, FontWeight.w600, height: 1.4);

  static TextStyle get body => _outfit(14, FontWeight.w400, height: 1.45);

  static TextStyle get bodySemibold => _outfit(14, FontWeight.w600, height: 1.45);

  static TextStyle get caption => _outfit(12, FontWeight.w500, color: AppColors.textSecondary, height: 1.4);

  static TextStyle get label => _outfit(12, FontWeight.w600, height: 1.4, spacing: 0.2);

  static TextStyle get buttonLarge => _outfit(16, FontWeight.w700, height: 1.2);

  static TextStyle get buttonSmall => _outfit(14, FontWeight.w600, height: 1.2);

  /// Prix : bleu nuit et gras, comme le reste des chiffres importants.
  static TextStyle get price => _outfit(18, FontWeight.w800, height: 1.2, spacing: -0.3);

  static TextStyle get priceLarge => _outfit(24, FontWeight.w800, height: 1.2, spacing: -0.5);
}
