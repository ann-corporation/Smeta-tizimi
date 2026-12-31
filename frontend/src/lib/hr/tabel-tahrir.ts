/**
 * Oylik tabel ekranidagi saqlanmagan o'zgarishlar: faqat odam O'ZI o'zgartirgan kunlar va o'sha paytda ko'ringan qiymat (`a`).
 * Serverga ham faqat shular ketadi (`kun_asos`): orada brigadir yoki boshqa kadr yozgan belgi bosilmaydi, boshqa kunlarga tegilmaydi.
 */
export type KunTahrir = Record<string, { v: string; a: string }>;
export type TabelTahrir = Record<number, KunTahrir>;
type Kunlar = Readonly<Record<string, string>>;

/** Ekrandagi qiymat: serverdagi kunlar ustidan o'zgartirilganlari ('' - belgi olingan). */
export function tahrirKunlar(saqlangan: Kunlar, x: KunTahrir | undefined): Record<string, string> {
  const r: Record<string, string> = { ...saqlangan };
  for (const [k, { v }] of Object.entries(x ?? {})) if (v) r[k] = v; else delete r[k];
  return r;
}

/** Kunlarning yangi ko'rinishidan o'zgarishlar: asos birinchi o'zgartirishdagi qiymatda qoladi; asosga qaytgan kun o'zgarish emas. */
export function tahrirYoz(p: TabelTahrir, id: number, saqlangan: Kunlar, yangi: Kunlar): TabelTahrir {
  const eski = p[id] ?? {}; const x: KunTahrir = {};
  for (const k of new Set([...Object.keys(saqlangan), ...Object.keys(yangi), ...Object.keys(eski)])) {
    const v = yangi[k] ?? ''; const a = eski[k]?.a ?? saqlangan[k] ?? '';
    if (v !== a || v !== (saqlangan[k] ?? '')) x[k] = { v, a };
  }
  const { [id]: _olib, ...qolgan } = p;
  return Object.keys(x).length ? { ...qolgan, [id]: x } : qolgan;
}

/** Serverga ketadigan qator. `hammaKun` (tasdiqlash): oyning har kuni ekrandagidek bo'lsagina - ko'rilmagan belgi tasdiqlanib ketmasin. */
export function tahrirQator(id: number, saqlangan: Kunlar, x: KunTahrir | undefined, hammaKun?: readonly number[]): { kadr_id: number; kunlar: Record<string, string>; kun_asos: Record<string, string[]> } {
  const asos: Record<string, string[]> = Object.fromEntries((hammaKun ?? []).map((k) => [String(k), [saqlangan[String(k)] ?? '']]));
  for (const [k, { a }] of Object.entries(x ?? {})) asos[k] = [a];
  return { kadr_id: id, kunlar: tahrirKunlar(saqlangan, x), kun_asos: asos };
}

/** Yozilmagan odamlar: orada o'zgargan kunda odamning o'z o'zgarishi yangi asos bilan qoladi (ko'rib qayta saqlaydi); boshqa sabab - tashlanadi. */
export function tahrirQoldi(p: TabelTahrir, otkazildi: ReadonlyArray<{ kadr_id: number; sabab: string; hozir?: Record<string, string> }>): TabelTahrir {
  const r: TabelTahrir = {};
  for (const o of otkazildi) {
    if (o.sabab !== 'ozgargan' || !p[o.kadr_id]) continue;
    const x = Object.entries(p[o.kadr_id]).map(([k, y]) => [k, { v: y.v, a: o.hozir?.[k] ?? y.a }] as const).filter(([, y]) => y.v !== y.a);
    if (x.length) r[o.kadr_id] = Object.fromEntries(x);
  }
  return r;
}
