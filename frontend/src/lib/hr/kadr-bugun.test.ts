import { describe, expect, it } from 'vitest';
import { kadrBugun } from './kadr-bugun';
import type { HrKun, HrOy, HrTabelQator, HrXodim } from '../../api/t2-hr';
import type { HseGuvohnoma } from '../hse/kengaytma';

const x = (id: number, o: Partial<HrXodim> = {}): HrXodim => ({ kadr_id: id, ism: `Xodim ${id}`, lavozim: 'usta', holat: 'faol', foydalanuvchi_id: null, hr_bor: true, rol: 'usta', grafik: 5,
  baza_turi: 'oylik', baza_summa: null, sxema_id: null, qabul_sana: '2026-01-10', bosh_sana: null, versiya: 1, obyektlar: [], pii: null, ...o });
const kun = (sana: string): HrKun => ({ sana, hafta: 1, tur5: 'ish', tur6: 'ish', nom: null });
const tab = (id: number, kunlar: Record<string, string>, holat: HrTabelQator['holat'] = 'qoralama'): HrTabelQator => ({ kadr_id: id, kunlar, holat, versiya: 1, yopiq: false });
const oy = (o: Partial<HrOy> = {}): HrOy => ({ ok: true, oy: '2026-12', kun_soat: 8, kunlar: [kun('2026-12-01'), kun('2026-12-02')], norma: { '5': { kun: 2, soat: 16 }, '6': { kun: 2, soat: 16 } }, istisnolar: [], tabel: [], tatillar: [], tuzatmalar: [], ...o });
const guv = (id: number, kadrId: number, tur: string, amalGacha: string | null, bekor = false): HseGuvohnoma => ({ id, kadrId, tur, raqam: null, berilgan: null, amalGacha, guruh: null, tashkilot: null, bekor });
const yoq = () => false;
const asos = { bugun: '2026-12-15', buOy: oy({ tabel: [tab(1, { '1': 'K', '2': 'K' })] }), otganOy: oy({ oy: '2026-11', tabel: [tab(1, {}, 'tasdiqlangan')] }), guvohnomalar: [] as HseGuvohnoma[], raqamBor: yoq };
const idlar = (r: ReturnType<typeof kadrBugun>) => r.qatorlar.map((q) => q.id);

describe('kadrBugun', () => {
  it('hammasi joyida — kutayotgan ish yo‘q', () => {
    const r = kadrBugun({ ...asos, xodimlar: [x(1)] });
    expect(r).toMatchObject({ qatorlar: [], oqilmadi: [], yuklanmoqda: false, otganOy: '2026-11' });
  });
  it('o‘tgan oy tabeli: tasdiqlanmagan va umuman yo‘q xodim sanaladi; u oyda ishlamagan sanalmaydi', () => {
    const r = kadrBugun({ ...asos, otganOy: oy({ tabel: [tab(1, { '1': 'K' })] }),
      xodimlar: [x(1), x(2), x(3, { qabul_sana: '2026-12-01' }), x(4, { bosh_sana: '2026-10-31' })], raqamBor: () => true });
    expect(r.qatorlar[0]).toMatchObject({ id: 'tabel_yopilmagan', soni: 2, ohang: 'ogir' });
  });
  it('tibbiy ko‘rik va guvohnoma: yangilangan eski hujjat eslatilmaydi, o‘tgani og‘ir', () => {
    const r = kadrBugun({ ...asos, xodimlar: [x(1), x(2)], buOy: oy({ kunlar: [] }), otganOy: oy({ tabel: [tab(1, {}, 'tasdiqlangan'), tab(2, {}, 'tasdiqlangan')] }),
      guvohnomalar: [guv(1, 1, 'tibbiy', '2026-12-01'), guv(2, 1, 'tibbiy', '2027-12-01'), guv(3, 2, 'tibbiy', '2026-12-10'), guv(4, 2, 'elektr_guruh', '2027-01-05'), guv(5, 1, 'balandlik', '2026-12-01', true), guv(6, 1, 'mm_bilim', null)] });
    expect(r.qatorlar.map((q) => [q.id, q.soni, q.ohang])).toEqual([['tibbiy', 1, 'ogir'], ['guvohnoma', 1, 'ogoh']]);
    expect(r.qatorlar[0].izoh).toContain('Xodim 2');
  });
  it('buyruqlar: 30 kun orqaga, 14 kun oldinga; raqami yozilgani chiqib ketadi', () => {
    const xs = [x(1, { qabul_sana: '2026-12-10' }), x(2, { qabul_sana: '2026-11-01' }), x(3, { bosh_sana: '2026-12-29' }), x(4, { bosh_sana: '2026-12-30' })];
    const k = { ...asos, xodimlar: xs, otganOy: oy({ tabel: xs.map((y) => tab(y.kadr_id, {}, 'tasdiqlangan')) }),
      buOy: oy({ kunlar: [], tatillar: [{ id: 1, kadr_id: 2, tur: 'otpusk', dan: '2026-12-20', gacha: '2026-12-30', holat: 'reja', izoh: null }, { id: 2, kadr_id: 2, tur: 'kasal', dan: '2026-12-20', gacha: '2026-12-21', holat: 'reja', izoh: null }] }) };
    const r = kadrBugun(k);
    expect(r.hujjatlar.qabul.map((y) => y.kadrId)).toEqual([1]);
    expect(r.hujjatlar.boshash).toEqual([{ kadrId: 3, ism: 'Xodim 3', tur: 'bosh_buyruq', sana: '2026-12-29' }]);
    expect(r.hujjatlar.tatil.map((y) => [y.kadrId, y.tur])).toEqual([[2, 'tatil_buyruq']]);
    expect(idlar(kadrBugun({ ...k, raqamBor: () => true }))).toEqual([]);
  });
  it('o‘qilmagan manba «ish yo‘q» emas: nomi aytiladi; hali o‘qilmoqda — yuklanmoqda', () => {
    expect(kadrBugun({ ...asos, xodimlar: [x(1)], otganOy: null, guvohnomalar: null }).oqilmadi).toHaveLength(2);
    expect(kadrBugun({ ...asos, xodimlar: [x(1)], buOy: undefined }).yuklanmoqda).toBe(true);
  });
  it('HR kartasi yo‘q xodim alohida aytiladi va tabelga aralashmaydi', () => {
    const r = kadrBugun({ ...asos, xodimlar: [x(1), x(2, { hr_bor: false })] });
    expect(r.qatorlar).toMatchObject([{ id: 'kartasiz', soni: 1 }]);
  });
});
