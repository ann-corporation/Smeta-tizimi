/**
 * Maxfiylik va chidamlilik: subpudratchi ko'rinishi bosh pudratchining narxi/ustamasi/marjasini javobda kelsa ham
 * CHIZMAYDI va marja/smeta so'rovini umuman yubormaydi. `{ok:true}` (bo'sh shakl) — sahifa yiqilmaydi.
 */
// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

vi.mock('../../umumiy/kontekst/KompaniyaKontekst', () => ({ useKompaniya: () => ({ joriy: { id: 2, nom: 'Quruvchi SP' } }) }));
const daraxtOl = vi.hoisted(() => vi.fn(async () => ({ ok: true, qatorlar: [] })));
vi.mock('../../api/supabase', () => ({ sbT2DaraxtOl: daraxtOl, sbT2AktReestrOl: async () => ({ ok: true, qatorlar: [] }), yangiOperationId: () => 'op-1' }));
vi.mock('../../api/t2-sub', () => ({ subAktlarOl: async () => ({ ok: true, natija: { aktlar: [] } }) }));
vi.mock('../../umumiy/ui/useUstamaliSumma', () => ({ useUstamaliSumma: () => ({ holat: 'tayyor', hisobla: () => null, koef: null, retry: () => {} }) }));

import Kelishuv from './Kelishuv';
import { f2Yubor, hisobOl, qamrovBekor, qamrovJavob, qamrovlarOl, qamrovOl, qamrovSaqla, qamrovYubor, qatorTozala } from './api';

/* BP siri sifatida tanib olinadigan sonlar. */
const SIR = { smeta_narx: 7_777_771, bp_summa: 7_777_772, marja: 7_777_773, bp_narx: 7_777_774, nakrutka: 7_777_775 };
const qator = { qator_id: 11, hajm: 2, bolim: 'Fundament', tur: 'bl', kod: 'E1', nom: 'Beton quyish', birlik: 'м3', kat: 'ЧЕЛ', transport_usul: null, narx: 900, birlik_narx: 900, ish_narx: 900, summa: 1800, bolalar: [], ...SIR };
const javoblar: Record<string, unknown> = {
  sub_qamrov: {
    ok: true,
    qamrov: { id: 5, tomon: 'sp', usul: 'birlik', qqs_foiz: 12, holat: 'taklif', versiya: 1, obyekt_id: 100, obyekt_nom: 'Maktab', oyna_obyekt_id: null, ...SIR },
    versiyalar: [{ raqam: 1, kim_tomon: 'bp', holat: 'taklif', param: { ...SIR }, qatorlar: [qator], izoh: null, vaqt: null, ...SIR }],
  },
  sub_qamrovlar: { ok: true, qamrovlar: [{ id: 5, tomon: 'sp', bp_nom: 'Bosh MChJ', sp_nom: 'Quruvchi SP', aloqa_id: 3, ...SIR }] },
};
function soxtaFetch(tanla: (bolim: string) => unknown) {
  const f = vi.fn(async (url: string) => ({ json: async () => tanla(new URL(url, 'http://x').searchParams.get('bolim') ?? '') }));
  vi.stubGlobal('fetch', f);
  return f;
}
afterEach(() => { cleanup(); vi.unstubAllGlobals(); daraxtOl.mockClear(); });

const chiz = (yol: string) => render(<MemoryRouter initialEntries={[yol]}><Kelishuv /></MemoryRouter>);
/* innerHTML (atributlar ham) — bo'sh joy, &nbsp; va ajratkichlarsiz. */
const raqamlar = () => document.body.innerHTML.replace(/&nbsp;|[\s,.]/g, '');

describe('subpudratchi ko‘rinishi', () => {
  for (const korinish of ['suhbat', 'shartnoma']) {
    it(`${korinish}: bosh pudratchi narxi/marjasi chizilmaydi`, async () => {
      const f = soxtaFetch((b) => javoblar[b]);
      chiz(`/admin/subpudratchi?bolim=kelishuv&id=5&korinish=${korinish}`);
      await waitFor(() => expect(screen.getByTestId('javob-tugmalari')).toBeTruthy());
      expect(screen.getByTestId(korinish === 'shartnoma' ? 'shartnoma' : 'versiya-1')).toBeTruthy();
      expect(raqamlar()).toContain('1800');
      for (const x of Object.values(SIR)) expect(raqamlar()).not.toContain(String(x));
      expect(screen.queryByTestId('bp-marja')).toBeNull();
      expect(daraxtOl).not.toHaveBeenCalled();
      expect(f.mock.calls.map((c) => String(c[0])).join()).not.toContain('sub_qamrov_hisob');
    });
  }
  it('qator faqat ruxsat etilgan maydonlardan yig‘iladi', () => {
    const t = qatorTozala({ ...qator, bolalar: [{ qator_id: 1, narx: 5, ...SIR }] });
    expect(JSON.stringify(t)).not.toMatch(/77777/);
  });
});

describe('server javobi faqat {ok:true}', () => {
  it('har chaqiruv SHAKL xatosini qaytaradi', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({ json: async () => ({ ok: true }) })));
    const p = { aloqaId: 1, obyektId: 1, usul: 'koef' as const, param: { k: 1 }, qatorlar: [], qqsFoiz: 12, operationId: 'o' };
    const hammasi = await Promise.all([
      qamrovlarOl(2), qamrovOl(2, 5), hisobOl(2, 5), qamrovSaqla(2, p), qamrovYubor(2, 5, 'o'), qamrovBekor(2, 5),
      qamrovJavob(2, { id: 5, versiya: 1, javob: 'qabul', operationId: 'o' }), f2Yubor(2, 5, 9, 'o'),
    ]);
    expect(hammasi.map((r) => (r.ok ? 'ok' : r.code))).toEqual(Array(8).fill('SHAKL'));
  });
  it('kelishuv sahifasi yiqilmaydi, xato ko‘rsatadi', async () => {
    soxtaFetch(() => ({ ok: true }));
    chiz('/admin/subpudratchi?bolim=kelishuv&id=5');
    await waitFor(() => expect(screen.getByRole('alert')).toBeTruthy());
  });
});
