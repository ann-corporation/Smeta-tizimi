import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { imzola } from './auth';
import { vakolatKeshTozala } from './role-authority';
import { narxNiqob, niqobQattiq, oynaJadval, oynaKeshTozala, oynaNishonlar, pulMatniTozala } from './oyna-narx';
import { onRequest } from '../api/_middleware';
import { onRequestPost as sb } from '../api/sb';
import { onRequestPost as aiSavol } from '../api/ai-savol';
import { ROLE_PERMISSIONS } from '../../src/lib/company-authorization/effective-authorization';

/* Kompaniya 3 = subpudratchi. 1000 = kelishuvdan tug'ilgan oyna obyekt, 55 = o'z obyekti, qator 7001 -> oyna, akt 9001 -> oyna. */
const env = { SUPABASE_URL: 'https://test.supabase.co', SUPABASE_KEY: 'server-only', SESSIYA_KALIT: 'k'.repeat(32) };
type Tana = Record<string, unknown>;
type Sozlama = { rol?: string; ruxsat?: string[]; qamrov?: 'ok' | 'yiqildi' | 'yoq'; qatorlar?: Tana[]; natija?: unknown; ishlovchi?: unknown; handler?: (c: never) => unknown; boshqaKompaniya?: string };

async function yur(path: string, body: Tana | null, s: Sozlama = {}, oxirigacha = false) {
  const rol = s.rol ?? 'prorab';
  const permissions = [...ROLE_PERMISSIONS[rol as 'prorab'], ...(s.ruxsat ?? [])];
  const sorovlar: string[] = [];
  vi.stubGlobal('fetch', vi.fn(async (xom: string) => {
    const u = new URL(xom); sorovlar.push(decodeURIComponent(u.pathname + u.search));
    if (u.pathname.endsWith('/rpc/t2_men_v1')) return Response.json({ ok: true, platform_role: 'none', foydalanuvchi: { holat: 'faol' }, context_kompaniyalar: [{ kompaniya_id: 3, effective_role: rol, permissions, explicit_denials: [] }, ...(s.boshqaKompaniya ? [{ kompaniya_id: 4, effective_role: s.boshqaKompaniya, permissions: ROLE_PERMISSIONS[s.boshqaKompaniya as 'boss'], explicit_denials: [] }] : [])] });
    if (u.pathname.endsWith('/t2_sub_qamrov')) return s.qamrov === 'yiqildi' ? new Response('x', { status: 500 }) : s.qamrov === 'yoq' ? new Response('{}', { status: 404 }) : Response.json([{ oyna_obyekt_id: 1000 }]);
    const id = u.searchParams.get('id'), sel = u.searchParams.get('select');
    if (id && (sel === 'kompaniya_id' || sel === 'obyekt_id')) return Response.json(id.replace(/^(eq\.|in\.\()|\)$/g, '').split(',').map((x) => ({ kompaniya_id: x === '77' ? 4 : 3, obyekt_id: x === '7001' || x === '9001' ? 1000 : 55 }))); // 77 - ikkinchi kompaniya obyekti
    if (u.pathname.includes('/rpc/')) return Response.json(s.natija ?? { ok: true });
    return Response.json(s.qatorlar ?? [], { headers: { 'content-range': `0-0/${(s.qatorlar ?? []).length}` } });
  }));
  const token = await imzola({ rol: 'prorab', foydalanuvchi_id: 7, kompaniyalar: [{ kompaniya_id: 3, rol: 'prorab' }] } as never, env.SESSIYA_KALIT);
  const request = new Request('https://site' + path, { method: body ? 'POST' : 'GET', headers: { Cookie: 'sess=' + token, 'Content-Type': 'application/json' }, ...(body ? { body: JSON.stringify(body) } : {}) });
  const data: Tana = {};
  const next = vi.fn(async () => (s.handler ? s.handler({ request, env, data } as never) : oxirigacha ? sb({ request, env, data } as never) : Response.json(s.ishlovchi ?? { ok: true })) as Response);
  const r = await onRequest({ request, env, data, next, waitUntil: () => undefined } as never);
  return { holat: r.status, javob: (await r.json()) as Tana, next, sorovlar };
}
beforeEach(() => { vakolatKeshTozala(); oynaKeshTozala(); });
afterEach(() => vi.unstubAllGlobals());

describe('subpudratchi prorabi: oyna obyektda hajm bor, narx yo\'q', () => {
  it('rol shabloni o\'zgarmagan: prorabda narx.read bor, financial.read yo\'q', () => {
    expect(ROLE_PERMISSIONS.prorab).toContain('narx.read'); expect(ROLE_PERMISSIONS.prorab).not.toContain('financial.read');
  });
  it.each<[string, Tana | null]>([
    ['/api/obyekt-paket?obyekt_id=1000', null], ['/api/obyekt-tugun-summa?obyekt_id=1000', null], ['/api/object-financials?obyekt_id=1000', null],
    ['/api/sb', { soro: 'obyekt_f2_paket_v1', obyekt_id: 1000 }], ['/api/sb', { soro: 'akt_summa_paket_v1', akt_id: 9001 }], ['/api/sb', { soro: 'ai_kontekst', obyekt_id: 1000 }],
    ['/api/sb-yoz', { amal: 'narx_belgila', qator_id: 7001, narx: 1 }],
  ])('pul yo\'li rad: %s %j', async (path, body) => {
    const r = await yur(path, body); expect(r.holat).toBe(403); expect(r.next).not.toHaveBeenCalled();
  });
  it('o\'z obyektida va PTO/rahbarda hech narsa o\'zgarmaydi; financial.read berilgan prorabga ochiq', async () => {
    expect((await yur('/api/obyekt-paket?obyekt_id=55', null)).holat).toBe(200);
    for (const s of [{ rol: 'pto' }, { rol: 'rahbar' }, { ruxsat: ['financial.read'] }]) {
      vakolatKeshTozala(); oynaKeshTozala();
      const r = await yur('/api/obyekt-paket?obyekt_id=1000', null, s); expect(r.holat).toBe(200);
      expect(r.sorovlar.some((x) => x.includes('t2_sub_qamrov'))).toBe(false); // boshqa hech kimga ortiqcha so'rov yo'q
    }
  });
  it('hajm yozish yo\'li ochiq qoladi', async () => {
    // Oyna ro'yxati o'qilmasa ham: hajm yozish bu qoidaga bog'liq emas.
    const r = await yur('/api/sb-yoz', { amal: 'usta_fakt_qaror_v1', obyekt_id: 1000, kompaniya_id: 3 }, { qamrov: 'yiqildi' });
    expect(r.holat).toBe(200); expect(r.next).toHaveBeenCalled();
  });
  it('ro\'yxat o\'qilmasa yopiq (503), modul bazada yo\'q bo\'lsa cheklov yo\'q', async () => {
    expect((await yur('/api/obyekt-paket?obyekt_id=1000', null, { qamrov: 'yiqildi' })).holat).toBe(503);
    vakolatKeshTozala(); oynaKeshTozala();
    expect((await yur('/api/obyekt-paket?obyekt_id=1000', null, { qamrov: 'yoq' })).holat).toBe(200);
  });
  it('jadval o\'qishi uchidan uchigacha: hajm qaytadi, narx va summa null (0 emas)', async () => {
    const r = await yur('/api/sb', { jadval: 't2_qator', filtr: 'obyekt_id=eq.1000', ustunlar: 'id,nom,hajm,narx,summa' }, { qatorlar: [{ id: 7001, nom: 'Beton', hajm: 70.3, narx: 1000.55, summa: 70372 }] }, true);
    expect(r.holat).toBe(200); expect(r.javob.qatorlar).toEqual([{ id: 7001, nom: 'Beton', hajm: 70.3, narx: null, summa: null, narx_yopiq: true }]);
    const b = await yur('/api/sb', { jadval: 't2_obyekt_jami', filtr: 'kompaniya_id=eq.3' }, { qatorlar: [{ id: 1000, nom: 'Oyna', jami: 70372 }, { id: 55, nom: 'O\'zi', jami: 5 }] }, true);
    expect(b.javob.qatorlar).toEqual([{ id: 1000, nom: 'Oyna', jami: null, narx_yopiq: true }, { id: 55, nom: 'O\'zi', jami: 5 }]);
  });
  it('obyekt ustuni so\'ralmasa yoki pul bo\'yicha qidirilsa yopiq obyekt qatorlari bazadan ham olinmaydi', async () => {
    const r = await yur('/api/sb', { jadval: 't2_qator', filtr: 'kompaniya_id=eq.3', ustunlar: 'id,narx' }, { qatorlar: [] }, true);
    expect(r.sorovlar.some((x) => x.includes('or=(obyekt_id.is.null,obyekt_id.not.in.(1000))'))).toBe(true);
    for (const so of [{ filtr: 'obyekt_id=eq.1000&narx=gt.900' }, { filtr: 'obyekt_id=eq.1000', tartib: 'summa.desc' }]) expect(oynaJadval('t2_qator', so, [1000]).filtr).toMatch(/not\.in\.\(1000\)/);
    expect(oynaJadval('t2_qator', { filtr: 'obyekt_id=eq.55&narx=gt.900' }, [1000]).filtr).toBeUndefined();
  });
  it('kompaniya bo\'yicha RPC javobi: faqat yopiq obyekt qatori niqoblanadi, ichma-ich ham', () => {
    expect(narxNiqob({ ok: true, qatorlar: [{ obyekt_id: 1000, hajm: 2, hujjat_jami: 9, aktlar: [{ summa: 9, hajm: 1 }] }, { obyekt_id: 55, summa: 3 }] }, [1000]))
      .toEqual({ ok: true, qatorlar: [{ obyekt_id: 1000, hajm: 2, hujjat_jami: null, aktlar: [{ summa: null, hajm: 1, narx_yopiq: true }], narx_yopiq: true }, { obyekt_id: 55, summa: 3 }] });
    const x = { a: 1 }; expect(narxNiqob(x, undefined)).toBe(x);
  });

  /* ───── Nazorat topgan yo'llar (2026-12-31): ro'yxatda yo'q narsa yopiq ───── */
  it.each<[string, Tana | null]>([
    ['/api/sb', { soro: 'f2_portfel_v1', kompaniya_id: 3 }], ['/api/sb', { soro: 'f2_portfel_summa_v1', kompaniya_id: 3 }], ['/api/sb', { soro: 'ai_umumiy', kompaniya_id: 3 }],
    ['/api/sb', { soro: 'resurs_narx_taklif_v1', obyekt_id: 55, items: [] }], ['/api/kesh', { rpc: 't2_kesh_ostatka_paket_v1', kompaniya_id: 3, object_ids: [55, 1000] }],
    ['/api/sb', { soro: 'shartnoma_svod_v1', kompaniya_id: 3 }], ['/api/kesh', { rpc: 't2_kesh_pul_yopilgan_narx_v1', kompaniya_id: 3 }],
    ['/api/object-ostatka?kompaniya_id=3&obyektlar=55,1000', null], ['/api/hujjat-nazorat?amal=forma3-dastlabki&forma3_id=5&obyekt_id=55', null],
    ['/api/hujjat-yarat', { amal: 'yarat', tur: 'forma3', kompaniya_id: 3, obyekt_id: 55, f3_id: 5 }], ['/api/smeta-studio', { amal: 'ol', kompaniya_id: 3 }], ['/api/yangi-yol?kompaniya_id=3', null],
    // O'z obyekti raqami yonida oyna: qaysi manbada tursa ham.
    ['/api/sb', { soro: 'obyekt_f2_paket_v1', obyekt_id: 55, filtr: 'obyekt_id=eq.1000' }], ['/api/obyekt-paket?obyekt_id=55&obyekt_id=1000', null], ['/api/sb?obyekt_id=1000', { soro: 'ai_kontekst', obyekt_id: 55 }],
    ['/api/sb-yoz', { amal: 'narx_belgila', obyekt_id: 55, qator_id: 7001, narx: 1 }], ['/api/sb-yoz', { amal: 'narx_belgila', obyekt_id: 55, qatorlar: [{ qator_id: 7001 }] }],
  ])('yopiq: %s %j', async (path, body) => {
    const r = await yur(path, body); expect(r.holat).toBe(403); expect(r.next).not.toHaveBeenCalled();
  });
  it('ikki filtr: tanada o\'z obyekti, filtrda oyna: narx baribir null', async () => {
    const qator = { id: 7001, obyekt_id: 1000, nom: 'Beton', hajm: 70.3, narx: 1000.55, summa: 70372 };
    for (const b of [{ obyekt_id: 55, filtr: 'obyekt_id=eq.1000' }, { obyekt_id: 55, filtr: 'obyekt_id=in.(1000)' }, { qator_id: 5, filtr: 'id=eq.7001' }, { kompaniya_id: 3, filtr: '' }]) {
      const r = await yur('/api/sb', { jadval: 't2_qator', ...b }, { qatorlar: [qator] }, true);
      expect(r.holat, JSON.stringify(b)).toBe(200); expect(r.javob.qatorlar).toEqual([{ ...qator, narx: null, summa: null, narx_yopiq: true }]);
    }
  });
  it('obyekti yo\'q pulli jadval (shartnoma): summa null, summa bo\'yicha qidirib bo\'lmaydi', async () => {
    const r = await yur('/api/sb', { jadval: 't2_shartnoma', filtr: 'kompaniya_id=eq.3' }, { qatorlar: [{ id: 9, raqam: '12', nom: 'SUB-1', summa_bez_nds: 5e6, chel_stavka: 30000, retention_foiz: 5 }] }, true);
    expect(r.javob.qatorlar).toEqual([{ id: 9, raqam: '12', nom: 'SUB-1', summa_bez_nds: null, chel_stavka: null, retention_foiz: null, narx_yopiq: true }]);
    expect((await yur('/api/sb', { jadval: 't2_shartnoma', filtr: 'summa_bez_nds=gt.1' }, {}, true)).holat).toBe(403);
  });
  it('hajm kerak bo\'lgan yo\'l ochiq, javobidan pul olinadi (nakopitelniy, f2-buyruq, xarita)', async () => {
    const ishlovchi = { ok: true, qatorlar: [{ qator_id: 7001, kod: 'E06', nom: 'Beton', smeta_hajm: 10, f2_hajm: 4, narx: 99, summa: 396, bosqich: '1 234.5' }], jami: { '2026-01': 396 }, izoh: 'F-2: 1 234 567 so\'m' };
    for (const [path, body] of [['/api/hujjat-nazorat?amal=nakopitelniy&obyekt_id=1000', null], ['/api/f2-buyruq', { amal: 'vosita', nom: 'f2', kompaniya_id: 3, args: { akt_id: 9001 } }], ['/api/sb', { soro: 'mindmap_grafi_v4', kompaniya_id: 3 }]] as const) {
      const r = await yur(path, body, { ishlovchi });
      expect(r.holat, path).toBe(200);
      expect(r.javob).toEqual({ ok: true, qatorlar: [{ qator_id: 7001, kod: 'E06', nom: 'Beton', smeta_hajm: 10, f2_hajm: 4, narx: null, summa: null, bosqich: null }], jami: { '2026-01': null }, izoh: 'F-2: —', narx_yopiq: true });
    }
    // Fayl qaytaradigan javob niqoblanmaydi - yopiladi.
    const f = await yur('/api/grafik?kompaniya_id=3&obyekt_id=1000', null, { handler: () => new Response('PDF', { headers: { 'Content-Type': 'application/pdf' } }) }); expect(f.holat).toBe(403);
  });
  it('o\'z obyektida narx ochiq qoladi (paket, nakopitelniy, f2-buyruq, akt, narx yozish)', async () => {
    const ishlovchi = { ok: true, summa: 5 };
    for (const [path, body] of [['/api/hujjat-nazorat?amal=nakopitelniy&obyekt_id=55', null], ['/api/f2-buyruq', { amal: 'vosita', nom: 'f2_royxat', kompaniya_id: 3, args: { obyekt_id: 55 } }], ['/api/sb', { soro: 'akt_summa_paket_v1', akt_id: 9002 }],
      ['/api/sb-yoz', { amal: 'narx_belgila', qator_id: 5, narx: 1 }], ['/api/object-ostatka?kompaniya_id=3&obyektlar=55,56', null], ['/api/kesh', { rpc: 't2_kesh_ostatka_paket_v1', kompaniya_id: 3, object_ids: [55] }]] as const)
      expect((await yur(path, body, { ishlovchi })).javob, path).toEqual(ishlovchi);
  });
  it('AI: o\'z suhbatlari va aniq savol ochiq, erkin savol va butun kompaniya vositalari yopiq', async () => {
    expect((await yur('/api/agent-ish', { amal: 'suhbat_page', kompaniya_id: 3 })).holat).toBe(200);
    for (const [path, body] of [['/api/agent-ish', { amal: 'kasb_savol', kompaniya_id: 3 }], ['/api/smeta-ai', { kompaniya_id: 3 }]] as const) { const r = await yur(path, body); expect(r.holat).toBe(403); expect(r.javob.code).toBe('SCOPED_AI_REQUIRED'); }
    const r = await yur('/api/ai-savol', { kompaniya_id: 3, savol: 'Obyektlar bo‘yicha holatni batafsil tahlil qilib ber' }, { handler: aiSavol as never });
    expect(r.holat).toBe(403); expect(r.javob.code).toBe('SCOPED_AI_REQUIRED');
  });
  it('bir odam ikki kompaniyada: o\'z firmasida rahbar bo\'lsa u yerda cheklov yo\'q, lekin u orqali subpudrat narxiga yo\'l ochilmaydi', async () => {
    const s: Sozlama = { boshqaKompaniya: 'boss', ishlovchi: { ok: true, summa: 5 } };
    expect((await yur('/api/sb', { soro: 'f2_portfel_v1', kompaniya_id: 4 }, s)).javob).toEqual({ ok: true, summa: 5 });
    expect((await yur('/api/obyekt-paket?obyekt_id=77', null, s)).javob).toEqual({ ok: true, summa: 5 });
    expect((await yur('/api/sb', { soro: 'f2_portfel_v1', kompaniya_id: 3 }, s)).holat).toBe(403);
    expect((await yur('/api/sb?kompaniya_id=3', { soro: 'f2_portfel_v1', kompaniya_id: 4 }, s)).holat).toBe(403);
    expect((await yur('/api/hujjat-nazorat?amal=forma3-dastlabki&forma3_id=5&kompaniya_id=4', null, s)).holat).toBe(403);
    expect((await yur('/api/sb', { soro: 'f2_portfel_v1', kompaniya_id: 4, akt_id: 9001 }, s)).holat).toBe(403);
  });
  it('nishonlar uchala manbadan va ichma-ich yig\'iladi; noaniq filtr - noma\'lum', () => {
    const n = oynaNishonlar({ obyekt_id: 1, args: { aktIds: [2, 3], x: [{ qatorId: '4' }] }, filtr: 'obyekt_id=in.(5,6)&nom=ilike.*a*' }, new URLSearchParams('obyektlar=7,8&obyekt_id=9'));
    expect([[...n.idlar.t2_obyekt].sort(), [...n.idlar.t2_akt], [...n.idlar.t2_qator], n.nomalum]).toEqual([[1, 5, 6, 7, 8, 9], [2, 3], [4], false]);
    expect(oynaNishonlar({ filtr: 'obyekt_id=neq.5' }, new URLSearchParams()).nomalum).toBe(true);
  });
  it('qattiq niqob: raqam faqat hajm, soni va id kalitida qoladi', () => {
    expect(niqobQattiq({ id: 1, soni: 3, fakt_hajm: 2.5, qiymat: 9, a: [[1, 2]], matn: 'Jami 12,5 mln сум', sana: '2026-01-02', ok: true, x: '12 000', raqam: '12' }))
      .toEqual({ id: 1, soni: 3, fakt_hajm: 2.5, qiymat: null, a: [[null, null]], matn: 'Jami —', sana: '2026-01-02', ok: true, x: null, raqam: '12' });
    expect(pulMatniTozala('narx: 5000; hajm 7 m3')).toBe('narx: —; hajm 7 m3');
  });
});
