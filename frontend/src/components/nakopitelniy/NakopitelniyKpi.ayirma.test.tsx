// Egasi qarori: «Faktdan F2ga mumkin» = ekrandagi Fakt kartasi − ekrandagi F2 kartasi (tiyinigacha); saqlangan pul o'zgarmaydi.
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { expect, it, vi } from 'vitest';

const r2 = (x: number) => Math.round(x * 100) / 100;
vi.mock('../../umumiy/ui/SmetaJamiJuft', () => ({ SmetaJamiJuft: () => null }));
vi.mock('../../lib/useF2Rejim', () => ({ useF2Rejim: () => 'oddiy' }));
vi.mock('../../umumiy/ui/useUstamaliSumma', () => ({
  useUstamaliSumma: () => ({
    holat: 'tayyor', obyektKesim: null,
    hisobla: (k: { summalar: Record<string, number>; nomalum: number }) => {
      const s = Object.values(k.summalar).reduce((a, b) => a + b, 0) + k.nomalum;
      const ustamali = r2(s * 1.1727);
      return { ustamali, ndsBilan: r2(ustamali * 1.12), ustamasiz: s, nomalum: { summa: 0, soni: 0 }, qadamlar: null, zanjir: [] };
    },
  }),
}));

import { NakopitelniyKpi } from './NakopitelniyKpi';

const qator = { qator_id: 1, tur: 'mat', kat: 'mat', smeta_summa: 5000, smeta_narx: 500, smeta_hajm: 10, fakt_hajm: 7, fakt_summa: 3333.37, oldingi_summa: 0, oldingi_hajm: 0, joriy_summa: 1111.19, joriy_hajm: 2, jami_summa: 1111.19, jami_hajm: 2 };
const jami = { smeta_summa: 5000, fakt_summa: 3333.37, oldingi_summa: 0, joriy_tasdiqlangan_summa: 1111.19, jami_tasdiqlangan_summa: 1111.19, joriy_qoralama_summa: 0, qoldiq_summa: 3888.81, f2_mumkin_summa: 0 };
const son = (el: Element) => Number((el.querySelector('b')?.textContent ?? '').replace(/[^\d,.-]/g, '').replace(/,/g, '.'));

it('mumkin kartasi ikki ko‘rsatilgan kartaning ayirmasiga teng', () => {
  render(<MemoryRouter><NakopitelniyKpi {...({ jami, qatorlar: [qator], truncated: false, obyektId: 5, kompaniyaId: 1, davr: undefined, davrlar: [] } as unknown as Parameters<typeof NakopitelniyKpi>[0])} /></MemoryRouter>);
  const karta = (nom: RegExp) => screen.getByText(nom).closest('.fz-kpi')!.querySelector('[data-testid=qiymat-uchlik]');
  const uchlik = (re: RegExp) => [...document.querySelectorAll('.fz-kpi')].find((k) => re.test(k.querySelector('.fz-kpi__label')?.textContent ?? ''))!.querySelector('[data-testid=qiymat-uchlik]')!;
  const fakt = son(uchlik(/fakt/i)), f2 = son(uchlik(/F-?2/));
  expect(f2).toBeGreaterThan(0);
  expect(fakt).toBeGreaterThan(f2);
  expect(son(karta(/Faktdan F2ga mumkin/)!)).toBe(r2(fakt - f2));
});
