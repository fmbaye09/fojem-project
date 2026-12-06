<?php

namespace App\Http\Requests\Admin\Settings;

use Illuminate\Foundation\Http\FormRequest;

/**
 * Réglage de commission : le réglage par défaut, ou une zone (cercle autour
 * d'un centre) qui le remplace pour les trajets qui y partent.
 */
class UpdatePlatformSettingRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        $creating = $this->isMethod('post');
        $required = $creating ? 'required' : 'sometimes';

        return [
            'zone_name' => [$required, 'string', 'max:100'],
            'price_per_km' => ['sometimes', 'numeric', 'min:0'],
            'commission_pct' => [$required, 'numeric', 'min:0', 'max:100'],
            'commission_min' => [$required, 'numeric', 'min:0'],
            'commission_max' => [$required, 'numeric', 'gte:commission_min'],
            'center_lat' => [$creating ? 'required' : 'sometimes', 'numeric', 'between:-90,90'],
            'center_lng' => [$creating ? 'required' : 'sometimes', 'numeric', 'between:-180,180'],
            'radius_km' => [$creating ? 'required' : 'sometimes', 'numeric', 'min:1', 'max:1000'],
        ];
    }
}
