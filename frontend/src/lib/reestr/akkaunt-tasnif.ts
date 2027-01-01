/**
 * AKKAUNTLARNI BIRLASHTIRISH: bazadagi har «odam» ustuni (t2_foydalanuvchi id si) AYNAN BITTA guruhda. Hujjat: docs/BITTA_AKKAUNT.md «Birlashtirish».
 * Yangi jadval yoki ustun qo'shsangiz shu yerga yozing — aks holda akkaunt-tasnif.test.ts yiqiladi (jadval birlashtirishda unutilib qolmasin):
 *   KOCHADI — tarix, a'zolik, profil, baho, hozirgi ijrochi. Domenning O'Z funksiyasi statik SQL bilan ko'chiradi va qaytaradi.
 *   RAD     — ikkinchi akkauntda bunday qator bo'lsa birlashtirish to'xtaydi, odam hal qiladi (pul, moddiy javobgarlik).
 *   QOLADI  — o'zgarmaydi: muallif (kim yaratdi, imzoladi, qaror qildi, audit) — kimligi t2_asosiy_akkaunt_v1 orqali topiladi;
 *             texnik (qurilma, sozlama, vaqtinchalik, qayta beriladigan huquq); maxfiy (Jarvis shaxsiy suhbati va xotirasi).
 * Yozuv: 'jadval: ustun, ustun; jadval: ustun'.
 */
export const KOCHADI: Record<string, string[]> = {
  _t2_yb_akkaunt_kochir_v1: [
    't2_tr_haydovchi: foydalanuvchi_id; t2_yb_baho: kimdan_id, kimga_id; t2_yb_bron: haydovchi_id, tashuvchi_id; t2_yb_haydovchi: foydalanuvchi_id, tashuvchi_id; t2_yb_haydovchi_hujjat: foydalanuvchi_id',
    't2_yb_mashina: tashuvchi_id; t2_yb_navbat_taklif: tashuvchi_id; t2_yb_taklif: tashuvchi_id; t2_yb_tashuvchi: foydalanuvchi_id',
  ],
  _t2_bz_akkaunt_kochir_v1: [
    't2_baho: baholangan_foydalanuvchi_id; t2_bz_elon: sotuvchi_id; t2_bz_profil: foydalanuvchi_id; t2_bz_taklif: sotuvchi_id; t2_mutaxassis_profil: foydalanuvchi_id; t2_reyting_baho: kimdan_id, kimga_id',
  ],
  _t2_tomon_akkaunt_kochir_v1: [
    't2_shaxs_yonalish: foydalanuvchi_id; t2_topshiriq: ijrochi_foydalanuvchi_id, kutayotgan_foydalanuvchi_id; t2_xizmat_taklif: mutaxassis_id',
  ],
  _t2_kadr_akkaunt_kochir_v1: [
    't2_kadr_mustaqil: foydalanuvchi_id; t2_naryad: usta_foydalanuvchi_id',
  ],
  _t2_loyiha_akkaunt_kochir_v1: [
    't2_loyiha_foydalanuvchi_ruxsat: foydalanuvchi_id; t2_obyekt_foydalanuvchi_ruxsat: foydalanuvchi_id; t2_obyekt_ruxsat: masul_id',
  ],
  _t2_nazorat_akkaunt_kochir_v1: [
    't2_f2_tekshiruv_ruxsat: foydalanuvchi_id; t2_nazorat_tayinlash: foydalanuvchi_id',
  ],
  _t2_hm_akkaunt_kochir_v1: [
    't2_fayl_papka: egasi_foydalanuvchi_id; t2_hm_fayl: egasi_foydalanuvchi_id; t2_hm_ulashish: subyekt_id',
  ],
  _t2_sotuv_akkaunt_kochir_v1: [
    't2_sotuv_bitim: masul_actor_id; t2_sotuv_mijoz: masul_actor_id',
  ],
  _t2_platforma_akkaunt_kochir_v1: [
    't2_azolik: foydalanuvchi_id; t2_foydalanuvchi: birlashgan_id; t2_kirish_usul: foydalanuvchi_id; t2_kompaniya: shaxsiy_egasi_id; t2_kompaniya_taklif: taklif_qilingan_id; t2_suhbat_blok: blok_id, egasi_id',
    't2_suhbat_kontakt: egasi_id, kontakt_id; t2_telegram_ulanish: foydalanuvchi_id',
  ],
};

export const RAD: Record<string, string[]> = {
  _t2_token_akkaunt_kochir_v1: [
    't2_obuna_faol: foydalanuvchi_id; t2_obuna_oyna: foydalanuvchi_id; t2_obuna_sorov: foydalanuvchi_id; t2_token_referal: taklif_qilingan_id, taklif_qiluvchi_id; t2_token_referal_kod: foydalanuvchi_id',
    't2_token_saga: foydalanuvchi_id; t2_token_sinov_bonus_hisob: foydalanuvchi_id; t2_token_sinov_kutish: foydalanuvchi_id; t2_token_sinov_telefon: foydalanuvchi_id; t2_tolov_sorov: foydalanuvchi_id',
  ],
  _t2_sklad_akkaunt_kochir_v1: [
    't2_sklad_mjsh: foydalanuvchi_id',
  ],
};

export const QOLADI: Record<'muallif' | 'texnik' | 'maxfiy', string[]> = {
  muallif: [
    't2_lab_namuna: yaratdi_actor_id; t2_lab_sozlama: yangilagan_actor_id',
    't2_zanjir_bog: actor_id, bekor_actor_id; t2_zanjir_kirim_raqam: actor_id; t2_zanjir_faktura_teg: actor_id',
    't2_addrepl_command: actor_id; t2_agent_approval: decided_by; t2_agent_bilim: tasdiqladi; t2_agent_buyruq: tasdiqladi; t2_agent_byudjet: actor_id; t2_agent_command_log: actor_id; t2_agent_fikr: actor_id',
    't2_agent_harakat: actor_id; t2_agent_jurnal: actor_id; t2_agent_kompaniya_sozlama: actor_id, ochirgan_actor_id; t2_agent_kuzatuv_url: tasdiqladi; t2_agent_manba: tasdiqladi; t2_agent_model_katalog: tasdiqladi',
    't2_agent_model_tanlov: actor_id; t2_agent_qoida: tasdiqladi; t2_agent_run: actor_id; t2_agent_sarf: actor_id; t2_agent_taklif: qaror_actor, yaratdi_actor; t2_agent_tool_call: actor_id; t2_agent_ustama: actor_id',
    't2_agent_veb_olish: actor_id; t2_ai_ish: actor_id; t2_ai_limit: actor_id; t2_ai_natija: holat_actor_id; t2_ai_ochirgich_jurnal: actor_id; t2_ai_ochirgich_platforma: actor_id; t2_ai_sozlama: actor_id',
    't2_ai_telemetriya: actor_id; t2_ai_xotira_amal: actor_id; t2_akkaunt_birlashtirish: actor_id, asosiy_id, ikkinchi_id, qaytardi_actor_id; t2_akkaunt_juftlik: a_id, actor_id, b_id; t2_akkaunt_signal: a_id, b_id',
    't2_akt: lifecycle_updated_by; t2_akt_correction_link: actor_id; t2_akt_holat_tarix: actor_id; t2_akt_podval: actor_id; t2_akt_rekvizit: yangiladi_actor_id; t2_aosr_fayl: actor_id; t2_aosr_foto: actor_id',
    't2_aosr_hodisa: actor_id; t2_aosr_ijro_chokish: actor_id; t2_aosr_ijro_geodez: actor_id; t2_aosr_ijro_hajm: actor_id; t2_aosr_ijro_hajm_bog: actor_id; t2_aosr_ijro_marka: actor_id; t2_aosr_ijro_sxema: actor_id; t2_aosr_ijro_ppr: actor_id; t2_aosr_ijro_ppr_ish: actor_id; t2_aosr_ijro_nuqta: actor_id, belgi_actor_id; t2_aosr_jurnal_kun: kim, tasdiq_kim; t2_aosr_jurnal_operation: actor_id; t2_aosr_jurnal_yozuv: kim, bekor_kim; t2_arxiv_yozuv: kim_id; t2_azolik_royxat: foydalanuvchi_id; t2_azolik_ruxsat_qoshimcha: berdi_actor_id',
    't2_baho: baholovchi_actor_id; t2_birja_rfq: ochgan_actor_id, tasdiq_actor_id, yaratdi_actor_id, yuborgan_actor_id; t2_birja_taklif: yaratdi_actor_id; t2_bitim: imzoladi_actor, yaratdi_actor_id',
    't2_bitim_kafolat: yaratdi_actor_id; t2_bitim_karta: muallif_actor_id; t2_bitim_mehmon: talab_actor_id; t2_bitim_nuqson: bildirgan_actor_id; t2_bitim_taklif: yaratdi_actor_id',
    't2_bitim_topshirish: yaratdi_actor_id; t2_bux_davr: aktor_id; t2_bux_eski_qoida: qayta_actor; t2_bux_ish_haqi_hujjat: aktor_id; t2_bux_kassa_order: aktor_id; t2_bux_os: aktor_id; t2_bux_provodka: aktor_id; t2_buyurtma: yaratdi_actor_id',
    't2_bz_audit: actor_id; t2_bz_shikoyat: shikoyatchi_id; t2_bz_sorov: actor_id; t2_capability_override: actor_id; t2_catalog_ingest_command: actor_id; t2_catalog_match_candidate: reviewed_by',
    't2_chizma_boglanish: actor_id; t2_chizma_olchov: yangiladi_actor_id; t2_chizma_revizya: chiqardi_actor_id, yaratdi_actor_id; t2_chizma_taklif: pto_actor_id, yozdi_actor_id; t2_chizma_toplam: yaratdi_actor_id',
    't2_company_storage_workspace: actor_id; t2_contract_scope_event: actor_id; t2_control_command_log: actor_id; t2_deploy_state: updated_by; t2_desktop_audit: actor_id, nishon_foydalanuvchi_id',
    't2_desktop_qurilma: bekor_qildi; t2_desktop_siyosat: yangiladi; t2_document_registry: actor_id; t2_dv_ruxsat: bekor_kim, yaratgan; t2_dv_sozlama: yaratgan; t2_dv_yozuv: yaratgan; t2_hr_kun_xabar: korgan, yaratgan; t2_hse_hodisa_foto: yaratgan; t2_hse_xabar: korgan, yakunlagan; t2_esf_kod: yozgan_id',
    't2_f2_import_draft_qator: actor_id; t2_f2_import_job: actor_id; t2_f2_import_job_cancel_event: actor_id; t2_f2_import_job_recovery: actor_id; t2_f2_tekshiruv: tekshiruvchi_id; t2_f2_tekshiruv_bog: yaratgan_id',
    't2_f2_tekshiruv_ruxsat: yaratgan_id; t2_f2_tekshiruv_taklif: qaror_id; t2_fakt_manba: actor_id, tasdiq_actor_id; t2_fayl_joy: yangiladi; t2_fayl_papka: yaratdi; t2_forma3: actor_id; t2_foto_dalil: actor_id',
    't2_grafik_kalendar: kim; t2_grafik_sozlama: kim; t2_hisob_navbat: actor_id; t2_hm_faoliyat: actor_id, egasi_foydalanuvchi_id; t2_hm_fayl: qulf_kim, yaratdi_id; t2_hm_izoh: eslatilgan',
    't2_hm_taqdim: qaytardi_actor_id, taqdim_actor_id; t2_hm_ulashish: bergan_id; t2_hm_versiya: yukladi_id; t2_holat_surat: yozdi_actor_id; t2_hr_hse_instruktaj: bekor_kim, yaratgan',
    't2_hr_tuzatma: qaror_kim, yaratgan; t2_hse_amal: actor_id; t2_hse_chora: yaratgan, yopgan; t2_hse_guvohnoma: bekor_kim, yaratgan; t2_hse_hodisa: yaratgan; t2_hse_naryad: yaratgan, yopgan',
    't2_hse_naryad_azo: chiqardi, qoshgan; t2_hse_siz: bekor_kim, yaratgan; t2_hse_sozlama: yangilagan; t2_hujjat_zanjir: actor_id; t2_hujjat_zanjir_qadam: actor_id; t2_hujjat_zanjir_tarix: actor_id',
    't2_imzo: foydalanuvchi_id; t2_imzo_kalit: foydalanuvchi_id; t2_ish_joyi_taklif: bekor_actor_id, yaratdi_actor_id; t2_ish_kartasi: yaratuvchi_id; t2_ish_kartasi_bosqich_ulush: yangilagan_id',
    't2_izoh: hal_actor_id, yaratdi_actor_id; t2_job: last_actor_id; t2_juft_fakt_belgi: actor_id; t2_kamchilik: actor_id, holat_actor; t2_kamchilik_mukofot_sozlama: yangilagan',
    't2_kirish_taklif: bekor_actor_id, ishlatdi_foydalanuvchi_id, yaratdi_actor_id; t2_kompaniya: stir_tekshirgan_id; t2_kompaniya_bolim: yaratdi_actor_id; t2_kompaniya_command_log: actor_id',
    't2_kompaniya_eksport_log: actor_id; t2_kompaniya_royxat: actor_id, decided_by; t2_kompaniya_sozlama: yangilagan_id; t2_kompaniya_taklif: taklif_qiluvchi_id; t2_lg_bekat: belgilagan_id',
    't2_korrektirovka: actor_id; t2_korrektirovka_amal: actor_id; t2_korrektirovka_qator: actor_id',
    't2_lg_joy: yangilagan_id, yaratuvchi_id; t2_lg_qadam_joy: actor_id; t2_loyiha_foydalanuvchi_ruxsat: berilgan_by; t2_loyiha_miqdor: yaratdi_actor_id; t2_loyiha_moslik: actor_id; t2_loyiha_qaror: actor_id',
    't2_loyiha_tahrir: actor_id; t2_loyiha_tahrir_qaror: actor_id; t2_loyiha_varaq_xarita: actor_id; t2_lugat_kompaniya: yangilagan_id; t2_m29_chiqim_qator: kim; t2_m29_hujjat: bajardi, bekor_qildi',
    't2_m29_tasdiq: bugalter_kim, mjsh_kim, pto_kim, rad_kim, tuzdi; t2_maydon_brigada: yaratdi_actor_id; t2_maydon_brigada_azo: kim; t2_maydon_davomat: kim; t2_maydon_kunlik_hisobot: kim, yubordi_actor_id; t2_maydon_naryad_taqsim: kim',
    't2_maydon_material_sorov: kim; t2_maydon_naryad_imzo: imzoladi_actor_id; t2_maydon_operation: actor_id; t2_maydon_prostoy: bekor_kim, kim; t2_mindmap_command_reestr: actor_id; t2_moliya_qolda: actor_id',
    't2_nakrutka_koef: actor_id; t2_narx_indeks: actor_id; t2_narx_kuzatuv: actor_id; t2_narx_nom_juft: actor_id; t2_narx_signal_sozlama: yangilagan_actor_id; t2_naryad: qabul_kim, yaratuvchi_id',
    /* Yakunlangan bayon tarixiy yozuv; amaldagi ijrochi t2_topshiriq dan o'qiladi (u ko'chadi). */
    't2_planyorka: yakunladi_actor_id, yaratdi_actor_id; t2_planyorka_band: ijrochi_foydalanuvchi_id',
    't2_nashr: chiqargan_id; t2_nashr_manba: actor_id; t2_nazorat_ichki_sorov: actor_id; t2_nazorat_qaror: actor_id; t2_nazorat_sozlama: actor_id; t2_nazorat_tayinlash: berdi_actor_id',
    't2_normativ_hujjat: tekshirgan_id, yaratgan_id; t2_object_storage_binding: actor_id; t2_obuna_faol: berdi_actor_id; t2_obuna_sorov: hal_actor_id; t2_obyekt_foydalanuvchi_ruxsat: berilgan_by',
    't2_obyekt_imzochi: yangilagan_id; t2_obyekt_imzochi_davr: yozgan_actor; t2_obyekt_pasport: yangiladi_actor_id; t2_obyekt_ruxsat: yangiladi_id, yaratdi_id; t2_obyekt_sinonim: actor_id',
    't2_ombor_lugat: yaratuvchi_id; t2_onboarding_command_log: actor_id; t2_osuvchi_taklif: hal_etgan_id; t2_outbox: actor_id; t2_ozgarish_reestr: actor_id; t2_ozi_royxat_log: foydalanuvchi_id',
    't2_platforma_sozlama: yangilagan_id; t2_platforma_xarajat: yangiladi, yaratdi; t2_price_basis: actor_id, tasdiqladi_actor; t2_primitiv_dalil: biriktirdi_actor_id; t2_project_storage_binding: actor_id',
    't2_qaror: almashtirdi_id, yozdi_actor_id; t2_qator_bajarilmadi: actor_id, bekor_actor_id; t2_qator_joy_bog: kim; t2_qator_muhr: actor_id; t2_qidiruv_log: actor_id; t2_qulf_siyosat: yangilagan_id',
    't2_r2_yetim: ochirgan; t2_resurs_command_reestr: actor_id; t2_resurs_kategoriya: actor_id; t2_royxat_manba: foydalanuvchi_id; t2_royxat_rozilik: foydalanuvchi_id; t2_shartnoma: imzoladi_actor',
    't2_shartnoma_hujjat: kim_actor_id; t2_shartnoma_karta: actor_id, sana_tasdiqlagan_actor_id; t2_shartnoma_narx_shart: actor_id; t2_shartnoma_oylik_paket: kim_actor_id; t2_shartnoma_qator_qamrov: actor_id; t2_shartnoma_yakuniy_qabul: actor_id; t2_shartnoma_pretenziya: actor_id, masul_id; t2_shartnoma_pretenziya_dalil: actor_id; t2_shartnoma_pretenziya_tarix: actor_id',
    't2_sheets_writeback_log: actor_id; t2_ombor_qayd: actor_id; t2_ombor_asbob: actor_id; t2_ombor_asbob_operatsiya: actor_id; t2_ombor_asbob_harakat: actor_id; t2_sklad_harakat: c11_actor_id; t2_sklad_kirish_nazorat: tekshirdi_actor_id, yopdi_actor_id; t2_sklad_kochirish: bekor_qildi, yozdi; t2_sklad_mjsh: tayinladi',
    't2_sklad_mjsh_akt: qabul_qildi, yaratdi; t2_sklad_mjsh_kirim: kim; t2_smeta_ierarxiya_zaxira: actor_id; t2_smeta_import_sessiya: actor_id; t2_smeta_ozgarish: actor_id, tasdiq_actor_id; t2_smeta_paket: actor_id',
    't2_smeta_paket_import_sessiya: actor_id; t2_smeta_revision: actor_id; t2_smeta_studio_qoralama: yangiladi_actor, yaratdi_actor; t2_smeta_versiya: actor_id, bekor_actor_id',
    't2_smeta_versiya_moslik: qaror_actor_id, tasdiq_actor_id; t2_solishtiruv_istisno: tushuntirgan_id; t2_sorov_hujjat: yangiladi_actor_id; t2_sotuv_audit: actor_id; t2_sotuv_bron: actor_id',
    't2_sotuv_narx_tarix: actor_id; t2_sotuv_tolov: actor_id; t2_sub_akt: kim_actor; t2_sub_kun_qaror: actor_id; t2_sub_qamrov: kim_actor; t2_sub_qamrov_versiya: kim_actor; t2_sub_topshiriq: kim_actor; t2_suhbat_bog: boglagan_id; t2_suhbat_havola: yaratuvchi_id',
    't2_svod_yaxlit: actor_id, ochirdi_actor_id; t2_tajriba_sozlama: yangilagan_id; t2_tekshiruv: yaratdi_actor_id; t2_telefon_gateway_log: foydalanuvchi_id; t2_telegram_hodisa: foydalanuvchi_id',
    't2_tender_baho: actor_id; t2_tender_jurnal: actor_id; t2_tender_savol: javob_actor_id, savol_actor_id; t2_texnika_ijara: kim_actor; t2_texnika_ijara_akt: kim_actor, qaror_actor, yuborgan_actor',
    't2_texnika_ijara_kun: imzolagan_actor, yozgan_actor; t2_tizim_xaritasi_ruxsat: berilgan_by; t2_token_harakat: foydalanuvchi_id; t2_token_kvitansiya: foydalanuvchi_id; t2_token_narx_tolovchi: tasdiqladi_actor_id',
    't2_token_platforma_rekvizit: yangilagan; t2_token_saga: hal_actor_id; t2_token_schet: actor_id, tolandi_actor; t2_token_sinov_audit: actor_id, foydalanuvchi_id; t2_token_sinov_sozlama: yangilovchi',
    't2_tolov_dublikat_inkor: actor_id; t2_tolov_sorov: kim_hal_qildi; t2_tomon_aloqa: javob_actor_id, taklif_actor_id, yopish_actor_id; t2_tomon_grant: bekor_actor_id, berdi_actor_id; t2_tomon_hodisa: actor_id',
    't2_tomon_murojaat: beruvchi_actor_id, javob_actor_id, yopildi_actor_id; t2_tomon_murojaat_hujjat: actor_id; t2_tomon_taqdim: ichki_actor_id, qaror_actor_id, taqdim_actor_id',
    't2_tomon_tolov: actor_id, qaror_actor_id; t2_tomon_vakolat: bekor_actor_id, berdi_actor_id; t2_topilma: topdi_actor_id; t2_topilma_otish: actor_id; t2_topshiriq: yaratdi_actor_id; t2_topshiriq_otish: actor_id',
    't2_tr_to_qoida: actor_id; t2_tr_to_yozuv: actor_id, bekor_actor_id; t2_tr_tamir: actor_id; t2_tr_tamir_qism: actor_id; t2_tr_hisoblagich: actor_id; t2_tr_mashina_holat: actor_id',
    't2_tr_shina: actor_id; t2_tr_shina_joy: actor_id, yechgan_actor_id',
    't2_tr_reys: actor_id; t2_username_tarix: foydalanuvchi_id; t2_usta_fakt_qoralama: qaror_actor_id, yozgan_actor_id; t2_xat: actor_id, olindi_actor_id; t2_xizmat_taklif: javob_actor_id; t2_yb_baho: bekor_kim',
    't2_yb_dalil: yaratuvchi_id; t2_yb_haydovchi_hujjat: yangiladi_actor_id; t2_yb_hodisa: actor_id; t2_yb_manzil: yangilagan_id; t2_yb_mashina_hujjat: yangiladi_actor_id; t2_yb_nizo: moderator_id, ochgan_id; t2_yb_operation: actor_id',
    't2_yb_reys_hujjat: yangiladi_actor_id; t2_yb_reys_qayd: yangiladi_actor_id; t2_yb_tarif: yaratuvchi_id; t2_yb_yuk: yaratuvchi_id; t2_zayavka_xarid: keldi_kim, oldi, tolagan',
    't2_bux_tolov_muddat: aktor_id; t2_bux_topilma_yopish: yopdi_id, qaytardi_id',
  ],
  texnik: [
    't2_agent_foydalanuvchi_model: actor_id; t2_agent_shaxsiy_sozlama: actor_id; t2_agent_uslub: actor_id; t2_akkaunt_qurilma_izi: foydalanuvchi_id; t2_akkaunt_telefon_izi: foydalanuvchi_id',
    't2_bildirishnoma: foydalanuvchi_id; t2_bildirishnoma_qurilma: foydalanuvchi_id; t2_bildirishnoma_sozlama: foydalanuvchi_id; t2_bot_sozlama: foydalanuvchi_id; t2_desktop_qurilma: foydalanuvchi_id',
    't2_faollik_nudge: foydalanuvchi_id; t2_foydalanuvchi_modul_tanlov: foydalanuvchi_id; t2_foydalanuvchi_sozlama: foydalanuvchi_id; t2_hm_tg_kutish: foydalanuvchi_id; t2_hujjat_filtr: foydalanuvchi_id',
    't2_ish_joyi_hozir: actor_id; t2_kirish_nonce: actor_id; t2_mobil_bilet_ishlatilgan: foydalanuvchi_id; t2_narx_internet_kesh: foydalanuvchi_id; t2_narx_internet_sozlama: foydalanuvchi_id',
    't2_narx_tanlov_tajriba: foydalanuvchi_id; t2_qulf_chaqiriq_ishlatilgan: foydalanuvchi_id; t2_qulf_foydalanuvchi: foydalanuvchi_id; t2_qulf_kalit: foydalanuvchi_id; t2_smeta_tanlov_tajriba: foydalanuvchi_id',
    't2_suhbat_sozlama: foydalanuvchi_id; t2_tajriba: foydalanuvchi_id; t2_telegram_ulash_kod: foydalanuvchi_id; t2_tizim_xaritasi_ruxsat: foydalanuvchi_id; t2_username_ushlash: egasi_id',
    't2_veb_seans: foydalanuvchi_id',
  ],
  maxfiy: [
    't2_agent_xotira: foydalanuvchi_id; t2_bot_xabar: foydalanuvchi_id; t2_jarvis_ctx: actor_id; t2_jarvis_suhbat: foydalanuvchi_id; t2_jarvis_suhbat_create_receipt: foydalanuvchi_id; t2_jarvis_vazifa: actor_id',
  ],
};

/** Nomi o'xshaydi, lekin t2_foydalanuvchi id si emas: ustun → nima. */
export const ODAM_EMAS: Record<string, string> = {
  't2_tr_reys.haydovchi_id': 't2_tr_haydovchi.id',
  't2_tr_mashina.haydovchi_id': 't2_tr_haydovchi.id',
  't2_yb_yuk.oz_haydovchi_id': 't2_yb_haydovchi.id',
  't2_tr_hujjat.egasi_id': 'mashina yoki t2_tr_haydovchi id si (egasi_turi)',
  't2_hr_oylik.kun_ishlagan': 'kunlar soni',
  't2_friksiya.odam': 'odamlar soni',
  't2_friksiya_hafta.odam': 'odamlar soni',
  't2_bitim_mehmon.telegram_user_id': 'Telegram id',
  't2_kirish_nonce.telegram_user_id': 'Telegram id',
  't2_telegram_hodisa.telegram_user_id': 'Telegram id',
  't2_telegram_ulanish.telegram_user_id': 'Telegram id',
  't2_telegram_update.telegram_user_id': 'Telegram id',
};

export const yoy = (l: string[]): string[] => l.flatMap((s) => s.split(';')).flatMap((q) => { const [j, u] = q.split(':'); return u.split(',').map((x) => `${j.trim()}.${x.trim()}`); });
