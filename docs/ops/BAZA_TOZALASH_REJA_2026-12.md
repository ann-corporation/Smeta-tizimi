# Baza tozalash rejasi (Supabase Free 500 MB; baza ~493 MB) - 2026-12-04

Holat: REJA + kod (QO'LLANMAGAN). Prod bazaga hech qanday so'rov yuborilmagan: «o'lchov» deb belgilangan raqamlar inspektorniki (04.12), «TAXMIN» - repo hujjatlari va kod o'qishidan.
Egasi: «faqat kerakli narsalar qolishi kerak bazada». Pro rejaga pul yo'q: maqsad Free da qolish va 500 MB dan xavfsiz uzoqlashish.
Yangi mexanizm qurilmadi: mavjud sovuq-arxiv (R2_ARXIV_REJA, PR #821, `arxiv-tick` + `arxiv-tungi.yml`) va `snapshot.sovuq_*` kengaytirildi. Shu PR #821 ustiga qurilgan (stack).

## 1. Qaysi o'lchov muhim va VACUUM

- 500 MB chegarasi = `pg_database_size(current_database())` (Supabase «Database size»). Boshqa metrika - «Disk size» (volume) Free da o'zgarmaydi, ahamiyatsiz.
- `DELETE` / `UPDATE ... = NULL` fayl hajmini KAMAYTIRMAYDI: joy jadval ichida «o'lik» bo'lib qoladi. Oddiy `VACUUM` (va autovacuum) joyni jadvalning bo'sh-joy xaritasiga qaytaradi:
  yangi yozuvlar shu joyga tushadi (o'sish to'xtaydi), lekin `pg_database_size` odatda KAMAYMAYDI (faqat fayl OXIRIDAGI bo'sh sahifalar kesiladi). Demak 493 MB raqami o'zi tushmaydi.
- Raqamni haqiqatan tushiradigan yagona yo'l: `VACUUM FULL <jadval>` (jadvalni qayta yozadi). Xavflari:
  - ACCESS EXCLUSIVE qulf: jadval o'qish/yozish bloklanadi (kichik jadval uchun soniyalar). `set lock_timeout = '3s'` bilan, tungi oynada, bitta jadval.
  - Qayta yozish uchun VAQTINCHA jadvalning TIRIK hajmicha qo'shimcha joy kerak: 493/500 da katta jadvalni to'g'ridan-to'g'ri `VACUUM FULL` qilish bazani 500 MB dan oshirib read-only holatga tushirishi mumkin.
    Shuning uchun TARTIB: avval arxiv/o'chirish -> eng KICHIK tirik hajmli jadvallarni `VACUUM FULL` (onboarding_command_log, signal, addrepl, draft) -> bo'shagan MB hisobiga keyingisi (snapshot.bolak_mazmun, muhr). Har qadamdan keyin `pg_database_size`.
  - Nano IO: qayta yozish IOPS burstini yeydi; 20-30 MB jadval odatda soniyalar. Katta jadvallarni (muhr 66 MB) qilmaslik yaxshi.
  - `pg_repack` Supabase boshqariladigan bazasida qo'llab-quvvatlanmaydi va baribir 2x joy kerak - tavsiya EMAS. Bu PR VACUUM FULL ni bajarmaydi, avtomatlashtirmaydi (parallel agentning VACUUM cron'i alohida, tegilmadi).
- `snapshot.bolak_mazmun` hajmining ko'p qismi TOAST da: `VACUUM FULL snapshot.bolak_mazmun` heap + TOAST + indekslarni birga qayta yozadi; tirik hajm sovutishdan keyin kichik bo'ladi (~qolgan issiq bloklar).

## 2. Sovutish nega to'xtadi (ildiz sabab; kod o'qishidan, prod tekshirilmagan)

Ikki yozuvchi bor: (A) Cloudflare Worker cron `mcp/smeta-mcp-remote/src/sovutish.ts` (kunlik, 2 kun, `snapshot.sovuq_nomzod`, hajm >= 450 MB bo'lsa so'nggi snapshot ham) va (B) `arxiv-tungi.yml` -> `/api/arxiv-tick` (30 kun, so'nggi snapshot HECH QACHON).

Topilgan KOD sabablari (tuzatildi):
1. **Navbat ochligi (B).** `arxivTickIsh` jadvallarni tartib bilan yuritar va birinchi jadvalda ish YOKI XATO bo'lsa to'xtardi (`ishBor = true; break`); snapshot sovutish faqat `!ishBor` da ishlardi.
   Ro'yxatning BIRINCHI jadvali `t2_onboarding_command_log` (qator ~95 KB; 250 qator ~ 24 MB JSON) - Pages Function CPU/xotira (1102) yoki PostgREST javobida yiqilishi ehtimoli katta. Dalil: 7 kunlik siyosatga qaramay noyabrdan 189 qator (12 MB) qolgan.
   Bitta jadval yiqilsa har chaqiruv o'sha yerda to'xtaydi: boshqa jadvallar VA snapshot sovutish hech qachon yetmaydi. Tuzatish: xatoli jadval navbatni to'smaydi; og'ir jadvallar kichik partiya (`ARXIV_JADVAL_LIMIT`: 8/25/50 qator - TAXMIN), `BATCH_` xatosida 1/4 hajm bilan qayta urinish; workflow'ga alohida «Snapshot sovutish» bosqichi (`{amal:'snapshot'}`).
2. **So'nggi snapshot qoidasi (B).** `t2_arxiv_snap_nomzod_v1` `p_songgi_ham=false` qattiq yozilgan va 30 kun. `snapshot.sovuq_tikla` (MCP `snapshot_farq/qaytar` sovuq blokni tiklaydi) `r2_tasdiqlangan` ni QOLDIRIB `sovutildi=NULL`, mazmunni qaytaradi - aynan inspektor ko'rgan «353 blok, r2_tasdiqlangan bor, sovutildi NULL, ~47 MB» imzosi.
   Obyektning so'nggi snapshoti (eng ko'p farq/qaytar qilinadigani) B yo'lida hech qachon qayta sovutilmaydi. Tuzatish: `snapshotQaytaSovut` + migratsiya funksiyalari (R2 ga YOZMAYDI; R2 HEAD hajmi + gunzip + sha256 + DB sha256), baza >= 450 MB bo'lsa so'nggi snapshot ham (Worker siyosati bilan bir xil), `kun`/`songgi_ham` body orqali boshqariladi.

Kodda tuzatib BO'LMAYDIGAN (inspektor/egasi tekshiradi) - sir/konfiguratsiya:
3. `arxiv-tungi.yml` sir/o'zgaruvchi yo'q bo'lsa JIM `exit 0` qiladi: GitHub repo secret `BILDIRISHNOMA_CRON_KALIT` va variable `PROD_URL`; Pages'da `R2_CANONICAL` binding va `BILDIRISHNOMA_CRON_KALIT`, `SUPABASE_URL`, `SUPABASE_KEY`. Tekshiruv: dry-run D3 (`t2_arxiv_ish_jurnal` da so'nggi 7 kun yozuv bormi). Jurnal bo'sh/eski = workflow umuman ishlamayapti.
4. Worker cron (A): repoda `wrangler.toml` da `REPLACE_WITH_HYPERDRIVE_ID` / `REPLACE_WITH_SUBDOMAIN` joy-egalari, haqiqiy deploy holati repodan ko'rinmaydi. Cloudflare dashboard -> Workers -> smeta-mcp -> Logs/Triggers: cron `30 21 * * *` (UTC) bormi, log `{"amal":"snapshot_sovutish"...}` chiqyaptimi, `SNAPSHOT_R2` va `HYPERDRIVE` binding bormi. Hujjat (`docs/mcp/REMOTE.md`) eski cron `17 3` ni aytadi; haqiqiysi toml: `30 21`. Bu o'zgartirilmadi (cron/deploy sozlamasi egasida).
   Muhr sovutish (t2_qator_muhr) shu BIR XIL Worker cron'ga bog'liq: A ishlamasa muhr ham sovumaydi.

## 3. Jadvallar (MB bo'yicha, xavf bo'yicha tartiblangan)

| # | jadval | nima | necha MB | qaytariladimi (R2 nusxasi) | xavf | qadam |
|---|---|---|---|---|---|---|
| 1 | snapshot.bolak_mazmun | R2 da tasdiqlangan nusxasi bor, lekin bazada issiq 353 blok | 47 (o'lchov; bo'shaydi ~40-47, ko'rsatkich qoladi) | HA: `snapshot-cold/v1/..json.gz`, sha256 DB da; `snapshot.sovuq_tikla` (MCP avtomatik) | past: R2 HEAD+sha256+DB sha256; so'nggi snapshot faqat >=450 MB da; keyin farq/qaytar R2 dan tiklaydi | §5 qadam 3 + VACUUM FULL |
| 2 | t2_onboarding_command_log | buyruq natijasi jsonb (idempotentlik); 7 kundan eski natija -> kichik xulosa; QATOR O'CHIRILMAYDI | 23 jami; noyabr 189 qator = 12 (o'lchov; xulosadan keyin ~0.3 MB qoladi) | HA: to'liq natija `arxiv/t2_onboarding_command_log/..ndjson.gz` + `t2_arxiv_bolak` manifest; `t2_arxiv_tozalash_onboarding_tikla_v1` | past, §4 | §5 qadam 3 (arxiv, kichik partiya, DELETE yo'q) + VACUUM FULL |
| 3 | t2_qator_muhr | ochiq muhrlar 138k | 66; sovutish ADR bo'yicha sof ~9-10 (TAXMIN) | qisman (yuklama R2, xesh bazada) | O'CHIRIB BO'LMAYDI, §6 | faqat mavjud sovutishni tiklash (§2.4); VACUUM FULL KERAK EMAS |
| 4 | t2_signal | yopilgan (resolved/dismissed) signallar, 30 kundan eski | 11; bo'shaydi ~5-8 (TAXMIN) | HA (r2-arxiv) | past: ochiq hech qachon | arxiv-tungi (r2-arxiv migratsiyasi 20270202000500 bilan) |
| 5 | t2_addrepl_command | qo'shimcha/zamena buyruq jurnali, 7 kun | 6; ~4-5 (TAXMIN) | HA | past | arxiv-tungi (mavjud siyosat) |
| 6 | t2_f2_import_draft_qator | eski F2 import qoralamalari (hal_qilinmagan qoladi) | 7.5; ~2-4 (TAXMIN) | HA | past | arxiv-tungi (mavjud siyosat) |

Jami kutilgan: ~65-80 MB (1 + 2 + 4-6; onboarding noyabr qismi ~11.5 MB, ~0.3 MB xulosa qoladi) + muhr ~10 MB; 493 -> taxminan 410-420 MB. VACUUM FULL dan KEYIN; ungacha raqam tushmaydi (§1). Real raqam - dry-run (§5 D-bloklar).

## 4. t2_onboarding_command_log: nima o'qiydi, retention (inspektor qarori 04.12 - egasiga savol emas)

O'quvchilar (repo grep): faqat `select natija ... where operation_id = p_operation_id` - ~40 RPC takroriy chaqiruvda saqlangan javobni qaytaradi (`natija || takror`); `t2_smeta_narxla_res_v2/v3` actor/command/`obyekt_id` mosligini ham tekshiradi. Jadvalda og'ir ustun faqat `natija` (so'rov JSON'i yo'q: operation_id, actor_id, command, natija, created_at).
QAROR: qatorlar HECH QACHON o'chirilmaydi. 7 kundan eski qatorda og'ir `natija` R2 ga ketadi (manifest majburiy), bazada QOLADI: operation_id, actor_id, command, created_at va kichik xulosa (`xulosa jsonb`, <= ~500 bayt: ok/code/holat/status/xato va `*_id` skalyarlari; yangi ustunlar `xulosa`, `arxivlangan_at`).
Nega `natija` NULL emas: `NULL || jsonb = NULL` - takroriy chaqiruv bo'sh javob qaytarardi, `if v_prev is not null` yo'llari esa buyruqni QAYTA BAJARARDI. Shuning uchun `natija` = xulosa + `{"arxivlangan": true}` (hech qachon NULL emas, 40 RPC o'zgartirilmaydi).
Takroriy operation_id: `if found` yo'li xulosani (`takror: true, arxivlangan: true`) qaytaradi - buyruq qayta bajarilmaydi, javob bo'sh ham noto'g'ri ham emas (faqat xulosa maydonlari; ichki obyekt/massivlar yo'q - chaqiruvchi shuni `arxivlangan` belgisidan biladi).
Arxiv tick: `t2_arxiv_ochir_v1` shu jadval uchun DELETE o'rniga xulosalaydi (manifest va son tekshiruvi, 7 kun qayta tekshiruvi saqlangan; allaqachon xulosalangan qator `_t2_arxiv_shart_v1` bilan qayta nomzod bo'lmaydi => idempotent). Partiya 8 qator (`ARXIV_JADVAL_LIMIT`). Tiklash: `t2_arxiv_tozalash_onboarding_tikla_v1(r2_key, qatorlar)` to'liq natijani qaytaradi.
Boshqa jadvallar (t2_addrepl_command, f2_import_draft_qator, t2_signal): mavjud qoidalar (`t2_arxiv_siyosat`) bilan; yangi qoida kiritilmadi.


### 4.1 Har bir RPC bo'yicha avtomatik tekshiruv (merge sharti, 04.12)

**Tanlangan yo'l: ruxsat ro'yxati (allowlist), standart - rad.** Migratsiyada `_t2_onboarding_xulosa_ruxsat_v1(command)`: faqat quyida «xavfsiz» deb belgilangan 22 ta buyruqning 7+ kunlik qatorlari xulosalanadi. Boshqa HAR QANDAY buyruq (jumladan NULL, noma'lum va kelajakda qo'shiladigan yangi RPC) 7 kunlik qoidadan CHIQARILGAN: `_t2_arxiv_shart_v1` (nomzod tanlash) ham, `t2_arxiv_ochir_v1` (xulosalash) ham ro'yxatni tekshiradi (ikki qavat). Xulosa kalitlari o'zgarmadi (`ok, code, holat, status, xato, kod, *_id`, <=500 bayt); xavfli RPC larni xulosa kalitlariga qo'shib "tuzatish" tanlanmadi - sabab: ular o'qiydigan maydonlar ko'pincha ichma-ich obyekt/massiv (`timesheet`, `nazorat_qaror`, `qatorlar` ...), 500 baytga sig'maydi.

**Inventar:** 85 ta RPC (migratsiyalardagi SO'NGGI ta'riflar; `t2_onboarding_command_log` dan `operation_id` bo'yicha natija qaytaradigan). Fayl: `supabase/tests/onboarding-rpc-inventory.json` (generator: `onboarding-rpc-inventory-build.mjs`). Natija: **22 xavfsiz / 63 xavfli / 0 yuklab bo'lmadi** (pglite: 74 sinaldi, 11 replay yo'liga yetilmadi - ularning hammasi «xavfli» va ro'yxatdan tashqarida).

**Qoida:** mijoz kodida (`frontend/functions`, `frontend/src`, `mcp/smeta-mcp`, android-native) RPC nomi/`sb-yoz` amal kaliti/o'ramchi funksiya orqali o'qiladigan maydonlar (evristik skaner) funksiyaning o'z natija kalitlari bilan kesishtiriladi. Hammasi xulosa kalitlarida bo'lsa - «xavfsiz». Mijoz chaqiruvi topilmasa yoki o'qiladigan maydon aniqlanmasa - «xavfli» (isbotlanmagan = xavfli). Bu **evristika**: dinamik kirish (`r[k]`) yoki butun javobni uzatish uni aldashi mumkin - shuning uchun ro'yxat qisqa va konservativ, kengaytirish faqat inspektor dry-run D6b dan keyin, alohida PR bilan.

**pglite testi** (`supabase/tests/onboarding-rpc-replay-pglite.mjs`, jadval asosida, har RPC uchun): haqiqiy ta'rif yuklanadi -> jurnal qatori 8 kunlik -> batch/yoz/ochir -> xuddi shu `operation_id` bilan haqiqiy funksiya qayta chaqiriladi -> boshqa jadvallar xeshi o'zgarmagan (yon ta'sir 0), mijoz o'qiydigan maydonlar javobda, `arxivlangan:true`; «xavfli» qatorlar nomzod ham bo'lmaydi, `ochir_v1` majburan chaqirilsa ham tegmaydi (natija xeshi o'zgarmaydi). Drift tekshiruvi: yangi onboarding RPC inventarsiz qo'shilsa test qulaydi; ruxsat ro'yxati (migratsiya) == inventar.
**Halol cheklov:** to'liq sxema yo'q, shuning uchun BIRINCHI bajarilish pglite'da emas - jurnal qatori shu buyruqning namunaviy natijasi bilan joylanadi, haqiqiy funksiya faqat replay yo'lida ishlaydi (yetishmagan jadval/funksiyalar avtomatik stub). Replay yo'liga yetib bo'lmagan RPC lar jimgina o'tkazilmaydi: `REPLAY_YETILMADI`/`YUKLANMADI` deb belgilanadi va ro'yxatdan chiqariladi.

| RPC | buyruq | mijoz o'qiydigan maydonlar | xulosada bormi | holat | pglite |
|---|---|---|---|---|---|
| `t2_ish_joyi_taklif_yarat_v1` | `ish_joyi_taklif_yarat` | `ok` | ha | xavfsiz | sinaldi |
| `t2_ish_joyi_qoshil_v1` | `ish_joyi_qoshil` | `ok` | ha | xavfsiz | sinaldi |
| `t2_bajarilmadi_bekor_v1` | `bajarilmadi_bekor` | `id` | ha | xavfsiz | sinaldi |
| `t2_smeta_versiya_moslik_yoz_v1` | `smeta_versiya_moslik_yoz` | `code` | ha | xavfsiz | sinaldi |
| `t2_smeta_versiya_qaror_v1` | `smeta_versiya_qaror` | `code`, `ok` | ha | xavfsiz | sinaldi |
| `t2_smeta_versiya_bekor_v1` | `smeta_versiya_bekor` | `code`, `ok` | ha | xavfsiz | sinaldi |
| `t2_tolov_taqsimot_saqla_v1` | `tolov_taqsimot_saqla_v1` | `code`, `ok` | ha | xavfsiz | sinaldi |
| `t2_forma3_f2_bog_v1` | `forma3_f2_bog_v1` | `code`, `ok` | ha | xavfsiz | sinaldi |
| `t2_hr_tabel_saqla_v1` | `hr_tabel_saqla_v1` | `ok` | ha | xavfsiz | sinaldi |
| `t2_bux_boshlash_v1` | `bux_boshlash_v1` | `ok` | ha | xavfsiz | sinaldi |
| `t2_bux_hisob_saqla_v1` | `bux_hisob_saqla_v1` | `ok` | ha | xavfsiz | sinaldi |
| `t2_bux_moslik_saqla_v1` | `bux_moslik_saqla_v1` | `ok` | ha | xavfsiz | sinaldi |
| `t2_bux_storno_v1` | `bux_storno_v1` | `ok` | ha | xavfsiz | sinaldi |
| `t2_shartnoma_hujjat_bogla_v1` | `t2_shartnoma_hujjat_bogla_v1` | `code`, `ok` | ha | xavfsiz | sinaldi |
| `t2_shartnoma_hujjat_ajrat_v1` | `t2_shartnoma_hujjat_ajrat_v1` | `code`, `ok` | ha | xavfsiz | sinaldi |
| `t2_usta_fakt_qoralama_v1` | `usta_fakt_qoralama_v1` | `code`, `ok`, `qator_id` | ha | xavfsiz | sinaldi |
| `t2_usta_zayavka_v1` | `usta_zayavka_v1` | `code`, `holat`, `ok` | ha | xavfsiz | sinaldi |
| `t2_hr_kpi_qoida_saqla_v1` | `hr_kpi_qoida_saqla_v1` | `code` | ha | xavfsiz | sinaldi |
| `t2_bux_davr_blok_v1` | `bux_davr_blok_v1` | `code`, `ok` | ha | xavfsiz | sinaldi |
| `t2_bux_saldo_bekor_v1` | `bux_saldo_bekor_v1` | `ok` | ha | xavfsiz | sinaldi |
| `t2_bux_bank_qabul_v1` | `bux_bank_qabul_v1` | `ok` | ha | xavfsiz | sinaldi |
| `t2_bux_kassa_bekor_v1` | `bux_kassa_bekor_v1` | `code`, `ok` | ha | xavfsiz | sinaldi |
| `t2_kompaniya_yarat_v1` | `kompaniya_yarat` | - | isbotlanmagan | xavfli | sinaldi |
| `t2_parol_belgila_v1` | `parol_belgila` | - | isbotlanmagan | xavfli | replay yetilmadi |
| `t2_obyekt_yarat_v1` | `obyekt_yarat` | - | isbotlanmagan | xavfli | sinaldi |
| `t2_smeta_narxla_res_v1` | `t2_smeta_narxla_res_v1` | - | isbotlanmagan | xavfli | replay yetilmadi |
| `t2_resurs_kategoriya_belgila_v1` | `resurs_kategoriya_belgila` | - | isbotlanmagan | xavfli | sinaldi |
| `t2_nakrutka_koef_saqla_v1` | `nakrutka_koef_saqla` | - | isbotlanmagan | xavfli | sinaldi |
| `t2_azolik_ruxsat_set_v2` | `azolik_ruxsat_set_v2` | - | isbotlanmagan | xavfli | replay yetilmadi |
| `t2_azolik_ruxsat_qoshimcha_ber_v1` | `azolik_ruxsat_ber` | - | isbotlanmagan | xavfli | sinaldi |
| `t2_azolik_ruxsat_qoshimcha_olib_tashla_v1` | `azolik_ruxsat_olib_tashla` | - | isbotlanmagan | xavfli | sinaldi |
| `t2_ish_abc_ochir_v1` | `ish_abc_ochir` | - | isbotlanmagan | xavfli | replay yetilmadi |
| `t2_ish_abc_tahrir_v1` | `ish_abc_tahrir` | - | isbotlanmagan | xavfli | replay yetilmadi |
| `t2_smeta_import_bulk_unlocked_v1` | `smeta_import_bulk` | - | isbotlanmagan | xavfli | sinaldi |
| `t2_smeta_narxla_res_v2` | `t2_smeta_narxla_res_v2` | - | isbotlanmagan | xavfli | replay yetilmadi |
| `t2_membership_command_v3` | `?` | - | isbotlanmagan | xavfli | replay yetilmadi |
| `t2_kompaniya_royxat_soraw_v1` | `kompaniya_royxat_soraw` | - | isbotlanmagan | xavfli | sinaldi |
| `t2_kompaniya_royxat_tasdiqla_v1` | `kompaniya_royxat_tasdiqla` | - | isbotlanmagan | xavfli | sinaldi |
| `t2_kompaniya_royxat_rad_et_v1` | `kompaniya_royxat_rad_et` | - | isbotlanmagan | xavfli | sinaldi |
| `t2_smeta_tozalash_v1` | `smeta_tozalash` | - | isbotlanmagan | xavfli | sinaldi |
| `t2_shartnoma_qamrov_saqla_v1` | `shartnoma_qamrov_saqla` | - | isbotlanmagan | xavfli | sinaldi |
| `t2_shartnoma_saqla_v2` | `shartnoma_saqla_v2` | `code`, `id`, `ok`, `xabar` | yo'q | xavfli | sinaldi |
| `t2_resurs_ish_zamena_v1` | `resurs_ish_zamena` | `ish`, `ok`, `qator_id`, `resurs_idlar`, `resurs_ids`, `resurslar` | yo'q | xavfli | replay yetilmadi |
| `t2_f2_qoralama_yangila_v1` | `f2_qoralama_yangila` | `akt_id`, `code`, `f2`, `narxsiz`, `nom`, `ogohlantirish_soni`, `ok`, `qator_id`, `qatorlar`, `resurs_tushgan_soni`, `takror`, `versiya`, `xabar` | yo'q | xavfli | replay yetilmadi |
| `t2_sverka_yozuv_v1` | `sverka_yozuv_v1` | `code`, `ok`, `xabar` | yo'q | xavfli | sinaldi |
| `t2_smeta_narxla_res_v3` | `t2_smeta_narxla_res_v3` | `narxsiz_qoldi`, `ok`, `yozildi` | yo'q | xavfli | replay yetilmadi |
| `t2_bajarilmadi_belgila_v1` | `bajarilmadi_belgila` | `hajm`, `otkazildi`, `yaratildi`, `zamena` | yo'q | xavfli | sinaldi |
| `t2_smeta_versiya_yarat_v1` | `smeta_versiya_yarat` | - | isbotlanmagan | xavfli | sinaldi |
| `t2_smeta_versiya_pozitsiya_yoz_v1` | `smeta_versiya_pozitsiya_yoz` | `birlik`, `blok`, `kod`, `raqam`, `razdel`, `resurslar`, `tartib` | yo'q | xavfli | sinaldi |
| `t2_f2_reestr_yoz_v1` | `f2_reestr_yoz_v1` | `code`, `natija`, `ok`, `xato`, `yangi`, `yangilandi` | yo'q | xavfli | sinaldi |
| `t2_sverka_import_v1` | `sverka_import_v1` | `code`, `natija`, `ok`, `takror`, `xabar`, `xato`, `yangi` | yo'q | xavfli | sinaldi |
| `t2_smeta_versiya_faollashtir_v1` | `smeta_versiya_faollashtir` | - | isbotlanmagan | xavfli | sinaldi |
| `t2_qarzdorlik_saqla_v1` | `qarzdorlik_saqla_v1` | `code`, `ok`, `xabar` | yo'q | xavfli | sinaldi |
| `t2_qarzdorlik_import_v1` | `qarzdorlik_import_v1` | `code`, `ok`, `qator_qoshildi`, `qator_takror`, `shartnoma_yangi`, `shartnoma_yangilandi` | yo'q | xavfli | sinaldi |
| `t2_shartnoma_oylik_paket_saqla_v1` | `t2_shartnoma_oylik_paket_saqla_v1` | `code`, `ok`, `versiya` | yo'q | xavfli | sinaldi |
| `t2_hr_xodim_saqla_v1` | `hr_xodim_saqla_v1` | - | isbotlanmagan | xavfli | sinaldi |
| `t2_hr_sxema_saqla_v1` | `hr_sxema_saqla_v1` | - | isbotlanmagan | xavfli | sinaldi |
| `t2_hr_kalendar_saqla_v1` | `hr_kalendar_saqla_v1` | `holat`, `id`, `izoh`, `tur` | yo'q | xavfli | sinaldi |
| `t2_hr_tuzatma_saqla_v1` | `hr_tuzatma_saqla_v1` | `id`, `versiya` | yo'q | xavfli | sinaldi |
| `t2_hr_tuzatma_qaror_v1` | `hr_tuzatma_qaror_v1` | `id`, `versiya` | yo'q | xavfli | sinaldi |
| `t2_hr_oylik_hisobla_v1` | `hr_oylik_hisobla_v1` | - | isbotlanmagan | xavfli | sinaldi |
| `t2_bux_avto_provodka_v1` | `bux_avto_provodka_v1` | - | isbotlanmagan | xavfli | sinaldi |
| `t2_bux_qolda_provodka_v1` | `bux_qolda_provodka_v1` | - | isbotlanmagan | xavfli | sinaldi |
| `t2_bux_davr_v1` | `bux_davr_v1` | `code`, `kod`, `ogohlantirishlar`, `ok` | yo'q | xavfli | sinaldi |
| `t2_bux_bank_import_v1` | `bux_bank_import_v1` | `code`, `ok`, `takror`, `xato`, `yangi` | yo'q | xavfli | sinaldi |
| `t2_bux_tashqi_sync_v1` | `bux_tashqi_sync_v1` | - | isbotlanmagan | xavfli | sinaldi |
| `t2_usta_fakt_qaror_v1` | `usta_fakt_qaror_v1` | `code`, `hajm`, `obyekt_id`, `ok`, `qaror`, `qator_id`, `sana` | yo'q | xavfli | sinaldi |
| `t2_bux_shablon_tanla_v1` | `bux_shablon_tanla_v1` | `moslik_qoshildi`, `ok` | yo'q | xavfli | sinaldi |
| `t2_bux_hisob_tasdiq_v1` | `bux_hisob_tasdiq_v1` | `ok`, `tasdiqlandi` | yo'q | xavfli | sinaldi |
| `t2_bux_hisobot_saqla_v1` | `bux_hisobot_saqla_v1` | - | isbotlanmagan | xavfli | sinaldi |
| `t2_bux_saldo_import_v1` | `bux_saldo_import_v1` | `ok`, `xatolar`, `yozildi` | yo'q | xavfli | sinaldi |
| `t2_bux_tannarx_v1` | `bux_tannarx_v1` | `dry`, `ok`, `soni` | yo'q | xavfli | sinaldi |
| `t2_bux_taqsim_saqla_v1` | `bux_taqsim_saqla_v1` | - | isbotlanmagan | xavfli | sinaldi |
| `t2_bux_bank_yuklash_v1` | `bux_bank_yuklash_v1` | `ok`, `takror`, `yangi` | yo'q | xavfli | sinaldi |
| `t2_bux_kassa_yoz_v1` | `bux_kassa_yoz_v1` | `code`, `manfiy_qoldiq`, `ok`, `raqam` | yo'q | xavfli | sinaldi |
| `t2_kirish_taklif_yarat_v1` | `kirish_taklif_yarat` | - | isbotlanmagan | xavfli | sinaldi |
| `t2_kompaniya_ozi_och_v1` | `kompaniya_ozi_och` | - | isbotlanmagan | xavfli | sinaldi |
| `t2_hisob_birlashtir_v2` | `hisob_birlashtir_v2` | `code`, `kochirilgan_kompaniyalar`, `ok`, `qolgan_rollar` | yo'q | xavfli | sinaldi |
| `t2_usul_uz_v1` | `usul_uz` | `ok`, `tur` | yo'q | xavfli | sinaldi |
| `t2_username_belgila_v1` | `username_belgila` | `code`, `ok`, `username` | yo'q | xavfli | sinaldi |
| `t2_kompaniya_taklif_yubor_v1` | `kompaniya_taklif_yubor` | `code`, `ok`, `profil`, `telefon_taklif` | yo'q | xavfli | sinaldi |
| `t2_kompaniya_taklif_javob_v1` | `taklif_javob` | `holat`, `kompaniya_id`, `ok`, `rol` | yo'q | xavfli | sinaldi |
| `t2_sinov_boshlash_v1` | `sinov_boshlash` | - | isbotlanmagan | xavfli | sinaldi |
| `t2_sinov_demo_v1` | `sinov_demo` | - | isbotlanmagan | xavfli | sinaldi |
| `t2_sinov_holat_v1` | `?` | `ok` | isbotlanmagan | xavfli | replay yetilmadi |

## 5. Inspektor uchun aniq qadamlar (tartib; har biri oldin dry-run)

0. Oldindan: baza to'liq TIKLANGANIDAN keyin (hozir tiklanmoqda), tungi oyna (Toshkent 22:00-06:00), `lock_timeout` 3s. Hech narsa avto-jadvalga qo'yilmagan. Hamma prod qadamni FAQAT inspektor bajaradi.
1. DRY-RUN (faqat SELECT; inspektor baza tiklangach ishga tushiradi): `psql` bilan `ops/sql/baza_tozalash_dry_run.sql` (postgres roli). Natijalar:
   D1 hajm; D3 arxiv jurnali (so'nggi 7 kun, xato kodlari - §2 sababini tasdiqlaydi); D5 353 blok guruhlari (so'nggi snapshotda/yosh); D6 onboarding oy bo'yicha; D7 qolgan 3 jadval; D8 muhr.
   Inspektor D3/D5 natijasini egasiga ko'rsatib tasdiq oladi.
2. Konfiguratsiya (§2.3-2.4): GitHub secret/variable va Pages R2 binding mavjudligi; Worker cron logi. Yo'q bo'lsa - egasi to'ldiradi (kodda tuzatib bo'lmaydi).
3. Tartib bilan qo'llash (egasi tasdiqi bilan): (a) migratsiya `20270204000400_baza_tozalash_v1.sql` (+ acceptance); r2-arxiv `20270202000500` migratsiyasi OLDIN (shu PR ustiga qurilgan).
   (b) kod deploy (Pages). (c) `arxiv-tungi` ni qo'lda `workflow_dispatch` (majbur). Jurnalni kuzating: avval onboarding qatorlari kichik partiyalar bilan ketadi (~24 chaqiruv), so'ng snapshot qayta sovutish (10 blok/chaqiruv; 353 blok ~ 35 chaqiruv).
   Faqat snapshot: `POST /api/arxiv-tick {"amal":"snapshot","majbur":true}` (+ `"kun":2` agar 30 kunlik oyna 353 blokni ushlab tursa - D5 «2-30 kun» guruhi; `"songgi_ham":true` - so'nggi snapshot, egasi qarori).
4. Tekshirish: D1, D3 (xato yo'q), D5 (blok soni kamaydi), snapshot_farq bitta obyektda (R2 dan tiklaydi).
5. Joy qaytarish: `VACUUM FULL` FAQAT kichik jadvallarda, BITTADAN, baza to'liq tiklangan kechada va faqat inspektor tomonidan: `VACUUM (FULL, ANALYZE) <jadval>` psql da, `set lock_timeout='3s'`, har biridan keyin D1 (`pg_database_size` va bo'sh joy): t2_onboarding_command_log, t2_signal, t2_addrepl_command, t2_f2_import_draft_qator. `snapshot.bolak_mazmun` (katta) faqat oldingi qadamlar yetarli bo'sh joy bergach va tirik hajmi bo'sh joydan kichik ekani D2/D5 bilan tasdiqlangandan keyin. Muhr va boshqa katta jadvallar tegilmaydi. Supabase SQL editor transaksiya ochadi - VACUUM psql da.
6. To'xtash: xato jurnali ko'paysa `arxiv-tungi` ni o'chirish emas, `t2_arxiv_ish_jurnal.xato` ga qarab ayting.

Rollback: migratsiya `.rollback.sql` (funksiyalarni olib tashlaydi; ma'lumotga tegmaydi); sovutilgan blok `snapshot.sovuq_tikla`; arxivlangan qator `t2_arxiv_tikla_v1`.

## 6. t2_qator_muhr: hammasi kerakmi? (isbot)

- 138k «ochiq» muhr = har smeta qatorining ASL (bosqich 0) kanonik nusxasi + SHA-256. `unique (qator_id, bosqich)`, `bosqich > 0` hali yo'q (ADR_MUHR_R2 §1): bitta qatorga bitta muhr; «faqat oxirgisini issiq, eskilarini R2 ga» deganda eskisi YO'Q - kompaktlash qiladigan narsa yo'q.
- Trigger `t2_qator_muhr_const_trg` DELETE ni rad etadi (egasi 2026-10-27: «bir vergul ham o'zgargan bo'lsa aniq bo'lishi kerak»): muhr isbot, o'chirib bo'lmaydi.
- O'quvchi: view `t2_qator_muhr_farq` (faqat ochiq, qatorning so'nggi bosqichi) va u orqali `/api/sb`, `qatorMuhrFarqOl`, `MuhrFarqXulosa`, `SmetaTree`. O'zgarmagan qatorning yuklamasini hech kim o'qimaydi - shu sababli yuklama R2 ga ketadi, qator o'zi qoladi (mavjud `muhrSovutishPartiya`).
- Xulosa: o'chirish/kompaktlash taklif QILINMAYDI. Sof tejash (ADR): yuklama -13.9, xom_xesh+sovuq_id +3.7, ko'rsatkich +1.2 = ~9-10 MB; u ham `VACUUM FULL` talab qilmaydi (heap kichrayishi uchun kerak bo'lishi mumkin, 66 MB jadvalni 493/500 da qilmang). D8 issiq/sovuq nisbatini ko'rsatadi: issiq ~132k bo'lsa sovutish ishlamayapti (§2.4).

## 7. Egasi qarorlari
1. (YOPILDI, inspektor qarori) onboarding: qator saqlanadi, natija xulosaga (§4); 2. so'nggi snapshotni sovutish (`songgi_ham`) va kun oynasi 30 -> 2..14 (qaytar uchun R2 dan tiklash ketadi); 3. VACUUM FULL oynasi (§5.5); 4. Worker/GitHub konfiguratsiyasi (§2.3-4).

## 8. Tekshirilmagan
Prod holati (migratsiyalar qo'llanganmi, workflow ishlayaptimi, haqiqiy xato kodi - §2.1 ildiz sabab EHTIMOL, D3 tasdiqlaydi); `ARXIV_JADVAL_LIMIT` qiymatlari TAXMIN; MB «TAXMIN» qatorlari; Pages CPU limiti rejasi; `snapshot.sovuq_tikla` dan keyin 353 blokning aniq so'nggi-snapshot ulushi (D5).

## 2026-12-14 tungi tekshiruv (Claude)
- **Topilgan sabab:** `arxiv-tungi.yml` darvozasi oxirgi `success` yurishni olardi, lekin o'tkazib yuborilgan (skip) yurish ham `success`. Natijada 2026-12-07 03:11 UTC dan keyin `/api/arxiv-tick` bir marta ham chaqirilmagan (`t2_arxiv_ish_jurnal` bo'sh). Tuzatish: faqat `Arxivlash` qadami `success` bo'lgan yurish hisoblanadi.
- Worker cron (`smeta-mcp`, 21:30 UTC) har kecha faqat 3-8 snapshot blokini sovutadi (nomzod 341 ta, 40 MB) va `t2_qator_muhr` blokini 12-03 dan beri yaratmagan. Ehtimoliy sabab — Workers Free CPU chegarasi (tasdiqlanmagan; Worker loglari kerak).
- Qo'lda: VACUUM FULL `t2_smeta_revision`, `t2_signal` -> baza 459 -> 453 MB.
- `t2_qator_bl_nom_fts` (6.6 MB, idx_scan=0) o'chirilmaydi: smeta-ai/jarvis/studio qidiruv funksiyalari ishlatadi.
- Katta jadvallar (t2_qator, t2_akt_qator, muhr) VACUUM FULL vaqtincha +55..90 MB talab qiladi: baza ~450 MB da 500 MB dan oshadi. Avval snapshot sovutilib `snapshot.bolak_mazmun` siqiladi (yengil), keyin joy bo'lsa qolganlari.

## 2026-12-14 kunduzi: qator muhrlari nega arxivlanmaydi (Claude)

- Fakt: `t2_qator_muhr_sovuq` da bitta blok (3000 qator, 2026-12-03 03:17 UTC, cron vaqti emas). Issiq: 138 704 qator. Worker cron hech qachon muhr bloki yaratmagan.
- Deploy qilingan Worker (`smeta-mcp`): yangi muhr kodi (90 s byudjet, nomzod v2) bor, gzip hali `level: 9`.
- Sabab (kuchli taxmin, Worker logi ko'rilmagan): bitta cron chaqiruvida avval snapshot qismi (20 s, 3-8 ta ~2,3 MB blok), keyin muhr qismi
  3000 qatorlik blok (~1,9 MB matn: gzip + gunzip + JSON.parse + 2x sha256, lokal o'lchov ~130 ms CPU) — Pages'da 1 ta 2,3 MB snapshot bloki ham
  vaqti-vaqti bilan 1102 oladi, demak CPU chegarasi past (Free reja). Chaqiruv CPU dan oshib o'ldiriladi, muhr bloki yozilmaydi, log ham qolmaydi.
- DB tomoni sog'lom: nomzod_v2 3,4 s, oqi_v1 (3000 qator) 2,6 s / (500 qator) 1,4 s, 311 KB.
- Tuzatish (PR): muhr sovutish Pages `/api/arxiv-tick { amal:'muhr' }` ga: chaqiruvga BITTA 500 qatorlik blok, workflow'da alohida bosqich
  (120 chaqiruv, 3 ketma-ket xatoga chidamli). Mexanizm bitta: `sovutMuhrBlokAloqa` (SQL va RPC adapterlari). Worker'da `MUHR_SOVUT_OFF=1`
  (keyingi qo'lda deploy bilan). Ikki sikl ham bir martalik `{"ok":false}` dan keyin to'xtamaydi.
- Kutiladigan foyda: 138 704 qator / 500 = ~278 chaqiruv (~2 kecha). Joy faqat `VACUUM FULL public.t2_qator_muhr` dan keyin qaytadi (tunda).
