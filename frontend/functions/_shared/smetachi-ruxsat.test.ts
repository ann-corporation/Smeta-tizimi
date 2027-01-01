/** Smetachi (smeta.write, narx.write) shlyuzdan nimani o'tkazadi va nima yopiq. Bazadagi ikkinchi qavat: supabase/tests/smetachi-yol-pglite.mjs. */
import { describe, expect, it } from 'vitest';
import { ROLE_PERMISSIONS } from '../../src/lib/company-authorization/effective-authorization';
import { requestPermission } from './permission-policy';
import { ruxsatBormi } from './role-authority';

const BOR: readonly string[] = ROLE_PERMISSIONS.smetachi;
const mumkin = (api: string, b: Record<string, unknown> = {}, method = 'POST') => { const p = requestPermission(api, method, b, new URLSearchParams()); return p === null || ruxsatBormi(BOR, p); };
const yoz = (amal: string, x: Record<string, unknown> = {}) => mumkin('sb-yoz', { amal, ...x });
const oqi = (nom: string) => mumkin('sb', { soro: nom });

describe('smetachi shlyuzda', () => {
  it.each(['qoshimcha_ish_yarat_v1', 'zamena_ish_yarat_v1', 'zamena_almashtirish_belgila_v1', 'resurs_bola_qosh_v1', 'ish_resurslar_bilan_yarat_v1', 'qator_resurs_ish_zamena_v1', 'ish_abc_saqla_v1', 'ish_abc_tahrir_v1', 'smeta_bolim_yarat_v1',
    'qator_tahrir', 'resurs_kategoriya_belgila', 'smeta_narxla_res', 'smeta_narxla_res_v3', 'price_basis_yarat', 'narx_indeks_yoz_v1', 'narx_indeks_bekor_v1', 'narx_manba_yoz', 'narx_belgila', 'narx_sana_qosh', 'nakrutka_koef_saqla', 'nakrutka_podval_saqla',
    'narx_protokol_yarat', 'narx_dalil_bogla', 'smeta_versiya_yarat_v1', 'smeta_versiya_pozitsiya_yoz_v1', 'smeta_versiya_moslik_yoz_v1', 'smeta_versiya_qaror_v1', 'smeta_versiya_bekor_v1'])('yozadi: %s', (a) => expect(yoz(a)).toBe(true));
  it('smeta yuklash, studiya, hujjat fayli, transport, o‘qishlar ochiq', () => {
    expect([mumkin('smeta-yukla', { amal: 'import_boshla' }), mumkin('smeta-yukla', { amal: 'paket_import_boshla' }), mumkin('smeta-studio', { amal: 'saqla' }), mumkin('smeta-studio', { amal: 'royxat' }), mumkin('hujjat-yukla'), mumkin('transport', { amal: 'yoy' }),
      mumkin('obyekt-paket', {}, 'GET'), mumkin('object-ostatka', {}, 'GET'), mumkin('hujjat-yarat', { amal: 'yarat' }), mumkin('loyiha-smeta'), mumkin('narx-dinamika', { amal: 'ol' })]).not.toContain(false);
    for (const x of ['smeta_navbat_v1', 'narx_indeks_royxat_v1', 'obyekt_nakrutka_paket_v1', 'narx_anomaliya_v1', 'smeta_ozgarish_qatlam_v1']) expect(oqi(x), x).toBe(true);
    for (const j of ['t2_obyekt_jami', 't2_qator', 't2_narx_manba_qator', 't2_akt']) expect(mumkin('sb', { jadval: j }), j).toBe(true);
    expect(requestPermission('sb', 'POST', { soro: 'smeta_navbat_v1' }, new URLSearchParams())).toBe('smeta.read');
  });
  it.each(['fakt_yoz_v2', 'fakt_belgila_v2', 'fakt_smetadan_tashqari_v1', 'bajarilmadi_belgila', 'm29_bajar_v2', 'akt_yarat_v2', 'f2_qoralama_yangila_v1', 'akt_tasdiqlash', 'akt_bekor', 'akt_correction_create_v1', 'f2_import_job_yarat', 'tolov_yoz', 'xarajat_yoz',
    'faktura_yoz', 'bux_kassa_yoz_v1', 'hr_oylik_v1', 'hr_xodim_saqla_v1', 'shartnoma_narx_shart_saqla_v1', 'obyekt_yarat', 'obyekt_hudud_belgila', 'loyiha_yarat', 'azolik_qosh', 'zayavka_tasdiq_v1', 'yoq_amal'])('yozmaydi: %s', (a) => expect(yoz(a)).toBe(false));
  it('F-2 tasdig‘i, rahbar puli va boshqaruv yopiq', () => {
    expect(yoz('akt_lifecycle_transition_v1', { to_status: 'approved' })).toBe(false); expect(yoz('akt_lifecycle_transition_v1', { to_status: 'draft' })).toBe(false);
    expect([mumkin('boss-dashboard', {}, 'GET'), mumkin('narx-dinamika', { amal: 'rahbar' }), mumkin('f2-moslash'), mumkin('fakt-manba'), mumkin('system-control', { kompaniya_id: 1 }), oqi('rahbar_panel_v1')]).toEqual([false, false, false, false, false, false]);
  });
});
