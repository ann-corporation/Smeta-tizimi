import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

const K = vi.hoisted(() => ({ joriy: { id: 1, rol: 'boss', permissions: ['company.member.manage'] } as { id: number; rol: string; permissions: string[] } }));
vi.mock('../../umumiy/kontekst/KompaniyaKontekst', () => ({ useKompaniya: () => ({ joriy: K.joriy, globalRejim: false, superadmin: false }) }));
const API = vi.hoisted(() => ({ graf: null as unknown, masul: [] as unknown[] }));
vi.mock('../../api/t2-mindmap', () => ({
  sbMindmapGrafOl: vi.fn(async () => ({ ok: true, graf: API.graf })),
  sbMindmapMasul: vi.fn(async (kid: number, a: unknown) => { API.masul.push([kid, a]); return { ok: true }; }),
}));
import { ObyektOdamTugmasi } from './ObyektOdamlar';

const odam = (id: number, nom: string, rol: string) => ({ id: `foydalanuvchi:${id}`, tur: 'foydalanuvchi', nom, meta: { rol }, x: null, y: null });
const GRAF = { tugunlar: [odam(11, 'Aliyev Sardor', 'usta'), odam(12, 'Karimov Anvar', 'haydovchi'), odam(13, 'Toshev Olim', 'brigadir'), odam(14, 'Ofisdagi Nodira', 'pto')],
  bogichlar: [{ manba: 'foydalanuvchi:13', maqsad: 'obyekt:5', tur: 'masul_obyekt', uzsa_boladi: false }] };
const och = () => {
  render(<QueryClientProvider client={new QueryClient()}><ObyektOdamTugmasi oid={5} obyektNom="Anor" /></QueryClientProvider>);
  fireEvent.click(screen.getByTestId('obyekt-odam-tugma'));
};
beforeEach(() => { API.graf = GRAF; API.masul = []; K.joriy = { id: 1, rol: 'boss', permissions: ['company.member.manage'] }; });
afterEach(cleanup);

describe('Obyektga odam biriktirish', () => {
  it('ikki bosish: tugma -> odam; mindmap buyrug‘i obyekt va odam ID bilan ketadi', async () => {
    och();
    const royxat = await screen.findByTestId('odam-nomzodlar');
    expect(royxat.textContent).not.toContain('Ofisdagi');
    expect(screen.getByTestId('odam-biriktirilgan').textContent).toContain('Toshev Olim');
    fireEvent.click(within(royxat).getByRole('button', { name: /Aliyev Sardor/ }));
    await waitFor(() => expect(API.masul).toEqual([[1, { obyektId: 5, foydalanuvchiId: 11, ruxsat: 'write' }]]));
  });
  it('qorovul, ishchi va geodezist ham darhol ro‘yxatda (dala rollari)', async () => {
    API.graf = { ...GRAF, tugunlar: [...GRAF.tugunlar, odam(21, 'Qorovul Bek', 'qorovul'), odam(22, 'Ishchi Tolib', 'ishchi'), odam(23, 'Geo Murod', 'geodezist')] };
    och();
    const matn = (await screen.findByTestId('odam-nomzodlar')).textContent!;
    for (const x of ['Qorovul Bek', 'Ishchi Tolib', 'Geo Murod']) expect(matn).toContain(x);
    expect(matn).not.toContain('Ofisdagi');
  });
  it('ism bo‘yicha qidiruv ofis xodimini ham topadi va ogohlantiradi', async () => {
    och();
    await screen.findByTestId('odam-nomzodlar');
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'nodira' } });
    expect(screen.getByTestId('odam-nomzodlar').textContent).toContain('Ofisdagi Nodira');
    expect(screen.getByTestId('odam-nomzodlar').textContent).not.toContain('Aliyev');
    expect(screen.getByTestId('obyekt-odam-oyna').textContent).toContain('Diqqat');
  });
  it('huquqsiz prorab faqat ko‘radi', async () => {
    K.joriy = { id: 1, rol: 'prorab', permissions: ['document.write'] };
    och();
    await screen.findByTestId('odam-faqat-korish');
    expect(screen.queryByTestId('odam-nomzodlar')).toBeNull();
    expect(screen.queryByRole('button', { name: /chiqarish/ })).toBeNull();
  });
  it('usta tugmani ko‘rmaydi', () => {
    K.joriy = { id: 1, rol: 'usta', permissions: ['self.work.write'] };
    render(<QueryClientProvider client={new QueryClient()}><ObyektOdamTugmasi oid={5} obyektNom="Anor" /></QueryClientProvider>);
    expect(screen.queryByTestId('obyekt-odam-tugma')).toBeNull();
  });
  it('bo‘sh javob ({ok:true}) - sabab ko‘rsatiladi', async () => {
    API.graf = { tugunlar: [], bogichlar: [] };
    och();
    await screen.findByTestId('odam-yoq');
  });
});
