import { afterEach, describe, expect, it, vi } from 'vitest';
import ExcelJS from 'exceljs';
import { unzipSync, strFromU8 } from 'fflate';
import { AZO_USTUNLAR, FOYDALANUVCHI_USTUNLAR, SAHIFA, SOROV_BYUDJET, SPECLAR, eksportOqimi, eksportYigish } from './kompaniya-eksport';

type Qator = Record<string, unknown>;
/** Soxta PostgREST: select= ustunlari, eq./gt./in. filtrlari, order=id.asc, limit. Maxfiy ustunlar bazada bor, lekin faqat so'ralsa qaytadi. */
function soxtaBaza(t: Record<string, Qator[]>) {
  const sorovlar: string[] = [];
  const f = vi.fn(async (url: string) => {
    sorovlar.push(url);
    const u = new URL(url); const jad = u.pathname.split('/').pop()!;
    const select = (u.searchParams.get('select') ?? '*').split(',');
    let q = [...(t[jad] ?? [])];
    for (const [k, v] of u.searchParams) {
      if (['select', 'order', 'limit'].includes(k)) continue;
      const [op, ...rest] = v.split('.'); const val = rest.join('.');
      if (op === 'eq') q = q.filter((r) => String(r[k]) === val);
      else if (op === 'gt') q = q.filter((r) => Number(r[k]) > Number(val));
      else if (op === 'is') q = q.filter((r) => String(r[k] ?? false) === val);
      else if (op === 'not') { const set = new Set(val.replace(/^in\.\(|\)$/g, '').split(',')); q = q.filter((r) => !set.has(String(r[k]))); }
      else if (op === 'in') { const set = new Set(val.replace(/^\(|\)$/g, '').split(',')); q = q.filter((r) => set.has(String(r[k]))); }
    }
    q.sort((a, b) => Number(a.id) - Number(b.id));
    const lim = Number(u.searchParams.get('limit') ?? 1000);
    return new Response(JSON.stringify(q.slice(0, Math.min(lim, SAHIFA)).map((r) => Object.fromEntries(select.map((s) => [s, r[s] ?? null])))), { status: 200 });
  });
  vi.stubGlobal('fetch', f);
  return { sorovlar };
}
const env = { SUPABASE_URL: 'https://x.supabase.co', SUPABASE_KEY: 'svc' };
async function yigib(kid: number) {
  const bo: Uint8Array[] = [];
  const n = await eksportYigish(env, kid, async (c) => { bo.push(c.slice()); });
  const jami = bo.reduce((s, b) => s + b.length, 0); const zip = new Uint8Array(jami); let o = 0; for (const b of bo) { zip.set(b, o); o += b.length; }
  return { n, fayllar: unzipSync(zip) };
}
const tolaBaza = (smetaSoni: number) => ({
  t2_obyekt: [{ id: 1, kompaniya_id: 123, nom: 'Bog’', tur: 'x' }, { id: 2, kompaniya_id: 123, nom: 'Maktab' }, { id: 9, kompaniya_id: 5, nom: 'BEGONA OBYEKT' }],
  t2_qator: [
    ...Array.from({ length: smetaSoni }, (_, i) => ({ id: i + 1, obyekt_id: 1, versiya_holat: 'faol', nom: 'Ish ' + i, hajm: 2, summa: 100 })),
    { id: 900001, obyekt_id: 1, versiya_holat: 'almashtirilgan', nom: 'ESKI VERSIYA' }, { id: 900002, obyekt_id: 9, versiya_holat: 'faol', nom: 'BEGONA QATOR' }],
  t2_akt: [{ id: 10, kompaniya_id: 123, tur: 'f2', obyekt_id: 1, raqam: '1', hujjat_jami: 500 }, { id: 11, kompaniya_id: 123, tur: 'fakt', raqam: 'F' }, { id: 12, kompaniya_id: 5, tur: 'f2' }],
  t2_akt_qator: [{ id: 1, akt_id: 10, summa: 200 }, { id: 2, akt_id: 10, summa: 300 }, { id: 3, akt_id: 12, summa: 7 }],
  t2_forma3: [{ id: 1, kompaniya_id: 123, raqam: 'F3-1' }], t2_shartnoma: [{ id: 1, kompaniya_id: 123, raqam: 'SH-1', nom: 'Shartnoma' }], t2_tolov: [{ id: 1, kompaniya_id: 123, summa: 50, sana: '2026-12-01' }],
  t2_azolik: [{ id: 1, kompaniya_id: 123, foydalanuvchi_id: 7, rol: 'boss', holat: 'faol' }, { id: 2, kompaniya_id: 5, foydalanuvchi_id: 8, rol: 'boss', holat: 'faol' }],
  t2_foydalanuvchi: [{ id: 7, login: 'boss7', ism: 'Ali', email: 'a@b.uz', telefon: '+998', parol_hash: 'SIR-HASH', google_sub: 'SIR-GOOGLE', sessiya_bekor_dan: 'SIR' }, { id: 8, login: 'begona', parol_hash: 'SIR-2' }],
});
afterEach(() => vi.unstubAllGlobals());

describe('kompaniya-eksport', () => {
  it('har domen — alohida xlsx; faqat shu kompaniya; faqat faol smeta; sir yo\'q', async () => {
    soxtaBaza(tolaBaza(3));
    const { n, fayllar } = await yigib(123);
    expect(Object.keys(fayllar).sort()).toEqual(['_ESLATMA.txt', 'azolar.xlsx', 'f2_aktlar.xlsx', 'f2_qatorlar.xlsx', 'forma3.xlsx', 'obyektlar.xlsx', 'shartnomalar.xlsx', 'smeta_qatorlar.xlsx', 'tolovlar.xlsx']);
    expect(n.fayllar).toMatchObject({ 'obyektlar.xlsx': 2, 'smeta_qatorlar.xlsx': 3, 'f2_aktlar.xlsx': 1, 'f2_qatorlar.xlsx': 2, 'forma3.xlsx': 1, 'shartnomalar.xlsx': 1, 'tolovlar.xlsx': 1, 'azolar.xlsx': 1 });
    expect(n.qisqartirilgan).toBe(false);
    const barcha = Object.values(fayllar).map((b) => new TextDecoder('latin1').decode(b)).join('');
    const matn: string[] = [];
    for (const [nom, b] of Object.entries(fayllar)) if (nom.endsWith('.xlsx')) for (const [, ichki] of Object.entries(unzipSync(b))) matn.push(strFromU8(ichki));
    const hammasi = matn.join('\n') + barcha;
    for (const yomon of ['SIR-HASH', 'SIR-GOOGLE', 'SIR-2', 'BEGONA', 'ESKI VERSIYA', 'parol_hash', 'google_sub']) expect(hammasi).not.toContain(yomon);
    const wb = new ExcelJS.Workbook(); await wb.xlsx.load(fayllar['azolar.xlsx'].buffer.slice(fayllar['azolar.xlsx'].byteOffset, fayllar['azolar.xlsx'].byteOffset + fayllar['azolar.xlsx'].byteLength) as ArrayBuffer);
    expect(wb.worksheets[0].getRow(2).values).toEqual([undefined, 1, 7, 'boss7', 'Ali', 'a@b.uz', '+998', 'boss', 'faol']);
    expect(strFromU8(fayllar['_ESLATMA.txt'])).toMatch(/Eksport to.liq/);
  });

  it('namuna (uydirma) obyekt, smetasi va F-2 si eksportga kirmaydi', async () => {
    const t: Record<string, Qator[]> = tolaBaza(3);
    t.t2_obyekt.push({ id: 3, kompaniya_id: 123, nom: 'Namuna obyekt', namuna: true });
    t.t2_qator.push({ id: 900003, obyekt_id: 3, versiya_holat: 'faol', nom: 'NAMUNA QATOR', summa: 491629000 });
    t.t2_akt.push({ id: 13, kompaniya_id: 123, tur: 'f2', obyekt_id: 3, raqam: 'NAMUNA-1', hujjat_jami: 113787000 });
    t.t2_akt_qator.push({ id: 4, akt_id: 13, summa: 113787000 });
    soxtaBaza(t);
    const { n } = await yigib(123);
    expect(n.fayllar).toMatchObject({ 'obyektlar.xlsx': 2, 'smeta_qatorlar.xlsx': 3, 'f2_aktlar.xlsx': 1, 'f2_qatorlar.xlsx': 2 });
  });

  it('katta jadval 1000 talik keyset sahifalarda (2 500 qator), takrorsiz va tushib qolmasdan', async () => {
    const { sorovlar } = soxtaBaza(tolaBaza(2500));
    const { n, fayllar } = await yigib(123);
    expect(n.fayllar['smeta_qatorlar.xlsx']).toBe(2500);
    const sm = sorovlar.filter((u) => u.includes('/t2_qator?'));
    expect(sm.length).toBe(3 + 1); // obyekt 1: 1000+1000+500 (3 so'rov), obyekt 2: bo'sh (1 so'rov)
    expect(sm.every((u) => u.includes('limit=1000') && u.includes('order=id.asc') && u.includes('versiya_holat=eq.faol'))).toBe(true);
    const wb = new ExcelJS.Workbook(); const b = fayllar['smeta_qatorlar.xlsx'];
    await wb.xlsx.load(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer);
    const ids = new Set<unknown>(); wb.worksheets[0].eachRow((r, i) => { if (i > 1) ids.add(r.getCell(1).value); });
    expect(ids.size).toBe(2500);
  });

  it('so\'rovlar byudjeti oshsa — halol qisqartirish (_ESLATMA), qulab tushmaydi', async () => {
    const baza = tolaBaza(1);
    baza.t2_obyekt = Array.from({ length: 999 }, (_, i) => ({ id: i + 1, kompaniya_id: 123, nom: 'O' + i }));
    soxtaBaza(baza);
    const { n, fayllar } = await yigib(123);
    expect(n.qisqartirilgan).toBe(true); expect(n.sorovlar).toBeLessThanOrEqual(SOROV_BYUDJET);
    expect(strFromU8(fayllar['_ESLATMA.txt'])).toMatch(/TO.LIQ EMAS/);
  });

  it('faqat ruxsat etilgan ustunlar so\'raladi (maxfiy ustunlar ro\'yxatda yo\'q)', () => {
    for (const s of Object.values(SPECLAR)) for (const u of s.ustunlar) expect(u).not.toMatch(/parol|hash|token|sub$|secret|raw_snapshot|geojson|sessiya/i);
    for (const u of [...AZO_USTUNLAR, ...FOYDALANUVCHI_USTUNLAR]) expect(u).not.toMatch(/parol|hash|token|sub$|secret|sessiya/i);
  });

  it('oqim: ReadableStream to\'liq o\'qiladi va yakun natija bilan chaqiriladi; xatoda yakun xato bilan', async () => {
    soxtaBaza(tolaBaza(3));
    const yakun = vi.fn(async () => undefined);
    const bo: Uint8Array[] = []; const rd = eksportOqimi(env, 123, yakun).getReader();
    for (;;) { const { done, value } = await rd.read(); if (done) break; bo.push(value!); }
    expect(bo.length).toBeGreaterThan(0); expect(yakun).toHaveBeenCalledTimes(1);
    expect((yakun.mock.calls[0] as unknown[])[0]).toMatchObject({ qisqartirilgan: false });
    vi.stubGlobal('fetch', vi.fn(async () => new Response('x', { status: 500 })));
    const yakun2 = vi.fn(async () => undefined);
    await expect((async () => { const r = eksportOqimi(env, 123, yakun2).getReader(); for (;;) { const { done } = await r.read(); if (done) break; } })()).rejects.toThrow('EKSPORT_O_QISH_500');
    expect((yakun2.mock.calls[0] as unknown[])[0]).toBeNull();
  });
});
