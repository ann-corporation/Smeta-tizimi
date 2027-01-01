/** r6 P3 «Hujjat va qabul»: sof mantiq + select/RPC argumentlarining migratsiya SQL bilan mosligi. Sintetik ma'lumot. */
import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { kamchilikQatorlari, ilovaHujjatlar, soprovodVaraq, type TopshirishManba } from '../oy-topshirish';
import { komissiyaToldir } from '../ijro-tayyorla';
import { saqlashOgohlari } from './aosr-ogoh';
import { dalilReja, type DalilManba } from './aosr-dalil';

const q = (x: object) => ({ akt_qator_id: 1, qator_id: 10, kod: null, nom: 'A', birlik: 'm3', f2_hajm: 2, fakt_hajm: 2, yashirin: true, holat: 'qoplangan', tasdiq_hajm: null, aosrlar: [], ...x });
const manba: TopshirishManba = {
  tasdiqlangan: true, oy: '2026-11', obyektId: 7,
  qamrov: { akt_id: 1, qisqartirilgan: false, xulosa: { fakt_korinadi: true } as never, qatorlar: [
    q({ qator_id: 11, nom: 'Faktsiz', fakt_hajm: null }),
    q({ qator_id: 12, nom: 'Aktsiz', holat: 'yoq' }),
    q({ qator_id: 13, nom: 'Kutmoqda', holat: 'kutmoqda', aosrlar: [{ aosr_id: 55, asos: 'x', hajm: null }] }),
  ] as never },
  aosrlar: [], sinov: [], protokollar: [], nazorat: null, ijro: null,
  subAktlar: [
    { id: 1, obyekt_id: 7, oy: '2026-11-01', holat: 'qabul', raqam: '3', sub_nom: 'S', qaror_vaqti: '2026-11-20T10:00:00Z' },
    { id: 2, obyekt_id: 7, oy: '2026-11-01', holat: 'yuborilgan', raqam: '4', sub_nom: 'S', qaror_vaqti: null },
    { id: 3, obyekt_id: 8, oy: '2026-11-01', holat: 'qabul', raqam: '5', sub_nom: 'S', qaror_vaqti: null },
  ] as never,
};

describe('Oyni topshirish', () => {
  it('har kamchilik aniq qator / oy / aktga olib boradi', () => {
    const k = kamchilikQatorlari(manba, 7);
    expect(k.fakt).toEqual([{ nom: 'Faktsiz', yol: '/admin/fakt?obyekt=7&q=Faktsiz' }]);
    expect(k.aosr?.map((x) => x.yol)).toEqual(['/admin/aosr?obyekt=7&oy=2026-11&qator=12&taklif=1', '/admin/aosr?obyekt=7&oy=2026-11&akt=55']);
  });
  it('faqat shu obyekt va oyning QABUL qilingan subpudrat akti to‘plamga kiradi', () => {
    expect(ilovaHujjatlar(manba).filter((h) => h.tur === 'Акт субподрядчика').map((h) => [h.raqam, h.sana])).toEqual([['3', '2026-11-20']]);
  });
  it('soprovod xatda «НАМУНА» belgisi bor, raqam va sana bo‘sh', () => {
    const matn = JSON.stringify(soprovodVaraq([], { obyekt: 'O', oy: '2026-11', raqam: null }));
    expect(matn).toContain('НАМУНА');
    expect(matn).toContain('СОПРОВОДИТЕЛЬНОЕ ПИСЬМО');
  });
});

describe('AOSR', () => {
  it('oldingi aktdan loyihachi o‘rniga prorab ismi olinmaydi', () => {
    const r = komissiyaToldir(null, { komissiya: [{ rol: 'smo', fio: 'Prorab P.' }, { rol: 'loyihachi', fio: 'Prorab P.' }, { rol: 'texnadzor', fio: 'Nazorat N.' }] });
    expect(r.komissiya).toEqual([{ rol: 'smo', fio: 'Prorab P.' }, { rol: 'loyihachi' }, { rol: 'texnadzor', fio: 'Nazorat N.' }]);
  });
  it('saqlashdan oldin: sana tartibi, imzochi, takror raqam, smetadan ortiq hajm', () => {
    const o = saqlashOgohlari({
      forma: { tur: 'aosr', raqam: '5', sana: '2026-11-10', tugash_sana: '2026-11-12', komissiya: [{ rol: 'smo', fio: '' }] },
      aktlar: [{ id: 1, tur: 'aosr', raqam: '5', holat: 'yangi' }],
      ortiqcha: [{ nom: 'Beton', fakt: 11, smeta: 10 }, { nom: 'Noma’lum', fakt: 5, smeta: null }],
    });
    expect(o.map((x) => x.kod)).toEqual(['ish_aktdan_keyin', 'imzochi_yoq', 'raqam_takror', 'hajm_ortiq']);
    expect(o[3].tafsilot).toBe('Beton');
  });
  it('to‘g‘ri akt va bekor qilingan raqam - ogohlantirish yo‘q', () => {
    expect(saqlashOgohlari({ forma: { raqam: '5', sana: '2026-11-12', tugash_sana: '2026-11-12', komissiya: [{ rol: 'smo', fio: 'A' }] },
      aktlar: [{ id: 1, raqam: '5', holat: 'bekor' }], ortiqcha: [] })).toEqual([]);
  });
  it('dalil faqat bog‘lanish bor bo‘lsa biriktiriladi', () => {
    const m = { fotolar: [{ document_id: 100, manba_turi: 'qator', manba_id: 10 }, { document_id: 101, manba_turi: 'qator', manba_id: 99 }, { document_id: 102, manba_turi: 'umumiy', manba_id: null }],
      protokollar: [{ id: 1, natija: 'mos', qator_ids: [10], aosr_ids: [] }, { id: 2, natija: 'mos', qator_ids: [99], aosr_ids: [] },
        ...['mos_emas', 'kutilmoqda', 'nomalum', null].map((natija, i) => ({ id: 3 + i, natija, qator_ids: [10], aosr_ids: [] }))] } as unknown as DalilManba;
    const r = dalilReja([10], m);
    expect(r.fotoDocIdlar).toEqual([100]);
    expect(r.protokollar.map((p) => p.id)).toEqual([1]);
  });
});

describe('server shartnomasi (migratsiya SQL)', () => {
  const dir = resolve(__dirname, '../../../../supabase/migrations');
  const sql = readdirSync(dir).filter((f) => f.endsWith('.sql') && !/rollback|acceptance/.test(f)).sort().map((f) => readFileSync(resolve(dir, f), 'utf8')).join('\n');
  const imzo = (fn: string) => new RegExp(`create or replace function public\\.${fn}\\s*\\(([\\s\\S]*?)\\)\\s*returns`, 'i').exec(sql)?.[1] ?? '';
  const tomon = readFileSync(resolve(__dirname, '../../../functions/api/tomon.ts'), 'utf8');

  it('t2_qator.id va hajm ustunlari mavjud (smeta hajmi o‘qiladi)', () => {
    const t = /create table (?:if not exists )?public\.t2_qator\s*\(([\s\S]*?)\n\);/i.exec(sql)?.[1] ?? '';
    const ustun = (u: string) => new RegExp(`(^|\\n)\\s*${u}\\s`, 'i').test(t) || new RegExp(`t2_qator\\s+add column (if not exists )?${u}\\s`, 'i').test(sql)
      || new RegExp(`\\bq\\.${u}\\b`).test(sql);
    expect(ustun('id')).toBe(true);
    expect(ustun('hajm')).toBe(true);
  });
  it('dalil biriktirish va e’tirozga javob funksiya argumentlari', () => {
    for (const [fn, args] of [
      ['t2_lab_protokol_bog_saqla_v1', ['p_kompaniya_id', 'p_protokol_id', 'p_aosr_ids', 'p_qator_ids']],
      ['t2_aosr_foto_biriktir_v1', ['p_kompaniya_id', 'p_aosr_id', 'p_document_ids']],
      ['t2_foto_dalil_royxat_v1', ['p_obyekt_id', 'p_manba_turi', 'p_limit']],
      ['t2_izoh_yoz_v1', ['p_aloqa_id', 'p_manba_jadval', 'p_manba_id', 'p_matn', 'p_ota_izoh_id']],
      ['t2_izohlar_v1', ['p_akt_id', 'p_aloqa_id']],
      ['t2_sub_akt_royxat_v1', ['p_kompaniya_id', 'p_yonalish']],
    ] as const) for (const a of args) expect(imzo(fn), `${fn}.${a}`).toContain(a);
    expect(tomon).toContain("sub_aktlar: 't2_sub_akt_royxat_v1'");
  });
  it('sub akt ro‘yxati «kelgan» yo‘nalishi va javobdagi kalitlar SQL da bor', () => {
    const tana = sql.slice(sql.lastIndexOf('create or replace function public.t2_sub_akt_royxat_v1('), sql.lastIndexOf('create or replace function public.t2_sub_akt_royxat_v1(') + 3000);
    for (const k of ['kelgan', 'obyekt_id', 'oy', 'holat', 'raqam', 'sub_nom', 'qaror_vaqti']) expect(tana, k).toContain(k);
  });
});
