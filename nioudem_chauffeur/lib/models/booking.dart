import '../core/network/api_config.dart';
import 'proposed_stop.dart';
import 'trip.dart';
import 'trip_stop.dart';

enum BookingStatus { pending, confirmed, refused, cancelled, completed }

BookingStatus _statusFromApi(String? value) {
  switch (value) {
    case 'pending_driver':
      return BookingStatus.pending;
    case 'confirmed':
      return BookingStatus.confirmed;
    case 'rejected':
      return BookingStatus.refused;
    case 'cancelled_passenger':
    case 'cancelled_driver':
    case 'no_show':
    case 'missed':
      return BookingStatus.cancelled;
    case 'completed':
      return BookingStatus.completed;
    default:
      return BookingStatus.pending;
  }
}

class Booking {
  final String id;
  final String tripId;
  final String passengerId;
  final int seatCount;

  /// Sièges choisis par le passager sur le plan du véhicule ; vide pour les
  /// réservations faites sans plan.
  final List<String> seatNumbers;
  final double price;
  final BookingStatus status;
  final DateTime bookedAt;
  final String confirmationCode;
  final String passengerName;
  final String passengerPhone;
  final String? passengerPhotoUrl;
  final DateTime? startedAt;
  final bool hasHeavyLuggage;
  final List<String> luggagePhotoUrls;

  /// Où le passager monte et descend (arrêts du trajet).
  final TripStop? boardingStop;
  final TripStop? alightingStop;

  final Trip? trip;

  /// Position partagée par le passager (récente, avant l'embarquement).
  final ({double lat, double lng, DateTime updatedAt})? passengerLocation;

  /// Statut brut de l'API : distingue une absence (`no_show`) d'une annulation.
  final String apiStatus;

  /// Fiabilité du passager (réservations honorées, absences) ; null pour un
  /// nouveau passager.
  final ({int honoredPct, int noShowCount})? reliability;

  /// Point proposé par le passager à la place d'un arrêt du trajet.
  final ProposedStop? proposedStop;

  /// Commission Bokkoo sur cette réservation (réservée, ou estimée tant
  /// qu'elle attend la réponse du chauffeur) et ce qu'il garde en espèces.
  final double? commission;
  final double? driverKeeps;

  const Booking({
    required this.id,
    required this.tripId,
    required this.passengerId,
    this.seatCount = 1,
    this.seatNumbers = const [],
    required this.price,
    required this.status,
    required this.bookedAt,
    required this.confirmationCode,
    this.passengerName = '',
    this.passengerPhone = '',
    this.passengerPhotoUrl,
    this.hasHeavyLuggage = false,
    this.luggagePhotoUrls = const [],
    this.startedAt,
    this.boardingStop,
    this.alightingStop,
    this.trip,
    this.passengerLocation,
    this.apiStatus = '',
    this.reliability,
    this.commission,
    this.driverKeeps,
    this.proposedStop,
  });

  int get seatsBooked => seatCount;
  double get totalPrice => price;
  bool get isBoarded => startedAt != null;
  bool get isNoShow => apiStatus == 'no_show';

  /// Pas monté, sans absence prouvée (parti avant la fin de l'attente).
  bool get isMissed => apiStatus == 'missed';

  /// Demande avec un point hors des arrêts, que le chauffeur n'a pas encore ajouté.
  bool get proposesNewStop => proposedStop != null && !proposedStop!.isAdded;

  /// Où il monte / descend : l'arrêt, ou le point qu'il propose.
  String? get boardingName => boardingStop?.name ?? (proposedStop?.isBoarding == true ? proposedStop!.name : null);
  String? get alightingName => alightingStop?.name ?? (proposedStop?.isBoarding == false ? proposedStop!.name : null);

  String get statusLabel {
    switch (status) {
      case BookingStatus.pending:
        return 'En attente';
      case BookingStatus.confirmed:
        return isBoarded ? 'À bord' : 'Confirmé';
      case BookingStatus.refused:
        return 'Refusé';
      case BookingStatus.cancelled:
        return isNoShow ? 'Absent' : (isMissed ? 'Manqué' : 'Annulé');
      case BookingStatus.completed:
        return 'Terminé';
    }
  }

  factory Booking.fromApiJson(Map<String, dynamic> json, {Trip? trip}) {
    final passenger = json['passenger'] as Map<String, dynamic>?;
    final name = (passenger?['full_name'] as String?) ??
        (passenger?['name'] as String?) ??
        '';
    final phone = (passenger?['phone_number'] as String?) ??
        (passenger?['phone'] as String?) ??
        '';
    final photo = passenger?['profile_photo_url'] as String?;

    final photosList = <String>[];
    if (json['luggage_photos'] is List) {
      for (final p in (json['luggage_photos'] as List)) {
        if (p is Map<String, dynamic> && p['photo_url'] is String) {
          photosList.add(p['photo_url'] as String);
        } else if (p is String) {
          photosList.add(p);
        }
      }
    }

    final hasHeavy = json['has_heavy_luggage'] == true ||
        json['has_heavy_luggage'] == 1 ||
        photosList.isNotEmpty;

    return Booking(
      id: json['id'] as String? ?? '',
      tripId: json['trip_id'] as String? ?? '',
      passengerId: json['passenger_id'] as String? ?? '',
      seatCount: json['seat_count'] as int? ?? 1,
      seatNumbers: [
        for (final seat in (json['seat_numbers'] as List? ?? const [])) '$seat',
      ],
      price: double.tryParse('${json['price_charged'] ?? 0}') ?? 0,
      status: _statusFromApi(json['status'] as String?),
      bookedAt: DateTime.tryParse(json['created_at'] as String? ?? '') ?? DateTime.now(),
      confirmationCode: json['departure_code'] as String? ?? '',
      passengerName: name,
      passengerPhone: phone,
      passengerPhotoUrl: ApiConfig.resolveMediaUrl(photo),
      hasHeavyLuggage: hasHeavy,
      luggagePhotoUrls: photosList,
      startedAt: DateTime.tryParse(json['started_at'] as String? ?? ''),
      boardingStop: json['boarding_stop'] is Map<String, dynamic>
          ? TripStop.fromJson(json['boarding_stop'] as Map<String, dynamic>)
          : null,
      alightingStop: json['alighting_stop'] is Map<String, dynamic>
          ? TripStop.fromJson(json['alighting_stop'] as Map<String, dynamic>)
          : null,
      trip: trip,
      passengerLocation: _parsePassengerLocation(json['passenger_location']),
      apiStatus: json['status'] as String? ?? '',
      reliability: _parseReliability(json['passenger_reliability']),
      proposedStop: ProposedStop.fromJson(json['proposed_stop']),
      commission: double.tryParse('${json['commission_estimate'] ?? json['commission_amount'] ?? ''}'),
      driverKeeps: double.tryParse('${json['driver_keeps'] ?? ''}'),
    );
  }

  static ({int honoredPct, int noShowCount})? _parseReliability(Object? raw) {
    if (raw is! Map) return null;
    final honored = int.tryParse('${raw['honored_pct']}');
    if (honored == null) return null;
    return (honoredPct: honored, noShowCount: int.tryParse('${raw['no_show_count']}') ?? 0);
  }

  /// « Fiable à 95 % · 1 absence », ou « Nouveau passager ».
  String get reliabilityLabel {
    final r = reliability;
    if (r == null) return 'Nouveau passager';
    final absences = r.noShowCount == 0 ? '' : ' · ${r.noShowCount} absence${r.noShowCount > 1 ? 's' : ''}';
    return 'Fiable à ${r.honoredPct} %$absences';
  }

  static ({double lat, double lng, DateTime updatedAt})? _parsePassengerLocation(Object? raw) {
    if (raw is! Map) return null;
    final lat = double.tryParse('${raw['lat']}');
    final lng = double.tryParse('${raw['lng']}');
    final at = DateTime.tryParse('${raw['updated_at']}');
    if (lat == null || lng == null || at == null) return null;
    return (lat: lat, lng: lng, updatedAt: at.toLocal());
  }

  Booking copyWith({
    BookingStatus? status,
    Trip? trip,
    DateTime? startedAt,
    bool? hasHeavyLuggage,
    List<String>? luggagePhotoUrls,
  }) {
    return Booking(
      id: id,
      tripId: tripId,
      passengerId: passengerId,
      seatCount: seatCount,
      seatNumbers: seatNumbers,
      price: price,
      status: status ?? this.status,
      bookedAt: bookedAt,
      confirmationCode: confirmationCode,
      passengerName: passengerName,
      passengerPhone: passengerPhone,
      passengerPhotoUrl: passengerPhotoUrl,
      hasHeavyLuggage: hasHeavyLuggage ?? this.hasHeavyLuggage,
      luggagePhotoUrls: luggagePhotoUrls ?? this.luggagePhotoUrls,
      startedAt: startedAt ?? this.startedAt,
      boardingStop: boardingStop,
      alightingStop: alightingStop,
      trip: trip ?? this.trip,
      passengerLocation: passengerLocation,
      apiStatus: apiStatus,
      reliability: reliability,
      proposedStop: proposedStop,
      commission: commission,
      driverKeeps: driverKeeps,
    );
  }
}
