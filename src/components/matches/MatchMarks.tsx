// Small marks shown next to a match: its rating and whether it was checked in.

export function Stars({ rating }: { rating: number | null }) {
  if (rating === null) return null;
  return (
    <span className="text-amber-500" role="img" aria-label={`Rated ${rating} of 5`}>
      {'★'.repeat(rating)}
      <span className="text-stone-300">{'★'.repeat(5 - rating)}</span>
    </span>
  );
}

export function CheckedIn({ checkedIn }: { checkedIn: boolean }) {
  if (!checkedIn) return null;
  return (
    <span className="rounded bg-brand-100 px-1 text-xs text-brand-800" title="Checked in at the ground with their location">
      ✓ checked in
    </span>
  );
}

export function MatchMarks({ rating, checkedIn }: { rating: number | null; checkedIn: boolean }) {
  if (rating === null && !checkedIn) return null;
  return (
    <span className="flex items-center gap-2 text-sm">
      <Stars rating={rating} />
      <CheckedIn checkedIn={checkedIn} />
    </span>
  );
}
