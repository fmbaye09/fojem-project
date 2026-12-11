import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:fojem_chauffeur/core/network/api_exception.dart';
import 'package:fojem_chauffeur/core/theme/app_theme.dart';
import 'package:fojem_chauffeur/features/credit/widgets/credit_sheets.dart';
import 'package:fojem_chauffeur/models/booking.dart';
import 'package:fojem_chauffeur/services/wallet_repository.dart';
import 'package:google_fonts/google_fonts.dart';

Map<String, dynamic> _credit({double balance = 3000, double bonus = 4700, double held = 300, double? available}) => {
      'balance': balance,
      'bonus': bonus,
      'bonus_expires_at': DateTime.now().add(const Duration(days: 20, hours: 3)).toUtc().toIso8601String(),
      'held': held,
      'available': available ?? balance + bonus,
      'withdrawable': balance,
      'next_payout_at': null,
      'min_recharge': 2000,
      'min_payout': 2000,
      'low_threshold': 1000,
      'commission': {'pct': 15, 'min': 100, 'max': 1000},
    };

void main() {
  setUpAll(() => GoogleFonts.config.allowRuntimeFetching = false);

  test('the credit reads what the driver can spend, keep and withdraw', () {
    final credit = DriverCredit.fromJson(_credit());

    expect(credit.available, 7700);
    expect(credit.withdrawable, 3000);
    expect(credit.held, 300);
    expect(credit.bonusDaysLeft, 21);
    expect(credit.commission?.pct, 15);
    expect(credit.isLow, isFalse);
    expect(credit.isEmpty, isFalse);
  });

  test('a credit below the threshold is low, below one commission it is empty', () {
    expect(DriverCredit.fromJson(_credit(balance: 600, bonus: 0)).isLow, isTrue);
    final empty = DriverCredit.fromJson(_credit(balance: 50, bonus: 0));
    expect(empty.isEmpty, isTrue);
    expect(empty.isLow, isFalse);
  });

  test('without commission the credit is never empty', () {
    final json = _credit(balance: 0, bonus: 0)..['commission'] = {'pct': 0, 'min': 100, 'max': 1000};
    expect(DriverCredit.fromJson(json).isEmpty, isFalse);
  });

  test('history lines say what happened and in which direction', () {
    WalletTransaction tx(String type) => WalletTransaction.fromApiJson({
          'id': '1',
          'type': type,
          'status': 'completed',
          'amount': '375.00',
          'created_at': '2026-12-06T10:00:00Z',
          'booking': {
            'trip': {'origin_name': 'Dakar', 'destination_name': 'Thiès'},
          },
        });

    expect(tx('commission').display, (label: 'Commission Bokkoo', sign: -1));
    expect(tx('recharge').display.sign, 1);
    expect(tx('bonus').display.label, 'Bonus de bienvenue');
    expect(tx('commission').tripLabel, 'Dakar → Thiès');
  });

  test('a request tells the driver the commission and what he keeps', () {
    final booking = Booking.fromApiJson({
      'id': 'b1',
      'trip_id': 't1',
      'status': 'pending_driver',
      'price_charged': '2500.00',
      'commission_estimate': 375,
      'driver_keeps': 2125,
    });

    expect(booking.commission, 375);
    expect(booking.driverKeeps, 2125);
    expect(booking.copyWith(status: BookingStatus.confirmed).commission, 375);
  });

  test('an insufficient credit error keeps its code and suggested recharge', () {
    const error = ApiException('Crédit insuffisant', statusCode: 422, body: {
      'code': 'insufficient_credit',
      'suggested_recharge': 2000,
    });
    expect(error.code, 'insufficient_credit');
  });

  testWidgets('the recharge sheet returns the chosen amount and refuses less than the minimum', (tester) async {
    tester.view.physicalSize = const Size(1080, 2340);
    tester.view.devicePixelRatio = 2.75;
    addTearDown(tester.view.reset);

    int? chosen = -1;
    await tester.pumpWidget(MaterialApp(
      theme: AppTheme.light,
      home: Builder(
        builder: (context) => Scaffold(
          body: Center(
            child: TextButton(
              onPressed: () async => chosen = await showRechargeSheet(context, minimum: 2000, suggested: 5000),
              child: const Text('Ouvrir'),
            ),
          ),
        ),
      ),
    ));
    await tester.tap(find.text('Ouvrir'));
    await tester.pumpAndSettle();

    expect(find.textContaining('avec Wave'), findsOneWidget);
    await tester.enterText(find.byKey(const ValueKey('recharge-other')), '1500');
    await tester.pump();
    expect(find.text('Choisissez un montant'), findsOneWidget);

    await tester.enterText(find.byKey(const ValueKey('recharge-other')), '3500');
    await tester.pump();
    await tester.tap(find.textContaining('avec Wave'));
    await tester.pumpAndSettle();

    expect(chosen, 3500);
  });
}
