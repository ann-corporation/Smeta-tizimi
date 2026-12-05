import { describe, expect, it } from 'vitest';
import { qidiruvKaliti } from '../i18n/lotin-kirill';
import { BOSH_HOLAT, jamiOqilmagan, reducer, royxatFiltr, suhbatNomi, xabarQosh, type RoyxatElement, type SuhbatHolat, type Xabar } from './holat';

const el = (o: Partial<RoyxatElement> & { suhbat: string }): RoyxatElement => ({
  turi: 'dm', nom: null, kompaniya_id: null, hamroh: 9, oxirgi_seq: 0, oxirgi_vaqt: 0, oxirgi_muallif: null, oxirgi_korinish: null, oqilgan: 0, oqilmagan: 0, ...o,
});
const x = (seq: number, o: Partial<Xabar> = {}): Xabar => ({
  suhbat: 'dm-7-9', seq, klient_id: `00000000-0000-4000-8000-${String(seq).padStart(12, '0')}`, muallif: 9, vaqt: seq, turi: 'matn', matn: 'm' + seq,
  javob_seq: null, tahrirlandi: null, ochirildi: false, ...o,
});
const bosh = (): SuhbatHolat => reducer(BOSH_HOLAT, {
  t: 'royxat_keldi', men: 7, profillar: { 9: { id: 9, ism: 'Ali Valiyev' } },
  royxat: [el({ suhbat: 'dm-7-9', oxirgi_vaqt: 5, oqilmagan: 2 }), el({ suhbat: 'g-x', turi: 'guruh', nom: 'Obyekt-7', hamroh: null, oxirgi_vaqt: 9, oqilmagan: 1 })],
});

describe('suhbat holati', () => {
  it('ro\'yxat oxirgi faollik bo\'yicha, jami o\'qilmaganlar, nomlar', () => {
    const h = bosh();
    expect(h.royxat.map(e => e.suhbat)).toEqual(['g-x', 'dm-7-9']);
    expect(jamiOqilmagan(h)).toBe(3);
    expect(suhbatNomi(h, h.royxat[0], '?')).toBe('Obyekt-7');
    expect(suhbatNomi(h, h.royxat[1], '?')).toBe('Ali Valiyev');
    expect(suhbatNomi(h, el({ suhbat: 'dm-7-8', hamroh: 8 }), '?')).toBe('?');
  });

  it('qidiruv lotin/kirill farqisiz', () => {
    const h = bosh();
    expect(royxatFiltr(h, 'АЛИ', qidiruvKaliti, '?').map(e => e.suhbat)).toEqual(['dm-7-9']);
    expect(royxatFiltr(h, 'obyekt', qidiruvKaliti, '?').map(e => e.suhbat)).toEqual(['g-x']);
    expect(royxatFiltr(h, '', qidiruvKaliti, '?')).toHaveLength(2);
  });

  it('xabarlar seq bo\'yicha birlashadi, takror freym ikki marta qo\'shilmaydi', () => {
    expect(xabarQosh([x(1), x(3)], [x(2), x(3, { matn: 'yangi' })]).map(m => [m.seq, m.matn])).toEqual([[1, 'm1'], [2, 'm2'], [3, 'yangi']]);
    let h = reducer(bosh(), { t: 'tarix_keldi', suhbat: 'dm-7-9', xabarlar: [x(1)], yana: false });
    h = reducer(h, { t: 'server', f: { t: 'xabar', xabar: x(2) } });
    h = reducer(h, { t: 'server', f: { t: 'xabar', xabar: x(2) } });
    expect(h.xabarlar['dm-7-9'].map(m => m.seq)).toEqual([1, 2]);
  });

  it('ochilmagan suhbat xabari tarixga yozilmaydi (ochilganda yuklanadi)', () => {
    const h = reducer(bosh(), { t: 'server', f: { t: 'xabar', xabar: x(1, { suhbat: 'g-x' }) } });
    expect(h.xabarlar['g-x']).toBeUndefined();
  });

  it('navbatdagi xabar: ack yoki xabar freymi bilan chiqadi, xato belgilanadi va qayta urinish tozalaydi', () => {
    const k = { klient_id: x(5).klient_id, suhbat: 'dm-7-9', matn: 'salom', javob_seq: null, vaqt: 1 };
    let h = reducer(bosh(), { t: 'kutilmoqda', k });
    h = reducer(h, { t: 'kutilmoqda', k });
    expect(h.kutilayotgan).toHaveLength(1);
    h = reducer(h, { t: 'server', f: { t: 'xato', kod: 'AZO_EMAS', klient_id: k.klient_id } });
    expect(h.kutilayotgan[0].xato).toBe('AZO_EMAS');
    h = reducer(h, { t: 'kutilgan_qayta', klient_id: k.klient_id });
    expect(h.kutilayotgan[0].xato).toBeUndefined();
    expect(reducer(h, { t: 'server', f: { t: 'ack', klient_id: k.klient_id, suhbat: 'dm-7-9', seq: 5 } }).kutilayotgan).toHaveLength(0);
    expect(reducer(h, { t: 'server', f: { t: 'xabar', xabar: x(5, { muallif: 7 }) } }).kutilayotgan).toHaveLength(0);
  });

  it('ro\'yxat freymi: eski (kichik seq yoki kursor) freym yangisini bosmaydi', () => {
    let h = reducer(bosh(), { t: 'server', f: { t: 'royxat', element: el({ suhbat: 'dm-7-9', oxirgi_seq: 4, oxirgi_vaqt: 20, oqilmagan: 3 }) } });
    expect(h.royxat[0]).toMatchObject({ suhbat: 'dm-7-9', oxirgi_seq: 4 });
    h = reducer(h, { t: 'server', f: { t: 'royxat', element: el({ suhbat: 'dm-7-9', oxirgi_seq: 3, oxirgi_vaqt: 10 }) } });
    expect(h.royxat[0]).toMatchObject({ oxirgi_seq: 4, oqilmagan: 3 });
    h = reducer(h, { t: 'server', f: { t: 'royxat', element: el({ suhbat: 'dm-7-9', oxirgi_seq: 4, oxirgi_vaqt: 20, oqilgan: 4, oqilmagan: 0 }) } });
    expect(h.royxat[0]).toMatchObject({ oqilgan: 4, oqilmagan: 0 });
  });

  it('salom freymi foydalanuvchi id sini beradi', () => {
    expect(reducer(BOSH_HOLAT, { t: 'server', f: { t: 'salom', v: 1, u: 42 } }).men).toBe(42);
  });
});
