import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { EditMatch } from '@/components/matches/EditMatch';
import { MatchMarks } from '@/components/matches/MatchMarks';
import { Page } from '@/components/shell/Page';
import { getDb } from '@/db/client';
import { formatMatchDate, formatResult } from '@/lib/format';
import { deleteAttendance, setHidden } from '@/server/actions';
import { getAttendance } from '@/server/attendances';
import { requireUserForPage } from '@/server/require-user';

export const metadata: Metadata = { title: 'Match' };

const back = (
  <Link href="/matches" className="text-sm text-brand-700 hover:underline">
    ← All matches
  </Link>
);

export default function MatchPage({ params }: PageProps<'/matches/[id]'>) {
  return (
    <Suspense
      fallback={
        <Page title="Match" back={back} width="narrow">
          <p className="text-sm text-stone-500">Loading…</p>
        </Page>
      }
    >
      <Match params={params} />
    </Suspense>
  );
}

async function Match({ params }: { params: PageProps<'/matches/[id]'>['params'] }) {
  const user = await requireUserForPage();
  const { id } = await params;
  const attendance = await getAttendance(getDb(), user.id, id);
  if (!attendance) notFound();
  const a = attendance;
  return (
    <Page title={`${a.homeTeamName} v ${a.awayTeamName}`} back={back} width="narrow">
      <section aria-label="Summary" className="flex flex-col gap-1 rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
        <p className="text-sm text-stone-500">{formatMatchDate(a.localDate, a.datePrecision)}</p>
        <p className="text-lg">
          {formatResult(a.status, a.score)} · {a.groundName}
          {a.hidden && <span className="ml-2 rounded bg-stone-200 px-1 text-sm">hidden from your profile</span>}
        </p>
        <MatchMarks rating={a.rating} checkedIn={a.checkedIn} />
      </section>
      <EditMatch attendance={a} actions={{ setHidden, deleteAttendance }} />
    </Page>
  );
}
