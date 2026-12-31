/**
 * Server kutilmagan shaklda javob bersa (`{ok:true, qatorlar:[]}`) sahifa QULAMAYDI. 2026-12-31 da hamma native asbob shu javob bilan ochib ko'rilgan:
 * Holatdan tashqari quyidagi 8 ta sahifa «Cannot read properties of undefined» bilan yiqilardi. Sabab — `src/api/*` javobni tekshirmay `as` bilan olardi;
 * endi shakl o'sha yerda tekshiriladi (`javob-shakli.ts`) va sahifa «o'qilmadi» deydi.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ComponentType } from 'react';
import { SahifaChegarasi } from '../../umumiy/ui/XatoChegarasi';
import HujjatMaydoni from '../../hujjat-maydoni/HujjatMaydoni';
import HujjatAylanish from '../../admin/zakazchik/HujjatAylanish';
import BozorSorov from '../../admin/bozor/BozorSorov';
import BozorKabinet from '../../admin/bozor/BozorKabinet';
import BozorModeratsiya from '../../admin/bozor/BozorModeratsiya';
import Mutaxassis from '../../admin/sahifalar/Mutaxassis';
import TenderOchiqBoshqaruv from '../../admin/tender/TenderOchiqBoshqaruv';
import TenderSahifa from '../../admin/tender/TenderSahifa';
import { BolimlarTab } from '../../admin/components/BolimlarTab';
import { FaylYon } from '../../hujjat-maydoni/FaylYon';
import { TenderTahrir } from '../../admin/tender/TenderTahrir';

const K = vi.hoisted(() => ({ joriy: { id: 1, nom: 'Sinov MChJ', turi: 'tashkilot' }, globalRejim: false, foydalanuvchi: { id: 1, ism: 'Sinov' }, platformRole: 'superadmin', royxat: [], bor: () => true, ruxsat: () => true }));
vi.mock('../../umumiy/kontekst/KompaniyaKontekst', async (orig) => ({ ...(await orig<object>()), useKompaniya: () => K }));

let xatolar: string[] = [];
beforeEach(() => {
  xatolar = [];
  vi.spyOn(console, 'error').mockImplementation((...a: unknown[]) => { if (String(a[0]).startsWith('[XatoChegarasi')) xatolar.push(String((a[1] as Error)?.message)); });
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

const BolimlarOyna: ComponentType = () => <BolimlarTab kompaniyaId={1} />;
/** [nomi, sahifa, qo'shimcha ochiladigan tab] */
const SAHIFALAR: [string, ComponentType, RegExp?][] = [
  ['Disk', HujjatMaydoni, /^Ulashilgan$/], ['Hujjat aylanishi', HujjatAylanish], ['Bozordan narx so‘rash', BozorSorov], ['Bozor kabineti', BozorKabinet],
  ['Bozor moderatsiyasi', BozorModeratsiya], ['Mening xizmatlarim', Mutaxassis], ['Ochiq tender', TenderOchiqBoshqaruv], ['Tender', TenderSahifa, /^Tahlil$/], ['Bo‘limlar', BolimlarOyna],
];
const JAVOBLAR: [string, unknown][] = [
  ['bo‘sh ro‘yxat', { ok: true, qatorlar: [], natija: { ok: true, qatorlar: [] } }], ['yolg‘iz ok', { ok: true, natija: { ok: true } }], ['natija null', { ok: true, natija: null }],
];

describe.each(JAVOBLAR)('kutilmagan server javobi: %s', (_nom, javob) => {
  it.each(SAHIFALAR)('%s — qulamaydi', async (_s, Sahifa, tab) => {
    const f = vi.fn(async () => new Response(JSON.stringify(javob), { status: 200, headers: { 'content-type': 'application/json' } }));
    vi.stubGlobal('fetch', f);
    const kut = async () => { await new Promise((ok) => setTimeout(ok, 40)); };
    const r = render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><MemoryRouter><SahifaChegarasi><Sahifa /></SahifaChegarasi></MemoryRouter></QueryClientProvider>);
    await waitFor(() => expect(f).toHaveBeenCalled());
    await kut();
    if (tab) {
      const b = [...r.container.querySelectorAll<HTMLElement>('button,[role=tab]')].find((x) => tab.test(x.textContent?.trim() ?? ''));
      expect(b, 'tab topildi').toBeTruthy();
      const oldin = f.mock.calls.length;
      fireEvent.click(b!);
      await waitFor(() => expect(f.mock.calls.length).toBeGreaterThan(oldin));
      await kut();
    }
    expect(xatolar).toEqual([]);
    expect(r.container.textContent).not.toContain('Sahifani ko‘rsatib bo‘lmadi');
  });
});

/** O'qilmagan ro'yxat «bo'sh» deb ko'rsatilmaydi: odam «shikoyat yo'q», «izoh yo'q» deb noto'g'ri xulosa qilmasin. */
describe('noto‘g‘ri javob «bo‘sh» emas, «o‘qilmadi»', () => {
  const server = (j: (u: string, b: Record<string, unknown>) => unknown) => vi.stubGlobal('fetch', vi.fn(async (u: string, i?: RequestInit) => {
    let b: Record<string, unknown> = {}; try { b = JSON.parse(String(i?.body ?? '{}')); } catch { /* bo'sh */ }
    return new Response(JSON.stringify(j(String(u), b)), { status: 200, headers: { 'content-type': 'application/json' } });
  }));
  const chiz = (el: React.ReactNode) => render(<QueryClientProvider client={new QueryClient()}><MemoryRouter>{el}</MemoryRouter></QueryClientProvider>);
  it('moderatsiya', async () => {
    server(() => ({ ok: true, natija: { ok: true } })); chiz(<BozorModeratsiya />);
    expect((await screen.findByRole('alert')).textContent).toContain('Ro‘yxat yuklanmadi.');
    expect(screen.queryByText('Shikoyat qilingan e‘lon yo‘q.')).toBeNull();
  });
  it('kabinet: profil maydoni yo‘q — abadiy «Yuklanmoqda…» emas', async () => {
    server(() => ({ ok: true, natija: { ok: true } })); chiz(<BozorKabinet />);
    expect((await screen.findByRole('alert')).textContent).toContain('Kabinet ochilmadi');
  });
  it('kabinet: profil bor, ro‘yxatlar o‘qilmadi', async () => {
    server((_u, b) => ({ ok: true, natija: b.amal === 'profil_ol' ? { ok: true, profil: { nom: 'Sinov', tur: 'yakka' } } : { ok: true } })); chiz(<BozorKabinet />);
    fireEvent.click(await screen.findByRole('tab', { name: /Takliflarim/ }));
    expect(screen.getByRole('alert').textContent).toContain('Ro‘yxat yuklanmadi.');
    fireEvent.click(screen.getByRole('tab', { name: /Ochiq so‘rovlar/ }));
    expect(screen.getByRole('alert')).toBeTruthy(); expect(screen.queryByText(/^Hozircha/)).toBeNull();
  });
  it('Disk fayl paneli: izoh va faoliyat', async () => {
    server(() => ({ ok: true }));
    chiz(<FaylYon fayl={{ id: 1, nom: 'a.pdf', bayt: 1, versiya: 1 } as never} daraja={5} kompaniyaId={1} papkalar={[]} yol={[]} onYop={() => undefined} onOzgardi={() => undefined} onYuklash={async () => ({ ok: true })} />);
    for (const nom of ['Versiyalar', 'Izohlar', 'Faoliyat']) { fireEvent.click(screen.getByRole('tab', { name: nom })); expect((await screen.findByRole('alert')).textContent).toContain('Ma’lumot o‘qilmadi'); }
    expect(screen.queryByText('Izoh yo‘q.')).toBeNull();
  });
  it('tender qoralamasi: yetkazuvchilar o‘qilmadi — «aloqa yo‘q» deyilmaydi', async () => {
    server(() => ({ ok: true, natija: { ok: true }, qatorlar: [] }));
    chiz(<TenderTahrir ochiq kompaniyaId={1} tahrir={null} onYop={() => undefined} onSaqlandi={() => undefined} />);
    fireEvent.click(screen.getByLabelText('Taklif qilingan yetkazuvchilar'));
    expect((await screen.findByRole('alert')).textContent).toContain('Yetkazuvchilar ro‘yxati o‘qilmadi');
    expect(screen.queryByText(/Faol aloqadagi yetkazuvchi yo‘q/)).toBeNull();
  });
});
