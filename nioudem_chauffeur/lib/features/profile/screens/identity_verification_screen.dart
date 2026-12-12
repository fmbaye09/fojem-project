import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:go_router/go_router.dart';
import 'package:provider/provider.dart';
import '../../../core/network/api_exception.dart';
import '../../../core/theme/app_colors.dart';
import '../../../core/widgets/glow.dart';
import '../../../core/theme/app_spacing.dart';
import '../../../core/theme/app_text_styles.dart';
import '../../../core/widgets/animated_brand_logo.dart';
import '../../../core/widgets/fojem_button.dart';
import '../../../core/widgets/fojem_text_field.dart';
import '../../../core/widgets/image_source_sheet.dart';
import '../../../core/widgets/option_sheet.dart';
import '../../../core/widgets/skeleton_loader.dart';
import '../../../models/app_user.dart';
import '../../../models/driver_document.dart';
import '../../../models/vehicle.dart';
import '../../../providers/app_provider.dart';
import '../../../services/driver_document_repository.dart';

/// Formulaire d'activation chauffeur (route `/profile/identity`) :
/// Découpé en 2 phases distinctes :
/// 1. Phase 1 : Identité du chauffeur (CNI et permis recto/verso, selfie permis, contact d'urgence).
/// 2. Phase 2 : Enregistrement du premier véhicule (Champs véhicule + Carte grise + Photos véhicule + Selfie carte grise).
/// Le chauffeur peut aussi enregistrer son identité et ajouter un véhicule ultérieurement.
class IdentityVerificationScreen extends StatefulWidget {
  const IdentityVerificationScreen({super.key});

  @override
  State<IdentityVerificationScreen> createState() => _IdentityVerificationScreenState();
}

class _IdentityVerificationScreenState extends State<IdentityVerificationScreen> {
  final _repository = DriverDocumentRepository();

  int _step = 0; // 0: Chauffeur (Identité), 1: Véhicule
  /// Une liste neuve par étape (clé) qui part du haut : `keepScrollOffset`
  /// à false pour ne jamais reprendre la position de l'autre étape.
  final _scroll = ScrollController(keepScrollOffset: false);

  /// Part du dossier envoyée (0 → 1) pendant l'envoi.
  double _sent = 0;
  bool _sendingIdentityOnly = false;

  static const _identityTypes = [
    DriverDocumentType.cniRecto,
    DriverDocumentType.cniVerso,
    DriverDocumentType.permisRecto,
    DriverDocumentType.permisVerso,
    DriverDocumentType.selfiePermis,
  ];

  static const _vehicleTypes = [
    DriverDocumentType.carteGrise,
    DriverDocumentType.vehiculeAvant,
    DriverDocumentType.vehiculeArriere,
    DriverDocumentType.vehiculeGauche,
    DriverDocumentType.vehiculeDroite,
    DriverDocumentType.selfieCarteGrise,
  ];

  final _brandController = TextEditingController();
  final _modelController = TextEditingController();
  final _colorController = TextEditingController();
  final _plateController = TextEditingController();
  final _emergencyNameController = TextEditingController();
  final _emergencyPhoneController = TextEditingController();
  VehicleType _type = VehicleType.septPlaces;

  bool _isLoading = true;
  bool _isSubmitting = false;
  String? _loadError;
  Map<DriverDocumentType, DriverDocument> _documents = const {};

  /// Photos choisies dans ce formulaire, pas encore envoyées.
  final Map<DriverDocumentType, PickedImage> _picked = {};

  bool get _needsVehicle =>
      context.read<AppProvider>().user?.driverStatus != DriverVerificationStatus.approved;

  /// Contact d'urgence obligatoire : nom et numéro (9 chiffres au moins).
  bool get _emergencyValid =>
      _emergencyNameController.text.trim().length >= 2 &&
      _emergencyPhoneController.text.replaceAll(RegExp(r'\D'), '').length >= 9;

  bool get _identityValid =>
      _emergencyValid &&
      _identityTypes.every(
        (t) => _picked.containsKey(t) || _documents.containsKey(t),
      );

  bool get _hasAnyIdentityPicked => _identityTypes.any(
        (t) => _picked.containsKey(t) || _documents.containsKey(t),
      );

  bool get _vehicleFieldsValid =>
      !_needsVehicle ||
      (_brandController.text.trim().isNotEmpty &&
          _modelController.text.trim().isNotEmpty &&
          _colorController.text.trim().isNotEmpty &&
          _plateController.text.trim().isNotEmpty);

  bool get _vehicleDocsValid =>
      !_needsVehicle ||
      _vehicleTypes.every(
        (t) => _picked.containsKey(t) || _documents.containsKey(t),
      );

  bool get _canSubmitFull =>
      _identityValid && _vehicleFieldsValid && _vehicleDocsValid && !_isSubmitting;

  @override
  void initState() {
    super.initState();
    _load();
  }

  @override
  void dispose() {
    _brandController.dispose();
    _modelController.dispose();
    _colorController.dispose();
    _plateController.dispose();
    _emergencyNameController.dispose();
    _emergencyPhoneController.dispose();
    _scroll.dispose();
    super.dispose();
  }

  /// Change d'étape et repart du haut du formulaire : la liste a une clé par
  /// étape, elle est donc recréée en haut. (Un simple `jumpTo(0)` ne suffit
  /// pas : la liste garde les hauteurs de l'ancienne étape et corrige sa
  /// position, la nouvelle s'ouvrait décalée.) Le clavier se ferme aussi.
  void _goToStep(int step) {
    FocusManager.instance.primaryFocus?.unfocus();
    setState(() => _step = step);
  }

  Future<void> _load() async {
    setState(() {
      _isLoading = true;
      _loadError = null;
    });
    try {
      final data = await _repository.fetch();
      if (!mounted) return;
      _documents = {for (final d in data.documents) d.type: d};
      _prefillVehicle(data.vehicle);
      _emergencyNameController.text = data.emergencyContact?.name ?? '';
      _emergencyPhoneController.text = data.emergencyContact?.phone ?? '';
      setState(() => _isLoading = false);
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _isLoading = false;
        _loadError = e is ApiException
            ? e.message
            : 'Impossible de charger le formulaire. Réessayez.';
      });
    }
  }

  void _prefillVehicle(Map<String, String> v) {
    _brandController.text = v['brand'] ?? '';
    _modelController.text = v['model'] ?? '';
    _colorController.text = v['color'] ?? '';
    _plateController.text = v['plate_number'] ?? '';
    final seats = int.tryParse(v['seat_count'] ?? '');
    if (seats != null) {
      _type = VehicleType.values.firstWhere(
        (t) => t.passengerSeatCount == seats,
        orElse: () => VehicleType.septPlaces,
      );
    }
  }

  Future<void> _pickType() async {
    final chosen = await showOptionSheet<VehicleType>(
      context,
      title: 'Type de véhicule',
      options: [for (final t in VehicleType.values) (t, t.label)],
      selected: _type,
    );
    if (chosen != null) setState(() => _type = chosen);
  }

  Future<void> _pickPhoto(DriverDocumentType type) async {
    final picked = await pickImageWithSourceSheet(context, title: type.label);
    if (picked == null || !mounted) return;
    setState(() => _picked[type] = picked);
  }

  Future<void> _submit({bool identityOnly = false}) async {
    setState(() {
      _isSubmitting = true;
      _sent = 0;
      _sendingIdentityOnly = identityOnly;
    });
    final needsVehicle = !identityOnly && _needsVehicle;
    try {
      final relevantTypes = identityOnly ? _identityTypes : DriverDocumentType.values;
      final filesToSend = <DriverDocumentType, OnboardingFile>{
        for (final e in _picked.entries)
          if (relevantTypes.contains(e.key))
            e.key: OnboardingFile(bytes: e.value.bytes, filename: e.value.filename),
      };

      await _repository.submit(
        brand: needsVehicle ? _brandController.text.trim() : null,
        model: needsVehicle ? _modelController.text.trim() : null,
        color: needsVehicle ? _colorController.text.trim() : null,
        plateNumber: needsVehicle ? _plateController.text.trim() : null,
        seatCount: needsVehicle ? _type.passengerSeatCount : null,
        emergencyContactName: _emergencyNameController.text.trim(),
        emergencyContactPhone: _emergencyPhoneController.text.trim(),
        files: filesToSend,
        onProgress: (sent) {
          if (mounted) setState(() => _sent = sent);
        },
      );
      if (!mounted) return;
      await context.read<AppProvider>().refreshUser();
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(
            identityOnly
                ? 'Identité enregistrée. Vous pourrez ajouter un véhicule à tout moment.'
                : 'Informations envoyées. Votre dossier est en cours de vérification.',
          ),
        ),
      );
      context.go('/home');
    } catch (e) {
      if (!mounted) return;
      setState(() => _isSubmitting = false);
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(e is ApiException ? e.message : 'Échec de l’envoi. Réessayez.'),
        ),
      );
    }
  }

  @override
  Widget build(BuildContext context) {
    // Pendant l'envoi, un écran d'attente remplace le formulaire, sans
    // bouton : il disparaît de lui-même à la fin (accueil, ou retour au
    // formulaire si l'envoi échoue).
    if (_isSubmitting) {
      return _SendingScreen(sent: _sent, identityOnly: _sendingIdentityOnly);
    }
    final needsVehicle = _needsVehicle;
    final isStep0 = _step == 0;

    return Scaffold(
      backgroundColor: AppColors.background,
      appBar: BrandAppBar(title: isStep0 ? 'Vérification d’identité' : 'Informations du véhicule', onBack: () {
            if (_step == 1) {
              _goToStep(0);
            } else if (context.canPop()) {
              context.pop();
            } else {
              context.go('/home');
            }
          }),
      body: SafeArea(
        top: false,
        child: _isLoading
            ? const _FormSkeleton()
            : _loadError != null
                ? _LoadError(message: _loadError!, onRetry: _load)
                : Column(
                    children: [
                      _PhaseStepBar(
                        currentStep: _step,
                        onStepTapped: (step) {
                          if (step == 0) {
                            _goToStep(0);
                          } else if (_identityValid) {
                            _goToStep(1);
                          } else {
                            ScaffoldMessenger.of(context).showSnackBar(
                              const SnackBar(
                                content: Text('Complétez d\'abord vos documents d\'identité et votre contact d\'urgence.'),
                              ),
                            );
                          }
                        },
                        step1Done: _identityValid,
                        step2Done: _vehicleFieldsValid && _vehicleDocsValid,
                      ),
                      Expanded(
                        child: ListView(
                          key: ValueKey(_step),
                          controller: _scroll,
                          padding: const EdgeInsets.fromLTRB(20, 16, 20, 24),
                          children: [
                            if (isStep0) ...[
                              const _SectionHeader(
                                icon: Icons.badge_outlined,
                                title: 'Phase 1 : Identité du chauffeur',
                                subtitle:
                                    'Photographiez votre carte d’identité et votre permis de conduire (recto et verso), prenez un selfie en tenant votre permis, et indiquez un contact d’urgence.',
                              ),
                              const SizedBox(height: 18),
                              for (final type in _identityTypes) ...[
                                _PhotoField(
                                  type: type,
                                  document: _documents[type],
                                  picked: _picked[type]?.bytes,
                                  onTap: _isSubmitting ? null : () => _pickPhoto(type),
                                ),
                                const SizedBox(height: 16),
                              ],
                              const SizedBox(height: 6),
                              const _TipCard(
                                message:
                                    'Photos nettes, bien éclairées, document entier visible. Formats acceptés : JPG ou PNG.',
                              ),
                              const SizedBox(height: 22),
                              Text(
                                'Contact d’urgence',
                                style: AppTextStyles.title2.copyWith(fontSize: 16),
                              ),
                              const SizedBox(height: 4),
                              Text(
                                'Un proche à prévenir en cas de problème pendant un trajet. Visible uniquement par l’équipe Bokkoo.',
                                style: AppTextStyles.caption,
                              ),
                              const SizedBox(height: 12),
                              FojemTextField(
                                label: 'Nom du contact',
                                hint: 'Fatou Diop',
                                controller: _emergencyNameController,
                                onChanged: (_) => setState(() {}),
                              ),
                              const SizedBox(height: 16),
                              FojemTextField(
                                label: 'Téléphone du contact',
                                hint: '77 123 45 67',
                                controller: _emergencyPhoneController,
                                keyboardType: TextInputType.phone,
                                textInputAction: TextInputAction.done,
                                onChanged: (_) => setState(() {}),
                              ),
                            ] else ...[
                              const _SectionHeader(
                                icon: Icons.directions_car_outlined,
                                title: 'Phase 2 : Informations du véhicule',
                                subtitle:
                                    'Renseignez votre premier véhicule de transport. Vous pourrez en ajouter d’autres plus tard dans « Mes véhicules ».',
                              ),
                              const SizedBox(height: 18),
                              if (needsVehicle) ...[
                                _SelectField(
                                  label: 'Type de véhicule',
                                  value: _type.label,
                                  icon: Icons.directions_car_filled_outlined,
                                  onTap: _pickType,
                                ),
                                const SizedBox(height: 16),
                                FojemTextField(
                                  label: 'Marque',
                                  hint: 'Toyota',
                                  controller: _brandController,
                                  onChanged: (_) => setState(() {}),
                                ),
                                const SizedBox(height: 16),
                                FojemTextField(
                                  label: 'Modèle',
                                  hint: 'Avanza',
                                  controller: _modelController,
                                  onChanged: (_) => setState(() {}),
                                ),
                                const SizedBox(height: 16),
                                FojemTextField(
                                  label: 'Couleur',
                                  hint: 'Gris',
                                  controller: _colorController,
                                  onChanged: (_) => setState(() {}),
                                ),
                                const SizedBox(height: 16),
                                FojemTextField(
                                  label: 'Plaque d’immatriculation',
                                  hint: 'DK-1234-AB',
                                  controller: _plateController,
                                  textInputAction: TextInputAction.done,
                                  onChanged: (_) => setState(() {}),
                                ),
                                const SizedBox(height: 20),
                              ],
                              Text(
                                'Documents et photos du véhicule',
                                style: AppTextStyles.title2.copyWith(fontSize: 16),
                              ),
                              const SizedBox(height: 12),
                              for (final type in _vehicleTypes) ...[
                                _PhotoField(
                                  type: type,
                                  document: _documents[type],
                                  picked: _picked[type]?.bytes,
                                  onTap: _isSubmitting ? null : () => _pickPhoto(type),
                                ),
                                const SizedBox(height: 16),
                              ],
                              const SizedBox(height: 6),
                              const _TipCard(
                                message:
                                    'Veillez à ce que la carte grise et les 4 faces de votre voiture soient clairement visibles.',
                              ),
                            ],
                          ],
                        ),
                      ),
                      Padding(
                        padding: const EdgeInsets.fromLTRB(20, 8, 20, 16),
                        child: Column(
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            if (isStep0) ...[
                              FojemButton.primary(
                                label: 'Continuer vers le véhicule',
                                suffixIcon: Icons.arrow_forward_rounded,
                                onPressed: _identityValid ? () => _goToStep(1) : null,
                              ),
                              if (_hasAnyIdentityPicked) ...[
                                const SizedBox(height: 10),
                                FojemButton.secondary(
                                  label: 'Enregistrer & ajouter la voiture plus tard',
                                  isLoading: _isSubmitting,
                                  onPressed: _isSubmitting ? null : () => _submit(identityOnly: true),
                                ),
                              ],
                            ] else ...[
                              FojemButton.primary(
                                label: 'Soumettre mon dossier complet',
                                prefixIcon: Icons.check_circle_outline_rounded,
                                isLoading: _isSubmitting,
                                onPressed: _canSubmitFull ? () => _submit(identityOnly: false) : null,
                              ),
                              const SizedBox(height: 10),
                              FojemButton.secondary(
                                label: 'Retour à l’étape identité',
                                onPressed: _isSubmitting ? null : () => _goToStep(0),
                              ),
                            ],
                          ],
                        ),
                      ),
                    ],
                  ),
      ),
    );
  }
}

// ─── Barre de progression des 2 phases ─────────────────────────────────────

class _PhaseStepBar extends StatelessWidget {
  final int currentStep;
  final ValueChanged<int> onStepTapped;
  final bool step1Done;
  final bool step2Done;

  const _PhaseStepBar({
    required this.currentStep,
    required this.onStepTapped,
    required this.step1Done,
    required this.step2Done,
  });

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 10),
      decoration: const BoxDecoration(
        color: AppColors.surface,
        border: Border(bottom: BorderSide(color: AppColors.border)),
      ),
      child: Row(
        children: [
          Expanded(
            child: _StepTab(
              stepNumber: 1,
              title: 'Identité',
              isActive: currentStep == 0,
              isDone: step1Done,
              onTap: () => onStepTapped(0),
            ),
          ),
          const Padding(
            padding: EdgeInsets.symmetric(horizontal: 8),
            child: Icon(Icons.chevron_right_rounded, size: 20, color: AppColors.textMuted),
          ),
          Expanded(
            child: _StepTab(
              stepNumber: 2,
              title: 'Véhicule',
              isActive: currentStep == 1,
              isDone: step2Done,
              onTap: () => onStepTapped(1),
            ),
          ),
        ],
      ),
    );
  }
}

class _StepTab extends StatelessWidget {
  final int stepNumber;
  final String title;
  final bool isActive;
  final bool isDone;
  final VoidCallback onTap;

  const _StepTab({
    required this.stepNumber,
    required this.title,
    required this.isActive,
    required this.isDone,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    final color = isActive
        ? AppColors.primary
        : (isDone ? AppColors.success : AppColors.textSecondary);

    return InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(8),
      child: Container(
        padding: const EdgeInsets.symmetric(vertical: 8, horizontal: 8),
        decoration: BoxDecoration(
          color: isActive ? AppColors.primarySurface : Colors.transparent,
          borderRadius: BorderRadius.circular(8),
        ),
        child: Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            Container(
              width: 22,
              height: 22,
              decoration: BoxDecoration(
                shape: BoxShape.circle,
                color: color,
              ),
              child: Center(
                child: isDone && !isActive
                    ? const Icon(Icons.check, size: 14, color: Colors.white)
                    : Text(
                        '$stepNumber',
                        style: const TextStyle(
                          color: Colors.white,
                          fontSize: 12,
                          fontWeight: FontWeight.bold,
                        ),
                      ),
              ),
            ),
            const SizedBox(width: 8),
            Expanded(
              child: Text(
                title,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: TextStyle(
                  color: color,
                  fontWeight: isActive ? FontWeight.w700 : FontWeight.w500,
                  fontSize: 13,
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _SectionHeader extends StatelessWidget {
  final IconData icon;
  final String title;
  final String subtitle;

  const _SectionHeader({
    required this.icon,
    required this.title,
    required this.subtitle,
  });

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: AppColors.primarySurface,
        borderRadius: BorderRadius.circular(14),
      ),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Container(
            padding: const EdgeInsets.all(8),
            decoration: BoxDecoration(
              color: AppColors.surface,
              borderRadius: BorderRadius.circular(10),
            ),
            child: Icon(icon, color: AppColors.primary, size: 24),
          ),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(title, style: AppTextStyles.bodyLargeSemibold.copyWith(fontSize: 16)),
                const SizedBox(height: 4),
                Text(
                  subtitle,
                  style: AppTextStyles.caption.copyWith(color: AppColors.textSecondary, height: 1.35),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

class _TipCard extends StatelessWidget {
  final String message;

  const _TipCard({required this.message});

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: AppColors.surface,
        borderRadius: BorderRadius.circular(10),
        border: Border.all(color: AppColors.border),
      ),
      child: Row(
        children: [
          const Icon(Icons.info_outline, size: 18, color: AppColors.textMuted),
          const SizedBox(width: 10),
          Expanded(
            child: Text(
              message,
              style: AppTextStyles.caption.copyWith(color: AppColors.textSecondary),
            ),
          ),
        ],
      ),
    );
  }
}

// ─── Champs (même gabarit que FojemTextField) ──────────────────────────────

class _FieldShell extends StatelessWidget {
  final String label;
  final VoidCallback? onTap;
  final Color borderColor;
  final Widget leading;
  final String text;
  final bool filled;
  final Widget trailing;
  final String? errorText;

  const _FieldShell({
    required this.label,
    required this.onTap,
    required this.leading,
    required this.text,
    required this.filled,
    required this.trailing,
    this.borderColor = AppColors.border,
    this.errorText,
  });

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(label, style: AppTextStyles.bodySemibold.copyWith(color: AppColors.textPrimary)),
        const SizedBox(height: AppSpacing.xs),
        InkWell(
          onTap: onTap,
          borderRadius: BorderRadius.circular(AppSpacing.borderRadiusMd),
          child: Container(
            constraints: const BoxConstraints(minHeight: 52),
            padding: const EdgeInsets.symmetric(horizontal: AppSpacing.md, vertical: 8),
            decoration: BoxDecoration(
              color: AppColors.surface,
              borderRadius: BorderRadius.circular(AppSpacing.borderRadiusMd),
              border: Border.all(color: borderColor),
            ),
            child: Row(
              children: [
                leading,
                const SizedBox(width: AppSpacing.sm),
                Expanded(
                  child: Text(
                    text,
                    style: AppTextStyles.bodyLarge.copyWith(
                      color: filled ? AppColors.textPrimary : AppColors.textMuted,
                    ),
                  ),
                ),
                trailing,
              ],
            ),
          ),
        ),
        if (errorText != null) ...[
          const SizedBox(height: AppSpacing.xs),
          Row(
            children: [
              const Icon(Icons.error_outline, size: 14, color: AppColors.danger),
              const SizedBox(width: 4),
              Expanded(
                child: Text(
                  errorText!,
                  style: AppTextStyles.caption.copyWith(color: AppColors.danger),
                ),
              ),
            ],
          ),
        ],
      ],
    );
  }
}

class _SelectField extends StatelessWidget {
  final String label;
  final String value;
  final IconData icon;
  final VoidCallback onTap;

  const _SelectField({
    required this.label,
    required this.value,
    required this.icon,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    return _FieldShell(
      label: label,
      onTap: onTap,
      leading: Icon(icon, size: 20, color: AppColors.textSecondary),
      text: value,
      filled: true,
      trailing: const Icon(Icons.expand_more_rounded, size: 20, color: AppColors.textSecondary),
    );
  }
}

class _PhotoField extends StatelessWidget {
  final DriverDocumentType type;
  final DriverDocument? document;
  final Uint8List? picked;
  final VoidCallback? onTap;

  const _PhotoField({
    required this.type,
    required this.document,
    required this.picked,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    final status = document?.status;
    final isRejected = status == DriverDocumentStatus.rejected && picked == null;

    final String text;
    final bool filled;
    if (picked != null) {
      text = 'Photo prête à envoyer';
      filled = true;
    } else if (status == DriverDocumentStatus.approved) {
      text = 'Validé';
      filled = true;
    } else if (status == DriverDocumentStatus.pending) {
      text = 'Envoyé, en vérification';
      filled = true;
    } else if (isRejected) {
      text = 'Refusé : choisir une nouvelle photo';
      filled = false;
    } else {
      text = 'Ajouter une photo';
      filled = false;
    }

    final reason = document?.rejectionReason;
    final hasFile = picked != null ||
        status == DriverDocumentStatus.approved ||
        status == DriverDocumentStatus.pending;

    return _FieldShell(
      label: type.label,
      onTap: onTap,
      borderColor: isRejected ? AppColors.danger : AppColors.border,
      leading: picked != null
          ? ClipRRect(
              borderRadius: BorderRadius.circular(6),
              child: Image.memory(picked!, width: 32, height: 32, fit: BoxFit.cover),
            )
          : Icon(type.icon, size: 20, color: AppColors.textSecondary),
      text: text,
      filled: filled,
      errorText: isRejected && reason != null ? 'Motif du refus : $reason' : null,
      trailing: Icon(
        hasFile ? Icons.check_circle_rounded : Icons.photo_camera_outlined,
        size: 20,
        color: hasFile ? AppColors.success : AppColors.textSecondary,
      ),
    );
  }
}

// ─── États de chargement / erreur ──────────────────────────────────────────

class _FormSkeleton extends StatelessWidget {
  const _FormSkeleton();

  @override
  Widget build(BuildContext context) {
    return ListView(
      padding: const EdgeInsets.fromLTRB(20, 16, 20, 24),
      children: const [
        SkeletonBox(width: double.infinity, height: 72, borderRadius: 14),
        SizedBox(height: 16),
        SkeletonBox(width: double.infinity, height: 52, borderRadius: 12),
        SizedBox(height: 16),
        SkeletonBox(width: double.infinity, height: 52, borderRadius: 12),
        SizedBox(height: 16),
        SkeletonBox(width: double.infinity, height: 52, borderRadius: 12),
      ],
    );
  }
}

class _LoadError extends StatelessWidget {
  final String message;
  final VoidCallback onRetry;

  const _LoadError({required this.message, required this.onRetry});

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.all(AppSpacing.lg),
      child: Column(
        mainAxisAlignment: MainAxisAlignment.center,
        children: [
          const Icon(Icons.error_outline_rounded, size: 44, color: AppColors.danger),
          const SizedBox(height: AppSpacing.md),
          Text(message, style: AppTextStyles.body, textAlign: TextAlign.center),
          const SizedBox(height: AppSpacing.lg),
          FojemButton.secondary(label: 'Réessayer', onPressed: onRetry),
        ],
      ),
    );
  }
}

// ─── Écran d'envoi du dossier ──────────────────────────────────────────────

/// Écran de transition pendant l'envoi des documents : la voiture du logo
/// tourne sur le rond-point, la barre suit l'envoi des photos. Pas de
/// bouton, et le retour est bloqué tant que l'envoi n'est pas fini.
class _SendingScreen extends StatelessWidget {
  final double sent;
  final bool identityOnly;

  const _SendingScreen({required this.sent, required this.identityOnly});

  @override
  Widget build(BuildContext context) {
    final uploaded = sent >= 0.999;
    final percent = (sent * 100).clamp(0, 100).round();
    return PopScope(
      canPop: false,
      child: AnnotatedRegion<SystemUiOverlayStyle>(
        value: SystemUiOverlayStyle.light.copyWith(statusBarColor: Colors.transparent),
        child: Scaffold(
          backgroundColor: AppColors.brand,
          body: SafeArea(
            child: Center(
              child: Padding(
                padding: const EdgeInsets.symmetric(horizontal: 32),
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    const AnimatedBrandLogo(width: 176, loading: true, semanticLabel: 'Envoi en cours'),
                    const SizedBox(height: 40),
                    Text(
                      identityOnly ? 'Envoi de votre identité…' : 'Envoi de votre dossier…',
                      textAlign: TextAlign.center,
                      style: AppTextStyles.title1.copyWith(color: AppColors.papier),
                    ),
                    const SizedBox(height: 8),
                    Text(
                      uploaded
                          ? 'Photos reçues, enregistrement en cours.'
                          : 'Vos photos partent vers Bokkoo. Gardez l’appli ouverte, cela peut prendre une minute.',
                      textAlign: TextAlign.center,
                      style: AppTextStyles.body.copyWith(color: AppColors.papier.withValues(alpha: 0.85)),
                    ),
                    const SizedBox(height: 28),
                    Semantics(
                      label: 'Envoi',
                      value: '$percent %',
                      child: ClipRRect(
                        borderRadius: BorderRadius.circular(4),
                        child: LinearProgressIndicator(
                          value: sent <= 0 ? null : sent,
                          minHeight: 6,
                          backgroundColor: AppColors.papier.withValues(alpha: 0.18),
                          color: AppColors.citron,
                        ),
                      ),
                    ),
                    const SizedBox(height: 10),
                    Text(
                      sent <= 0 ? 'Préparation…' : '$percent %',
                      style: AppTextStyles.bodySemibold.copyWith(color: AppColors.citron),
                    ),
                  ],
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}
