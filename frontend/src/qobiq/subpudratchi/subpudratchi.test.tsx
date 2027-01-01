/** Subpudratchi ish joyi: holat, aniqlash, «Mening ishlarim», izohlar va ulashish sukuti. Ma'lumot sintetik. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { ishHolati, tolanganJuftlar } from '../../lib/subpudratchi/ishHolati';
import { kozgusizSon, subpudratchiIshJoyi, useOzObyektSoni } from './aniqlash';
import { profillar } from '../tomon/asbobProfil';
import { MeningIshlarim } from './MeningIshlarim';
import { SubEslatma, SubObyektsizKontekst } from './SubEslatma';
import { BoshHolatYol } from '../../components/modullarim/BoshHolatYol';
import { ObyektUlash } from '../../components/ulash/ObyektUlash';
import type { Aloqa } from '../../api/t2-tomon';
import type { SubAktQisqa, SubTolovQator } from '../../api/t2-sub';

const json = (d: unknown) => new Response(JSON.stringify(d), { status: 200 });
let javoblar: Record<string, unknown> = {};
beforeEach(() => {
  javoblar = {};
  vi.stubGlobal('fetch', vi.fn(async (url: string) => {
    const b = new URL(url, 'http://x').searchParams.get('bolim') ?? '';
    return json(javoblar[b] ?? { ok: true });
  }));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

const qur = (x: ReactNode) => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><MemoryRouter>{x}</MemoryRouter></QueryClientProvider>);
const aloqa = (men_rol: string, holat = 'faol') => ({ id: 1, men_rol, holat }) as Aloqa;
const qator = { hajm: 100, qabul_hajm: 0, kutilayotgan_hajm: 0, qoralama_hajm: 0 };

describe('ish holati', () => {
  it('topshirilgan -> bajarilmoqda -> yuborilgan -> qabul -> to‘langan', () => {
    expect(ishHolati(qator, false)).toBe('topshirilgan');
    expect(ishHolati({ ...qator, qoralama_hajm: 5 }, false)).toBe('bajarilmoqda');
    expect(ishHolati({ ...qator, qabul_hajm: 40 }, true)).toBe('bajarilmoqda');
    expect(ishHolati({ ...qator, kutilayotgan_hajm: 10 }, false)).toBe('akt_yuborilgan');
    expect(ishHolati({ ...qator, qabul_hajm: 100 }, false)).toBe('qabul');
    expect(ishHolati({ ...qator, qabul_hajm: 100 }, true)).toBe('tolangan');
  });
  it('to‘langan faqat HAMMA qabul aktlari to‘langanda; ruxsat yo‘q — to‘langan emas', () => {
    const akt = (id: number) => ({ id, aloqa_id: 1, obyekt_id: 7, holat: 'qabul' }) as SubAktQisqa;
    const tolov = (akt_id: number, tolangan: number | null) => ({ akt_id, ruxsat: true, shartnoma_qabul_qqs_siz: 1000, qqs_foiz: 12, tolangan }) as SubTolovQator;
    expect([...tolanganJuftlar([akt(1)], [tolov(1, 1120)])]).toEqual(['1:7']);
    expect(tolanganJuftlar([akt(1), akt(2)], [tolov(1, 1120)]).size).toBe(0);
    expect(tolanganJuftlar([akt(1)], [tolov(1, null)]).size).toBe(0);
  });
});

describe('subpudratchi ish joyi', () => {
  it('turi bo‘yicha yoki (tursiz, o‘z obyekti yo‘q) aloqadagi rol bo‘yicha', () => {
    expect(subpudratchiIshJoyi(profillar(['subpudratchi']), [], 3)).toBe(true);
    expect(subpudratchiIshJoyi(profillar(['bosh_pudratchi', 'subpudratchi']), [aloqa('subpudratchi')], 0)).toBe(false);
    expect(subpudratchiIshJoyi([], [aloqa('subpudratchi')], 0)).toBe(true);
    expect(subpudratchiIshJoyi([], [aloqa('subpudratchi')], 2)).toBe(false);
    expect(subpudratchiIshJoyi([], [aloqa('subpudratchi', 'yopilgan')], 0)).toBe(false);
    expect(subpudratchiIshJoyi(profillar(['buyurtmachi']), [aloqa('subpudratchi')], 0)).toBe(false);
  });
});

describe('ko‘zgu obyekt o‘z obyekti emas', () => {
  const q = (oyna_obyekt_id: number | null, tomon: 'sp' | 'bp' = 'sp') => ({ tomon, oyna_obyekt_id });
  it('kelishuvdan ochilgan obyektlar sanalmaydi, «Mening ishlarim» qoladi', () => {
    expect(kozgusizSon([{ id: 5 }, { id: 6 }], [q(5), q(6), q(null)])).toBe(0);
    expect(kozgusizSon([{ id: 5 }, { id: 8 }], [q(5), q(8, 'bp')])).toBe(1);
    expect(subpudratchiIshJoyi([], [aloqa('subpudratchi')], kozgusizSon([{ id: 5 }], [q(5)]))).toBe(true);
  });
  function Son({ aloqalar }: { aloqalar: Aloqa[] }) { return <i data-testid="son">{useOzObyektSoni(9, [{ id: 5 }], aloqalar)}</i>; }
  const royxat = { ok: true, qamrovlar: [{ id: 1, tomon: 'sp', usul: 'birlik', oyna_obyekt_id: 5 }] };
  it('hook: subpudratchi aloqasida ro‘yxat o‘qiladi; aloqa bo‘lmasa so‘rov ketmaydi; xatoda avvalgidek sanaladi', async () => {
    javoblar = { sub_qamrovlar: royxat };
    qur(<Son aloqalar={[aloqa('subpudratchi')]} />);
    await waitFor(() => expect(screen.getByTestId('son').textContent).toBe('0'));
    cleanup(); vi.mocked(fetch).mockClear();
    qur(<Son aloqalar={[aloqa('zakazchik')]} />);
    expect(screen.getByTestId('son').textContent).toBe('1');
    expect(vi.mocked(fetch).mock.calls.map((c) => String(c[0])).join()).not.toContain('sub_qamrovlar');
    cleanup(); javoblar = { sub_qamrovlar: { ok: false, code: 'FUNKSIYA_YOQ' } };
    qur(<Son aloqalar={[aloqa('subpudratchi')]} />);
    await waitFor(() => expect(vi.mocked(fetch).mock.calls.map((c) => String(c[0])).join()).toContain('sub_qamrovlar'));
    expect(screen.getByTestId('son').textContent).toBe('1');
  });
});

describe('Mening ishlarim', () => {
  it('kelishuv ishi: narxi yopiq xodimni bugungi ishga, rahbarni kelishuvga olib boradi; fakt ko‘rinadi; «kelishilmagan» deyilmaydi', async () => {
    const asos = { aloqa_id: 1, obyekt_id: 7, obyekt_nom: 'Namuna obyekt', gc_nom: 'Namuna GC', nom: 'Suvoq', birlik: 'm2', hajm: 10, qabul_hajm: 0, kutilayotgan_hajm: 0, qoralama_hajm: 0 };
    javoblar = {
      sub_ishlarim: { ok: true, ishlar: [{ ...asos, id: 3, narx: null, narx_yopiq: true, qamrov_id: 21, oyna_obyekt_id: 40, oyna_qator_id: 400, fakt_hajm: 4, bugun_hajm: 1.5 },
        { ...asos, id: 4, narx: 5, qamrov_id: 21, oyna_obyekt_id: 40, oyna_qator_id: 401 }] },
      sub_aktlar: { ok: true, aktlar: [] }, sub_tolov: { ok: true, aktlar: [] },
    };
    qur(<MeningIshlarim kid={9} />);
    const ish = await screen.findByTestId('mening-ish-3');
    expect(ish.getAttribute('href')).toBe('/q/a/maydon?tab=bugun&obyekt=40');
    expect(screen.getByTestId('mening-ish-4').getAttribute('href')).toBe('/q/a/subpudratchi?bolim=kelishuv&id=21');
    expect(ish.textContent).toContain('narx sizga ochilmagan');
    expect(ish.textContent).not.toContain('kelishilmagan');
    expect(screen.getAllByTestId('mening-fakt')[0].textContent).toMatch(/4.*1,5/);
    expect(screen.getAllByTestId('mening-holat').map((x) => x.textContent)).toEqual(['Bajarilmoqda', 'Topshirilgan']);
  });
  it('obyekt, hajm, mening narxim, summa, holat va uch amal', async () => {
    javoblar = {
      sub_ishlarim: { ok: true, ishlar: [{ id: 3, aloqa_id: 1, obyekt_id: 7, obyekt_nom: 'Namuna obyekt', gc_nom: 'Namuna GC', nom: 'Suvoq', birlik: 'm2', hajm: 10, narx: 5, qabul_hajm: 0, kutilayotgan_hajm: 0, qoralama_hajm: 0 }] },
      sub_aktlar: { ok: true, aktlar: [] }, sub_tolov: { ok: true, aktlar: [] },
    };
    qur(<MeningIshlarim kid={9} />);
    const ish = await screen.findByTestId('mening-ish-3');
    expect(ish.textContent).toContain('Suvoq');
    expect(ish.textContent).toContain('50');
    expect(screen.getByTestId('mening-holat').textContent).toBe('Topshirilgan');
    expect(screen.getByTestId('sub-ish-yozish').getAttribute('href')).toBe('/q/a/subpudratchi?bolim=kun');
    expect(screen.getByTestId('sub-aktim').getAttribute('href')).toBe('/q/a/subpudratchi?bolim=akt');
    expect(screen.getByTestId('sub-tolov').getAttribute('href')).toBe('/q/a/subpudratchi?bolim=tolov');
  });
  it('faqat {ok:true} — xato holati, «ish yo‘q» deyilmaydi', async () => {
    qur(<MeningIshlarim kid={9} />);
    expect(await screen.findByTestId('mening-xato')).toBeTruthy();
    expect(screen.queryByTestId('mening-bosh')).toBeNull();
  });
});

describe('bo‘sh tanlov izohi', () => {
  it('nega bo‘sh va «Mening ishlarim» havolasi; zayavka uchun qo‘shimcha gap', () => {
    qur(<SubEslatma sahifa="logistika" />);
    expect(screen.getByTestId('sub-eslatma-havola').getAttribute('href')).toBe('/q/bosh?ishlarim=1');
    expect(screen.getByTestId('sub-eslatma').textContent).toContain('Zayavka faqat o‘z obyektingiz uchun');
  });
  it('sahifaning «obyekt oching» yo‘llanmasi subpudratchiga chiqmaydi', () => {
    qur(<SubObyektsizKontekst.Provider value><BoshHolatYol testId="yol" matn="x" tugma="y" yol="/admin/obyektlar" /></SubObyektsizKontekst.Provider>);
    expect(screen.queryByTestId('yol')).toBeNull();
  });
});

describe('obyekt ulashish', () => {
  it('F-2 va shartnoma sukut bo‘yicha belgilanmagan', () => {
    qur(<ObyektUlash kompaniyaId={9} obyekt={{ id: 7, nom: 'Namuna obyekt' }} yopish={() => undefined} />);
    const [doim, f2, shartnoma] = screen.getAllByRole('checkbox') as HTMLInputElement[];
    expect(doim.checked).toBe(true);
    expect(f2.checked).toBe(false);
    expect(shartnoma.checked).toBe(false);
  });
});
