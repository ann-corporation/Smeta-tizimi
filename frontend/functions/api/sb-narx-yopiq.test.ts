import { afterEach, describe, expect, it, vi } from 'vitest';
import { onRequestPost } from './sb';
import { imzola } from '../_shared/auth';
import { otaKeshTozala } from '../_shared/ota-kesh';
import { vakolatKeshTozala } from '../_shared/role-authority';
import { ilovaKeshTozala } from '../_shared/ilova-darvoza';
import { jsonPulsiz, pulUstunimi } from '../_shared/narxsiz-korinish';

/** KUZATUVCHI-1: narx.read ham, financial.read ham yo'q a'zo jadval o'qishidan narx/summa olmaydi (null, 0 emas); hajm o'z joyida. */
const KEY = 'k'.repeat(32);
const OQISH = ['company.read', 'object.read', 'document.read', 'smeta.read', 'f2.read', 'fakt.read'];
const IZIN: Record<string, string[]> = {
  kuzatuvchi: OQISH, pto: [...OQISH, 'narx.read'], boss: [...OQISH, 'narx.read', 'financial.read'], rahbar: [...OQISH, 'financial.read'],
  omborchi: ['company.read', 'object.read', 'document.read', 'fakt.read', 'warehouse.read', 'procurement.read'],
};
afterEach(() => { vi.unstubAllGlobals(); otaKeshTozala(); vakolatKeshTozala(); ilovaKeshTozala(); });

async function oqi(so: Record<string, unknown>, qatorlar: Record<string, unknown>[], azolik: Record<number, string> = { 17: 'kuzatuvchi' }, superadmin = false) {
  const sorovlar: URL[] = [];
  const royxat = Object.entries(azolik).map(([k, rol]) => ({ kompaniya_id: Number(k), rol }));
  vi.stubGlobal('fetch', vi.fn(async (raw: string) => {
    const url = new URL(String(raw));
    if (url.pathname.endsWith('/rpc/t2_men_v1')) {
      return Response.json({ ok: true, platform_role: superadmin ? 'superadmin' : 'none', foydalanuvchi: { holat: 'faol' }, azoliklar: royxat.map((a) => ({ ...a, faol: true })),
        context_kompaniyalar: royxat.map((a) => ({ kompaniya_id: a.kompaniya_id, effective_role: a.rol, permissions: IZIN[a.rol] })) });
    }
    if (url.pathname === '/rest/v1/t2_obyekt') return Response.json([{ id: 5, kompaniya_id: 17 }]);
    sorovlar.push(url);
    const ust = url.searchParams.get('select') ?? '*';
    const q = ust === '*' ? qatorlar : qatorlar.map((r) => Object.fromEntries(ust.split(',').map((u) => [u, r[u] ?? null])));
    return new Response(JSON.stringify(q), { headers: { 'content-range': `0-${q.length - 1}/${q.length}` } });
  }));
  const rol = superadmin ? 'superadmin' : royxat[0].rol;
  const token = await imzola({ rol: rol as never, foydalanuvchi_id: 7, kompaniyalar: royxat }, KEY);
  const res = await onRequestPost({ request: new Request('https://x/api/sb', { method: 'POST', headers: { Cookie: 'sess=' + token }, body: JSON.stringify(so) }),
    env: { SUPABASE_URL: 'https://a.supabase.co', SUPABASE_KEY: 'k', SESSIYA_KALIT: KEY } } as never);
  return { status: res.status, sorovlar, json: await res.json() as { ok: boolean; code?: string; error?: string; pul_yopiq?: boolean; qatorlar?: Record<string, unknown>[] } };
}

const DARAXT = { id: 1, kompaniya_id: 17, obyekt_id: 5, nom: 'Beton', hajm: 12.5, norma: 1.02, tartib: 3, narx: 1000, summa: 12500, narx_usul: 'qol' };

describe('/api/sb: pul huquqi yo‘q a’zo', () => {
  it('kuzatuvchi: narx va summa null, hajm/norma/tartib o‘zgarmaydi, sababi bayroqda', async () => {
    const { json } = await oqi({ jadval: 't2_daraxt', filtr: 'obyekt_id=eq.5' }, [DARAXT]);
    expect(json.qatorlar).toEqual([{ ...DARAXT, narx: null, summa: null }]);
    expect(json.pul_yopiq).toBe(true);
  });
  it('t2_qator_holat (ota orqali, qatorda kompaniya_id yo‘q): hamma narx/summa yopiq, noma’lum qatorlar SONI qoladi', async () => {
    const h = { id: 1, smeta_hajm: 4, fakt_hajm: 2, f2_mumkin_hajm: 1, f2_summa_yoq: 0, fakt_summa_nomalum: 2 };
    const pul = { smeta_narx: 10, smeta_summa: 40, fakt_summa: 20, fakt_narx: 10, f2_summa: 9, f2_narx: 9, f2_narx_farq_foiz: -10, qoldiq_summa: 20, f2_mumkin_summa: 11, asl_smeta_summa: 40, direct_fakt_summa: 1, almashtirilgan_summa: 0 };
    const { json } = await oqi({ jadval: 't2_qator_holat', filtr: 'obyekt_id=eq.5' }, [{ ...h, ...pul }]);
    expect(json.qatorlar).toEqual([{ ...h, ...Object.fromEntries(Object.keys(pul).map((k) => [k, null])) }]);
  });
  it('t2_akt_qator: tasdiqlangan narx va raw_snapshot ichidagi pul ham yopiq; storno bog‘i va hajm qoladi', async () => {
    const { json } = await oqi({ jadval: 't2_akt_qator', filtr: 'akt_id=eq.9&raw_snapshot->>stornoOf=eq.3' }, [{ id: 1, kompaniya_id: 17, hajm: 2, certified_quantity: 2, certified_unit_price: 5, certified_amount: 10,
      baseline_narx: 5, baseline_summa: 10, actual_narx: 6, variance_summa: 1, basis_approved_price_snapshot: 5, narx_manba: 'smeta', narx_manba_id: 4,
      raw_snapshot: { source: 'storno', stornoOf: 3, enteredQuantity: 2, enteredUnitPrice: 5, enteredAmount: 10, kerak: 7, qolTahrir: { narx: true, norma: 1.1, olib: [8] }, qatorlar: [{ uid: 'a', hajm: '2', narx: '5', summa: '10 000 сум' }] } }]);
    expect(json.qatorlar).toEqual([{ id: 1, kompaniya_id: 17, hajm: 2, certified_quantity: 2, certified_unit_price: null, certified_amount: null,
      baseline_narx: null, baseline_summa: null, actual_narx: null, variance_summa: null, basis_approved_price_snapshot: null, narx_manba: 'smeta', narx_manba_id: 4,
      raw_snapshot: { source: 'storno', stornoOf: 3, enteredQuantity: 2, enteredUnitPrice: null, enteredAmount: null, kerak: null, qolTahrir: { narx: true, norma: 1.1, olib: [8] }, qatorlar: [{ uid: 'a', hajm: '2', narx: null, summa: null }] } }]);
  });
  it.each([
    ['t2_qator', { narx: 1, summa: 2 }], ['t2_f2_tafsilot', { narx: 1, summa: 2, certified_unit_price: 1, certified_amount: 2, gorunish_narx: 1, gorunish_summa: 2 }],
    ['t2_f2_kat_oy', { jami_summa: 5, malum_summa: 5 }], ['t2_viborka', { narx: 3, summa: 6 }], ['t2_viborka_holat', { narx: 3, summa: 6 }],
    ['t2_ish_turi', { narx: 3 }], ['t2_qoshimcha_ish', { smeta: 1, fakt: 2, f2_olingan: 3 }],
  ])('%s: pul null, miqdor joyida', async (jadval, pul) => {
    const { json } = await oqi({ jadval, filtr: 'kompaniya_id=eq.17' }, [{ id: 1, kompaniya_id: 17, hajm: 2, obyomi: 4, jami_hajm: 7, nomalum_soni: 0, ...pul }]);
    expect(json.qatorlar).toEqual([{ id: 1, kompaniya_id: 17, hajm: 2, obyomi: 4, jami_hajm: 7, nomalum_soni: 0, ...Object.fromEntries(Object.keys(pul).map((k) => [k, null])) }]);
  });
  it('t2_sklad_harakat: umumiy qatlam (_shared/pul-yashirish.ts) narxni yopadi va qatorda belgi qo‘yadi, miqdor joyida', async () => {
    const { json } = await oqi({ jadval: 't2_sklad_harakat', filtr: 'kompaniya_id=eq.17' }, [{ id: 1, kompaniya_id: 17, hajm: 2, obyomi: 4, narx: 3 }]);
    expect(json.qatorlar).toEqual([{ id: 1, kompaniya_id: 17, hajm: 2, obyomi: 4, narx: null, pul_yashirin: true }]);
  });
  it('t2_topilmaganlar: kuzatuvchiga jadvalning o‘zi yopiq (_shared/oqish-darajasi.ts), bazaga so‘rov ketmaydi', async () => {
    const { status, json, sorovlar } = await oqi({ jadval: 't2_topilmaganlar', filtr: 'kompaniya_id=eq.17' }, [{ id: 1, kompaniya_id: 17, taxminiy_summa: 6 }]);
    expect([status, json.ok, json.qatorlar, sorovlar.length]).toEqual([403, false, undefined, 0]);
  });
  it('t2_ozgarish: narx tahririning eski/yangi qiymati yopiq, hajm tahriri ochiq; `maydon` so‘ralmasa server o‘zi o‘qiydi', async () => {
    const q = [{ id: 1, maydon: 'narx', eski: '5', yangi: '6' }, { id: 2, maydon: 'hajm', eski: '1', yangi: '2' }];
    const { json, sorovlar } = await oqi({ jadval: 't2_ozgarish', filtr: 'kompaniya_id=eq.17', ustunlar: 'id,eski,yangi' }, q);
    expect(sorovlar[0].searchParams.get('select')).toBe('id,eski,yangi,maydon');
    expect(json.qatorlar).toEqual([{ id: 1, eski: null, yangi: null }, { id: 2, eski: '1', yangi: '2' }]);
  });
  it.each([
    ['t2_daraxt', { filtr: 'obyekt_id=eq.5&narx=gt.100' }], ['t2_daraxt', { filtr: 'obyekt_id=eq.5&summa=is.null' }], ['t2_daraxt', { filtr: 'obyekt_id=eq.5', tartib: 'id.asc,narx.desc' }],
    ['t2_qator_holat', { filtr: 'obyekt_id=eq.5&f2_summa=not.is.null' }], ['t2_akt_qator', { filtr: 'raw_snapshot->>enteredUnitPrice=eq.5' }], ['t2_akt_qator', { filtr: 'raw_snapshot->>kerak=eq.5' }],
    ['t2_ozgarish', { filtr: 'maydon=eq.narx&yangi=eq.6' }],
  ])('%s: pul ustuni bo‘yicha filtr/tartib rad — %j', async (jadval, so) => {
    const { status, json, sorovlar } = await oqi({ jadval, ...so }, [DARAXT]);
    expect(status).toBe(400);
    expect(json).toMatchObject({ ok: false, code: 'NARX_YOPIQ' });
    expect(json.error).toMatch(/pul ko‘rish huquqi yo‘q/);
    expect(sorovlar).toHaveLength(0);
  });
});

describe('/api/sb: ombor va RPC', () => {
  it.each([['omborchi', { narx: 3 }], ['kuzatuvchi', { narx: null, pul_yashirin: true }]])('kirim narxi: %s -> %j', async (rol, pul) => {
    const { json } = await oqi({ jadval: 't2_sklad_harakat', filtr: 'kompaniya_id=eq.17' }, [{ id: 1, kompaniya_id: 17, obyomi: 4, narx: 3 }], { 17: rol });
    expect(json.qatorlar).toEqual([{ id: 1, kompaniya_id: 17, obyomi: 4, ...pul }]);
  });
  it('jsonPulsiz: F-2 aniq qatorlari (RPC) hajm bilan, narxsiz', () => {
    expect(jsonPulsiz({ ok: true, qatorlar: [{ akt_qator_id: 1, qator_id: 2, certified_quantity: 3, certified_unit_price: 4, certified_amount: 12, provenance: 'EXACT' }] }))
      .toEqual({ ok: true, qatorlar: [{ akt_qator_id: 1, qator_id: 2, certified_quantity: 3, certified_unit_price: null, certified_amount: null, provenance: 'EXACT' }] });
  });
});

describe('/api/sb: pul huquqi bor a’zo — avvalgidek', () => {
  it.each(['pto', 'boss', 'rahbar'])('%s: narx, summa va pul bo‘yicha tartib', async (rol) => {
    const { json } = await oqi({ jadval: 't2_daraxt', filtr: 'obyekt_id=eq.5&narx=gt.100', tartib: 'summa.desc' }, [DARAXT], { 17: rol });
    expect(json.qatorlar).toEqual([DARAXT]);
    expect(json).not.toHaveProperty('pul_yopiq');
  });
  it('superadmin — o‘zgarmaydi', async () => {
    const { json } = await oqi({ jadval: 't2_daraxt', filtr: 'obyekt_id=eq.5&narx=gt.100' }, [DARAXT], { 17: 'kuzatuvchi' }, true);
    expect(json.qatorlar).toEqual([DARAXT]);
  });
  it('ikki kompaniya (birida boss, birida kuzatuvchi): har qator o‘z kompaniyasi bo‘yicha; so‘ralmagan kompaniya_id javobga chiqmaydi', async () => {
    const q = [DARAXT, { ...DARAXT, id: 2, kompaniya_id: 18 }, { ...DARAXT, id: 3, kompaniya_id: null }];
    const { json, sorovlar } = await oqi({ jadval: 't2_daraxt', filtr: 'obyekt_id=in.(5,6)', ustunlar: 'id,hajm,narx' }, q, { 17: 'boss', 18: 'kuzatuvchi' });
    expect(sorovlar[0].searchParams.get('select')).toBe('id,hajm,narx,kompaniya_id');
    expect(json.qatorlar).toEqual([{ id: 1, hajm: 12.5, narx: 1000 }, { id: 2, hajm: 12.5, narx: null }, { id: 3, hajm: 12.5, narx: null }]);
    const bitta = await oqi({ jadval: 't2_daraxt', filtr: 'kompaniya_id=eq.17&narx=gt.1', ustunlar: 'id,narx' }, [DARAXT], { 17: 'boss', 18: 'kuzatuvchi' });
    expect(bitta.json.qatorlar).toEqual([{ id: 1, narx: 1000 }]);
  });
});

describe('ustun tasnifi', () => {
  it('manba belgisi va noma’lum SONI pul emas; yangi narx/summa ustuni o‘zi yopiladi', () => {
    for (const u of ['narx_manba', 'narx_manba_id', 'narx_usul', 'f2_summa_yoq', 'f2_summa_nomalum', 'narxsiz_qator', 'hajm', 'norma']) expect(pulUstunimi('t2_qator', u)).toBe(false);
    for (const u of ['yangi_narx', 'summa_qqs', 'narx_izoh', 'unit_price']) expect(pulUstunimi('t2_qator', u)).toBe(true);
  });
  it('jsonb: kaliti noma’lum son yopiladi, matn va bayroq qoladi', () => {
    expect(jsonPulsiz({ davr: '2026-01', olingan: 5, narxsizSabab: 'ongli', faol: true, narx: 'besh ming', hajm: 0 })).toEqual({ davr: '2026-01', olingan: null, narxsizSabab: 'ongli', faol: true, narx: null, hajm: 0 });
  });
});
