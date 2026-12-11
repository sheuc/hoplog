import Link from 'next/link';

export default function NotFound() {
  return (
    <main className="mx-auto flex max-w-xl flex-col gap-4 px-6 py-24">
      <h1 className="text-2xl font-bold">Not found</h1>
      <p className="text-stone-600">There’s nothing here.</p>
      <Link href="/" className="text-brand-700 underline">
        Go to the home page
      </Link>
    </main>
  );
}
