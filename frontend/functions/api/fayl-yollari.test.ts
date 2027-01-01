import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ROLE_PERMISSIONS } from '../../src/lib/company-authorization/effective-authorization';
import { SCOPED_APIS, requestPermission } from '../_shared/permission-policy';
import { imzola } from '../_shared/auth';
import { onRequestGet as hujjatOl } from './hujjat-ol';
import { onRequestGet as diskOl } from './hujjat-maydoni-ol';

/**
 * FAYL YO‘LLARI QO‘RIQCHISI. R2 dan bayt o‘qiydigan har server fayli shu ro‘yxatda va ruxsatni kim hal qilishi yozilgan. Yangi fayl qo‘shilsa sinov YIQILADI:
 * odamga kompaniya fayli chiqsa — YOL ga (ruxsatni baza tekshiradi: 20270303210900, supabase/tests/fayl-yollari-pglite.mjs dagi to‘qqiz past lavozim sinovi), aks holda XIZMAT ga sababi bilan.
 */
const NOZIK = ['usta', 'brigadir', 'mexanik', 'omborchi', 'ishchi', 'qorovul', 'kassir', 'haydovchi', 'geodezist'] as const;
const ILDIZ = join(__dirname, '..');

/** Kompaniya fayli odamga chiqadigan eshiklar va faylni hal qiladigan RPC lar (hammasi pglite sinovida). */
const YOL: Record<string, string[]> = {
  'api/hujjat-ol.ts': ['t2_document_canonical_get_v1', 't2_tomon_hujjat_ol_v1', 't2_hujjat_aylanish_hujjat_ol_v1', 't2_chizma_fayl_ol_v1', 't2_nashr_hujjat_ol_v1', 't2_foto_dalil_hujjat_ol_v1'],
  'api/hujjat-maydoni-ol.ts': ['t2_hm_yuklab_v1', 't2_hm_havola_ol_v1', 't2_hm_taqdim_yuklab_v1'],
  'api/suhbat-media.ts': [], // suhbat a'zoligini suhbat xizmati tekshiradi; fayl kompaniya hujjati emas, suhbatga yuborilgan nusxa
  'api/hujjat-paket.ts': [], // kalitda so'rovchi odam; tarkibi ichki hujjat-ol / hujjat-maydoni-ol / hujjat-yarat orqali, o'sha odam nomidan yig'iladi
  'api/hujjat-yarat.ts': [], // tayyor F-2 nusxasi: _shared/hujjat-tayyor.ts, t2_hujjat_tayyor_ol_v2 f2.read ni so'raydi; qolgani so'rovchining o'z huquqi bilan yasaladi
  '_shared/hujjat-korinish-kesh.ts': [], // hujjat-yarat ichidagi ko'rinish keshi (kalitda odam va huquqi)
  'api/loyiha-ai-oqish.ts': [], 'api/loyiha-ekstraksiya.ts': [], // chizma matni: sessiya kompaniyasi, faylning o'z xeshi bilan
  'api/yuk-dalil.ts': ['t2_yb_p4_dalil_ol_v1'], 'api/darvoza-foto.ts': ['t2_dv_foto_v1'], 'api/mobil/avatar.ts': [], 'api/bozor-rasm.ts': [], // reys qatnashchisi, darvoza huquqi, o'z surati, ochiq e'lon rasmi
  '_shared/obyekt-paket-r2.ts': [], // obyekt paketi: api/obyekt-paket.ts smeta, F-2 va narx ruxsatining HAMMASINI so'raydi
};
const XIZMAT = [
  // faqat xesh hisoblaydi, baytni qaytarmaydi
  'api/imzo.ts',
  // ochiq yoki umumiy ma'lumotnoma, reliz fayllari
  '_shared/r2-malumotnoma.ts', '_shared/normativ-evidence.ts', '_shared/normativ-r2-index.ts', '_shared/narx-katalog-snapshot.ts', '_shared/reliz-fayl.ts', '_shared/telegram-reliz.ts', '_shared/uy-ochiq.ts',
  'api/catalog-release.ts', 'api/hour-price-catalog.ts', 'api/narx-katalog.ts', 'api/narx-katalog-nashr.ts', 'api/norm-katalog.ts', 'api/norm-library.ts',
  // server xizmati: arxiv, saqlash qatlami, yuklash (o'z yuklagan baytini tekshirish), kanal qoralamasi, suhbat arxivi
  '_shared/arxiv-reja.ts', '_shared/arxiv.ts', '_shared/r2-saqlash.ts', '_shared/hujjat-maydoni.ts', '_shared/hujjat-maydoni-bolak.ts', '_shared/telegram-kanal.ts', '_shared/jarvis-conversation-archive.ts', '_shared/tajriba-tick.ts',
  'api/arxiv-tick.ts', 'api/muhr-isit.ts', 'api/tajriba-indeks.ts', 'api/tajriba-tick.ts',
];
const OQISH = /R2_CANONICAL[!)]*\??\.get\(|\br2Oqi\(|\b(?:bucket|r2|b|R2)\.get\(/;

const fayllar = (d: string): string[] => readdirSync(d, { withFileTypes: true }).flatMap((e) => e.isDirectory() ? fayllar(join(d, e.name)) : /\.ts$/.test(e.name) && !/\.test\.ts$|\.d\.ts$/.test(e.name) ? [join(d, e.name)] : []);
const HAMMA = fayllar(ILDIZ).map((f) => ({ nom: relative(ILDIZ, f), matn: readFileSync(f, 'utf8') }));

describe('fayl yo‘llari hisobda', () => {
  it('R2 dan bayt o‘qiydigan yangi fayl ruxsatsiz qo‘shilmaydi', () => {
    const topildi = HAMMA.filter((f) => OQISH.test(f.matn)).map((f) => f.nom).sort();
    expect(topildi).toEqual([...Object.keys(YOL), ...XIZMAT].sort());
  });
  it('eshiklar aynan shu RPC larni so‘raydi va fayl beradigan RPC boshqa joydan chaqirilmaydi', () => {
    const RPC = /['"`](t2_[a-z0-9_]*(?:hujjat_ol|fayl_ol|canonical_get|yuklab|havola_ol|tayyor_ol|dalil_ol|dv_foto)[a-z0-9_]*)['"`]/g;
    for (const [nom, kutilgan] of Object.entries(YOL)) for (const r of kutilgan) expect(HAMMA.find((f) => f.nom === nom)!.matn, `${nom}: ${r}`).toContain(r);
    const bor = new Set([...Object.values(YOL).flat(), 't2_yb_hujjat_ol_v1', 't2_hujjat_tayyor_ol_v1', 't2_hujjat_tayyor_ol_v2', 't2_suhbat_havola_ol_v1']); // reys maydonlari; suhbatga taklif havolasi; tayyor F-2 fayl raqami (f2.read)
    const notanish = HAMMA.flatMap((f) => [...f.matn.matchAll(RPC)].map((m) => m[1])).filter((r) => !bor.has(r));
    expect([...new Set(notanish)], 'yangi fayl RPC: YOL ga va pglite sinoviga qo‘shing').toEqual([]);
  });
  it('telefon ilovasi aynan shu eshiklardan o‘tadi, o‘zi R2 o‘qimaydi', () => {
    const mobil = HAMMA.find((f) => f.nom === 'api/mobil/bff.ts')!.matn;
    for (const x of ["import { onRequestGet as hujjatOlGet } from '../hujjat-ol'", "'/api/hujjat-ol': { GET: hujjatOlGet }", "import { onRequestGet as hujjatMaydoniOlGet } from '../hujjat-maydoni-ol'", "'/api/hujjat-maydoni-ol': { GET: hujjatMaydoniOlGet }"]) expect(mobil).toContain(x);
    for (const nom of ['api/mobil/bff.ts', 'api/desktop/bff.ts', '_shared/telegram-toliq-hujjat.ts', '_shared/telegram-toliq-paket.ts', '_shared/telegram-disk.ts']) expect(OQISH.test(HAMMA.find((f) => f.nom === nom)!.matn), nom).toBe(false);
  });
});

describe('shlyuz: hujjat-ol', () => {
  it('document.read so‘raydi; ishchi, qorovul, kassir, haydovchi, geodezist kira olmaydi', () => {
    expect(SCOPED_APIS.has('hujjat-ol')).toBe(true);
    expect(requestPermission('hujjat-ol', 'GET', {}, new URLSearchParams('id=1'))).toBe('document.read');
    expect(NOZIK.filter((r) => (ROLE_PERMISSIONS as Record<string, readonly string[]>)[r].includes('document.read'))).toEqual(['usta', 'brigadir', 'mexanik', 'omborchi']);
  });
});

describe('baza rad etsa bayt o‘qilmaydi', () => {
  const env = { SUPABASE_URL: 'https://test.supabase.co', SUPABASE_KEY: 'k', SESSIYA_KALIT: 's'.repeat(32) };
  afterEach(() => vi.unstubAllGlobals());
  async function sora(handler: typeof hujjatOl, yol: string, rol: string, javob: (rpc: string) => unknown) {
    const rpc: string[] = [], get = vi.fn(async () => ({ body: 'x', size: 1, arrayBuffer: async () => new ArrayBuffer(1) }));
    vi.stubGlobal('fetch', vi.fn(async (u: string) => { const n = new URL(String(u)).pathname.replace('/rest/v1/rpc/', '').replace('/rest/v1/', ''); rpc.push(n); return Response.json(n.startsWith('t2_') && !n.includes('registry') ? javob(n) : []); }));
    const token = await imzola({ rol: rol as never, email: 'a@b.uz', foydalanuvchi_id: 7, kompaniyalar: [{ kompaniya_id: 17, rol }] } as never, env.SESSIYA_KALIT);
    const res = await handler({ request: new Request('https://test' + yol, { headers: { Cookie: 'sess=' + token } }), env: { ...env, R2_CANONICAL: { get } }, data: {}, params: {}, waitUntil: () => undefined } as never);
    return { status: res.status, rpc, get };
  }
  const RAD = { ok: false, code: 'DOCUMENT_FORBIDDEN' };
  it.each(NOZIK)('hujjat-ol: %s — olti yo‘lning hammasi so‘raladi, 403, R2 tegilmaydi', async (rol) => {
    const r = await sora(hujjatOl, '/api/hujjat-ol?id=5', rol, () => RAD);
    expect(r.status).toBe(403);
    expect(r.rpc).toEqual(YOL['api/hujjat-ol.ts']);
    expect(r.get).not.toHaveBeenCalled();
  });
  it.each(YOL['api/hujjat-ol.ts'])('hujjat-ol: %s ruxsat bersa fayl beriladi', async (ochiq) => {
    const r = await sora(hujjatOl, '/api/hujjat-ol?id=5', 'pto', (n) => n === ochiq ? { ok: true, r2_key: 'docs/1', mime_type: 'image/png' } : RAD);
    expect([r.status, r.get.mock.calls.length]).toEqual([200, 1]);
  });
  it.each(NOZIK.flatMap((r) => [['?id=5', r], ['?taqdim=3&el=4', r]]))('hujjat-maydoni-ol%s: %s — rad, R2 tegilmaydi', async (q, rol) => {
    const r = await sora(diskOl as never, '/api/hujjat-maydoni-ol' + q, rol, () => ({ ok: false, code: 'RUXSAT_YOQ' }));
    expect(r.status).toBeGreaterThanOrEqual(400);
    expect(r.rpc.filter((x) => !YOL['api/hujjat-maydoni-ol.ts'].includes(x))).toEqual([]);
    expect(r.get).not.toHaveBeenCalled();
  });
});
