import 'package:flutter_test/flutter_test.dart';
import 'package:fojem_chauffeur/core/widgets/profile_kit.dart';

void main() {
  test('un numéro sénégalais est groupé par paires', () {
    expect(formatPhoneNumber('+221700000902'), '+221 70 000 09 02');
    expect(formatPhoneNumber('221 77 123 45 67'), '+221 77 123 45 67');
    expect(formatPhoneNumber('771234567'), '+221 77 123 45 67');
  });

  test('un autre format est rendu tel quel', () {
    expect(formatPhoneNumber('+33612345678'), '+33612345678');
    expect(formatPhoneNumber(''), '');
  });
}
