import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const yoz = vi.hoisted(() => vi.fn());
vi.mock('../../../api/t2-boshqaruv', () => ({ boshqaruvYoz: yoz }));
vi.mock('../../../umumiy/ui/Toast', () => ({ toast: vi.fn() }));
import { TarifTahrir } from './TarifTahrir';
import type { BObunaReja, BObunaYukNarx } from '../../../api/t2-boshqaruv';

// Sintetik qiymatlar
const reja = (x: Partial<BObunaReja>): BObunaReja => ({ kod: 'a1', nom: 'A', daraja: 'shaxsiy', tavsif: null, oylik_som: null, yillik_som: null, narx_belgilandi: true,
  oylik_usd: 7, yillik_usd: 70, limit_asos_usd: null, limit_5soat: 10, limit_hafta: 30, imkoniyatlar: ['bir'], tartib: 1, faol: true, ...x });
const yuk: BObunaYukNarx[] = [{ reja_kod: 'k1', ulchov: 'azo', kvota: 2, qadam: 1, qadam_usd: 3 }];
const yangila = vi.fn();
const chiz = () => render(<TarifTahrir rejalar={[reja({}), reja({ kod: 'k1', nom: 'K', daraja: 'kompaniya' })]} yuk={yuk} limitlar={[]} yangila={yangila} />);
const och = (nom: string) => fireEvent.click(screen.getByRole('button', { name: `Tahrirlash: ${nom}` }));
const kirit = (nom: string, v: string) => fireEvent.change(screen.getByLabelText(nom), { target: { value: v } });

describe('TarifTahrir', () => {
  beforeEach(() => { yoz.mockReset(); yangila.mockReset(); yoz.mockResolvedValue({ ok: true, xabar: 'Saqlandi' }); });
  afterEach(cleanup);

  it('limitni o‘zgartirib saqlash: barcha parametr bitta amalda ketadi, ro‘yxat yangilanadi', async () => {
    chiz(); och('A');
    expect(screen.queryByTestId('tarif-yuk')).toBeNull();   // shaxsiy tarifda yuklama yo‘q
    kirit('5 soatlik limit (token)', '500'); kirit('Haftalik limit (token)', '2 000');
    fireEvent.click(screen.getByRole('button', { name: 'Saqlash' }));
    await waitFor(() => expect(yangila).toHaveBeenCalledTimes(1));
    expect(yoz).toHaveBeenCalledWith('obuna_tarif_saqla', expect.objectContaining({ kod: 'a1', yangi: false, nom: 'A', oylik_usd: 7, yillik_usd: 70, limit_5soat: 500, limit_hafta: 2000,
      imkoniyatlar: ['bir'], narx_belgilandi: true, faol: true, yuk: [] }));
    expect(screen.queryByTestId('tarif-forma')).toBeNull();
  });

  it('noto‘g‘ri qiymat serverga ketmaydi', () => {
    chiz(); och('A');
    for (const [a, b] of [['-5', '30'], ['abc', '30'], ['50', '30']]) {
      kirit('5 soatlik limit (token)', a); kirit('Haftalik limit (token)', b);
      fireEvent.click(screen.getByRole('button', { name: 'Saqlash' }));
      expect(screen.getByRole('alert')).toBeTruthy();
    }
    expect(yoz).not.toHaveBeenCalled();
  });

  it('kompaniya tarifi: to‘liq yuklama qatori ketadi, bo‘shi ketmaydi, yarimi xato', async () => {
    chiz(); och('K');
    const f = within(screen.getByTestId('tarif-yuk'));
    fireEvent.change(f.getByLabelText('Obyektlar: Narxga kiradi'), { target: { value: '9' } });
    fireEvent.click(screen.getByRole('button', { name: 'Saqlash' }));
    expect(screen.getByRole('alert')).toBeTruthy(); expect(yoz).not.toHaveBeenCalled();
    fireEvent.change(f.getByLabelText('Obyektlar: Narxga kiradi'), { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: 'Saqlash' }));
    await waitFor(() => expect(yoz).toHaveBeenCalledTimes(1));
    expect(yoz.mock.calls[0][1].yuk).toEqual([{ ulchov: 'azo', kvota: 2, qadam: 1, qadam_usd: 3 }]);
  });

  it('server rad etsa: forma va yozilgan qiymat saqlanib qoladi, sabab ko‘rinadi', async () => {
    yoz.mockResolvedValue({ ok: false, xabar: 'Bu kodli tarif bor.' });
    chiz(); fireEvent.click(screen.getByRole('button', { name: 'Yangi tarif' }));
    kirit('Tarif kodi', 'yangi_t'); kirit('Tarif nomi', 'Yangi');
    fireEvent.click(screen.getByRole('button', { name: 'Saqlash' }));
    await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('Bu kodli tarif bor.'));
    expect((screen.getByLabelText('Tarif nomi') as HTMLInputElement).value).toBe('Yangi');
    expect(yoz).toHaveBeenCalledWith('obuna_tarif_saqla', expect.objectContaining({ yangi: true, kod: 'yangi_t', daraja: 'shaxsiy' }));
  });
});
