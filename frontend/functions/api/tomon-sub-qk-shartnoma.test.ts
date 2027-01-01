/**
 * Qo'shimcha kelishuv va hisob-kitob (20270302110000): mijoz so'rovi → shlyuz yuki → SQL imzosi. Har yangi RPC argumenti
 * migratsiyada borligi (majburiylari to'liqligi) tekshiriladi.
 */
// @vitest-environment node
import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { oqishYuki, yozishYuki } from './tomon';

/* Mijoz moduli yo'l o'zgaruvchisi bilan yuklanadi: functions tsconfig brauzer kodini tekshiruvga tortmaydi. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const yukla = (yol: string): Promise<any> => import(/* @vite-ignore */ yol);
const api = await yukla('../../src/admin/subpudrat/api');

const ILDIZ = resolve(__dirname, '../../..');
const shlyuz = readFileSync(join(ILDIZ, 'frontend/functions/api/tomon.ts'), 'utf8');
const sql = readdirSync(join(ILDIZ, 'supabase/migrations'))
  .filter((f) => f.endsWith('.sql') && !/\.(rollback|acceptance)\.sql$/.test(f)).sort()
  .map((f) => readFileSync(join(ILDIZ, 'supabase/migrations', f), 'utf8').replace(/--[^\n]*/g, ''));

function imzo(nom: string): Map<string, boolean> | null {
  let oxirgi: Map<string, boolean> | null = null;
  for (const s of sql) {
    for (const m of s.matchAll(new RegExp(`create (?:or replace )?function public\\.${nom}\\s*\\(`, 'gi'))) {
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
    return { json: async () => ({ ok: false, error: 'x' }) };
  }));
  await f();
  expect(sorovlar).toHaveLength(1);
  return sorovlar[0];
}
afterEach(() => vi.unstubAllGlobals());

const OP = '11111111-1111-4111-8111-111111111111';
const CHAQIRUVLAR: Array<[string, () => Promise<unknown>]> = [
  ['sub_qamrov_jarayon', () => api.hisobKitobOl(1, 2)],
  ['sub_qamrov_rekvizit', () => api.rekvizitOl(1, 2)],
  ['sub_qamrov_qk_yubor', () => api.qkYubor(1, { id: 2, versiya: 1, qatorlar: [{ qator_id: 4, hajm: 1, narx: 5 }], param: { k: 1 }, izoh: 'i', operationId: OP })],
  ['sub_qamrov_qk_javob', () => api.qkJavob(1, { id: 2, raqam: 3, javob: 'qabul' })],
  ['sub_qamrov_muddat', () => api.muddatSaqla(1, 2, '2027-01-15')],
  ['sub_qamrov_muddat', () => api.muddatSaqla(1, 2, null)],
  ['sub_qamrov_xarajat', () => api.xarajatSaqla(1, 2, 100)],
  ['sub_qamrov_shartnoma', () => api.shartnomaBogla(1, 2, 3)],
  ['sub_qamrov_foiz', () => api.foizSaqla(1, { shartnomaId: 3, versiya: 2, param: { retention_foiz: 5, avans_zachet_foiz: null }, operationId: OP })],
  ['sub_qamrov_saqla', () => api.qamrovSaqla(1, { aloqaId: 2, obyektId: 3, usul: 'koef', param: { k: 1 }, qatorlar: [{ qator_id: 4 }], qqsFoiz: 12, shartnomaId: 6, operationId: OP })],
];

describe('qo‘shimcha kelishuv: mijoz so‘rovi → shlyuz yuki → SQL imzosi', () => {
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
  it('shartnoma ajratishda yuboriladi', async () => {
    const s = await ushla(CHAQIRUVLAR[CHAQIRUVLAR.length - 1][1]);
    expect((s.yuk as Record<string, unknown>).p_shartnoma_id).toBe(6);
  });
  it('yangi funksiyalar yo‘q bo‘lsa shlyuz FUNKSIYA_YOQ deydigan nom ostida', () => {
    for (const [kalit] of CHAQIRUVLAR) if (kalit !== 'sub_qamrov_foiz') expect(rpcNomi(kalit)).toMatch(/^t2_sub_(qamrov_|f2_yubor)/);
  });
  it('yaroqsiz yuk rad etiladi', () => {
    expect(typeof yozishYuki('sub_qamrov_qk_yubor', { kompaniya_id: 1, qamrov_id: 2, versiya: 1, qatorlar: [] })).toBe('string');
    expect(typeof yozishYuki('sub_qamrov_qk_javob', { kompaniya_id: 1, qamrov_id: 2, raqam: 3, javob: 'x' })).toBe('string');
    expect(typeof yozishYuki('sub_qamrov_muddat', { kompaniya_id: 1, sub_akt_id: 2, muddat: '15.01' })).toBe('string');
    expect(typeof yozishYuki('sub_qamrov_xarajat', { kompaniya_id: 1, qamrov_id: 2, summa: -1 })).toBe('string');
    const foiz = { kompaniya_id: 1, shartnoma_id: 3, versiya: 2, operation_id: OP };
    for (const param of [undefined, {}, { retention_foiz: 101 }, { retention_foiz: '5' }, { avans_zachet_foiz: -1 }, { kafolat_oy: 1.5 }, { boshqa: 1 }]) expect(typeof yozishYuki('sub_qamrov_foiz', { ...foiz, param }), JSON.stringify(param)).toBe('string');
    expect((yozishYuki('sub_qamrov_foiz', { ...foiz, param: { retention_foiz: null, kafolat_oy: 12, boshqa: 1 } }) as Record<string, unknown>).p_param).toEqual({ retention_foiz: null, kafolat_oy: 12 });
  });
});
