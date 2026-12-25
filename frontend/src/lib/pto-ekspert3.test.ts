/** Ekspert-PTO-3 topilmalari: razdel yig'indisi, jurnaldagi tuzatish, «saqlanmagan» sababi, yashirin ishlar soni. Sintetik ma'lumot. */
import { describe, expect, it, vi } from 'vitest';

vi.mock('../api/supabase', () => ({ sbOqi: vi.fn() }));
vi.mock('../api/t2-aosr', () => ({
  sbAosrCoverageOl: vi.fn(async () => ({ ok: true, qatorlar: [
    { qator_id: 1, kod: 'E1', nom: 'Ish', birlik: 'm2', kat: null, fakt_hajm: 2, yashirin: true, akt_bor: false, akt_holat: null },
    { qator_id: 2, kod: 'M1', nom: 'Material', birlik: 'm2', kat: null, fakt_hajm: 2, yashirin: true, akt_bor: false, akt_holat: null },
  ] })),
  sbQatorMetaOl: vi.fn(async () => [{ id: 1, ota_id: null, tartib: 1, tur: 'bl', nom: 'Ish' }, { id: 2, ota_id: 1, tartib: 2, tur: 'mat', nom: 'Material' }]),
}));
vi.mock('../api/t2-ijro', () => ({
  sbAosrV2Ol: vi.fn(async () => ({ ok: true, qatorlar: [] })),
  sbLabProtokollarOl: vi.fn(async () => ({ ok: true, qatorlar: [] })),
  SINOV_NATIJA_NOM: {}, SINOV_TURI_NOM: {},
}));

import { razdelAvlodlari, razdelXaritasi } from './razdel-xaritasi';
import { reestrSuz, type Yozuv } from './ijro-toplam/toplam';
import { jurnalYigish, type ManbaToplam } from './ish-jurnali/yigish';
import { tuzatishIzohi } from './ish-jurnali/hujjat';
import { f2QoralamaFarqi } from './f2-qoralama-saqlanmagan';
import { ijroManbaOl } from '../api/t2-quruvchi';

const meta = [
  { id: 10, ota_id: null, tartib: 1, tur: 'rz', nom: 'Yuqori' },
  { id: 11, ota_id: 10, tartib: 1, tur: 'rz', nom: 'Ichki' },
  { id: 12, ota_id: 11, tartib: 1, tur: 'bl', nom: 'Ish' },
  { id: 20, ota_id: null, tartib: 2, tur: 'rz', nom: 'Boshqa' },
];

describe('razdel yig‘indisi', () => {
  it('yuqori razdel pastki razdellarni ham o‘z ichiga oladi', () => {
    expect([...razdelAvlodlari(meta, 10)].sort()).toEqual([10, 11]);
    expect([...razdelAvlodlari(meta, 20)]).toEqual([20]);
  });
  it('ichki razdeldagi hujjat yuqori razdel filtrida ko‘rinadi', () => {
    const y = [{ qatorIds: [12], sana: null }] as unknown as Yozuv[];
    const x = razdelXaritasi(meta);
    expect(reestrSuz(y, { razdelId: 10, ichida: razdelAvlodlari(meta, 10), dan: null, gacha: null }, x).yozuvlar).toHaveLength(1);
    expect(reestrSuz(y, { razdelId: 20, ichida: razdelAvlodlari(meta, 20), dan: null, gacha: null }, x).yozuvlar).toHaveLength(0);
  });
});

describe('ish jurnali: minus hajm bajarilgan ish emas', () => {
  const bosh = <T,>() => ({ ok: true as const, qatorlar: [] as T[] });
  const manba = (fakt: ManbaToplam['fakt']): ManbaToplam => ({ fakt, odam: bosh(), naryad: bosh(), texnika: bosh(), material: bosh(), aosr: bosh(), lab: bosh(), murojaat: bosh(), foto: bosh() });
  const f = { sana: '2026-12-10', kod: 'E', nom: 'Ish', birlik: 'm2' };
  it('smeta minus qatori sababi bilan belgilanadi, hajm o‘zgarmaydi', () => {
    const m = jurnalYigish(manba({ ok: true, qatorlar: [{ ...f, qatorId: 1, hajm: -9.5, tuzatish: 'smeta_minus' }] }), '2026-12-10', '2026-12-10');
    const i = m.kunlar[0].ishlar[0];
    expect(i).toMatchObject({ hajm: -9.5, tuzatish: 'smeta_minus' });
    expect(tuzatishIzohi(i)).toContain('минусовая строка сметы');
  });
  it('kun ichida netlangan musbat hajmda tuzatish belgisi qolmaydi', () => {
    const m = jurnalYigish(manba({ ok: true, qatorlar: [{ ...f, qatorId: 1, hajm: 5 }, { ...f, qatorId: 1, hajm: -2, tuzatish: 'kamaytirish' }] }), '2026-12-10', '2026-12-10');
    expect(m.kunlar[0].ishlar[0]).toEqual({ kod: 'E', nom: 'Ish', birlik: 'm2', hajm: 3 });
    expect(tuzatishIzohi(m.kunlar[0].ishlar[0])).toBeNull();
  });
});

describe('«saqlanmagan» sababi', () => {
  it('faqat summasi farq qilgan qator alohida sanaladi', () => {
    const q = [{ qatorId: 1, certifiedQuantity: 2, certifiedUnitPrice: 3, certifiedAmount: 6, priceIntentionallyAbsent: false, rawSnapshot: {} }] as unknown as Parameters<typeof f2QoralamaFarqi>[0];
    expect(f2QoralamaFarqi(q, [{ qator_id: 1, certified_quantity: 2, certified_unit_price: 3, certified_amount: 6.01 }, { qator_id: 2 }]))
      .toEqual({ qoshilgan: 0, olingan: 1, hajm: 0, narx: 0, summa: 1 });
  });
});

describe('yashirin ishlar soni — bitta qoida', () => {
  it('ijro manbasi material qatorini ish sanamaydi', async () => {
    const r = await ijroManbaOl({ kompaniyaId: 1, obyektId: 1 });
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.qamrov.map((x) => x.qator_id)).toEqual([1]);
  });
});
