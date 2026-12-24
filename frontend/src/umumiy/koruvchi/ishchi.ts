/** Tahlilni Web Worker'da bajarish (sahifa qotmaydi); 90 soniyada tugamasa ishchi to'xtatiladi. */
export function ishchida<T>(yarat: () => Worker, xabar: unknown, zaxira: () => Promise<T>): Promise<T> {
  if (typeof Worker !== 'function') return zaxira();
  return new Promise<T>((hal, rad) => {
    const w = yarat();
    const tugat = (f: () => void) => { clearTimeout(taymer); w.terminate(); f(); };
    const taymer = setTimeout(() => tugat(() => rad(new Error('VAQT'))), 90_000);
    w.onmessage = (e: MessageEvent<{ ok: boolean; natija?: T; xato?: string }>) => tugat(() => (e.data.ok ? hal(e.data.natija as T) : rad(new Error(e.data.xato))));
    w.onerror = () => tugat(() => rad(new Error('ISHCHI')));
    w.postMessage(xabar);
  });
}
