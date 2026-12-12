import 'dart:math' as math;
import 'package:flutter/material.dart';
import 'package:flutter/scheduler.dart';
import '../theme/app_colors.dart';
import 'fojem_logo.dart';

/// Logo Bokkoo animé du démarrage, en écho au logo animé « Rond-point » :
/// le trait écrit « bokkoo », puis la voiture (le point citron) tourne dans
/// le dernier « o », le rond-point, et se pose en son centre. Arrivent
/// ensuite [badge] (« Pro » chez les chauffeurs) et [caption] (le slogan).
///
/// Tant que [loading] est vrai après cette intro, le logo sert de
/// chargement : la voiture repart sur l'anneau du rond-point et en fait le
/// tour, une traînée citron derrière elle, puis revient se poser au centre
/// quand [loading] repasse à faux.
///
/// Si le téléphone coupe les animations, tout s'affiche d'emblée et il n'y
/// a pas de tour de chargement.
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

  /// Chargement en cours : la voiture tourne sur le rond-point.
  final bool loading;

  /// Appelé une fois l'intro jouée (logo écrit, slogan affiché).
  final VoidCallback? onIntroComplete;

  const AnimatedBrandLogo({
    super.key,
    this.width = 232,
    this.color = AppColors.papier,
    this.dotColor = AppColors.citron,
    this.semanticLabel = 'Bokkoo',
    this.badge,
    this.caption,
    this.loading = false,
    this.onIntroComplete,
  });

  @override
  State<AnimatedBrandLogo> createState() => _AnimatedBrandLogoState();
}

class _AnimatedBrandLogoState extends State<AnimatedBrandLogo> with TickerProviderStateMixin {
  static const _introMicros = 2100 * 1000;

  /// Plus grand pas de temps compté par image. Au démarrage, le premier
  /// dessin peut geler l'appli une seconde : l'intro ralentit alors au lieu
  /// de sauter tout le début de l'écriture.
  static const _maxStepMicros = 34 * 1000;

  late final Ticker _introTicker = createTicker(_onIntroTick);
  Duration _lastTick = Duration.zero;
  double _t = 0;
  bool _started = false;
  bool _introDone = false;
  bool _reduceMotion = false;

  /// Un tour de rond-point.
  late final AnimationController _lap =
      AnimationController(vsync: this, duration: const Duration(milliseconds: 1150));

  /// La voiture quitte le centre pour l'anneau (0 → 1) ou y revient.
  late final AnimationController _engage =
      AnimationController(vsync: this, duration: const Duration(milliseconds: 450))
        ..addStatusListener((status) {
          if (status == AnimationStatus.dismissed) _lap.stop();
        });

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (_started) return;
    _started = true;
    _reduceMotion = MediaQuery.maybeDisableAnimationsOf(context) ?? false;
    if (_reduceMotion) {
      _t = 1;
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (mounted) _finishIntro();
      });
    } else {
      _introTicker.start();
    }
  }

  @override
  void didUpdateWidget(AnimatedBrandLogo old) {
    super.didUpdateWidget(old);
    if (old.loading != widget.loading) _syncLoader();
  }

  @override
  void dispose() {
    _introTicker.dispose();
    _lap.dispose();
    _engage.dispose();
    super.dispose();
  }

  void _onIntroTick(Duration elapsed) {
    final step = math.min((elapsed - _lastTick).inMicroseconds, _maxStepMicros);
    _lastTick = elapsed;
    setState(() => _t = math.min(1, _t + step / _introMicros));
    if (_t >= 1) {
      _introTicker.stop();
      _finishIntro();
    }
  }

  void _finishIntro() {
    if (_introDone) return;
    _introDone = true;
    _syncLoader();
    widget.onIntroComplete?.call();
  }

  void _syncLoader() {
    if (_introDone && widget.loading && !_reduceMotion) {
      if (!_lap.isAnimating) _lap.repeat();
      _engage.forward();
    } else {
      _engage.reverse();
    }
  }

  /// Avancement (0 → 1) de l'étape qui occupe [begin] → [end] de la frise.
  static double _step(double t, double begin, double end, [Curve curve = Curves.linear]) =>
      curve.transform(((t - begin) / (end - begin)).clamp(0.0, 1.0));

  @override
  Widget build(BuildContext context) {
    final w = widget.width;
    final s = w / BokkooMarks.bounds.width;
    return AnimatedBuilder(
      animation: Listenable.merge([_lap, _engage]),
      builder: (context, _) {
        final t = _t;
        // 0 → 1 s : le trait écrit le mot.
        final written = _step(t, 0, 0.48, Curves.easeInOutCubic);
        // 1 → 1,7 s : la voiture naît au bout du trait, tourne dans le
        // rond-point en se rapprochant du centre, puis s'y pose en rebondissant.
        final drive = _step(t, 0.48, 0.80, Curves.easeInOutCubic);
        final angle = math.pi - 1.5 * math.pi * drive;
        final radius = BokkooMarks.ringRadius * (1 - drive * drive);
        var dot = BokkooMarks.dotCentre + Offset(math.cos(angle), math.sin(angle)) * radius;
        final landing = math.sin(math.pi * _step(t, 0.80, 0.90));
        var dotScale = _step(t, 0.48, 0.54, Curves.easeOut) * (0.7 + 0.3 * drive) * (1 + 0.25 * landing);
        final badgeIn = _step(t, 0.80, 0.92, Curves.easeOutBack);
        final captionIn = _step(t, 0.84, 1, Curves.easeOutCubic);

        // Chargement : la voiture roule sur l'anneau, dans le sens des
        // rond-points (antihoraire), en partant du haut où l'intro l'a laissée.
        final engage = Curves.easeInOutCubic.transform(_engage.value);
        var lapAngle = 0.0;
        if (engage > 0) {
          lapAngle = -math.pi / 2 - 2 * math.pi * _lap.value;
          dot = BokkooMarks.dotCentre +
              Offset(math.cos(lapAngle), math.sin(lapAngle)) * BokkooMarks.ringRadius * engage;
          dotScale = 1 - 0.2 * engage;
        }

        Widget mark = CustomPaint(
          size: Size(w, w * BokkooMarks.aspect),
          painter: BokkooWordmarkPainter(
            color: widget.color,
            dotColor: widget.dotColor,
            progress: written,
            dot: engage > 0 ? null : (t >= 0.48 ? dot : null),
            dotScale: dotScale,
          ),
          foregroundPainter: engage > 0
              ? _RoundaboutLapPainter(
                  color: widget.dotColor,
                  dot: dot,
                  dotScale: dotScale,
                  headAngle: lapAngle,
                  trail: engage,
                )
              : null,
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

/// Tour de chargement sur le dernier « o » : une traînée citron qui
/// s'estompe derrière la voiture, puis la voiture elle-même par-dessus.
class _RoundaboutLapPainter extends CustomPainter {
  final Color color;
  final Offset dot;
  final double dotScale;

  /// Angle de la voiture sur l'anneau ; la traînée s'étend aux angles
  /// supérieurs, d'où elle vient.
  final double headAngle;

  /// Longueur de la traînée (0 → 1) : elle pousse quand la voiture
  /// rejoint l'anneau et se résorbe quand elle en repart.
  final double trail;

  const _RoundaboutLapPainter({
    required this.color,
    required this.dot,
    required this.dotScale,
    required this.headAngle,
    required this.trail,
  });

  static const _segments = 18;
  static const _maxSweep = 0.8 * math.pi;

  @override
  void paint(Canvas canvas, Size size) {
    const b = BokkooMarks.bounds;
    final s = math.min(size.width / b.width, size.height / b.height);
    canvas
      ..save()
      ..translate((size.width - b.width * s) / 2, (size.height - b.height * s) / 2)
      ..scale(s)
      ..translate(-b.left, -b.top);
    final ring = Rect.fromCircle(center: BokkooMarks.dotCentre, radius: BokkooMarks.ringRadius);
    final sweep = _maxSweep * trail;
    final piece = sweep / _segments;
    final pen = Paint()
      ..style = PaintingStyle.stroke
      ..strokeWidth = BokkooMarks.stroke
      ..strokeCap = StrokeCap.butt;
    // Du bout de la traînée vers la voiture, de plus en plus opaque. Les
    // morceaux se chevauchent un peu pour ne pas laisser de jour entre eux.
    for (var i = 0; i < _segments; i++) {
      final from = headAngle + sweep - (i + 1) * piece;
      final opacity = trail * (i + 1) / _segments;
      pen.color = color.withValues(alpha: opacity);
      canvas.drawArc(ring, from, piece * 1.15, false, pen);
    }
    canvas.drawCircle(dot, BokkooMarks.dotRadius * dotScale, Paint()..color = color);
    canvas.restore();
  }

  @override
  bool shouldRepaint(_RoundaboutLapPainter old) =>
      old.color != color ||
      old.dot != dot ||
      old.dotScale != dotScale ||
      old.headAngle != headAngle ||
      old.trail != trail;
}
