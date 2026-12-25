/** Qobiq keshi: urish, fondagi farq, 401/chiqish/boshqa odam/qulfda tozalash. Sintetik ma'lumot. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { QueryClient } from '@tanstack/react-query';
import { menKeshKuzat, menKeshOl, menKeshTozala, menKeshUrugla, menKeshYoz } from './men-kesh';
import type { MenPaket } from './men-paket';

const paket = (uid = 7, ruxsat = ['company.read'], kompaniyalar = [17]): MenPaket => ({
  ok: true, v: 1, kompaniya_id: 17, tizim_ruxsat: null, modullar: null, tanlov: null, balanslar: { 17: 5 },
  sessiya: { ok: true, rol: 'pto', email: 'a@b.c', yozaOladi: true, tugaydi: Date.now() + 1e6, foydalanuvchi_id: uid } as never,
  men: { ok: true, jami: 1, onboarding_kerak: false, platform_role: 'none', azoliklar: [],
    foydalanuvchi: { id: uid, login: 'sinov', ism: 'Sinov', email: null, holat: 'faol', sessiya_bekor_dan: '2026-01-01', parol: 'sir' } as never,
    context_kompaniyalar: kompaniyalar.map((k) => ({ kompaniya_id: k, nom: 'K' + k, kod: 'k', faol: true, membership_role: 'pto', effective_role: 'pto', is_director: false, permissions: ruxsat })) },
});
const toza: (() => void)[] = [];
beforeEach(() => { sessionStorage.clear(); localStorage.clear(); });
afterEach(() => { toza.splice(0).forEach((f) => f()); vi.unstubAllGlobals(); });

describe('menKesh', () => {
  it('yozilgan nusxa keyingi yuklanishda darhol chiqadi (updatedAt 0 — fonda qayta tekshiriladi); sir maydonlar saqlanmaydi', () => {
    menKeshYoz(paket(), new QueryClient());
    const qc = new QueryClient();
    expect(menKeshUrugla(qc, '/q/bosh')).toBe(true);
    expect((qc.getQueryData(['men']) as any).context_kompaniyalar[0].kompaniya_id).toBe(17);
    expect((qc.getQueryData(['sessiya']) as any).rol).toBe('pto');
    expect(qc.getQueryState(['men'])!.dataUpdatedAt).toBe(0);
    const xom = sessionStorage.getItem('qurai-men:7')!;
    for (const s of ['sir', 'parol', 'sessiya_bekor_dan', 'balanslar']) expect(xom).not.toContain(s);
  });
  it('/q dan boshqa sahifada urug\'lanmaydi', () => {
    menKeshYoz(paket(), new QueryClient());
    expect(menKeshUrugla(new QueryClient(), '/admin/obyektlar')).toBe(false);
  });
  it('muddati o\'tgan sessiya nusxasi ishlatilmaydi', () => {
    const p = paket(); p.sessiya.tugaydi = Date.now() - 1;
    menKeshYoz(p, new QueryClient());
    expect(menKeshOl()).toBeNull();
  });
  it('fondagi javobda huquq o\'zgarsa eski ma\'lumot tashlanadi, o\'zgarmasa qoladi', async () => {
    const qc = new QueryClient();
    menKeshYoz(paket(), qc);
    qc.setQueryData(['obyektlar', 17], [1]);
    menKeshYoz(paket(), qc);
    expect(qc.getQueryData(['obyektlar', 17])).toEqual([1]);
    menKeshYoz(paket(7, []), qc);
    await Promise.resolve();
    expect(qc.getQueryData(['obyektlar', 17])).toBeUndefined();
    expect(menKeshOl()!.men.context_kompaniyalar![0].permissions).toEqual([]);
  });
  it.each(['/api/men?kompaniya_id=17', '/api/sessiya', '/api/company?me=1'])('%s 401 → kesh tozalanadi va darhol chiqariladi', async (yol) => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('', { status: 401 })));
    const chiqar = vi.fn(); toza.push(menKeshKuzat({ chiqar }));
    menKeshYoz(paket(), new QueryClient()); menKeshUrugla(new QueryClient(), '/q/bosh');
    await fetch(yol);
    expect(menKeshOl()).toBeNull();
    expect(chiqar).toHaveBeenCalledTimes(1);
  });
  it('ma\'lumot so\'rovidan 403 → kesh tozalanadi, chiqarilmaydi; 503 → saqlanadi', async () => {
    let status = 503;
    vi.stubGlobal('fetch', vi.fn(async () => new Response('', { status })));
    const chiqar = vi.fn(); toza.push(menKeshKuzat({ chiqar }));
    menKeshYoz(paket(), new QueryClient()); menKeshUrugla(new QueryClient(), '/q/bosh');
    await fetch('/api/men'); expect(menKeshOl()).not.toBeNull();
    status = 403; await fetch('/api/sb');
    expect(menKeshOl()).toBeNull(); expect(chiqar).not.toHaveBeenCalled();
  });
  it('chiqish so\'rovi va yangi kirish keshni tozalaydi', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => Response.json({ ok: true })));
    toza.push(menKeshKuzat());
    menKeshYoz(paket(), new QueryClient()); await fetch('/api/chiqish', { method: 'POST' });
    expect(menKeshOl()).toBeNull();
    menKeshYoz(paket(), new QueryClient()); window.dispatchEvent(new Event('qulf:yangila'));
    expect(menKeshOl()).toBeNull();
  });
  it('boshqa foydalanuvchi javobi → eski nusxa o\'chadi va sahifa qayta yuklanadi', () => {
    menKeshYoz(paket(7), new QueryClient()); menKeshUrugla(new QueryClient(), '/q/bosh');
    const qayta = vi.fn();
    menKeshYoz(paket(8), new QueryClient(), { qayta });
    expect(qayta).toHaveBeenCalledTimes(1);
    expect(sessionStorage.getItem('qurai-men:7')).toBeNull();
    expect(menKeshOl()!.uid).toBe(8);
  });
  it('ilova qulflangan: saqlanmaydi va o\'qilmaydi', () => {
    menKeshYoz(paket(), new QueryClient());
    localStorage.setItem('qulf.qulf', '1');
    expect(menKeshOl()).toBeNull();
    menKeshYoz(paket(), new QueryClient());
    expect(sessionStorage.getItem('qurai-men:7')).toBeNull();
    menKeshTozala();
  });
});
