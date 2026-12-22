import { describe, expect, it } from 'vitest';
import { debitorJami, debitorOgoh, debitorQarzNormal, debitorQatorlar, type DebitorQator } from './debitor';
import { buyurtmachiGc, okManba } from '../tolov-zanjir/zanjir';

// Q-Z1 (egasi 22.12.2026): F-3 sotuvi yo'q debitor qarzi — noma'lum (sababi bilan), 0 ham, manfiy son ham emas.
const q = (o: Partial<DebitorQator>): DebitorQator => ({
  shartnoma_id: 1, raqam: 'A-1', nom: null, yonalish: 'debitor', kontragent: 'Buyurtmachi', shartnoma_summa: 1000, f3_sotuv: 1680,
  tolangan: 1440, f2_nakrutkasiz: 1500, qarz: 240, oxirgi_tolov_sana: null, obyektlar: [{ id: 7, nom: 'O-7' }], ...o,
});

describe('debitorQarzNormal — yangi server (qarz_sabab bor)', () => {
  const javob = [q({}), q({ shartnoma_id: 2, f3_sotuv: 0, tolangan: 500, qarz: null, qarz_sabab: 'F3_YOQ' }), q({ shartnoma_id: 3, yonalish: 'kreditor', f3_sotuv: null, qarz: null })];
  it('F-3 bor qator va kreditor o‘zgarmaydi; F-3 yo‘q qator NULL + sabab', () => {
    const n = debitorQarzNormal(javob);
    expect(n[0]).toBe(javob[0]);
    expect(n[2]).toBe(javob[2]);
    expect(n[1]).toEqual({ ...javob[1], qarz: null, qarz_sabab: 'F3_YOQ' });
  });
  it('yangi serverda f3_sotuv = 0, lekin sabab yo‘q qator qayta talqin qilinmaydi (server hal qilgan)', () => {
    const n = debitorQarzNormal([q({ shartnoma_id: 4, f3_sotuv: 0, qarz: -10 }), q({ shartnoma_id: 5, qarz: null, qarz_sabab: 'F3_YOQ', f3_sotuv: 0, tolangan: 1 })]);
    expect(n[0].qarz).toBe(-10);
  });
});

describe('debitorQarzNormal — eski server (migratsiyadan oldin: qarz = 0 - to‘lov)', () => {
  const eski = [q({}), q({ shartnoma_id: 2, f3_sotuv: 0, tolangan: 500, qarz: -500 }), q({ shartnoma_id: 3, f3_sotuv: 0, tolangan: 0, qarz: 0 })];
  it('f3_sotuv 0 -> qarz NULL, sabab F3_YOQ; to‘lov ko‘rinadi; F-3 bor qator tegilmaydi', () => {
    const n = debitorQarzNormal(eski);
    expect(n[0]).toBe(eski[0]);
    expect([n[1].qarz, n[1].qarz_sabab, n[1].tolangan, n[1].f3_sotuv]).toEqual([null, 'F3_YOQ', 500, 0]);
    expect([n[2].qarz, n[2].qarz_sabab]).toEqual([null, 'F3_YOQ']);
  });
  it('takroriy chaqiruv natijani o‘zgartirmaydi', () => {
    const n = debitorQarzNormal(eski);
    expect(debitorQarzNormal(n)).toEqual(n);
    expect(debitorQatorlar(n)).toEqual(debitorQatorlar(eski));
  });
  it('jami: qo‘lda hisob — qarz faqat F-3 bor shartnomadan (240), to‘lov hammasidan (1440 + 500 + 0), 2 tasi noma‘lum (F-3 yo‘q)', () => {
    const j = debitorJami(debitorQatorlar(eski));
    expect([j.qarz, j.tolangan, j.qarzNomalum, j.qarzF3Yoq, j.soni]).toEqual([240, 1940, 2, 2, 3]);
  });
  it('manfiy «qarz» avans deb ko‘rsatilmaydi (F-3 yo‘q), F-3 yo‘q ogohlantirishi qoladi', () => {
    const [x] = debitorQatorlar([q({ f3_sotuv: 0, tolangan: 500, qarz: -500, f2_nakrutkasiz: 300 })]);
    expect(debitorOgoh(x)).toEqual(['f3_yoq']);
  });
});

describe('to‘lov zanjiri: buyurtmachi → GC qarz katagi', () => {
  const kesim = { obyektId: null, shartnomaId: null };
  const r = (rows: DebitorQator[]) => buyurtmachiGc({ debitor: okManba(rows), kesim, f2Paket: null, xabarlar: okManba([]) }).find((x) => x.kalit === 'qarz')!.katak;
  it('hammasida F-3 yo‘q — noma‘lum, sabab f3_yoq (eski va yangi server)', () => {
    expect(r([q({ f3_sotuv: 0, tolangan: 500, qarz: -500 })])).toEqual({ holat: 'nomalum', sabab: 'f3_yoq' });
    expect(r([q({ f3_sotuv: 0, tolangan: 500, qarz: null, qarz_sabab: 'F3_YOQ' })])).toEqual({ holat: 'nomalum', sabab: 'f3_yoq' });
  });
  it('aralash — faqat F-3 bor shartnoma qarzi (240), manfiy -500 qo‘shilmaydi', () => {
    expect(r([q({}), q({ shartnoma_id: 2, f3_sotuv: 0, tolangan: 500, qarz: -500 })])).toEqual({ holat: 'qiymat', qiymat: 240 });
  });
});
