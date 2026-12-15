import { describe, expect, it } from 'vitest';
import type { Schet } from '../../api/t2-schet';
import { aktFaylNomi, aktPdf, aktVaraq, qqsYozuv, schetFaylNomi, schetPdf, schetVaraq } from './schet-hujjat';
import { varaqBolinishi } from '../hujjat-pdf/pdf';

const baza: Schet = {
  id: 12, raqam: 'S-2026-000012', kompaniya_id: 5, paket_kod: 'p500', paket_nom: '500 token', token: 500, summa_som: 50000, qqs_foiz: 12, holat: 'kutilmoqda',
  bizning: { nom: 'Bizning MCHJ', inn: '200000001', mfo: '00450', hisob_raqam: '20208000900000000001', bank: 'Bank B', manzil: 'Toshkent', direktor: 'Karimov' },
  mijoz: { nom: 'Mijoz MCHJ', inn: '300000001', mfo: '00014', hisob_raqam: '20208000000000000001', bank: 'Bank A', manzil: 'Navoiy', rahbar: 'Aliyev' },
  tolandi_vaqt: null, akt_raqam: null, bekor_vaqt: null, bekor_sabab: null, yaratildi: '2026-12-15T08:00:00Z',
};
const matn = (v: ReturnType<typeof schetVaraq>) => v[0].qatorlar.flatMap((q) => q.kataklar.map((k) => k.matn)).join(' | ');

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
});
