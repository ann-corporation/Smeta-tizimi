import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const m = vi.hoisted(() => ({ toast: vi.fn(), oqish: [] as unknown[], yozish: [] as unknown[], post: [] as Array<Record<string, unknown>> }));
vi.mock('../../umumiy/ui/Toast', () => ({ toast: m.toast }));
import { ShartnomaMuddat } from './ShartnomaMuddat';

const OL = { ok: true, shartnoma_id: 7, boshlanish: '2026-03-01', tugash: '2027-06-30', qolgan_kun: 119, yoza_oladi: true };
const navbat = (q: unknown[]) => (q.length > 1 ? q.shift() : q[0]);
beforeEach(() => {
  m.toast.mockReset(); m.oqish = [OL]; m.yozish = [{ ok: true, tugash: '2027-09-01', boshlanish: '2026-03-01', qolgan_kun: 182 }]; m.post = [];
  vi.stubGlobal('fetch', vi.fn(async (_u: string, init?: RequestInit) => {
    if (init?.method !== 'POST') return new Response(JSON.stringify(navbat(m.oqish)), { status: 200 });
    m.post.push(JSON.parse(String(init.body)));
    const j = navbat(m.yozish);
    if (j === 'tarmoq') throw new Error('uzildi');
    return new Response(JSON.stringify(j), { status: 200 });
  }));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

const chiz = () => render(<ShartnomaMuddat kompaniyaId={5} shartnomaId={7} />);
const tahrir = async (sana: string, asos?: string) => {
  fireEvent.click(await screen.findByRole('button', { name: /Muddatni (o‘zgartirish|kiritish)/ }));
  fireEvent.change(screen.getByLabelText('Tugash sanasi'), { target: { value: sana } });
  if (asos != null) fireEvent.change(screen.getByLabelText('O‘zgarish asosi'), { target: { value: asos } });
};
const saqla = () => fireEvent.click(screen.getByRole('button', { name: 'Saqlash' }));

describe('Shartnoma muddati', () => {
  it('sana va qolgan kun; o‘zgartirish asos bilan yuboriladi, javobdagi sana ko‘rinadi', async () => {
    chiz();
    expect(await screen.findByText('30.06.2027')).toBeTruthy(); expect(screen.getByText('119 kun qoldi')).toBeTruthy();
    await tahrir('2027-09-01', ' DS № 2 '); saqla();
    expect(await screen.findByText('01.09.2027')).toBeTruthy(); expect(screen.getByText('182 kun qoldi')).toBeTruthy();
    expect(m.post[0]).toMatchObject({ amal: 'shartnoma_muddat_yoz', kompaniya_id: 5, shartnoma_id: 7, eski: '2027-06-30', yangi: '2027-09-01', asos: 'DS № 2' });
    expect(m.post[0].operation_id).toMatch(/^[0-9a-f-]{36}$/);
  });

  it('birinchi kiritish: «kiritilmagan» (0 emas), asos so‘ralmaydi', async () => {
    m.oqish = [{ ...OL, tugash: null, qolgan_kun: null }];
    chiz();
    expect(await screen.findByText('Tugash sanasi kiritilmagan')).toBeTruthy(); expect(screen.queryByText(/kun qoldi/)).toBeNull();
    await tahrir('2027-09-01');
    expect(screen.queryByLabelText('O‘zgarish asosi')).toBeNull();
    saqla(); await waitFor(() => expect(m.post[0]).toMatchObject({ eski: null, yangi: '2027-09-01', asos: null }));
  });

  it('muddati o‘tgan — qizil; yozish huquqi yo‘q — tahrir tugmasi yo‘q', async () => {
    m.oqish = [{ ...OL, qolgan_kun: -5, yoza_oladi: false }];
    chiz();
    expect((await screen.findByText('Muddatdan 5 kun o‘tgan')).className).toContain('fz-chip--danger');
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('asossiz yoki shartnomadan oldingi sana serverga yuborilmaydi', async () => {
    chiz(); await tahrir('2027-09-01'); saqla();
    expect(screen.getByRole('alert').textContent).toContain('nima asosida');
    fireEvent.change(screen.getByLabelText('O‘zgarish asosi'), { target: { value: 'DS № 2' } });
    fireEvent.change(screen.getByLabelText('Tugash sanasi'), { target: { value: '2026-02-01' } }); saqla();
    expect(screen.getByRole('alert').textContent).toContain('shartnoma sanasidan oldin'); expect(m.post).toHaveLength(0);
  });

  it.each([['SANA_NOTOGRI', 'shartnoma sanasidan oldin'], ['ASOS_KERAK', 'nima asosida']])('server %s — tushunarli matn, forma ochiq qoladi', async (code, matn) => {
    m.yozish = [{ ok: false, code, error: 'xom' }];
    chiz(); await tahrir('2027-09-01', 'DS № 2'); saqla();
    expect((await screen.findByRole('alert')).textContent).toContain(matn);
    expect((screen.getByLabelText('Tugash sanasi') as HTMLInputElement).value).toBe('2027-09-01');
  });

  it('ESKIRGAN: yangi sana o‘qiladi va qayta saqlash shu sanaga nisbatan, yangi operation_id bilan ketadi', async () => {
    m.oqish = [OL, { ...OL, tugash: '2027-07-15', qolgan_kun: 134 }];
    m.yozish = [{ ok: false, code: 'ESKIRGAN', error: 'xom', tugash: '2027-07-15' }, { ok: true, tugash: '2027-09-01', boshlanish: '2026-03-01', qolgan_kun: 182 }];
    chiz(); await tahrir('2027-09-01', 'DS № 2'); saqla();
    expect((await screen.findByRole('alert')).textContent).toContain('boshqa odam o‘zgartirgan');
    expect(await screen.findByText('15.07.2027')).toBeTruthy();
    saqla(); await screen.findByText('01.09.2027');
    expect(m.post[1].eski).toBe('2027-07-15'); expect(m.post[1].operation_id).not.toBe(m.post[0].operation_id);
  });

  it('tarmoq uzilsa qayta bosish o‘sha operation_id bilan (ikki marta yozilmaydi); qiymat o‘zgarsa — yangi', async () => {
    m.yozish = ['tarmoq'];
    chiz(); await tahrir('2027-09-01', 'DS № 2'); saqla();
    await screen.findByRole('alert'); saqla();
    await waitFor(() => expect(m.post).toHaveLength(2)); expect(m.post[1].operation_id).toBe(m.post[0].operation_id);
    await waitFor(() => expect((screen.getByRole('button', { name: 'Saqlash' }) as HTMLButtonElement).disabled).toBe(false));
    fireEvent.change(screen.getByLabelText('Tugash sanasi'), { target: { value: '2027-10-01' } }); saqla();
    await waitFor(() => expect(m.post).toHaveLength(3)); expect(m.post[2].operation_id).not.toBe(m.post[0].operation_id);
  });

  it('FUNKSIYA_YOQ yoki ruxsat yo‘q — blok yo‘q; boshqa xato va buzuq javob — sababi va qayta urinish', async () => {
    for (const code of ['FUNKSIYA_YOQ', 'SHARTNOMA_MUDDAT_RUXSAT']) {
      m.oqish = [{ ok: false, code }];
      const { container } = chiz(); await waitFor(() => expect(fetch).toHaveBeenCalled()); await Promise.resolve();
      expect(container.innerHTML).toBe(''); cleanup();
    }
    for (const j of [{ ok: false, error: 'Server xatosi' }, { ok: true }]) {
      m.oqish = [j]; chiz();
      expect(await screen.findByRole('button', { name: 'Qayta urinish' })).toBeTruthy(); expect(screen.queryByText('Tugash sanasi kiritilmagan')).toBeNull(); cleanup();
    }
  });
});
