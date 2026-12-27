// @vitest-environment jsdom
/** Komplekt farqi, nakladnoy, ta'sir kartasi, javob belgisi va buyurtmachi uch soni. Ma'lumot sintetik. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { komplektFarqi } from '../../lib/loyihachi/reviziya-farq';
import { nakladnoyMumkin, nakladnoyQatorlari } from '../../lib/loyihachi/nakladnoy';
import { reestrQatorlari, rfiQatorlari } from '../../lib/loyihachi/hujjat-toplami';
import { varaqBelgisi,varaqBelgisiniOqi } from '../../lib/loyihachi/varaq-belgi';
import { bahsliQatorlar } from '../zakazchik/BuyurtmachiUchSon';
import { TasirKartasi } from './RevizyaTasir';
import type { RevizyaKorinishi, ToplamKorinishi } from '../../api/t2-loyihachi';

const rev = (id: number, revizya: number, holat: string, x: Partial<RevizyaKorinishi> = {}) =>
  ({ id, revizya, holat, ozgarish_izohi: null, taasir_izoh: null, document_id: id, fayl: `s-${id}.pdf`, ruxsat_vaqti: null, taqdim_id: null, taqdim_holat: null, qaror_izoh: null, qaror_vaqti: null, taklif_soni: 0, taklif_yangi: 0, ...x }) as RevizyaKorinishi;
const top = (id: number, varaq: string, revizyalar: RevizyaKorinishi[], x: Partial<ToplamKorinishi> = {}) =>
  ({ id, bosqich: 'RD', marka: 'КЖ', varaq, nom: null, obyekt_id: 1, obyekt_nom: 'Sinov obyekti', aloqa_id: 1, egasi: true, egasi_nom: 'Sinov loyiha', boglanish_soni: 0, revizyalar, ...x }) as ToplamKorinishi;

const javob = (b: unknown, status = 200) => Promise.resolve(new Response(JSON.stringify(b), { status, headers: { 'Content-Type': 'application/json' } }));
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe('komplekt farqi', () => {
  it('yangi, o‘zgargan, o‘zgarishsiz va bekor varaqlarni ajratadi', () => {
    const [k] = komplektFarqi([
      top(1, '1', [rev(11, 0, 'ruxsat'), rev(12, 1, 'qoralama')]),
      top(2, '2', [rev(21, 0, 'qoralama')]),
      top(3, '3', [rev(31, 0, 'ruxsat')]),
      top(4, '4', [rev(41, 0, 'bekor')]),
    ]);
    expect(k.soni).toEqual({ yangi: 1, ozgargan: 1, ozgarishsiz: 1, bekor: 1 });
    expect(k.qatorlar[0].eski?.id).toBe(11);
    expect(k.qatorlar[0].yangi?.id).toBe(12);
  });
  it('yangi narsasi yo‘q komplekt ko‘rsatilmaydi', () => expect(komplektFarqi([top(1, '1', [rev(11, 0, 'ruxsat')])])).toEqual([]));
});

describe('nakladnoy', () => {
  it('tasdiq kutilayotganda yo‘q; noma’lum oluvchi chiziq bo‘lib qoladi', () => {
    const r = rev(12, 1, 'ruxsat', { ozgarish_izohi: 'o‘qlar' });
    const t = top(1, '1', [rev(11, 0, 'ruxsat'), r]);
    expect(nakladnoyMumkin(t, r)).toBe(true);
    expect(nakladnoyMumkin({ egasi: false }, { ...r, ruxsat_kerak: true })).toBe(false);
    const q = new Map(nakladnoyQatorlari(t, r, 'Sinov loyiha'));
    expect(q.get('Получил (подрядчик)')).toMatch(/^_+$/);
    expect(q.get('Заменяет изменения №')).toBe('0');
    expect(q.get('Согласовано заказчиком')).toBe('без согласования заказчика');
  });
});

describe('savol javobidagi varaq belgisi', () => {
  it('yozib-o‘qiladi, oddiy matn belgisiz', () => {
    expect(varaqBelgisiniOqi(varaqBelgisi('КЖ-1', 2) + 'ha')).toEqual({ varaq: 'КЖ-1', revizya: 2, qolgan: 'ha' });
    expect(varaqBelgisiniOqi('[izoh] ha')).toBeNull();
  });
});

describe('tayyor hujjatlar', () => {
  it('reyestr holatlari: almashtirilgan, amaldagi, loyiha', () => {
    const q = reestrQatorlari([top(1, '1', [rev(11, 0, 'ruxsat'), rev(12, 1, 'ruxsat'), rev(13, 2, 'qoralama')])]);
    expect(q.map((x) => x[4])).toEqual(['заменён изм. 1', 'в производстве работ', 'проект']);
  });
  it('RFI jurnali faqat savollar, takrorsiz', () => {
    const m = (id: number, turi: string) => ({ id, turi, sarlavha: 'Sinov', holat: 'ochiq', menga: true, kechikkan: true, muddat: '2026-01-01', yaratildi: '2026-01-01', obyekt_nom: null, qarshi_nom: null }) as never;
    const q = rfiQatorlari([m(1, 'savol'), m(1, 'savol'), m(2, 'remark')]);
    expect(q).toHaveLength(1);
    expect(q[0][7]).toBe('открыт, просрочен');
  });
});

describe('ta’sir kartasi', () => {
  const chiz = () => render(<MemoryRouter><TasirKartasi kompaniyaId={1} toplam={top(1, '1', [], { egasi: false })} r={rev(12, 1, 'ruxsat')} /></MemoryRouter>);
  const och = () => fireEvent.click(screen.getByRole('button', { name: 'Bu reviziya nimaga ta’sir qiladi' }));

  it('eski server: sabab ko‘rsatiladi, xato emas', async () => {
    vi.stubGlobal('fetch', vi.fn(() => javob({ ok: false, code: 'FUNKSIYA_YOQ', error: 'yo‘q' }, 404)));
    chiz(); och();
    await waitFor(() => screen.getByText('Ta’sir kartasi server yangilangach ochiladi.'));
  });
  it('{ok:true} — bo‘sh deb ko‘rsatilmaydi, xato chiqadi', async () => {
    vi.stubGlobal('fetch', vi.fn(() => javob({ ok: true })));
    chiz(); och();
    await waitFor(() => screen.getByRole('alert'));
    expect(screen.queryByText(/Bog‘langan ish topilmadi/)).toBeNull();
  });
});

describe('buyurtmachi: bahsli qatorlar', () => {
  const taqdim = { id: 1, resurs: 'f2', manba_jadval: 't2_akt', manba_id: 5, aloqa_id: 2, nom: 'Sinov akti', obyekt_nom: null };
  const izoh = (id: number, manba_id: number, holat: string, ota: number | null = null) => ({ id, manba_id, holat, ota_izoh_id: ota });
  it('ochiq izohli QATORLAR sanaladi (izohlar emas)', async () => {
    vi.stubGlobal('fetch', vi.fn((u: string) => javob(u.includes('bolim=izohlar')
      ? { ok: true, izohlar: [izoh(1, 7, 'faol'), izoh(2, 7, 'faol'), izoh(3, 8, 'hal_qilingan'), izoh(4, 9, 'faol', 1)] }
      : { ok: true, natija: [taqdim] })));
    expect((await bahsliQatorlar(1))?.jami).toBe(1);
  });
  it('server akt bog‘lanishini bermasa — noma’lum (0 emas)', async () => {
    vi.stubGlobal('fetch', vi.fn(() => javob({ ok: true, natija: [{ ...taqdim, manba_id: undefined }] })));
    expect(await bahsliQatorlar(1)).toBeNull();
  });
  it('{ok:true} — noma’lum', async () => {
    vi.stubGlobal('fetch', vi.fn(() => javob({ ok: true })));
    expect(await bahsliQatorlar(1)).toBeNull();
  });
});
