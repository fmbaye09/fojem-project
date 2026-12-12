import 'package:cached_network_image/cached_network_image.dart';
import 'package:flutter/material.dart';
import '../theme/app_colors.dart';
import '../theme/app_text_styles.dart';

/// Cadrage des photos de profil dans un cercle : un peu au-dessus du
/// centre, là où se trouve le visage sur un portrait ou un selfie, pour ne
/// pas couper le haut de la tête.
const Alignment kFaceAlignment = Alignment(0, -0.35);

/// Photo de profil ronde, au même rendu sur tous les écrans des deux applis.
///
/// La photo est mise en cache (pas de rechargement en revenant sur un écran
/// ou en faisant défiler une liste), décodée à la taille affichée (listes
/// fluides même avec des photos d'appareil photo) et apparaît en fondu ;
/// en attendant, ou sans photo, ou si elle ne se charge pas, on montre les
/// initiales sur une teinte douce déterminée par le nom, donc stable d'un
/// écran à l'autre.
class DriverAvatar extends StatelessWidget {
  final String name;
  final String? photoUrl;
  final bool isOnline;
  final double size;

  const DriverAvatar({
    super.key,
    required this.name,
    this.photoUrl,
    this.isOnline = false,
    this.size = 48,
  });

  // (fond, texte) — tons clairs tirés de la charte, jamais saturés.
  static const _palettes = [
    (Color(0xFFFDE6D2), Color(0xFF9A4A12)),
    (Color(0xFFE6E5F3), Color(0xFF27247F)),
    (Color(0xFFE2EEDF), Color(0xFF2D6A35)),
    (Color(0xFFEFE6DA), Color(0xFF6B4E2E)),
  ];

  @override
  Widget build(BuildContext context) {
    final circle = ProfilePhoto(
      name: name,
      photoUrl: photoUrl,
      size: size,
      placeholder: _Initials(name: name, size: size),
      background: _palette(name).$1,
    );
    if (!isOnline) return circle;

    final dot = size * 0.26;
    return SizedBox(
      width: size,
      height: size,
      child: Stack(
        children: [
          circle,
          Positioned(
            right: 0,
            bottom: 0,
            child: Container(
              width: dot,
              height: dot,
              decoration: BoxDecoration(
                color: AppColors.success,
                shape: BoxShape.circle,
                border: Border.all(color: AppColors.surface, width: 2),
              ),
            ),
          ),
        ],
      ),
    );
  }

  static (Color, Color) _palette(String name) {
    final code = name.codeUnits.fold<int>(0, (a, b) => a + b);
    return _palettes[code % _palettes.length];
  }
}

/// Cercle photo commun (avatars des listes, en-tête du profil) : photo en
/// cache, cadrée sur le visage, `placeholder` tant qu'elle n'est pas là.
class ProfilePhoto extends StatelessWidget {
  final String name;
  final String? photoUrl;
  final double size;
  final Widget placeholder;
  final Color? background;
  final Gradient? gradient;
  final List<BoxShadow>? shadow;

  const ProfilePhoto({
    super.key,
    required this.name,
    required this.photoUrl,
    required this.size,
    required this.placeholder,
    this.background,
    this.gradient,
    this.shadow,
  });

  @override
  Widget build(BuildContext context) {
    final url = photoUrl?.trim();
    final hasPhoto = url != null && url.isNotEmpty;
    // Décodée au double de la taille affichée : nette quel que soit le
    // format de la photo (portrait ou paysage), sans décoder une photo
    // d'appareil en pleine résolution pour un cercle de 40 points.
    final cacheWidth = (size * MediaQuery.devicePixelRatioOf(context) * 2).round();

    return Semantics(
      image: true,
      label: hasPhoto ? 'Photo de $name' : null,
      child: Container(
        width: size,
        height: size,
        decoration: BoxDecoration(
          color: background,
          gradient: gradient,
          shape: BoxShape.circle,
          boxShadow: shadow,
        ),
        clipBehavior: Clip.antiAlias,
        child: hasPhoto
            ? CachedNetworkImage(
                imageUrl: url,
                width: size,
                height: size,
                fit: BoxFit.cover,
                alignment: kFaceAlignment,
                memCacheWidth: cacheWidth,
                fadeInDuration: const Duration(milliseconds: 200),
                fadeOutDuration: Duration.zero,
                placeholder: (_, __) => placeholder,
                errorWidget: (_, __, ___) => placeholder,
              )
            : placeholder,
      ),
    );
  }
}

class _Initials extends StatelessWidget {
  final String name;
  final double size;

  const _Initials({required this.name, required this.size});

  @override
  Widget build(BuildContext context) {
    final (_, fg) = DriverAvatar._palette(name);
    return Center(
      child: Text(
        initialsOf(name),
        textScaler: TextScaler.noScaling,
        style: AppTextStyles.bodySemibold.copyWith(
          color: fg,
          fontSize: size * 0.36,
          fontWeight: FontWeight.w600,
          height: 1,
          letterSpacing: 0.3,
        ),
      ),
    );
  }
}

/// « Awa Ndiaye » → « AN », « Awa » → « A », vide → « ? ».
String initialsOf(String name) {
  final parts = name.trim().split(RegExp(r'\s+')).where((p) => p.isNotEmpty).toList();
  if (parts.isEmpty) return '?';
  if (parts.length == 1) return parts[0].characters.first.toUpperCase();
  return '${parts.first.characters.first}${parts.last.characters.first}'.toUpperCase();
}
