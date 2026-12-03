import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { joriyYigindi, narxNomalum, narxYorliq, topildimi } from './joriy';
import type { NarxJoriyNatija } from './tiplar';

const bor = (narx: number, taxminiy = false): NarxJoriyNatija => ({
  ok: true, narx, manba: taxminiy ? 'indeks' : 'xarid', daraja: taxminiy ? 4 : 2, manba_tur: taxminiy ? 'indeks' : 'prixod', manba_id: null,
  sana: '2026-01-01', amal_gacha: null, ishonch: taxminiy ? 'taxminiy' : 'kuzatilgan', yorliq: taxminiy ? 'taxminiy' : 'kuzatilgan', taxminiy,
  nds_holati: 'nds_siz', hudud: null, hudud_mos: 'nomalum', eskirgan_kun: 3, kuzatuv_id: 1,
});
const yoq: NarxJoriyNatija = {
  ok: true, narx: null, manba: null, daraja: null, manba_tur: null, manba_id: null, sana: null, amal_gacha: null, ishonch: null,
  yorliq: 'nomalum', taxminiy: false, nds_holati: null, hudud: null, hudud_mos: null, eskirgan_kun: null, kuzatuv_id: null,
};

describe('narx-dinamika joriy', () => {
  it('NULL narx 0 ga aylanmaydi, jami faqat ma\'lumlardan', () => {
    expect(narxNomalum(yoq)).toBe(true);
    expect(topildimi(yoq)).toBe(false);
    expect(narxYorliq({ ok: false, code: 'SANA_REQUIRED' })).toBe('nomalum');
    expect(joriyYigindi([{ hajm: 2, joriy: bor(10) }, { hajm: 5, joriy: yoq }, { hajm: 1, joriy: bor(7, true) }])).toEqual({ jami: 27, nomalum: 1, taxminiy: 1 });
  });
  it('SQL imzosi tiplar bilan mos (muzlatilgan)', () => {
    const sql = readFileSync(join(process.cwd(), '..', 'supabase', 'migrations', '20270130000100_t2_narx_kuzatuv_v1.sql'), 'utf8');
    const imzo = /function public\.t2_narx_joriy_v1\(([\s\S]*?)\)\s*returns/.exec(sql)?.[1] ?? '';
    const nomlar = [...imzo.matchAll(/p_(\w+)/g)].map((m) => m[1]);
    expect(nomlar).toEqual(['kompaniya_id', 'kod', 'nom', 'birlik', 'hudud', 'sana', 'qator_id', 'kat', 'baza_narx', 'baza_sana', 'xarid_kun']);
  });
});
