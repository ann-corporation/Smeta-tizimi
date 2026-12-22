/** Begona smeta: son/matn formatlari (locale'ga bog'liq emas — testda va workerda bir xil chiqadi). */

/** 1234567.5 → «1 234 567,5». null/NaN → «—» (noma'lum, 0 emas). */
export function fmtSon(x: number | null | undefined, xona = 2): string {
  if (x == null || !Number.isFinite(x)) return '—';
  const yaxlit = Number(x.toFixed(xona));
  const [butun, kasr] = Math.abs(yaxlit).toFixed(xona).split('.');
  const guruh = butun.replace(/\B(?=(\d{3})+(?!\d))/g, '\u00A0');
  const kasrQism = kasr ? kasr.replace(/0+$/, '') : '';
  return `${yaxlit < 0 ? '−' : ''}${guruh}${kasrQism ? `,${kasrQism}` : ''}`;
}

/** Birlik bilan: «12,5 м3». Birlik yo'q bo'lsa faqat son. */
export function fmtBirlik(x: number | null | undefined, birlik: string | null | undefined, xona = 4): string {
  const s = fmtSon(x, xona);
  return x == null || !birlik ? s : `${s} ${birlik}`;
}

/** Excel katagidagi matnli soni: «1 234,5» / «1234.5» → son, aks holda null. */
export function sonOqi(v: unknown): number | null {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  if (typeof v !== 'string') return null;
  const t = v.replace(/[\s\u00A0]/g, '').replace(',', '.');
  return /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(t) ? Number(t) : null;
}
