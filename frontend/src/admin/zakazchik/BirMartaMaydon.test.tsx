import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useCallback, useState } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { Kontekst } from '../../lib/hujjat-aylanish/bir-marta';
import type { ShablonTuri } from '../../lib/hujjat-aylanish/toliqlik';

const yuk = vi.hoisted(() => ({ yukla: vi.fn(), obyektlar: vi.fn(), tozala: vi.fn() }));
vi.mock('../../lib/hujjat-aylanish/bir-marta-yuklash', () => ({ birMartaYukla: yuk.yukla, birMartaObyektlar: yuk.obyektlar, birMartaTozala: yuk.tozala }));
vi.mock('../../umumiy/kontekst/PTOWorkspaceContext', () => ({ useGlobalObyektId: () => [null, vi.fn()] }));

const { BirMartaMaydon, BirMartaQoshimcha, BirMartaYuqori, useBirMarta } = await import('./BirMartaMaydon');

const TOLIQ: Kontekst = {
  obyektId: 5, obyektNom: 'Maktab №5', bugun: '2026-12-22', kompaniyaNom: 'ООО Мой',
  imzo: { zakazchik: { matn: 'ООО Заказчик, Директор, Иванов И.И.', manba: 'registr' }, pudratchi: { matn: 'ООО Мой', manba: 'profil' }, texnadzor: { matn: 'ООО Надзор', manba: 'shartnoma' }, loyihachi: { matn: 'ООО Проект', manba: 'registr' } },
  shartnoma: { raqam: '12', sana: '2026-03-05' }, laboratoriyalar: ['Лаб-1'], komissiya: ['Иванов И.И., Директор, ООО Заказчик'],
  tuzuvchi: { matn: 'Директор, Петров П.П.', manba: 'profil' }, tekshiruvchi: { matn: 'Сидорова С.С.', manba: 'profil' }, xatolar: [],
};
const QISMAN: Kontekst = { obyektId: 5, obyektNom: 'Maktab №5', bugun: '2026-12-22', kompaniyaNom: 'ООО Мой', xatolar: [] };

const FORMA: Record<string, string[]> = { yakuniy_qabul: ['zakazchik', 'texnadzor', 'loyihachi', 'ekspluatatsiya', 'shartnoma', 'ishBoshlanishi', 'ishTugashi', 'loyiha', 'komissiya'] };

function Harness({ tur = 'yakuniy_qabul' }: { tur?: ShablonTuri }) {
  const [q, setQ] = useState<Record<string, string>>({});
  const ol = useCallback((k: string, v: string) => setQ((x) => ({ ...x, [k]: v })), []);
  const pf = useBirMarta({ kompaniyaId: 1, kompaniyaNom: 'ООО Мой', tur, ozRol: 'pudratchi', faol: true, q, ol });
  const forma = ['obyekt', 'sana', 'raqam', ...FORMA[tur]];
  return (
    <MemoryRouter>
      <BirMartaYuqori pf={pf} />
      <BirMartaMaydon pf={pf} k="sana" /><BirMartaMaydon pf={pf} k="obyekt" /><BirMartaMaydon pf={pf} k="raqam" />
      {FORMA[tur].map((k) => <BirMartaMaydon key={k} pf={pf} k={k} />)}
      <BirMartaQoshimcha pf={pf} forma={forma} />
      <button type="button" onClick={pf.saqla}>saqla</button>
      <output data-testid="q">{JSON.stringify(q)}</output>
    </MemoryRouter>
  );
}
const tanla = async () => { await screen.findByRole('option', { name: 'Maktab №5' }); fireEvent.change(screen.getByRole('combobox'), { target: { value: '5' } }); };

beforeEach(() => { cleanup(); localStorage.clear(); yuk.yukla.mockReset(); yuk.obyektlar.mockReset(); yuk.tozala.mockReset(); yuk.obyektlar.mockResolvedValue([{ id: 5, nom: 'Maktab №5' }]); });

describe('BirMarta ko‘rinishi', () => {
  it('to‘liq ma’lumot: maydonlar qiymat + manba bilan, yetishmaydi bloki yo‘q; bitta tugma bilan o‘zgartirish va avtomatikka qaytish', async () => {
    yuk.yukla.mockResolvedValue(TOLIQ);
    render(<Harness />); await tanla();
    await waitFor(() => expect(screen.getByTestId('bm-qiymat-obyekt').textContent).toBe('Maktab №5'));
    expect(screen.getByTestId('bm-manba-obyekt').textContent).toContain('obyekt ma’lumotidan');
    expect(screen.getByTestId('bm-qiymat-zakazchik').textContent).toBe('ООО Заказчик, Директор, Иванов И.И.');
    expect(screen.getByTestId('bm-manba-zakazchik').textContent).toContain('imzochilar reestridan');
    expect(screen.getByTestId('bm-qiymat-shartnoma').textContent).toBe('№ 12 от 05.03.2026');
    expect(screen.getByTestId('bm-manba-shartnoma').textContent).toContain('shartnomadan');
    expect(screen.getByTestId('bm-qiymat-sana').textContent).toBe('22.12.2026');
    expect(screen.queryByTestId('bm-yetishmaydi')).toBeNull();
    // tizimdan tushadigan, shaklda inputi yo'q maydonlar (imzolovchilar) alohida blokda
    expect(screen.getByTestId('bir-marta-qoshimcha')).toBeTruthy();
    // O'zgartirish → kiritish; qo'lda yozilsa manba «qo'lda», avtomatikka qaytarish mumkin
    fireEvent.click(screen.getByRole('button', { name: /O‘zgartirish: Obyekt/ }));
    const inp = screen.getByTestId('bm-maydon-obyekt').querySelector('input')!; fireEvent.change(inp, { target: { value: 'Boshqa nom' } });
    expect(screen.getByTestId('bm-manba-obyekt').textContent).toContain('qo‘lda kiritilgan');
    fireEvent.click(screen.getByRole('button', { name: /Avtomatik qiymatni qaytarish/ }));
    await waitFor(() => expect(screen.getByTestId('bm-qiymat-obyekt').textContent).toBe('Maktab №5'));
  });

  it('qisman ma’lumot: yetishmaganlar tepada bir marta, doimiy joyga havola bilan; qo‘lda yozilgan qiymat to‘ldirishdan keyin ro‘yxatdan chiqadi', async () => {
    yuk.yukla.mockResolvedValue(QISMAN);
    render(<Harness />); await tanla();
    const blok = await screen.findByTestId('bm-yetishmaydi');
    expect(blok.querySelectorAll('[data-testid^="bm-yet-"]').length).toBeGreaterThan(0);
    const href = (k: string) => screen.getByTestId(`bm-yet-${k}`).querySelector('a')?.getAttribute('href');
    expect(href('texnadzor')).toBe('/admin/obyektlar');
    expect(href('shartnoma')).toBe('/admin/shartnoma-liniya');
    expect(screen.queryByTestId('bm-yet-ekspluatatsiya')).toBeNull(); // doimiy joyi yo'q — faqat shu yerda va xotirada
    expect(screen.getByTestId('bm-qiymat-pudratchi').textContent).toBe('ООО Мой');
    expect(screen.getByTestId('bm-manba-pudratchi').textContent).toContain('kompaniya ma’lumotidan');
  });

  it('manbasi yo‘q maydon bir marta yoziladi va shu obyekt uchun eslab qolinadi (keyingi hujjatda o‘zi chiqadi)', async () => {
    yuk.yukla.mockResolvedValue(QISMAN);
    const { unmount } = render(<Harness />); await tanla();
    const maydon = (await screen.findByTestId('bm-maydon-ekspluatatsiya')).querySelector('input') as HTMLInputElement;
    fireEvent.change(maydon, { target: { value: 'Maktab boshqarmasi' } });
    fireEvent.click(screen.getByText('saqla'));
    expect(JSON.parse(localStorage.getItem('bir-marta-xotira:1:5') ?? '{}')).toEqual({ ekspluatatsiya: 'Maktab boshqarmasi' });
    unmount();
    render(<Harness />); await tanla();
    await waitFor(() => expect(screen.getByTestId('bm-qiymat-ekspluatatsiya').textContent).toBe('Maktab boshqarmasi'));
    expect(screen.getByTestId('bm-manba-ekspluatatsiya').textContent).toContain('oldin kiritilgan');
  });

  it('manbalar o‘qilmadi ({ok:true}-only): sahifa yiqilmaydi, maydonlar bo‘sh, «Qayta o‘qish» bor', async () => {
    yuk.yukla.mockResolvedValue({ obyektId: 5, obyektNom: null, bugun: '2026-12-22', kompaniyaNom: 'ООО Мой', imzo: {}, komissiya: [], xatolar: ['imzochilar reestri: server javobida ro‘yxat yo‘q'] });
    render(<Harness />); await tanla();
    const xabar = await screen.findByTestId('bm-xato');
    fireEvent.click(xabar.querySelector('button')!);
    expect(yuk.tozala).toHaveBeenCalled();
    expect(screen.getByTestId('bm-yetishmaydi')).toBeTruthy();
  });

  it('obyekt tanlanmagan — tizim ma’lumoti so‘ralmaydi, tushuntirish bor', async () => {
    yuk.yukla.mockResolvedValue({ obyektId: null, bugun: '2026-12-22', kompaniyaNom: 'ООО Мой', xatolar: [] });
    render(<Harness />);
    expect(await screen.findByTestId('bm-obyekt-yoq')).toBeTruthy();
    expect(screen.queryByTestId('bm-yetishmaydi')).toBeNull();
  });
});
