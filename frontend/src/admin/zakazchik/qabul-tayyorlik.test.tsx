import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const m = vi.hoisted(() => ({ murojaatlarOl: vi.fn(), labNatijalarOl: vi.fn() }));
vi.mock('../../api/t2-tomon', async (asl) => ({ ...(await asl<typeof import('../../api/t2-tomon')>()), murojaatlarOl: m.murojaatlarOl }));
vi.mock('../../api/t2-token', async (asl) => ({ ...(await asl<typeof import('../../api/t2-token')>()), tokenHolatOl: vi.fn().mockResolvedValue({ ok: false, error: 'x' }) }));
vi.mock('../../api/t2-lab-sorov', async (asl) => ({ ...(await asl<typeof import('../../api/t2-lab-sorov')>()), labNatijalarOl: m.labNatijalarOl }));

import QabulTayyorlik from './QabulTayyorlik';
import { labYigindisi, ochiqMurojaatSoni, taqdimYigindisi } from './qabul-tayyorlik-yordam';

const taqdim = (o: Record<string, unknown> = {}) => ({
  id: 1, aloqa_id: 1, resurs: 'aosr', nom: 'AOSR 1', oy: null, summa: null, holat: 'qabul', kelgan: true, qarshi_nom: 'X', obyekt_nom: 'Obyekt',
  taqdim_vaqti: '2026-10-05T10:00:00Z', qaror_vaqti: null, qaror_izoh: null, oldingi_taqdim_id: null, ...o,
}) as never;
const murojaat = (o: Record<string, unknown> = {}) => ({ id: 1, aloqa_id: 1, turi: 'predpisaniya', sarlavha: 's', holat: 'ochiq', obyekt_nom: 'Obyekt', ...o }) as never;
const korsat = (taqdimlar: unknown[]) => render(<MemoryRouter><QabulTayyorlik kompaniyaId={5} aloqaId={1} obyektId={3} obyektNom="Obyekt" taqdimlar={taqdimlar as never} /></MemoryRouter>);

beforeEach(() => { m.murojaatlarOl.mockReset(); m.labNatijalarOl.mockReset(); m.labNatijalarOl.mockResolvedValue({ ok: true, natija: [] }); });
afterEach(cleanup);

describe('yordamchilar', () => {
  it('taqdimYigindisi: bo‘sh — «yoq», hammasi qabul — tayyor, kutayotgan — ogoh', () => {
    expect(taqdimYigindisi([], 'aosr').belgi).toBe('yoq');
    expect(taqdimYigindisi([taqdim(), taqdim({ id: 2 })], 'aosr')).toMatchObject({ jami: 2, qabul: 2, belgi: 'tayyor' });
    expect(taqdimYigindisi([taqdim(), taqdim({ id: 2, holat: 'yuborilgan' }), taqdim({ id: 3, holat: 'rad' })], 'aosr')).toMatchObject({ qabul: 1, kutmoqda: 1, rad: 1, belgi: 'ogoh' });
    expect(taqdimYigindisi([taqdim()], 'f2').belgi).toBe('yoq');
  });
  it('ochiqMurojaatSoni: yopilganlar sanalmaydi, obyekt nomi noma’lum — null', () => {
    const r = [murojaat(), murojaat({ id: 2, holat: 'yopildi' }), murojaat({ id: 3, holat: 'bajarildi' }), murojaat({ id: 4, obyekt_nom: 'Boshqa' })];
    expect(ochiqMurojaatSoni(r, 'Obyekt')).toBe(2);
    expect(ochiqMurojaatSoni(r, null)).toBeNull();
  });
  it('labYigindisi', () => {
    expect(labYigindisi([]).belgi).toBe('yoq');
    expect(labYigindisi([{ natija: 'mos' }, { natija: 'mos_emas' }])).toMatchObject({ mosEmas: 1, belgi: 'ogoh' });
  });
});

describe('QabulTayyorlik paneli', () => {
  it('hammasi toza — «Qabulga tayyor»', async () => {
    m.murojaatlarOl.mockResolvedValue({ ok: true, natija: [] });
    korsat([taqdim(), taqdim({ id: 2, resurs: 'f2' })]);
    expect(await screen.findByText(/Qabulga tayyor/)).toBeTruthy();
    expect(screen.queryByText(/tayyor emas/)).toBeNull();
  });

  it('yuklangach «AI tekshiruvi» tugmasi chiqadi', async () => {
    m.murojaatlarOl.mockResolvedValue({ ok: true, natija: [] });
    korsat([taqdim()]);
    expect(await screen.findByTestId('qabul-ai')).toBeTruthy();
  });

  it('kutayotgan AOSR — ⚠, soni va havola', async () => {
    m.murojaatlarOl.mockResolvedValue({ ok: true, natija: [] });
    korsat([taqdim(), taqdim({ id: 2, holat: 'yuborilgan' })]);
    expect(await screen.findByText('1 ta band tayyor emas')).toBeTruthy();
    const qator = screen.getAllByTestId('qabul-qator').find((q) => /(AOSR|АОСР)/.test(q.textContent ?? ''))!;
    expect(qator.textContent).toContain('1/2');
    expect(qator.querySelector('a')?.getAttribute('href')).toBe('/admin/taqdimlar?tur=aosr');
  });

  it('hujjat yo‘q — «—», ochiq murojaat — ⚠', async () => {
    m.murojaatlarOl.mockResolvedValue({ ok: true, natija: [murojaat(), murojaat({ id: 2, holat: 'yopildi' })] });
    korsat([]);
    expect(await screen.findByText('1 ta band tayyor emas')).toBeTruthy();
    const qatorlar = screen.getAllByTestId('qabul-qator');
    expect(qatorlar[0].textContent).toContain('—');
    expect(qatorlar[2].querySelector('a')?.getAttribute('href')).toBe('/admin/murojaatlar');
  });

  it('murojaat xatosi — qator «—», panel yiqilmaydi', async () => {
    m.murojaatlarOl.mockRejectedValue(new Error('tarmoq'));
    korsat([taqdim()]);
    await screen.findByText(/Qabulga tayyor/);
    expect(screen.getAllByTestId('qabul-qator')[2].textContent).toContain('—');
  });
});
