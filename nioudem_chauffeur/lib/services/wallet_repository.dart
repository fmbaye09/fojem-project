import '../core/network/api_client.dart';

/// Ligne du grand livre `transactions` (jamais modifiée, voir
/// `fojem_backend/app/Services/WalletService.php`).
class WalletTransaction {
  final String id;
  final String type;
  final String status;
  final double amount;
  final String? bookingId;
  final DateTime createdAt;

  /// Trajet de la réservation concernée (« Dakar → Thiès »), s'il y en a une.
  final String? tripLabel;

  const WalletTransaction({
    required this.id,
    required this.type,
    required this.status,
    required this.amount,
    required this.bookingId,
    required this.createdAt,
    this.tripLabel,
  });

  factory WalletTransaction.fromApiJson(Map<String, dynamic> json) {
    final trip = (json['booking'] as Map<String, dynamic>?)?['trip'] as Map<String, dynamic>?;
    final from = trip?['origin_name'] as String?;
    final to = trip?['destination_name'] as String?;
    return WalletTransaction(
      id: json['id'] as String? ?? '',
      type: json['type'] as String? ?? '',
      status: json['status'] as String? ?? '',
      amount: double.tryParse('${json['amount'] ?? 0}') ?? 0,
      bookingId: json['booking_id'] as String?,
      createdAt: DateTime.tryParse(json['created_at'] as String? ?? '')?.toLocal() ?? DateTime.now(),
      tripLabel: from != null && to != null ? '$from → $to' : null,
    );
  }

  /// Libellé de l'historique, et sens du mouvement pour le chauffeur
  /// (+1 ajouté au crédit, -1 retiré, 0 simple réservation).
  ({String label, int sign}) get display => switch (type) {
        'recharge' => (label: 'Recharge Wave', sign: 1),
        'bonus' => (label: 'Bonus de bienvenue', sign: 1),
        'commission' => (label: 'Commission Bokkoo', sign: -1),
        'commission_hold' => (label: 'Commission réservée', sign: 0),
        'commission_release' => (label: 'Commission rendue', sign: 0),
        'bonus_expiry' => (label: 'Bonus expiré', sign: -1),
        'payout' => (label: 'Retrait Wave', sign: -1),
        'refund' => (label: 'Retrait annulé, montant rendu', sign: 1),
        'adjustment' => (label: 'Ancien solde « gains » retiré', sign: 0),
        _ => (label: 'Mouvement', sign: 0),
      };
}

/// Crédit prépayé du chauffeur : Bokkoo y prend sa commission, puisque les
/// passagers le paient en espèces.
class DriverCredit {
  /// Crédit rechargé disponible : c'est aussi ce qu'il peut retirer.
  final double balance;
  final double bonus;
  final DateTime? bonusExpiresAt;

  /// Commissions réservées sur les passagers déjà acceptés.
  final double held;
  final double available;
  final double withdrawable;
  final DateTime? nextPayoutAt;
  final int minRecharge;
  final int minPayout;
  final int lowThreshold;
  final ({double pct, double min, double max})? commission;

  const DriverCredit({
    required this.balance,
    required this.bonus,
    required this.bonusExpiresAt,
    required this.held,
    required this.available,
    required this.withdrawable,
    required this.nextPayoutAt,
    required this.minRecharge,
    required this.minPayout,
    required this.lowThreshold,
    required this.commission,
  });

  static double _d(Object? v) => double.tryParse('${v ?? 0}') ?? 0;

  factory DriverCredit.fromJson(Map<String, dynamic> json) {
    final c = json['commission'] as Map<String, dynamic>?;
    return DriverCredit(
      balance: _d(json['balance']),
      bonus: _d(json['bonus']),
      bonusExpiresAt: DateTime.tryParse('${json['bonus_expires_at'] ?? ''}')?.toLocal(),
      held: _d(json['held']),
      available: _d(json['available']),
      withdrawable: _d(json['withdrawable']),
      nextPayoutAt: DateTime.tryParse('${json['next_payout_at'] ?? ''}')?.toLocal(),
      minRecharge: _d(json['min_recharge'] ?? 2000).round(),
      minPayout: _d(json['min_payout'] ?? 2000).round(),
      lowThreshold: _d(json['low_threshold'] ?? 1000).round(),
      commission: c == null ? null : (pct: _d(c['pct']), min: _d(c['min']), max: _d(c['max'])),
    );
  }

  /// Ne couvre plus aucune commission : le chauffeur ne peut plus accepter.
  bool get isEmpty {
    final c = commission;
    return c != null && c.pct > 0 && available < c.min;
  }
  bool get isLow => !isEmpty && available < lowThreshold;

  /// Jours de bonus restants (arrondis au-dessus), 0 sans bonus.
  int get bonusDaysLeft {
    final end = bonusExpiresAt;
    if (bonus <= 0 || end == null) return 0;
    final hours = end.difference(DateTime.now()).inHours;
    return hours <= 0 ? 0 : (hours / 24).ceil();
  }
}

/// Début d'une recharge : la page de paiement Wave où envoyer le chauffeur.
class RechargeStart {
  final String id;
  final String checkoutUrl;

  const RechargeStart(this.id, this.checkoutUrl);
}

/// Retrait demandé par le chauffeur.
class PayoutItem {
  final String id;
  final double amount;
  final String status; // pending | processed | rejected
  final DateTime createdAt;

  const PayoutItem({required this.id, required this.amount, required this.status, required this.createdAt});

  factory PayoutItem.fromJson(Map<String, dynamic> json) => PayoutItem(
        id: json['id'] as String? ?? '',
        amount: double.tryParse('${json['amount'] ?? 0}') ?? 0,
        status: json['status'] as String? ?? 'pending',
        createdAt: DateTime.tryParse(json['created_at'] as String? ?? '')?.toLocal() ?? DateTime.now(),
      );
}

class WalletRepository {
  final ApiClient _client;

  WalletRepository({ApiClient? client}) : _client = client ?? ApiClient();

  Future<DriverCredit?> fetchCredit() async {
    final body = await _client.get('/wallet');
    final credit = body['credit'] as Map<String, dynamic>?;
    return credit == null ? null : DriverCredit.fromJson(credit);
  }

  Future<List<WalletTransaction>> fetchTransactions() async {
    final body = await _client.get('/wallet/transactions');
    final rows = (body['data'] as List?) ?? const [];
    return rows
        .cast<Map<String, dynamic>>()
        .map(WalletTransaction.fromApiJson)
        .toList();
  }

  /// Lève une `ApiException` de code `recharge_unavailable` tant que la
  /// recharge en ligne n'est pas branchée côté serveur.
  Future<RechargeStart> startRecharge(int amount) async {
    final body = await _client.post('/wallet/recharges', data: {'amount': amount});
    final recharge = body['recharge'] as Map<String, dynamic>;
    return RechargeStart(recharge['id'] as String, body['checkout_url'] as String);
  }

  /// `pending`, `paid` ou `failed`.
  Future<String> rechargeStatus(String id) async {
    final body = await _client.get('/wallet/recharges/$id');
    return (body['recharge'] as Map<String, dynamic>?)?['status'] as String? ?? 'pending';
  }

  Future<DriverCredit?> requestPayout({required int amount, required String phoneNumber}) async {
    final body = await _client.post('/wallet/payouts', data: {'amount': amount, 'phone_number': phoneNumber});
    final credit = body['credit'] as Map<String, dynamic>?;
    return credit == null ? null : DriverCredit.fromJson(credit);
  }

  Future<List<PayoutItem>> fetchPayouts() async {
    final body = await _client.get('/wallet/payouts');
    return ((body['data'] as List?) ?? const []).cast<Map<String, dynamic>>().map(PayoutItem.fromJson).toList();
  }
}
