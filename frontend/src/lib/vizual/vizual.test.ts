import { describe, expect, it } from 'vitest';
import { yigindi2 } from '../hisob-yadro';
import { uchFoydaHisobla } from '../bux-kuchli/uch-foyda';
import { uchFoydaNamuna } from '../bux-kuchli/namuna.fixture';
import { kechikishHisobla } from '../nazorat-2/kechikish';
import { materialHisobla } from '../nazorat-2/material';
import { arzonNamuna, kechikishNamuna, materialNamuna } from '../nazorat-2/namuna.fixture';
import { BUGUN, qotganNamuna, zararNamuna } from '../pul-va-zarar/namuna.fixture';
import { qotganHisobla } from '../pul-va-zarar/qotgan';
import { zararHisobla } from '../pul-va-zarar/zarar';
import { muhimiBirinchi, panelManbasi } from './guruh';
import { foydaModeli, kechikishModeli, materialModeli, obyektSharsharasi, qotganModeli, uchFoydaModeli, zararModeli } from './modellar';
import { ishorali, modelMatni, qisqa } from './matn';

describe('rasm modellari: raqam xulosadagi bilan bir xil, null nolga aylanmaydi', () => {
  it('qotgan: tasma qismlari yig‘indisi = buyurtmachidagi pul; ombor va avans tasmada yo‘q', () => {
    const n = qotganHisobla(qotganNamuna(), BUGUN), m = qotganModeli(n);
    expect(m.qismlar.map((x) => x.id)).toEqual(['f2siz', 'f3siz', 'tolanmagan']);
    expect(yigindi2(m.qismlar.map((x) => x.qiymat))).toBe(n.buyurtmachida);
  });
  it('zarar: har sharshara ustamadan boshlanib natijada tugaydi, qadamlar uzilmaydi; noma’lum obyektda sharshara yo‘q', () => {
    const n = zararHisobla(zararNamuna()); let chizildi = 0;
    for (const o of n.obyektlar) {
      const m = obyektSharsharasi(o);
      if (o.foyda == null) { expect(m).toBeNull(); continue; }
      if (!m) continue;
      chizildi += 1;
      const qadam = m.qadamlar.filter((q) => q.turi === 'qadam');
      expect(yigindi2(qadam.map((q) => q.qiymat))).toBe(o.foyda); expect(qadam[0].dan).toBe(0);
      qadam.slice(1).forEach((q, i) => expect(q.dan).toBe(qadam[i].gacha));
      expect(m.qadamlar.at(-1)).toMatchObject({ turi: 'jami', qiymat: o.foyda, gacha: o.foyda });
    }
    expect(chizildi).toBeGreaterThan(0);
    expect(zararModeli(n).qatorlar.find((x) => x.qiymat == null)?.rang).toBe('neytral');
  });
  it('zarar: ko‘prik natijaga yopilmasa rasm chizilmaydi', () => {
    const o = zararHisobla(zararNamuna()).obyektlar.find((x) => x.kopriq)!;
    expect(obyektSharsharasi({ ...o, foyda: (o.foyda as number) + 1 })).toBeNull();
  });
  it('uch foyda: birinchi raqamdan qadamlar bilan ikkinchisiga chiqadi; noma’lum raqam null qoladi', () => {
    const [a, b] = [1, 2].map((id) => uchFoydaHisobla(uchFoydaNamuna()).obyektlar.find((o) => o.id === id)!);
    const m = uchFoydaModeli(a), i = m.qadamlar.findIndex((q) => q.id === 'raqam-2');
    expect(m.qadamlar[i - 1].gacha).toBe(a.sahifa.foyda);
    expect(uchFoydaModeli(b).qadamlar.find((q) => q.id === 'raqam-1')).toMatchObject({ qiymat: null, dan: null, gacha: null });
  });
  it('foyda: xarajat noma’lum bo‘lsa null, natija ham null', () => {
    expect(foydaModeli({ daromadNomi: 'D', daromad: 100, xarajat: null, foyda: null }).qadamlar.map((q) => q.qiymat)).toEqual([100, null, null]);
    expect(foydaModeli({ daromadNomi: 'D', daromad: 100, xarajat: 130, foyda: -30 }).qadamlar[1]).toMatchObject({ qiymat: -130, dan: 100, gacha: -30 });
  });
  it('kechikish: shkala hamma odam ichidagi eng uzog‘i, qisqartirilgan ro‘yxatda ham', () => {
    const n = kechikishHisobla(kechikishNamuna()), m = kechikishModeli(n, 1);
    expect(m.qatorlar).toHaveLength(1); expect(m.shkala).toBe(Math.max(...n.kimlar.map((k) => k.engKun)));
  });
  it('material: narx yo‘q — arzon yopilgan null; farqi yo‘q bo‘lim 0', () => {
    const x = materialNamuna(); x.royxat.faktsiz = { ...x.royxat.faktsiz, soni: 0, summa: null, top: [] };
    const m = materialModeli(materialHisobla(x, { tur: 'narx_yoq' }), { tur: 'narx_yoq' });
    expect(m.qatorlar.find((q) => q.id === 'arzon')?.qiymat).toBeNull(); expect(m.qatorlar.find((q) => q.id === 'faktsiz')?.qiymat).toBe(0);
    const d = arzonNamuna(); expect(materialModeli({ bolimlar: [] }, { tur: 'tayyor', d }).qatorlar[0].qiymat).toBe(d.zarar);
  });
});

describe('yozuv va guruh', () => {
  it('qisqa raqam', () => {
    expect([1_240_000_000, 365_000_000, 999_960_000, 12_340, 0, null].map(qisqa).map((x) => x.replace(/\u00a0/g, ' '))).toEqual(['1,24 mlrd', '365 mln', '1 mlrd', '12,3 ming', '0', '—']);
    expect(ishorali(-190_000_000).replace(/\u00a0/g, ' ')).toBe('−190 mln');
  });
  it('matnli muqobil: noma’lum so‘z bilan aytiladi', () => {
    expect(modelMatni({ tur: 'ulush', nom: 'Pul', nomalumBor: true, qismlar: [{ id: 'a', nom: 'A', qiymat: null, rang: 'a' }] })).toBe('Pul. A: noma’lum; yana noma’lum qismi bor.');
  });
  it('daraxt: eng og‘ir obyektning loyihasi birinchi; bog‘lanmagani yo‘qolmaydi; o‘qilmagan bo‘lsa sarlavhasiz', () => {
    const m = panelManbasi([{ obyekt_id: 1, loyiha_id: 5, loyiha_nom: 'A', shartnoma: { id: 9, raqam: 'S-1' } }, { obyekt_id: 2, loyiha_id: 6, loyiha_nom: 'B', shartnoma: null }, { obyekt_id: 3, loyiha_id: null, loyiha_nom: null, shartnoma: null }]);
    const xs = [{ id: 2, nom: 'x' }, { id: 1, nom: 'y' }, { id: 3, nom: 'z' }];
    const g = muhimiBirinchi(xs, m);
    expect(g.map((l) => l.nom)).toEqual(['B', 'A', null]); expect(g[1].shartnomalar[0].nom).toBe('№S-1');
    expect(muhimiBirinchi(xs, null)).toMatchObject([{ yashirin: true, soni: 3 }]);
  });
});
