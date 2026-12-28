// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

const yoz = vi.hoisted(() => vi.fn());
vi.mock('../../api/supabase', async (a) => ({ ...(await a<typeof import('../../api/supabase')>()), yozAmali: yoz }));
vi.mock('../../api/kompaniya-profil-yuklovchi', () => ({ kompaniyaProfilOl: async () => ({ nom: 'Beton', toliq_nom: '«Beton» MChJ', inn: '300000001', bank: 'Sinov bank', hisob_raqam: '20208000000000000001', mfo: '00000', manzil: 'Navoiy', telefon: null }) }));

import { praysOl, praysSaqla, rekvizitOl, qabulQarziOl, YET_TAYYOR_EMAS } from '../../api/t2-yetkazuvchi';
import { praysAjrat } from '../../lib/yetkazuvchi/prays';
import { buyurtmaYuk } from '../../../functions/_shared/buyurtma-yuk';
import { muhitTanla } from '../logistika/LogistikaMarkazi';
import { RasmiyHujjat } from '../../components/buyurtma/RasmiyHujjat';
import type { BuyurtmaTafsilot } from '../../api/t2-buyurtma';

afterEach(() => { cleanup(); yoz.mockReset(); });

describe('prays-list: Excel’dan qo‘yish', () => {
  it('Tab ustunlari, sarlavha tashlanadi, bo‘sh — null, manfiy — qator xatosi', () => {
    const s = praysAjrat('Nomi\tBirlik\tNarx\nSement M400\tт\t1 150 000,50\t12\t40\tfranko-obyekt\nQum\tм3\t\nArmatura\tт\t-5');
    expect(s[0].qator).toEqual({ nom: 'Sement M400', birlik: 'т', narx: 1150000.5, qqs_foiz: 12, zaxira: 40, yetkazish: 'franko-obyekt' });
    expect(s[1].qator?.narx).toBeNull();
    expect(s[2]).toMatchObject({ qator: null, xato: 'Manfiy son bo‘lmaydi' });
  });
});

describe('server chaqiruvlari migratsiya imzosiga mos', () => {
  const sql = readFileSync(resolve(__dirname, '../../../../supabase/migrations/20270302230000_t2_yet_ish_joyi_v1.sql'), 'utf8');
  const argumentlar = (fn: string) => (sql.match(new RegExp(`function public\\.${fn}\\(([^)]*)\\)`))?.[1] ?? '').split(',').map((x) => x.trim().split(' ')[0]).sort();
  const op = '11111111-1111-4111-8111-111111111111';
  it('o‘qishlar /api/sb ga migratsiya argumentlariga mos nom bilan boradi', async () => {
    const f = vi.fn(async (_u: string, _i: RequestInit) => new Response(JSON.stringify({ ok: true, natija: { ok: true, qatorlar: [] } })));
    vi.stubGlobal('fetch', f);
    await praysOl(7); await qabulQarziOl(7); await rekvizitOl(7, 4);
    const tanalar = f.mock.calls.map((c) => JSON.parse(String(c[1].body)) as Record<string, unknown>);
    vi.unstubAllGlobals();
    for (const b of tanalar) expect(argumentlar(`t2_${String(b.soro)}`)).toEqual(Object.keys(b).filter((k) => k !== 'soro').map((k) => `p_${k}`).concat('p_actor_id').sort());
  });
  it.each([
    ['buyurtma_prays_saqla_v1', 't2_yet_prays_saqla_v1', { operation_id: op, qatorlar: [{ nom: 'Qum', birlik: 'м3' }] }],
  ])('%s', (amal, fn, tana) => {
    const r = buyurtmaYuk(amal, { kompaniya_id: 7, ...tana }, 71);
    expect(r.ok && Object.keys(r.yuk).sort()).toEqual(argumentlar(fn));
  });
  it('manfiy narx shlyuzdan o‘tmaydi', () => {
    expect(buyurtmaYuk('buyurtma_prays_saqla_v1', { kompaniya_id: 7, operation_id: op, qatorlar: [{ nom: 'Qum', birlik: 'м3', narx: -1 }] }, 71).ok).toBe(false);
  });
  it('faqat {ok:true} javobi — xato, yiqilish emas; funksiya yo‘q — sababli xabar', async () => {
    yoz.mockResolvedValue({ ok: true });
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ ok: true, natija: { ok: true } }))));
    for (const r of [await praysOl(7), await praysSaqla(7, []), await rekvizitOl(7, 4), await qabulQarziOl(7)]) expect(r.ok).toBe(false);
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ ok: false, code: 'PGRST202' }))));
    expect(await praysOl(7)).toEqual({ ok: false, error: YET_TAYYOR_EMAS });
    vi.unstubAllGlobals();
  });
});

describe('hujjatlar: ikki alohida shakl', () => {
  const tafsilot = { tomon: 'ijrochi', buyurtma: { id: 49, qqs_foiz: 12, yetkazish_narx: null, shart: {} }, qatorlar: [{ id: 1, nom: 'Beton M300', birlik: 'м3', miqdor: 180, narx: 985000, qabul_miqdor: 172, qabul_holat: 'kam' }] } as unknown as BuyurtmaTafsilot;
  const chiz = (tur: 'hisob' | 'yukxati') => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ ok: true, natija: { ok: true, xaridor: { nom: 'Quruvchi', toliq_nom: null, inn: '300000002', manzil: null }, tolov_sharti: '50% oldindan' } }))));
    render(<RasmiyHujjat tur={tur} kompaniyaId={7} kompaniyaNom="Beton" xaridorNom="Quruvchi" tafsilot={tafsilot} sana="2026-12-28" yop={() => {}} />);
  };
  it('Счёт: bank rekviziti, STIR, QQS, namuna belgisi; qabul farqi ogohlantiriladi', async () => {
    chiz('hisob');
    await waitFor(() => expect(screen.getByTestId('rasmiy-hujjat').textContent).toContain('300000002'));
    const m = screen.getByTestId('rasmiy-hujjat').textContent!;
    for (const x of ['Счёт на оплату № 49', 'ОБРАЗЕЦ (намуна)', '300000001', '20208000000000000001', 'МФО', 'НДС 12%', '50% oldindan']) expect(m).toContain(x);
    expect(screen.getByRole('alert')).toBeTruthy();
  });
  it('Товарная накладная: bank yo‘q, transport va topshirdi/oldi satrlari', async () => {
    chiz('yukxati');
    await waitFor(() => expect(screen.getByTestId('rasmiy-hujjat').textContent).toContain('300000002'));
    const m = screen.getByTestId('rasmiy-hujjat').textContent!;
    for (const x of ['Товарная накладная № 49', 'Транспорт', 'Отпустил', 'Получил']) expect(m).toContain(x);
    expect(screen.queryByTestId('bank-rekvizit')).toBeNull();
  });
});

describe('logistika: material yetkazuvchi haydovchi ekraniga tushmaydi', () => {
  const p = new URLSearchParams('');
  it('yetkazuvchi — jo‘natmalar; boshqalar avvalgidek', () => {
    expect(muhitTanla(p, false, null, true)).toBe('jonatma');
    expect(muhitTanla(p, false, 'haydovchi', true)).toBe('jonatma');
    expect(muhitTanla(p, false, null)).toBe('haydovchi');
    expect(muhitTanla(new URLSearchParams('m=jonatma'), true, null)).toBe('doska');
  });
});

/* EGASI QARORI KERAK (PR tavsifi): pul hisobi o‘zgartirilmadi. */
describe('pul qoidalari — egasi qarori kutilmoqda', () => {
  it.todo('qabuldan keyin «Счёт» qabul qilingan miqdorni (shikastsiz) hisoblaydi: 172 x 985 000, 180 emas');
  it.todo('QQS bilan kiritilgan narxda jami = round(miqdor x narx_QQS_bilan, 2): 25 x 1 150 000 = 28 750 000,00, 28 749 999,88 emas');
});
