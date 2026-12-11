import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { EditMatch } from '@/components/matches/EditMatch';
import { getDb } from '@/db/client';
import { formatMatchDate, formatResult } from '@/lib/format';
import { deleteAttendance, setHidden } from '@/server/actions';
import { getAttendance } from '@/server/attendances';
import { requireUserForPage } from '@/server/require-user';

export const metadata: Metadata = { title: 'Match' };

export default function MatchPage({ params }: PageProps<'/matches/[id]'>) {
  return (
    <>
      <Link href="/matches" className="text-sm text-green-800 underline">
        ← All matches
      </Link>
      <Suspense fallback={<p className="text-sm text-stone-500">Loading…</p>}>
        <Match params={params} />
      </Suspense>
    </>
  );
}

async function Match({ params }: { params: PageProps<'/matches/[id]'>['params'] }) {
  const user = await requireUserForPage();
  const { id } = await params;
  const attendance = await getAttendance(getDb(), user.id, id);
  if (!attendance) notFound();
  const a = attendance;
  return (
    <>
      <header className="flex flex-col gap-1">
        <p className="text-sm text-stone-500">{formatMatchDate(a.localDate, a.datePrecision)}</p>
        <h1 className="text-2xl font-bold">
          {a.homeTeamName} v {a.awayTeamName}
        </h1>
        <p>
          {formatResult(a.status, a.score)} · {a.groundName}
          {a.hidden && <span className="ml-2 rounded bg-stone-200 px-1 text-sm">hidden from your profile</span>}
        </p>
      </header>
      <EditMatch attendance={a} actions={{ setHidden, deleteAttendance }} />
    </>
  );
}
