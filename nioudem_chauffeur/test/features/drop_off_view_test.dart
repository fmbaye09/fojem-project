import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:fojem_chauffeur/features/trips/widgets/drop_off_view.dart';
import 'package:fojem_chauffeur/models/booking.dart';
import 'package:fojem_chauffeur/models/trip.dart';
import 'package:google_fonts/google_fonts.dart';

Map<String, dynamic> _stop(String id, int position, String name, {bool reached = false}) => {
      'id': id,
      'position': position,
      'name': name,
      'lat': 14.7,
      'lng': -17.4,
      if (reached) 'reached_at': '2026-12-12T10:00:00Z',
    };

Trip _trip({String status = 'in_progress', bool thiesReached = false, bool mbourReached = false}) =>
    Trip.fromApiJson({
      'id': 't1',
      'status': status,
      'scheduled_at': '2026-12-12T08:00:00Z',
      'stops': [
        _stop('s0', 0, 'Dakar', reached: true),
        _stop('s1', 1, 'Thiès', reached: thiesReached),
        _stop('s2', 2, 'Mbour', reached: mbourReached),
      ],
    });

Booking _booking(String id, String name, {bool boarded = true, String? alightAt, int seats = 1}) =>
    Booking.fromApiJson({
      'id': id,
      'trip_id': 't1',
      'status': 'confirmed',
      'seat_count': seats,
      'passenger': {'full_name': name, 'phone_number': '+221770000000'},
      if (boarded) 'started_at': '2026-12-12T08:10:00Z',
      if (alightAt != null) 'alighting_stop': _stop(alightAt, 1, 'Thiès'),
    });

void main() {
  setUpAll(() => GoogleFonts.config.allowRuntimeFetching = false);

  group('dropOffsFor', () {
    test('lists the passengers on board whose stop is reached', () {
      final awa = _booking('b1', 'Awa Ndiaye', alightAt: 's1');
      final moussa = _booking('b2', 'Moussa Diop'); // jusqu'à la destination
      final drops = dropOffsFor(_trip(thiesReached: true), [awa, moussa]);
      expect(drops.map((d) => d.booking.id), ['b1']);
      expect(drops.single.stop.name, 'Thiès');
    });

    test('a passenger without a drop-off stop gets off at the destination', () {
      final moussa = _booking('b2', 'Moussa Diop');
      expect(dropOffsFor(_trip(thiesReached: true), [moussa]), isEmpty);
      expect(dropOffsFor(_trip(thiesReached: true, mbourReached: true), [moussa]).single.stop.id, 's2');
    });

    test('nobody to drop off before boarding or outside a trip in progress', () {
      final notBoarded = _booking('b1', 'Awa Ndiaye', boarded: false, alightAt: 's1');
      expect(dropOffsFor(_trip(thiesReached: true), [notBoarded]), isEmpty);

      final awa = _booking('b1', 'Awa Ndiaye', alightAt: 's1');
      expect(dropOffsFor(_trip(status: 'open', thiesReached: true), [awa]), isEmpty);
      expect(dropOffsFor(_trip(), [awa]), isEmpty);
    });
  });

  group('DropOffView', () {
    Future<List<String>> pump(WidgetTester tester, List<DropOff> drops) async {
      final confirmed = <String>[];
      await tester.pumpWidget(MaterialApp(
        home: DropOffView(
          dropOffs: drops,
          onConfirm: (b) async => confirmed.add(b.id),
        ),
      ));
      return confirmed;
    }

    testWidgets('shows only the passengers getting off, one button each', (tester) async {
      final trip = _trip(thiesReached: true);
      final drops = dropOffsFor(trip, [
        _booking('b1', 'Awa Ndiaye', alightAt: 's1'),
        _booking('b3', 'Fatou Sarr', alightAt: 's1', seats: 2),
        _booking('b2', 'Moussa Diop'),
      ]);
      final confirmed = await pump(tester, drops);

      expect(find.text('Arrivée à Thiès'), findsOneWidget);
      expect(find.text('Awa Ndiaye'), findsOneWidget);
      expect(find.text('Fatou Sarr'), findsOneWidget);
      expect(find.text('2 places'), findsOneWidget);
      expect(find.text('Moussa Diop'), findsNothing);
      expect(find.text('Confirmer la descente'), findsNWidgets(2));

      await tester.tap(find.text('Confirmer la descente').last);
      await tester.pump();
      expect(confirmed, ['b3']);
    });

    testWidgets('names the stop on each card when they get off at different stops', (tester) async {
      final trip = _trip(thiesReached: true, mbourReached: true);
      final drops = dropOffsFor(trip, [
        _booking('b1', 'Awa Ndiaye', alightAt: 's1'),
        _booking('b2', 'Moussa Diop'),
      ]);
      await pump(tester, drops);

      expect(find.text('Passagers à déposer'), findsOneWidget);
      expect(find.text('1 place · descend à Thiès'), findsOneWidget);
      expect(find.text('1 place · descend à Mbour'), findsOneWidget);
    });
  });
}
