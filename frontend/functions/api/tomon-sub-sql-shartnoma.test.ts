/**
 * Subpudrat ekranlari → shlyuz → SQL: mijoz funksiyalari haqiqiy so'rov yuboradi, shlyuz yukni quradi va har RPC argumenti
 * migratsiyadagi funksiya imzosida borligi (majburiylari to'liqligi) tekshiriladi. Mock ekran noto'g'ri argumentni yashira olmaydi.
 */
// @vitest-environment node
import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { oqishYuki, yozishYuki } from './tomon';

/* Mijoz modullari yo'l o'zgaruvchisi bilan yuklanadi: functions tsconfig brauzer kodini tekshiruvga tortmaydi. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const yukla = (yol: string): Promise<any> => import(/* @vite-ignore */ yol);
const api = await yukla('../../src/admin/subpudrat/api');
const sub = await yukla('../../src/api/t2-sub');
const { aloqalarOl, aloqaTafsilotOl } = await yukla('../../src/api/t2-tomon');

const ILDIZ = resolve(__dirname, '../../..');
const shlyuz = readFileSync(join(ILDIZ, 'frontend/functions/api/tomon.ts'), 'utf8');
const sql = readdirSync(join(ILDIZ, 'supabase/migrations'))
  .filter((f) => f.endsWith('.sql') && !/\.(rollback|acceptance)\.sql$/.test(f)).sort()
  .map((f) => readFileSync(join(ILDIZ, 'supabase/migrations', f), 'utf8').replace(/--[^\n]*/g, ''));

/** Oxirgi `create … function public.nom(` imzosi: argument nomi → default bormi. */
function imzo(nom: string): Map<string, boolean> | null {
  let oxirgi: Map<string, boolean> | null = null;
  for (const s of sql) {
    const re = new RegExp(`create (?:or replace )?function public\\.${nom}\\s*\\(`, 'gi');
    for (const m of s.matchAll(re)) {
      let i = m.index! + m[0].length, chuqur = 1, q = '';
      const qismlar: string[] = [];
      for (; i < s.length && chuqur; i++) {
        const c = s[i];
        if (c === '(') chuqur++;
        if (c === ')') chuqur--;
        if (c === ',' && chuqur === 1) { qismlar.push(q); q = ''; } else if (chuqur) q += c;
      }
      qismlar.push(q);
      oxirgi = new Map(qismlar.map((x) => x.trim()).filter(Boolean).map((x) => [x.split(/\s+/)[0], /\sdefault\s|=/i.test(x)]));
    }
  }
  return oxirgi;
}
const rpcNomi = (kalit: string) => new RegExp(`\\n\\s+${kalit}: '(t2_[a-z0-9_]+)'`).exec(shlyuz)?.[1];

type Sorov = { kalit: string; yuk: Record<string, unknown> | string };
async function ushla(f: () => Promise<unknown>): Promise<Sorov> {
  const sorovlar: Sorov[] = [];
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    if (init?.method === 'POST') {
      const so = JSON.parse(String(init.body)) as Record<string, unknown>;
      sorovlar.push({ kalit: String(so.amal), yuk: yozishYuki(String(so.amal), so) });
    } else {
      const q = new URL(url, 'http://x').searchParams;
      sorovlar.push({ kalit: q.get('bolim')!, yuk: oqishYuki(q.get('bolim')!, q) });
    }
    const javob = JSON.stringify({ ok: false, error: 'x' });
    return { status: 200, text: async () => javob, json: async () => JSON.parse(javob) };
  }));
  await f();
  expect(sorovlar).toHaveLength(1);
  return sorovlar[0];
}
afterEach(() => vi.unstubAllGlobals());

const OP = '11111111-1111-4111-8111-111111111111';
const CHAQIRUVLAR: Array<[string, () => Promise<unknown>]> = [
  ['aloqalar', () => aloqalarOl(1)],
  ['aloqa', () => aloqaTafsilotOl(1, 2)],
  ['sub_boshqaruv', () => sub.subBoshqaruvOl(1, 2)],
  ['sub_ishlarim', () => sub.subIshlarimOl(1)],
  ['sub_aktlar', () => sub.subAktlarOl(1, 'kelgan')],
  ['sub_akt', () => sub.subAktTafsilotOl(1, 2)],
  ['sub_tolov', () => sub.subTolovOl(1)],
  ['sub_kun_navbat', () => sub.subKunNavbatOl(1)],
  ['sub_kun_navbat', () => sub.subKunAktOl(1, 2)],
  ['sub_oy_xulosa', () => sub.subOyXulosaOl(1, '2026-12-01')],
  ['sub_topshir', () => sub.subTopshir(1, { aloqaId: 2, obyektId: 3, qatorlar: [{ qator_id: 4, hajm: 1, narx: 5 }], shartnomaId: 6, qqsFoiz: 12, umumiySumma: 100 })],
  ['sub_topshiriq_bekor', () => sub.subTopshiriqBekor(1, 2)],
  ['sub_akt_yoz', () => sub.subAktYoz(1, { aloqaId: 2, obyektId: 3, oy: '2026-12-01', qatorlar: [{ topshiriq_id: 4, hajm: 1 }], raqam: '1', izoh: 'i' })],
  ['sub_akt_yubor', () => sub.subAktYubor(1, 2)],
  ['sub_akt_qaytar', () => sub.subAktQaytar(1, 2, 'sabab')],
  ['sub_qaror', () => sub.subAktQarori(1, 2, 'qabul')],
  ['sub_kun_hisobot', () => sub.subKunHisobot(1, { topshiriqId: 2, sana: '2026-12-02', hajm: 1 })],
  ['sub_kun_qaror', () => sub.subKunQaror(1, { qatorId: 2, kunOperationId: OP, qaror: 'qabul' })],
  ['sub_akt_qabulli', () => sub.subAktQabulli(1, 2)],
  ['sub_qamrovlar', () => api.qamrovlarOl(1)],
  ['sub_qamrov', () => api.qamrovOl(1, 2)],
  ['sub_qamrov_hisob', () => api.hisobOl(1, 2)],
  ['sub_qamrov_saqla', () => api.qamrovSaqla(1, { aloqaId: 2, obyektId: 3, usul: 'birlik', param: {}, qatorlar: [{ qator_id: 4, hajm: 1, narx: 5 }], qqsFoiz: 12, operationId: OP })],
  ['sub_qamrov_yubor', () => api.qamrovYubor(1, 2)],
  ['sub_qamrov_bekor', () => api.qamrovBekor(1, 2)],
  ['sub_qamrov_javob', () => api.qamrovJavob(1, { id: 2, versiya: 1, javob: 'qarshi', narxlar: [{ qator_id: 4, narx: 5 }], operationId: OP })],
  ['sub_f2_yubor', () => api.f2Yubor(1, 2, 3, OP)],
];

describe('subpudrat: mijoz so‘rovi → shlyuz yuki → SQL imzosi', () => {
  it.each(CHAQIRUVLAR)('%s', async (kalit, chaqir) => {
    const s = await ushla(chaqir);
    expect(s.kalit).toBe(kalit);
    expect(typeof s.yuk, String(s.yuk)).toBe('object');
    const nom = rpcNomi(kalit);
    expect(nom, kalit).toBeTruthy();
    const args = imzo(nom!);
    expect(args, nom).not.toBeNull();
    const yuborilgan = ['p_actor_id', ...Object.keys(s.yuk as object)];
    expect(yuborilgan.filter((k) => !args!.has(k)), `${nom}: imzoda yo‘q`).toEqual([]);
    expect([...args!].filter(([k, bor]) => !bor && !yuborilgan.includes(k)).map(([k]) => k), `${nom}: majburiy argument yuborilmadi`).toEqual([]);
  });
});
