import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const m = vi.hoisted(() => ({ holat: vi.fn(), belgila: vi.fn(), toast: vi.fn() }));
vi.mock('../../umumiy/ui/Toast', () => ({ toast: m.toast }));
vi.mock('../../api/t2-ai-ochirgich', async (orig) => ({ ...(await orig<typeof import('../../api/t2-ai-ochirgich')>()), aiHolatOl: m.holat, aiOchirgichBelgila: m.belgila }));

import { AiOchirgichKarta } from './AiOchirgichKarta';
import { AiOchiqXabar, aiHolatKeshTozala } from '../../umumiy/ui/AiOchiqXabar';
import { aiOchirgichHolatiOqi } from '../../api/t2-ai-ochirgich';
import { sinovUlagichOrnat } from '../../umumiy/ui/tasdiq-yadro';

const holat = (o: Record<string, unknown> = {}) => ({ ok: true as const, natija: { aiOchiq: true, daraja: null, kimYoqadi: null, platformaOchirilgan: false, kompaniyaOchirilgan: false, tahrirMumkin: true,
  tafsilot: { sabab: null, kim: null, vaqt: null }, jurnal: [], ...o } });

beforeEach(() => { m.holat.mockReset(); m.belgila.mockReset(); m.toast.mockReset(); aiHolatKeshTozala(); sinovUlagichOrnat({}); });
afterEach(cleanup);

describe('api chegarasi: noto‘g‘ri shakl qabul qilinmaydi', () => {
  it('{ ok: true } faqat — null (sahifa yiqilmaydi)', () => {
    expect(aiOchirgichHolatiOqi({ ok: true })).toBeNull();
    expect(aiOchirgichHolatiOqi({ ok: true, ai_ochiq: true, jurnal: 'x' })).toBeNull();
    expect(aiOchirgichHolatiOqi(null)).toBeNull();
    expect(aiOchirgichHolatiOqi({ ok: true, ai_ochiq: true, jurnal: [{ x: 1 }, null] })?.jurnal).toEqual([]);
  });
});

describe('AiOchirgichKarta', () => {
  it('migratsiya yo‘q (holat o‘qilmadi) — hech narsa ko‘rinmaydi va ota komponent avvalgi katakchaga qaytadi', async () => {
    m.holat.mockResolvedValue({ ok: false, error: 'x' });
    const bor = vi.fn();
    const { container } = render(<AiOchirgichKarta kompaniyaId={5} onMavjud={bor} />);
    await waitFor(() => expect(bor).toHaveBeenCalledWith(false));
    expect(container.innerHTML).toBe('');
  });

  it('platforma, yoqiq: tugma «AI ni o‘chirish»; tasdiqda oqibat aytiladi, sabab majburiy; sabab bilan yuboriladi', async () => {
    m.holat.mockResolvedValue(holat());
    m.belgila.mockResolvedValue({ ok: true, natija: { ochirilgan: true } });
    let matn = ''; let sarlavha = '';
    sinovUlagichOrnat({ matn: (q) => { matn = q; return '  Provayder nosozligi  '; } });
    render(<AiOchirgichKarta kompaniyaId={null} />);
    expect(await screen.findByText('AI hamma uchun yoqilgan')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'AI ni o‘chirish' }));
    await waitFor(() => expect(m.belgila).toHaveBeenCalledTimes(1));
    expect(m.belgila).toHaveBeenCalledWith(null, true, 'Provayder nosozligi');
    expect(matn).toMatch(/hamma kompaniyalarda AI darhol to‘xtaydi/i); sarlavha = matn; expect(sarlavha).toMatch(/token sarflanmaydi/);
    expect(m.toast).toHaveBeenCalledWith('AI o‘chirildi', 'ok');
  });

  it('sababsiz (bekor qilingan) tasdiq — hech narsa yuborilmaydi', async () => {
    m.holat.mockResolvedValue(holat());
    sinovUlagichOrnat({ matn: () => null });
    render(<AiOchirgichKarta kompaniyaId={5} />);
    fireEvent.click(await screen.findByRole('button', { name: 'AI ni o‘chirish' }));
    await new Promise((r) => setTimeout(r, 20));
    expect(m.belgila).not.toHaveBeenCalled();
  });

  it('o‘chiq: kim, qachon, nega ko‘rinadi; tugma «AI ni yoqish»; tarix', async () => {
    m.holat.mockResolvedValue(holat({ aiOchiq: false, daraja: 'kompaniya', kimYoqadi: 'kompaniya_admini', kompaniyaOchirilgan: true,
      tafsilot: { sabab: 'Xarajat nazorati', kim: 'boss7', vaqt: '2026-12-22T10:00:00Z' }, jurnal: [{ vaqt: '2026-12-22T10:00:00Z', daraja: 'kompaniya', ochirilgan: true, sabab: 'Xarajat nazorati', kim: 'boss7' }] }));
    render(<AiOchirgichKarta kompaniyaId={5} />);
    expect(await screen.findByText('AI kompaniyada o‘chirilgan')).toBeTruthy();
    const t = screen.getByTestId('ai-ochirgich-tafsilot');
    expect(t.textContent).toContain('boss7'); expect(t.textContent).toContain('Xarajat nazorati');
    expect(screen.getByRole('button', { name: 'AI ni yoqish' })).toBeTruthy();
    expect(screen.getByText(/O‘zgarishlar tarixi/)).toBeTruthy();
    expect(document.body.textContent).not.toMatch(/\$|USD|\bmarja\b|\bfoyda\b/i);
  });

  it('platforma o‘chirgan bo‘lsa kompaniya kartasi buni aytadi (yoqish platformada)', async () => {
    m.holat.mockResolvedValue(holat({ aiOchiq: false, daraja: 'platforma', platformaOchirilgan: true }));
    render(<AiOchirgichKarta kompaniyaId={5} />);
    expect(await screen.findByText(/Platforma AI ni hamma uchun o‘chirgan/)).toBeTruthy();
  });

  it('admin emas: tugma yo‘q, sabab/kim ko‘rinmaydi', async () => {
    m.holat.mockResolvedValue(holat({ aiOchiq: false, daraja: 'kompaniya', kompaniyaOchirilgan: true, tahrirMumkin: false }));
    render(<AiOchirgichKarta kompaniyaId={5} />);
    expect(await screen.findByText('Faqat kompaniya administratori o‘zgartira oladi.')).toBeTruthy();
    expect(screen.queryByRole('button')).toBeNull();
    expect(screen.queryByTestId('ai-ochirgich-tafsilot')).toBeNull();
  });

  it('server rad etsa (ruxsat/sabab) — xato ko‘rsatiladi', async () => {
    m.holat.mockResolvedValue(holat());
    m.belgila.mockResolvedValue({ ok: false, error: 'Buning uchun admin, boss yoki direktor huquqi kerak', code: 'WRITE_ROLE_REQUIRED' });
    sinovUlagichOrnat({ matn: () => 'sabab bor' });
    render(<AiOchirgichKarta kompaniyaId={5} />);
    fireEvent.click(await screen.findByRole('button', { name: 'AI ni o‘chirish' }));
    await waitFor(() => expect(m.toast).toHaveBeenCalledWith('Buning uchun admin, boss yoki direktor huquqi kerak', 'danger'));
  });
});

describe('AiOchiqXabar (foydalanuvchi AI ishlatadigan joyda)', () => {
  it('yoqiq yoki noma‘lum — hech narsa ko‘rinmaydi', async () => {
    m.holat.mockResolvedValue(holat());
    const { container } = render(<AiOchiqXabar kompaniyaId={5} />);
    await waitFor(() => expect(m.holat).toHaveBeenCalled());
    expect(container.innerHTML).toBe('');
    cleanup(); aiHolatKeshTozala(); m.holat.mockResolvedValue({ ok: false, error: 'x' });
    const r2 = render(<AiOchiqXabar kompaniyaId={6} />);
    await waitFor(() => expect(m.holat).toHaveBeenCalledTimes(2));
    expect(r2.container.innerHTML).toBe('');
  });
  it('platforma o‘chirgan: oddiy xabar va kim yoqishi; kompaniya o‘chirgan: boshqa xabar; narx yo‘q', async () => {
    m.holat.mockResolvedValue(holat({ aiOchiq: false, daraja: 'platforma', platformaOchirilgan: true, tahrirMumkin: false }));
    render(<AiOchiqXabar kompaniyaId={5} />);
    expect((await screen.findByTestId('ai-ochiq-xabar')).textContent).toContain('AI vaqtincha o‘chirilgan. Uni platforma administratori yoqadi.');
    cleanup(); aiHolatKeshTozala();
    m.holat.mockResolvedValue(holat({ aiOchiq: false, daraja: 'kompaniya', kompaniyaOchirilgan: true, tahrirMumkin: false }));
    render(<AiOchiqXabar kompaniyaId={7} />);
    const x = (await screen.findByTestId('ai-ochiq-xabar')).textContent ?? '';
    expect(x).toMatch(/Kompaniya administratori AI ni o‘chirgan/); expect(x).not.toMatch(/\$|USD|narx/i);
  });
  it('holat 1 daqiqa keshlanadi (har ochilishda so‘rov yo‘q)', async () => {
    m.holat.mockResolvedValue(holat());
    const a = render(<AiOchiqXabar kompaniyaId={5} />); await waitFor(() => expect(m.holat).toHaveBeenCalledTimes(1)); a.unmount();
    render(<AiOchiqXabar kompaniyaId={5} />); await new Promise((r) => setTimeout(r, 10));
    expect(m.holat).toHaveBeenCalledTimes(1);
  });
  it('kompaniya tanlanmagan — so‘rov yo‘q', async () => {
    render(<AiOchiqXabar kompaniyaId={null} />); await new Promise((r) => setTimeout(r, 10));
    expect(m.holat).not.toHaveBeenCalled();
  });
});
