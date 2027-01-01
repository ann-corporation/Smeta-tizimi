import { describe, expect, it } from 'vitest';
import { davoMatni, davrXulosasi, kechikishBoshi, kechikishSabablari, kechikkanlar, oynalar, razdelXaritasi } from './kechikish-sabab';
import { grafikHisobla, type GrafikMalumot, type GrafikQator } from './reja';
import type { MProstoy } from '../quruvchi/maydon';

const Q = (id: number, p: Partial<GrafikQator> = {}): GrafikQator => ({ id, otaId: null, daraja: 0, nom: `R-${id}`, kod: null, oz: null, grafiksiz: false, summaOz: null, summaJami: null, narxsiz: 0,
  bosh: '2026-12-01', tugash: '2026-12-10', rejaFoiz: 1, faktFoiz: 0.2, faktBosh: null, faktTugash: null, holat: 'kechikmoqda', kechikishKun: 5, bolalar: 0, ...p });
const T = (id: number, sana: string, soat: number, p: Partial<MProstoy> = {}): MProstoy => ({ id, sana, soat, sabab: 'material_yoq', javobgar: 'yetkazuvchi', qator_id: null, ish: null, brigada_id: null, brigada: null, odam_soni: null, izoh: null, holat: 'faol', bekor_sabab: null, ...p });

describe('kechikkan ishlar', () => {
  it('grafikdagi «Kechikmoqda» soni bilan bir xil (bolali razdel ikki marta sanalmaydi)', () => {
    const r = (id: number, ota: number | null, tartib: number) => ({ id, ota_id: ota, daraja: 0, tartib, nom: 'R' + id, kod: null, chel_soat: 80, summa: 100, narxsiz: 0, fakt_summa: 0, fakt_birinchi: null, fakt_oxirgi: null });
    const m: GrafikMalumot = { bugun: '2026-12-30', tomon: false, obyekt: { id: 1, nom: 'O' }, razdellar: [r(1, null, 1), r(2, 1, 2), r(3, null, 3)], paketSmeta: null, paketFakt: null, shartnomaSana: '2026-12-01', f2Oylik: [], tolovOylik: [], sozlama: [] };
    const g = grafikHisobla(m);
    expect(kechikkanlar(g.qatorlar).map((q) => q.id).sort()).toEqual([2, 3]);
    expect(kechikkanlar(g.qatorlar)).toHaveLength(g.kechikmoqda);
  });
  it('eng ko‘p kechikkani birinchi; bosh sana — eng ertasi', () => {
    const k = kechikkanlar([Q(1), Q(2, { kechikishKun: 9, bosh: '2026-11-20' }), Q(3, { holat: 'vaqtida' })]);
    expect(k.map((x) => x.id)).toEqual([2, 1]); expect(kechikishBoshi(k)).toBe('2026-11-20'); expect(kechikishBoshi([])).toBeNull();
  });
});

describe('sabablarni ishga bog‘lash', () => {
  const razdel = new Map([[101, 1], [102, 1], [201, 2]]);
  const toxtash = [
    T(1, '2026-12-02', 3.5, { qator_id: 101 }), T(2, '2026-12-02', 2, { qator_id: 102 }), T(3, '2026-12-03', 4, { qator_id: 101, sabab: 'buyurtmachi', javobgar: 'buyurtmachi' }),
    T(4, '2026-12-04', 8, { sabab: 'ob_havo', javobgar: 'tabiat' }),            // ishga bog'lanmagan
    T(5, '2026-12-05', 6, { qator_id: 101, holat: 'bekor' }),                      // bekor — hisobga kirmaydi
    T(6, '2026-11-15', 7, { qator_id: 101 }),                                      // ish davridan oldin
    T(7, '2026-12-06', 1, { qator_id: 999 }),                                      // eski smeta qatori — bog'i noma'lum
  ];
  const ish = (id: number, x = toxtash, oqilganDan = '2026-11-01') => kechikishSabablari({ kechikkan: [Q(id)], toxtash: x, razdel, bugun: '2026-12-30', oqilganDan })[0];
  it('ish yozuvlari sabab va javobgar bo‘yicha: 3,5 + 2 = 5,5 soat, 1 kun; 4 soat, 1 kun; jami 9,5 soat, 2 kun', () => {
    const i = ish(1);
    expect(i.holat).toBe('yozilgan');
    expect(i.ozi).toEqual({ soat: 9.5, kun: 2, soni: 3, guruhlar: [
      { sabab: 'material_yoq', javobgar: 'yetkazuvchi', soat: 5.5, kun: 1, soni: 2 }, { sabab: 'buyurtmachi', javobgar: 'buyurtmachi', soat: 4, kun: 1, soni: 1 }] });
    expect(i.kechikishKun).toBe(5);                                                 // soat kunga aylantirilmaydi, kechikish o'zgarmaydi
  });
  it('bog‘lanmagan yozuv ishga yozib qo‘yilmaydi: «sabab yozilmagan», obyektniki alohida', () => {
    const i = ish(2);
    expect(i.holat).toBe('faqat_obyekt'); expect(i.ozi.soni).toBe(0); expect([i.obyekt.soat, i.obyekt.kun]).toEqual([9, 2]);
    expect(ish(2, []).holat).toBe('yozilmagan');
  });
  it('davrning bir qismi o‘qilmagan bo‘lsa belgilanadi', () => { expect(ish(1, toxtash, '2026-12-03').qisman).toBe(true); expect(ish(1).qisman).toBe(false); });
  it('davr xulosasi — hamma faol yozuv: 3,5+2+4+8+1 = 18,5 soat, 4 kun', () => {
    const j = davrXulosasi(toxtash, '2026-12-01', '2026-12-30');
    expect([j.soat, j.kun, j.soni]).toEqual([18.5, 4, 5]); expect(j.guruhlar[0]).toMatchObject({ sabab: 'ob_havo', soat: 8 });
    expect(davrXulosasi(toxtash, '2026-10-01', '2026-10-31').soni).toBe(0);
  });
});

describe('razdel xaritasi va oynalar', () => {
  it('ota zanjiri bo‘ylab ko‘tariladi; topilmasa — xaritada yo‘q; aylanma bog‘ osilib qolmaydi', () => {
    const ota = new Map<number, number | null>([[101, 50], [50, 1], [999, 40], [40, null], [7, 8], [8, 7]]);
    expect([...razdelXaritasi([101, 999, 7, 1], ota, new Set([1, 2]))]).toEqual([[101, 1], [1, 1]]);
  });
  it('62 kunlik oynalar bo‘shliqsiz va ustma-ust tushmaydi', () => {
    const o = oynalar('2026-08-01', '2026-12-30');
    expect(o.oynalar).toEqual([{ dan: '2026-10-30', gacha: '2026-12-30' }, { dan: '2026-08-29', gacha: '2026-10-29' }, { dan: '2026-08-01', gacha: '2026-08-28' }]);
    expect(o.oqilganDan).toBe('2026-08-01');
    expect(oynalar('2020-01-01', '2026-12-30', 2).oqilganDan).toBe('2026-08-29');
    expect(oynalar('2026-12-30', '2026-12-30').oynalar).toHaveLength(1);
  });
});

describe('da‘vo uchun matn (rus)', () => {
  it('sabab, tomon, soat va kechikkan kun yonma-yon; to‘liq sabab deb da‘vo qilinmaydi', () => {
    const toxtash = [T(1, '2026-12-02', 3.5, { qator_id: 101, sabab: 'buyurtmachi', javobgar: 'buyurtmachi' })];
    const ishlar = kechikishSabablari({ kechikkan: [Q(1), Q(2)], toxtash, razdel: new Map([[101, 1]]), bugun: '2026-12-30', oqilganDan: '2026-12-01' });
    const p = { obyekt: 'Объект-1', dan: '2026-12-01', gacha: '2026-12-30', bugun: '2026-12-30', ishlar, oqilganDan: '2026-12-01' };
    const s = davoMatni({ ...p, jami: davrXulosasi(toxtash, '2026-12-01', '2026-12-30') });
    expect(s).toContain('По вине заказчика\tзаказчик\t3,5\t1\t1');
    expect(s).toContain('R-1\t5\t3,5\t1'); expect(s).toContain('R-2\t5\tне зафиксированы\t—');
    expect(s).toContain('не подтверждают полную причину отставания'); expect(s).not.toContain('Внимание');
    expect(davoMatni({ ...p, dan: '2026-11-01', jami: davrXulosasi([], '2026-11-01', '2026-12-30') })).toMatch(/не зафиксированы[\s\S]*ранее 2026-12-01 в сводку не включены/);
  });
});
