import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { PtoQarzNazorat } from './PtoQarzNazorat';
import { obyektNomlariOl, ptoQarzOl, juftBelgila, obyektSinonimYoz } from '../../api/t2-document-control';
import { obyektTaklif } from '../../lib/nazorat/obyekt-taklif';

/* Faqat sintetik ma'lumot. */
const hujjat = (tur: string, x: Record<string, number | null>) => ({ tur, kerak: null, bor: 0, yoq: null, sanasiz: 0, imzosiz: 0, skansiz: 0, ...x });
const obyekt = (id: number, nom: string, aosr: Record<string, number>) => ({ obyekt_id: id, obyekt_nom: nom, holat: 'tayyor', juft_soni: id === 1 ? 1 : 0, fakt_akt_yoq_soni: id === 1 ? 1 : 0, akt_fakt_yoq_soni: id === 2 ? 1 : 0, boglanmagan_akt_soni: 0,
  hujjatlar: [hujjat('aosr', aosr), hujjat('laboratoriya', { bor: 2, sanasiz: 1, imzosiz: null })] });
const javob = {
  ok: true, kompaniya_id: 10, hisoblanmoqda_soni: 0, natija: null,
  obyektlar: [obyekt(1, 'Sinov inshooti', { bor: 3, sanasiz: 1, imzosiz: 1, skansiz: 2, yoq: 3, qisman: 1, avto: 1, kerak: 5 }), obyekt(2, 'Ikkinchi inshoot', { bor: 4, sanasiz: 0, imzosiz: 4, skansiz: 4, yoq: 0, qisman: 0, avto: 0, kerak: 4 })],
  juftlar: [{ obyekt_id: 1, obyekt_nom: 'Sinov inshooti', a_id: 101, b_id: 102, a_kod: 'E1', b_kod: 'E1', a_nom: 'Plita zina', b_nom: 'Plita yo‘l', birlik: 'м2', hajm: 12.5, oxshash: 0.8 }],
  belgilangan: [],
  fakt_akt_yoq: [{ obyekt_id: 1, obyekt_nom: 'Sinov inshooti', qator_id: 103, kod: 'E2', nom: 'Beton quyish', birlik: 'м3', fakt_hajm: 2 }],
  akt_fakt_yoq: [{ obyekt_id: 2, obyekt_nom: 'Ikkinchi inshoot', akt_id: 6, raqam: '6', sana: null, ish_nomi: 'Devor', qator_id: null, qator_nom: null, birlik: null }],
};
const nomlar = { ok: true, obyektlar: [{ id: 1, nom: 'Sinov inshooti' }, { id: 2, nom: 'Ikkinchi inshoot' }], sinonimlar: [{ id: 5, obyekt_id: 2, nom: 'Zona B' }] };

function server(pto: unknown = javob, nom: unknown = nomlar, status = 200) {
  const sorovlar: { url: string; body?: Record<string, unknown> }[] = [];
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    const u = String(url);
    sorovlar.push({ url: u, body: init?.body ? JSON.parse(String(init.body)) : undefined });
    const j = init?.method === 'POST' ? { ok: true, ozgardi: true } : u.includes('obyekt-sinonim') ? nom : pto;
    return new Response(JSON.stringify(j), { status: init?.method === 'POST' ? 200 : status });
  }));
  return sorovlar;
}
const korsat = () => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><MemoryRouter><PtoQarzNazorat kompaniyaId={10} /></MemoryRouter></QueryClientProvider>);
const tab = (n: RegExp) => fireEvent.click(screen.getByRole('tab', { name: n }));
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe('PtoQarzNazorat', () => {
  it('bo‘lim ochilmaguncha so‘rov yubormaydi', () => {
    const s = server(); korsat();
    expect(s).toHaveLength(0);
  });

  it('hujjat qarzi: obyekt jadvali, jami, noma’lum «—» (0 emas), Excel o‘chiq va sababi bor', async () => {
    server(); korsat(); tab(/Hujjat qarzi/);
    const jami = await screen.findByTestId('pto-qarz-jami');
    expect(within(jami).getAllByRole('cell').map((c) => c.textContent)).toEqual(['7', '1', '5', '6', '3', '1', '1']);
    expect(within(screen.getByTestId('pto-tur-laboratoriya')).getAllByRole('cell').map((c) => c.textContent)).toEqual(['—', '4', '—', '2', '—', '0']);
    expect((screen.getByRole('button', { name: /Excel/ }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByText(/yuklab olish turi hali tasdiqlanmagan/)).toBeTruthy();
  });

  it('shubhali juft: so‘raydi; izohsiz saqlanmaydi; belgi serverga ketadi', async () => {
    const s = server(); korsat(); tab(/Shubhali juft/);
    await screen.findByTestId('pto-juft');
    fireEvent.click(screen.getByRole('button', { name: /ikkalasi ham bajarilgan/ }));
    expect((screen.getByRole('button', { name: 'Saqlash' }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(screen.getByRole('textbox', { name: 'Izoh' }), { target: { value: 'Ikki alohida joy' } });
    fireEvent.click(screen.getByRole('button', { name: 'Saqlash' }));
    await waitFor(() => expect(s.find((x) => x.body)?.body).toMatchObject({ amal: 'juft-belgi', kompaniya_id: 10, obyekt_id: 1, qator_a: 101, qator_b: 102, izoh: 'Ikki alohida joy', belgi: true }));
  });

  it('akt va fakt: ikkala ro‘yxat tuzatiladigan joyga bog‘langan', async () => {
    server(); korsat(); tab(/Akt va fakt/);
    const fay = await screen.findByTestId('pto-fakt-akt-yoq');
    expect(within(fay).getByRole('link', { name: 'Akt tuzish' }).getAttribute('href')).toBe('/admin/aosr?obyekt=1');
    const afy = screen.getByTestId('pto-akt-fakt-yoq');
    expect(within(afy).getByRole('link', { name: 'Fakt kiritish' }).getAttribute('href')).toBe('/admin/fakt?obyekt=2');
  });

  it('obyekt nomlari: hujjat matnidan taklif', async () => {
    server(); korsat(); tab(/Obyekt nomlari/);
    fireEvent.change(await screen.findByRole('textbox', { name: 'Hujjat nomi yoki matni' }), { target: { value: 'Акт: Zona B, devor' } });
    expect(screen.getByTestId('pto-nom-taklif').textContent).toContain('Ikkinchi inshoot');
  });

  it('serverda funksiya yo‘q — sabab ko‘rinadi', async () => {
    server({ ok: false, code: 'HTTP_501' }, nomlar, 501); korsat(); tab(/Hujjat qarzi/);
    expect(await screen.findByText(/serverda hozircha yoqilmagan/)).toBeTruthy();
  });

  it('{ok:true} javobi — sahifa yiqilmaydi, xato deb ko‘rsatadi', async () => {
    server({ ok: true }, { ok: true }); korsat(); tab(/Hujjat qarzi/);
    expect(await screen.findByRole('alert')).toBeTruthy();
    await expect(ptoQarzOl(10)).rejects.toMatchObject({ code: 'SHAKL' });
    await expect(obyektNomlariOl(10)).rejects.toMatchObject({ code: 'SHAKL' });
    await expect(juftBelgila({ kompaniyaId: 10, obyektId: 1, qatorA: 1, qatorB: 2, belgi: false })).resolves.toBeTruthy();
    await expect(obyektSinonimYoz({ kompaniyaId: 10, obyektId: 1, nom: 'Zona' })).resolves.toBeTruthy();
  });
});

describe('obyektTaklif', () => {
  const o = nomlar.obyektlar; const s = [{ obyekt_id: 1, nom: 'Автодром' }];
  it('sinonim butun so‘z bo‘lib uchrasa taklif qiladi', () => {
    expect(obyektTaklif('АОСР №3 «АВТОДРОМ», пол', o, s)).toEqual([{ obyekt_id: 1, nom: 'Sinov inshooti', mos: 'Автодром' }]);
  });
  it('so‘z bo‘lagi va qisqa matn taklif bermaydi', () => {
    expect(obyektTaklif('автодромчик', o, s)).toEqual([]);
    expect(obyektTaklif('a', o, s)).toEqual([]);
  });
  it('bir nechta nomzod — hammasi, aniqrog‘i oldin', () => {
    expect(obyektTaklif('Zona B va Sinov inshooti', o, nomlar.sinonimlar).map((x) => x.obyekt_id)).toEqual([1, 2]);
  });
});
