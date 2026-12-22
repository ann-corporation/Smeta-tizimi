import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';

const toastMock = vi.hoisted(() => vi.fn());
vi.mock('../../umumiy/ui/Toast', () => ({ toast: toastMock }));
const tasdiqMock = vi.hoisted(() => vi.fn(async () => true));
vi.mock('../../umumiy/ui/Tasdiq', () => ({ tasdiqSora: tasdiqMock }));
import { _tilniTestdaQoy } from '../../i18n/til';
import { vebRoyxatTekshir } from '../../api/veb-sessiyalar';
import { SessiyaKarta } from './XavfsizlikKartalar';
import { chiz } from './test-yordam';

const ID1 = '11111111-1111-4111-8111-111111111111';
const ID2 = '22222222-2222-4222-8222-222222222222';
const VEB = [
  { id: ID1, brauzer: 'Chrome', os: 'Windows', yaratildi: 1, oxirgi_kirish: 2, tugaydi: 9e12, joriy: true },
  { id: ID2, brauzer: 'Firefox', os: 'Linux', yaratildi: 1, oxirgi_kirish: 1_700_000_000_000, tugaydi: 9e12, joriy: false },
];
const SESS = { boshlangan: '2026-10-01T00:00:00Z', tugaydi: '2026-11-01T00:00:00Z' };

let post: Array<Record<string, unknown>> = [];
function server(get: () => unknown) {
  post = [];
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    if (url === '/api/sessiyalar' && init?.method === 'POST') { post.push(JSON.parse(String(init.body))); return { ok: true, status: 200, json: async () => ({ ok: true, soni: 1 }) } as Response; }
    if (url === '/api/sessiyalar') { const b = get(); return { ok: b !== null, status: b !== null ? 200 : 404, json: async () => b } as Response; }
    return { ok: false, status: 404, json: async () => ({ ok: false }) } as Response;
  }));
}
beforeEach(() => { toastMock.mockClear(); tasdiqMock.mockClear(); _tilniTestdaQoy('uz'); });
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe('vebRoyxatTekshir (API boundary)', () => {
  it('a response with only { ok: true } or a non-array list is "unavailable", never a crash', () => {
    expect(vebRoyxatTekshir({ ok: true })).toBeNull();
    expect(vebRoyxatTekshir({ ok: true, veb_sessiyalar: 'x' })).toBeNull();
    expect(vebRoyxatTekshir({ ok: false, veb_sessiyalar: [] })).toBeNull();
    expect(vebRoyxatTekshir(null)).toBeNull();
    expect(vebRoyxatTekshir({ ok: true, veb_sessiyalar: [] })).toEqual([]);
  });
  it('drops malformed rows and never exposes unknown fields', () => {
    const r = vebRoyxatTekshir({ ok: true, veb_sessiyalar: [{ id: 'bad' }, null, { ...VEB[1], token: 'secret', seans_hash: 'h' }] })!;
    expect(r).toHaveLength(1); expect(JSON.stringify(r)).not.toMatch(/secret|seans_hash/);
  });
});

describe('SessiyaKarta — web sessions', () => {
  it('lists the other browsers, ends one after confirmation, then reloads the list', async () => {
    server(() => ({ ok: true, sessiyalar: [], veb_sessiyalar: VEB }));
    chiz(<SessiyaKarta sessiya={SESS} />);
    expect(await screen.findByText('Firefox · Linux')).toBeTruthy();
    expect(screen.queryByText('Chrome · Windows')).toBeNull(); // the current one is the «Shu qurilma» row
    fireEvent.click(screen.getByRole('button', { name: 'Sessiyani yopish: Firefox · Linux' }));
    await waitFor(() => expect(post).toHaveLength(1));
    expect(post[0]).toMatchObject({ amal: 'veb_bekor', id: ID2 });
    expect(post[0].operation_id).toMatch(/^[0-9a-f-]{36}$/);
    expect(post[0]).not.toHaveProperty('foydalanuvchi_id');
    await waitFor(() => expect(toastMock).toHaveBeenCalledWith('Sessiya yopildi.', 'ok'));
  });
  it('declining the confirmation sends nothing', async () => {
    server(() => ({ ok: true, sessiyalar: [], veb_sessiyalar: VEB }));
    tasdiqMock.mockResolvedValueOnce(false);
    chiz(<SessiyaKarta sessiya={SESS} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Sessiyani yopish: Firefox · Linux' }));
    await waitFor(() => expect(tasdiqMock).toHaveBeenCalled());
    expect(post).toHaveLength(0);
  });
  it('no other browser: says so; the new-device notice is announced', async () => {
    server(() => ({ ok: true, sessiyalar: [], veb_sessiyalar: [VEB[0]] }));
    chiz(<SessiyaKarta sessiya={SESS} />);
    expect(await screen.findByText('Boshqa qurilmada kirilmagan.')).toBeTruthy();
    expect(screen.getByText('Yangi qurilmadan kirilsa, sizga bildirishnoma keladi.')).toBeTruthy();
  });
  it('server not updated (no veb_sessiyalar): the old card is unchanged', async () => {
    server(() => ({ ok: true, sessiyalar: [] }));
    chiz(<SessiyaKarta sessiya={SESS} />);
    expect(await screen.findByText(/Qurilmalar ro‘yxati yuritilmaydi/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Boshqa barcha qurilmalardan chiqish' })).toBeTruthy();
    expect(screen.queryByText('Kirilgan boshqa qurilmalar')).toBeNull();
  });
});
