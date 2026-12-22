/** WP-13 (Z-03, Z-07, F-02, F-03, F-11): sun'iy ma'lumotlar (real obyekt/summa/id emas). */
import { describe, expect, it } from 'vitest';
import { toolChaqir } from '../src/tool';
import { almashtirilganIzoh, f2TahrirYadro, faktYozOk, mumkinEmasSabab } from '../src/tools/ish-oqimi';
import { qolganMaterialOgoh, tarkibQoladi, tarkibSolishtir } from '../src/tools/zamena';
import { TOOLLAR } from '../src/server';
import { mockMuhit } from './mock';

const q = (id: number, tur: string, nom: string) => ({ id, ota_id: 50, tur, kod: null, nom, birlik: 'm3', hajm: null, narx: null, norma: 1, qoshimcha: false, zamena: false, replaces_line_id: null, obyekt_id: 900, kat: null, versiya: 1, tartib: id });

describe('Z-03 material qoladi', () => {
  const asl = [q(51, 'rs', 'Mehnat'), q(52, 'mat', 'Beton M100'), q(53, 'mat', 'Alohida sinov materiali')] as never[];
  const yangi = [{ nom: 'Mehnat', birlik: 'm3', norma: 1 }, { nom: 'Beton M100', birlik: 'm3', norma: 1 }];
  it('yangi tarkibda yo\'q material ogohlantiriladi va ro\'yxatda qoladi', () => {
    const f = tarkibSolishtir(asl, yangi);
    const o = qolganMaterialOgoh(asl, f);
    expect(o.join(' ')).toMatch(/MATERIAL QOLADI/); expect(o.join(' ')).toMatch(/#53/);
    expect(tarkibQoladi(f).qoladi).toHaveLength(1); expect(tarkibQoladi(f).otadi).toHaveLength(2);
  });
  it('hamma resurs o\'tsa ogohlantirish yo\'q', () => {
    const f = tarkibSolishtir(asl.slice(0, 2), yangi);
    expect(qolganMaterialOgoh(asl.slice(0, 2), f)).toEqual([]);
  });
});

describe('F-03 nega mumkin qator qo\'shilmaydi', () => {
  it('zamena yopgan, bajarilmadi, faol emas, qoldiq yo\'q va topilmadi sabablari', async () => {
    const { mu } = mockMuhit((sql) => {
      if (sql.includes('select to_regclass($1)')) return [{ bor: true }];
      if (sql.includes('to_regprocedure')) return [{ bor: true }];
      if (sql.includes('as zamena_id')) return [
        { id: 1, nom: 'A', versiya_holat: 'faol', obyekt_id: 900, mumkin: 5, baj: false, yopilgan: true, zamena_id: 77 },
        { id: 2, nom: 'B', versiya_holat: 'faol', obyekt_id: 900, mumkin: 5, baj: true, yopilgan: false, zamena_id: null },
        { id: 3, nom: 'C', versiya_holat: 'almashtirilgan', obyekt_id: 900, mumkin: 5, baj: false, yopilgan: false, zamena_id: 78 },
        { id: 4, nom: 'D', versiya_holat: 'faol', obyekt_id: 900, mumkin: 0, baj: false, yopilgan: false, zamena_id: null },
      ];
      return undefined;
    });
    const h = await mu.oqish((m) => mumkinEmasSabab(m, 900, [1, 2, 3, 4, 9]));
    expect(h.map((x) => x.kod)).toEqual(['zamena_yopgan', 'bajarilmadi', 'faol_emas', 'qoldiq_yoq', 'topilmadi']);
    expect(h[0].zamena_id).toBe(77); expect(h[0].matn).toMatch(/zamena #77/);
  });
});

describe('F-02 almashtirilgan qator xatosi id va zamenani aytadi', () => {
  it('almashtirilganIzoh: id, nom, zamena', async () => {
    const { mu } = mockMuhit((sql) => (sql.includes('left join lateral') ? [{ id: 5, nom: 'Eski', zamena_id: 6, zamena_nom: 'Yangi' }] : undefined));
    const s = await mu.oqish((m) => almashtirilganIzoh(m, [5]));
    expect(s).toMatch(/#5/); expect(s).toMatch(/zamena #6/);
  });
});

describe('Z-07 fakt storno yo\'li', () => {
  const tav = { oid: 1, nom: 't2_fakt_yoz_v2', default_soni: 0, toplam: false, arg_nomlar: ['p_obyekt_id', 'p_sana', 'p_qatorlar', 'p_actor_id', 'p_operation_id', 'p_izoh', 'p_raqam', 'p_actor_label'], arg_turlar: ['bigint', 'date', 'jsonb', 'bigint', 'uuid', 'text', 'text', 'text'] };
  it('FAKT_DERIVED_OR_ROLLUP_LINE xatosiga ota ish id si qo\'shiladi', async () => {
    const { mu } = mockMuhit((sql, p) => {
      if (sql.includes('proargnames') && p[1] === 't2_fakt_yoz_v2') return [tav];
      if (sql.includes('"t2_fakt_yoz_v2"(')) return [{ x: { ok: false, code: 'FAKT_DERIVED_OR_ROLLUP_LINE' } }];
      if (sql.includes('left join public.t2_qator p on p.id = q.ota_id')) return [{ id: 51, tur: 'rs', nom: 'Mehnat', ota_id: 50, ota_tur: 'bl', ota_nom: 'Ish' }];
      return undefined;
    });
    const xato = await mu.oqish((m) => faktYozOk(m, { p_obyekt_id: 900, p_sana: '2026-01-01', p_qatorlar: [{ qator_id: 51, hajm: -1 }], p_actor_id: 7, p_operation_id: '00000000-0000-4000-8000-000000000001', p_izoh: null, p_raqam: null, p_actor_label: 'x' }, 7)).catch((e: Error) => e);
    expect(String(xato)).toMatch(/FAKT_DERIVED_OR_ROLLUP_LINE/); expect(String(xato)).toMatch(/ota ish #50/); expect(String(xato)).toMatch(/fakt_yoz/);
  });
});

describe('F-02 tool sxemasi', () => {
  it('f2_qoralama_tahrir almashtirilganni_otkaz qabul qiladi', () => {
    const t = TOOLLAR.find((x) => x.nom === 'f2_qoralama_tahrir')!;
    expect(Object.keys(t.kirish)).toContain('almashtirilganni_otkaz');
    void toolChaqir; void f2TahrirYadro;
  });
});
