import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';

const aslSaqla = vi.fn(async () => ({ ok: true as const, documentId: 1, takror: false }));
vi.mock('../../api/t2-asl-fayl', () => ({ aslFaylSaqla: (...a: unknown[]) => (aslSaqla as (...x: unknown[]) => unknown)(...a) }));
vi.mock('../../umumiy/ui/Toast', () => ({ toast: vi.fn() }));

import { HujjatdanToldirish } from './HujjatdanToldirish';
import { HAQIQIY_SERVIS, type HujjatServis } from './hujjat-servis';
import { t2AiHujjatOqi } from '../../api/t2-ai';
import type { OqilganHujjat, OqilganQator, OqishNatija } from '../../lib/hujjat-oqish/turlar';
import { lugatKalit } from '../../lib/ombor-moslash/lugat';

const holat = {
  balans: 10, harakatlar: [], paketlar: [], sorovlar: [], superadmin: false, demo_obyekt_id: null,
  sozlama: { token_som: 100, foyda_foiz: 0, royxat_bonus_token: 0, usd_kurs: 0, tolov_rekvizit: null },
  narxlar: [
    { amal: 'ai_kirish', nom: 'k', tur: 'ai', birlik: 1000, asos_som: 0, birlik_som: 50, min_som: 0, max_som: null, foyda_foiz: null, izoh: null, faol: true },
    { amal: 'ai_chiqish', nom: 'c', tur: 'ai', birlik: 1000, asos_som: 0, birlik_som: 100, min_som: 0, max_som: null, foyda_foiz: null, izoh: null, faol: true },
  ],
} as never;

const qator = (p: Partial<OqilganQator> = {}): OqilganQator => ({ nomi: 'Sement M400', birligi: 'tonna', miqdori: 10, narxi: 1_000_000, jamiNdsSiz: 10_000_000, ndsSummasi: 1_200_000, jamiNdsBilan: 11_200_000, ndsStavkasi: 12, ...p });
const hujjat = (qatorlar: OqilganQator[], p: Partial<OqilganHujjat> = {}): OqilganHujjat => ({ raqam: 'A-1', sana: '2026-12-20', yetkazuvchi: 'Hamkor MCHJ', inn: '1', jamiNdsSiz: null, ndsSummasi: null, jamiNdsBilan: null, qatorlar, manba: 'ai', ...p });
const ombor = (nomi: string, birligi: string) => ({ nomi, birligi, manba: 'ombor' as const, soni: 2, oxirgi_sana: '2026-12-01', oxirgi_narx: null });

function servis(o: Partial<HujjatServis> & { natija?: OqishNatija } = {}) {
  const s = {
    tokenHolat: vi.fn(async () => holat),
    oqi: vi.fn(async () => o.natija ?? ({ ok: true, hujjat: hujjat([qator()]) } as OqishNatija)),
    nomzodlar: vi.fn(async () => [ombor('Sement M400', 'tonna')]),
    sinonimlar: vi.fn(async () => []),
    smeta: vi.fn(async () => []),
    obyektlar: vi.fn(async () => [{ id: 7, nom: 'Bog‘ obyekti' }]),
    yoz: vi.fn(async () => ({ ok: true })),
    oyren: vi.fn(async () => undefined),
    ...o,
  } as unknown as HujjatServis & { oqi: ReturnType<typeof vi.fn>; yoz: ReturnType<typeof vi.fn>; oyren: ReturnType<typeof vi.fn>; tokenHolat: ReturnType<typeof vi.fn>; nomzodlar: ReturnType<typeof vi.fn> };
  return s;
}
const ochish = () => fireEvent.click(screen.getByTestId('hujjat-toldirish-och'));
const yukla = (f: File, id = 'hujjat-fayl-input') => fireEvent.change(screen.getByTestId(id), { target: { files: [f] } });
const pdf = () => new File(['%PDF-1.4 test'], 'faktura.pdf', { type: 'application/pdf' });
const korildi = async () => { await waitFor(() => expect(screen.getByTestId('hujjat-manba')).toBeTruthy()); };
const oqishniBos = async () => { await waitFor(() => expect(screen.getByTestId('hujjat-oqish')).toBeTruthy()); fireEvent.click(screen.getByTestId('hujjat-oqish')); await korildi(); };

beforeEach(() => { aslSaqla.mockClear(); });
afterEach(cleanup);

describe('Hujjatdan to‘ldirish — kirim', () => {
  it('rasm/PDF: avval narx ko‘rsatiladi, AI faqat «O‘qish» bosilgach chaqiriladi; asl fayl saqlanadi', async () => {
    const s = servis(); render(<HujjatdanToldirish kompaniyaId={1} skladId={2} rejim="kirim" servis={s} />);
    ochish(); yukla(pdf());
    await waitFor(() => expect(screen.getByTestId('hujjat-narx-qiymat').textContent).toMatch(/≈ \d+ token/));
    expect(s.oqi).not.toHaveBeenCalled();
    expect(aslSaqla).toHaveBeenCalledTimes(1);
    expect((aslSaqla.mock.calls[0] as unknown[])[1]).toMatchObject({ kompaniyaId: 1, turi: 'asl_boshqa' });
    const matn = screen.getByTestId('hujjat-narx').textContent ?? '';
    expect(matn).not.toMatch(/USD|\$|foyda|tannarx|margin/i);
    await oqishniBos();
    expect(s.oqi).toHaveBeenCalledTimes(1);
  });

  it('toza hujjat: hammasi mos — bitta tasdiqlash, omborYoz deterministik operation_id bilan, qayta so‘ralmaydi', async () => {
    const s = servis(); const tugadi = vi.fn();
    render(<HujjatdanToldirish kompaniyaId={1} skladId={2} rejim="kirim" servis={s} onYozildi={tugadi} />);
    ochish(); yukla(pdf()); await oqishniBos();
    expect(screen.getByTestId('hujjat-moslik').textContent).toContain('Omborda topildi');
    expect(s.yoz).not.toHaveBeenCalled(); // tasdiqdan oldin hech narsa yozilmaydi
    fireEvent.click(screen.getByTestId('hujjat-tasdiq'));
    await waitFor(() => expect(s.yoz).toHaveBeenCalledTimes(1));
    const [k, sk, y] = s.yoz.mock.calls[0] as [number, number, Record<string, unknown>];
    expect([k, sk]).toEqual([1, 2]);
    expect(y).toMatchObject({ operatsiya: 'prixod', nomi: 'Sement M400', birligi: 'tonna', miqdor: '10', sana: '2026-12-20', kontragent: 'Hamkor MCHJ' });
    expect(y.operation_id).toMatch(/^[0-9a-f-]{36}$/);
    await waitFor(() => expect(tugadi).toHaveBeenCalled());
    expect(s.oyren).not.toHaveBeenCalled();
  });

  it('chigal hujjat: bir nechta nomzod — bir bosishsiz saqlanmaydi; tanlov lug‘atga eslab qolinadi', async () => {
    const s = servis({ natija: { ok: true, hujjat: hujjat([qator({ nomi: 'Sement', birligi: 'tonna' })]) },
      nomzodlar: vi.fn(async () => [ombor('Sement M400', 'tonna'), ombor('Sement M500', 'tonna')]) });
    render(<HujjatdanToldirish kompaniyaId={1} skladId={2} rejim="kirim" servis={s} />);
    ochish(); yukla(pdf()); await oqishniBos();
    const tugma = screen.getByTestId('hujjat-tasdiq') as HTMLButtonElement;
    expect(tugma.disabled).toBe(true);
    expect(screen.getByTestId('hujjat-moslik').textContent).toContain('Bir nechta variant');
    fireEvent.click(screen.getByRole('button', { name: /Sement M400 \(tonna\)/ }));
    await waitFor(() => expect((screen.getByTestId('hujjat-tasdiq') as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(screen.getByTestId('hujjat-tasdiq'));
    await waitFor(() => expect(s.yoz).toHaveBeenCalledTimes(1));
    expect((s.yoz.mock.calls[0] as unknown[])[2]).toMatchObject({ nomi: 'Sement M400' }); // taxminiy emas, tanlangan
    await waitFor(() => expect(s.oyren).toHaveBeenCalledWith(1, 2, expect.objectContaining({ tur: 'material', ibora: 'Sement', kanonik: 'Sement M400' })));
  });

  it('oldin tasdiqlangan sinonim — so‘ralmaydi', async () => {
    const s = servis({ natija: { ok: true, hujjat: hujjat([qator({ nomi: 'Цемент ПЦ 400 (мешок)' })]) },
      sinonimlar: vi.fn(async () => [{ tur: 'material' as const, ibora_kalit: lugatKalit('Цемент ПЦ 400 (мешок)'), kanonik: 'Sement M400', birlik: 'tonna' }]) });
    render(<HujjatdanToldirish kompaniyaId={1} skladId={2} rejim="kirim" servis={s} />);
    ochish(); yukla(pdf()); await oqishniBos();
    expect(screen.getByTestId('hujjat-moslik').textContent).toContain('Oldin tasdiqlangan');
    expect((screen.getByTestId('hujjat-tasdiq') as HTMLButtonElement).disabled).toBe(false);
  });

  it('noto‘g‘ri jami: farq qator va hujjat bo‘yicha summa bilan ko‘rsatiladi, hujjat raqamlari o‘zgarmaydi', async () => {
    const buzuq = qator({ jamiNdsSiz: 10_500_000, ndsSummasi: 1_260_000, jamiNdsBilan: 11_760_000 });
    const s = servis({ natija: { ok: true, hujjat: hujjat([buzuq], { jamiNdsSiz: 10_000_000, ndsSummasi: 1_260_000, jamiNdsBilan: 11_760_000 }) } });
    render(<HujjatdanToldirish kompaniyaId={1} skladId={2} rejim="kirim" servis={s} />);
    ochish(); yukla(pdf()); await oqishniBos();
    const qf = screen.getByTestId('hujjat-qator-farq').textContent ?? '';
    expect(qf).toMatch(/500[\s\u00a0]000/); expect(qf).toContain('+');
    expect(screen.getByTestId('hujjat-farq').textContent).toMatch(/Qatorlar yig‘indisi hujjat jamiga/);
    expect(within(screen.getByTestId('hujjat-qator')).getAllByText(/10[\s\u00a0]500[\s\u00a0]000/).length).toBeGreaterThan(0); // hujjatning o'z raqami
    fireEvent.click(screen.getByTestId('hujjat-tasdiq'));
    await waitFor(() => expect(s.yoz).toHaveBeenCalledTimes(1)); // farq bloklamaydi, foydalanuvchi ko'rib tasdiqlaydi
  });

  it('noma‘lum/farqli birlik: jimgina aylantirilmaydi, alohida tasdiq kerak', async () => {
    const s = servis({ natija: { ok: true, hujjat: hujjat([qator({ birligi: 'tonna' })]) }, nomzodlar: vi.fn(async () => [ombor('Sement M400', 'kg')]) });
    render(<HujjatdanToldirish kompaniyaId={1} skladId={2} rejim="kirim" servis={s} />);
    ochish(); yukla(pdf()); await oqishniBos();
    fireEvent.click(screen.getByRole('button', { name: /Sement M400 \(kg\)/ }));
    await waitFor(() => expect(screen.getByTestId('hujjat-birlik-farq')).toBeTruthy());
    expect((screen.getByTestId('hujjat-tasdiq') as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(within(screen.getByTestId('hujjat-birlik-farq')).getByRole('checkbox'));
    await waitFor(() => expect((screen.getByTestId('hujjat-tasdiq') as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(screen.getByTestId('hujjat-tasdiq'));
    await waitFor(() => expect(s.yoz).toHaveBeenCalledTimes(1));
    expect((s.yoz.mock.calls[0] as unknown[])[2]).toMatchObject({ birligi: 'tonna', miqdor: '10' }); // hujjat birligi va miqdori aynan
  });

  it('birligi o‘qilmagan qator: foydalanuvchi bir marta kiritadi', async () => {
    const s = servis({ natija: { ok: true, hujjat: hujjat([qator({ birligi: null })]) } });
    render(<HujjatdanToldirish kompaniyaId={1} skladId={2} rejim="kirim" servis={s} />);
    ochish(); yukla(pdf()); await oqishniBos();
    expect((screen.getByTestId('hujjat-tasdiq') as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(screen.getByPlaceholderText('Birlik'), { target: { value: 'tonna' } });
    await waitFor(() => expect((screen.getByTestId('hujjat-tasdiq') as HTMLButtonElement).disabled).toBe(false));
  });

  it('bo‘sh hujjat / AI mavjud emas: xabar chiqadi, hech narsa yozilmaydi, qo‘lda kiritish forma ochiq qoladi', async () => {
    for (const natija of [{ ok: false, xabar: 'Hujjatdan tovar qatorlari topilmadi.' }, { ok: false, xabar: 'AI oylik limiti tugadi', code: 'BYUDJET_TUGADI' }] as OqishNatija[]) {
      const s = servis({ natija }); const { unmount } = render(<><button data-testid="qolda">qo‘lda</button><HujjatdanToldirish kompaniyaId={1} skladId={2} rejim="kirim" servis={s} /></>);
      ochish(); yukla(pdf());
      await waitFor(() => expect(screen.getByTestId('hujjat-oqish')).toBeTruthy());
      fireEvent.click(screen.getByTestId('hujjat-oqish'));
      await waitFor(() => expect(screen.getByTestId('hujjat-xato').textContent).toMatch(/Qo‘lda kiritish ishlayveradi/));
      expect(s.yoz).not.toHaveBeenCalled(); expect(screen.getByTestId('qolda')).toBeTruthy();
      unmount();
    }
  });

  it('tarmoq xatosi (oqi tashlaydi) — yiqilmaydi', async () => {
    const s = servis({ oqi: vi.fn(async () => { throw new Error('x'); }) });
    render(<HujjatdanToldirish kompaniyaId={1} skladId={2} rejim="kirim" servis={s} />);
    ochish(); yukla(pdf()); await waitFor(() => expect(screen.getByTestId('hujjat-oqish')).toBeTruthy());
    fireEvent.click(screen.getByTestId('hujjat-oqish'));
    await waitFor(() => expect(screen.getByTestId('hujjat-xato').textContent).toMatch(/aloqa yo‘q/));
  });

  it('ЭСФ JSON: AI ham, token narxi ham ishlatilmaydi — to‘g‘ridan-to‘g‘ri o‘qiladi', async () => {
    const s = servis();
    render(<HujjatdanToldirish kompaniyaId={1} skladId={2} rejim="kirim" servis={s} />);
    ochish();
    const esf = JSON.stringify({ FacturaDoc: { FacturaNo: 'E-9', FacturaDate: '2026-12-19' }, Seller: { Name: 'Baza' }, ProductList: { Products: [{ Name: 'Sement M400', MeasureName: 'tonna', Count: 3, Summa: 1_000_000, DeliverySum: 3_000_000, VatRate: 12, VatSum: 360_000, DeliverySumWithVat: 3_360_000 }] } });
    yukla(new File([esf], 'esf.json', { type: 'application/json' }));
    await korildi();
    expect(screen.getByTestId('hujjat-manba').textContent).toMatch(/AI ishlatilmadi/);
    expect(s.oqi).not.toHaveBeenCalled(); expect(s.tokenHolat).not.toHaveBeenCalled();
    expect(aslSaqla).toHaveBeenCalledTimes(1); // asl fayl baribir saqlanadi
    fireEvent.click(screen.getByTestId('hujjat-tasdiq'));
    await waitFor(() => expect(s.yoz).toHaveBeenCalledTimes(1));
    expect((s.yoz.mock.calls[0] as unknown[])[2]).toMatchObject({ miqdor: '3', sana: '2026-12-19', izoh: 'Hujjat №E-9 2026-12-19' });
  });

  it('yozish uzilsa: qaysi qator yozilgani aytiladi va qayta bosish xuddi shu operation_id bilan', async () => {
    let n = 0;
    const s = servis({ natija: { ok: true, hujjat: hujjat([qator(), qator({ nomi: 'Sement M400', miqdori: 5, jamiNdsSiz: 5_000_000, ndsSummasi: 600_000, jamiNdsBilan: 5_600_000 })]) },
      yoz: vi.fn(async () => (++n === 2 ? { ok: false, code: 'NETWORK' } : { ok: true })) });
    render(<HujjatdanToldirish kompaniyaId={1} skladId={2} rejim="kirim" servis={s} />);
    ochish(); yukla(pdf()); await oqishniBos();
    fireEvent.click(screen.getByTestId('hujjat-tasdiq'));
    await waitFor(() => expect(screen.getByTestId('hujjat-xato').textContent).toMatch(/1\/2/));
    const birinchi = (s.yoz.mock.calls[0] as unknown[])[2] as { operation_id: string };
    fireEvent.click(screen.getByTestId('hujjat-tasdiq'));
    await waitFor(() => expect(s.yoz.mock.calls.length).toBeGreaterThanOrEqual(4));
    expect(((s.yoz.mock.calls[2] as unknown[])[2] as { operation_id: string }).operation_id).toBe(birinchi.operation_id);
  });
});

describe('Hujjatdan to‘ldirish — xarid «Keldi»', () => {
  const xarid = { nomi: 'Sement M400', birligi: 'tonna', miqdor: 10, obyektId: 7 };
  it('qator bosilsa miqdor beriladi, yozuv panelning o‘zida emas (mavjud «Tasdiqlash» yozadi); moslik eslab qolinadi', async () => {
    const s = servis({ natija: { ok: true, hujjat: hujjat([qator({ nomi: 'Sement qop 50 kg', miqdori: 9 })]) } }); const tanlandi = vi.fn();
    render(<HujjatdanToldirish kompaniyaId={1} skladId={2} rejim="xarid" xarid={xarid} servis={s} onXaridTanlandi={tanlandi} />);
    ochish(); yukla(pdf()); await oqishniBos();
    fireEvent.click(screen.getByRole('button', { name: /Shu qator keldi/ }));
    expect(tanlandi).toHaveBeenCalledWith(expect.objectContaining({ miqdor: 9, birligi: 'tonna' }));
    expect(s.yoz).not.toHaveBeenCalled();
    await waitFor(() => expect(s.oyren).toHaveBeenCalledWith(1, 2, expect.objectContaining({ ibora: 'Sement qop 50 kg', kanonik: 'Sement M400' })));
  });
  it('birlik farqi: bosib bo‘lmaydi, aylantirilmaydi', async () => {
    const s = servis({ natija: { ok: true, hujjat: hujjat([qator({ birligi: 'kg', miqdori: 9000 })]) } });
    render(<HujjatdanToldirish kompaniyaId={1} skladId={2} rejim="xarid" xarid={xarid} servis={s} onXaridTanlandi={vi.fn()} />);
    ochish(); yukla(pdf()); await oqishniBos();
    expect(screen.getByTestId('hujjat-birlik-farq')).toBeTruthy();
    expect((screen.getByRole('button', { name: /Shu qator keldi/ }) as HTMLButtonElement).disabled).toBe(true);
  });
});

describe('server javobi chegarada tekshiriladi ({ ok: true } faqat)', () => {
  const eskiFetch = globalThis.fetch;
  afterEach(() => { globalThis.fetch = eskiFetch; });
  const javob = (j: unknown) => { globalThis.fetch = vi.fn(async () => new Response(JSON.stringify(j))) as never; };
  it('t2AiHujjatOqi: { ok: true } — oddiy xato, tashlamaydi', async () => {
    javob({ ok: true });
    const r = await t2AiHujjatOqi({ base64: 'x', mimeType: 'application/pdf', nomi: 'a.pdf' });
    expect(r.ok).toBe(false);
    javob({ ok: true, hujjat: { qatorlar: 'yo‘q' } });
    expect((await t2AiHujjatOqi({ base64: 'x', mimeType: 'application/pdf', nomi: 'a.pdf' })).ok).toBe(false);
  });
  it('t2AiHujjatOqi: so‘rov rejim=hujjat bilan ketadi', async () => {
    javob({ ok: true, hujjat: { qatorlar: [] } });
    await t2AiHujjatOqi({ base64: 'x', mimeType: 'application/pdf', nomi: 'a.pdf', kompaniya_id: 3 });
    const body = JSON.parse(((globalThis.fetch as unknown as { mock: { calls: [string, { body: string }][] } }).mock.calls[0][1]).body);
    expect(body).toMatchObject({ rejim: 'hujjat', kompaniya_id: 3 });
  });
  it('omborTaklif / lug‘at { ok: true } — bo‘sh ro‘yxat (qator «yangi» bo‘ladi, sahifa yiqilmaydi)', async () => {
    javob({ ok: true });
    expect(await HAQIQIY_SERVIS.nomzodlar(1, 2, 'sement')).toEqual([]);
    expect(await HAQIQIY_SERVIS.sinonimlar(1, 2)).toEqual([]);
  });
});
