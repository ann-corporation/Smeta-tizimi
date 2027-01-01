import { createHash } from 'node:crypto';
import { gzipSync } from 'node:zlib';
import type { Page } from '@playwright/test';

/**
 * Kichik sintetik normativ kutubxona (haqiqiy ma'lumot emas): NormLibraryCatalog ochadigan manifest + navigatsiya + works.jsonl.gz +
 * bitta kolleksiya shardi. Manifest SHA-256 va bayt hajmi bilan tekshiriladi, shuning uchun hammasi shu yerda hisoblanadi.
 * Shifrlar kirill «Е» bilan (haqiqiy kutubxonadagidek) — testda lotin «E» bilan yoziladi.
 */
const REVISION = '66bb1a23bd18c63006d447b5';
const kolOl = (w: Ish) => w.table.split('-')[0];

export type Ish = { key: string; name: string; table: string; measure: string; recipes: Array<{ res: string; grp: string; name: string; unit: string; qty: number }> };
export const ISHLAR: Ish[] = [
  { key: 'Е8-1-1', name: 'Бетон фундаментов', table: 'Е8-1', measure: '1 м3', recipes: [
    { res: '1-100-10', grp: 'labour', name: 'Затраты труда рабочих', unit: 'чел.-ч', qty: 2.5 },
    { res: '000101', grp: 'material', name: 'Бетон В25', unit: 'м3', qty: 1.02 }] },
  { key: 'Е8-1-2', name: 'Бетон армированный фундаментов', table: 'Е8-1', measure: '1 м3', recipes: [
    { res: '1-100-10', grp: 'labour', name: 'Затраты труда рабочих', unit: 'чел.-ч', qty: 3 },
    { res: '000101', grp: 'material', name: 'Бетон В25', unit: 'м3', qty: 1.02 },
    { res: '000202', grp: 'material', name: 'Арматура', unit: 'кг', qty: 90 }] },
  { key: 'Е8-2-1', name: 'Штукатурка стен', table: 'Е8-2', measure: '1 м2', recipes: [
    { res: '000303', grp: 'material', name: 'Раствор цементный', unit: 'м3', qty: 0.02 }] },
];

const sha = (b: Buffer) => createHash('sha256').update(b).digest('hex');

export function katalogFayllari(ishlar: Ish[] = ISHLAR, nomlar: Record<string, string> = { Е8: 'Бетонные работы', 'Е8-1': 'Фундаменты', 'Е8-2': 'Отделка' }): Record<string, Buffer> {
  const works = ishlar.map((w, i) => ({ key: w.key, source_id: `norm-library:${REVISION}:${w.key}`, source: i + 1, kind: 'ШНК', code: w.key, name: w.name,
    table_key: w.table, collection_key: kolOl(w), section_key: null, measure: w.measure, calculation_approved: false, acceptance_status: 'REVIEW_ONLY' }));
  const kollar = [...new Set(ishlar.map(kolOl))], jadvallar = [...new Set(ishlar.map(w => w.table))];
  const navigation = { revision: REVISION, collections: kollar.map(k => ({ key: k, title: `${k} · ${nomlar[k] ?? k}` })), sections: [],
    tables: jadvallar.map(j => ({ key: j, title: nomlar[j] ?? j, parent: j.split('-')[0] })) };
  const f: Record<string, Buffer> = {
    'navigation.json': Buffer.from(JSON.stringify(navigation)),
    'works.jsonl.gz': gzipSync(Buffer.from(works.map(w => JSON.stringify(w)).join('\n'))),
  };
  for (const k of kollar) {
    const oz = ishlar.filter(w => kolOl(w) === k);
    const recipes = Object.fromEntries(oz.map(w => [w.key, w.recipes.map((r, pos) => ({ norm_key: w.key, pos, res_code: r.res, grp: r.grp, name: r.name, unit: r.unit, qty: r.qty }))]));
    f[`collection-${k}.json`] = Buffer.from(JSON.stringify({ revision: REVISION, key: k, calculation_approved: false, works: works.filter(w => w.collection_key === k), recipes }));
  }
  const meta = (file: string) => ({ file, bytes: f[file].byteLength, sha256: sha(f[file]) });
  const manifest = { schema: 'norm-library-release-v1', revision: REVISION, status: 'REVIEW_ONLY', calculation_approved: false, counts: { works: works.length },
    objects: Object.keys(f).map(meta), collection_shards: Object.fromEntries(kollar.map(k => [k, { ...meta(`collection-${k}.json`), works: works.filter(w => w.collection_key === k).length }])) };
  f['manifest.json'] = Buffer.from(JSON.stringify(manifest));
  return f;
}

/** `/api/norm-library?f=...` ni xotiradan beradi (mockBffOrnat'dan KEYIN chaqiring: oxirgi yo'l ustun). */
export async function katalogniUlash(page: Page, fayllar = katalogFayllari()) {
  await page.route('**/api/norm-library**', async (r) => {
    const nom = new URL(r.request().url()).searchParams.get('f') ?? '';
    const body = fayllar[nom];
    if (!body) return r.fulfill({ status: 404, body: 'yo\u2018q' });
    return r.fulfill({ status: 200, contentType: nom.endsWith('.json') ? 'application/json' : 'application/octet-stream', body });
  });
}
