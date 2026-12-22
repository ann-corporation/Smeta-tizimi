/** Kengaytirilgan MCP toollari va tuzatilgan kamchiliklar sinovlari (mock PG / R2; haqiqiy bazaga tegilmaydi). */
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { qatorlarOl, holatlarOl } from '../src/malumot';
import { TOOLLAR } from '../src/server';
import { toolChaqir } from '../src/tool';
import { f2Tuzatish, f2Podval, f2PodvalKorish, f2Tarix, forma3Bog } from '../src/tools/f2-kengaytma';
import { ishTahrir, resursIshZamena, bolimYarat, smetaVersiyalar, smetaOzgarish } from '../src/tools/ish-kengaytma';
import { rahbarPanel, shartnomaSvod, obyektMoliya } from '../src/tools/moliya';
import { omborQoldiq, omborTarix, m29, m29Royxat } from '../src/tools/ombor-m29';
import { aosr, aosrRoyxat, topshiriq, topshiriqRoyxat } from '../src/tools/ijro-topshiriq';
import { qatorQidir } from '../src/tools/obyekt';
import { qoshimchaIsh } from '../src/tools/ish-oqimi';
import { zamena } from '../src/tools/zamena';
import { hujjatPaket } from '../src/tools/hujjat-paket';
import { mockMuhit } from './mock';

const tavsif = (nom: string, arg: Array<[string, string]>) => ({
  oid: 1, nom, default_soni: 0, toplam: false, arg_nomlar: arg.map((x) => x[0]), arg_turlar: arg.map((x) => x[1]),
});

const TAVSIF: Record<string, ReturnType<typeof tavsif>> = {
  t2_akt_correction_create_v1: tavsif('t2_akt_correction_create_v1', [
    ['p_kompaniya_id', 'bigint'], ['p_actor_id', 'bigint'], ['p_source_akt_id', 'bigint'],
    ['p_operation_id', 'uuid'], ['p_expected_source_version', 'integer'], ['p_revision_id', 'bigint'], ['p_reason', 'text'], ['p_raqam', 'text'],
  ]),
  t2_akt_podval_yoz_v1: tavsif('t2_akt_podval_yoz_v1', [
    ['p_actor_id', 'bigint'], ['p_kompaniya_id', 'bigint'], ['p_akt_id', 'bigint'], ['p_blok', 'text'], ['p_manba', 'text'], ['p_podval', 'jsonb'], ['p_manba_akt_id', 'bigint'],
  ]),
  t2_forma3_f2_bog_v1: tavsif('t2_forma3_f2_bog_v1', [
    ['p_actor_id', 'bigint'], ['p_kompaniya_id', 'bigint'], ['p_forma3_id', 'bigint'], ['p_akt_ids', 'bigint[]'], ['p_reestr_ids', 'bigint[]'], ['p_operation_id', 'uuid'],
  ]),
  t2_ish_abc_tahrir_v2: tavsif('t2_ish_abc_tahrir_v2', [
    ['p_actor_id', 'bigint'], ['p_kompaniya_id', 'bigint'], ['p_obyekt_id', 'bigint'], ['p_qator_id', 'bigint'],
    ['p_kutilgan_versiya', 'integer'], ['p_ish', 'jsonb'], ['p_resurslar', 'jsonb'], ['p_fakt_hajm', 'numeric'], ['p_sana', 'date'], ['p_sabab', 'text'], ['p_operation_id', 'uuid'],
  ]),
  t2_resurs_ish_zamena_v1: tavsif('t2_resurs_ish_zamena_v1', [
    ['p_actor_id', 'bigint'], ['p_kompaniya_id', 'bigint'], ['p_obyekt_id', 'bigint'], ['p_resurs_qator_id', 'bigint'],
    ['p_ishlar', 'jsonb'], ['p_sabab', 'text'], ['p_operation_id', 'uuid'], ['p_eski_qator_id', 'bigint'], ['p_kutilgan_versiya', 'integer'],
  ]),
  t2_smeta_bolim_yarat_v1: tavsif('t2_smeta_bolim_yarat_v1', [
    ['p_actor_id', 'bigint'], ['p_kompaniya_id', 'bigint'], ['p_obyekt_id', 'bigint'], ['p_nom', 'text'],
    ['p_ota_qator_id', 'bigint'], ['p_keyin_qator_id', 'bigint'], ['p_sabab', 'text'], ['p_operation_id', 'uuid'],
  ]),
  t2_smeta_ozgarish_tasdiqlash_v2: tavsif('t2_smeta_ozgarish_tasdiqlash_v2', [
    ['p_ozgarish_id', 'bigint'], ['p_actor_id', 'bigint'], ['p_kutilgan_versiya', 'integer'], ['p_operation_id', 'uuid'],
  ]),
  t2_smeta_ozgarish_qaytar_v1: tavsif('t2_smeta_ozgarish_qaytar_v1', [
    ['p_ozgarish_id', 'bigint'], ['p_actor_id', 'bigint'], ['p_sabab', 'text'], ['p_operation_id', 'uuid'],
  ]),
  t2_m29_bajar_v1: tavsif('t2_m29_bajar_v1', [
    ['p_actor_id', 'bigint'], ['p_kompaniya_id', 'bigint'], ['p_obyekt_id', 'bigint'], ['p_davr', 'text'],
    ['p_qatorlar', 'jsonb'], ['p_operation_id', 'uuid'], ['p_manfiyga_ruxsat', 'boolean'], ['p_trigger_bekor', 'boolean'],
  ]),
  t2_m29_bekor_v1: tavsif('t2_m29_bekor_v1', [
    ['p_actor_id', 'bigint'], ['p_kompaniya_id', 'bigint'], ['p_hujjat_id', 'bigint'], ['p_sabab', 'text'],
  ]),
  t2_aosr_bog_hajm_v1: tavsif('t2_aosr_bog_hajm_v1', [
    ['p_actor_id', 'bigint'], ['p_kompaniya_id', 'bigint'], ['p_aosr_id', 'bigint'], ['p_bog', 'jsonb'], ['p_operation_id', 'uuid'],
  ]),
  t2_aosr_asos_qoralama_v1: { ...tavsif('t2_aosr_asos_qoralama_v1', [
    ['p_actor_id', 'bigint'], ['p_kompaniya_id', 'bigint'], ['p_obyekt_id', 'bigint'], ['p_qator_ids', 'bigint[]'], ['p_operation_id', 'uuid'], ['p_kim', 'text'], ['p_hajm', 'jsonb'], ['p_parallel', 'boolean'],
  ]), default_soni: 3 },
  t2_aosr_bog_ommaviy_v1: tavsif('t2_aosr_bog_ommaviy_v1', [
    ['p_actor_id', 'bigint'], ['p_kompaniya_id', 'bigint'], ['p_obyekt_id', 'bigint'], ['p_juftlar', 'jsonb'], ['p_hajm_yoz', 'boolean'], ['p_dry_run', 'boolean'], ['p_operation_id', 'uuid'],
  ]),
  t2_aosr_komissiya_toldir_v1: tavsif('t2_aosr_komissiya_toldir_v1', [
    ['p_actor_id', 'bigint'], ['p_kompaniya_id', 'bigint'], ['p_obyekt_id', 'bigint'], ['p_aosr_ids', 'bigint[]'], ['p_dry_run', 'boolean'], ['p_operation_id', 'uuid'],
  ]),
  t2_aosr_tahrir_v1: tavsif('t2_aosr_tahrir_v1', [
    ['p_actor_id', 'bigint'], ['p_kompaniya_id', 'bigint'], ['p_aosr_id', 'bigint'], ['p_maydon', 'jsonb'], ['p_kutilgan_versiya', 'integer'], ['p_dry_run', 'boolean'], ['p_operation_id', 'uuid'],
  ]),
  t2_aosr_reestr_sinx_v1: tavsif('t2_aosr_reestr_sinx_v1', [
    ['p_actor_id', 'bigint'], ['p_kompaniya_id', 'bigint'], ['p_obyekt_id', 'bigint'], ['p_qatorlar', 'jsonb'], ['p_yarat', 'boolean'], ['p_dry_run', 'boolean'], ['p_operation_id', 'uuid'],
  ]),
  t2_aosr_qoralama_v2: tavsif('t2_aosr_qoralama_v2', [
    ['p_actor_id', 'bigint'], ['p_kompaniya_id', 'bigint'], ['p_obyekt_id', 'bigint'], ['p_aktlar', 'jsonb'], ['p_operation_id', 'uuid'], ['p_kim', 'text'],
  ]),
  t2_aosr_seriya_yoz_v1: tavsif('t2_aosr_seriya_yoz_v1', [
    ['p_actor_id', 'bigint'], ['p_kompaniya_id', 'bigint'], ['p_obyekt_id', 'bigint'], ['p_kod', 'text'], ['p_nom', 'text'], ['p_subpudratchi_nom', 'text'], ['p_tur', 'text'], ['p_izoh', 'text'], ['p_operation_id', 'uuid'],
  ]),
  t2_aosr_shablon_yoz_v1: tavsif('t2_aosr_shablon_yoz_v1', [
    ['p_actor_id', 'bigint'], ['p_kompaniya_id', 'bigint'], ['p_obyekt_id', 'bigint'], ['p_subpudratchi_nom', 'text'], ['p_blank_varianti', 'text'], ['p_komissiya', 'jsonb'], ['p_ochir', 'boolean'], ['p_qollash', 'boolean'], ['p_operation_id', 'uuid'],
  ]),
  t2_aosr_sinov_yoz_v1: tavsif('t2_aosr_sinov_yoz_v1', [
    ['p_actor_id', 'bigint'], ['p_kompaniya_id', 'bigint'], ['p_aosr_id', 'bigint'], ['p_sinov', 'jsonb'], ['p_asos_aosr_id', 'bigint'], ['p_operation_id', 'uuid'],
  ]),
  t2_aosr_ijro_bogla_v1: tavsif('t2_aosr_ijro_bogla_v1', [
    ['p_actor_id', 'bigint'], ['p_kompaniya_id', 'bigint'], ['p_aosr_id', 'bigint'], ['p_bog', 'jsonb'], ['p_operation_id', 'uuid'],
  ]),
  t2_aosr_fayl_biriktir_v1: tavsif('t2_aosr_fayl_biriktir_v1', [
    ['p_actor_id', 'bigint'], ['p_kompaniya_id', 'bigint'], ['p_aosr_id', 'bigint'], ['p_document_id', 'bigint'], ['p_tur', 'text'], ['p_imzolangan', 'boolean'], ['p_operation_id', 'uuid'],
  ]),
  t2_topshiriq_ber_v1: tavsif('t2_topshiriq_ber_v1', [
    ['p_actor_id', 'bigint'], ['p_kompaniya_id', 'bigint'], ['p_operation_id', 'uuid'], ['p_tur', 'text'],
    ['p_ijrochi_kompaniya_id', 'bigint'], ['p_ijrochi_foydalanuvchi_id', 'bigint'], ['p_aloqa_id', 'bigint'], ['p_obyekt_id', 'bigint'],
    ['p_sarlavha', 'text'], ['p_matn', 'text'], ['p_muddat', 'date'], ['p_manba', 'jsonb'], ['p_meta', 'jsonb'],
  ]),
  t2_topshiriq_otish_v1: tavsif('t2_topshiriq_otish_v1', [
    ['p_actor_id', 'bigint'], ['p_kompaniya_id', 'bigint'], ['p_operation_id', 'uuid'], ['p_topshiriq_id', 'bigint'],
    ['p_kutilgan_versiya', 'integer'], ['p_holat', 'text'], ['p_izoh', 'text'], ['p_dalil_hujjat_idlar', 'bigint[]'],
  ]),
  t2_ish_abc_saqla_v1: tavsif('t2_ish_abc_saqla_v1', [
    ['p_actor_id', 'bigint'], ['p_kompaniya_id', 'bigint'], ['p_obyekt_id', 'bigint'], ['p_command', 'text'], ['p_ota_qator_id', 'bigint'],
    ['p_almashtirilayotgan_qator_id', 'bigint'], ['p_ish', 'jsonb'], ['p_resurslar', 'jsonb'], ['p_fakt_hajm', 'numeric'], ['p_sana', 'date'],
    ['p_sabab', 'text'], ['p_operation_id', 'uuid'], ['p_kutilgan_versiya', 'integer'],
  ]),
};

function umumiyBaza(extra?: (sql: string, p: unknown[]) => unknown) {
  let summa = 10000;
  let aktSumma = 2000;
  return (sql: string, p: unknown[]) => {
    if (extra) {
      const r = extra(sql, p);
      if (r !== undefined) return r as Record<string, unknown>[];
    }
    if (sql.includes("n.nspname = 'snapshot' and p.proname")) return [{ bor: true }];
    if (sql.startsWith('select snapshot.ol(')) return [{ id: 88 }];
    if (sql.includes("to_regprocedure('public.t2_audit_yoz")) return [{ bor: false }];
    if (sql.includes('t2_actor_kompaniya_azo_tekshir')) return [{ r: 'owner' }];
    if (sql.includes('from public.t2_obyekt where id')) return [{ id: 900, nom: 'Sinov obyekt', kompaniya_id: 1 }];
    if (sql.includes('from public.t2_akt where id')) {
      return [{ id: 20, obyekt_id: 900, kompaniya_id: 1, tur: 'f2', holat: 'tasdiqlangan', lifecycle_status: 'approved', versiya: 4, raqam: '12', oy: '2026-10-01' }];
    }
    if (sql.includes('t2_kesh_akt_summa_v1')) {
      return [{ j: { ok: true, paket: { ustamasiz: aktSumma, ustamali: aktSumma * 1.2, qqs: aktSumma * 0.144, qqs_bilan: aktSumma * 1.344, narxsiz_soni: 0 } } }];
    }
    if (sql.includes('_t2_summa_paket_v1')) {
      return [{ p: { ustamasiz: summa, ustamali: summa * 1.2, qqs_bilan: summa * 1.344, ustamasiz_qism: 0, nk_manba: 'sinov' } }];
    }
    if (sql.includes('proargnames') && TAVSIF[String(p[1])]) return [TAVSIF[String(p[1])]];
    if (sql.includes('"t2_akt_correction_create_v1"(')) return [{ x: { ok: true, akt_id: 21, holat: 'qoralama' } }];
    if (sql.includes('"t2_akt_podval_yoz_v1"(')) { aktSumma += 200; return [{ x: { ok: true, akt_id: 20 } }]; }
    if (sql.includes('"t2_forma3_f2_bog_v1"(')) return [{ x: { ok: true, soni: 2 } }];
    if (sql.includes('"t2_ish_abc_tahrir_v2"(')) { summa += 5000; return [{ x: { ok: true, qator_id: 700 } }]; }
    if (sql.includes('"t2_resurs_ish_zamena_v1"(')) { summa += 5000; return [{ x: { ok: true, qator_idlar: [701] } }]; }
    if (sql.includes('"t2_smeta_bolim_yarat_v1"(')) return [{ x: { ok: true, qator_id: 702, mavjud: false } }];
    if (sql.includes('"t2_smeta_ozgarish_tasdiqlash_v2"(')) { summa += 5000; return [{ x: { ok: true, holat: 'tasdiqlandi' } }]; }
    if (sql.includes('"t2_smeta_ozgarish_qaytar_v1"(')) return [{ x: { ok: true, holat: 'qaytarildi' } }];
    if (sql.includes('"t2_m29_bajar_v1"(')) return [{ x: { ok: true, m29_id: 31, qator_soni: 1 } }];
    if (sql.includes('"t2_m29_bekor_v1"(')) return [{ x: { ok: true, holat: 'bekor' } }];
    if (sql.includes('"t2_aosr_bog_hajm_v1"(')) return [{ x: { ok: true, saqlandi: 1, olib_tashlandi: 0 } }];
    if (sql.includes('"t2_aosr_bog_ommaviy_v1"(')) return [{ x: { ok: true, dry_run: true, yozildi: 1, juftlar: [{ aosr_id: 88, qator_id: 50, hajm: null }], otkazildi: [] } }];
    if (sql.includes('"t2_aosr_komissiya_toldir_v1"(')) return [{ x: { ok: true, dry_run: true, toldirildi: 2, aktlar: [], otkazildi: [] } }];
    if (sql.includes('"t2_aosr_fayl_biriktir_v1"(')) return [{ x: { ok: true, aosr_id: 88, document_id: 700, tur: 'skan', holat: 'qogoz' } }];
    if (sql.includes('"t2_aosr_asos_qoralama_v1"(')) return [{ x: { ok: true, yaratildi: [{ aosr_id: 88, qator_id: 50 }] } }];
    if (sql.includes('"t2_aosr_tahrir_v1"(')) return [{ x: { ok: true, dry_run: p.includes(true), aosr_id: 88, versiya: 2, ozgaradi: { ish_tavsifi: { eski: null, yangi: 'T' } }, ozgargan_soni: 1 } }];
    if (sql.includes('"t2_aosr_reestr_sinx_v1"(')) return [{ x: { ok: true, dry_run: p.includes(true), jami: 1, soni: { boglandi: 1, yangilanadi: 1, maydonlar: 2, farq: 0, ziddiyat: 0, topilmadi: 0, yaratildi: 0 },
      yangilanadi: [{ idx: 1, aosr_id: 88, act_id: 'ACT-1', ozgarish: { generator_akt_id: 'ACT-1', boshlanish_sana: '2026-09-01' } }], farqlar: [], ziddiyatlar: [], topilmadi: [], yaratildi: [] } }];
    if (sql.includes('"t2_aosr_qoralama_v2"(')) return [{ x: { ok: true, yaratildi: [{ idx: 1, aosr_id: 91, tur: 'ustanovka', raqam: 'АУ-4', seriya: 'MF-AU', bosqich: 1 }], otkazildi: [], ogohlantirish: [] } }];
    if (sql.includes('"t2_aosr_seriya_yoz_v1"(')) return [{ x: { ok: true, seriya_id: 5, kod: 'MF-AU', keyingi_raqam: '1' } }];
    if (sql.includes('"t2_aosr_shablon_yoz_v1"(')) return [{ x: { ok: true, shablon_id: 6, blank_varianti: 'subpudratchili', komissiya: [], qollandi_aktlar: 0 } }];
    if (sql.includes('"t2_aosr_sinov_yoz_v1"(')) return [{ x: { ok: true, aosr_id: 88, sinov: { sinov_turi: 'gidravlik', natija: 'ushladi' } } }];
    if (sql.includes('"t2_aosr_ijro_bogla_v1"(')) return [{ x: { ok: true, aosr_id: 88, saqlandi: 1, olib_tashlandi: 0 } }];
    if (sql.includes('t2_aosr_seriya_royxat_v1')) return [{ r: { ok: true, obyekt_id: 900, seriyalar: [{ kod: 'MF-AU', akt_soni: 3, keyingi_raqam: '4', boshliqlar: [] }] } }];
    if (sql.includes('t2_aosr_ijro_holat_v1')) return [{ r: { ok: true, obyekt_id: 900, varaqlar: [{ kod: 'ИС-ТХ-1', akt_soni: 2, yopilgan_soni: 1 }] } }];
    if (sql.includes('"t2_topshiriq_ber_v1"(')) return [{ x: { ok: true, id: 91, versiya: 1 } }];
    if (sql.includes('"t2_topshiriq_otish_v1"(')) return [{ x: { ok: true, id: 91, versiya: 2 } }];
    if (sql.includes('"t2_ish_abc_saqla_v1"(')) { summa += 5000; return [{ x: { ok: true, qator_id: 500, resurs_ids: [501], bolim_id: 10 } }]; }
    return [];
  };
}

describe('mavjud kamchiliklar tuzatildi', () => {
  it('qatorlarOl, holatlarOl va qator_qidir faqat faol (versiya_holat = faol) qatorlarni filtrlaydi', async () => {
    const { mu, h } = mockMuhit(() => []);
    await mu.oqish(async (m) => {
      await qatorlarOl(m, 900);
      await holatlarOl(m, 900);
    });
    expect(h.sorovlar.find((s) => s.sql.includes('from public.t2_qator where obyekt_id'))!.sql).toContain("coalesce(versiya_holat, 'faol') = 'faol'");
    expect(h.sorovlar.find((s) => s.sql.includes('from public.t2_qator_holat where obyekt_id'))!.sql).toContain("coalesce(versiya_holat, 'faol') = 'faol'");

    await toolChaqir(qatorQidir, mu, { obyekt_id: 900, matn: 'beton' });
    const faolSql = h.sorovlar.find((s) => s.sql.includes('from public.t2_qator q'))!.sql;
    expect(faolSql).toContain("coalesce(q.versiya_holat, 'faol') = 'faol'");

    h.sorovlar.length = 0;
    await toolChaqir(qatorQidir, mu, { obyekt_id: 900, matn: 'beton', faqat_faol: false });
    const hammasiSql = h.sorovlar.find((s) => s.sql.includes('from public.t2_qator q'))!.sql;
    expect(hammasiSql).not.toContain("coalesce(q.versiya_holat, 'faol') = 'faol'");
  });

  it('zamena: rs turdagi resursga fakt_hajm berilganda jim tashlamasdan aniq ogohlantirish qaytaradi', async () => {
    const { mu } = mockMuhit(umumiyBaza((sql, p) => {
      if (sql.includes('from public.t2_akt where id')) {
        return [{ id: 20, obyekt_id: 900, kompaniya_id: 1, tur: 'f2', holat: 'qoralama', lifecycle_status: 'draft', versiya: 3, raqam: '12', oy: '2026-10-01' }];
      }
      if (sql.includes('from public.t2_akt_qator')) {
        return [{ qator_id: 51, certified_quantity: 4, hajm: 4, certified_unit_price: 100, certified_amount: 400, provenance_status: null, certified_source_hash: null, raw_snapshot: {}, izoh: null, manba_akt_qator_id: null }];
      }
      if ((sql.includes('from public.t2_qator where id = any') || sql.includes('from public.t2_qator where id = $1')) && sql.includes('obyekt_id')) {
        const ids = Array.isArray(p[0]) ? (p[0] as number[]) : [Number(p[0])];
        const rows = [
          { id: 50, ota_id: 10, tur: 'bl', kod: 'B1', nom: 'Ish', birlik: 'm3', hajm: 10, narx: null, norma: null, qoshimcha: false, zamena: false, replaces_line_id: null, obyekt_id: 900, kat: null, versiya: 1, tartib: 1 },
          { id: 51, ota_id: 50, tur: 'rs', kod: 'C1', nom: 'Eski resurs', birlik: 'm3', hajm: 10, narx: 100, norma: 1, qoshimcha: false, zamena: false, replaces_line_id: null, obyekt_id: 900, kat: 'МАТ', versiya: 1, tartib: 2 },
        ];
        return rows.filter((r) => ids.includes(r.id));
      }
      if (sql.includes('from public.t2_qator where obyekt_id') && sql.includes('tur, nom')) {
        return [{ id: 10, ota_id: null, tur: 'rz', nom: 'Bolim' }, { id: 50, ota_id: 10, tur: 'bl', nom: 'Ish' }, { id: 51, ota_id: 50, tur: 'rs', nom: 'Eski resurs' }];
      }
      if (sql.includes('from public.t2_qator_holat')) return [{ qator_id: 51, smeta_hajm: 10, fakt_hajm: 4, f2_hajm: 0, qoldiq_hajm: 6, almashtirilgan_hajm: 0 }];
      if (sql.includes('from public.t2_qator q join public.t2_qator_holat h')) return [];
      if (sql.includes('select max(tartib)')) return [{ t: 5 }];
      if (sql.includes('select versiya from public.t2_qator')) return [{ versiya: 1 }];
      if (sql.includes('"t2_ish_abc_saqla_v1"(')) return [{ x: { ok: true, qator_id: 601, resurs_ids: [] } }];
      if (sql.includes('select tur from public.t2_qator where id = $1')) return [{ tur: 'rs' }];
      return undefined;
    }));
    const text = (await toolChaqir(zamena, mu, {
      obyekt_id: 900, asl_qator_id: 51, akt_id: 20,
      yangi: { nom: 'Yangi betondan mahsulot', birlik: 'm3', kat: 'МАТ', norma: 1.5, narx: 120 },
      fakt_hajm: 3, sabab: 'material almashdi',
    })).content[0].text;
    const r = JSON.parse(text);
    expect(r.ogohlantirishlar.join(' '), text).toMatch(/fakt_hajm \(3\) e'tiborga olinmadi/);
  });

  it('qoshimcha_ish javobida smeta_summa oldin/keyin bor', async () => {
    const { mu } = mockMuhit(umumiyBaza((sql) => {
      if (sql.startsWith('select versiya, tur from public.t2_qator')) return [{ versiya: 2, tur: 'rz' }];
      return undefined;
    }));
    const r = JSON.parse((await toolChaqir(qoshimchaIsh, mu, {
      obyekt_id: 900, ota_qator_id: 10,
      ish: { nom: 'Yangi ish', birlik: 'm3', hajm: 5 },
      resurslar: [{ nom: 'Beton', birlik: 'm3', kat: 'МАТ', norma: 1, narx: 500 }],
      sabab: 'ish qo\'shildi',
    })).content[0].text);
    expect(r.natija.smeta_summa.oldin.ustamali).toBe(12000);
    expect(r.natija.smeta_summa.keyin.ustamali).toBe(18000);
  });

  it('hujjat_paket tasdiq:true da Diskdagi F-2 bo\'lmagan tayyor hujjatlarni ham R2 dan yuklaydi', async () => {
    const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'smeta-paket-'));
    const origTok = process.env.CLOUDFLARE_API_TOKEN;
    const origAcc = process.env.CLOUDFLARE_ACCOUNT_ID;
    const origFetch = globalThis.fetch;
    process.env.CLOUDFLARE_API_TOKEN = 'test-tok';
    process.env.CLOUDFLARE_ACCOUNT_ID = 'test-acc';
    globalThis.fetch = vi.fn(async () => new Response(new Uint8Array([80, 75, 3, 4]), { status: 200 })) as unknown as typeof fetch;
    try {
      const nomzodlar = [
        { kalit: 'forma3:55', tur: 'forma3', sarlavha: 'F-3 №1', obyekt_id: 900, obyekt_nom: 'Obj', oy: '2026-10', holat: 'tasdiqlangan', akt_id: null, fayl_id: 77, versiya: 2, bayt: 4, yangilandi: null, disk_holat: 'tayyor' },
      ];
      const { mu } = mockMuhit((sql) => {
        if (sql.includes('t2_hujjat_paket_nomzod_v1')) return [{ r: { ok: true, jami: 1, kesilgan: false, nomzodlar } }];
        if (sql.includes('t2_hm_yuklab_v1')) return [{ y: { ok: true, kalit: 'fayl/f3.xlsx', nom: 'F3_01.xlsx', versiya: 2 } }];
        return [];
      });
      const r = JSON.parse((await toolChaqir(hujjatPaket, mu, { kompaniya_id: 1, tasdiq: true, dry_run: false, papka: tmp })).content[0].text);
      expect(r.disk_yuklandi).toHaveLength(1);
      expect(r.disk_yuklandi[0]).toMatchObject({ kalit: 'forma3:55', manba: 'disk', hajm_bayt: 4 });
      const data = await fs.readFile(r.disk_yuklandi[0].fayl);
      expect(data.byteLength).toBe(4);
    } finally {
      globalThis.fetch = origFetch;
      if (origTok === undefined) delete process.env.CLOUDFLARE_API_TOKEN; else process.env.CLOUDFLARE_API_TOKEN = origTok;
      if (origAcc === undefined) delete process.env.CLOUDFLARE_ACCOUNT_ID; else process.env.CLOUDFLARE_ACCOUNT_ID = origAcc;
      await fs.rm(tmp, { recursive: true, force: true });
    }
  });
});

describe('yangi F-2 va Forma 3 toollari', () => {
  it('f2_tuzatish, f2_podval (default+mavjud nk birlashtirish), f2_tarix va forma3_bog', async () => {
    const { mu, h } = mockMuhit(umumiyBaza((sql) => {
      if (sql.includes('from public.t2_akt_podval where akt_id = $1 and blok = $2')) return [{ nk: { 'ТРАНСПОРТ_МАТЕРИАЛ': 5, 'РИСК': 2 } }];
      if (sql.includes('select public.t2_nakrutka_default_v1()')) return [{ nk: { 'ЗТР_СОЦСТРАХ': 12, 'НДС': 12 } }];
      if (sql.includes('t2_akt_lifecycle_history_v1')) return [{ id: 1, from_status: 'draft', to_status: 'approved' }];
      if (sql.includes('from public.t2_forma3 where id')) return [{ id: 44, kompaniya_id: 1, obyekt_id: null, shartnoma_id: 15, raqam: 'F3-1', holat: 'tayyor', sotuv_summa: 50000 }];
      return undefined;
    }));

    const tuz = JSON.parse((await toolChaqir(f2Tuzatish, mu, { source_akt_id: 20, reason: 'hajm aniqlashtirildi' })).content[0].text);
    expect(tuz.dry_run).toBe(true);
    expect(tuz.natija.natija.akt_id).toBe(21);

    const pod = JSON.parse((await toolChaqir(f2Podval, mu, { akt_id: 20, amal: 'yoz', foizlar: { tr_mat: 7, nds: 12 } })).content[0].text);
    expect(pod.natija.nk['ТРАНСПОРТ_МАТЕРИАЛ']).toBe(7);
    expect(pod.natija.nk['РИСК']).toBe(2);
    expect(pod.natija.nk['НДС']).toBe(12);
    expect(pod.natija.f2_summa.farq.ustamali).toBe(240);

    const tar = JSON.parse((await toolChaqir(f2Tarix, mu, { akt_id: 20 })).content[0].text);
    expect(tar.lifecycle_tarix).toHaveLength(1);

    const podKor = JSON.parse((await toolChaqir(f2PodvalKorish, mu, { akt_id: 20 })).content[0].text);
    expect(podKor.akt_id).toBe(20);
    expect(f2PodvalKorish.yozadi).toBe(false);

    const f3 = JSON.parse((await toolChaqir(forma3Bog, mu, { forma3_id: 44, akt_ids: [20, 21] })).content[0].text);
    expect(f3.natija.natija.soni).toBe(2);
    expect(h.sorovlar.some((s) => s.sql.includes('"t2_forma3_f2_bog_v1"('))).toBe(true);
  });
});

describe('yangi smeta tahrir, bo\'lim va o\'zgarish toollari', () => {
  it('ish_tahrir, resurs_ish_zamena, bolim_yarat (taqiqlangan bo\'lim rad), smeta_versiyalar, smeta_ozgarish', async () => {
    const { mu } = mockMuhit(umumiyBaza((sql) => {
      if (sql.includes("from public.t2_qator where id = $1 and obyekt_id = $2 and coalesce(versiya_holat, 'faol') = 'faol'")) {
        return [{ id: 50, versiya: 3, tur: 'bl', nom: 'Qo\'shimcha' }];
      }
      if (sql.includes('t2_smeta_ozgarish_qatlam_v1')) return [{ r: { soni: 2 } }];
      if (sql.includes('t2_smeta_ozgarish_royxat_v1')) return [{ r: { qatorlar: [{ id: 300, holat: 'kutilmoqda' }] } }];
      if (sql.includes('from public.t2_smeta_ozgarish where id')) return [{ id: 300, obyekt_id: 900, kompaniya_id: 1, versiya: 2, holat: 'kutilmoqda', tur: 'qoshimcha' }];
      return undefined;
    }));

    const tah = JSON.parse((await toolChaqir(ishTahrir, mu, { obyekt_id: 900, qator_id: 50, ish: { nom: 'Yangilangan', birlik: 'm3', hajm: 12 }, sabab: 'loyiha' })).content[0].text);
    expect(tah.natija.smeta_summa.farq.ustamali).toBe(6000);

    const rzam = JSON.parse((await toolChaqir(resursIshZamena, mu, {
      obyekt_id: 900, resurs_qator_id: 51,
      ishlar: [{ ish: { nom: 'Joyida tayyorlash', birlik: 'm3', hajm: 5 }, resurslar: [{ nom: 'Beton', birlik: 'm3', norma: 1, narx: 300 }] }],
      sabab: 'tayyor emas',
    })).content[0].text);
    expect(rzam.natija.natija.qator_idlar).toEqual([701]);

    const badBolim = await toolChaqir(bolimYarat, mu, { obyekt_id: 900, nom: 'СМЕТАДАН ТАШҚАРИ ИШЛАР' });
    expect(badBolim.isError).toBe(true);
    expect(badBolim.content[0].text).toMatch(/EGASI_QOIDASI/);

    const bol = JSON.parse((await toolChaqir(bolimYarat, mu, { obyekt_id: 900, nom: 'Monolit ishlari' })).content[0].text);
    expect(bol.natija.natija.qator_id).toBe(702);

    const ver = JSON.parse((await toolChaqir(smetaVersiyalar, mu, { obyekt_id: 900 })).content[0].text);
    expect(ver.ozgarish_qatlam).toEqual({ soni: 2 });

    const tas = JSON.parse((await toolChaqir(smetaOzgarish, mu, { ozgarish_id: 300, amal: 'tasdiq' })).content[0].text);
    expect(tas.natija.natija.holat).toBe('tasdiqlandi');
    expect(tas.natija.smeta_summa.farq.ustamali).toBe(6000);
  });
});

describe('moliya, ombor/M-29, AOSR va topshiriq toollari', () => {
  it('rahbar_panel, shartnoma_svod filtr va sahifalash, obyekt_moliya', async () => {
    const { mu } = mockMuhit(umumiyBaza((sql) => {
      if (sql.includes('t2_kesh_rahbar_panel_v1')) return [{ r: { jami_smeta: 100000 } }];
      if (sql.includes('t2_shartnoma_svod_v1')) return [{ r: { jami: { soni: 2 }, shartnomalar: [{ id: 10, loyiha_id: 5 }, { id: 11, loyiha_id: 6 }] } }];
      if (sql.includes('t2_kesh_financials_v1')) return [{ r: { obyektlar: [{ id: 900 }] } }];
      return undefined;
    }));
    const rp = JSON.parse((await toolChaqir(rahbarPanel, mu, { kompaniya_id: 1 })).content[0].text);
    expect(rp.panel).toEqual({ jami_smeta: 100000 });

    const ss = JSON.parse((await toolChaqir(shartnomaSvod, mu, { kompaniya_id: 1, loyiha_id: 5 })).content[0].text);
    expect(ss.jami_soni).toBe(1);
    expect(ss.shartnomalar[0].id).toBe(10);

    const om = JSON.parse((await toolChaqir(obyektMoliya, mu, { kompaniya_id: 1, obyekt_ids: [900] })).content[0].text);
    expect(om.moliya).toEqual({ obyektlar: [{ id: 900 }] });
  });

  it('ombor_qoldiq (markaziy + obyekt), ombor_tarix va m29 (royxat + bajar + bekor)', async () => {
    const { mu } = mockMuhit(umumiyBaza((sql) => {
      if (sql.includes('t2_ombor_qoldiq_v2')) return [{ r: { ok: true, qatorlar: [{ nomi: 'Truba', qoldiq: 120 }] } }];
      if (sql.includes('t2_ombor_harakat_royxat_v1')) return [{ r: { ok: true, jami: 1, qatorlar: [{ id: 1 }] } }];
      if (sql.includes('from public.t2_m29_hujjat where obyekt_id')) return [{ id: 31, davr: '2026-10', holat: 'bajarildi' }];
      if (sql.includes('from public.t2_m29_hujjat where id')) return [{ id: 31, obyekt_id: 900, kompaniya_id: 1, davr: '2026-10', holat: 'bajarildi' }];
      return undefined;
    }));

    const oq = JSON.parse((await toolChaqir(omborQoldiq, mu, { kompaniya_id: 1, sklad_id: 7, qidir: 'truba' })).content[0].text);
    expect(oq.rejim).toBe('markaziy_ombor');
    expect(oq.natija.qatorlar[0].nomi).toBe('Truba');

    const ot = JSON.parse((await toolChaqir(omborTarix, mu, { kompaniya_id: 1, sklad_id: 7 })).content[0].text);
    expect(ot.rejim).toBe('markaziy_harakatlar');

    const mRoy = JSON.parse((await toolChaqir(m29, mu, { amal: 'royxat', obyekt_id: 900 })).content[0].text);
    expect(mRoy.m29lar).toHaveLength(1);
    const mRoyRo = JSON.parse((await toolChaqir(m29Royxat, mu, { obyekt_id: 900 })).content[0].text);
    expect(mRoyRo.m29lar).toHaveLength(1);
    expect(m29Royxat.yozadi).toBe(false);

    const mBaj = JSON.parse((await toolChaqir(m29, mu, { amal: 'bajar', obyekt_id: 900, davr: '2026-10', qatorlar: [{ nomi: 'Beton', birligi: 'm3', miqdor: 4 }] })).content[0].text);
    expect(mBaj.natija.natija.m29_id).toBe(31);

    const mBek = JSON.parse((await toolChaqir(m29, mu, { amal: 'bekor', m29_id: 31, sabab: 'qayta hisob' })).content[0].text);
    expect(mBek.natija.natija.holat).toBe('bekor');
  });

  it('aosr (royxat + bogla + qoralama_yarat), topshiriq (royxat + ber + otish) va TOOLLAR noyobligi', async () => {
    const { mu } = mockMuhit(umumiyBaza((sql) => {
      if (sql.includes('t2_aosr_sana_muammo_v1')) return [{ r: { ok: true, tur: 'buzuq', soni: { jami: 3, teskari: 1, kelajak: 0, sanasiz: 1 }, aktlar: [{ id: 5, muammo: ['teskari'] }] } }];
      if (sql.includes('from public.t2_aosr_reestr_v2 where obyekt_id')) return [{ id: 88, raqam: 'AOSR-1', holat: 'yangi' }];
      if (sql.includes('from public.t2_aosr where id')) return [{ id: 88, obyekt_id: 900, kompaniya_id: 1, raqam: 'AOSR-1', holat: 'yangi' }];
      if (sql.includes('from public.t2_topshiriq where (kompaniya_id')) return [{ id: 91, sarlavha: 'Beton quyish', holat: 'berildi', versiya: 1 }];
      if (sql.includes('from public.t2_topshiriq where id')) return [{ id: 91, obyekt_id: 900, kompaniya_id: 1, ijrochi_kompaniya_id: 1, versiya: 1, holat: 'berildi' }];
      return undefined;
    }));

    const aRoy = JSON.parse((await toolChaqir(aosr, mu, { amal: 'royxat', obyekt_id: 900 })).content[0].text);
    expect(aRoy.aosrlar).toHaveLength(1);
    const aRoyRo = JSON.parse((await toolChaqir(aosrRoyxat, mu, { obyekt_id: 900 })).content[0].text);
    expect(aRoyRo.aosrlar).toHaveLength(1);
    expect(aosrRoyxat.yozadi).toBe(false);

    const tRoyRo = JSON.parse((await toolChaqir(topshiriqRoyxat, mu, { kompaniya_id: 1 })).content[0].text);
    expect(tRoyRo.topshiriqlar).toHaveLength(1);
    expect(topshiriqRoyxat.yozadi).toBe(false);

    const aBog = JSON.parse((await toolChaqir(aosr, mu, { amal: 'bogla', aosr_id: 88, bog: [{ qator_id: 50, hajm: 10 }] })).content[0].text);
    expect(aBog.natija.natija.saqlandi).toBe(1);
    const aBogNr = (await toolChaqir(aosr, mu, { amal: 'bogla', aosr_id: 88, bog: [{ qator_id: 50, hajm_natural: 100, birlik: 'dona', jami_natural: 302 }] })).content[0].text; const aBogN = JSON.parse(aBogNr);
    expect(aBogN.natija.natija.saqlandi).toBe(1);

    const aQorr = (await toolChaqir(aosr, mu, { amal: 'qoralama_yarat', obyekt_id: 900, qator_ids: [50] })).content[0].text; const aQor = JSON.parse(aQorr);
    expect(aQor.natija.natija.yaratildi).toHaveLength(1);
    const aQorNr = (await toolChaqir(aosr, mu, { amal: 'qoralama_yarat', obyekt_id: 900, qator_ids: [50], qator_hajm: [{ qator_id: 50, hajm_natural: 80 }], parallel: true })).content[0].text; const aQorN = JSON.parse(aQorNr);
    expect(aQorN.natija.natija.yaratildi).toHaveLength(1);

    // AOSR yadrosi: ommaviy qoralama v2, tahrir (dry_run), seriya, shablon, sinov, ИС
    const aV2 = JSON.parse((await toolChaqir(aosr, mu, { amal: 'qoralama_yarat', obyekt_id: 900, aktlar: [{ tur: 'ustanovka', seriya: 'MF-AU', raqam: 'АУ-4', qator_id: 50, hajm_natural: 100, jami_natural: 302, birlik: 'dona', ish_nomi: 'x' }] })).content[0].text);
    expect(aV2.natija.natija.yaratildi[0].raqam).toBe('АУ-4');
    const aTahDry = JSON.parse((await toolChaqir(aosr, mu, { amal: 'tahrir', aosr_id: 88, ish_tavsifi: 'T', materiallar: [{ nomi: 'Beton', marka: 'M300', soni: 5, birlik: 'm3' }], komissiya: [{ rol: 'texnadzor', fio: 'A' }], dry_run: true })).content[0].text);
    expect(aTahDry.natija.natija.dry_run).toBe(true);
    expect((await toolChaqir(aosr, mu, { amal: 'tahrir', aosr_id: 88 })).isError).toBe(true);
    const aTah = JSON.parse((await toolChaqir(aosr, mu, { amal: 'tahrir', aosr_id: 88, ish_tavsifi: 'T', dry_run: false, tasdiq: true, kutilgan_versiya: 1 })).content[0].text);
    expect(aTah.natija.natija.versiya).toBe(2);
    expect(JSON.parse((await toolChaqir(aosr, mu, { amal: 'seriya_yoz', obyekt_id: 900, seriya_kod: 'MF-AU', seriya_nom: 'MagicFun АУ', tur: 'ustanovka' })).content[0].text).natija.natija.kod).toBe('MF-AU');
    expect(JSON.parse((await toolChaqir(aosr, mu, { amal: 'seriya_royxat', obyekt_id: 900 })).content[0].text).seriyalar[0].keyingi_raqam).toBe('4');
    expect(JSON.parse((await toolChaqir(aosr, mu, { amal: 'shablon', obyekt_id: 900, subpudratchi_nom: 'MagicFun', blank_varianti: 'subpudratchili', komissiya: [{ rol: 'subpudratchi' }] })).content[0].text).natija.natija.blank_varianti).toBe('subpudratchili');
    expect((await toolChaqir(aosr, mu, { amal: 'shablon', obyekt_id: 900 })).isError).toBe(true);
    expect(JSON.parse((await toolChaqir(aosr, mu, { amal: 'sinov', aosr_id: 88, sinov: { sinov_turi: 'gidravlik', r_ishchi: 0.6, r_sinov: 0.9, natija: 'ushladi' }, asos_aosr_id: 90 })).content[0].text).natija.natija.sinov.natija).toBe('ushladi');
    expect(JSON.parse((await toolChaqir(aosr, mu, { amal: 'sxema_bogla', aosr_id: 88, sxema: [{ varaq_kod: 'ИС-ТХ-1', pozitsiya: '1', hajm_natural: 1 }] })).content[0].text).natija.natija.saqlandi).toBe(1);
    expect(JSON.parse((await toolChaqir(aosr, mu, { amal: 'sxema_holat', obyekt_id: 900 })).content[0].text).varaqlar[0].kod).toBe('ИС-ТХ-1');
    // Akt generator REYESTR sinxroni: dry_run standart, qatorsiz rad
    const aSinx = JSON.parse((await toolChaqir(aosr, mu, { amal: 'sinx', obyekt_id: 900, qatorlar: [{ act_id: 'ACT-1', act_number: '1', start_date: '01.09.2026' }] })).content[0].text);
    expect(aSinx.natija.natija.soni.yangilanadi).toBe(1);
    expect(aSinx.natija.natija.dry_run).toBe(true);
    expect((await toolChaqir(aosr, mu, { amal: 'sinx', obyekt_id: 900 })).isError).toBe(true);

    const aTas = JSON.parse((await toolChaqir(aosr, mu, { amal: 'bog_tasdiq', obyekt_id: 900, juftlar: [{ aosr_id: 88, qator_id: 50 }] })).content[0].text);
    expect(aTas.natija.natija.yozildi).toBe(1);

    const aSana = JSON.parse((await toolChaqir(aosr, mu, { amal: 'sana_muammo', obyekt_id: 900 })).content[0].text);
    expect(aSana.soni.teskari).toBe(1);
    expect(aSana.aktlar[0].muammo).toEqual(['teskari']);

    const aKom = JSON.parse((await toolChaqir(aosr, mu, { amal: 'komissiya_toldir', obyekt_id: 900 })).content[0].text);
    expect(aKom.dry_run ?? aKom.natija).toBeTruthy();

    const aFayl = JSON.parse((await toolChaqir(aosr, mu, { amal: 'fayl_biriktir', aosr_id: 88, document_id: 700, fayl_tur: 'skan', imzolangan: true })).content[0].text);
    expect(aFayl.natija.natija.holat).toBe('qogoz');
    expect((await toolChaqir(aosr, mu, { amal: 'fayl_biriktir', aosr_id: 88 })).isError).toBe(true);

    const tBer = JSON.parse((await toolChaqir(topshiriq, mu, { amal: 'ber', kompaniya_id: 1, obyekt_id: 900, sarlavha: 'Sinov topshiriq' })).content[0].text);
    expect(tBer.natija.natija.id).toBe(91);

    const tOt = JSON.parse((await toolChaqir(topshiriq, mu, { amal: 'otish', kompaniya_id: 1, topshiriq_id: 91, holat: 'qabul_qilindi' })).content[0].text);
    expect(tOt.natija.natija.versiya).toBe(2);

    const nomlar = TOOLLAR.map((t) => t.nom);
    expect(new Set(nomlar).size).toBe(nomlar.length);

    const nq = TOOLLAR.find((t) => t.nom === 'normativ_qidir')!;
    const badLim = await toolChaqir(nq, mu, { matn: 'бетон', obyekt_id: 900, limit: 101 });
    expect(badLim.isError).toBe(true);
    expect(badLim.content[0].text).toMatch(/Argument xatosi/);
  });
});
