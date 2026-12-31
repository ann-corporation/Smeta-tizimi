import { describe, expect, it } from 'vitest';
import { direktorXulosa, oyPuli } from './direktor-xulosa';
import { rahbarPultTozala } from '../../api/t2-rahbar-pult';
import { rahbarPanelTozala, type RahbarTasdiq } from '../../api/t2-rahbar-panel';
import type { BuxTolov, BuxTolovMuddat, BuxTolovRoyxat } from '../../api/t2-bux-hisob';

const tolov = (id: number, summa: number, yonalish: 'kirim' | 'chiqim', tur = 'tolov') => ({ id, summa, yonalish, tur }) as unknown as BuxTolov;
const royxat = (x: BuxTolov[], limit = 2000): BuxTolovRoyxat => ({ ok: true, limit, tolovlar: x, shartnomalar: [] });
const muddat = (o: Partial<BuxTolovMuddat> = {}): BuxTolovMuddat => ({ muddatli_soni: 0, muddatsiz_soni: 0, hafta_summa: null, royxat: [], ...o });
const tasdiq = (tur: string, id: number): RahbarTasdiq => ({ tur, id, obyekt_id: 7, nom: 'x', bosqich: null, summa: null, qachondan: null, kim: null });
const panel = (t: RahbarTasdiq[], k60: number | null = null) => rahbarPanelTozala({ ok: true, kartalar: { debitor: { qiymat: k60, yosh: k60 == null ? null : { k0_30: 0, k30_60: 0, k60 } } }, tasdiq_kutmoqda: t });
const pult = (o: Record<string, unknown> = {}) => rahbarPultTozala({ ok: true, ...o });
const asos = { bugun: '2026-12-15', tasdiqlaydi: true, pult: pult(), panel: panel([]), tolov: royxat([]), muddat: muddat() };
const top = (k: Partial<Parameters<typeof direktorXulosa>[0]>, id: string) => direktorXulosa({ ...asos, ...k }).find((q) => q.id === id)!;

describe('direktorXulosa', () => {
  it('besh savol, har biri havola bilan', () => {
    const r = direktorXulosa(asos);
    expect(r.map((q) => q.id)).toEqual(['qaror', 'pul', 'ish', 'obyekt', 'kechikish']);
    for (const q of r.filter((x) => x.id !== 'qaror')) expect(q.havolalar.length).toBeGreaterThan(0);
    for (const h of r.flatMap((q) => q.havolalar)) expect(h.yol).toMatch(/^\/admin\//);
  });
  it('qaror: F-2 va zayavka soni; huquqi yo‘q rahbarga «sizning qaroringiz» deyilmaydi', () => {
    const p = panel([tasdiq('f2', 1), tasdiq('f2', 2), tasdiq('zayavka', 3)]);
    expect(top({ panel: p }, 'qaror')).toMatchObject({ holat: 'ogoh', savol: 'Sizning qaroringiz', gap: '2 ta F-2 va 1 ta zayavka tasdiq kutmoqda.' });
    expect(top({ panel: p, tasdiqlaydi: false }, 'qaror').savol).toBe('Tasdiq navbati');
  });
  it('qirqilgan ro‘yxat jami deb ko‘rsatilmaydi', () => {
    const n = (k: number) => panel(Array.from({ length: k }, (_, i) => tasdiq('f2', i + 1)));
    expect(top({ panel: n(49) }, 'qaror').izoh).toBeUndefined(); expect(top({ panel: n(50) }, 'qaror').izoh).toContain('ko‘proq bo‘lishi mumkin');
    const x = (k: number) => pult({ xavfli: Array.from({ length: k }, (_, i) => ({ obyekt_id: i + 1, nom: `O${i + 1}`, kritik: 1, ogoh: 0, sabablar: [] })) });
    expect(top({ pult: x(4) }, 'obyekt').gap).toContain('va yana 1 ta'); expect(top({ pult: x(5) }, 'obyekt').gap).toContain('va yana kamida 2 ta');
  });
  it('pul: yozuv yo‘q — noma’lum va sababi, 0 emas; bor bo‘lsa yo‘nalish bo‘yicha', () => {
    expect(top({}, 'pul')).toMatchObject({ holat: 'nomalum', pul: [{ summa: null, sabab: 'shu oy to‘lov yozilmagan' }, { summa: null }, { summa: null, sabab: 'ochiq qarz yozilmagan' }] });
    const r = top({ tolov: royxat([tolov(1, 500, 'kirim'), tolov(2, 300, 'chiqim'), tolov(3, -50, 'chiqim', 'qaytarim')]), muddat: muddat({ muddatli_soni: 1, hafta_summa: 80, royxat: [{ muddat: '2026-12-01', hafta: true } as never] }) }, 'pul');
    expect(r.pul!.map((x) => x.summa)).toEqual([500, 350, 80]);
    expect(r).toMatchObject({ holat: 'ogir', gap: 'Shu oy kirgan pul chiqqan pulga yetdi.' });
  });
  it('to‘liq kelmagan ro‘yxat jami deb ko‘rsatilmaydi', () => {
    expect(oyPuli(royxat([tolov(1, 5, 'kirim'), tolov(2, 5, 'kirim')], 2), 'kirim')).toBeNull();
    expect(oyPuli(royxat([tolov(1, 5, 'kirim')]), 'chiqim')).toBe(0);
  });
  it('shu oy ishi: ustamali va ustamasiz, QQS bilan summa yo‘q', () => {
    const paket = { qqs_bilan: 1120, qqs: 120, ustamali: 1000, ustamasiz: 800 };
    expect(top({ pult: pult({ bajarildi_oy: { paket, akt_soni: 1 } }) }, 'ish').pul).toEqual([{ nom: 'Ustamali', summa: 1000 }, { nom: 'Ustamasiz', summa: 800 }]);
    expect(top({}, 'ish')).toMatchObject({ holat: 'nomalum', pul: undefined });
  });
  it('obyekt: nomi va sababi; grafik hisoblanmasligi ochiq aytiladi', () => {
    const r = top({ pult: pult({ xavfli: [{ obyekt_id: 9, nom: 'Obyekt A', kritik: 1, sabablar: ['fakt_topshirilmagan'] }, { obyekt_id: 8, nom: 'Obyekt B', kritik: 2, sabablar: [] }] }) }, 'obyekt');
    expect(r.gap).toContain('Obyekt A (bajarilgan ish F-2 ga kirmagan); Obyekt B (2 ta jiddiy signal)');
    expect(r.holat).toBe('ogir'); expect(r.izoh).toContain('Grafikdan'); expect(r.havolalar[0].yol).toBe('/admin/holat/9');
  });
  it('kechikish: sonlar va 60 kunlik qarz; qarz noma’lum bo‘lsa null', () => {
    const p = pult({ kechikkan: { predpisaniya: { ochiq: 3, kechikkan: 2 }, topshiriq: { ochiq: 4, kechikkan: 1 } } });
    expect(top({ pult: p, panel: panel([], 900) }, 'kechikish')).toMatchObject({ holat: 'ogir', gap: 'Muddati o‘tgan: 2 ta ko‘rsatma, 1 ta topshiriq.', pul: [{ summa: 900 }] });
    expect(top({}, 'kechikish').pul![0]).toMatchObject({ summa: null });
  });
  it('o‘qilmagan manba — noma’lum, kutilayotgani — yuklanmoqda', () => {
    expect(direktorXulosa({ ...asos, pult: null, panel: null, tolov: null, muddat: null }).map((q) => q.holat)).toEqual(Array(5).fill('nomalum'));
    expect(direktorXulosa({ ...asos, pult: undefined, panel: undefined, tolov: undefined, muddat: undefined }).map((q) => q.holat)).toEqual(Array(5).fill('yuklanmoqda'));
  });
});
