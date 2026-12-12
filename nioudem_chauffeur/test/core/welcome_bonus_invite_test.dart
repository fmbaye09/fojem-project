import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:fojem_chauffeur/core/widgets/welcome_bonus_invite.dart';
import 'package:google_fonts/google_fonts.dart';

void main() {
  setUpAll(() => GoogleFonts.config.allowRuntimeFetching = false);

  Future<List<int>> pump(WidgetTester tester, {bool rejected = false}) async {
    final taps = <int>[];
    await tester.pumpWidget(MaterialApp(
      home: Scaffold(
        body: SingleChildScrollView(
          child: WelcomeBonusInvite(rejected: rejected, onAction: () => taps.add(1)),
        ),
      ),
    ));
    return taps;
  }

  testWidgets('an unverified account is invited to verify for the 5 000 FCFA gift', (tester) async {
    final taps = await pump(tester);
    expect(find.text('Compte non vérifié'), findsOneWidget);
    expect(find.textContaining('5 000 FCFA'), findsWidgets);
    expect(find.textContaining('crédit épuisé', findRichText: true), findsNothing);

    await tester.tap(find.text('Faire vérifier mon compte'));
    expect(taps, hasLength(1));
  });

  testWidgets('a rejected file is invited to fix it, still for the 5 000 FCFA', (tester) async {
    await pump(tester, rejected: true);
    expect(find.text('Dossier refusé'), findsOneWidget);
    expect(find.text('Corriger mon dossier'), findsOneWidget);
    expect(find.textContaining('5 000 FCFA'), findsWidgets);
  });
}
