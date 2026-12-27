/** P2: yangi/ishlatilgan select va RPC argumentlari SQL migratsiyalariga mahkamlangan. */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { betonQuyishmi, BETON_EMAS, BETON_NOM } from './beton-fakt';
import { shablonTaklif } from '../nazorat/taklif';
import { tekshiruvShabloni } from '../nazorat/tekshiruv';

const ildiz = resolve(__dirname, '../../../..');
const oqi = (p: string) => readFileSync(resolve(ildiz, p), 'utf8');
const sql = oqi('supabase/migrations/20270302130000_t2_lab_beton_fakt_v1.sql');

describe('t2_lab_beton_fakt_v1', () => {
  it('shlyuz argumentlari funksiya imzosiga mos', () => {
    expect(sql).toMatch(/function public\.t2_lab_beton_fakt_v1\(p_actor_id bigint, p_kompaniya_id bigint\)/);
    expect(oqi('frontend/functions/api/laboratoriya.ts')).toContain("case 'beton_fakt': return { p_kompaniya_id };");
    expect(oqi('frontend/functions/api/laboratoriya.ts')).toContain("beton_fakt: 't2_lab_beton_fakt_v1'");
  });
  it('qaytgan kalitlar klient turiga mos; hajm va pul yo‘q', () => {
    const javob = /jsonb_build_object\('aloqa_id'[^)]*\)\)?/.exec(sql)![0];
    for (const k of ['aloqa_id', 'obyekt_id', 'obyekt_nom', 'sana', 'ish_nomi']) expect(javob).toContain(`'${k}'`);
    expect(javob).not.toMatch(/hajm|summa|narx/);
  });
  it('ko‘rinish sharti t2_lab_obyektlar_v1 bilan bir xil', () => {
    const asl = oqi('supabase/migrations/20270204000300_t2_lab_stol_v1.sql');
    for (const shart of ["g.resurs = 'lab_protokol' and g.holat = 'faol'", "a.holat = 'faol'", "= 'laboratoriya'", "'lab_protokol', 'taqdim', o.id)"]) {
      expect(asl).toContain(shart); expect(sql).toContain(shart);
    }
  });
  it('beton qoidasi klient va SQL da bir xil', () => {
    expect(sql).toContain(`q.nom ~* '(${BETON_NOM.source})'`);
    expect(sql).toContain(`q.nom !~* '(${BETON_EMAS.source.replace("'", "''")})'`);
    expect(betonQuyishmi('Устройство бетонной подготовки', '100 м3')).toBe(true);
    expect(betonQuyishmi('Разборка бетонных полов', 'м3')).toBe(false);
    expect(betonQuyishmi('Бетонная стяжка', '100 м2')).toBe(false);
  });
  it('namuna va sinov so‘rovi argumentlari mavjud funksiyalarga mos', () => {
    const klient = oqi('frontend/src/api/t2-lab-namuna.ts');
    const yuborish = /amal: 'namuna_yoz'[\s\S]{0,400}/.exec(klient)?.[0] ?? '';
    const namuna = oqi('supabase/migrations/20270301220000_t2_lab_oraliq_predpisaniya_v1.sql');
    for (const k of ['obyekt_id', 'obyekt_nom', 'konstruksiya', 'klass', 'quyish_sana', 'kub_soni']) { expect(klient + yuborish).toContain(k); expect(namuna).toContain(`mm->>'${k}'`); }
    expect(oqi('supabase/migrations/20261214500000_t2_lab_sinov_sorov_v1.sql')).toContain("'beton_kub'");
  });
});

describe('tekshiruv takliflari', () => {
  it('ish nomidan mavjud checklist turi; noma’lum — null', () => {
    for (const nom of ['Устройство бетонной подготовки', 'Установка арматуры', 'Штукатурка стен', 'Кладка из кирпича', 'Прокладка кабеля']) {
      expect(tekshiruvShabloni(shablonTaklif(nom)!), nom).toBeTruthy();
    }
    expect(shablonTaklif('Штукатурка стен')).toBe('suvoq');
    expect(shablonTaklif('Прочие работы')).toBeNull();
  });
});
