import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const a = vi.hoisted(() => ({ dv: vi.fn(), kut: vi.fn(), kuz: vi.fn(), kun: vi.fn(), yop: vi.fn(), qoralama: vi.fn(), qaror: vi.fn(), oqi: vi.fn() }));
vi.mock('../../api/t2-darvoza', async (o) => ({ ...(await o<typeof import('../../api/t2-darvoza')>()), darvozaOl: a.dv, kunXabarlariOl: a.kun, kunXabarYop: a.yop }));
vi.mock('../../api/t2-kutilmoqda', () => ({ kutilmoqdaOl: a.kut }));
vi.mock('../../api/t2-quruvchi', () => ({ kuzatuvManbaOl: a.kuz }));
vi.mock('../../api/t2-usta', () => ({ sbUstaQaror: a.qaror, sbUstaQoralamalarOl: a.qoralama, ustaXatoMatni: () => 'xato' }));
vi.mock('../../api/t2-naryad', () => ({ naryadlarOl: async () => [], naryadOl: async () => null }));
vi.mock('../../api/t2-men', () => ({ kompaniyaAzolariOl: async () => [] }));
vi.mock('../../api/supabase', async (o) => ({ ...(await o<typeof import('../../api/supabase')>()), sbOqi: a.oqi }));
vi.mock('../../umumiy/ui/Toast', () => ({ toast: vi.fn() }));
import { ProrabAvval } from './ProrabAvval';

const B = '2026-12-29';
const karta = (o: Record<string, unknown>) => ({ tur: 'tasdiq', manba_jadval: 't2_erp_taminot', manba_id: 1, obyekt_id: 21, sarlavha: 'Sement', kimdan: null, muddat: null, holat: 'yuborildi', amallar: ['ochish'], summa: 777000, yaratilgan: B, kechikkan: false, oqilmagan: false, bildirishnoma_idlar: [], ...o });
const remark = (kalit: string, muddat: string | null, q: Record<string, unknown> = {}) => ({ kalit, manba: 'remark', sarlavha: 'R ' + kalit, joy: null, qatorMatn: null, muddat, holat: 'ochiq', menga: true, havola: '/admin/nazorat', ...q });
beforeEach(() => {
  Object.values(a).forEach((f) => f.mockReset());
  a.dv.mockResolvedValue({ ok: true, natija: { t: 'obyekt', holat: { kutilayotgan: [], ichkarida: [] } } });
  a.kut.mockResolvedValue({ ok: true, natija: { qatorlar: [], jami: 0, oqilmagan: 0 } });
  a.kuz.mockResolvedValue({ kamchilik: { ok: true, royxat: [], yetishmaydi: [], toliqEmas: false }, hse: { ok: false, sabab: 'x' } });
  a.kun.mockResolvedValue({ ok: true, natija: [] }); a.yop.mockResolvedValue({ ok: true, natija: {} });
  a.qoralama.mockResolvedValue({ ok: true, qatorlar: [] }); a.oqi.mockResolvedValue({ ok: true, qatorlar: [] });
});
afterEach(cleanup);
const och = (q: Partial<{ faktYoza: boolean; tabelYoza: boolean }> = {}) => render(<MemoryRouter><ProrabAvval kompaniyaId={8} obyektId={21} bugun={B} ishlar={[{ qator_id: 5, nom: 'Beton quyish', birlik: 'м3' }]} faktYoza tabelYoza yangilik={0} onFakt={() => {}} {...q} /></MemoryRouter>);

describe('prorab: «Sizni kutmoqda»', () => {
  it('hech narsa kutmasa — ochiq aytadi', async () => { och(); expect(await screen.findByText('Kutayotgan ish yo‘q.')).toBeTruthy(); });
  it('usta hajmi shu yerda tasdiqlanadi; ro‘yxatda yo‘q ish nomi serverdan olinadi', async () => {
    const x = { kompaniya_id: 8, obyekt_id: 21, sana: B, hajm: 3, izoh: null, foto_hujjat_id: null, yozgan_actor_id: 9, holat: 'qoralama', qaror_izoh: null, created_at: '' };
    a.qoralama.mockResolvedValue({ ok: true, qatorlar: [{ ...x, id: 1, qator_id: 5 }, { ...x, id: 2, qator_id: 6 }] });
    a.oqi.mockResolvedValue({ ok: true, qatorlar: [{ qator_id: 6, nom: 'Devor terish', birlik: 'м2' }] }); a.qaror.mockResolvedValue({ ok: true });
    och();
    expect(await screen.findByText('Beton quyish')).toBeTruthy(); expect(await screen.findByText('Devor terish')).toBeTruthy();
    expect(a.oqi.mock.calls[0][0].filtr).toBe('obyekt_id=eq.21&qator_id=in.(6)');
    expect(screen.getByTestId('usta-tasdiq-kutilmoqda').querySelector('details')!.open).toBe(true);
    fireEvent.click(screen.getAllByRole('button', { name: 'Tasdiqlash' })[0]);
    await waitFor(() => expect(a.qaror).toHaveBeenCalledWith(expect.objectContaining({ idlar: [1], qaror: 'tasdiqlangan' })));
  });
  it('yo‘ldagi va obyektdagi mashina, material kartasi; summa CHIQMAYDI, usta hajmi kartasi takrorlanmaydi', async () => {
    a.dv.mockResolvedValue({ ok: true, natija: { t: 'obyekt', holat: { kutilayotgan: [{ manbaTur: 'yuk', manbaId: 1, tur: 'mashina', nom: 'Armatura', qayerdan: 'Sinov zavod', raqam: '01A', yolda: true, sana: null, keldiSoni: 0 },
      { manbaTur: 'yuk', manbaId: 2, tur: 'mashina', nom: 'Keyingi hafta', qayerdan: null, raqam: null, yolda: false, sana: '2027-01-05', keldiSoni: 0 }], ichkarida: [{ operationId: 'x', tur: 'mashina_kirdi', raqam: '02B', ism: null, matn: 'Beton', vaqt: B }] } } });
    a.kut.mockResolvedValue({ ok: true, natija: { qatorlar: [karta({ navbat: { ish: 'usta_hajm', soni: 2 }, sarlavha: 'Usta' }), karta({ manba_id: 3, navbat: { ish: 'material_qabul' }, kechikkan: true })], jami: 2, oqilmagan: 0 } });
    och();
    expect((await screen.findByTestId('avval-yolda')).textContent).toContain('Armatura');
    expect(screen.getByTestId('avval-darvozada').textContent).toContain('02B');
    expect(screen.getAllByTestId('avval-karta')).toHaveLength(1);
    expect(screen.getByTestId('prorab-avval').textContent).not.toMatch(/777|Keyingi hafta/);
    expect(screen.getByTestId('avval-soni').textContent).toBe('3');
  });
  it('remark: muddati o‘tgani va 7 kun ichidagisi, boshqa tomonniki va uzoq muddatlisi yo‘q', async () => {
    a.kuz.mockResolvedValue({ kamchilik: { ok: true, yetishmaydi: [], toliqEmas: false, royxat: [remark('a', '2026-12-20'), remark('b', '2027-01-02'), remark('c', '2027-03-01'), remark('d', '2026-12-20', { menga: false })] }, hse: { ok: false, sabab: 'x' } });
    och();
    await waitFor(() => expect(screen.getAllByTestId('avval-remark').map((x) => /R \w/.exec(x.textContent!)![0])).toEqual(['R a', 'R b']));
  });
  it('ishchining «kunim noto‘g‘ri»si: tabel aynan o‘sha kunda ochiladi, javob beriladi; huquqsizga so‘ralmaydi', async () => {
    a.kun.mockResolvedValue({ ok: true, natija: [{ id: 4, kadrId: 3, ism: 'Sinov Ishchi', sana: '2026-12-27', matn: 'Men ishlaganman', soat: null, belgi: null }] });
    och();
    const r = await screen.findByTestId('avval-kun');
    expect(within(r).getByRole('link', { name: 'Tabel' }).getAttribute('href')).toBe('/admin/maydon?tab=brigada&obyekt=21&kun=2026-12-27');
    fireEvent.click(within(r).getByRole('button', { name: 'Tuzatdim' }));
    await waitFor(() => expect(a.yop).toHaveBeenCalledWith(8, 4, 'tuzatildi', null));
    cleanup(); a.kun.mockClear(); och({ tabelYoza: false }); await screen.findByText('Kutayotgan ish yo‘q.');
    expect(a.kun).not.toHaveBeenCalled();
  });
  it('o‘qilmagan manba nomi bilan aytiladi, «kutayotgan ish yo‘q» deyilmaydi; server hali yangilanmagani xato emas', async () => {
    a.kut.mockResolvedValue({ ok: false, error: 'x' }); a.kun.mockResolvedValue({ ok: false, code: 'SERVER_YANGILANMAGAN' });
    och();
    const x = await screen.findByRole('alert');
    expect(x.textContent).toContain('Kutilayotgan ishlar'); expect(x.textContent).not.toContain('Ishchilar xabari');
    expect(screen.queryByText('Kutayotgan ish yo‘q.')).toBeNull();
  });
});
