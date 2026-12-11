import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:go_router/go_router.dart';
import 'package:intl/intl.dart';
import 'package:provider/provider.dart';

import '../../../core/network/api_exception.dart';
import '../../../core/theme/app_colors.dart';
import '../../../core/theme/app_text_styles.dart';
import '../../../core/widgets/glow.dart';
import '../../../core/widgets/trip_card.dart' show formatFcfa;
import '../../../providers/app_provider.dart';
import '../../../services/wallet_repository.dart';

const _rechargeChoices = [2000, 5000, 10000, 20000];

/// Feuille du bas avec poignée, marges et défilement au-dessus du clavier.
Future<T?> _sheet<T>(BuildContext context, Widget child) {
  return showModalBottomSheet<T>(
    context: context,
    isScrollControlled: true,
    showDragHandle: true,
    backgroundColor: AppColors.surface,
    builder: (context) => Padding(
      padding: EdgeInsets.only(bottom: MediaQuery.viewInsetsOf(context).bottom),
      child: SafeArea(
        top: false,
        child: SingleChildScrollView(
          padding: const EdgeInsets.fromLTRB(20, 0, 20, 20),
          child: child,
        ),
      ),
    ),
  );
}

/// Choix du montant à recharger ; renvoie le montant, ou null si annulé.
Future<int?> showRechargeSheet(BuildContext context, {required int minimum, int? suggested}) {
  return _sheet<int>(context, _RechargeSheet(minimum: minimum, suggested: suggested));
}

class _RechargeSheet extends StatefulWidget {
  final int minimum;
  final int? suggested;

  const _RechargeSheet({required this.minimum, this.suggested});

  @override
  State<_RechargeSheet> createState() => _RechargeSheetState();
}

class _RechargeSheetState extends State<_RechargeSheet> {
  late int? _choice;
  final _other = TextEditingController();

  @override
  void initState() {
    super.initState();
    final suggested = widget.suggested;
    if (suggested != null && !_rechargeChoices.contains(suggested)) {
      _choice = null;
      _other.text = '$suggested';
    } else {
      _choice = suggested ?? 5000;
    }
  }

  @override
  void dispose() {
    _other.dispose();
    super.dispose();
  }

  int? get _amount => _choice ?? int.tryParse(_other.text.replaceAll(RegExp(r'\D'), ''));

  @override
  Widget build(BuildContext context) {
    final amount = _amount;
    final tooLow = amount != null && amount < widget.minimum;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Text('Recharger mon crédit', style: AppTextStyles.title1),
        const SizedBox(height: 6),
        Text(
          'Payez par Wave. Les frais sont offerts par Bokkoo : vous recevez le montant entier.',
          style: AppTextStyles.body.copyWith(color: AppColors.textSecondary),
        ),
        const SizedBox(height: 18),
        Wrap(
          spacing: 10,
          runSpacing: 10,
          children: [
            for (final value in _rechargeChoices)
              ChoiceChip(
                label: Text(formatFcfa(value)),
                selected: _choice == value,
                onSelected: (_) => setState(() {
                  _choice = value;
                  _other.clear();
                }),
              ),
          ],
        ),
        const SizedBox(height: 14),
        TextField(
          key: const ValueKey('recharge-other'),
          controller: _other,
          keyboardType: TextInputType.number,
          inputFormatters: [FilteringTextInputFormatter.digitsOnly],
          decoration: InputDecoration(
            labelText: 'Autre montant (FCFA)',
            helperText: 'Minimum ${formatFcfa(widget.minimum)}',
            errorText: tooLow ? 'Minimum ${formatFcfa(widget.minimum)}' : null,
          ),
          onChanged: (_) => setState(() => _choice = null),
        ),
        const SizedBox(height: 20),
        GlowButton(
          label: amount == null || tooLow ? 'Choisissez un montant' : 'Payer ${formatFcfa(amount)} avec Wave',
          onPressed: amount == null || tooLow ? null : () => Navigator.of(context).pop(amount),
        ),
      ],
    );
  }
}

/// Retrait du crédit rechargé vers Wave ; renvoie true si la demande est partie.
Future<bool?> showPayoutSheet(BuildContext context, {required DriverCredit credit, required WalletRepository repository}) {
  final phone = context.read<AppProvider>().user?.phoneNumber ?? '';
  return _sheet<bool>(context, _PayoutSheet(credit: credit, repository: repository, phone: phone));
}

class _PayoutSheet extends StatefulWidget {
  final DriverCredit credit;
  final WalletRepository repository;
  final String phone;

  const _PayoutSheet({required this.credit, required this.repository, required this.phone});

  @override
  State<_PayoutSheet> createState() => _PayoutSheetState();
}

class _PayoutSheetState extends State<_PayoutSheet> {
  late final _amount = TextEditingController(text: '${widget.credit.withdrawable.floor()}');
  late final _phone = TextEditingController(
    text: widget.phone.replaceFirst(RegExp(r'^\+221'), ''),
  );
  bool _busy = false;
  String? _error;

  @override
  void dispose() {
    _amount.dispose();
    _phone.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    final amount = int.tryParse(_amount.text) ?? 0;
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      await widget.repository.requestPayout(amount: amount, phoneNumber: _phone.text);
      if (mounted) Navigator.of(context).pop(true);
    } on ApiException catch (e) {
      if (mounted) {
        setState(() {
          _busy = false;
          _error = e.message;
        });
      }
    } catch (_) {
      if (mounted) {
        setState(() {
          _busy = false;
          _error = 'La demande n’a pas pu partir. Réessayez.';
        });
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final credit = widget.credit;
    final next = credit.nextPayoutAt;
    final tooSmall = credit.withdrawable < credit.minPayout;

    final String? blocker = next != null
        ? 'Un retrait par semaine : le prochain sera possible le ${DateFormat('d MMMM à HH:mm', 'fr_FR').format(next)}.'
        : tooSmall
            ? 'Il faut au moins ${formatFcfa(credit.minPayout)} de crédit rechargé pour retirer. Le bonus ne se retire pas.'
            : null;

    final amount = int.tryParse(_amount.text) ?? 0;
    final valid = blocker == null && amount >= credit.minPayout && amount <= credit.withdrawable && _phone.text.replaceAll(RegExp(r'\D'), '').length >= 9;

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Text('Retirer mon crédit', style: AppTextStyles.title1),
        const SizedBox(height: 6),
        Text(
          'Vous pouvez retirer jusqu’à ${formatFcfa(credit.withdrawable)}, une fois par semaine. Le bonus et les commissions réservées restent sur votre compte.',
          style: AppTextStyles.body.copyWith(color: AppColors.textSecondary),
        ),
        const SizedBox(height: 18),
        if (blocker != null)
          Text(blocker, style: AppTextStyles.bodySemibold)
        else ...[
          TextField(
            key: const ValueKey('payout-amount'),
            controller: _amount,
            keyboardType: TextInputType.number,
            inputFormatters: [FilteringTextInputFormatter.digitsOnly],
            decoration: InputDecoration(
              labelText: 'Montant (FCFA)',
              helperText: 'Entre ${formatFcfa(credit.minPayout)} et ${formatFcfa(credit.withdrawable)}',
            ),
            onChanged: (_) => setState(() => _error = null),
          ),
          const SizedBox(height: 12),
          TextField(
            key: const ValueKey('payout-phone'),
            controller: _phone,
            keyboardType: TextInputType.phone,
            decoration: const InputDecoration(labelText: 'Numéro Wave', prefixText: '+221 '),
            onChanged: (_) => setState(() => _error = null),
          ),
        ],
        if (_error != null) ...[
          const SizedBox(height: 12),
          Text(_error!, style: AppTextStyles.body.copyWith(color: AppColors.danger)),
        ],
        const SizedBox(height: 20),
        GlowButton(
          label: 'Demander le retrait',
          isLoading: _busy,
          onPressed: valid && !_busy ? _submit : null,
        ),
      ],
    );
  }
}

/// Message simple avec un bouton « Compris ».
Future<void> showInfoSheet(BuildContext context, {required String title, required String message}) {
  return _sheet<void>(
    context,
    Builder(
      builder: (context) => Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Text(title, style: AppTextStyles.title1),
          const SizedBox(height: 10),
          Text(message, style: AppTextStyles.bodyLarge),
          const SizedBox(height: 20),
          GlowButton(label: 'Compris', onPressed: () => Navigator.of(context).pop()),
        ],
      ),
    ),
  );
}

/// Le message du serveur commence par « Crédit insuffisant : », déjà en titre.
String _withoutTitle(String message) {
  final rest = message.replaceFirst(RegExp(r'^Crédit insuffisant\s*:\s*'), '');
  return rest.isEmpty ? message : rest[0].toUpperCase() + rest.substring(1);
}

/// Acceptation refusée faute de crédit : explique et propose de recharger.
Future<void> showInsufficientCreditSheet(BuildContext context, ApiException error) {
  final suggested = int.tryParse('${error.body?['suggested_recharge'] ?? ''}');
  return _sheet<void>(
    context,
    Builder(
      builder: (sheetContext) => Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          const Icon(Icons.account_balance_wallet_outlined, size: 40, color: AppColors.primary),
          const SizedBox(height: 12),
          Text('Crédit insuffisant', style: AppTextStyles.title1, textAlign: TextAlign.center),
          const SizedBox(height: 8),
          Text(
            _withoutTitle(error.message),
            style: AppTextStyles.bodyLarge,
            textAlign: TextAlign.center,
          ),
          const SizedBox(height: 20),
          GlowButton(
            label: 'Recharger mon crédit',
            onPressed: () {
              Navigator.of(sheetContext).pop();
              context.push('/driver/credit${suggested != null ? '?recharge=$suggested' : ''}');
            },
          ),
          const SizedBox(height: 8),
          TextButton(onPressed: () => Navigator.of(sheetContext).pop(), child: const Text('Plus tard')),
        ],
      ),
    ),
  );
}
