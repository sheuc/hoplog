'use client';

// A 1–5 rating as a radio group, so it works with a keyboard and a screen
// reader. Tapping the chosen rating again clears it.

const LABELS = ['Poor', 'Below average', 'Good', 'Very good', 'Unforgettable'] as const;

export function RatingInput({ value, onChange }: { value: number | null; onChange: (rating: number | null) => void }) {
  return (
    <fieldset className="flex flex-col gap-1">
      <legend className="text-sm font-medium text-stone-700">Your rating (optional)</legend>
      <div className="flex items-center gap-1">
        {LABELS.map((label, i) => {
          const n = i + 1;
          const on = value !== null && n <= value;
          return (
            <label key={n} className="cursor-pointer" title={label}>
              <input
                type="radio"
                name="rating"
                value={n}
                checked={value === n}
                onChange={() => onChange(n)}
                onClick={() => value === n && onChange(null)}
                className="sr-only"
                aria-label={`${n} of 5: ${label}`}
              />
              <span aria-hidden className={`text-2xl ${on ? 'text-amber-500' : 'text-stone-300'}`}>
                ★
              </span>
            </label>
          );
        })}
        {value !== null && (
          <button type="button" className="ml-2 text-xs text-stone-500 underline" onClick={() => onChange(null)}>
            Clear
          </button>
        )}
      </div>
    </fieldset>
  );
}
