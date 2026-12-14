import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useSessiya } from './hooks';
import { useMen } from './t2-men';
import { useModullar } from './t2-modul';
import { useModulTanlov } from './modullarim';
import { useTizimRuxsat } from './t2-tizim-xaritasi';
import { menPaketTozala } from './men-paket';
import { sessiyaKeshiniTozala } from '../lib/sessiya-holat';

const PAKET = {
  ok: true, v: 1, sessiya: { ok: true, rol: 'pto', email: 'a@b.c', yozaOladi: true, tugaydi: 1 },
  men: { ok: true, foydalanuvchi: { id: 1 }, azoliklar: [], jami: 0, onboarding_kerak: false },
  tizim_ruxsat: { ruxsat: true, superadmin: false }, kompaniya_id: 8,
  modullar: [{ kod: 'moliya', nom: 'M', izoh: null, holat: 'on', manba: 'default', versiya: 0 }],
  tanlov: { tanlangan: ['a'], tartib: ['a'], versiya: 1 }, balanslar: { 8: 5 },
};
let urls: string[] = [];
function Hammasi() {
  const a = useSessiya(); const b = useMen(); const c = useModullar(8); const d = useModulTanlov(8); const e = useTizimRuxsat(true);
  const tayyor = a.data && b.data && c.data && d.data && e.data;
  return <div>{tayyor ? 'tayyor' : 'kut'}</div>;
}
const korsat = () => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><Hammasi /></QueryClientProvider>);

beforeEach(() => { urls = []; menPaketTozala(); sessiyaKeshiniTozala(); localStorage.clear(); });
afterEach(() => vi.unstubAllGlobals());

describe('yagona men paketi', () => {
  it('yuklanishda 5 hook BITTA tarmoq so\'rovi beradi (avval: /api/sessiya + company?me=1 + modul_holat_v1 + modullarim + tizim ruxsat = 5)', async () => {
    vi.stubGlobal('fetch', vi.fn(async (u: string) => { urls.push(String(u)); return Response.json(PAKET); }));
    korsat();
    await waitFor(() => expect(screen.getByText('tayyor')).toBeTruthy());
    expect(urls).toEqual(['/api/men?kompaniya_id=8']);
  });
  it('/api/men yo\'q (eski server) bo\'lsa har hook eski endpointiga qaytadi', async () => {
    vi.stubGlobal('fetch', vi.fn(async (raw: string, init?: RequestInit) => {
      const u = String(raw); urls.push(u);
      if (u.startsWith('/api/men')) return new Response('', { status: 404 });
      if (u === '/api/sessiya') return Response.json(PAKET.sessiya);
      if (u === '/api/company?me=1') return Response.json(PAKET.men);
      if (u.startsWith('/api/modullarim')) return Response.json({ ok: true, ...PAKET.tanlov });
      const b = JSON.parse(String(init?.body ?? '{}'));
      if (b.soro === 'modul_holat_v1') return Response.json({ ok: true, natija: { ok: true, modullar: PAKET.modullar } });
      if (b.soro === 'tizim_xaritasi_ruxsat_tekshir_v1') return Response.json({ ok: true, natija: { ok: true, ruxsat: true, superadmin: false } });
      return new Response('', { status: 500 });
    }));
    korsat();
    await waitFor(() => expect(screen.getByText('tayyor')).toBeTruthy());
    expect(urls.filter((u) => !u.startsWith('/api/men'))).toEqual(expect.arrayContaining(['/api/sessiya', '/api/company?me=1', '/api/sb']));
  });
});