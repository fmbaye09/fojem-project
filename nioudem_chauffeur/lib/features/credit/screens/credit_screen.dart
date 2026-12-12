import 'dart:async';

import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:intl/intl.dart';
import 'package:provider/provider.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../../core/events/data_refresh.dart';
import '../../../core/network/api_exception.dart';
import '../../../core/theme/app_colors.dart';
import '../../../core/theme/app_text_styles.dart';
import '../../../core/widgets/glow.dart';
import '../../../core/widgets/skeleton_loader.dart';
import '../../../core/widgets/trip_card.dart' show formatFcfa;
import '../../../core/widgets/welcome_bonus_invite.dart';
import '../../../providers/app_provider.dart';
import '../../../services/wallet_repository.dart';
import '../widgets/credit_sheets.dart';

/// « Mon crédit » (route `/driver/credit`) : les passagers paient le
/// chauffeur en espèces, Bokkoo prend sa commission sur ce crédit prépayé.
/// Recharge par Wave, retrait du crédit rechargé, historique.
class CreditScreen extends StatefulWidget {
  /// Ouvre directement la recharge, avec ce montant proposé.
  final int? rechargeAmount;

  const CreditScreen({super.key, this.rechargeAmount});

  @override
  State<CreditScreen> createState() => _CreditScreenState();
}

class _CreditScreenState extends State<CreditScreen> with AutoRefresh<CreditScreen>, WidgetsBindingObserver {
  final _repository = WalletRepository();

  bool _loading = true;
  bool _error = false;
  DriverCredit? _credit;
  List<WalletTransaction> _history = const [];
  List<PayoutItem> _payouts = const [];

  /// Recharge payée hors de l'appli, en attente de confirmation.
  String? _pendingRechargeId;
  int _pendingAmount = 0;
  Timer? _poll;
  DateTime? _pollUntil;

  @override
  Future<void> onAutoRefresh() => _load(silent: true);

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    _load().then((_) {
      final amount = widget.rechargeAmount;
      if (amount != null && mounted) _openRecharge(suggested: amount);
    });
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    _poll?.cancel();
    super.dispose();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    // Retour de la page de paiement : on vérifie tout de suite.
    if (state == AppLifecycleState.resumed && _pendingRechargeId != null) _checkRecharge();
  }

  Future<void> _load({bool silent = false}) async {
    if (!silent) setState(() => _loading = true);
    try {
      final results = await Future.wait([
        _repository.fetchCredit(),
        _repository.fetchTransactions(),
        _repository.fetchPayouts(),
      ]);
      if (!mounted) return;
      setState(() {
        _credit = results[0] as DriverCredit?;
        _history = (results[1] as List<WalletTransaction>)
            .where((t) => t.type != 'commission_hold' && t.type != 'commission_release')
            .toList();
        _payouts = results[2] as List<PayoutItem>;
        _loading = false;
        _error = false;
      });
    } catch (_) {
      if (!mounted) return;
      setState(() {
        _loading = false;
        _error = _credit == null;
      });
    }
  }

  Future<void> _openRecharge({int? suggested}) async {
    final credit = _credit;
    final amount = await showRechargeSheet(
      context,
      minimum: credit?.minRecharge ?? 2000,
      suggested: suggested,
    );
    if (amount == null || !mounted) return;

    try {
      final start = await _repository.startRecharge(amount);
      final opened = await launchUrl(Uri.parse(start.checkoutUrl), mode: LaunchMode.externalApplication);
      if (!mounted) return;
      if (!opened) {
        _snack('Impossible d’ouvrir la page de paiement. Réessayez.');
        return;
      }
      setState(() {
        _pendingRechargeId = start.id;
        _pendingAmount = amount;
      });
      _pollUntil = DateTime.now().add(const Duration(minutes: 5));
      _poll?.cancel();
      _poll = Timer.periodic(const Duration(seconds: 4), (_) => _checkRecharge());
    } on ApiException catch (e) {
      if (!mounted) return;
      if (e.code == 'recharge_unavailable') {
        await showInfoSheet(context, title: 'Recharge par l’équipe Bokkoo', message: e.message);
      } else {
        _snack(e.message);
      }
    } catch (_) {
      if (mounted) _snack('La recharge n’a pas pu démarrer. Réessayez.');
    }
  }

  Future<void> _checkRecharge() async {
    final id = _pendingRechargeId;
    if (id == null) return;
    if (_pollUntil != null && DateTime.now().isAfter(_pollUntil!)) _poll?.cancel();
    try {
      final status = await _repository.rechargeStatus(id);
      if (!mounted || status == 'pending' || _pendingRechargeId != id) return;
      _poll?.cancel();
      setState(() => _pendingRechargeId = null);
      if (status == 'paid') {
        _snack('Crédit rechargé : +${formatFcfa(_pendingAmount)}');
        DataRefresh.instance.notify();
      } else {
        _snack('Paiement annulé : votre crédit n’a pas changé.');
      }
      _load(silent: true);
    } catch (_) {
      // Réseau momentané : le prochain passage réessaie.
    }
  }

  Future<void> _openPayout() async {
    final credit = _credit;
    if (credit == null) return;
    final done = await showPayoutSheet(context, credit: credit, repository: _repository);
    if (done == true && mounted) {
      _snack('Demande envoyée : l’argent arrivera sur votre Wave après validation par l’équipe.');
      _load(silent: true);
    }
  }

  void _snack(String message) {
    ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(message)));
  }

  @override
  Widget build(BuildContext context) {
    final credit = _credit;
    final user = context.watch<AppProvider>().user;
    return Scaffold(
      backgroundColor: AppColors.background,
      appBar: BrandAppBar(
        title: 'Mon crédit',
        onBack: () => context.canPop() ? context.pop() : context.go('/home'),
      ),
      body: SafeArea(
        top: false,
        child: RefreshIndicator(
          color: AppColors.primary,
          onRefresh: _load,
          child: _loading && credit == null
              ? const _CreditSkeleton()
              : _error || credit == null
                  ? _ErrorState(onRetry: _load)
                  : ListView(
                      padding: const EdgeInsets.fromLTRB(20, 16, 20, 32),
                      children: [
                        _BalanceCard(credit: credit),
                        if (user != null && !user.isApprovedDriver && !user.isPendingReview) ...[
                          // Pas encore validé : le cadeau de bienvenue, pas d'alerte de crédit.
                          const SizedBox(height: 12),
                          WelcomeBonusInvite(
                            rejected: user.isRejectedDriver,
                            onAction: () => context.push('/profile/identity'),
                          ),
                        ] else if (user?.isApprovedDriver == true && (credit.isEmpty || credit.isLow)) ...[
                          const SizedBox(height: 12),
                          _CreditBanner(empty: credit.isEmpty),
                        ],
                        if (_pendingRechargeId != null) ...[
                          const SizedBox(height: 12),
                          _PendingRecharge(amount: _pendingAmount, onCheck: _checkRecharge),
                        ],
                        const SizedBox(height: 16),
                        Row(
                          children: [
                            Expanded(
                              flex: 3,
                              child: GlowButton(
                                label: 'Recharger',
                                leadingIcon: Icons.add_rounded,
                                onPressed: () => _openRecharge(),
                              ),
                            ),
                            const SizedBox(width: 12),
                            Expanded(
                              flex: 2,
                              child: NeuButton(label: 'Retirer', onPressed: _openPayout),
                            ),
                          ],
                        ),
                        for (final payout in _payouts.where((p) => p.status == 'pending')) ...[
                          const SizedBox(height: 12),
                          _PendingPayout(payout: payout),
                        ],
                        const SizedBox(height: 20),
                        _HowItWorks(credit: credit),
                        const SizedBox(height: 24),
                        Text('Historique', style: AppTextStyles.title2),
                        const SizedBox(height: 10),
                        if (_history.isEmpty)
                          Text(
                            'Vos recharges, commissions et retraits apparaîtront ici.',
                            style: AppTextStyles.body.copyWith(color: AppColors.textSecondary),
                          )
                        else
                          NeuBox(
                            padding: EdgeInsets.zero,
                            child: Column(
                              children: [
                                for (var i = 0; i < _history.length; i++) ...[
                                  if (i > 0) const Divider(height: 1, color: AppColors.border),
                                  _HistoryRow(item: _history[i]),
                                ],
                              ],
                            ),
                          ),
                      ],
                    ),
        ),
      ),
    );
  }
}

class _BalanceCard extends StatelessWidget {
  final DriverCredit credit;

  const _BalanceCard({required this.credit});

  @override
  Widget build(BuildContext context) {
    final days = credit.bonusDaysLeft;
    final white70 = Colors.white.withValues(alpha: 0.78);
    Widget line(String label, String value, {String? hint}) => Padding(
          padding: const EdgeInsets.only(top: 10),
          child: Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(label, style: AppTextStyles.body.copyWith(color: Colors.white)),
                    if (hint != null) Text(hint, style: AppTextStyles.caption.copyWith(color: white70)),
                  ],
                ),
              ),
              Text(value, style: AppTextStyles.bodySemibold.copyWith(color: Colors.white)),
            ],
          ),
        );

    return Semantics(
      container: true,
      label: 'Crédit disponible ${formatFcfa(credit.available)}',
      child: Container(
        width: double.infinity,
        padding: const EdgeInsets.fromLTRB(20, 20, 20, 18),
        decoration: BoxDecoration(color: AppColors.brand, borderRadius: BorderRadius.circular(20)),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text('Crédit disponible', style: AppTextStyles.body.copyWith(color: white70)),
            const SizedBox(height: 4),
            FittedBox(
              fit: BoxFit.scaleDown,
              alignment: Alignment.centerLeft,
              child: Text(
                formatFcfa(credit.available),
                style: AppTextStyles.display.copyWith(color: Colors.white, fontSize: 32),
              ),
            ),
            const SizedBox(height: 6),
            const Divider(color: Colors.white24, height: 16),
            line('Rechargé', formatFcfa(credit.balance), hint: 'Retirable'),
            if (credit.bonus > 0)
              line(
                'Bonus de bienvenue',
                formatFcfa(credit.bonus),
                hint: days <= 1 ? 'Expire aujourd’hui' : 'Encore $days jours · utilisé en premier',
              ),
            if (credit.held > 0)
              line('Réservé', formatFcfa(credit.held), hint: 'Commissions de vos passagers acceptés'),
          ],
        ),
      ),
    );
  }
}

class _CreditBanner extends StatelessWidget {
  final bool empty;

  const _CreditBanner({required this.empty});

  @override
  Widget build(BuildContext context) {
    final color = empty ? AppColors.danger : AppColors.amber;
    return Container(
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: empty ? AppColors.dangerSurface : AppColors.amberSurface,
        borderRadius: BorderRadius.circular(14),
      ),
      child: Row(
        children: [
          Icon(empty ? Icons.block_rounded : Icons.warning_amber_rounded, color: color),
          const SizedBox(width: 10),
          Expanded(
            child: Text(
              empty
                  ? 'Crédit épuisé : rechargez pour accepter de nouveaux passagers.'
                  : 'Crédit bientôt épuisé : pensez à recharger.',
              style: AppTextStyles.bodySemibold.copyWith(color: color),
            ),
          ),
        ],
      ),
    );
  }
}

class _PendingRecharge extends StatelessWidget {
  final int amount;
  final VoidCallback onCheck;

  const _PendingRecharge({required this.amount, required this.onCheck});

  @override
  Widget build(BuildContext context) {
    return NeuBox(
      child: Row(
        children: [
          const SizedBox(width: 20, height: 20, child: CircularProgressIndicator(strokeWidth: 2)),
          const SizedBox(width: 12),
          Expanded(
            child: Text(
              'Paiement de ${formatFcfa(amount)} en cours. Revenez ici une fois payé sur Wave.',
              style: AppTextStyles.body,
            ),
          ),
          TextButton(onPressed: onCheck, child: const Text('Vérifier')),
        ],
      ),
    );
  }
}

class _PendingPayout extends StatelessWidget {
  final PayoutItem payout;

  const _PendingPayout({required this.payout});

  @override
  Widget build(BuildContext context) {
    return NeuBox(
      child: Row(
        children: [
          const Icon(Icons.schedule_rounded, color: AppColors.textSecondary),
          const SizedBox(width: 12),
          Expanded(
            child: Text(
              'Retrait de ${formatFcfa(payout.amount)} en cours d’envoi sur votre Wave.',
              style: AppTextStyles.body,
            ),
          ),
        ],
      ),
    );
  }
}

class _HowItWorks extends StatelessWidget {
  final DriverCredit credit;

  const _HowItWorks({required this.credit});

  @override
  Widget build(BuildContext context) {
    final c = credit.commission;
    final rule = c == null || c.pct <= 0
        ? 'Bokkoo ne prend pas de commission pour le moment.'
        : '${NumberFormat('#,##0.##', 'fr_FR').format(c.pct)} % du prix de chaque place, entre ${formatFcfa(c.min)} et ${formatFcfa(c.max)}.';
    Widget point(IconData icon, String text) => Padding(
          padding: const EdgeInsets.only(top: 10),
          child: Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Icon(icon, size: 20, color: AppColors.primary),
              const SizedBox(width: 10),
              Expanded(child: Text(text, style: AppTextStyles.body)),
            ],
          ),
        );

    return NeuBox(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text('Comment ça marche', style: AppTextStyles.bodyLargeSemibold),
          point(Icons.payments_outlined, 'Vos passagers vous paient en espèces, comme d’habitude.'),
          point(Icons.percent_rounded, 'Commission Bokkoo : $rule'),
          point(Icons.lock_clock_outlined, 'Elle est réservée quand vous acceptez un passager et prise seulement s’il voyage. Annulation ou absence : elle vous est rendue.'),
          point(Icons.account_balance_wallet_outlined, 'Le crédit rechargé se retire une fois par semaine ; le bonus ne se retire pas.'),
        ],
      ),
    );
  }
}

class _HistoryRow extends StatelessWidget {
  final WalletTransaction item;

  const _HistoryRow({required this.item});

  @override
  Widget build(BuildContext context) {
    final d = item.display;
    final color = d.sign > 0 ? AppColors.success : (d.sign < 0 ? AppColors.textPrimary : AppColors.textSecondary);
    final prefix = d.sign > 0 ? '+' : (d.sign < 0 ? '−' : '');
    final date = DateFormat('d MMM · HH:mm', 'fr_FR').format(item.createdAt);
    return Padding(
      padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
      child: Row(
        children: [
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(d.label, style: AppTextStyles.bodySemibold),
                const SizedBox(height: 2),
                Text(
                  item.tripLabel == null ? date : '${item.tripLabel} · $date',
                  style: AppTextStyles.caption,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                ),
              ],
            ),
          ),
          const SizedBox(width: 12),
          Text('$prefix${formatFcfa(item.amount)}', style: AppTextStyles.bodySemibold.copyWith(color: color)),
        ],
      ),
    );
  }
}

class _ErrorState extends StatelessWidget {
  final Future<void> Function() onRetry;

  const _ErrorState({required this.onRetry});

  @override
  Widget build(BuildContext context) {
    return ListView(
      padding: const EdgeInsets.fromLTRB(20, 40, 20, 24),
      children: [
        Text('Impossible de charger votre crédit.', style: AppTextStyles.bodyLargeSemibold),
        const SizedBox(height: 12),
        NeuButton(label: 'Réessayer', onPressed: onRetry),
      ],
    );
  }
}

class _CreditSkeleton extends StatelessWidget {
  const _CreditSkeleton();

  @override
  Widget build(BuildContext context) {
    return const Padding(
      padding: EdgeInsets.fromLTRB(20, 16, 20, 24),
      child: Column(
        children: [
          SkeletonBox(height: 170),
          SizedBox(height: 16),
          SkeletonBox(height: 56),
          SizedBox(height: 20),
          SkeletonBox(height: 150),
        ],
      ),
    );
  }
}
