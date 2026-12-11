'use client';

// Export (the backup) and import, with the "last export" reminder.

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useRef, useState } from 'react';
import { StoreError } from '@/stores/attendance-store';
import { downloadExport, importFile } from '@/stores/backup';

type Props = { reminder: { text: string; overdue: boolean } };

const button = 'rounded-md bg-brand-700 px-3 py-2 text-sm text-white disabled:opacity-60';

export function BackupSection({ reminder }: Props) {
  const router = useRouter();
  const fileInput = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [failures, setFailures] = useState<string[]>([]);

  async function exportNow() {
    setBusy(true);
    setMessage(null);
    setFailures([]);
    try {
      const { blob, filename } = await downloadExport();
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = filename;
      link.click();
      URL.revokeObjectURL(url);
      setMessage('Export downloaded. Keep it somewhere other than this site.');
      router.refresh();
    } catch (error) {
      setMessage(error instanceof StoreError ? error.message : 'The export failed. Try again.');
    } finally {
      setBusy(false);
    }
  }

  async function importNow() {
    const file = fileInput.current?.files?.[0];
    if (!file) {
      setMessage('Choose an export file first.');
      return;
    }
    setBusy(true);
    setMessage(null);
    setFailures([]);
    try {
      const result = await importFile(file);
      if ('tooLarge' in result) setMessage(result.tooLarge);
      else if ('invalid' in result) {
        setMessage('That file isn’t an export from this site, so nothing was imported.');
        setFailures(result.invalid.slice(0, 10).map((i) => `${i.path.join('.') || 'file'}: ${i.message}`));
      } else {
        const { created, skipped, failed } = result.ok;
        setMessage(`Imported ${created}, skipped ${skipped} already in your log, ${failed.length} failed.`);
        setFailures(failed.map((f) => `Match ${f.index + 1}: ${f.reason}`));
        if (fileInput.current) fileInput.current.value = '';
        router.refresh();
      }
    } catch (error) {
      setMessage(error instanceof StoreError ? error.message : 'The import failed, and nothing was imported.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section aria-label="Backup" className="flex flex-col gap-3">
      <h2 className="text-sm font-medium">Backup</h2>
      <p className={`text-sm ${reminder.overdue ? 'rounded-md bg-amber-100 p-2 text-amber-900' : 'text-stone-600'}`}>
        {reminder.text} The export holds your whole log, notes included.
      </p>
      <button type="button" className={`${button} self-start`} disabled={busy} onClick={exportNow}>
        Download export
      </button>

      <div className="flex flex-col gap-2">
        <label className="flex flex-col gap-1 text-sm">
          <span className="font-medium">Import an export file</span>
          <span className="text-xs text-stone-500">Matches already in your log are skipped.</span>
          <input ref={fileInput} type="file" accept="application/json,.json" className="text-sm" />
        </label>
        <button type="button" className={`${button} self-start`} disabled={busy} onClick={importNow}>
          Import
        </button>
      </div>

      <p className="text-sm text-stone-600">
        Keeping your matches in a spreadsheet?{' '}
        <Link href="/import" className="text-brand-700 underline">
          Import from a spreadsheet
        </Link>
      </p>

      <div aria-live="polite" className="flex flex-col gap-1 text-sm">
        {message && <p>{message}</p>}
        {failures.length > 0 && (
          <ul className="list-disc pl-5 text-red-900">
            {failures.map((f) => (
              <li key={f}>{f}</li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
