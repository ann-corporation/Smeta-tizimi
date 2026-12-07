import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { webcrypto } from 'node:crypto';
import type { KasbIshchi } from '../../api/t2-agent-ish';
import type { YordamchiUlanish } from './yordamchi/ishlov';

type Opts = { matn?: (jami: string) => void; signal?: AbortSignal };
const state = vi.hoisted(() => ({ oqim: vi.fn() }));
vi.mock('idb-keyval', () => ({ createStore: () => ({}), get: async () => undefined, update: async () => undefined }));
vi.mock('../../api/t2-agent-ish', () => ({ niyatLlmOl: vi.fn(), suhbatRoyxatOl: async () => [], suhbatServerdanOl: async () => null,
  suhbatServerga: vi.fn(), tizimYordamSavol: vi.fn(), kasbSavolOqim: state.oqim }));
vi.mock('../../api/jarvis-suhbat-sync', () => ({ syncJarvisConversation: async () => null,
  mutateJarvisConversation: async () => ({ status: 'failed' }), appendJarvisMessages: async () => ({ etag: 'b'.repeat(32) }), jarvisConversationPage: async () => null }));
vi.mock('./AiBaho', () => ({ AiBaho: () => null }));
vi.mock('./AiHarakatKarta', () => ({ AiHarakatKarta: () => null }));
vi.mock('../../lib/yordamchi/niyat', () => ({ niyatAniqla: () => ({ tur: 'nomalum', yaqin: [] }) }));
vi.mock('../../lib/yordamchi/niyat-llm', () => ({ niyatLlmGaMosmi: () => false }));
import { AiChat } from './AiChat';

const helper = { sahifalar: [], obyektlar: [], joriyObyekt: null, motor: { holat: 'tayyor' } } as unknown as YordamchiUlanish;
const role = { rol: 'pto', profil: 'pto', nom: 'Synthetic', vazifa: 'Synthetic', kategoriyalar: [], namuna_savollar: [], taqiq_izoh: '', boshqalar: [] } as KasbIshchi;
const view = () => <MemoryRouter><AiChat kompaniyaId={17} foydalanuvchiId={7} kasb={role} sahifa="/admin" generatsiya={0} yordamchi={helper} /></MemoryRouter>;
const ask = async (text: string) => {
  await waitFor(() => expect((screen.getByRole('textbox') as HTMLTextAreaElement).readOnly).toBe(false));
  fireEvent.change(screen.getByRole('textbox'), { target: { value: text } }); fireEvent.keyDown(screen.getByRole('textbox'), { key: 'Enter' });
};
beforeEach(() => {
  state.oqim.mockReset(); vi.stubGlobal('indexedDB', {}); vi.stubGlobal('crypto', webcrypto);
  sessionStorage.clear(); localStorage.clear(); Element.prototype.scrollIntoView = vi.fn();
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

it('«yozmoqda» holati darrov; tokenlar o‘sib boradi; yakunda server javobi matnni almashtiradi', async () => {
  let opts!: Opts; let finish!: (v: unknown) => void;
  state.oqim.mockImplementation((_k: number, _s: string, o: Opts) => { opts = o; return new Promise((r) => { finish = r; }); });
  render(view()); await ask('Omborda sement qancha?');
  expect(await screen.findByTestId('jarvis-yozmoqda')).toBeTruthy();
  await waitFor(() => expect(opts).toBeDefined());
  act(() => opts.matn!('Omborda 10'));
  expect(screen.getByText(/Omborda 10/, { selector: 'p' })).toBeTruthy();
  expect(screen.queryByTestId('jarvis-yozmoqda')).toBeNull();
  expect(screen.getByTestId('jarvis-kursor')).toBeTruthy();
  act(() => opts.matn!('Omborda 10 t sement bor.'));
  expect(screen.getByText('Omborda 10 t sement bor.', { selector: 'p' })).toBeTruthy();
  act(() => opts.matn!(''));            // server «tozala» dedi
  expect(screen.queryByText(/Omborda 10/, { selector: 'p' })).toBeNull();
  await act(async () => { finish({ ok: true, javob: 'Yakuniy javob' }); });
  expect(await screen.findByText('Yakuniy javob', { selector: 'p' })).toBeTruthy();
  expect(screen.queryByTestId('jarvis-kursor')).toBeNull();
});

it('kutilmagan holat: matn bo‘laklari kelmasa ham (oqimsiz provider) yakun javobi ko‘rinadi', async () => {
  state.oqim.mockImplementation(async () => ({ ok: true, javob: 'Oddiy javob' }));
  render(view()); await ask('Salom dunyo');
  expect(await screen.findByText('Oddiy javob', { selector: 'p' })).toBeTruthy();
});

it('to‘xtatish tugmasi va unmount so‘rovni bekor qiladi', async () => {
  let opts!: Opts;
  state.oqim.mockImplementation((_k: number, _s: string, o: Opts) => { opts = o; return new Promise(() => undefined); });
  const { unmount } = render(view()); await ask('Omborda sement qancha?');
  await waitFor(() => expect(opts).toBeDefined());
  fireEvent.click(await screen.findByRole('button', { name: 'To‘xtatish' }));
  expect(opts.signal!.aborted).toBe(true);
  unmount();
});
