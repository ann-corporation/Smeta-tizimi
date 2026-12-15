import { describe, expect, it } from 'vitest';
import type { Schet } from '../../api/t2-schet';
import { aktFaylNomi, aktPdf, aktVaraq, qqsYozuv, schetFaylNomi, schetPdf, schetQqs, schetVaraq } from './schet-hujjat';
import { qqsBilan, qqsIchida } from '../kvitansiya/qqs';
import { varaqBolinishi } from '../hujjat-pdf/pdf';

const baza: Schet = {
  id: 12, raqam: 'S-2026-000012', kompaniya_id: 5, paket_kod: 'p500', paket_nom: '500 token', token: 500, summa_som: 50000, qqs_foiz: 12, holat: 'kutilmoqda',
  bizning: { nom: 'Bizning MCHJ', inn: '200000001', mfo: '00450', hisob_raqam: '20208000900000000001', bank: 'Bank B', manzil: 'Toshkent', direktor: 'Karimov' },
  mijoz: { nom: 'Mijoz MCHJ', inn: '300000001', mfo: '00014', hisob_raqam: '20208000000000000001', bank: 'Bank A', manzil: 'Navoiy', rahbar: 'Aliyev' },
  tolandi_vaqt: null, akt_raqam: null, bekor_vaqt: null, bekor_sabab: null, yaratildi: '2026-12-15T08:00:00Z',
};
const matn = (v: ReturnType<typeof schetVaraq>) => v[0].qatorlar.flatMap((q) => q.kataklar.map((k) => k.matn)).join(' | ').replace(/[\u00a0\u202f]/g, ' ');

describe('schet hujjati', () => {
  it('schet: raqam, ikki tomon rekvizitlari, summa, QQS izohi va to\'lov maqsadi (schet raqami bilan)', () => {
    const t = matn(schetVaraq(baza));
    expect(t).toContain('Счёт на оплату № S-2026-000012');
    for (const x of ['Bizning MCHJ', '200000001', '00450', '20208000900000000001', 'Bank B', 'Mijoz MCHJ', '300000001', 'Karimov']) expect(t).toContain(x);
    expect(t).toMatch(/Назначение платежа: .*по счёту № S-2026-000012/);
    expect(t).toMatch(/50\s?000/); expect(t).toContain('НДС (12');
  });
  it('QQS foizi noma\'lum — uydirma yo\'q, halol izoh', () => {
    expect(qqsYozuv(50000, null).qator).toContain('не определена');
    expect(qqsYozuv(50000, 12).qator).toMatch(/6\s?000.*56\s?000/);
  });
  it('PDF dvigateli uchun bo\'linish to\'g\'ri: ustun sarlavhasi va tana (1 xizmat qatori + jami)', () => {
    const b = varaqBolinishi(schetVaraq(baza)[0]);
    expect(b.bosh.length).toBe(2); expect(b.titul.length).toBe(4); expect(b.tana.length).toBeGreaterThanOrEqual(2);
  });
  it('akt FAQAT to\'langan schet uchun; raqam va asos ko\'rsatiladi', () => {
    expect(() => aktVaraq(baza)).toThrow('AKT_FAQAT_TOLANGAN');
    const t = matn(aktVaraq({ ...baza, holat: 'tolandi', tolandi_vaqt: '2026-12-16T08:00:00Z', akt_raqam: 'A-S-2026-000012' }));
    expect(t).toContain('Акт № A-S-2026-000012'); expect(t).toContain('счёт на оплату № S-2026-000012'); expect(t).toContain('претензий');
  });
  it('haqiqiy PDF yaratiladi (schet va akt), fayl nomlari xavfsiz', async () => {
    const p = await schetPdf(baza);
    expect(new TextDecoder().decode(p.slice(0, 5))).toBe('%PDF-'); expect(p.length).toBeGreaterThan(4000);
    const a = await aktPdf({ ...baza, holat: 'tolandi', tolandi_vaqt: '2026-12-16T08:00:00Z', akt_raqam: 'A-S-2026-000012' });
    expect(new TextDecoder().decode(a.slice(0, 5))).toBe('%PDF-');
    expect(schetFaylNomi(baza)).toBe('schet-S-2026-000012.pdf'); expect(aktFaylNomi({ ...baza, akt_raqam: 'A-S-2026-000012' })).toBe('akt-A-S-2026-000012.pdf');
  });
  it('QQS USTIGA (STANDART, narx QQS siz): 50 000 @12% -> QQS 6 000, jami 56 000; ustunlar, so\'z bilan, to\'lov maqsadida QQS; narx/token o\'zgarmaydi', () => {
    const n = schetQqs(baza)!;
    expect([n.netto, n.qqs, n.jami, n.ichida]).toEqual(['50000.00', '6000.00', '56000.00', false]);
    const t = matn(schetVaraq(baza));
    for (const x of ['Сумма без НДС', 'Ставка НДС', 'Сумма НДС', 'Всего с НДС', '50 000', '6 000', '56 000', '12%', 'Сумма прописью: Пятьдесят шесть тысяч сум']) expect(t).toContain(x);
    expect(t).toMatch(/Назначение платежа: .*НДС \(12%\) 6 000 сум сверх цены, всего с НДС 56 000 сум/);
    expect([baza.summa_som, baza.token]).toEqual([50000, 500]);
  });
  it('QQS ICHIDA (narx_qqs_bilan=true, ixtiyoriy): 50 000 @12% -> QQS 5 357,14, netto 44 642,86, jami 50 000', () => {
    const s2: Schet = { ...baza, bizning: { ...baza.bizning, narx_qqs_bilan: true } };
    const n = schetQqs(s2)!;
    expect([n.netto, n.qqs, n.jami, n.ichida]).toEqual(['44642.86', '5357.14', '50000.00', true]);
    const t = matn(schetVaraq(s2));
    for (const x of ['44 642,86', '5 357,14', '12%', 'Сумма прописью: Пятьдесят тысяч сум']) expect(t).toContain(x);
    expect(t).toMatch(/Назначение платежа: .*в т\.ч\. НДС \(12%\) 5 357,14 сум/);
    expect([s2.summa_som, s2.token]).toEqual([50000, 500]);
  });
  it('yaxlitlash (tiyin): 100 so\'m @12% ichida -> 10,71 + 89,29; ustiga -> 12 + 112', () => {
    expect(qqsIchida(100, 12)).toMatchObject({ netto: '89.29', qqs: '10.71', jami: '100.00' });
    expect(qqsBilan(100, 12)).toMatchObject({ netto: '100.00', qqs: '12.00', jami: '112.00' });
    expect(qqsIchida(50000, null)).toBeNull();
  });  it('akt ham QQS ustunlari va so\'z bilan summani ko\'rsatadi', () => {
    const t = matn(aktVaraq({ ...baza, holat: 'tolandi', tolandi_vaqt: '2026-12-16T08:00:00Z', akt_raqam: 'A-S-2026-000012' }));
    for (const x of ['Сумма без НДС', '6 000', '56 000', 'Сумма прописью']) expect(t).toContain(x);
  });
});
