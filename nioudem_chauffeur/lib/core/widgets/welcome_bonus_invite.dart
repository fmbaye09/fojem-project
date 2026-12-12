import 'package:flutter/material.dart';
import '../theme/app_colors.dart';
import '../theme/app_text_styles.dart';

/// Bonus de bienvenue versé à la validation du dossier chauffeur
/// (`credit.welcome_bonus` côté serveur).
const int kWelcomeBonusFcfa = 5000;

/// Invitation à faire vérifier son compte, centrée sur le cadeau de
/// 5 000 FCFA : carte indigo, montant en citron, un seul bouton. Remplace,
/// pour un compte pas encore validé, les alertes de crédit qui n'ont pas de
/// sens tant qu'il ne peut pas accepter de passagers.
class WelcomeBonusInvite extends StatelessWidget {
  /// Dossier refusé : le texte invite à le corriger plutôt qu'à le créer.
  final bool rejected;
  final VoidCallback onAction;

  const WelcomeBonusInvite({super.key, this.rejected = false, required this.onAction});

  @override
  Widget build(BuildContext context) {
    final body = rejected
        ? 'Certaines pièces ont été refusées. Corrigez votre dossier : dès sa validation, '
            'Bokkoo vous offre 5 000 FCFA de crédit pour vos premiers passagers.'
        : 'Faites vérifier votre identité et ajoutez votre véhicule : dès la validation de votre '
            'dossier, Bokkoo vous offre 5 000 FCFA de crédit pour vos premiers passagers.';
    return Semantics(
      container: true,
      label: rejected ? 'Dossier refusé. 5 000 FCFA offerts à la validation.' : 'Compte non vérifié. 5 000 FCFA offerts à la validation.',
      child: Container(
        padding: const EdgeInsets.fromLTRB(20, 18, 20, 20),
        decoration: BoxDecoration(color: AppColors.brand, borderRadius: BorderRadius.circular(20)),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                Container(
                  width: 36,
                  height: 36,
                  decoration: const BoxDecoration(color: AppColors.citron, shape: BoxShape.circle),
                  child: const Icon(Icons.card_giftcard_rounded, color: AppColors.brand, size: 20),
                ),
                const SizedBox(width: 10),
                Expanded(
                  child: Text(
                    rejected ? 'Dossier refusé' : 'Compte non vérifié',
                    style: AppTextStyles.bodySemibold.copyWith(color: AppColors.papier.withValues(alpha: 0.85)),
                  ),
                ),
              ],
            ),
            const SizedBox(height: 14),
            ExcludeSemantics(
              child: Text.rich(
                TextSpan(
                  children: [
                    TextSpan(
                      text: '5 000 FCFA',
                      style: AppTextStyles.display.copyWith(color: AppColors.citron, fontSize: 36, height: 1.05),
                    ),
                    TextSpan(
                      text: '\nofferts à la validation',
                      style: AppTextStyles.title2.copyWith(color: AppColors.papier),
                    ),
                  ],
                ),
              ),
            ),
            const SizedBox(height: 10),
            Text(body, style: AppTextStyles.body.copyWith(color: AppColors.papier.withValues(alpha: 0.9))),
            const SizedBox(height: 16),
            Material(
              color: AppColors.citron,
              borderRadius: BorderRadius.circular(14),
              child: InkWell(
                borderRadius: BorderRadius.circular(14),
                onTap: onAction,
                child: Padding(
                  padding: const EdgeInsets.symmetric(horizontal: 18, vertical: 15),
                  child: Row(
                    mainAxisAlignment: MainAxisAlignment.center,
                    children: [
                      const Icon(Icons.badge_outlined, color: AppColors.brand, size: 20),
                      const SizedBox(width: 8),
                      Flexible(
                        child: Text(
                          rejected ? 'Corriger mon dossier' : 'Faire vérifier mon compte',
                          overflow: TextOverflow.ellipsis,
                          style: AppTextStyles.buttonLarge.copyWith(color: AppColors.brand),
                        ),
                      ),
                    ],
                  ),
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}
