import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

/// Cadre commun à tous les écrans, posé par `MaterialApp.builder` :
/// - barre d'état à icônes sombres, lisible sur les fonds clairs (les écrans
///   indigo posent la leur, en clair) ;
/// - taille du texte du téléphone suivie mais bornée, pour qu'une très
///   grande police ne casse pas les mises en page ;
/// - un appui en dehors d'un champ ferme le clavier.
class AppFrame extends StatelessWidget {
  final Widget child;

  const AppFrame({super.key, required this.child});

  static const overlayStyle = SystemUiOverlayStyle(
    statusBarColor: Colors.transparent,
    statusBarIconBrightness: Brightness.dark,
    statusBarBrightness: Brightness.light,
    systemNavigationBarColor: Colors.white,
    systemNavigationBarIconBrightness: Brightness.dark,
  );

  /// Pour les écrans à fond indigo.
  static const lightOverlayStyle = SystemUiOverlayStyle(
    statusBarColor: Colors.transparent,
    statusBarIconBrightness: Brightness.light,
    statusBarBrightness: Brightness.dark,
    systemNavigationBarColor: Colors.white,
    systemNavigationBarIconBrightness: Brightness.dark,
  );

  static const double minTextScale = 0.9;
  static const double maxTextScale = 1.3;

  @override
  Widget build(BuildContext context) {
    return AnnotatedRegion<SystemUiOverlayStyle>(
      value: overlayStyle,
      child: MediaQuery.withClampedTextScaling(
        minScaleFactor: minTextScale,
        maxScaleFactor: maxTextScale,
        child: GestureDetector(
          behavior: HitTestBehavior.translucent,
          onTap: () => FocusManager.instance.primaryFocus?.unfocus(),
          child: child,
        ),
      ),
    );
  }
}
