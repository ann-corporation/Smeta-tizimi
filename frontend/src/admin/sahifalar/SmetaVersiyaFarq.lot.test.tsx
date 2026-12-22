import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';

/* Sintetik ma'lumot; tarmoq yo'q. Lot tugmasi: eski 100×10 = 1000, joriy 80×10 = 800 → farq −200. */
const api = vi.hoisted(() => ({
  versiyalarOl: vi.fn(async () => ({ ok: true, qatorlar: [{ id: 5, kompaniya_id: 1, obyekt_id: 7, nom: 'Ekspertizagacha', tur: 'ekspertizaga_topshirilgan', manba_sana: null, manba_fayllar: [], bazaviy_revision_id: null, holat: 'tayyor', pozitsiya_soni: 1, izoh: null, yaratildi: '', yangilandi: '' }] })),
  pozitsiyalarOl: vi.fn(async () => ({ ok: true, toliq: true, qatorlar: [
    { id: 11, versiya_id: 5, tartib: 0, ls_kod: '01-01', ls_nom: 'СИНТЕТИКА', razdel: null, blok: null, raqam: '1', kod: 'M', nom: 'ИШ А', birlik: 'М3', hajm: 100, resurslar: [] }] })),
  mosliklarOl: vi.fn(async () => ({ ok: true, toliq: true, qatorlar: [
    { id: 21, versiya_id: 5, pozitsiya_id: 11, qator_id: 101, holat: 'kamaygan', ishonch: 100, usul: '', birlik_farq: false, eski_hajm: 100, joriy_hajm: 80, joriy_kod: 'M', joriy_nom: 'ИШ А', joriy_birlik: 'М3', tasdiq: 'avto', qaror: 'kutilmoqda', qurilgan_hajm: null, qaror_izoh: null, qaror_vaqt: null, versiya: 1 }] })),
  faollashtirishPozitsiyalariOl: vi.fn(), eskiQatorlarOl: vi.fn(), eskiF2Ol: vi.fn(),
  qarorYoz: vi.fn(), moslikYoz: vi.fn(), pozitsiyaYoz: vi.fn(), versiyaYarat: vi.fn(), versiyaBekor: vi.fn(),
  versiyaXatoMatni: () => 'xato',
}));
vi.mock('../../api/t2-smeta-versiya', () => api);
vi.mock('../../umumiy/ui/useUstamaliSumma', () => ({ useUstamaliSumma: () => ({ holat: 'yuklanmoqda', hisobla: () => null, retry: () => undefined }) }));

import { SmetaVersiyaFarq } from './SmetaVersiyaFarq';

const joriy = [
  { id: 100, ota_id: null, tur: 'rz', kod: null, nom: 'РАЗДЕЛ: СМЕТА № 01-01 НА СИНТЕТИКА', birlik: null, hajm: null },
  { id: 101, ota_id: 100, tur: 'mat', kod: 'M', nom: 'ИШ А', birlik: 'М3', hajm: 80, narx: 10, kat: 'МАТ' },
] as never;

describe('SmetaVersiyaFarq: lot «oldin va keyin» tugmasi', () => {
  it('bitta bosishda lot svodi (oldin, keyin, farq) chiqadi', async () => {
    render(<SmetaVersiyaFarq kompaniyaId={1} obyektId={7} obyektNom="Sinov" joriyQatorlar={joriy} tomonlar={{}} />);
    await waitFor(() => expect(api.mosliklarOl).toHaveBeenCalledWith(5));
    const tugmalar = await screen.findAllByRole('button', { name: /Oldin va keyin/ });
    fireEvent.click(tugmalar[tugmalar.length - 1]); // «Jami» qatori
    expect((await screen.findByTestId('lot-oldin')).textContent).toMatch(/1[\s  ]?000[,.]00/);
    expect(screen.getByTestId('lot-keyin').textContent).toMatch(/800[,.]00/);
    expect(screen.getByTestId('lot-farq').textContent).toMatch(/200[,.]00/);
    expect(screen.getByTestId('lot-soni').textContent).toContain('1');
  });
});
