/**
 * Contract (20270208000200): t2_zakazchik_bugun_v1 — to'lov yozuvi yo'q bo'lsa tolangan.summa NULL (noma'lum, 0 emas);
 * qarz = F3 - coalesce(to'langan, 0) (ruxsat bo'lsa) — avvalgi natija o'zgarmaydi. UI null to'langanni jamiga 0 bo'lib qo'shmaydi.
 */
import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { BugunObyekt } from '../../api/t2-tomon';
import { portfelJami, ustunQiymati } from './bugun-yordam';

const MIG = join(process.cwd(), '..', 'supabase', 'migrations');
/** Funksiyaning eng oxirgi (versiya bo'yicha) ta'rifi — rollback/acceptance fayllarisiz. */
function oxirgiTarif(nom: string): { fayl: string; matn: string } {
  const fayllar = readdirSync(MIG).filter((f) => f.endsWith('.sql') && !/\.(rollback|acceptance)\.sql$/.test(f)).sort();
  let topildi: { fayl: string; matn: string } | null = null;
  for (const f of fayllar) {
    const s = readFileSync(join(MIG, f), 'utf8');
    const i = s.indexOf(`create or replace function public.${nom}(`);
    if (i >= 0) topildi = { fayl: f, matn: s.slice(i, s.indexOf('$$;', i)) };
  }
  if (!topildi) throw new Error(`${nom} topilmadi`);
  return topildi;
}

const ob = (o: Partial<BugunObyekt> = {}): BugunObyekt => ({
  aloqa_id: 1, qarshi_kompaniya_id: 9, qarshi_nom: 'P', obyekt_id: 1, obyekt_nom: 'O', shartnoma_id: 5, shartnoma_raqam: '1', shartnoma_summa: null,
  smeta: null, fakt: null, f2: null, f3: null, tolangan: null, qarz: null, xabar_kutilmoqda: 0, kutayotgan_taqdim: 0, ochiq_murojaat: 0, ...o,
});

describe('t2_zakazchik_bugun_v1 — NULL qoidasi', () => {
  const { fayl, matn } = oxirgiTarif('t2_zakazchik_bugun_v1');

  it('oxirgi ta\'rifda tolangan.summa coalesce(..., 0) emas', () => {
    expect(fayl >= '20270208000200', fayl).toBe(true);
    expect(matn).not.toMatch(/coalesce\(sum\(case when t3\.tur/);
    expect(matn).toMatch(/'summa', sum\(case when t3\.tur = 'qaytarim'/);
  });

  it('qarz formulasi to\'lov yozuvi yo\'qligini 0 deb hisoblaydi (F3 to\'liq qarz), ruxsat yo\'q bo\'lsa NULL', () => {
    expect(matn).toMatch(/- coalesce\(\(x->'tolangan'->>'summa'\)::numeric, 0\)/);
    expect(matn).toMatch(/jsonb_typeof\(x->'tolangan'\) = 'object'/);
  });

  it('UI: to\'lov yozuvi yo\'q obyekt to\'langan jamiga 0 bo\'lib kirmaydi', () => {
    const tolovsiz = ob({ obyekt_id: 1, f3: { soni: 1, summa: 500, oxirgi_sana: null }, tolangan: { soni: 0, summa: null, oxirgi_sana: null }, qarz: 500 });
    const tolovli = ob({ obyekt_id: 2, f3: { soni: 1, summa: 300, oxirgi_sana: null }, tolangan: { soni: 1, summa: 100, oxirgi_sana: null }, qarz: 200 });
    expect(ustunQiymati(tolovsiz, 'tolangan')).toBeNull();
    const j = portfelJami([tolovsiz, tolovli]);
    expect(j.tolangan).toEqual({ summa: 100, nomalum: 1 });
    expect(j.qarz).toEqual({ summa: 700, nomalum: 0 });
  });
});
