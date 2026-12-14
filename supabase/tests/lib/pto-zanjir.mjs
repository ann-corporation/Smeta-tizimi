// Yamoq zanjirlari: t2_qator_holat (view), _t2_qator_holat_v2 (egizak funksiya) va t2_nakopitelniy_v2 prodda 15+ migratsiya
// (pg_get_viewdef/pg_get_functiondef + replace) bilan yamalgan. Bu yerda ular FILE NOMI TARTIBIDA, HAQIQIY fayl matnidan
// qayta o'ynaladi; boshqa nishonlarni (t2_obyekt_jami, ish_abc, agent_fakt, rahbar_panel, rollup UPDATE) yamaydigan bo'laklar
// qirqib tashlanadi (ular bu invariantlarga kirmaydi) — har qirqim shu yerda sanab o'tilgan.
export const ZANJIR = [
  { fayl: '20261106370000_t2_f2_summa_korinadi_v1.sql', tarif: ['t2_nakopitelniy_v2', null] },
  { fayl: '20261108700000_t2_zamena_qoldiq_v1.sql', olma: /pg_get_viewdef\('public\.t2_qator_holat'/ },          // DO#7 (view) keyin to'liq view bilan almashadi
  { fayl: '20261113700000_t2_nakopitelniy_tezlik_v1.sql' },
  { fayl: '20261114700000_t2_smeta_versiya_faollashtir_v1.sql', bolak: { tarkib: "public.t2_obyekt_jami", dan: '-- 2.4 t2_nakopitelniy_v2', gacha: '-- 2.5 import' } },
  { fayl: '20261203001600_t2_qator_holat_tezlik_v1.sql', olma: /md5\(pg_get_viewdef/ },
  { fayl: '20261203001700_t2_zamena_qozon_v1.sql', olma: /t2_ish_abc_saqla_v1\(bigint/ },
  { fayl: '20261212300000_t2_tezlik_rpc_v1.sql', faqat: /^create or replace function public\._t2_qator_holat_v2/i },
  { fayl: '20261212800000_t2_tezlik_paket_v1.sql', faqat: /^create or replace function public\._t2_ortiqcha_olchov_v1/i },
  { fayl: '20261212900000_t2_tezlik_panel_v1.sql', faqat: /^create or replace function public\._t2_fakt_olchov_v1/i },
  { fayl: '20261212710000_t2_hisob_yadro_v2.sql', bolak: { tarkib: 'hisob_yadro_v2', n: 1, dan: '-- t2_nakopitelniy_v2', gacha: '-- t2_agent_fakt_v1' } },
  { fayl: '20261219100000_t2_ustama_bir_xil_v1.sql' },
  { fayl: '20261219300000_t2_rs_fakt_hosila_v1.sql' },
  { fayl: '20261221700000_t2_rs_fakt_hosila_qaytar_v1.sql' },
  { fayl: '20261221800000_t2_rs_fakt_hosila_v2.sql' },
  { fayl: '20261221950000_t2_pul_bilan_yopiladi_v2.sql', olma: /^do\s+\$mig\$/i },
  { fayl: '20261221950000_t2_pul_bilan_yopiladi_v2.sql', bolak: { tarkib: 'public.t2_nakopitelniy_v2', dan: "d := pg_get_functiondef('public.t2_nakopitelniy_v2", gacha: '-- R) Rahbar' } },
  { fayl: '20270104000000_t2_f2_mumkin_ishorali_v1.sql', olma: /^do\s+\$migr\$/i },
  { fayl: '20270104000000_t2_f2_mumkin_ishorali_v1.sql', bolak: { tarkib: 'F2_MUMKIN_ISHORALI', dan: '-- 1) funksiya', gacha: '-- 3) t2_ai_kontekst' } },
  { fayl: '20270203000105_t2_nakopitelniy_qoldiq_null_v1.sql' },
  { fayl: '20270212002900_t2_nakopitelniy_tez_v1.sql' },                                    // #979: bir xil natija, tezroq (drift himoyasi bilan)
];
