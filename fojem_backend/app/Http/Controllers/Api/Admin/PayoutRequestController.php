<?php

namespace App\Http\Controllers\Api\Admin;

use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\Finance\ProcessPayoutRequestRequest;
use App\Models\PayoutRequest;
use App\Models\Transaction;
use App\Services\AuditLogger;
use App\Services\NotificationService;
use App\Services\WalletService;
use Illuminate\Http\Request;
use Illuminate\Validation\ValidationException;

class PayoutRequestController extends Controller
{
    public function index(Request $request)
    {
        $query = PayoutRequest::query()->with('driver.user')->latest();

        if ($status = $request->string('status')->value()) {
            $query->where('status', $status);
        }

        return response()->json($query->paginate($request->integer('per_page', 20)));
    }

    /**
     * Marque un retrait envoyé (« processed ») ou refusé. Le montant quitte
     * le crédit dès la demande du chauffeur (PayoutController) : un refus le
     * lui rend. Une ancienne demande, faite avant ce fonctionnement, est
     * débitée au moment où elle est envoyée.
     */
    public function process(ProcessPayoutRequestRequest $request, PayoutRequest $payoutRequest, WalletService $wallets, NotificationService $notifications)
    {
        if ($payoutRequest->status !== 'pending') {
            throw ValidationException::withMessages([
                'status' => ['Cette demande de retrait a deja ete traitee.'],
            ]);
        }

        $admin = $request->user();
        $newStatus = $request->string('status')->value();
        $old = ['status' => $payoutRequest->status];
        $wallet = $payoutRequest->driver->user->wallet;
        $debitKey = 'payout_request:'.$payoutRequest->id;
        $alreadyDebited = Transaction::where('idempotency_key', $debitKey)->exists();
        // transactions.payment_method n'a pas « bank_account » : virement interne.
        $paymentMethod = $payoutRequest->destination === 'bank_account' ? 'wallet' : $payoutRequest->destination;

        if ($newStatus === 'processed' && ! $alreadyDebited) {
            if (! $wallet || bccomp((string) $wallet->balance, (string) $payoutRequest->amount, 2) < 0) {
                throw ValidationException::withMessages([
                    'amount' => ['Solde du portefeuille insuffisant pour ce retrait.'],
                ]);
            }
            $wallets->debit($wallet, 'payout', (float) $payoutRequest->amount, $paymentMethod, $debitKey);
        }

        if ($newStatus === 'rejected' && $alreadyDebited && $wallet) {
            $wallets->credit($wallet, 'refund', (float) $payoutRequest->amount, $paymentMethod, 'payout_refund:'.$payoutRequest->id);
        }

        $payoutRequest->update([
            'status' => $newStatus,
            'processed_by_admin_id' => $admin->id,
        ]);

        AuditLogger::logFromRequest(
            $request,
            'payout_request.processed',
            'payout_request',
            $payoutRequest->id,
            $old,
            ['status' => $newStatus],
        );

        $driverUser = $payoutRequest->driver->user;
        if ($driverUser) {
            $amount = number_format((float) $payoutRequest->amount, 0, ',', "\u{00A0}");
            $notifications->system(
                $driverUser,
                $newStatus === 'processed' ? '💸 Retrait envoyé' : '💸 Retrait refusé',
                $newStatus === 'processed'
                    ? "{$amount} FCFA envoyés sur votre compte Wave."
                    : "Votre retrait de {$amount} FCFA n’a pas pu être envoyé : le montant est revenu sur votre crédit.",
                ['screen' => 'credit'],
            );
        }

        return response()->json(['payout_request' => $payoutRequest->fresh()]);
    }
}
