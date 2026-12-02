import { act, fireEvent, render, screen, cleanup } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { SmetaAiChat } from './SmetaAiChat';
import { emptyDoc } from '../../lib/smeta-studio/model';
import type { AiKatalog } from '../../lib/smeta-ai/worker';
import { friksiyaTozala, friksiyaYubor } from '../../lib/osuvchi/friksiya';

const api = vi.hoisted(() => ({ chat: vi.fn(), pick: vi.fn(), usage: vi.fn(), friction: vi.fn() }));
vi.mock('../../api/smeta-ai', () => ({ smetachiSuhbat: api.chat, smetachiTanla: api.pick, smetaResursAmaliyoti: api.usage, smetaXotirasi: async () => ({ yozuvlar: [], superadmin: false }), smetaXotiraYoz: async () => true, smetaTajribaYoz: async () => ({ ok: true, yozildi: 0 }) }));
vi.mock('../../i18n/til', () => ({ t: (s: string, v?: Record<string, number>) => s.startsWith('Kompaniya:') ? s.replace('{n}', String(v?.n)).replace('{total}', String(v?.total)) : s }));
vi.mock('../../umumiy/ui/ModelChip', () => ({ ModelChip: () => null }));
vi.mock('../../api/t2-osuvchi', () => ({ osuvchiYoz: api.friction }));
afterEach(() => { cleanup(); localStorage.clear(); friksiyaTozala(); vi.resetAllMocks(); });

it('separates restored proposals and rejects late replies after a catalogue source switch', async () => {
  const revision = '66bb1a23bd18c63006d447b5';
  const catalog = (rev: string): AiKatalog => ({ manifest:{revision:rev}, search:()=>({rows:[],total:0}),unit:()=>null,load:async()=>{},tableLabel:()=>null,detail:()=>{throw new Error('unused');} });
  localStorage.setItem('smeta-ai:1:same', JSON.stringify({xabarlar:[{rol:'user',matn:'Legacy conversation'}],ishlar:[]}));
  localStorage.setItem(`smeta-ai:1:same:norm-library:${revision}`, JSON.stringify({xabarlar:[{rol:'user',matn:'Library conversation'}],ishlar:[]}));
  let finish!: (v: unknown) => void;
  api.chat.mockImplementation(() => new Promise(resolve=>{finish=resolve;}));
  const props={doc:emptyDoc('same'),kompaniyaId:1,command:vi.fn(),newId:()=> 'id'};
  const {rerender}=render(<SmetaAiChat {...props} katalog={catalog('old')}/>);
  expect(screen.getByText('Legacy conversation')).toBeTruthy();
  fireEvent.change(screen.getByRole('textbox',{name:'Smetachiga xabar'}),{target:{value:'fundament'}});
  fireEvent.click(screen.getByRole('button',{name:'Yuborish'}));
  rerender(<SmetaAiChat {...props} katalog={catalog(revision)}/>);
  expect(screen.getByText('Library conversation')).toBeTruthy();
  expect(screen.queryByText('Legacy conversation')).toBeNull();
  await act(async()=>finish({ok:true,tushunildi:true,javob:'OLD SOURCE REPLY',savollar:[],ishlar:[]}));
  expect(screen.queryByText('OLD SOURCE REPLY')).toBeNull();
  expect(localStorage.getItem('smeta-ai:1:same')).toContain('Legacy conversation');
  expect(props.command).not.toHaveBeenCalled();
});

it('late old-company reply cannot enter the new conversation', async () => {
  let resolve!: (v: unknown) => void;
  api.chat.mockImplementation(() => new Promise(r => { resolve = r; }));
  const props = { doc: emptyDoc('same'), katalog: null, command: vi.fn(), newId: () => 'id' };
  const { rerender } = render(<SmetaAiChat {...props} kompaniyaId={1} />);
  fireEvent.change(screen.getByRole('textbox', { name: 'Smetachiga xabar' }), { target: { value: 'fundament' } });
  fireEvent.click(screen.getByRole('button', { name: 'Yuborish' }));
  rerender(<SmetaAiChat {...props} kompaniyaId={2} />);
  await act(async () => resolve({ ok: true, tushunildi: true, javob: 'OLD SECRET', savollar: [], ishlar: [] }));
  expect(screen.queryByText('OLD SECRET')).toBeNull();
  expect(screen.queryByText('fundament')).toBeNull();
  expect(props.command).not.toHaveBeenCalled();
});

it('restored company-scoped conversation survives the initial save effect', () => {
  localStorage.setItem('smeta-ai:1:same', JSON.stringify({ xabarlar: [{ rol: 'user', matn: 'Saved work' }], ishlar: [] }));
  render(<SmetaAiChat doc={emptyDoc('same')} katalog={null} kompaniyaId={1} command={() => true} newId={() => 'id'} />);
  expect(screen.getByText('Saved work')).toBeTruthy();
  expect(localStorage.getItem('smeta-ai:1:same')).toContain('Saved work');
});

it('restored conditional and unprovided material proposals cannot remain ready', () => {
  localStorage.setItem('smeta-ai:1:same', JSON.stringify({ xabarlar: [{ rol: 'user', matn: 'Podbetonka qalinligi 10 sm' }], ishlar: [{
    id: 'w1', bolim: 'Fundament', tavsif: 'Podbetonka', qidiruv: ['Бетонная подготовка'], birlik: 'м3', hajmIfoda: '48*0.6*0.1',
    hajmIzoh: 'agar kengligi fundamentga teng bo‘lsa', material: 'Бетон B7.5', holat: 'TAYYOR', nomzodlar: [],
    tanlangan: { workId: '1', kod: 'E6', nom: 'n', birlik: '100М3', sabab: 'mos' } }] }));
  render(<SmetaAiChat doc={emptyDoc('same')} katalog={null} kompaniyaId={1} command={() => true} newId={() => 'id'} />);
  expect((screen.getByRole('button', { name: 'Tayyorlarini smetaga qo‘shish ({n})' }) as HTMLButtonElement).disabled).toBe(true);
});

it('loads usage on demand for a manually selected norm and does not turn an unavailable platform count into zero', async () => {
  localStorage.setItem('smeta-ai:1:same', JSON.stringify({ ishlar: [{
    id: 'w1', bolim: 'Fundament', tavsif: 'Podbetonka', qidiruv: ['Бетонная подготовка'], birlik: 'м3',
    hajmIfoda: '1', material: null, holat: 'TAYYOR', nomzodlar: [],
    tanlangan: { workId: '1', kod: 'E06-01-001-1', nom: 'Бетонная подготовка', birlik: '100М3', sabab: 'manual', qolda: true },
  }] }));
  api.usage.mockResolvedValue({ ok: true, amaliyot: { kompaniya_ishlari: 3, tizim_ishlari: 7,
    koeflar: [{ koef: 'К-8', kompaniya: 1, tizim: null }],
    resurslar: [{ kod: 'R-01', kompaniya: 2, tizim: null }] } });
  render(<SmetaAiChat doc={emptyDoc('same')} katalog={null} kompaniyaId={1} command={vi.fn()} newId={() => 'id'} />);

  const disclosure = screen.getByText('Smetalarda qo‘llanishi').closest('details')!;
  expect(api.usage).not.toHaveBeenCalled();
  disclosure.open = true;
  expect(await screen.findByText('E06-01-001-1 · Kompaniya: 3 ta · Tizim bo‘yicha: 7 ta ish qatori')).toBeTruthy();
  expect(screen.getByText('R-01 · Kompaniya: 2 ta ish qatori')).toBeTruthy();
  expect(screen.getByText('К-8 · Kompaniya: 1 ta ish qatori')).toBeTruthy();
  expect(api.usage).toHaveBeenCalledExactlyOnceWith(1, 'E06-01-001-1');
  expect(api.pick).not.toHaveBeenCalled();
});

it('reports a search without candidates to platform quality counters without sending the work description', async () => {
  api.chat.mockResolvedValue({ ok: true, tushunildi: true, javob: 'Hisobni tekshiring', savollar: [], ishlar: [{
    id: 'w1', bolim: 'Test', tavsif: 'Maxfiy ish tavsifi', qidiruv: ['Sinov norma'], birlik: 'м3',
    hajmIfoda: '1', material: null, holat: 'TAYYOR',
  }] });
  // A missing catalogue never runs matching and is tracked separately from a failed catalogue search.
  api.friction.mockResolvedValue({ ok: true });
  render(<SmetaAiChat doc={emptyDoc('same')} katalog={null} kompaniyaId={1} command={vi.fn()} newId={() => 'id'} />);
  fireEvent.change(screen.getByRole('textbox', { name: 'Smetachiga xabar' }), { target: { value: 'Maxfiy foydalanuvchi xabari' } });
  fireEvent.click(screen.getByRole('button', { name: 'Yuborish' }));
  await screen.findByText('Maxfiy ish tavsifi');
  await friksiyaYubor(1);
  const [request] = api.friction.mock.calls[0];
  expect(request).toMatchObject({ kompaniyaId: 1, amal: 'friksiya_yubor', yuk: { qatorlar: [
    { s: 'smeta-studio', a: 'suhbat-qidiruv', h: 'boshlandi' },
    { h: 'xato', k: 'KATALOG_YOQ', o: 1 },
    { h: 'tugadi' },
  ] } });
  expect(JSON.stringify(request)).not.toMatch(/Maxfiy|Sinov norma/);
});
