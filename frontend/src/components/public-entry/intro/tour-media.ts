/**
 * Responsive sources for the real product captures under `../assets/tour/`.
 * Files are named `<name>-<width>.<avif|webp>` (desktop: 640/1280/1920, mobile `-mobil`: 390/780).
 * Vite hashes every file, so the URLs are immutable-cacheable; nothing here is bundled as JS except the URL map.
 */
const files = import.meta.glob('../assets/tour/*.{avif,webp}', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;

export type TourImage = { avif: string; webp: string; src: string; width: number; height: number };

const RE = /\/([a-z0-9-]+)-(\d+)\.(avif|webp)$/;
const byName = new Map<string, { avif: [number, string][]; webp: [number, string][] }>();
for (const [path, url] of Object.entries(files)) {
  const m = RE.exec(path);
  if (!m) continue;
  const [, name, w, ext] = m;
  const entry = byName.get(name) ?? { avif: [], webp: [] };
  entry[ext as 'avif' | 'webp'].push([Number(w), url]);
  byName.set(name, entry);
}

const srcset = (list: [number, string][]) => [...list].sort((a, b) => a[0] - b[0]).map(([w, u]) => `${u} ${w}w`).join(', ');

/** Desktop captures are 16:10 (2560×1600 @2x), mobile captures are 390×520 CSS px crops of the 390×844 phone screen. */
export function tourImage(name: string, ratio: { w: number; h: number }): TourImage | null {
  const e = byName.get(name);
  if (!e || !e.webp.length) return null;
  const sorted = [...e.webp].sort((a, b) => a[0] - b[0]);
  const mid = sorted[Math.min(1, sorted.length - 1)];
  return { avif: srcset(e.avif), webp: srcset(e.webp), src: mid[1], width: mid[0], height: Math.round(mid[0] * ratio.h / ratio.w) };
}
