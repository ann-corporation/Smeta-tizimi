# Chegara tekshiruvi: shakl jadvali (qoida 16)

Har bir tekshiruv SQL ning ok-shoxida HAR DOIM qaytadigan kalitlarni talab qiladi. `{ok:false}` shoxlari (TOPILMADI, RUXSAT_YOQ, KOMPANIYA_KERAK, ...) tekshiruvdan oldin o'tadi.
`_t2_tomon_azo` / `_t2_sub_azo` xatosi HTTP xato sifatida keladi (ok:false). Eng yangi `create or replace function` (migratsiya fayl nomi tartibi) olingan. Eski versiyalar ham shu kalitlarni qaytaradi (tekshirilgan).

## /api/tomon (tomonOqi, TOMON_SHAKL) — hammasi tasdiqlandi, yumshatish kerak bo'lmadi

| Bo'lim | RPC | Talab | SQL kafolati | Hukm |
|---|---|---|---|---|
| aloqalar, resurslar, taqdimlar, obyektlar, murojaatlar, murojaat_turlari, tolovlar, tekshiruvlar, ichki_navbat | t2_tomon_aloqalar_v1, _resurslar_v1, _taqdimlar_v1, t2_zakazchik_obyektlar_v2, t2_tomon_murojaat_royxat_v1, _murojaat_turlari_v1, t2_tomon_tolov_royxat_v1, t2_nazorat_tekshiruvlar_v1, t2_nazorat_ichki_navbat_v1 | massiv | `coalesce(jsonb_agg, '[]')`; shlyuz `{ok:true,natija:arr}` ga o'raydi | tasdiq |
| aloqa | t2_tomon_aloqa_tafsilot_v1 | berilgan, olingan, hodisalar | uchalasi `coalesce(...,'[]')` | tasdiq |
| taqdim | t2_tomon_taqdim_tafsilot_v1 | taqdim(obj), qatorlar, hodisalar | v_qatorlar boshlang'ich '[]', hodisalar coalesce | tasdiq |
| murojaat | t2_tomon_murojaat_tafsilot_v1 | murojaat(obj), hujjatlar, hodisalar | coalesce '[]' | tasdiq |
| bugun | t2_zakazchik_bugun_v1 | obyektlar, kutayotgan(obj) | v_ob coalesce; kutayotgan jsonb_build_object | tasdiq |
| izohlar | t2_izohlar_v1 | izohlar | coalesce '[]' (RUXSAT_YOQ = ok:false) | tasdiq |
| nazorat_tayinlar | t2_nazorat_tayinlar_v1 | bergan, olgan, xodimlar, kim_tekshiradi | to'rttasi coalesce '[]' | tasdiq |
| tomon_qidir | t2_tomon_qidir_v1 | odamlar, tashkilotlar | v_tash '[]'; odamlar coalesce | tasdiq (SOZ_QISQA = ok:false) |
| katalog | t2_katalog_qidir_v1 | qatorlar | coalesce '[]' | tasdiq |
| faoliyat | t2_tomon_faoliyat_ol_v1 | yonalishlar, faoliyat | coalesce '[]' | tasdiq |
| nazorat_uy | t2_nazorat_uy_v1 | obyektlar, jami(obj) | coalesce; jami obj | tasdiq |
| tekshiruv | t2_nazorat_tekshiruv_tafsilot_v1 | tekshiruv(obj), fotolar, predpisaniyalar | coalesce '[]' | tasdiq |
| aosr_korik | t2_nazorat_aosr_korik_v1 | protokollar, fotolar, ishlar | coalesce '[]' | tasdiq |
| f2_tekshiruv | t2_nazorat_f2_tekshiruv_v1 | muammolar, xulosa(obj) | agregat (bitta qator har doim) | tasdiq |
| aosr_qamrov | t2_f2_aosr_qamrov_v1 | qatorlar, xulosa(obj) | agregat, coalesce | tasdiq |
| aosr_remarklar | t2_aosr_remarklar_v1 | remarklar | coalesce '[]' | tasdiq |
| nazorat_aosr_stol | t2_nazorat_aosr_stol_v1 | qatorlar, jami(obj) | agregat; coalesce | tasdiq |
| eslatmalar, f2_eslatma_bayroq | t2_tomon_eslatmalar_v1, t2_f2_eslatma_bayroq_v1 | eslatmalar | coalesce '[]' | tasdiq |
| imzochilar | t2_obyekt_imzochilar_v1 | imzochilar | v_out boshlang'ich '[]' | tasdiq |
| sub_ishlarim / sub_boshqaruv / sub_aktlar / sub_tolov | t2_sub_ishlarim_v1 / _boshqaruv_v1 / _akt_royxat_v1 / _tolov_holati_v1 | ishlar / topshiriqlar / aktlar / aktlar | coalesce '[]' | tasdiq |
| sub_akt | t2_sub_akt_tafsilot_v1 | akt(obj), qatorlar, hodisalar | coalesce '[]' | tasdiq |
| sub_oy_xulosa | t2_sub_oy_xulosa_v1 | aktlar, subpudratchilar | coalesce '[]' | tasdiq |
| texnika_ijaralar | t2_texnika_ijara_royxat_v1 | ro'yxat: ijaralar; ijara_id bilan: ijara(obj), kunlar, aktlar | ikki shox ham coalesce | tasdiq |
| sub_kun_navbat | t2_sub_kun_navbat_v1 | ro'yxat: aktlar; sub_akt_id bilan: qatorlar | ikki shox ham coalesce | tasdiq |

Tekshirilmagan (qasddan): qidir, tomon_profil, stir_taklif, hamkorlar, ulashlar, imzochi_tarix, nazorat_sozlama, nazorat_holat, aosr_dalil, sub_zanjir (har biri bitta iste'molchi).

## Boshqa o'qiydiganlar (faza 1)

| Reader | RPC | Talab | SQL kafolati | Hukm |
|---|---|---|---|---|
| suhbatOl | t2_bitim_suhbat_v1 | kartalar, takliflar, mehmonlar | kartalar `coalesce`; takliflar/mehmonlar `case ... else '[]'` | tasdiq |
| bitimOl | t2_bitim_ol_v1 | bitim(obj).tomonlar, asboblar | tomonlar coalesce '[]'; asboblar `coalesce(bt.asboblar -> rol,'[]')` | tasdiq |
| bitimlarOl (t2-bitim) | t2_bitim_royxat_v1 | bitimlar | coalesce '[]' | tasdiq |
| shaxsiStolOl | t2_ish_joyi_shaxsiy_stol_v1 | tashkilotlar, kelgan_takliflar, modullar | v_tash coalesce; v_takl coalesce; v_mod '[]' | tasdiq |
| markazOl (agent markaz) | t2_agent_markaz_v1 | kompaniyalar, kunlar, agentlar, modellar (massiv), sonlar (obj) | hammasi coalesce '[]' / jsonb_build_object | tasdiq; talab kengaytirildi (sahifa kunlar/agentlar/modellar/sonlar ni ham o'qiydi) |
| tokenHolatOl | t2_token_holat_v1 (+tokenHolatTozala) | narxlar (massiv), sozlama (obj) | narxlar coalesce '[]'; sozlama — yagona qator id=1 (seed `insert ... values (1)`) | tasdiq. Eslatma: qator o'chirilsa sozlama null bo'lib «Noto'g'ri javob» chiqadi (Tokenlar.tsx baribir yiqilardi) |

Yumshatish kerak bo'lgan shox topilmadi: yuqoridagi barcha kalitlar har bir ok-shoxda kafolatlangan.

## Faza 2

| Reader | RPC | Talab | SQL kafolati | Hukm |
|---|---|---|---|---|
| bitimlarOl (sotuv) | t2_sotuv_bitimlar_v1 | bitimlar | agregat + coalesce '[]' | tekshiruv qo'shildi |
| mijozlarOl | t2_sotuv_mijozlar_v1 | mijozlar | agregat + coalesce '[]' | qo'shildi |
| bitimOl (sotuv) | t2_sotuv_bitim_v1 | grafik, tolovlar, audit; jami, bitim, mijoz (obj) | coalesce '[]'; mijoz_id NOT NULL FK. birlik va bron NULL bo'lishi mumkin — TEKSHIRILMAYDI | qo'shildi |
| sotuvPanelOl | t2_sotuv_panel_v1 | kechikkanlar, prognoz, manbalar, menejerlar, binolar, loyihalar; zaxira, sotuv, qarz, voronka | agregatlar har doim qator beradi; coalesce. tushum NULL bo'lishi mumkin — tekshirilmaydi | qo'shildi |
| solishtiruvOl | t2_solishtiruv_v1 | royxat (massiv), hisob (obj) | v_hisob agregat; royxat coalesce | qo'shildi |
| priceControlOl / f2ExactQatorlarOl | t2_price_control_v1 / t2_f2_exact_qatorlar_v1 | qatorlar | f2_exact: coalesce '[]'; price_control: kesh/hisob | massiv bo'lmasa `[]` (xato emas, ko'rinish o'zgarmaydi) |
| obunaRejalarOl / obunaYukOl | shlyuz tozalagichlari (obunaRejalarTozala, obunaYukTozala) | rejalar, qoshimcha | tozalagich har doim massiv beradi | massiv bo'lmasa `[]` |
| agentOqi (AGENT_SHAKL) | takliflar, buyruqlar, signallar, jurnal, bilim, kuzatuv, openrouter_modellar | natija (massiv) | `coalesce(jsonb_agg,'[]')` | qo'shildi |
| | modellar | agentlar, katalog | coalesce '[]' | qo'shildi |
| | muhit_royxat | qoidalar, manbalar | coalesce '[]' | qo'shildi |
| | hisobot | agentlar, kunlar | coalesce '[]' | qo'shildi |
| | model_shaxsiy / bilim_holat / ai_holat / kasb | tanlovlar / oxirgi_veb / jurnal / kategoriyalar, namuna_savollar, boshqalar | coalesce '[]'; kasb ustunlari NOT NULL text[] | qo'shildi |

Allaqachon himoyalangan (yangi tekshiruv kerak emas): rahbar-panel (rahbarPanelTozala + ok tekshiruvi), obunaHolatOl (barcha maydon default), kompaniya_sozlama / shaxsiy / model_siyosat (faqat skalyar).

Qolganlar (keyingi navbat): pnl (t2-rahbar-pnl), f2-portfel (qisman massiv tekshiruvli), nakrutka / nakrutka-paket / nakrutka-podval, tender (t2-tender, t2-tender-ochiq), qobiq/obyekt/api.ts (7 ta throw bor), agent: uslub / kompaniya_sozlama / shaxsiy / model_siyosat (skalyar).
