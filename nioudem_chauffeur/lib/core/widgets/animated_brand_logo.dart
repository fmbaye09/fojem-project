import 'dart:async';
import 'dart:math' as math;
import 'package:flutter/material.dart';
import '../theme/app_colors.dart';
import 'fojem_logo.dart';

/// Logo Bokkoo animé du démarrage, en écho au logo animé « Rond-point » :
/// le trait écrit « bokkoo », puis la voiture (le point citron) tourne dans
/// le dernier « o », le rond-point, et se pose en son centre. Arrivent
/// ensuite [badge] (« Pro » chez les chauffeurs) et [caption] (le slogan).
/// Si le téléphone coupe les animations, tout s'affiche d'emblée.
class AnimatedBrandLogo extends StatefulWidget {
  /// Largeur du mot.
  final double width;
  final Color color;
  final Color dotColor;

  /// Ce que lit le lecteur d'écran pour le logo et son badge.
  final String semanticLabel;

  /// Pastille à droite du mot, centrée sur les « o ».
  final Widget? badge;

  /// Sous le logo, une fois la voiture arrivée.
  final Widget? caption;

  const AnimatedBrandLogo({
    super.key,
    this.width = 232,
    this.color = AppColors.papier,
    this.dotColor = AppColors.citron,
    this.semanticLabel = 'Bokkoo',
    this.badge,
    this.caption,
  });

  @override
  State<AnimatedBrandLogo> createState() => _AnimatedBrandLogoState();
}

class _AnimatedBrandLogoState extends State<AnimatedBrandLogo> with SingleTickerProviderStateMixin {
  late final AnimationController _c =
      AnimationController(vsync: this, duration: const Duration(milliseconds: 2100));
  bool _started = false;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (_started) return;
    _started = true;
    if (MediaQuery.maybeDisableAnimationsOf(context) ?? false) {
      _c.value = 1;
    } else {
      _c.forward();
    }
  }

  @override
  void dispose() {
    _c.dispose();
    super.dispose();
  }

  /// Avancement (0 → 1) de l'étape qui occupe [begin] → [end] de la frise.
  static double _step(double t, double begin, double end, [Curve curve = Curves.linear]) =>
      curve.transform(((t - begin) / (end - begin)).clamp(0.0, 1.0));

  @override
  Widget build(BuildContext context) {
    final w = widget.width;
    final s = w / BokkooMarks.bounds.width;
    return AnimatedBuilder(
      animation: _c,
      builder: (context, _) {
        final t = _c.value;
        // 0 → 1 s : le trait écrit le mot.
        final written = _step(t, 0, 0.48, Curves.easeInOutCubic);
        // 1 → 1,7 s : la voiture naît au bout du trait, tourne dans le
        // rond-point en se rapprochant du centre, puis s'y pose en rebondissant.
        final drive = _step(t, 0.48, 0.80, Curves.easeInOutCubic);
        final angle = math.pi - 1.5 * math.pi * drive;
        final radius = BokkooMarks.ringRadius * (1 - drive * drive);
        final dot = BokkooMarks.dotCentre + Offset(math.cos(angle), math.sin(angle)) * radius;
        final landing = math.sin(math.pi * _step(t, 0.80, 0.90));
        final dotScale = _step(t, 0.48, 0.54, Curves.easeOut) * (0.7 + 0.3 * drive) * (1 + 0.25 * landing);
        final badgeIn = _step(t, 0.80, 0.92, Curves.easeOutBack);
        final captionIn = _step(t, 0.84, 1, Curves.easeOutCubic);

        Widget mark = CustomPaint(
          size: Size(w, w * BokkooMarks.aspect),
          painter: BokkooWordmarkPainter(
            color: widget.color,
            dotColor: widget.dotColor,
            progress: written,
            dot: t >= 0.48 ? dot : null,
            dotScale: dotScale,
          ),
        );
        final badge = widget.badge;
        if (badge != null) {
          mark = Row(
            mainAxisSize: MainAxisSize.min,
            children: [
              mark,
              SizedBox(width: 14 * s),
              // Le centre des « o » est 12 unités sous celui du mot.
              Transform.translate(
                offset: Offset(0, 12 * s),
                child: Opacity(
                  opacity: badgeIn.clamp(0.0, 1.0),
                  child: Transform.scale(scale: 0.6 + 0.4 * badgeIn, child: badge),
                ),
              ),
            ],
          );
        }
        final caption = widget.caption;
        return Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Semantics(
              label: widget.semanticLabel,
              image: true,
              child: ExcludeSemantics(child: mark),
            ),
            if (caption != null) ...[
              const SizedBox(height: 28),
              Opacity(
                opacity: captionIn,
                child: Transform.translate(offset: Offset(0, 8 * (1 - captionIn)), child: caption),
              ),
            ],
          ],
        );
      },
    );
  }
}

/// Barre de chargement en verre qui se remplit de citron (`animate-load-bar`).
class GlassLoadBar extends StatefulWidget {
  final double width;
  final Duration duration;

  const GlassLoadBar({super.key, this.width = 208, this.duration = const Duration(milliseconds: 2400)});

  @override
  State<GlassLoadBar> createState() => _GlassLoadBarState();
}

class _GlassLoadBarState extends State<GlassLoadBar> with SingleTickerProviderStateMixin {
  late final AnimationController _c = AnimationController(vsync: this, duration: widget.duration);

  Timer? _start;

  @override
  void initState() {
    super.initState();
    _start = Timer(const Duration(milliseconds: 400), _c.forward);
  }

  @override
  void dispose() {
    _start?.cancel();
    _c.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return Container(
      width: widget.width,
      height: 5,
      decoration: BoxDecoration(
        color: AppColors.onPrimary.withValues(alpha: 0.18),
        borderRadius: BorderRadius.circular(3),
        border: Border.all(color: AppColors.onPrimary.withValues(alpha: 0.3), width: 0.5),
      ),
      alignment: Alignment.centerLeft,
      child: AnimatedBuilder(
        animation: _c,
        builder: (_, __) => FractionallySizedBox(
          widthFactor: Curves.easeInOut.transform(_c.value),
          child: Container(
            decoration: BoxDecoration(
              color: AppColors.citron,
              borderRadius: BorderRadius.circular(3),
            ),
          ),
        ),
      ),
    );
  }
}
