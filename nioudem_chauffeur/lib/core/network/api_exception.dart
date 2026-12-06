/// Erreur API honnête : porte un message utilisateur clair plutôt que de
/// laisser fuiter une `DioException` brute jusqu'à l'UI. [statusCode] est
/// null pour une erreur réseau/timeout (pas de réponse serveur du tout).
class ApiException implements Exception {
  final String message;
  final int? statusCode;

  /// Erreurs de validation Laravel (422), champ -> liste de messages.
  final Map<String, List<String>>? fieldErrors;

  /// Corps JSON de la réponse d'erreur, pour les champs propres à une route
  /// (`code`, `suggested_recharge`…).
  final Map<String, dynamic>? body;

  const ApiException(this.message, {this.statusCode, this.fieldErrors, this.body});

  /// Code machine renvoyé par le serveur (ex. `insufficient_credit`).
  String? get code => body?['code'] as String?;

  bool get isUnauthorized => statusCode == 401;
  bool get isNetworkError => statusCode == null;

  @override
  String toString() => message;
}
