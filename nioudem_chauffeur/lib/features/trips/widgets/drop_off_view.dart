import 'package:flutter/material.dart';
import '../../../core/theme/app_colors.dart';
import '../../../core/theme/app_text_styles.dart';
import '../../../core/widgets/driver_avatar.dart';
import '../../../core/widgets/glow.dart';
import '../../../models/booking.dart';
import '../../../models/trip.dart';
import '../../../models/trip_stop.dart';

/// Un passager à déposer et l'arrêt où il descend.
typedef DropOff = ({Booking booking, TripStop stop});

/// Passagers à déposer : montés, pas encore déposés, et dont l'arrêt de
/// descente (la destination s'il n'en a pas choisi) est atteint. Le serveur
/// enregistre l'arrivée à un arrêt quand le chauffeur passe à moins de 400 m.
List<DropOff> dropOffsFor(Trip trip, Iterable<Booking> confirmed) {
  if (trip.status != TripStatus.inProgress || trip.stops.isEmpty) return const [];
  final result = <DropOff>[];
  for (final b in confirmed) {
    if (!b.isBoarded) continue;
    final target = b.alightingStop?.id ?? trip.stops.last.id;
    final stop = trip.stops.where((s) => s.id == target).firstOrNull;
    if (stop != null && stop.reachedAt != null) result.add((booking: b, stop: stop));
  }
  return result;
}

/// Écran de dépose : dès que le chauffeur arrive à un arrêt où des passagers
/// descendent, l'écran du trajet ne montre plus que leurs profils, chacun
/// avec son bouton « Confirmer la descente ». Il disparaît quand tous sont
/// confirmés.
class DropOffView extends StatefulWidget {
  final List<DropOff> dropOffs;

  /// Confirme la descente ; lève une exception si le serveur refuse.
  final Future<void> Function(Booking booking) onConfirm;

  const DropOffView({super.key, required this.dropOffs, required this.onConfirm});

  @override
  State<DropOffView> createState() => _DropOffViewState();
}

class _DropOffViewState extends State<DropOffView> {
  final Set<String> _confirming = {};

  Future<void> _confirm(Booking booking) async {
    setState(() => _confirming.add(booking.id));
    try {
      await widget.onConfirm(booking);
    } finally {
      if (mounted) setState(() => _confirming.remove(booking.id));
    }
  }

  @override
  Widget build(BuildContext context) {
    final items = widget.dropOffs;
    final stops = {for (final d in items) d.stop.id: d.stop};
    final singleStop = stops.length == 1 ? stops.values.first : null;
    final count = items.length;

    return Scaffold(
      backgroundColor: AppColors.background,
      body: SafeArea(
        child: ListView(
          padding: const EdgeInsets.fromLTRB(20, 28, 20, 32),
          children: [
            Container(
              width: 56,
              height: 56,
              decoration: const BoxDecoration(color: AppColors.brand, shape: BoxShape.circle),
              child: const Icon(Icons.where_to_vote_rounded, color: AppColors.citron, size: 30),
            ),
            const SizedBox(height: 16),
            Text(
              singleStop != null ? 'Arrivée à ${singleStop.name}' : 'Passagers à déposer',
              style: AppTextStyles.display,
            ),
            const SizedBox(height: 6),
            Text(
              count == 1
                  ? 'Confirmez quand votre passager est descendu.'
                  : 'Confirmez la descente de chacun de vos $count passagers.',
              style: AppTextStyles.bodyLarge.copyWith(color: AppColors.textSecondary),
            ),
            const SizedBox(height: 24),
            for (final d in items) ...[
              _DropOffCard(
                dropOff: d,
                showStop: singleStop == null,
                confirming: _confirming.contains(d.booking.id),
                onConfirm: () => _confirm(d.booking),
              ),
              const SizedBox(height: 14),
            ],
          ],
        ),
      ),
    );
  }
}

class _DropOffCard extends StatelessWidget {
  final DropOff dropOff;
  final bool showStop;
  final bool confirming;
  final VoidCallback onConfirm;

  const _DropOffCard({
    required this.dropOff,
    required this.showStop,
    required this.confirming,
    required this.onConfirm,
  });

  @override
  Widget build(BuildContext context) {
    final b = dropOff.booking;
    final seats = '${b.seatCount} place${b.seatCount > 1 ? 's' : ''}';
    return Container(
      padding: const EdgeInsets.all(18),
      decoration: AppColors.softCardDecoration,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            children: [
              DriverAvatar(name: b.passengerName, photoUrl: b.passengerPhotoUrl, size: 72),
              const SizedBox(width: 16),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      b.passengerName,
                      maxLines: 2,
                      overflow: TextOverflow.ellipsis,
                      style: AppTextStyles.title1,
                    ),
                    const SizedBox(height: 4),
                    Text(
                      showStop ? '$seats · descend à ${dropOff.stop.name}' : seats,
                      style: AppTextStyles.body.copyWith(color: AppColors.textSecondary),
                    ),
                  ],
                ),
              ),
            ],
          ),
          const SizedBox(height: 16),
          GlowButton(
            label: 'Confirmer la descente',
            leadingIcon: Icons.check_rounded,
            isLoading: confirming,
            onPressed: confirming ? null : onConfirm,
          ),
        ],
      ),
    );
  }
}
