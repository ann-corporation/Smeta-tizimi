import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { NuqsonRoyxatiKorinish } from './NuqsonRoyxati';
import { birlashtir, eslatmaDan, nuqsonDan } from '../../lib/nuqson/royxat';
import type { Eslatma } from '../../api/t2-nazorat';
import type { Nuqson } from '../../lib/bitim/uk-topshirish';

afterEach(cleanup);
const BUGUN = '2026-12-22';
const e = (o: Partial<Eslatma>): Eslatma => ({ id: 1, turi: 'remark', sarlavha: 'Beton sinfi', matn: null, muhimlik: 'oddiy', muddat: '2026-12-01', holat: 'ochiq', raund: 1, obyekt_id: 9, joy: '2-qavat', qator_id: null, aosr_id: null, manba: null, menga: true, kechikkan: true, qator_kod: null, qator_nom: null, foto_soni: 2, javob_matn: null, yopish_izoh: null, yaratildi: '2026-11-20', ...o });
const n: Nuqson = { id: 7, sarlavha: 'Yoriq devorda', tavsif: null, joy: 'Kv. 12', muddat: '2027-01-10', masul_tomon: 'ijrochi', masul_nom: 'UK', bildirgan_tomon: 'buyurtmachi', bildirgan_nom: 'Quruvchi', holat: 'bartaraf', izoh: null, versiya: 1, yaratildi: '2026-12-02', kechikkan: false, bitim_id: 4 };
const data = birlashtir([[eslatmaDan(e({}), 9), eslatmaDan(e({ id: 2, holat: 'yopildi', sarlavha: 'Yopiq narsa' }), 9), nuqsonDan(n, 'buyurtmachi', 9)]], [], false);
const korsat = (d = data, eks?: () => void) => render(<MemoryRouter><NuqsonRoyxatiKorinish data={d} bugun={BUGUN} obyektNom="Obyekt A" onEksport={eks} /></MemoryRouter>);

describe('NuqsonRoyxatiKorinish', () => {
  it('hisoblagichlar va qatorlar; yopilgan sukut bo‘yicha yashirin', () => {
    korsat();
    expect(screen.getByTestId('kamchilik-ochiq').textContent).toContain('2');
    expect(screen.getByTestId('kamchilik-kechikkan').textContent).toContain('1');
    expect(screen.getByTestId('kamchilik-tekshiruvda').textContent).toContain('1');
    expect(screen.getAllByTestId('kamchilik-qator')).toHaveLength(2);
    expect(screen.queryByText('Yopiq narsa')).toBeNull();
  });
  it('asl modulga bir bosishlik havola', () => {
    korsat();
    const hav = screen.getAllByRole('link').map((a) => a.getAttribute('href'));
    expect(hav).toContain('/admin/murojaatlar?id=1&yonalish=menga');
    expect(hav).toContain('/admin/bitimlar?bitim=4');
  });
  it('filtr: muddati o‘tgan; mening; manba', () => {
    korsat();
    fireEvent.click(screen.getByLabelText('Muddati o‘tgan'));
    expect(screen.getAllByTestId('kamchilik-qator')).toHaveLength(1);
    fireEvent.click(screen.getByLabelText('Muddati o‘tgan'));
    fireEvent.change(screen.getByLabelText('Manba'), { target: { value: 'nuqson' } });
    const q = screen.getAllByTestId('kamchilik-qator');
    expect(q).toHaveLength(1);
    expect(within(q[0]).getByText('Yoriq devorda')).toBeTruthy();
  });
  it('manba o‘qilmasa: ogohlantirish + qolgani; bo‘sh holat «kamchilik yo‘q» demaydi', () => {
    korsat({ ...data, yetishmaydi: [{ manba: 'nuqsonlar', sabab: 'ruxsat yo‘q' }] });
    expect(screen.getByTestId('kamchilik-yetishmaydi').textContent).toContain('ruxsat yo‘q');
    expect(screen.getAllByTestId('kamchilik-qator')).toHaveLength(2);
    cleanup();
    korsat({ royxat: [], yetishmaydi: [{ manba: 'eslatmalar', sabab: 'x' }, { manba: 'nuqsonlar', sabab: 'y' }], toliqEmas: false });
    expect(screen.getByTestId('kamchilik-bosh').textContent).toContain('Ko‘rinadigan manbalarda');
  });
  it('faqat ko‘rish: bloklovchi amal yo‘q, eksport tugmasi ochiq soni bo‘lsa ishlaydi', () => {
    let chaqirildi = 0;
    korsat(data, () => { chaqirildi++; });
    fireEvent.click(screen.getByText('Qaydnoma (.xlsx, rus tilida)'));
    expect(chaqirildi).toBe(1);
  });
});
