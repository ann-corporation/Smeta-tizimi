/** Bitta marja — bitta funksiya: kelishuv oynasi va doska `hisob.kelishuvMarjasi` ni bir xil kiritma bilan chaqiradi. */
// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const qatorlar = [{ id: 1, ota_id: null, tur: 'mat', kod: 'M1', nom: 'A', birlik: 't', hajm: 4, narx: 500, summa: 2000, norma: null, kat: 'МАТ', transport_usul: null, tartib: 1 }];
const versiya = {
  raqam: 1, kim_tomon: 'bp', holat: 'yuborilgan', param: {}, izoh: null, vaqt: null,
  qatorlar: [{ qator_id: 1, hajm: 2, bolim: null, tur: 'mat', kod: 'M1', nom: 'A', birlik: 't', kat: 'МАТ', transport_usul: null, narx: 400, birlik_narx: 400, ish_narx: 400, summa: 800, bolalar: [] }],
};
const spy = vi.hoisted(() => vi.fn());
vi.mock('./hisob', async (asl) => {
  const m = await asl<typeof import('./hisob')>();
  return { ...m, kelishuvMarjasi: (...a: Parameters<typeof m.kelishuvMarjasi>) => { const r = m.kelishuvMarjasi(...a); spy(r); return r; } };
});
vi.mock('../../umumiy/ui/useUstamaliSumma', () => ({ useUstamaliSumma: () => ({ holat: 'tayyor', hisobla: () => null, koef: null, retry: () => {} }) }));
vi.mock('./daraxtOl', () => ({ ajratishDaraxtiOl: async () => ({ ok: true, qatorlar }) }));
vi.mock('./api', async (asl) => ({
  ...(await asl<typeof import('./api')>()),
  qamrovOl: async () => ({ ok: true, natija: { qamrov: { versiya: 1 }, versiyalar: [versiya] } }),
}));

import BpMarja from './BpMarja';
import { DoskaMarjasi } from './MarjaQiymati';
import { ajratishDaraxtiOl } from './daraxtOl';

afterEach(() => { cleanup(); spy.mockClear(); });

async function natija() {
  await waitFor(() => expect(spy).toHaveBeenCalled());
  await waitFor(() => expect(screen.getByTestId('marja-qiymati').textContent).toContain('Sizga qoladi (marja)'));
  return { hisob: spy.mock.calls[spy.mock.calls.length - 1][0], matn: screen.getByTestId('marja-qiymati').textContent };
}

describe('marja: ikki ekran, bitta hisob', () => {
  it('kelishuv oynasi va doska bir xil funksiya, bir xil son va yorliq', async () => {
    render(<BpMarja kid={1} obyektId={100} versiya={versiya as never} usul="birlik" qqs={12} />);
    const kelishuv = await natija();
    cleanup(); spy.mockClear();
    const q = { id: 5, obyekt_id: 100, usul: 'birlik', qqs_foiz: 12 };
    render(<DoskaMarjasi kid={1} q={q as never} daraxtOl={ajratishDaraxtiOl} />);
    const doska = await natija();
    expect(doska.hisob).toEqual(kelishuv.hisob);
    expect(doska.matn).toBe(kelishuv.matn);
  });
  it('doskada boshqa marja hisobi qolmagan', () => {
    const doska = readFileSync(resolve(process.cwd(), 'src/admin/subpudrat/Doska.tsx'), 'utf8');
    expect(doska).toContain('<DoskaMarjasi');
    expect(doska).not.toMatch(/r\.marja|ustamasiz\)/);
  });
});
