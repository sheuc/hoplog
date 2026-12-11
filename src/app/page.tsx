import { APP_NAME } from '@/config/app';

// Placeholder home page. The real one ("Try it" and the author's profile
// link) arrives in build step 7.
export default function HomePage() {
  return (
    <main className="mx-auto flex max-w-xl flex-col gap-4 px-6 py-24">
      <h1 className="text-4xl font-bold tracking-tight">{APP_NAME}</h1>
      <p className="text-lg text-stone-600">
        Log the football matches you attend and map the grounds you have visited.
      </p>
      <p className="text-sm text-stone-500">Under construction.</p>
    </main>
  );
}
