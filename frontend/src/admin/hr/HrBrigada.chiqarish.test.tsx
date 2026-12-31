import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { sinovUlagichOrnat } from '../../umumiy/ui/tasdiq-yadro';
import { brigadaSigimi, taklifHajmi } from '../../lib/hr/zanjir';

// Faqat sintetik ma'lumot.
const m = vi.hoisted(() => ({ azo: vi.fn(async () => ({ ok: true })), saqla: vi.fn(async () => ({ ok: true })) }));
const BUGUN = '2026-12-26';
vi.mock('../../lib/aosr-sana', () => ({ bugunToshkent: () => '2026-12-26' }));
vi.mock('../../umumiy/kontekst/useRuxsat', () => ({ useRuxsat: (r: string) => r === 'hr.tabel.write' }));
vi.mock('../../api/t2-naryad', () => ({ naryadlarOl: async () => [], naryadOl: async () => null, naryadYarat: vi.fn() }));
vi.mock('../../api/t2-maydon', () => ({
  KOD_MATNI: {}, brigadaAzo: m.azo, brigadaSaqla: m.saqla, davomatOl: async () => ({ ok: true, qatorlar: [] }),
  brigadalarOl: async () => ({
    ok: true, kadrlar: [],
    brigadalar: [{ id: 5, nom: 'Sinov', holat: 'faol', versiya: 3, brigadir_kadr_id: null, brigadir: null, azolar: [
      { azo_id: 1, kadr_id: 11, ism: 'Aliyev', dan: '2026-12-01', gacha: null },
      { azo_id: 2, kadr_id: 12, ism: 'Chiqqan', dan: '2026-12-01', gacha: '2026-12-26' },
    ] }],
  }),
}));

import { HrBrigada } from './HrBrigada';

afterEach(() => { cleanup(); m.azo.mockClear(); m.saqla.mockClear(); sinovUlagichOrnat(null); });
const chiz = () => render(<MemoryRouter><HrBrigada kid={1} oy="2026-12" d={{ xodimlar: [], obyektlar: [] } as never} /></MemoryRouter>);

describe('brigadadan chiqarish', () => {
  it('tasdiq ism bilan so‘raydi, kechagi sana bilan yozadi; bugun chiqqan ko‘rinmaydi', async () => {
    const sorov = vi.fn(() => true);
    sinovUlagichOrnat({ tasdiq: sorov });
    chiz();
    fireEvent.click(await screen.findByRole('button', { name: 'Aliyevni brigadadan chiqarish' }));
    await waitFor(() => expect(m.azo).toHaveBeenCalledWith({ kompaniyaId: 1, brigadaId: 5, kadrId: 11, amal: 'chiqar', sana: '2026-12-25' }));
    expect((sorov.mock.calls[0] as unknown as [string])[0]).toContain('Aliyev');
    expect(screen.queryByRole('button', { name: 'Chiqqanni brigadadan chiqarish' })).toBeNull();
    expect(BUGUN).toBe('2026-12-26');
    expect(screen.queryByText('Naryadlar va taqsimot')).toBeNull(); // smeta.read yo'q odamda (kadrlar xodimi) rad etiladigan naryad qismi chizilmaydi
  });
  it('brigada yopiladi (versiya bilan)', async () => {
    sinovUlagichOrnat({ tasdiq: () => true });
    chiz();
    fireEvent.click(await screen.findByRole('button', { name: 'Brigadani yopish' }));
    await waitFor(() => expect(m.saqla).toHaveBeenCalledWith(expect.objectContaining({ brigadaId: 5, kutilganVersiya: 3, holat: 'yopilgan' })));
  });
});

describe('naryad hajmi va sig‘im', () => {
  it('kichik hajm mehnatni kamaytiradi, kattasi qabul qilinmaydi', () => {
    const x = { q: { id: 1, hajm: 10, bolalar: [], kat: null, nom: 'T', birlik: 'm' } as never, hajm: 10, faktBoshida: 0, normaSoat: 100, mehnat: 1000, mehnatBirlik: 100 };
    expect(taklifHajmi(x, 4, 'qolgan').mehnat).toBe(400);
    expect(taklifHajmi(x, 40, 'qolgan')).toBe(x);
  });
  it('yakshanbasiz kunlar', () => { expect(brigadaSigimi(2, '2026-12-25', '2026-12-28')).toBe(48); });
});
