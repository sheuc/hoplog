import type { Metadata } from 'next';
import Link from 'next/link';
import { Suspense } from 'react';
import { SheetImporter } from '@/components/import/SheetImporter';
import { Page } from '@/components/shell/Page';
import { importSheet, undoSheetImport } from '@/server/actions';
import { requireUserForPage } from '@/server/require-user';

export const metadata: Metadata = { title: 'Import from a spreadsheet' };

const back = (
  <Link href="/settings" className="text-sm text-brand-700 hover:underline">
    ← Settings
  </Link>
);

export default function ImportPage() {
  return (
    <Page title="Import from a spreadsheet" back={back} width="narrow">
      <Suspense fallback={<p className="text-sm text-stone-500">Loading…</p>}>
        <Importer />
      </Suspense>
    </Page>
  );
}

async function Importer() {
  await requireUserForPage();
  return <SheetImporter importSheet={importSheet} undoSheetImport={undoSheetImport} />;
}
