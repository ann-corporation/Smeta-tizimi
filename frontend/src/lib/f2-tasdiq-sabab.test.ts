import { describe, expect, it } from 'vitest';
import { limitQatorMatni, tasdiqBloklari, tasdiqOgohMatnlari, tasdiqRadMatni, tasdiqSabablari, type TasdiqKirish } from './f2-tasdiq-sabab';

/** Sintetik: id 1..9, nomlar o'ylab topilgan; hajmlar qo'lda hisoblangan. */
const asos = (o: Partial<TasdiqKirish> = {}): TasdiqKirish => ({
  aktQatorlar: [{ qator_id: 1, hajm: 4, summa: 100 }], holat: [{ qator_id: 1, nom: 'Test ish A', f2_hajm: 3, fakt_hajm: 10, smeta_hajm: 20, fakt_manbasi: 'DIRECT' }],
  avtoNarxsizIdlar: [], tuzatish: false, ...o,
});

describe('tasdiqSabablari — server qoidasi oldindan', () => {
  it('limit ichida (3 + 4 = 7 <= 10): sabab yo‘q', () => { expect(tasdiqSabablari(asos())).toEqual([]); });
  it('limitdan oshadi (8 + 4 = 12 > 10): qator id va server shaklidagi matn; sukut bo‘yicha ogohlantirish', () => {
    const s = tasdiqSabablari(asos({ holat: [{ qator_id: 1, nom: 'Test ish A', f2_hajm: 8, fakt_hajm: 10, smeta_hajm: 20, fakt_manbasi: 'DIRECT' }] }));
    expect(s).toHaveLength(1);
    expect(s[0].kod).toBe('limit'); expect(s[0].daraja).toBe('ogoh'); expect(s[0].qatorIdlar).toEqual([1]);
    expect(s[0].matn).toContain('«Test ish A» (№1): tasdiqlangan 8 + shu hujjat 4 = 12, fakt 10');
  });
  it('limitBlok=true bo‘lsa tugma yopiladigan blok', () => {
    const s = tasdiqSabablari(asos({ limitBlok: true, holat: [{ qator_id: 1, nom: 'A', f2_hajm: 8, fakt_hajm: 10, fakt_manbasi: 'DIRECT' }] }));
    expect(tasdiqBloklari(s).map((x) => x.kod)).toEqual(['limit']);
  });
  it('minus akt limitga yaqinlashtiradi (oldin 12 > 10, shu hujjat -2 -> 10): o‘tadi', () => {
    const s = tasdiqSabablari(asos({ aktQatorlar: [{ qator_id: 1, hajm: -2, summa: -5 }], holat: [{ qator_id: 1, nom: 'A', f2_hajm: 12, fakt_hajm: 10, fakt_manbasi: 'DIRECT' }] }));
    expect(s).toEqual([]);
  });
  it('fakt kiritilmagan (fakt 0, tasdiqlangan 0): ogohlantirish, blok emas', () => {
    const s = tasdiqSabablari(asos({ holat: [{ qator_id: 1, nom: 'A', f2_hajm: 0, fakt_hajm: 0, smeta_hajm: 2, fakt_manbasi: 'DIRECT' }] }));
    expect(s.map((x) => x.kod)).toEqual(['fakt_kiritilmagan', 'smetadan_oshadi']);
    expect(tasdiqBloklari(s)).toEqual([]);
  });
  it('hosila fakt: 3 + 4 = 7 > 5 * 1.00005 -> ogohlantirish; o‘zi 5 ichida bo‘lsa jim', () => {
    const h = (f: number) => [{ qator_id: 1, nom: 'A', f2_hajm: 3, fakt_hajm: f, fakt_manbasi: 'BL_NORMA' }];
    expect(tasdiqSabablari(asos({ holat: h(5) })).map((x) => x.kod)).toEqual(['hosila_fakt']);
    expect(tasdiqSabablari(asos({ holat: h(7) }))).toEqual([]);
  });
  it('avtomatik narxsiz — blok (mavjud tugma qoidasi bilan bir xil), oddiy narxsiz — ogohlantirish', () => {
    const s = tasdiqSabablari(asos({ aktQatorlar: [{ qator_id: 1, hajm: 1, summa: null }, { qator_id: 2, hajm: 1, summa: null }], holat: [], avtoNarxsizIdlar: [1] }));
    expect(s.map((x) => [x.kod, x.daraja, x.qatorIdlar])).toEqual([['avto_narxsiz', 'blok', [1]], ['narxsiz', 'ogoh', [2]]]);
  });
  it('tuzatish aktida limit hisoblanmaydi (asl akt serverda ayiriladi), buni aytadi', () => {
    const s = tasdiqSabablari(asos({ tuzatish: true, holat: [{ qator_id: 1, nom: 'A', f2_hajm: 99, fakt_hajm: 10, fakt_manbasi: 'DIRECT' }] }));
    expect(s.map((x) => x.kod)).toEqual(['tuzatish_hisoblanmadi']);
  });
  it('qoldiq o‘qilmasa — jim emas', () => { expect(tasdiqSabablari(asos({ holat: null })).map((x) => x.kod)).toEqual(['oqilmadi']); });
  it('qator idlari yo‘q (qator_id null) — buzilmaydi', () => { expect(tasdiqSabablari(asos({ aktQatorlar: [{ qator_id: null, hajm: 1, summa: 1 }] }))).toEqual([]); });
});

describe('tasdiqRadMatni / tasdiqOgohMatnlari — server javobi', () => {
  it('{ok:true} javob — rad matni yo‘q, ogohlantirish yo‘q', () => {
    expect(tasdiqRadMatni({ ok: true })).toBeNull();
    expect(tasdiqOgohMatnlari({ ok: true })).toEqual([]);
    expect(tasdiqOgohMatnlari(null)).toEqual([]);
  });
  it('invariant rad: sarlavha + har qator server shaklida + maslahat', () => {
    const m = tasdiqRadMatni({ ok: false, sabab: 'invariant', xabar: 'F-2 ni tasdiqlab bo‘lmaydi: 1 qatorda F-2 hajmi faktdan oshadi.', maslahat: 'Hujjatdagi hajmni kamaytiring.',
      buzilish: [{ qator_id: 1, nom: 'Test ish A', tasdiqlangan: 8, shu_hujjat: 4, jami: 12, chegara: 10 }] });
    expect(m).toContain('F-2 ni tasdiqlab bo‘lmaydi');
    expect(m).toContain(limitQatorMatni({ qator_id: 1, nom: 'Test ish A', tasdiqlangan: 8, shu_hujjat: 4, jami: 12, chegara: 10 }));
    expect(m).toContain('Hujjatdagi hajmni kamaytiring.');
  });
  it('ogohlantirish obyekti va ro‘yxati', () => {
    expect(tasdiqOgohMatnlari({ ok: true, ogohlantirish: { xabar: 'Fakt kiritilmagan' }, ogohlantirishlar: [{ code: 'X', xabar: 'Narx yo‘q' }, { code: 'Y' }] })).toEqual(['Fakt kiritilmagan', 'Narx yo‘q']);
  });
});
