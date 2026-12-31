/**
 * F-2 tayyorlash oynasi: pereraschet paneliga boradigan storno bahosi transport usulini biladi (server bilan bir xil). Daraxt o'qishida
 * transport maydonlari yo'q — alohida o'qiladi; eski smeta versiyasidagi storno qatori usuli tarix o'qishidan; o'qilmasa jami chiqmaydi. Sintetik.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, configure, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import type { T2Qator } from '../api/supabase';
import type { PereraschetBaho } from './f2-pereraschet';
import { bosKesim, hisob, kesimgaQosh } from './hisob-yadro';

const m = vi.hoisted(() => ({ oqi: vi.fn(), baho: vi.fn(), daraxt: [] as unknown[],
  NK: { ТРАНСПОРТ_МАТЕРИАЛ: 5, СКЛАДСКИЕ_МАТЕРИАЛ: 2, СКЛАДСКИЕ_МК: 1, ТРАНСПОРТ_КАБЕЛЬ: 3, ПРОЧИЕ_ПОДРЯДЧИК: 10, ТРАНСПОРТ_ОБОРУД: 4, ЗАГОТ_СКЛАД_ОБОРУД: 2, СТРАХОВАНИЕ: 1, РИСК: 1, НДС: 12 } }));
const { NK } = m;
configure({ asyncUtilTimeout: 5000 });
vi.mock('../api/supabase', () => ({
  sbT2ObyektlarOlKomp: vi.fn(async () => ({ ok: true, qatorlar: [{ id: 8, nom: 'T' }] })), sbT2DaraxtOl: vi.fn(async () => ({ ok: true, qatorlar: m.daraxt })),
  sbT2AktYaratV2: vi.fn(), sbT2F2QoralamaYangila: vi.fn(), sbOqi: m.oqi, sbT2AktReestrOl: vi.fn(async () => ({ ok: true, qatorlar: [] })), yangiOperationId: () => '00000000-0000-4000-8000-000000000001',
}));
vi.mock('../api/t2-token', () => ({ tokenBilan: vi.fn() }));
vi.mock('../api/t2-fakt', () => ({ sbQatorHolatOl: vi.fn(async () => ({ ok: true, qatorlar: [] })), sbF2QoralamaHajmlar: vi.fn(async () => ({ ok: true, hajm: new Map(), aktSoni: 0 })) }));
vi.mock('../api/t2-narx-protokol', async (asl) => ({ ...(await asl<typeof import('../api/t2-narx-protokol')>()), narxProtokolQatorlariOl: vi.fn(async () => ({ ok: true, qatorlar: [] })) }));
vi.mock('../api/t2-aosr', () => ({ sbAosrCoverageOl: vi.fn(async () => ({ ok: true, qatorlar: [] })) }));
vi.mock('../api/t2-bajarilmadi', async (asl) => ({ ...(await asl<typeof import('../api/t2-bajarilmadi')>()), bajarilmadiRoyxatOl: vi.fn(async () => ({ ok: true, qatorlar: [] })) }));
vi.mock('../api/t2-shartnoma-liniya', () => ({ shartnomaLiniyaOl: vi.fn(async () => ({ ok: true, natija: { loyihalar: [], rollar: [], turlar: [], obyektlar: [], shartnomalar: [] } })) }));
vi.mock('../umumiy/ui/Toast', () => ({ toast: vi.fn() }));
vi.mock('../test02/KompaniyaTanlov', () => ({ useKompaniya: () => ({ joriy: { id: 1 }, superadmin: false }) }));
vi.mock('../umumiy/kontekst/PTOWorkspaceContext', () => ({ usePTOWorkspace: () => ({ scope: { objectId: null }, setObjectId: vi.fn() }) }));
vi.mock('../umumiy/hujjat/HujjatTomonlari', () => ({ useHujjatTomonlari: () => [{}, vi.fn()], HujjatTomonlariPanel: () => null }));
vi.mock('../umumiy/hujjat/HujjatKorinish', () => ({ useHujjatKorinish: () => ({ oyna: null, ochish: vi.fn() }) }));
vi.mock('../umumiy/ui/useAktPodvallar', () => { const x = { holat: 'tayyor', podvallar: [], nkOl: () => null, qatorOl: () => null, blokImzoOl: () => null, qayta: () => undefined }; return { useAktPodvallar: () => x }; });
vi.mock('../umumiy/ui/SummaJuft', async (asl) => ({ ...(await asl<typeof import('../umumiy/ui/SummaJuft')>()), SummaJuft: () => null }));
vi.mock('../umumiy/ui/useUstamaliSumma', async (asl) => { const x = { holat: 'tayyor', podval: null, koef: m.NK, hisobla: () => null }; return { ...(await asl<object>()), useUstamaliSumma: () => x }; });
vi.mock('../components/f2-tayyorlash/PereraschetPanel', () => ({ PereraschetPanel: (p: { baho: PereraschetBaho }) => { m.baho(p.baho); return <output data-testid="pereraschet" />; } }));

import { F2TayyorlashNative } from '../admin/sahifalar/F2TayyorlashNative';

const q = (o: Record<string, unknown>) => ({ obyekt_id: 8, kompaniya_id: 1, ota_id: null, daraja: 0, tartib: 1, kod: null, nom: 'M', birlik: 't', hajm: 100, narx: 1000, summa: null, kat: null, qoshimcha: false, zamena: false, versiya: 1, ...o }) as unknown as T2Qator;
const RZ = q({ id: 1, tur: 'rz', nom: 'R' });
const MAT = q({ id: 30, tur: 'mat', kat: 'МАТ', ota_id: 1 });
type So = { jadval: string; filtr?: string; ustunlar?: string; versiya?: string };
const AKT = { id: 77, raqam: '5-С', oy: '2026-09-01', holat: 'qoralama', lifecycle_status: 'draft', versiya: 3 };

/** `tarix` — storno qatori faol daraxtda yo'q (eski versiya); `transportXato` — transport maydonlari o'qilmadi. */
async function och(o: { tarix?: boolean; transportXato?: boolean } = {}) {
  m.daraxt = o.tarix ? [RZ] : [RZ, MAT];
  m.oqi.mockImplementation(async (s: So) => {
    const f = String(s.filtr ?? '');
    if (s.jadval === 't2_akt') return { ok: true, qatorlar: /(^|&)id=eq\./.test(f) ? [AKT] : [{ ...AKT, id: 11, raqam: '1', oy: '2026-08-01', holat: 'tasdiqlangan', lifecycle_status: 'approved' }, AKT] };
    if (s.jadval === 't2_akt_qator') return { ok: true, qatorlar: [{ id: 905, qator_id: 30, hajm: -10, certified_quantity: -10, certified_unit_price: 1000, certified_amount: -10000, provenance_status: 'source_certified', raw_snapshot: { source: 'storno', stornoOf: 11 } }] };
    if (s.jadval !== 't2_qator') return { ok: true, qatorlar: [] };
    if (f.includes('transport_usul=')) return o.transportXato ? { ok: false, qatorlar: [] } : { ok: true, qatorlar: o.tarix ? [] : [{ id: 30, transport_usul: 'tkm', transport_manba_qator_id: null, transport_zichlik: null, transport_km: null }] };
    // Tarix o'qishi: faqat so'ralgan ustunlar qaytadi (shlyuz kabi).
    if (s.versiya === 'tarix') { const x = { ...MAT, transport_usul: 'tkm' } as unknown as Record<string, unknown>; return { ok: true, qatorlar: [Object.fromEntries(String(s.ustunlar).split(',').map((u) => [u, x[u] ?? null]))] }; }
    return { ok: true, qatorlar: [] };
  });
  render(<MemoryRouter initialEntries={['/admin/f2-tayyorlash?obyekt=8&akt=77']}><F2TayyorlashNative /></MemoryRouter>);
}
const kutilgan = (usul: string | null) => hisob(kesimgaQosh(bosKesim(), 'МАТ', -10000, false, usul), { koef: NK }).qqsBilan;
const oxirgi = () => (m.baho.mock.calls.at(-1)?.[0] as PereraschetBaho | undefined)?.eski?.qqsBilan;

afterEach(() => { cleanup(); vi.clearAllMocks(); sessionStorage.clear(); });

describe('F-2 tayyorlash: storno bahosi transport usuli bilan', () => {
  it('faol smetadagi t·km material: storno transport-% siz', async () => {
    expect(kutilgan('tkm')).not.toBe(kutilgan(null));
    await och();
    await waitFor(() => expect(oxirgi()).toBe(kutilgan('tkm')));
  });
  it('storno qatori eski smeta versiyasida: usul tarix o‘qishidan', async () => {
    await och({ tarix: true });
    await waitFor(() => expect(oxirgi()).toBe(kutilgan('tkm')));
  });
  it('transport maydonlari o‘qilmasa jami chiqmaydi, sababi ko‘rinadi', async () => {
    await och({ transportXato: true });
    expect(await screen.findByText(/Smeta qatorlari to‘liq o‘qilmadi — pereraschet/)).toBeTruthy();
    expect(screen.queryByTestId('pereraschet')).toBeNull();
  });
});
