import type { Metadata } from 'next';
import Link from 'next/link';
import { DemoClient } from '@/demo/demo-client';

export const metadata: Metadata = {
  title: 'Demo',
  description: 'Try logging matches with sample data. Everything stays in your browser.',
};

export default function DemoPage() {
  return (
    <main className="mx-auto flex max-w-2xl flex-col gap-6 px-4 py-8">
      <header className="flex items-baseline justify-between gap-2">
        <h1 className="text-2xl font-bold">Demo</h1>
        <Link href="/" className="text-sm underline">
          Home
        </Link>
      </header>
      <DemoClient />
    </main>
  );
}
