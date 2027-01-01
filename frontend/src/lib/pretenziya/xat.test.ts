import { describe, expect, it } from 'vitest';
import { SHARTNOMA_TURLARI, hujjatModeli, rollarniMosla, type RolKalit, type TomonBog } from '../shartnoma-shablon';
import type { Dalil, DalilMalumot } from './model';
import { tafsilNamuna } from './namuna.fixture';
import { ilovalarMatni, toxtashMatni, xatMaydonlari, xatRollari } from './xat';

const M = (p: Partial<DalilMalumot>): DalilMalumot => ({ sana: null, soat: null, sabab: null, javobgar: null, obyekt: null, raqam: null, oy: null, sarlavha: null, turi: null, turiRu: null, razdel: null, izoh: null, fayl: null, documentId: null, amalda: true, yopiq: false, ...p });
const D = (id: number, tur: Dalil['tur'], malumot: DalilMalumot | null): Dalil => ({ id, tur, manbaId: id, malumot });

describe('pretenziya xati', () => {
  it('to‘xtalish matni: soat va kun qo‘lda hisoblangan (3,5+4+8=15,5; 2 kun); bo‘sh — bo‘sh', () => {
    const s = toxtashMatni([{ sana: '2026-12-03', soat: 8, sabab: 'front_yoq', javobgar: 'subpudratchi' }, { sana: '2026-12-02', soat: 3.5, sabab: 'material_yoq', javobgar: 'yetkazuvchi' }, { sana: '2026-12-02', soat: 4, sabab: 'front_yoq', javobgar: 'subpudratchi' }], 'O-5');
    expect(s).toContain('На объекте «O-5» зафиксированы простои за период 02.12.2026 — 03.12.2026: 15,5 ч, дней с простоем: 2'); expect(s).toContain('нет фронта работ, субподрядчик — 12 ч'); expect(s).toContain('отсутствие материала, поставщик — 3,5 ч');
    expect(toxtashMatni([], 'O-5')).toBe('');
  });
  it('ilovalar: bekor qilingan va topilmagan manba kirmaydi', () => {
    const p = { sana: '2026-12-02', soat: 2, sabab: 'material_yoq' as const, javobgar: 'yetkazuvchi' as const };
    expect(ilovalarMatni([D(1, 'prostoy', M(p)), D(2, 'prostoy', M({ ...p, soat: 100, amalda: false })), D(3, 'akt', M({ raqam: '4', oy: '2026-11-01' })), D(4, 'foto', null), D(5, 'foto', M({})), D(6, 'hujjat', M({ fayl: 'письмо.pdf' })), D(7, 'murojaat', M({ turiRu: 'Предписание', sarlavha: 'Бетон', sana: '2026-12-05' }))]).split('\n')).toEqual([
      'Сведения о простоях по записям на объекте: 1 зап., 2 ч', 'Акт по форме № 2 № 4 за 11.2026', 'Предписание: Бетон (05.12.2026)', 'Фотофиксация: 1 шт.', 'письмо.pdf']);
  });
  it('ilovalar: boshqa (yopiq) obyekt dalili jim tushib qolmaydi — soni aytiladi, mazmuni yo‘q', () => {
    expect(ilovalarMatni([D(1, 'foto', M({})), D(2, 'foto', M({ yopiq: true })), D(3, 'akt', M({ yopiq: true }))]).split('\n')).toEqual(['Фотофиксация: 1 шт.', 'Материалы по другим объектам: 2 шт. (содержание уточнить)']);
  });
  it('summa xatga faqat ko‘rinsa va ma‘lum bo‘lsa kiradi', () => {
    const p = { talabSumma: 1500000, talabQqs: 'siz' as const, talabAsos: 'п. 7.2 договора.' };
    expect(xatMaydonlari(tafsilNamuna(p)).maydon.talab).toBe('Устранить отставание. Заявленная сумма: 1 500 000,00 сум без НДС (основание: п. 7.2 договора)');
    expect(xatMaydonlari(tafsilNamuna({ ...p, talabQqs: 'bilan', talabAsos: null })).maydon.talab).toBe('Устранить отставание. Заявленная сумма: 1 500 000,00 сум с НДС');
    expect(xatMaydonlari(tafsilNamuna(p, { summaKorinadi: false })).maydon.talab).toBe('Устранить отставание');
    expect(xatMaydonlari(tafsilNamuna()).maydon.talab).toBe('Устранить отставание');
  });
  const sxema = SHARTNOMA_TURLARI.subpudrat.sxemalar[0];
  it('qayd → shablon: javob sanasi aniq sana bilan, qo‘sh nuqta yo‘q; muddatsiz — bo‘sh chiziq, o‘ylab topilmaydi', () => {
    const model = (t = tafsilNamuna()) => hujjatModeli({ hujjat: 'pretenziya', tur: 'subpudrat', sxema, variant: {}, maydon: { raqam: 'T-9', sana: '2026-01-05', ...xatMaydonlari(t).maydon }, tomonlar: {}, summa: null });
    const x = model().bolimlar.flatMap((b) => b.bandlar).join('\n');
    expect(x).toContain('Нарушение обязательств: Нарушен срок работ.'); expect(x).not.toContain('..'); expect(x).toContain('письменный ответ в срок до 20.12.2026.'); expect(x).not.toContain('в течение');
    const y = model(tafsilNamuna({ javobMuddati: null })); expect(y.bolimlar.flatMap((b) => b.bandlar).join()).toMatch(/в течение _+ дней/); expect(y.yetishmaydi.length).toBeGreaterThan(model().yetishmaydi.length);
  });
  it('kimdan/kimga: qarshi tomon — adresat, biz — yuboruvchi; topilmasa tanlanmaydi', () => {
    const tomonlar = [{ rol: 'Pudratchi', nom: 'ООО Мы', inn: null, tomon_kompaniya_id: 1 }, { rol: 'Subpudratchi', nom: 'ООО Субподряд', inn: null, tomon_kompaniya_id: null }];
    const avto = rollarniMosla(sxema, tomonlar as never); const bog = (r: RolKalit): TomonBog => avto[r] ?? { tur: 'yoq' };
    const r = xatRollari({ sxema, bog, tomonlar, tomonNom: 'ООО Субподряд', kompaniyaId: 1 });
    expect(r.kimga).toBe('subpudratchi'); expect(r.kimdan).not.toBe(r.kimga); expect(r.kimdan).not.toBeNull();
    expect(xatRollari({ sxema, bog, tomonlar, tomonNom: 'Нет такого', kompaniyaId: 1 })).toEqual({ kimdan: null, kimga: null, bog: {} });
    const b = xatRollari({ sxema, bog: () => ({ tur: 'yoq' }), tomonlar, tomonNom: 'ООО Субподряд', kompaniyaId: 1 }); expect(b.bog[b.kimga!]).toEqual({ tur: 'tomon', index: 1 }); expect(b.bog[b.kimdan!]).toEqual({ tur: 'oz' });
  });
});
