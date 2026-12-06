<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Wallet;
use App\Support\WalletSummary;
use Illuminate\Http\Request;

/** Crédit prépayé du chauffeur connecté (voir WalletService). */
class WalletController extends Controller
{
    public function show(Request $request)
    {
        $wallet = $request->user()->wallet;
        if ($wallet === null && $request->user()->driver()->exists()) {
            $wallet = Wallet::create(['user_id' => $request->user()->id, 'balance' => 0, 'held_balance' => 0]);
        }

        return response()->json([
            // Forme brute gardée pour les anciennes versions de l'appli.
            'wallet' => $wallet,
            'credit' => $wallet ? WalletSummary::of($wallet) : null,
        ]);
    }

    public function transactions(Request $request)
    {
        $wallet = $request->user()->wallet;

        $transactions = $wallet
            ? $wallet->transactions()->with('booking.trip:id,origin_name,destination_name')->orderByDesc('created_at')->paginate(20)
            : ['data' => []];

        return response()->json($transactions);
    }
}
