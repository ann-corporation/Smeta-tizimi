// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';
import { dataPermission } from '../../../../functions/_shared/permission-policy';
import lugat from '../../../i18n/lugat/qism/jarvis-nazorat.json';
import type { Oqi } from '../../taminot-nazorat/yuklash';
import { NAZORAT_NOMLARI, nazoratIntent, type NazoratNom } from './intent';
import { nazoratMatni, nazoratOqi, NAZORAT_RUXSAT, type NazoratCtx } from './korinishlar';
import { NAZORAT_SAVOLLARI, nazoratSavollari } from './savollar';

/* Faqat sintetik ma'lumot. */
const HAMMA = ['financial.read', 'document.read', 'smeta.read', 'narx.read', 'f2.read'];
const uz = (s: string, _ru: string, q?: Record<string, string | number>) => (q ? s.replace(/\{([a-z]+)\}/g, (t, n: string) => String(q[n] ?? t)) : s);
const boshOqi: Oqi = async () => ({ ok: true, qatorlar: [], jamiServerda: 0, toliq: true });
function ctx(javob: (nom: string) => unknown, o: Partial<NazoratCtx> = {}, ruxsat: readonly string[] = HAMMA) {
  const rpc = vi.fn(async (nom: string) => ({ status: 200, data: nom === 't2_modul_holat_v1' ? { ok: true, modullar: [] } : javob(nom) }));
  return { rpc, c: { kompaniyaId: 7, actorId: 3, bugun: '2026-12-23', text: uz, rpc, oqi: boshOqi, ruxsat: (p: string) => ruxsat.includes(p), ...o } as NazoratCtx };
}
const son = (j: Awaited<ReturnType<typeof nazoratOqi>>) => j.raqamlar.map((r) => r.qiymat);

describe('nazorat savollari', () => {
  it('har taklif savoli (uz va ru) o‘z vositasiga tushadi, boshqasiga emas', () => {
    for (const [savol, nom] of NAZORAT_SAVOLLARI) {
      for (const q of [savol, (lugat as Record<string, { ru: string }>)[savol].ru]) {
        expect(NAZORAT_NOMLARI.filter((n) => nazoratIntent(n, q)), q).toEqual([nom]);
      }
    }
  });
  it('yozish buyrug‘i va begona savol tanilmaydi', () => {
    for (const q of ['Pul qayerda qotib qolgan, akt yarat', 'Obyekt zarar qilyaptimi?', 'Buyurtmachi qarzi qancha?', 'AOSR imzo holati', 'M200 beton narxi?']) {
      expect(NAZORAT_NOMLARI.filter((n) => nazoratIntent(n, q)), q).toEqual([]);
    }
  });
  it('taklif ruxsatsiz rolga ko‘rsatilmaydi', () => {
    expect(nazoratSavollari(null)).toEqual([]);
    expect(nazoratSavollari(['smeta.read'])).toEqual([]);
    expect(nazoratSavollari(['document.read'])).toEqual(['Qaysi yetkazib beruvchi qimmatlashtirdi?', 'Nechta kirim narxsiz?']);
    expect(nazoratSavollari(['document.read', 'financial.read'])).toContain('Imzo kutayotgan hujjatlar bormi?');
    expect(nazoratSavollari(HAMMA)).toHaveLength(NAZORAT_SAVOLLARI.length);
  });
  it('capability lar sahifa darvozasi (dataPermission) bilan bir xil', () => {
    expect(NAZORAT_RUXSAT.pul_qotgan).toEqual([dataPermission('bux_obyekt_pnl_v1', false)]);
    expect(NAZORAT_RUXSAT.taminot_narx).toEqual([dataPermission('t2_sklad_harakat', false)]);
    expect(dataPermission('t2_narx_kuzatuv', false)).toBe('narx.read');
    expect(dataPermission('t2_akt_qator', false)).toBe('f2.read');
    expect(dataPermission('t2_qator', false)).toBe('smeta.read');
  });
});

describe('nazorat o‘qishlari', () => {
  it('chala javob ({ok:true}) hech bir vositada «0» yoki «hammasi joyida» bo‘lmaydi', async () => {
    for (const nom of NAZORAT_NOMLARI.filter((n): n is NazoratNom => n !== 'taminot_narx')) {
      const j = await nazoratOqi(ctx(() => ({ ok: true })).c, nom);
      expect(j.holat, nom).toBe('nomalum');
      expect(j.raqamlar, nom).toEqual([]);
    }
  });
  it('taminot: o‘qish yiqilsa - noma’lum', async () => {
    const j = await nazoratOqi(ctx(() => ({ ok: true }), { oqi: async () => ({ ok: false, error: 'x', qatorlar: [] }) }).c, 'taminot_narx');
    expect(j.holat).toBe('nomalum');
  });
  it('ruxsat yo‘q - hech narsa o‘qilmaydi va summa yo‘q', async () => {
    for (const nom of NAZORAT_NOMLARI) {
      const { c, rpc } = ctx(() => ({}), {}, []);
      const j = await nazoratOqi(c, nom);
      expect([j.holat, j.raqamlar.length, rpc.mock.calls.length], nom).toEqual(['rad', 0, 0]);
    }
  });
  it('server rad etsa (403 yoki RUXSAT_YOQ) - rad', async () => {
    const c = ctx(() => null, { rpc: async () => ({ status: 403, data: null }) }).c;
    expect((await nazoratOqi(c, 'pul_qotgan')).holat).toBe('rad');
    expect((await nazoratOqi(ctx(() => ({ ok: false, code: 'RUXSAT_YOQ' })).c, 'imzo_nazorat')).holat).toBe('rad');
  });
  it('Moliya ilovasi o‘chirilgan - rad, ko‘rinish o‘qilmaydi', async () => {
    const rpc = vi.fn(async () => ({ status: 200, data: { ok: true, modullar: [{ kod: 'module.moliya', holat: 'off' }] } }));
    const j = await nazoratOqi(ctx(() => null, { rpc }).c, 'pul_qotgan');
    expect([j.holat, rpc.mock.calls.length]).toEqual(['rad', 1]);
  });
  it('pul qotgan: bo‘sh joylar - avans noma’lum emas, matnda manba va havola', async () => {
    const bosh = { soni: 0, nomalum_soni: 0, dan: null, top: [] };
    const c = ctx(() => ({ ok: true, f2siz: { ...bosh, ustamali: 1500, ustamasiz: 1000, soni: 1, narxsiz_qator_soni: 0, top: [] },
      f3siz: { ...bosh, ustamali: 500, ustamasiz: 400, soni: 1, noaniq_soni: 0, esf_yuborilmagan_soni: 0 }, tolanmagan: { soni: 0, nomalum_soni: 0, dan: null, shartnomalar: [] },
      material: { ...bosh, summa: 0, ortiqcha_chiqim_soni: 0 }, avans: { ...bosh, summa_qqs_bilan: 0 } })).c;
    const j = await nazoratOqi(c, 'pul_qotgan');
    expect(j.holat).toBe('tayyor');
    expect(son(j).slice(0, 2)).toEqual([1500, 500]);
    expect(j.xulosa).toContain('Buyurtmachidan hali olinmagan pul');
    const matn = nazoratMatni(j, uz);
    expect(matn).toContain('(/admin/moliya?tab=qotgan) (t2_kesh_pul_qotgan_v1)');
    expect(matn.startsWith('**')).toBe(true);
  });
  it('PTO: null sanoq noma’lum bo‘lib qoladi, hisoblanmagan obyekt aytiladi', async () => {
    const c = ctx(() => ({ ok: true, hisoblanmoqda_soni: 1, juftlar: [], belgilangan: [], fakt_akt_yoq: [], akt_fakt_yoq: [],
      obyektlar: [{ obyekt_id: 1, obyekt_nom: 'Sinov', holat: 'tayyor', hujjatlar: [{ tur: 'aosr', kerak: 5, bor: 3, yoq: 2, sanasiz: 1, imzosiz: null, skansiz: 0 }] },
        { obyekt_id: 2, obyekt_nom: 'Ikki', holat: 'hisoblanmoqda' }] })).c;
    const j = await nazoratOqi(c, 'pto_qarz');
    expect(son(j)).toEqual([2, null, 1, 1]);
    expect(nazoratMatni(j, uz)).toContain('Imzosiz AOSR: noma’lum');
  });
  it('imzo: kutayotgan va o‘zgargan / bekor nusxa sanaladi', async () => {
    const t = 'A'.repeat(22);
    const c = ctx(() => ({ ok: true, tekshirildi: 2, keyingi: null, kutmoqda_jami: 4, kutmoqda: [],
      nusxalar: [{ token: t, xulosa: 'bekor', hujjat: {} }, { token: t, xulosa: 'ozgargan', hujjat: {} }] })).c;
    const j = await nazoratOqi(c, 'imzo_nazorat');
    expect(j.holat).toBe('tayyor');
    expect(son(j)).toEqual([4, 1, 1, 2]);
  });
  it('taminot: narx ruxsati yo‘q - narxli/narxsiz soni noma’lum (0 emas)', async () => {
    const oqi = (async (s: { filtr: string }) => ({ ok: true, jamiServerda: s.filtr.includes('operatsiya=eq.prixod') ? 1 : 0, toliq: true,
      qatorlar: s.filtr.includes('operatsiya=eq.prixod') ? [{ id: 1, sana: '2026-12-01', operatsiya: 'prixod', nomi: 'Sement', birligi: 't', obyomi: 2, postavshik: 'Sinov', manba: 'qol' }] : [] })) as unknown as Oqi;
    const j = await nazoratOqi(ctx(() => ({ ok: true }), { oqi }, ['document.read']).c, 'taminot_narx');
    expect(son(j)).toEqual([1, null, null, null]);
  });
});
