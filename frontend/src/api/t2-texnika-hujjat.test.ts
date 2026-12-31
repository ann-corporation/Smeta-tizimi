import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { texnikaMalumotOl } from './t2-texnika-hujjat';

type So = { soro: string; bolim: string; kompaniya_id: number; filtr: Record<string, unknown> };
const f = vi.fn();
const server = (fn: (s: So) => unknown) => f.mockImplementation(async (_u: string, i: RequestInit) => Response.json(fn(JSON.parse(String(i.body)))));
const PARK = { ok: true, natija: { ok: true, mashinalar: [{ id: 1, nomi: 'Самосвал', davlat_raqami: '01A', turi: 'samosval', yoqilgi_turi: 'dizel', norma_100km: 30, haydovchi_id: 5, ijara_soat: 9000 }, { id: 'x', nomi: 'yaroqsiz' }],
  haydovchilar: [{ id: 5, ism: 'Иванов', telefon: null, tolov_stavka: 25000 }] } };
const R = (o: object = {}) => ({ id: 11, mashina_id: 1, sana: '2026-12-20', holat: 'yopildi', km_boshi: 1000, km_oxiri: 1100, yoqilgi_sarfi_l: null, narx_qqs_siz: 700000, tannarx: { jami: 5 }, bekatlar: [{ tartib: 1, nom: 'Объект', obyekt_id: 7 }], ...o });
const reyslar = (l: unknown) => ({ ok: true, natija: { ok: true, reyslar: l } });
const oy = () => texnikaMalumotOl(17, '2026-12-01', '2026-12-31');

describe('texnikaMalumotOl', () => {
  beforeEach(() => { f.mockReset(); vi.stubGlobal('fetch', f); });

  it('so‘rov nomi, bo‘limi va filtr kalitlari shlyuzda haqiqatan ochiq (avval «Jadval ochiq emas» qaytardi)', async () => {
    server((s) => (s.bolim === 'park' ? PARK : reyslar([R()])));
    expect((await oy()).ok).toBe(true);
    const so = f.mock.calls.map((c) => JSON.parse(String(c[1].body)) as So);
    const sb = readFileSync('functions/api/sb.ts', 'utf8');
    for (const s of so) { expect(sb).toContain(`${s.soro}: 'kompaniya_actor'`); expect(s.kompaniya_id).toBe(17); expect(sb).toMatch(new RegExp(`\\['park'[^\\]]*'${s.bolim}'|\\['${s.bolim}'`)); }
    expect(so.find((s) => s.bolim === 'reyslar')!.filtr).toEqual({ dan: '2026-12-01', gacha: '2026-12-31', limit: 500 });
  });
  it('qiymatlar normallashadi, eskidan yangiga tartib, pul maydoni o‘tmaydi', async () => {
    server((s) => (s.bolim === 'park' ? PARK : reyslar([R({ id: 12, sana: '2026-12-21' }), R()])));
    const r = await oy(); if (!r.ok) throw new Error(r.error);
    expect(r.mashinalar).toEqual([expect.objectContaining({ id: 1, norma_100km: 30, norma_motosoat: null, haydovchi_id: 5 })]);
    expect(r.reyslar.map((x) => x.id)).toEqual([11, 12]); expect(r.reyslar[0]).toMatchObject({ km_boshi: 1000, yoqilgi_sarfi_l: null });
    expect(r.bekatlar).toEqual([{ reys_id: 12, tartib: 1, turi: null, nom: 'Объект', obyekt_id: 7 }, { reys_id: 11, tartib: 1, turi: null, nom: 'Объект', obyekt_id: 7 }]);
    expect(JSON.stringify(r)).not.toMatch(/narx|tannarx|stavka|ijara_/);
  });
  it('ro‘yxat kelmasa, bekat ro‘yxatsiz bo‘lsa yoki chegaraga yetsa — oddiy xato, qisman hisob yo‘q', async () => {
    server(() => ({ ok: true })); let r = await oy(); expect(r.ok).toBe(false); if (!r.ok) expect(r.error).toMatch(/noto‘g‘ri/);
    server((s) => (s.bolim === 'park' ? PARK : reyslar([R({ bekatlar: undefined })]))); expect((await oy()).ok).toBe(false);
    server((s) => (s.bolim === 'park' ? PARK : reyslar(Array.from({ length: 500 }, (_, i) => R({ id: i + 1 }))))); r = await oy(); expect(r.ok).toBe(false); if (!r.ok) expect(r.error).toMatch(/to‘liq/);
  });
  it('server xatosi, tarmoq xatosi va noto‘g‘ri davr xato sifatida qaytadi', async () => {
    server(() => ({ ok: false, error: 'ruxsat yo‘q' })); expect(await oy()).toEqual({ ok: false, error: 'ruxsat yo‘q' });
    f.mockRejectedValue(new Error('uzildi')); expect((await oy()).ok).toBe(false);
    expect((await texnikaMalumotOl(17, '2026-12-31', '2026-12-01')).ok).toBe(false);
  });
});
