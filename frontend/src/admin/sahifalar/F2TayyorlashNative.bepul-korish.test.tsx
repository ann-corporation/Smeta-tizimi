import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, configure, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import type { T2Qator } from '../../api/supabase';

const m = vi.hoisted(() => ({
  sarf: vi.fn(async (_p: { amal: string; birlikSoni: number }, ish: () => Promise<unknown>) => ({ ok: true, natija: await ish(), sarflandi: 1 })),
  yuklab: vi.fn(), yarat: vi.fn(),
}));
const q = (o: Partial<T2Qator> & { id: number; tur: string; norma?: number | null }): T2Qator => ({
  obyekt_id: 8, obyekt: null, kompaniya_id: 1, ota_id: null, daraja: 0, tartib: o.id, kod: null, nom: `q${o.id}`, birlik: 'м3',
  hajm: null, narx: null, summa: null, kat: null, narx_usul: null, qoshimcha: false, zamena: false,
  d1: null, d2: null, d3: null, xom_qator: null, yangilandi: null, manba_id: null, versiya: 1, ...o,
} as T2Qator);
const rows = [
  q({ id: 1, tur: 'rz', nom: 'Poydevor' }),
  q({ id: 2, tur: 'bl', ota_id: 1, kod: 'Е6-1', nom: 'Beton quyish', hajm: 10 }),
  q({ id: 3, tur: 'rs', ota_id: 2, kat: 'ЧЕЛ', nom: 'Ishchi', norma: 2, narx: 25000 }),
];
const holat = [
  { qator_id: 2, tur: 'bl', nom: 'Beton quyish', f2_mumkin_hajm: 6, f2_hajm: 0, smeta_hajm: 10 },
  { qator_id: 3, tur: 'rs', nom: 'Ishchi', kat: 'ЧЕЛ', f2_mumkin_hajm: 12 },
];
configure({ asyncUtilTimeout: 5000 });

vi.mock('../../api/supabase', () => ({
  sbT2ObyektlarOlKomp: vi.fn(async () => ({ ok: true, qatorlar: [{ id: 8, nom: 'Ko‘l' }] })),
  sbT2DaraxtOl: vi.fn(async () => ({ ok: true, qatorlar: rows })),
  sbT2AktYaratV2: m.yarat, sbT2F2QoralamaYangila: vi.fn(),
  sbOqi: vi.fn(async () => ({ ok: true, qatorlar: [] })),
  sbT2AktReestrOl: vi.fn(async () => ({ ok: true, qatorlar: [] })),
  yangiOperationId: () => '00000000-0000-4000-8000-000000000001',
}));
vi.mock('../../api/t2-token', async (asl) => ({ ...(await asl<typeof import('../../api/t2-token')>()), tokenBilan: m.sarf }));
vi.mock('../../lib/construction-document-control/export/download-helper', () => ({ downloadBlob: m.yuklab }));
vi.mock('../../api/t2-fakt', () => ({ sbQatorHolatOl: vi.fn(async () => ({ ok: true, qatorlar: holat })), sbF2QoralamaHajmlar: vi.fn(async () => ({ ok: true, hajm: new Map(), aktSoni: 0 })) }));
vi.mock('../../api/t2-narx-protokol', async (asl) => ({ ...(await asl<typeof import('../../api/t2-narx-protokol')>()), narxProtokolQatorlariOl: vi.fn(async () => ({ ok: true, qatorlar: [] })) }));
vi.mock('../../api/t2-aosr', () => ({ sbAosrCoverageOl: vi.fn(async () => ({ ok: true, qatorlar: [] })) }));
vi.mock('../../api/t2-bajarilmadi', async (asl) => ({ ...(await asl<typeof import('../../api/t2-bajarilmadi')>()), bajarilmadiRoyxatOl: vi.fn(async () => ({ ok: true, qatorlar: [] })) }));
vi.mock('../../api/t2-shartnoma-liniya', () => ({ shartnomaLiniyaOl: vi.fn(async () => ({ ok: true, natija: { loyihalar: [], rollar: [], turlar: [], obyektlar: [], shartnomalar: [] } })) }));
vi.mock('../../umumiy/ui/Toast', () => ({ toast: vi.fn() }));
vi.mock('../../umumiy/ui/Tasdiq', () => ({ tasdiqSora: vi.fn(async () => true) }));
vi.mock('../../test02/KompaniyaTanlov', () => ({ useKompaniya: () => ({ joriy: { id: 1 }, superadmin: false }) }));
vi.mock('../../umumiy/kontekst/PTOWorkspaceContext', () => ({ usePTOWorkspace: () => ({ scope: { objectId: null }, setObjectId: vi.fn() }) }));
vi.mock('../../umumiy/hujjat/HujjatTomonlari', () => ({ useHujjatTomonlari: () => [{}, vi.fn()], HujjatTomonlariPanel: () => null }));
vi.mock('../../umumiy/hujjat/HujjatKorinish', () => ({ useHujjatKorinish: () => ({ oyna: null, ochish: vi.fn() }) }));

import { F2TayyorlashNative } from './F2TayyorlashNative';
import { hujjatKorinishi } from '../../lib/hujjat-yozuvchi/korinish';

afterEach(() => { cleanup(); vi.clearAllMocks(); sessionStorage.clear(); });

describe('F2 tayyorlash: bepul ko‘rish', () => {
  it('ko‘rish token olmaydi; Excel avvalgidek f2_hujjat sarfi bilan; ekrandagi sonlar fayl bilan bir xil', async () => {
    render(<MemoryRouter initialEntries={['/admin/f2-tayyorlash?obyekt=8']}><F2TayyorlashNative /></MemoryRouter>);
    await screen.findByLabelText('F2 hajmi: Beton quyish');
    fireEvent.click(screen.getAllByRole('button', { name: '100%' })[0]);
    const korish = screen.getByRole('button', { name: 'Forma-2 qoralama ko‘rish' }) as HTMLButtonElement;
    await waitFor(() => expect(korish.disabled).toBe(false));
    fireEvent.click(korish);
    const oyna = await screen.findByTestId('bepul-korish');
    const ekran = [...oyna.querySelectorAll('table td')].map((td) => td.textContent ?? '').filter((x) => x.trim());
    expect(m.sarf).not.toHaveBeenCalled();
    expect(m.yuklab).not.toHaveBeenCalled();
    expect(m.yarat).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Yopish' }));
    expect(screen.queryByTestId('bepul-korish')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: /^Excel/ }));
    await waitFor(() => expect(m.yuklab).toHaveBeenCalledTimes(1));
    expect(m.sarf).toHaveBeenCalledTimes(1);
    expect(m.sarf.mock.calls[0][0].amal).toBe('f2_hujjat');
    expect(m.sarf.mock.calls[0][0].birlikSoni).toBeGreaterThan(0);
    const v = hujjatKorinishi(m.yuklab.mock.calls[0][0] as Uint8Array);
    expect(ekran).toEqual(v[0].qatorlar.flatMap((r) => r.kataklar.map((k) => k.matn)).filter((x) => x.trim()));
    // Qo'lda: 12 чел-соат x 25 000 = 300 000.
    const jami = v[0].qatorlar.find((r) => r.kataklar.some((k) => k.matn.startsWith('ИТОГО ПРЯМЫЕ')))!;
    expect(jami.kataklar.some((k) => k.son === 300000)).toBe(true);
    expect(ekran.some((x) => x.replace(/\s/g, '') === '300000,00')).toBe(true);
  });
});
