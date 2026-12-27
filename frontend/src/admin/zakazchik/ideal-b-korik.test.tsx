/** Guruh B ekranlari: qator ko'rigi (maxfiylik bilan), predpisaniya tasdiq bosqichi, chala server javobi. Sintetik ma'lumot. */
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';

const m = vi.hoisted(() => ({
  qatorIzohYoz: vi.fn(async () => ({ ok: true, natija: {} })),
  tekshiruvYoz: vi.fn(async () => ({ ok: true, natija: { id: 1, holat: 'yakunlandi', natija: 'mos_emas', predpisaniyalar: [5] } })),
  murojaatlar: vi.fn(),
}));

const taqdim = { id: 7, aloqa_id: 3, resurs: 'f2', nom: 'Ф-2 № 1', oy: '2026-11-01', summa: 100, holat: 'yuborilgan', kelgan: true, qarshi_nom: 'Qurilish A', obyekt_nom: 'Maktab', obyekt_id: 100, manba_jadval: 't2_akt', manba_id: 11, etuvchi_nom: 'Qurilish A', qabul_qiluvchi_nom: 'Buyurtmachi B', document_id: null, qaror_izoh: null, taqdim_izoh: null };
const qator = (n: number) => ({ akt_qator_id: n, qator_id: n, tartib: n, kod: `К-${n}`, nom: `Ish ${n}`, birlik: 'м3', hajm: 2, narx: 10, summa: 20, smeta_hajm: 9, oldingi_hajm: 1, qoldiq_hajm: 6,
  /* Server yubormasligi kerak bo'lgan ichki maydonlar: kelib qolsa ham ekranga chiqmasligi shart. */
  nakrutka_foiz: 'MAXFIY-NAKRUTKA', tannarx: 'MAXFIY-TANNARX', foyda: 'MAXFIY-FOYDA' });

vi.mock('../../api/t2-tomon', async (asl) => ({
  ...(await asl<typeof import('../../api/t2-tomon')>()),
  taqdimTafsilotOl: vi.fn(async () => ({ ok: true, natija: { taqdim: { ...taqdim, ichki_izoh: 'MAXFIY-ICHKI' }, qatorlar: [qator(1), qator(2)], qator_jami: 2, qisqartirilgan: false, butunlik_ok: true, hodisalar: [] } })),
  qatorIzohlariOl: vi.fn(async () => ({ ok: true, natija: { izohlar: [{ id: 1, manba_id: 2, matn: '[Hajm] ortiqcha', holat: 'faol', ichki: false, ota_izoh_id: null, kompaniya_nom: 'B', yaratildi: '2026-11-03', versiya: 1 }] } })),
  qatorIzohYoz: m.qatorIzohYoz,
  zakazchikObyektlarOl: vi.fn(async () => ({ ok: true, natija: [{ aloqa_id: 3, obyekt_id: 100, obyekt_nom: 'Maktab', qarshi_nom: 'Qurilish A' }] })),
  murojaatlarOl: m.murojaatlar,
}));
vi.mock('../../api/t2-hujjat-yoli', async (asl) => ({ ...(await asl<typeof import('../../api/t2-hujjat-yoli')>()), hujjatYoliOl: vi.fn(async () => null) }));
vi.mock('../nazorat/KorikPanellari', () => ({ AosrDalillari: () => null, F2Tekshiruvi: () => null }));
vi.mock('./AosrQamrov', () => ({ AosrQamrovPaneli: () => null }));
vi.mock('../../api/t2-nazorat', async (asl) => ({ ...(await asl<typeof import('../../api/t2-nazorat')>()), tekshiruvYoz: m.tekshiruvYoz }));
vi.mock('../../umumiy/kontekst/KompaniyaKontekst', () => ({ useKompaniya: () => ({ joriy: { id: 5, nom: 'Nazorat X' } }) }));
vi.mock('../nazorat/FotoYuklash', () => ({ FotoYuklash: ({ onOzgardi }: { onOzgardi: (ids: number[]) => void }) => <button type="button" onClick={() => onOzgardi([1])}>foto-qosh</button> }));

import { Tafsilot } from './TaqdimlarInbox';
import TekshiruvForma from '../nazorat/TekshiruvForma';
import { KechikkanPredpisaniyalar } from '../nazorat/KechikkanPredpisaniyalar';

afterEach(() => { cleanup(); localStorage.clear(); vi.clearAllMocks(); });

describe('buyurtmachi qator ko‘rigi', () => {
  it('bahsli / e’tirozsiz soni, smeta ustunlari; ichki va ustama maydonlari chiqmaydi', async () => {
    const { container } = render(<MemoryRouter><Tafsilot kompaniyaId={5} id={7} yangila={() => {}} /></MemoryRouter>);
    await waitFor(() => expect(screen.getByTestId('qabul-bahsli').textContent).toContain('1'));
    expect(screen.getByTestId('qabul-toza').textContent).toContain('1');
    expect(screen.getByRole('columnheader', { name: 'Qoldiq' })).toBeTruthy();
    expect(container.textContent).not.toContain('MAXFIY');
    fireEvent.click(screen.getByRole('button', { name: 'Faqat e’tirozlilar' }));
    expect(screen.queryByText('Ish 1')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Qaror izohini tayyorlash' }));
    expect((screen.getByPlaceholderText(/Izoh yozing/) as HTMLTextAreaElement).value).toContain('№2 Ish 2');
  });

  it('e’tirozda tanlangan sabab matnga yoziladi', async () => {
    render(<MemoryRouter><Tafsilot kompaniyaId={5} id={7} yangila={() => {}} /></MemoryRouter>);
    await screen.findByText('Ish 1');
    /* Qator izohlari alohida yuklanadi: 2-qator tugmasi «Izoh: 1» bo'lgach, «Izoh» nomli tugma bitta qoladi. */
    await screen.findByRole('button', { name: 'Izoh: 1' });
    fireEvent.click(screen.getByRole('button', { name: 'Izoh' }));
    fireEvent.change(screen.getByPlaceholderText('Shu qator bo‘yicha izoh yozing'), { target: { value: 'kam bajarilgan' } });
    const yubor = screen.getByRole('button', { name: 'Yuborish' }) as HTMLButtonElement;
    fireEvent.click(screen.getByRole('button', { name: 'Sifat' }));
    fireEvent.click(yubor);
    await waitFor(() => expect(m.qatorIzohYoz).toHaveBeenCalledWith(5, expect.objectContaining({ aktQatorId: 1, matn: '[Sifat] kam bajarilgan' })));
  });
});

describe('predpisaniya: qoralama -> tasdiq -> yuborildi', () => {
  it('birinchi bosishda yozilmaydi, tasdiqdan keyin yakunlanadi', async () => {
    render(<MemoryRouter initialEntries={['/admin/nazorat/tekshiruv?aloqa=3&obyekt=100']}><TekshiruvForma /></MemoryRouter>);
    await screen.findByRole('option', { name: /Maktab/ });
    fireEvent.click(screen.getAllByRole('button', { name: 'Mos emas' })[0]);
    fireEvent.change(screen.getByPlaceholderText(/Nima noto‘g‘ri/), { target: { value: 'qatlam kam' } });
    fireEvent.click(screen.getByText('foto-qosh'));
    fireEvent.click(screen.getByRole('button', { name: 'Yakunlash va predpisaniya berish' }));
    expect(screen.getByTestId('pred-tasdiq').textContent).toContain('qatlam kam');
    expect(screen.getByTestId('predpisaniya-blank')).toBeTruthy();
    expect(m.tekshiruvYoz).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Tasdiqlab yuborish' }));
    await waitFor(() => expect(m.tekshiruvYoz).toHaveBeenCalledWith(5, expect.objectContaining({ yakunla: true })));
  });
});

describe('muddati o‘tganlar', () => {
  it('server {ok:true} (ro‘yxatsiz) - xato, bo‘sh ro‘yxat emas', async () => {
    m.murojaatlar.mockResolvedValue({ ok: true });
    render(<MemoryRouter><KechikkanPredpisaniyalar kompaniyaId={5} /></MemoryRouter>);
    expect(await screen.findByText(/Server javobi noto‘g‘ri/)).toBeTruthy();
    expect(screen.queryByTestId('kechikkan-pred')).toBeNull();
  });
  it('faqat kechikkan predpisaniyalar', async () => {
    const x = (id: number, turi: string, kechikkan: boolean) => ({ id, turi, kechikkan, sarlavha: `M${id}`, muddat: '2026-11-01', holat: 'ochiq', obyekt_nom: 'Maktab', qarshi_nom: 'Qurilish A' });
    m.murojaatlar.mockResolvedValue({ ok: true, natija: [x(1, 'predpisaniya', true), x(2, 'remark', true), x(3, 'predpisaniya', false)] });
    render(<MemoryRouter><KechikkanPredpisaniyalar kompaniyaId={5} /></MemoryRouter>);
    expect((await screen.findByTestId('kechikkan-pred')).querySelectorAll('li')).toHaveLength(1);
  });
});
