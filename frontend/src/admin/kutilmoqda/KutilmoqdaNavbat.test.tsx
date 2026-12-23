// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import type { Karta, Navbat } from '../../lib/kutilmoqda/kutilmoqda';
import { kartaHavolasi } from '../../lib/kutilmoqda/kutilmoqda';
import { kartaXulosasi, kunOtdi, navbatGapi } from '../../lib/kutilmoqda/navbat';
import { hujjatYoliOl, yuborilganYollarOl } from '../../api/t2-hujjat-yoli';
import { TOMON_SHAKL } from '../../api/t2-tomon';
import { doiraVariantOl } from '../../api/t2-kompaniya-taklif';
import { sinovUlagichOrnat } from '../../umumiy/ui/Tasdiq';

vi.mock('../../umumiy/kontekst/KompaniyaKontekst', () => ({ useKompaniya: () => ({ joriy: { id: 7 } }) }));
vi.mock('../../umumiy/ui/Sahifa', () => ({ Sahifa: ({ children }: { children: React.ReactNode }) => <div>{children}</div>, Kiritma: () => null }));
import Kutilmoqda from './Kutilmoqda';

const nb = (o: Partial<Navbat>): Navbat => ({ qadam: 'texnik', amal: 'texnik', mening_navbatim: true, tomon: 'vakil', kutilmoqda_nom: 'Texnadzor T', nomidan_nom: 'Buyurtmachi Z', texnik_qaror: null, texnik_izoh: null, ...o });
const karta = (o: Partial<Karta>): Karta => ({ tur: 'imzo', manba_jadval: 't2_tomon_taqdim', manba_id: 5, obyekt_id: 1, obyekt_nom: 'Obyekt A', sarlavha: 'Ф-2 № 1', kimdan: 'Quruvchi P', muddat: null, holat: 'yuborildi', amallar: ['ochish', 'tasdiqlash', 'rad', 'izoh'], summa: null, yaratilgan: '2026-12-01', kechikkan: false, oqilmagan: false, bildirishnoma_idlar: [], ...o });
const tafsilot = { ok: true, taqdim: { id: 5, aloqa_id: 2, resurs: 'f2', nom: 'Ф-2 № 1', oy: '2026-11-01', summa: null, holat: 'yuborilgan', snapshot: {}, kelgan: false, obyekt_nom: 'Obyekt A', etuvchi_nom: 'Quruvchi P', qabul_qiluvchi_nom: 'Buyurtmachi Z', taqdim_vaqti: '2026-12-01T05:00:00Z', taqdim_izoh: null, qaror_vaqti: null, qaror_izoh: null, oldingi_taqdim_id: null, document_id: null, manba_jadval: 't2_x', manba_id: 1 }, qatorlar: [], qator_jami: 0, qisqartirilgan: false, butunlik_ok: true, hodisalar: [] };
type M = Record<string, unknown>;
const server = (m: M) => { const f = vi.fn(async (url: string, init?: RequestInit) => {
  const u = new URL(String(url), 'https://x'); const kalit = init?.method === 'POST' ? JSON.parse(String(init.body)).amal : u.pathname.endsWith('/kutilmoqda') ? 'kut' : `${u.searchParams.get('bolim')}${u.searchParams.get('taqdim_id') ? ':1' : ''}`;
  return new Response(JSON.stringify(m[kalit] ?? { ok: true }), { status: 200 }); }); vi.stubGlobal('fetch', f); return f; };
const yuborilgan = (f: ReturnType<typeof server>, amal: string) => f.mock.calls.map(([, i]) => (i?.method === 'POST' ? JSON.parse(String(i.body)) : null)).find((b) => b?.amal === amal);
const chiz = () => render(<MemoryRouter><Kutilmoqda /></MemoryRouter>);
const yol = (navbat: Navbat) => ({ ok: true, taqdim_id: 5, holat: 'yuborilgan', navbat, bosqichlar: [{ kalit: 'yuborildi', holat: 'bajarildi' }, { kalit: 'texnik', holat: 'navbatda', kompaniya: 'Texnadzor T' }] });

beforeEach(() => sinovUlagichOrnat({ tasdiq: () => true, matn: () => 'Hisobda ko‘rinmadi' }));
afterEach(() => { cleanup(); vi.unstubAllGlobals(); sinovUlagichOrnat(null); });

describe('«Mendan nima kutilyapti»: xulosa birinchi, qaror shu yerda', () => {
  it('texnadzor (vakil): 2 bosishda texnik qaror — nazorat_qaror, yakuniy qaror emas; «Qaytarib olish» yo‘q', async () => {
    const f = server({ kut: { ok: true, jami: 1, oqilmagan: 0, qatorlar: [karta({ navbat: nb({}) })] }, 'taqdim:1': tafsilot, 'yol:1': yol(nb({})) });
    chiz();
    expect((await screen.findByTestId('karta-xulosa')).textContent).toContain('Buyurtmachi Z nomidan');
    expect(screen.getByTestId('kutilmoqda-xulosa').textContent).toContain('1');
    fireEvent.click(screen.getByRole('button', { name: 'Ko‘rib chiqish' }));
    fireEvent.click(await screen.findByRole('button', { name: 'To‘g‘ri, ma‘qullayman' }, { timeout: 5000 }));
    await waitFor(() => expect(yuborilgan(f, 'nazorat_qaror')).toMatchObject({ kompaniya_id: 7, taqdim_id: 5, qaror: 'qabul' }));
    expect(yuborilgan(f, 'qaror')).toBeUndefined();
    expect(screen.queryByRole('button', { name: 'Qaytarib olish' })).toBeNull();
  });
  it('texnik kamchilik: qabul yopiq (sababi bilan), sabab qayta yozdirilmaydi — tuzatishga tayyor izoh bilan ketadi', async () => {
    const n = nb({ tomon: 'qabul', qadam: 'yakuniy', amal: 'yakuniy', nomidan_nom: null, texnik_qaror: 'tuzatish', texnik_izoh: 'Hajm qayta o‘lchansin' });
    const f = server({ kut: { ok: true, jami: 1, oqilmagan: 0, qatorlar: [karta({ navbat: n })] }, 'taqdim:1': { ...tafsilot, taqdim: { ...tafsilot.taqdim, kelgan: true } }, 'yol:1': yol(n) });
    chiz();
    fireEvent.click(await screen.findByRole('button', { name: 'Ko‘rib chiqish' }));
    const q = await screen.findByRole('button', { name: 'Qabul qilish' }, { timeout: 5000 });
    await waitFor(() => expect((q as HTMLButtonElement).disabled).toBe(true));
    fireEvent.click(screen.getByRole('button', { name: 'Tuzatish so‘rash' }));
    await waitFor(() => expect(yuborilgan(f, 'qaror')).toMatchObject({ qaror: 'tuzatish', izoh: 'Hajm qayta o‘lchansin' }));
  });
  it('navbati menda bo‘lmagan kompaniya a‘zosi (kuzatuvchi) qaror tugmasini ko‘rmaydi', async () => {
    server({ kut: { ok: true, jami: 1, oqilmagan: 0, qatorlar: [karta({ amallar: ['ochish'], navbat: nb({ amal: null, mening_navbatim: false }) })] } });
    chiz();
    expect((await screen.findByTestId('karta-xulosa')).textContent).toContain('rahbar yoki mas‘ul');
    expect(screen.queryByRole('button', { name: /Qabul|Tasdiqlash|Rad/ })).toBeNull();
  });
  it('to‘lov xabari: tasdiq va sabab bilan rad ro‘yxatning o‘zida', async () => {
    const f = server({ kut: { ok: true, jami: 1, oqilmagan: 0, qatorlar: [karta({ tur: 'tasdiq', manba_jadval: 't2_tomon_tolov', manba_id: 9, summa: 1000, navbat: nb({ qadam: 'tolov', amal: 'tolov' }) })] } });
    chiz();
    expect((await screen.findByTestId('kutilmoqda-karta')).textContent).toContain('QQS bilan');
    fireEvent.click(screen.getByRole('button', { name: 'Pul keldi, tasdiqlayman' }));
    await waitFor(() => expect(yuborilgan(f, 'tolov_qaror')).toMatchObject({ tolov_id: 9, qaror: 'tasdiq' }));
  });
  it('«Men kutyapman»: hujjat kimda turgani; eski server (FUNKSIYA_YOQ) — bo‘lim yo‘q', async () => {
    const n = nb({ tomon: 'yuboruvchi', amal: null, mening_navbatim: false });
    server({ kut: { ok: true, jami: 0, oqilmagan: 0, qatorlar: [] }, yol: { ok: true, qatorlar: [{ id: 5, nom: 'Ф-2 № 1', resurs: 'f2', oy: null, holat: 'yuborilgan', obyekt_id: 1, obyekt_nom: 'Obyekt A', taqdim_vaqti: '2026-12-01T05:00:00Z', summa: null, navbat: n }] } });
    chiz();
    expect((await screen.findByTestId('men-kutyapman')).textContent).toContain('Hozir Texnadzor T tekshiryapti');
    cleanup();
    server({ kut: { ok: true, jami: 0, oqilmagan: 0, qatorlar: [] }, yol: { ok: false, code: 'FUNKSIYA_YOQ' } });
    chiz(); await screen.findByTestId('kutilmoqda-bosh'); expect(screen.queryByTestId('men-kutyapman')).toBeNull();
  });
});

describe('chegara (qoida 16): faqat { ok: true } kelsa ekran yiqilmaydi', () => {
  it('yo‘l, ro‘yxat, taklif doirasi', async () => {
    server({});
    expect(await hujjatYoliOl(7, 5)).toBeNull(); expect(await yuborilganYollarOl(7)).toBeNull(); expect((await doiraVariantOl(7, 'texnadzor')).ok).toBe(false);
    expect(TOMON_SHAKL.yol({ ok: true }, { taqdim_id: 5 })).toBe(false); expect(TOMON_SHAKL.yol({ ok: true }, {})).toBe(false);
  });
});

describe('navbat gaplari', () => {
  it('havola, xulosa va kunlar', () => {
    expect(kartaHavolasi({ manba_jadval: 't2_tomon_taqdim', manba_id: 5, navbat: nb({ amal: 'tuzat' }) })).toBe('/admin/taqdimlar?yonalish=yuborilgan&id=5');
    expect(kartaXulosasi({ navbat: null })).toBeNull();
    expect(kartaXulosasi({ navbat: nb({ amal: 'yakuniy', texnik_qaror: 'qabul' }) })?.matn).toContain('ma‘qulladi');
    expect(navbatGapi(nb({ mening_navbatim: false, amal: null, qadam: 'yakuniy', kutilmoqda_nom: 'Z' }))).toEqual({ matn: 'Hozir {nom} qarori kutilmoqda', params: { nom: 'Z' } });
    expect(kunOtdi('2026-12-01T00:00:00Z', Date.parse('2026-12-04T01:00:00Z'))).toBe(3); expect(kunOtdi('x')).toBeNull();
  });
});
