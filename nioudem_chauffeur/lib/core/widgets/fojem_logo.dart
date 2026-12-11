import 'dart:math' as math;
import 'dart:ui' show PathMetric;

import 'package:flutter/material.dart';

import '../theme/app_colors.dart';

/// Logo Bokkoo « Le Trait », dessiné en vecteur (aucune image) : le mot
/// « bokkoo » d'un seul trait rond, avec la voiture, le point, au centre du
/// dernier « o ». [FojemLogo] affiche le mot, [FojemLogo.icon] l'icône de
/// l'app : le « b » du logo sur sa tuile.
class FojemLogo extends StatelessWidget {
  /// Largeur du mot, ou côté de l'icône.
  final double width;

  /// Couleur du trait : l'indigo par défaut, le papier sur l'indigo.
  final Color? color;

  /// Couleur du point : le citron sur l'indigo. Par défaut celle du trait,
  /// le citron ne se lisant pas sur un fond clair.
  final Color? dotColor;

  final bool _iconOnly;

  const FojemLogo({super.key, this.width = 160, this.color, this.dotColor}) : _iconOnly = false;

  const FojemLogo.icon({super.key, double size = 40})
      : width = size,
        color = null,
        dotColor = null,
        _iconOnly = true;

  @override
  Widget build(BuildContext context) {
    if (_iconOnly) {
      return Semantics(
        image: true,
        label: 'Bokkoo',
        child: SizedBox.square(
          dimension: width,
          child: const CustomPaint(painter: BokkooIconPainter()),
        ),
      );
    }
    final stroke = color ?? AppColors.brand;
    return Semantics(
      image: true,
      label: 'Bokkoo',
      child: SizedBox(
        width: width,
        height: width * BokkooMarks.aspect,
        child: CustomPaint(
          painter: BokkooWordmarkPainter(color: stroke, dotColor: dotColor ?? stroke),
        ),
      ),
    );
  }
}

/// Géométrie du logo, dans le repère du dessin d'origine : trait de 8,
/// boîte serrée (trait compris) de x 0 à 318 et de y 2 à 74.
class BokkooMarks {
  BokkooMarks._();

  static const double stroke = 8;
  static const Rect bounds = Rect.fromLTRB(0, 2, 318, 74);
  static const double aspect = 72 / 318;

  /// Dernier « o » (le rond-point) et la voiture posée en son centre.
  static const Offset dotCentre = Offset(294, 50);
  static const double ringRadius = 20;
  static const double dotRadius = 8;

  /// Ajoute un cercle parcouru comme le trait du logo : depuis la gauche,
  /// par le bas.
  static void _circle(Path p, Offset c, double r, {bool moveFirst = true}) {
    final rect = Rect.fromCircle(center: c, radius: r);
    if (moveFirst) p.moveTo(c.dx - r, c.dy);
    p
      ..arcTo(rect, math.pi, -math.pi, false)
      ..arcTo(rect, 0, -math.pi, false);
  }

  /// La hampe et la boucle du « b », d'un seul trait.
  static Path bStem() {
    final p = Path()
      ..moveTo(10, 19)
      ..lineTo(10, 50);
    _circle(p, const Offset(30, 50), 20, moveFirst: false);
    return p;
  }

  /// Le mot « bokkoo », lettre après lettre, dans le sens de l'écriture.
  static Path wordmark() {
    final p = Path();
    _circle(p, const Offset(10, 12), 6); // tête du b
    p
      ..moveTo(10, 19)
      ..lineTo(10, 50);
    _circle(p, const Offset(30, 50), 20, moveFirst: false); // boucle du b
    _circle(p, const Offset(90, 50), 20); // o
    for (final x in const [130.0, 172.0]) {
      // k : la hampe, puis le bras et la jambe d'un seul trait.
      p
        ..moveTo(x, 6)
        ..lineTo(x, 70)
        ..moveTo(x + 20, 30)
        ..lineTo(x, 52)
        ..lineTo(x + 22, 70);
    }
    _circle(p, const Offset(234, 50), 20); // o
    _circle(p, dotCentre, ringRadius); // o : le rond-point
    return p;
  }
}

/// Peint le mot « bokkoo » : [progress] (0 → 1) la part du trait déjà
/// écrite, [dot] le centre de la voiture dans le repère du logo (null :
/// pas encore là) et [dotScale] sa taille.
class BokkooWordmarkPainter extends CustomPainter {
  final Color color;
  final Color dotColor;
  final double progress;
  final Offset? dot;
  final double dotScale;

  const BokkooWordmarkPainter({
    required this.color,
    required this.dotColor,
    this.progress = 1,
    this.dot = BokkooMarks.dotCentre,
    this.dotScale = 1,
  });

  static final Path _path = BokkooMarks.wordmark();
  static final List<PathMetric> _metrics = _path.computeMetrics().toList();
  static final double _length = _metrics.fold(0.0, (sum, m) => sum + m.length);

  @override
  void paint(Canvas canvas, Size size) {
    const b = BokkooMarks.bounds;
    final s = math.min(size.width / b.width, size.height / b.height);
    canvas
      ..save()
      ..translate((size.width - b.width * s) / 2, (size.height - b.height * s) / 2)
      ..scale(s)
      ..translate(-b.left, -b.top);
    final pen = Paint()
      ..color = color
      ..style = PaintingStyle.stroke
      ..strokeWidth = BokkooMarks.stroke
      ..strokeCap = StrokeCap.round
      ..strokeJoin = StrokeJoin.round;
    if (progress >= 1) {
      canvas.drawPath(_path, pen);
    } else if (progress > 0) {
      var left = progress * _length;
      final written = Path();
      for (final m in _metrics) {
        if (left <= 0) break;
        written.addPath(m.extractPath(0, math.min(left, m.length)), Offset.zero);
        left -= m.length;
      }
      canvas.drawPath(written, pen);
    }
    final d = dot;
    if (d != null && dotScale > 0) {
      canvas.drawCircle(d, BokkooMarks.dotRadius * dotScale, Paint()..color = dotColor);
    }
    canvas.restore();
  }

  @override
  bool shouldRepaint(BokkooWordmarkPainter old) =>
      old.color != color ||
      old.dotColor != dotColor ||
      old.progress != progress ||
      old.dot != dot ||
      old.dotScale != dotScale;
}

/// Peint l'icône de l'app : le « b » du logo centré sur sa tuile, la
/// voiture au centre de sa boucle (couleurs [AppColors.iconTile],
/// [AppColors.iconGlyph] et [AppColors.iconDot]).
class BokkooIconPainter extends CustomPainter {
  final Color tile;
  final Color glyph;
  final Color dot;

  const BokkooIconPainter({
    this.tile = AppColors.iconTile,
    this.glyph = AppColors.iconGlyph,
    this.dot = AppColors.iconDot,
  });

  @override
  void paint(Canvas canvas, Size size) {
    final u = size.shortestSide / 100;
    canvas
      ..save()
      ..translate((size.width - 100 * u) / 2, (size.height - 100 * u) / 2)
      ..scale(u);
    canvas.drawRRect(
      RRect.fromRectAndRadius(const Rect.fromLTWH(0, 0, 100, 100), const Radius.circular(23)),
      Paint()..color = tile,
    );
    // Le « b » (boîte de x -0,5 à 54,5 et de y 1,5 à 74,5) réduit à 80 %,
    // centré sur la tuile ; la tête est pleine pour rester nette en petit.
    const s = 0.8;
    canvas
      ..translate(50 - 27 * s, 50 - 38 * s)
      ..scale(s);
    canvas.drawPath(
      BokkooMarks.bStem(),
      Paint()
        ..color = glyph
        ..style = PaintingStyle.stroke
        ..strokeWidth = 9
        ..strokeCap = StrokeCap.round
        ..strokeJoin = StrokeJoin.round,
    );
    canvas
      ..drawCircle(const Offset(10, 12), 10.5, Paint()..color = glyph)
      ..drawCircle(const Offset(30, 50), 8, Paint()..color = dot);
    canvas.restore();
  }

  @override
  bool shouldRepaint(BokkooIconPainter old) => old.tile != tile || old.glyph != glyph || old.dot != dot;
}
