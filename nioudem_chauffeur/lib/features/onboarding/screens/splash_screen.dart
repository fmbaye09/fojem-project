import 'dart:async';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:go_router/go_router.dart';
import 'package:provider/provider.dart';
import '../../../core/theme/app_colors.dart';
import '../../../core/theme/app_text_styles.dart';
import '../../../core/utils/onboarding_flag.dart';
import '../../../core/widgets/animated_brand_logo.dart';
import '../../../core/widgets/glow.dart';
import '../../../providers/app_provider.dart';

/// Écran de démarrage animé : le trait écrit « bokkoo », la voiture se pose
/// au centre du dernier « o », la pastille « Pro » apparaît, puis vient le
/// slogan et la voiture tourne sur le rond-point le temps du chargement. À la fin de l'animation (et une fois la
/// session restaurée) : accueil si connecté, onboarding à la première
/// ouverture, sinon écran de bienvenue.
class SplashScreen extends StatefulWidget {
  const SplashScreen({super.key});

  @override
  State<SplashScreen> createState() => _SplashScreenState();
}

class _SplashScreenState extends State<SplashScreen> {
  /// Après l'intro, la voiture fait au moins ce temps de tour de
  /// chargement : le temps de lire le slogan.
  static const _minLoaderTime = Duration(milliseconds: 900);
  bool _animationDone = false;
  bool _navigated = false;
  Timer? _animationTimer;

  void _onIntroComplete() {
    _animationTimer = Timer(_minLoaderTime, () {
      if (!mounted) return;
      setState(() => _animationDone = true);
      _maybeContinue();
    });
  }

  @override
  void dispose() {
    _animationTimer?.cancel();
    super.dispose();
  }

  Future<void> _maybeContinue() async {
    final app = context.read<AppProvider>();
    if (_navigated || !_animationDone || app.isLoading || app.sessionUnavailable) return;
    _navigated = true;
    if (app.isLoggedIn) {
      context.go('/home');
      return;
    }
    final onboarded = await OnboardingFlag.isDone();
    if (!mounted) return;
    context.go(onboarded ? '/role-selection' : '/onboarding');
  }

  @override
  Widget build(BuildContext context) {
    final app = context.watch<AppProvider>();
    // La session peut finir de se restaurer après l'animation.
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (mounted) _maybeContinue();
    });

    return AnnotatedRegion<SystemUiOverlayStyle>(
      value: SystemUiOverlayStyle.light.copyWith(statusBarColor: Colors.transparent),
      child: Scaffold(
        body: DecoratedBox(
          decoration: const BoxDecoration(gradient: AppColors.splashGradient),
          child: SafeArea(
            child: SizedBox.expand(
              child: Stack(
                alignment: Alignment.center,
                children: [
                  Column(
                    mainAxisAlignment: MainAxisAlignment.center,
                    children: [
                      AnimatedBrandLogo(
                        loading: !app.sessionUnavailable,
                        onIntroComplete: _onIntroComplete,
                        width: 208,
                        // Nom de l'app chauffeur : « Bokkoo Pro », Pro en pastille citron.
                        semanticLabel: 'Bokkoo Pro',
                        badge: Container(
                          padding: const EdgeInsets.fromLTRB(10, 3, 10, 5),
                          decoration: BoxDecoration(
                            color: AppColors.citron,
                            borderRadius: BorderRadius.circular(9),
                          ),
                          child: Text(
                            'Pro',
                            style: AppTextStyles.title2.copyWith(color: AppColors.brand, height: 1.1),
                          ),
                        ),
                        caption: Text.rich(
                          const TextSpan(
                            text: 'Ensemble, c’est moins cher',
                            children: [TextSpan(text: '.', style: TextStyle(color: AppColors.citron))],
                          ),
                          textAlign: TextAlign.center,
                          style: AppTextStyles.title2.copyWith(
                            color: AppColors.papier,
                            fontSize: 20,
                            fontWeight: FontWeight.w600,
                          ),
                        ),
                      ),
                      if (app.sessionUnavailable) ...[
                        const SizedBox(height: 48),
                        _OfflineRetry(message: app.lastError, onRetry: app.retrySession),
                      ],
                    ],
                  ),
                  Positioned(
                    bottom: 32,
                    child: Text(
                      'ESPACE CHAUFFEUR',
                      style: AppTextStyles.label.copyWith(
                        color: AppColors.onPrimary.withValues(alpha: 0.7),
                        fontSize: 11,
                        letterSpacing: 3.3,
                      ),
                    ),
                  ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}

/// Serveur injoignable au démarrage : la session est conservée, il suffit
/// de réessayer.
class _OfflineRetry extends StatelessWidget {
  final String? message;
  final VoidCallback onRetry;

  const _OfflineRetry({this.message, required this.onRetry});

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.symmetric(horizontal: 32),
      child: GlassPanel(
        onBrand: true,
        child: Column(
          children: [
            const Icon(Icons.wifi_off_rounded, color: AppColors.onPrimary, size: 28),
            const SizedBox(height: 8),
            Text(
              message ?? 'Impossible de joindre le serveur. Vérifiez votre connexion.',
              textAlign: TextAlign.center,
              style: AppTextStyles.body.copyWith(color: AppColors.onPrimary),
            ),
            const SizedBox(height: 14),
            TextButton.icon(
              onPressed: onRetry,
              icon: const Icon(Icons.refresh_rounded, color: AppColors.onPrimary),
              label: Text('Réessayer',
                  style: AppTextStyles.bodySemibold.copyWith(color: AppColors.onPrimary)),
            ),
          ],
        ),
      ),
    );
  }
}
