import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { emptyDoc } from '../../lib/smeta-studio/model';
import type { StudioCommand } from '../../lib/smeta-studio/commands';
import type { AiKatalog } from '../../lib/smeta-ai/worker';
import { SmetaAiChat } from './SmetaAiChat';

const work = { id: '1', code: 'E6-1-1', name: 'УСТРОЙСТВО БЕТОННОЙ ПОДГОТОВКИ', unitCode: 'u', collection: null, section: null, subsection: null, tableCode: null };
const katalog = {
  manifest: { revision: 'rev' }, tableLabel: () => null, load: async () => {},
  search: (q: string) => ({ rows: q.toLowerCase().includes('подгот') ? [work] : [], total: 1 }),
  unit: () => ({ text: '100 М3', scale: '100', base: 'м3', observations: 5, status: 'OBSERVED', variants: [] }),
  detail: () => ({ work, workCodeAmbiguous: false, recipeCount: 0, recipes: [] }),
} as unknown as AiKatalog;
let calls: Array<{ amal: string }> = [];
beforeEach(() => {
  calls = []; localStorage.clear();
  vi.stubGlobal('fetch', vi.fn(async (_u: string, init?: RequestInit) => {
    const b = JSON.parse(String(init?.body)); calls.push(b);
    if (b.amal === 'suhbat') return new Response(JSON.stringify({ ok: true, model: 'm', javob: 'Fundamentni 3 ishga ajratdim.', savollar: ['Armatura necha tonna?'],
      ishlar: [{ id: 'w1', bolim: 'Fundament', tavsif: 'Beton tayyorlov B7,5', qidiruv: ['Устройство бетонной подготовки'], birlik: 'м3',
        hajmIfoda: '48*0,6*0,1', hajmIzoh: '48 × 0,6 × 0,1', material: 'Бетон B7,5', holat: 'TAYYOR' }] }));
    return new Response(JSON.stringify({ ok: true, tanlovlar: [{ id: 'w1', ishId: '1', sabab: 'beton tayyorlov, м3' }] }));
  }));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

it.each([false, true])('recovers an R2 table and adds the catalogue recipe after approval (rephrased: %s)', async rephrase => {
  const right = { ...work, code: 'E6-1-1-3', name: 'ПОДГОТОВКА БЕТОННАЯ', tableCode: 'E6-1-1' };
  const wrong = { ...right, id: 'wrong', code: 'E6-1-1-4', unitCode: 'wrong' };
  const catalog = {
    ...katalog, allWorks: () => [right, wrong],
    unit: (code: string) => ({ ...katalog.unit(code), ...(code === 'wrong' ? { text: '100 М2', base: 'м2' } : {}) }),
    detail: () => ({ work: right, workCodeAmbiguous: false, recipeCount: 1, recipes: [
      { id: 'recipe', resourceStatus: 'EXACT', norm: '0.25', candidates: [{ code: 'R-001', name: 'Synthetic resource' }],
        candidateCount: 1, prices: [], priceCount: 0 },
    ] }),
  } as unknown as AiKatalog;
  const baseFetch = vi.mocked(fetch).getMockImplementation()!;
  const shnqQueries: string[] = [];
  let attempts = 0;
  vi.mocked(fetch).mockImplementation(async (url, init) => {
    if (String(url).startsWith('/api/normativ-qidir?')) {
      const query = new URL(String(url), 'https://studio.test').searchParams.get('q')!;
      shnqQueries.push(query);
      if (rephrase && query !== 'бетонная подготовка') {
        return Response.json({ ok: true, sabab: 'NOT_FOUND', natijalar: [] });
      }
      return Response.json({ ok: true, natijalar: [
        { norma_kod: '4.02.06-04', jadval_kod: null, iqtibos: 'Таблица 06-01-001. Синтетический пример.', sha256: 'a'.repeat(64), sahifa_pdf: 7 },
      ] });
    }
    if (init?.body && JSON.parse(String(init.body)).amal === 'suhbat') {
      return Response.json({ ok: true, javob: 'Ish ajratildi', savollar: [], ishlar: [
        { id: 'w1', bolim: 'Asos', tavsif: 'Podbetonka', qidiruv: ['podbetonka', 'монолитная заливка'],
          birlik: 'м3', hajmIfoda: '2', material: null, holat: 'TAYYOR' },
      ] });
    }
    if (rephrase && init?.body && JSON.parse(String(init.body)).amal === 'tanla' && ++attempts === 1) {
      return Response.json({ ok: true, tanlovlar: [
        { id: 'w1', ishId: null, sabab: 'Aniq variant kerak', qidiruv: ['монолитная заливка', 'бетонная подготовка'] },
      ] });
    }
    return baseFetch(url, init);
  });
  const command = vi.fn(() => true);
  let id = 0;
  render(<SmetaAiChat doc={emptyDoc('d')} katalog={catalog} kompaniyaId={7} command={command} newId={() => 'id' + ++id} />);
  fireEvent.change(screen.getByLabelText('Smetachiga xabar'), { target: { value: 'podbetonka quyamiz' } });
  fireEvent.click(screen.getByRole('button', { name: 'Yuborish' }));
  await screen.findByText(/ShNQ: 4\.02\.06-04, 06-01-001, PDF 7/);
  expect(shnqQueries).toEqual(rephrase ? ['монолитная заливка', 'бетонная подготовка'] : ['монолитная заливка']);
  expect((screen.getByRole('button', { name: /Tayyorlarini smetaga qo‘shish \(0\)/ }) as HTMLButtonElement).disabled).toBe(true);
  fireEvent.click(screen.getByRole('button', { name: 'Ha, to‘g‘ri' }));
  fireEvent.click(screen.getByRole('button', { name: /Tayyorlarini smetaga qo‘shish \(1\)/ }));
  await waitFor(() => expect(command).toHaveBeenCalledWith(expect.objectContaining({ commands: expect.arrayContaining([
    expect.objectContaining({ type: 'ADD_OCCURRENCE', source: expect.objectContaining({ code: right.code }),
      recipe: [expect.objectContaining({ recipeId: 'recipe', norm: '0.25', resource: expect.objectContaining({ code: 'R-001' }) })] }),
  ]) })));
});

it.each([true, false])('keeps an explicit shifr ahead of ShNQ and model fallbacks (catalogue hit: %s)', async exists => {
  const code = 'E6-1-1-22';
  const requested = { ...work, id: 'requested', code };
  const similar = { ...work, id: 'similar', code: code + '1' };
  const catalog = { ...katalog, allWorks: () => exists ? [similar, requested] : [similar] };
  const requests: string[] = [];
  vi.mocked(fetch).mockImplementation(async (url, init) => {
    if (String(url).startsWith('/api/normativ-qidir?')) {
      requests.push('shnq');
      return Response.json({ ok: true, natijalar: [] });
    }
    const { amal } = JSON.parse(String(init?.body));
    requests.push(amal);
    if (amal !== 'suhbat') return Response.json({ ok: true, tanlovlar: [] });
    return Response.json({ ok: true, javob: 'Shifr tekshirildi', savollar: [], ishlar: [
      { id: 'w1', bolim: 'Asos', tavsif: 'Beton tayyorlov', qidiruv: [code], birlik: 'м3', hajmIfoda: '2', holat: 'TAYYOR' },
    ] });
  });
  const command = vi.fn(() => true);
  render(<SmetaAiChat doc={emptyDoc('d')} katalog={catalog} kompaniyaId={7} command={command} newId={() => 'x'} />);
  fireEvent.change(screen.getByLabelText('Smetachiga xabar'), { target: { value: code } });
  fireEvent.click(screen.getByRole('button', { name: 'Yuborish' }));
  const add = await screen.findByRole('button', { name: new RegExp(`Tayyorlarini smetaga qo‘shish \\(${exists ? 1 : 0}\\)`) });
  expect((add as HTMLButtonElement).disabled).toBe(!exists);
  expect(requests).toContain('suhbat');
  expect(requests).not.toContain('shnq');
  expect(requests).not.toContain('tanla');
  expect(command).not.toHaveBeenCalled();
});

it('the operator can search and select a norm outside the AI shortlist without changing the estimate', async () => {
  const commands = vi.fn(() => true);
  const extra = { ...work, id: 'outside', code: 'E6-1-1-22', name: 'BOSHQA NORMA' };
  const searchable = { ...katalog, search: (q: string, page: number) => q === 'E6-1-1-22'
    ? { rows: page === 0 ? [extra] : [], total: 1 } : katalog.search(q, page) };
  render(<SmetaAiChat doc={emptyDoc('d')} katalog={searchable} kompaniyaId={7} command={commands} newId={() => 'x'} />);
  fireEvent.change(screen.getByLabelText('Smetachiga xabar'), { target: { value: 'podbetonka B7.5' } });
  fireEvent.click(screen.getByRole('button', { name: 'Yuborish' }));
  await screen.findByDisplayValue('48*0,6*0,1');
  fireEvent.change(screen.getByLabelText('Norma kodi yoki nomi'), { target: { value: 'E6-1-1-22' } });
  fireEvent.click(screen.getByRole('button', { name: 'Qidirish' }));
  fireEvent.click(screen.getByRole('button', { name: /BOSHQA NORMA/ }));
  expect(screen.getByDisplayValue(/E6-1-1-22.*BOSHQA NORMA/)).toBeTruthy();
  expect(screen.getByText('Normaning ish tarkibi (manba bo‘yicha)')).toBeTruthy();
  expect(commands).not.toHaveBeenCalled();
});

it('describes work in words → grounded normative work, quantity computed by code → one batch into the estimate', async () => {
  const cmds: StudioCommand[] = [];
  let n = 0;
  render(<SmetaAiChat doc={emptyDoc('d')} katalog={katalog} kompaniyaId={7} command={c => { cmds.push(c); return true; }} newId={() => 'id' + ++n} />);
  fireEvent.change(screen.getByLabelText('Smetachiga xabar'), { target: { value: 'Fundament qilindi, podbetonka quyildi, 48×0,6×0,1' } });
  fireEvent.click(screen.getByRole('button', { name: 'Yuborish' }));
  await screen.findByText(/Fundamentni 3 ishga ajratdim/);
  expect(screen.getByText(/Armatura necha tonna\?/)).toBeTruthy();
  await waitFor(() => expect(screen.getByText('= 2,88 м3')).toBeTruthy());
  expect(calls.map(c => c.amal).filter(a => a !== 'xotira' && a !== 'tajriba_yoz')).toEqual(['suhbat', 'tanla']);
  fireEvent.click(screen.getByRole('button', { name: /Tayyorlarini smetaga qo‘shish \(1\)/ }));
  await waitFor(() => expect(cmds).toHaveLength(1));
  const batch = cmds[0] as Extract<StudioCommand, { type: 'BATCH' }>;
  expect(batch.type).toBe('BATCH');
  expect(batch.commands.map(c => c.type)).toEqual(['ADD_SECTION', 'ADD_OCCURRENCE']);
  expect((batch.commands[1] as Extract<StudioCommand, { type: 'ADD_OCCURRENCE' }>).quantity).toBe('2.88');
});

it('editing the formula recomputes the quantity; an invalid formula blocks adding', async () => {
  render(<SmetaAiChat doc={emptyDoc('d')} katalog={katalog} kompaniyaId={7} command={() => true} newId={() => 'x'} />);
  fireEvent.change(screen.getByLabelText('Smetachiga xabar'), { target: { value: 'podbetonka' } });
  fireEvent.click(screen.getByRole('button', { name: 'Yuborish' }));
  const f = await screen.findByDisplayValue('48*0,6*0,1');
  fireEvent.change(f, { target: { value: '50*0,6*0,1' } });
  expect(screen.getByText('= 3 м3')).toBeTruthy();
  fireEvent.change(f, { target: { value: 'alert(1)' } });
  expect(screen.getByText('formula noto‘g‘ri')).toBeTruthy();
  expect((screen.getByRole('button', { name: /Tayyorlarini smetaga qo‘shish \(0\)/ }) as HTMLButtonElement).disabled).toBe(true);
});

it('a follow-up prose-only reply does not erase previously grounded works', async () => {
  render(<SmetaAiChat doc={emptyDoc('d')} katalog={katalog} kompaniyaId={7} command={() => true} newId={() => 'x'} />);
  fireEvent.change(screen.getByLabelText('Smetachiga xabar'), { target: { value: 'podbetonka 48×0,6×0,1' } });
  fireEvent.click(screen.getByRole('button', { name: 'Yuborish' }));
  await screen.findByDisplayValue('48*0,6*0,1');
  await waitFor(() => expect((screen.getByRole('button', { name: 'Yuborish' }) as HTMLButtonElement).disabled).toBe(true));
  vi.mocked(fetch).mockResolvedValueOnce(new Response(JSON.stringify({ ok: true, tushunildi: true, javob: 'Takliflar saqlangan', savollar: [], ishlar: [] })));
  fireEvent.change(screen.getByLabelText('Smetachiga xabar'), { target: { value: 'Qani smetani ber' } });
  fireEvent.click(screen.getByRole('button', { name: 'Yuborish' }));
  await screen.findByText('Takliflar saqlangan');
  expect(screen.getByDisplayValue('48*0,6*0,1')).toBeTruthy();
  expect(screen.getByRole('button', { name: /Tayyorlarini smetaga qo‘shish \(1\)/ })).toBeTruthy();
});

it('one clear work with its quantity skips the model reply and is added without another click', async () => {
  const right = { ...work, code: 'E6-1-1-3', name: 'ПОДГОТОВКА БЕТОННАЯ', tableCode: 'E6-1-1' };
  const catalog = {
    ...katalog, allWorks: () => [right],
    detail: () => ({ work: right, workCodeAmbiguous: false, recipeCount: 1, recipes: [
      { id: 'recipe', resourceStatus: 'EXACT', norm: '0.25', candidates: [{ code: 'R-001', name: 'Synthetic resource' }], candidateCount: 1, prices: [], priceCount: 0 },
    ] }),
  } as unknown as AiKatalog;
  const command = vi.fn((_c: StudioCommand) => true);
  let id = 0;
  render(<SmetaAiChat doc={emptyDoc('d')} katalog={catalog} kompaniyaId={7} command={command} newId={() => 'id' + ++id} />);
  fireEvent.change(screen.getByLabelText('Smetachiga xabar'), { target: { value: 'Podbetonka quyish 8 m³' } });
  fireEvent.click(screen.getByRole('button', { name: 'Yuborish' }));
  await waitFor(() => expect(command).toHaveBeenCalledWith(expect.objectContaining({ type: 'BATCH' })));
  expect(calls.some(c => c.amal === 'suhbat')).toBe(false);
  await screen.findByText(/1 ta ish smetaga qo‘shildi/);
});

it('biriktirilgan jadvalni suhbatga yubormasdan ishlar ro‘yxati oynasiga beradi; rasmda bunday tugma yo‘q', async () => {
  const onRoyxat = vi.fn();
  render(<SmetaAiChat doc={emptyDoc('d')} katalog={katalog} kompaniyaId={7} command={() => true} newId={() => 'x'} onRoyxat={onRoyxat} />);
  const kirish = screen.getByLabelText('Loyiha hujjati');
  fireEvent.change(kirish, { target: { files: [new File(['x'], 'rasm.png')] } });
  await screen.findByText(/rasm\.png/);
  expect(screen.queryByRole('button', { name: 'AI’siz ro‘yxat qilib o‘qish' })).toBeNull();
  const fayl = new File(['x'], 'ishlar.pdf');
  fireEvent.change(kirish, { target: { files: [fayl] } });
  await screen.findByText(/ishlar\.pdf/);
  fireEvent.click(screen.getByRole('button', { name: 'AI’siz ro‘yxat qilib o‘qish' }));
  expect(onRoyxat).toHaveBeenCalledWith(fayl);
  expect(screen.queryByText(/ishlar\.pdf/)).toBeNull();
  expect(calls.some(c => c.amal === 'suhbat')).toBe(false);
});
