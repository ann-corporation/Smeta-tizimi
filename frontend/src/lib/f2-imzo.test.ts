import { describe, expect, it } from 'vitest';
import type { T2Qator } from '../api/supabase';
import type { F2Tafsilot } from '../api/t2-narx';
import type { F2HujjatKonteksti } from '../api/f2-hujjat-kontekst';
import { aktPodvalImzo, type AktPodvalQator } from './akt-podval';
import { bahoMoliya, f2AktBaho, f2AktTayyorla } from './f2-akt-eksport';
import { f2Hujjat } from './f2-hujjat';
import { hujjatTekshir } from './hujjat-yozuvchi';
import { NAKRUTKA_STANDART } from './nakrutka-kaskad';

/** Imzolangan hujjat jamisi (SQL `_t2_f2_imzo_v1`): raqamlar uydirma. Qator 1 000 000 (МАТ); standart foizda 1 416 758,63 atrofida, imzolangani 1 500 000 + QQS. */
const NK = { ...NAKRUTKA_STANDART };
const SMETA = [{ id: 1, obyekt_id: 1, kompaniya_id: 1, ota_id: null, tartib: 1, tur: 'mat', kod: null, nom: 'Beton', birlik: 'm3', hajm: 10, narx: 100000, summa: null, kat: 'МАТ', versiya: 1 }] as unknown as T2Qator[];
const CTX: F2HujjatKonteksti = { imzo: {}, shartnoma: null, nakrutka: NK, podval: null, svodYaxlit: null };
const pv = (akt: number, blok: string, x: Partial<AktPodvalQator> = {}) => [`${akt}:${blok}`, { akt_id: akt, blok, nk: NK, ishora: 1, tekshiruv: {}, ...x } as AktPodvalQator] as const;
const IMZO = { hujjat_itogo4: 1500000, hujjat_nds: 180000, hujjat_vsego: 1680000, tekshiruv: { imzo: { ustamasiz: 1000000, manba: 'reestr' } } };
const baho = (hajm: number, podvallar: ReadonlyArray<readonly [string, AktPodvalQator]>, storno?: number, akt = 5) => {
  const summa = hajm * 100000;
  const line = { akt_id: akt, obyekt_id: 1, tur: 'f2', oy: '2026-03-01', akt_holat: 'tasdiqlangan', akt_qator_id: 9, qator_id: 1, nom: 'Beton', birlik: 'm3', kat: 'МАТ', qator_tur: 'mat', hajm, narx: 100000, summa, certified_quantity: hajm, certified_unit_price: 100000, certified_amount: summa } as unknown as F2Tafsilot;
  const aq = [{ qator_id: 1, certified_quantity: hajm, certified_unit_price: 100000, certified_amount: summa, raw_snapshot: storno ? { source: 'storno', stornoOf: storno } : null }];
  const t = f2AktTayyorla({ smeta: SMETA, lines: [line], aktQatorlar: aq as never, podvallar: new Map(podvallar), kontekst: CTX, akt: { id: akt, oy: '2026-03-01', raqam: '5', holat: 'tasdiqlangan' }, obyektNom: 'T', raqamlar: new Map([[5, '5']]) })!;
  const m = bahoMoliya(f2AktBaho(t, CTX), null);
  return { t, jami: [m.ustamasiz, m.ustamali, m.nds, m.jami], hujjat: () => hujjatTekshir(f2Hujjat(t.bolimlar, t.qatorlar, t.opsiya).bytes).matnlar };
};

describe('F-2 imzolangan jamisi', () => {
  it('belgili akt imzolangan summani beradi, belgisiz akt avvalgidek foizdan', () => {
    const oddiy = baho(10, [pv(5, '')]);
    expect(oddiy.jami[1]).not.toBe(1500000);
    expect(baho(10, [pv(5, '', IMZO)]).jami).toEqual([1000000, 1500000, 180000, 1680000]);
    expect(oddiy.hujjat().some((x) => x.includes('ПОДПИСАННОМУ'))).toBe(false);
  });
  it('qatorlar imzolangan paytdagidan boshqa bo‘lsa imzolangan jami ishlatilmaydi', () => {
    expect(baho(9, [pv(5, '', IMZO)]).jami).toEqual(baho(9, [pv(5, '')]).jami);
  });
  it('to‘liq storno: o‘z yozuvi bilan ham, manba yozuvidan ham aynan teskarisi; qisman storno foizdan', () => {
    const TESKARI = [-1000000, -1500000, -180000, -1680000];
    const oz = { ishora: -1 as const, hujjat_itogo4: -1500000, hujjat_nds: -180000, hujjat_vsego: -1680000, tekshiruv: IMZO.tekshiruv };
    expect(baho(-10, [pv(5, '', IMZO), pv(6, '5', oz)], 5, 6).jami).toEqual(TESKARI);
    expect(baho(-10, [pv(5, '', IMZO)], 5, 6).jami).toEqual(TESKARI);
    expect(baho(-4, [pv(5, '', IMZO)], 5, 6).jami).toEqual(baho(-4, [pv(5, '')], 5, 6).jami);
  });
  it('Ф-2 hujjati farqni ochiq satrda ko‘rsatadi, so‘z bilan yozilgan summa ham imzolangani', () => {
    const m = baho(10, [pv(5, '', IMZO)]).hujjat();
    expect(m.some((x) => x.startsWith('КОРРЕКТИРОВКА ДО СУММЫ ПОДПИСАННОГО ДОКУМЕНТА'))).toBe(true);
    expect(m.some((x) => x.startsWith('ВСЕГО ПО ПОДПИСАННОМУ ДОКУМЕНТУ'))).toBe(true);
    expect(m.find((x) => x.startsWith('Сумма прописью'))).toMatch(/один миллион шестьсот восемьдесят тысяч/i);
  });
  it('to‘liq bo‘lmagan yozuv: null (0 emas)', () => {
    expect(aktPodvalImzo({ nk: NK, ...IMZO, hujjat_nds: null })).toBeNull();
    expect(aktPodvalImzo({ nk: NK, tekshiruv: {} })).toBeNull();
  });
});
