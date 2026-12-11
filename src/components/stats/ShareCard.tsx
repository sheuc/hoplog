'use client';

// A picture of your totals to post anywhere: square (1080 × 1080) or story
// (1080 × 1920). Drawn on a canvas in the browser, so nothing is uploaded
// and nothing is stored; the download or the share sheet is the only output.

import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { APP_NAME } from '@/config/app';

export type ShareCardData = {
  name: string;
  /** Such as "2026" or "All time". */
  period: string;
  /** Up to six, shown two to a row. */
  stats: { label: string; value: string }[];
  /** One line under the numbers, such as the most visited ground. */
  footnote?: string;
};

type Format = 'square' | 'story';
const SIZES: Record<Format, { width: number; height: number }> = {
  square: { width: 1080, height: 1080 },
  story: { width: 1080, height: 1920 },
};

function fontFamily(): string {
  return getComputedStyle(document.body).fontFamily || 'system-ui, sans-serif';
}

/** Shrinks the font until `text` fits in `maxWidth`. */
function fitText(ctx: CanvasRenderingContext2D, text: string, weight: number, size: number, maxWidth: number, family: string) {
  let s = size;
  ctx.font = `${weight} ${s}px ${family}`;
  while (s > 12 && ctx.measureText(text).width > maxWidth) {
    s -= 2;
    ctx.font = `${weight} ${s}px ${family}`;
  }
}

export function drawCard(canvas: HTMLCanvasElement, data: ShareCardData, format: Format) {
  const { width, height } = SIZES[format];
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const family = fontFamily();
  const pad = 88;
  const story = format === 'story';

  const background = ctx.createLinearGradient(0, 0, width, height);
  background.addColorStop(0, '#131b42'); // brand-950
  background.addColorStop(1, '#2137ae'); // brand-700
  ctx.fillStyle = background;
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = 'rgba(255,255,255,0.06)';
  ctx.beginPath();
  ctx.arc(width - 40, 120, story ? 420 : 300, 0, Math.PI * 2);
  ctx.fill();

  // The mark: a ball with an amber dot, then the name.
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(pad + 28, pad + 28, 28, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#1f318b';
  ctx.beginPath();
  ctx.arc(pad + 28, pad + 28, 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#f59e0b';
  ctx.beginPath();
  ctx.arc(pad + 52, pad + 6, 9, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = `800 44px ${family}`;
  ctx.textBaseline = 'middle';
  ctx.fillText(APP_NAME, pad + 76, pad + 30);

  // Who and when.
  ctx.textBaseline = 'alphabetic';
  let y = story ? 460 : 250;
  ctx.fillStyle = '#fbbf24'; // amber-400
  ctx.font = `700 40px ${family}`;
  ctx.fillText(data.period.toUpperCase(), pad, y);
  y += story ? 110 : 86;
  ctx.fillStyle = '#ffffff';
  fitText(ctx, data.name, 800, story ? 96 : 80, width - pad * 2, family);
  ctx.fillText(data.name, pad, y);

  // The numbers, two to a row. In the square, three rows end near y = 800,
  // well clear of the footnote.
  const stats = data.stats.slice(0, 6);
  const columnWidth = (width - pad * 2) / 2;
  const rowHeight = story ? 250 : 150;
  y += story ? 150 : 64;
  stats.forEach((stat, i) => {
    const x = pad + (i % 2) * columnWidth;
    const top = y + Math.floor(i / 2) * rowHeight;
    ctx.fillStyle = '#ffffff';
    fitText(ctx, stat.value, 800, story ? 120 : 92, columnWidth - 24, family);
    ctx.fillText(stat.value, x, top + (story ? 110 : 80));
    ctx.fillStyle = '#c0d1ff'; // brand-200
    ctx.font = `600 ${story ? 34 : 28}px ${family}`;
    ctx.fillText(stat.label.toUpperCase(), x, top + (story ? 160 : 114));
  });

  if (data.footnote) {
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    fitText(ctx, data.footnote, 500, 34, width - pad * 2, family);
    ctx.fillText(data.footnote, pad, height - pad - 60);
  }
  ctx.fillStyle = 'rgba(255,255,255,0.6)';
  ctx.font = `500 28px ${family}`;
  ctx.fillText(`Logged with ${APP_NAME}`, pad, height - pad);
}

const noSubscription = () => () => {};
/** Whether the share sheet takes files. Known only in the browser; false on the server. */
function sharesFiles(): boolean {
  return typeof navigator.canShare === 'function' && navigator.canShare({ files: [new File([''], 'probe.png', { type: 'image/png' })] });
}

const fileName = (data: ShareCardData, format: Format) =>
  `${APP_NAME.toLowerCase()}-${data.period.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${format}.png`;

export function ShareCard({ data }: { data: ShareCardData }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [format, setFormat] = useState<Format>('square');
  const canShare = useSyncExternalStore(noSubscription, sharesFiles, () => false);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    if (canvas.current) drawCard(canvas.current, data, format);
  }, [data, format]);

  const toBlob = () =>
    new Promise<Blob | null>((resolve) => {
      if (!canvas.current) return resolve(null);
      canvas.current.toBlob(resolve, 'image/png');
    });

  async function download() {
    const blob = await toBlob();
    if (!blob) return setMessage('The picture couldn’t be made in this browser.');
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName(data, format);
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
    setMessage('Saved.');
  }

  async function share() {
    const blob = await toBlob();
    if (!blob) return setMessage('The picture couldn’t be made in this browser.');
    try {
      await navigator.share({ files: [new File([blob], fileName(data, format), { type: 'image/png' })] });
    } catch (error) {
      if ((error as { name?: string }).name !== 'AbortError') setMessage('Sharing didn’t work. Save the picture instead.');
    }
  }

  const tab = (value: Format, label: string) => (
    <button
      type="button"
      aria-pressed={format === value}
      onClick={() => setFormat(value)}
      className={`rounded-full px-3 py-1 text-sm font-medium ${format === value ? 'bg-brand-700 text-white' : 'text-stone-600 hover:bg-stone-100'}`}
    >
      {label}
    </button>
  );

  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:gap-6">
      <canvas
        ref={canvas}
        role="img"
        aria-label={`Share card: ${data.name}, ${data.period}. ${data.stats.map((s) => `${s.value} ${s.label}`).join(', ')}`}
        className={`rounded-xl shadow-md ${format === 'square' ? 'w-56' : 'w-40'}`}
      />
      <div className="flex flex-col gap-3">
        <div className="flex gap-1" role="group" aria-label="Card size">
          {tab('square', 'Square')}
          {tab('story', 'Story')}
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={download} className="rounded-xl bg-brand-700 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-800">
            Save picture
          </button>
          {canShare && (
            <button
              type="button"
              onClick={share}
              className="rounded-xl border border-stone-300 bg-white px-4 py-2 text-sm font-semibold text-stone-700 hover:bg-stone-50"
            >
              Share…
            </button>
          )}
        </div>
        <p className="text-xs text-stone-500">Made on this device. Nothing is uploaded.</p>
        <p aria-live="polite" className="min-h-4 text-xs text-brand-800">
          {message}
        </p>
      </div>
    </div>
  );
}
