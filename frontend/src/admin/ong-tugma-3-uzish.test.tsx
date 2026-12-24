import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { F2V3Workbench } from './sahifalar/F2V3Workbench';
import { f2Indeks, smetaIndeks, type IshJoyi } from '../lib/f2-moslash-v3/ishJoyi';
import type { F2MoslashNatija, SmetaQator } from '../lib/f2-moslash-v3';
import type { F2Akt, F2Tugun } from '../lib/smeta-anatomiya/f2';

const m = vi.hoisted(() => ({ tasdiq: vi.fn() }));
vi.mock('../umumiy/ui/tasdiq-yadro', async (orig) => ({ ...(await orig<typeof import('../umumiy/ui/tasdiq-yadro')>()), tasdiqSora: m.tasdiq }));
vi.mock('@tanstack/react-virtual', () => ({
  useVirtualizer: ({ count }: { count: number }) => ({
    getTotalSize: () => count * 40,
    // Emulate a viewport: even a 30k-row tree must render only a small window.
    getVirtualItems: () => Array.from({ length: Math.min(count, 24) }, (_, index) => ({ index, start: index * 40, size: 40, key: index })),
    measureElement: () => undefined,
    scrollToIndex: () => undefined,
  }),
}));

const leaf = (uid: string, nom: string, tur: F2Tugun['tur'] = 'bl'): F2Tugun => ({
  uid, tur, kod: uid, nom, birlik: 'm3', hajm: 1, narx: 100, summa: uid === 'f1' ? 125 : 50,
  manzil: { fayl: 'f2.xlsx', varaq: 'Akt', qator: Number(uid.slice(1)) + 9 }, yol: ['Beton ishlari'], bolalar: [], barg: true,
});

function renderWorkbench(rowCount = 2, specialTypes: F2Tugun['tur'][] = [], review: Array<{ kod: string; izoh: string; manzil?: { fayl: string; varaq: string; qator: number } }> = []) {
  const f2Rows = Array.from({ length: rowCount }, (_, index) => leaf(
    `f${index + 1}`,
    index === 0 ? 'Beton B25' : index === 1 ? 'Armatura A500' : `Ish ${index + 1}`,
    specialTypes[index] ?? 'bl',
  ));
  const rz: F2Tugun = {
    uid: 'frz', tur: 'rz', kod: null, nom: 'KONSTRUKSIYA', birlik: null, hajm: null, narx: null, summa: null,
    manzil: { fayl: 'f2.xlsx', varaq: 'Akt', qator: 1 }, yol: ['KONSTRUKSIYA'], bolalar: f2Rows, barg: false,
  };
  const smetaRows: SmetaQator[] = [
    { id: 1, otaId: null, tur: 'rz', kod: null, nom: 'KONSTRUKSIYA', birlik: null, hajm: null },
    ...Array.from({ length: rowCount }, (_, index) => ({
      id: index + 2, otaId: 1, tur: 'bl' as const, kod: `f${index + 1}`,
      nom: index === 0 ? 'Beton B25' : index === 1 ? 'Armatura A500' : `Ish ${index + 1}`,
      birlik: 'm3', hajm: 10, narx: 100,
    })),
  ];
  const smeta = smetaIndeks(smetaRows);
  const candidate = { qatorId: 2, ball: 70, yol: 'KONSTRUKSIYA', qavatlar: [
    { nom: 'razdel' as const, ball: 25, izoh: 'exact' }, { nom: 'shifr' as const, ball: 25, izoh: 'exact' },
    { nom: 'nom' as const, ball: 15, izoh: 'similar' }, { nom: 'birlik' as const, ball: 0, izoh: 'same' },
  ], sabab: ['razdel', 'shifr'] };
  const natija: F2MoslashNatija = {
    natijalar: new Map([['f1', { uid: 'f1', holat: 'taklif', qatorId: 2, nomzodlar: [candidate], sabab: 'Operator tasdig‘i kerak' }]]),
    rzDiag: [], stat: { aniq: 0, xotira: 0, taklif: 1, topilmadi: 1 },
  };
  const ij: IshJoyi = { bog: new Map([['f1', { qatorId: 2, holat: 'taklif', usul: 'nomzod' }]]), otkaz: new Set() };
  const akt = {
    fayl: 'f2.xlsx', varaq: 'Akt', davr: '2026-08', davrMatn: 'Avgust 2026', daraxt: [rz],
    jami: { pryamye: 175, vsego: 175, ranee: null, raznica: null, nds: null },
    qatorlarJami: 125 + Math.max(0, rowCount - 1) * 50,
    barglarSoni: rowCount, ishlarSoni: rowCount, ogohlantirishlar: [], anatomiya: { review },
  } as unknown as F2Akt;
  const onIj = vi.fn();
  render(<F2V3Workbench
    akt={{ ...akt, jami: { ...akt.jami, pryamye: 125 + Math.max(0, rowCount - 1) * 50, vsego: 125 + Math.max(0, rowCount - 1) * 50 } }}
    ind={f2Indeks([rz])} natija={natija} S={smeta} raw={new Map()} oldingi={new Map()}
    ij={ij} onIj={onIj} onRzBog={vi.fn()} companyId={1} objectId={7} onYaratildi={async () => undefined}
  />);
  return { onIj };
}


afterEach(() => { cleanup(); vi.clearAllMocks(); });

describe('F2 moslash: o‘ng tugmadagi «Uzish»', () => {
  const och = () => {
    fireEvent.contextMenu(screen.getByRole('group', { name: /Beton B25/ }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Uzish' }));
  };
  it('avval so‘raydi; rad etilsa bog‘lanish o‘zgarmaydi', async () => {
    m.tasdiq.mockResolvedValue(false);
    const { onIj } = renderWorkbench();
    och();
    await waitFor(() => expect(m.tasdiq).toHaveBeenCalledTimes(1));
    expect(m.tasdiq.mock.calls[0][0]).toMatchObject({ xavfli: true });
    expect(onIj).not.toHaveBeenCalled();
  });
  it('tasdiqlansa qatordagi «uzish» tugmasi bilan bir xil natija beradi', async () => {
    m.tasdiq.mockResolvedValue(true);
    const { onIj } = renderWorkbench();
    och();
    await waitFor(() => expect(onIj).toHaveBeenCalledTimes(1));
    fireEvent.click(screen.getByRole('button', { name: 'Bog‘lanishni uzish: Beton B25' }));
    expect(onIj).toHaveBeenCalledTimes(2);
    expect(onIj.mock.calls[0][0]).toEqual(onIj.mock.calls[1][0]);
  });
});