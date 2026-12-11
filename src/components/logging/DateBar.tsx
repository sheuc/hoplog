'use client';

import { addDays } from '@/lib/timezone';

type Props = {
  date: string;
  onChange: (date: string) => void;
  /** Fixed dates to offer as buttons (demo mode's sample dates). */
  presets?: readonly string[];
};

const button = 'rounded-md border border-stone-300 bg-white px-3 py-2 text-sm';

export function DateBar({ date, onChange, presets }: Props) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <button type="button" className={button} onClick={() => onChange(addDays(date, -1))} aria-label="Previous day">
        ←
      </button>
      <input
        type="date"
        aria-label="Match date"
        className="rounded-md border border-stone-300 bg-white px-3 py-2"
        value={date}
        onChange={(e) => e.target.value && onChange(e.target.value)}
      />
      <button type="button" className={button} onClick={() => onChange(addDays(date, 1))} aria-label="Next day">
        →
      </button>
      {presets?.map((preset) => (
        <button
          key={preset}
          type="button"
          className={`${button} ${preset === date ? 'border-brand-700 text-brand-800' : ''}`}
          onClick={() => onChange(preset)}
        >
          {preset}
        </button>
      ))}
    </div>
  );
}
