{{-- Note sur 5 en étoiles Font Awesome. Paramètres : $value (ex. 4.3), $size (classe de taille, optionnelle) --}}
@php($value = (float) ($value ?? 0))
<span class="inline-flex items-center gap-0.5 {{ $size ?? 'text-xs' }}" title="{{ number_format($value, 1, ',', ' ') }} / 5">
    @for ($i = 1; $i <= 5; $i++)
        @if ($value >= $i)
            <i class="fa-solid fa-star text-amber-400"></i>
        @elseif ($value >= $i - 0.5)
            <i class="fa-solid fa-star-half-stroke text-amber-400"></i>
        @else
            <i class="fa-regular fa-star text-slate-300"></i>
        @endif
    @endfor
</span>
