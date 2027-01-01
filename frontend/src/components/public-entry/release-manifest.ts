/** Reliz manifestlari (`/desktop-release.json`, `/mobile-release.json`): kirish shakli tugmalari va «Yuklab olish» bo'limi bir vaqtda so'raydi — bitta so'rov. */
const uchishda = new Map<string, Promise<unknown>>();

/** Manifest JSON; yo'q (HTTP xato) bo'lsa null. Tarmoq xatosi rad etiladi. */
export function releaseManifest(yol: '/desktop-release.json' | '/mobile-release.json'): Promise<unknown> {
  let p = uchishda.get(yol);
  if (!p) {
    p = fetch(new URL(yol, window.location.origin), { mode: 'same-origin', redirect: 'error', cache: 'no-cache' })
      .then((r): Promise<unknown> | null => (r.ok ? r.json() : null))
      .finally(() => uchishda.delete(yol));
    uchishda.set(yol, p);
  }
  return p;
}
