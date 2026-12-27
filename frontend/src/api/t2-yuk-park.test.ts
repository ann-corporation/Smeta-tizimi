// @vitest-environment node
/** Park, reys qaydi va tarif: har yuborilgan argument migratsiyadagi SQL funksiyasiga bog'langan; `{ok:true}` javobi muvaffaqiyat sanalmaydi. */
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('./supabase', () => ({ yangiOperationId: () => '123e4567-e89b-42d3-a456-426614174000' }));
import * as park from './t2-yuk-park';
import { ytTarifQosh, ytTariflar } from './t2-yuk-tarif';
import { quraRpc } from '../../functions/_shared/yuk-tashish';

const PAPKA = fileURLToPath(new URL('../../../supabase/migrations/', import.meta.url));
const SQL = readdirSync(PAPKA).filter((f) => f.endsWith('.sql') && !/\.(rollback|acceptance)\.sql$/.test(f)).sort().map((f) => readFileSync(PAPKA + f, 'utf8'));
/** Funksiyaning eng oxirgi ta'rifi. */
function tana(nom: string): string {
  for (const s of [...SQL].reverse()) {
    const i = s.search(new RegExp(`create or replace function public\\.${nom}\\s*\\(`, 'i'));
    if (i < 0) continue;
    const bosh = s.indexOf('$', i);
    const teg = s.slice(bosh).match(/^\$[a-z_]*\$/i)![0];
    return s.slice(i, s.indexOf(teg, bosh + teg.length));
  }
  throw new Error('funksiya yo‘q: ' + nom);
}
const tarmoq = (javob: unknown) => { const f = vi.fn(async (_u: string, _i?: RequestInit) => Response.json(javob)); vi.stubGlobal('fetch', f); return f; };
afterEach(() => vi.unstubAllGlobals());

const CHAQIRUV: Array<[string, () => Promise<{ ok: boolean }>]> = [
  ['oz_park', () => park.ytOzPark()],
  ['haydovchi_karta', () => park.ytHaydovchiKarta('Sinov', '+998901234567')],
  ['haydovchi_bogla', () => park.ytHaydovchiBogla(1, 'login')],
  ['oz_reys', () => park.ytOzReys(1, { mashina_id: 2, haydovchi_karta_id: 3 })],
  ['park_qayd', () => park.ytParkQayd()],
  ['park_haydovchi', () => park.ytParkHaydovchi({ haydovchi_karta_id: 1, mashina_id: 2, dam: true, guvohnoma_raqam: 'AA1234', guvohnoma_muddat: '2027-01-01' })],
  ['park_hujjat', () => park.ytParkHujjat(1, 'sugurta', '2027-01-01')],
  ['reys_qayd', () => park.ytReysQayd(1, { yuklangan_t: 1, yuklangan_m3: 1, tushirishga_keldi: true })],
  ['reys_qayd_ol', () => park.ytReysQaydOl(1)],
];

describe('park va reys qaydi — server shartnomasi', () => {
  it.each(CHAQIRUV)('%s: chala javob rad etiladi va har argument SQL da bor', async (amal, chaqir) => {
    const f = tarmoq({ ok: true });
    expect((await chaqir()).ok).toBe(false);
    const so = JSON.parse(String(f.mock.calls[0][1]!.body)) as { amal: string; data: Record<string, unknown> };
    expect(so.amal).toBe(amal);
    const q = quraRpc(so.amal, 7, { ...so, operation_id: '123e4567-e89b-42d3-a456-426614174000' });
    expect(q.ok).toBe(true);
    if (!q.ok) return;
    const sql = tana(q.rpc);
    for (const p of Object.keys(q.body)) expect(sql, `${q.rpc}: ${p}`).toContain(p);
    for (const k of Object.keys(so.data)) expect(sql, `${q.rpc}: ${k}`).toContain(`'${k}'`);
  });
});

describe('tashish tarifi', () => {
  it('o‘qish: bolim va ustunlar SQL bilan mos; chala javob — null', async () => {
    const f = tarmoq({ ok: true });
    expect(await ytTariflar(5)).toBeNull();
    const so = JSON.parse(String(f.mock.calls[0][1]!.body));
    expect(so).toMatchObject({ soro: 'transport_ol_v1', bolim: 'sozlama', kompaniya_id: 5 });
    expect(tana('t2_transport_ol_v1')).toContain(`'${so.bolim}'`);
    tarmoq({ ok: true, natija: { ok: true, tariflar: [{ id: 1, nom: 'Qum', holat: 'faol', qqs_foiz: 12, tonna_km_narx: '500', marja_foiz: 20 }] } });
    expect((await ytTariflar(5))![0].tarif).toMatchObject({ tonnaKmNarx: 500, marjaFoiz: null });
  });
  it('yozish: id siz javob muvaffaqiyat emas; data kalitlari funksiyada bor', async () => {
    const f = tarmoq({ ok: true });
    expect(await ytTarifQosh(5, { nom: 'Qum', tonna_km_narx: 1, reys_narx: null, soat_narx: null })).toBe(false);
    const so = JSON.parse(String(f.mock.calls[0][1]!.body));
    const sql = tana('t2_tr_tarif_saqla_v1');
    for (const k of Object.keys(so.data)) expect(sql).toContain(`'${k}'`);
  });
});
