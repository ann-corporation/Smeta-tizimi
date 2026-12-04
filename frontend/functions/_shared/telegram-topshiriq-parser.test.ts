// @vitest-environment node
/* Topshiriq parseri (LLM siz): sana so'zlari, ijrochi (a'zo), obyekt; o'zbek lotin + kirill + kirill-klaviatura xatolari. SINTETIK ma'lumot. */
import { describe, expect, it } from 'vitest';
import { bugunSana, kalit, topshiriqAjrat, topshiriqNiyatimi } from './telegram-topshiriq-parser';

const BUGUN = '2026-12-03';   // payshanba
const azolar = [
  { id: 11, kompaniya_id: 17, ism: 'Alisher Karimov', login: 'alisher' },
  { id: 12, kompaniya_id: 17, ism: 'Sardor Aliyev', login: 'sardor' },
  { id: 13, kompaniya_id: 17, ism: 'Alisher Yoqubov', login: 'alisher2' },
  { id: 14, kompaniya_id: 17, ism: 'Hasan Tursunov', login: 'hasan' },
];
const obyektlar = [{ id: 79, nom: 'Navoiy bog‘i', kompaniya_id: 17 }, { id: 80, nom: 'Zarafshon turar-joy', kompaniya_id: 17 }];
const k = { bugun: BUGUN, obyektlar, azolar };

describe('kalit / bugunSana', () => {
  it('kirill va lotin, apostrof variantlari bir xil kalit beradi', () => {
    expect(kalit('Алишерга')).toBe(kalit('alisherga'));
    expect(kalit("o'zbek")).toBe(kalit('oʻzbek'));
    expect(kalit('Хасан')).toBe(kalit('Hasan'));
  });
  it('Toshkent vaqti (UTC+5) bo‘yicha', () => expect(bugunSana(Date.UTC(2026, 11, 3, 20, 0))).toBe('2026-12-04'));
});

describe('topshiriqAjrat — asosiy misol', () => {
  it('«Ertaga 3-blok fundament armaturasini tekshirish — Alisherga»: ikki Alisher → aniq emas', () => {
    const r = topshiriqAjrat('Ertaga 3-blok fundament armaturasini tekshirish — Alisherga', k);
    expect(r.muddat).toBe('2026-12-04'); expect(r.sarlavha).toBe('3-blok fundament armaturasini tekshirish');
    expect(r.ijrochi).toBeNull(); expect(r.xatolar).toContain('ijrochi_aniq_emas'); expect(r.ijrochiNomzodlar.map((a) => a.id)).toEqual([11, 13]);
  });
  it('familiya bilan aniqlashadi', () => {
    const r = topshiriqAjrat('Ertaga 3-blok fundament armaturasini tekshirish — Alisher Karimovga', k);
    expect(r.ijrochi?.id).toBe(11); expect(r.xatolar).toEqual([]);
  });
  it('yagona ism: Sardorga', () => {
    const r = topshiriqAjrat('3-blok plitasini quyish - Sardorga indin', k);
    expect(r.ijrochi?.id).toBe(12); expect(r.muddat).toBe('2026-12-05'); expect(r.sarlavha).toBe('3-blok plitasini quyish');
  });
  it('a’zo yo‘q ismi — topilmadi (jimgina ijrochisiz yaratilmaydi)', () => {
    const r = topshiriqAjrat('Ertaga ombor tozalash — Botirga', k);
    expect(r.ijrochi).toBeNull(); expect(r.xatolar).toContain('ijrochi_topilmadi'); expect(r.ijrochiMatni).toBe('Botirga');
  });
  it('a’zolar ro‘yxati o‘qilmagan bo‘lsa — ijrochi_royxat_yoq', () => {
    expect(topshiriqAjrat('Ertaga X ni tekshirish — Sardorga', { ...k, azolar: null }).xatolar).toContain('ijrochi_royxat_yoq');
  });
  it('ijrochisiz topshiriq ham bo‘ladi', () => {
    const r = topshiriqAjrat('topshiriq: ertaga armatura sinovi', k);
    expect(r.ijrochi).toBeNull(); expect(r.xatolar).toEqual([]); expect(r.muddat).toBe('2026-12-04');
  });
  it('sarlavha bo‘sh qolsa xato', () => expect(topshiriqAjrat('ertaga — Sardorga', k).xatolar).toContain('sarlavha_yoq'));
});

describe('sana', () => {
  const m = (s: string) => topshiriqAjrat(s, k).muddat;
  it('bugun / ertaga / indin', () => { expect(m('bugun tekshirish')).toBe(BUGUN); expect(m('ertaga tekshirish')).toBe('2026-12-04'); expect(m('indin tekshirish')).toBe('2026-12-05'); expect(m('ertadan keyin tekshirish')).toBe('2026-12-05'); });
  it('hafta kunlari — keyingi shu kun', () => { expect(m('dushanba kuni tekshirish')).toBe('2026-12-07'); expect(m('payshanba tekshirish')).toBe('2026-12-10'); expect(m('juma kuni tekshirish')).toBe('2026-12-04'); });
  it('dd.mm, dd.mm.yyyy, o‘tib ketgan dd.mm — keyingi yil', () => {
    expect(m('tekshirish 15.12 gacha')).toBe('2026-12-15'); expect(m('tekshirish 15.12.2027')).toBe('2027-12-15'); expect(m('tekshirish 01.02')).toBe('2027-02-01');
    expect(m('tekshirish 31.02')).toBeNull();
  });
  it('oy nomi bilan', () => { expect(m('tekshirish 20 dekabrgacha')).toBe('2026-12-20'); expect(m('tekshirish 5-yanvar')).toBe('2027-01-05'); });
  it('«3-blok» sana emas', () => expect(m('3-blok armatura tekshirish')).toBeNull());
  it('kirill: «Эртага», «Индин», «Душанба»', () => { expect(m('Эртага арматура текшириш')).toBe('2026-12-04'); expect(m('индин арматура')).toBe('2026-12-05'); expect(m('душанба куни арматура')).toBe('2026-12-07'); });
  it('xato yozuv: «ertga», «erdaga»; kirill klaviaturada lotin: «укефпф»', () => { expect(m('ertga tekshirish')).toBe('2026-12-04'); expect(m('укефпф tekshirish')).toBe('2026-12-04'); });
  it('rus so‘zlari: «завтра»', () => expect(m('завтра проверить арматуру')).toBe('2026-12-04'));
});

describe('kirill va ijrochi', () => {
  it('«Ертага … — Сардорга»', () => {
    const r = topshiriqAjrat('Ертага 3-блок арматурасини текшириш — Сардорга', k);
    expect(r.ijrochi?.id).toBe(12); expect(r.muddat).toBe('2026-12-04'); expect(r.sarlavha).toContain('3-блок');
  });
  it('bitta harf xatosi: «Sardrga» emas, «Sardorga» ↔ «Sardurga»', () => expect(topshiriqAjrat('ertaga X tekshirish — Sardurga', k).ijrochi?.id).toBe(12));
  it('dash bo‘lmasa: «Hasanga ertaga …»', () => {
    const r = topshiriqAjrat('Hasanga ertaga beton namunasini olish', k);
    expect(r.ijrochi?.id).toBe(14); expect(r.sarlavha).toBe('Beton namunasini olish');
  });
  it('hurmat so‘zlari tushiriladi: «— Sardor akaga»', () => expect(topshiriqAjrat('ertaga X tekshirish — Sardor akaga', k).ijrochi?.id).toBe(12));
  it('qisqa «—» bo‘lmagan tire (3-blok) ijrochi emas', () => expect(topshiriqAjrat('3-blok tekshirish', k).ijrochiMatni).toBeNull());
});

describe('obyekt', () => {
  it('nom bo‘yicha (qo‘shimcha bilan)', () => expect(topshiriqAjrat('ertaga Navoiyda armatura tekshirish — Sardorga', k).obyekt?.id).toBe(79));
  it('kirillda', () => expect(topshiriqAjrat('Эртага Навоий боғида арматура текшириш — Сардорга', k).obyekt?.id).toBe(79));
  it('#id bilan', () => expect(topshiriqAjrat('ertaga #80 armatura tekshirish', k).obyekt?.id).toBe(80));
  it('ro‘yxatda yo‘q #id — obyekt_topilmadi (boshqa kompaniya obyekti chiqmaydi)', () => {
    const r = topshiriqAjrat('ertaga #999 armatura tekshirish', k);
    expect(r.obyekt).toBeNull(); expect(r.xatolar).toContain('obyekt_topilmadi');
  });
  it('obyekt ko‘rsatilmasa — null', () => expect(topshiriqAjrat('ertaga armatura tekshirish', k).obyekt).toBeNull());
});

describe('topshiriqNiyatimi', () => {
  const n = (s: string) => topshiriqNiyatimi(s, Date.UTC(2026, 11, 3, 7, 0));
  it('sana + «— Xga»', () => { expect(n('Ertaga 3-blok fundament armaturasini tekshirish — Alisherga')).toBe(true); expect(n('Эртага арматура — Сардорга')).toBe(true); });
  it('aniq prefiks', () => { expect(n('topshiriq: armatura tekshirish')).toBe(true); expect(n('/topshiriq armatura')).toBe(true); });
  it('savol, oddiy fakt, sanasiz — emas', () => {
    expect(n('Ertaga ob-havo qanday bo‘ladi?')).toBe(false); expect(n('12 m3 beton quyildi')).toBe(false);
    expect(n('armatura tekshirish — Alisherga')).toBe(false); expect(n('ertaga yomg‘ir yog‘adi')).toBe(false);
  });
});
