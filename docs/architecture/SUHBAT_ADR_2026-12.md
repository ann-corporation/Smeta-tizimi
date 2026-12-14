# ADR: QURAI Suhbat (ichki messenger), 2026-12

Holat: **TAKLIF**. Bosh sessiya ko'rib chiqadi. Pullik qism yo'q, shuning uchun M1 kutmasdan boshlanadi.
Egasi so'zi: «Xuddi Telegramdagidek gaplashiladigan messenger, har bir foydalanuvchining o'ziniki».
Funksiyalar Telegram darajasida bo'ladi. Nom, dizayn va brend QURAI'niki, Telegram ko'rinishi nusxalanmaydi.
Pul: yozishma va qo'ng'iroq bepul, chunki bu ishtirok (egasi, pul modeli v3). Token sarfi yo'q.

## 1. Qaror qisqacha

| Savol | Qaror |
|---|---|
| Saqlash | Har suhbat uchun bitta **`SuhbatChat` Durable Object**, SQLite backend. Xabarlar, a'zolar, o'qish kursorlari shu yerda saqlanadi. Har foydalanuvchiga bitta **`SuhbatUser` DO**: suhbatlar ro'yxati, o'qilmaganlar, onlayn holat. **Xabar matni va fayli Postgres'ga YOZILMAYDI.** M1'da Supabase'da yangi jadval yo'q. |
| Real vaqt | Klient faqat bitta WebSocket ochadi, u **o'z `SuhbatUser` DO**'siga ulanadi. Hibernation API ishlatiladi: bo'sh turgan ulanish uchun duration hisoblanmaydi. "Yozmoqda" va onlayn holat faqat xotirada turadi, SQLite'ga yozilmaydi. |
| Auth | Mavjud QURAI sessiyasi ishlatiladi: `sess` cookie yoki desktop/mobil Bearer, `sessiyaOl` + `roleAuthority` orqali yangi DB vakolati olinadi. BFF `frontend/functions/api/suhbat*.ts` tekshiradi va **service binding** orqali `qurai-suhbat` Worker'iga uzatadi. Worker'ning ochiq marshruti yo'q (`workers_dev=false`), identifikator faqat BFF sarlavhasidan keladi. Yangi parol, token yoki sir yo'q. |
| Egalik | 1:1 va shaxsiy guruh **foydalanuvchiniki**: `kompaniya_id` yo'q, odam kompaniyadan chiqsa ham yozishma unda qoladi. Kompaniya va obyekt guruhi **kompaniyaniki** (`kompaniya_id`). Bunday guruhga kirish har ulanishda tekshiriladi: faol a'zolik `roleAuthority.permissionsByCompany` orqali. Kompaniyadan chiqqan odam guruhdan avtomatik chiqadi, tarix kompaniyada qoladi. |
| Kim bilan yozisha oladi | **Tizimdagi har qanday faol akkaunt** (egasi qarori 2026-12-08, Telegramdagidek; kompaniya sharti YO'Q). Qidiruv (`t2_suhbat_odam_qidir_v1`, Telegram qoidasi): GLOBAL — faqat aniq @username yoki telefon (egasi ruxsat bersa); ism prefiksi (>=3 belgi, <=20 natija) faqat kontaktlar, hamkasblar (umumiy kompaniya/obyekt) va chatlardagi odamlar orasida. Guruh taklif havolasi (`t2_suhbat_havola`, bitta faol havola, ixtiyoriy muddat, a'zolikni Worker beradi); oxirgi faollik — bitta ustun `oxirgi_faollik` (<=60 s da bir yoziladi), yashirilsa taxminiy (yaqinda/hafta/oy/uzoq). Cheklov — qabul qiluvchining server tomonida ijro etiladigan maxfiylik sozlamalari (kim yoza oladi, kim guruhga qo'sha oladi — ruxsatsizlarga taklif havolasi, telefon bo'yicha topish/ko'rish, oxirgi faollik (ikki tomonlama), profil rasmi; istisno ro'yxatlari) va blok. Sozlamalar bitta kichik jadvalda (`t2_suhbat_sozlama`, jsonb) + `t2_suhbat_blok` + `t2_suhbat_kontakt`. Kompaniya guruhlari ichki (faqat a'zolar). 1:1 suhbat nomi deterministik (`dm:<min>:<max>`), dublikat paydo bo'lmaydi. |
| Media | R2, mavjud `smeta-tizimi-canonical` bucket, `suhbat/<suhbat>/<sha256>` prefiksi. Yangi bucket ochilmaydi. Yuklash va olish BFF orqali, a'zolik DO'da tekshiriladi. Dublikat sha256 bilan aniqlanadi (`r2-saqlash.ts`, `r2-dublikat` naqshi). DO'da faqat kalit, hajm, mime va eskiz meta turadi. Foto eskizini klient yaratadi. Ovoz opus/webm formatida. Chegara 50 MB. |
| Media kvotasi (egasi, 05.12) | Suhbat media'si **foydalanuvchi va kompaniya disk kvotasiga qo'shib hisoblanadi**: 1:1 va shaxsiy guruhda yuboruvchining shaxsiy kvotasiga, kompaniya guruhida kompaniya kvotasiga. Bepul hajm foydalanuvchiga 100 MB, kompaniyaga 300 MB, ortig'i real xarajat ×2 token. Raqamlar kodda yo'q, ular `t2_token_sozlama` (`disk_bepul_*`) da turadi. **Hisob Platformaning mavjud disk/token yadrosi orqali bo'ladi**: `_t2_hm_kvota_v1` / `_t2_hm_limit_v1`, `t2_token_sarfla_v1`. Suhbatning o'z kvota jadvali yo'q. Har yuklashda oqim shunday: BFF → Platforma RPC (band qilish: hajm kvotaga yoziladi) → R2 → tasdiq; xato bo'lsa bekor qilinadi. Kvota tugasa, yuklashdan **oldin** narx qaytadi (`KVOTA_TUGADI` + `ortiqcha_bayt`, `narx_token`, `tasdiq_kerak`). Foydalanuvchi narxni ko'radi, `tasdiq:true` bilan qayta yuboradi va token yechiladi. Media o'chirilsa, hajm kvotadan qaytariladi. Postgres hajmi uchun shart: har media alohida qator bo'lmaydi. Platformadan egasi bo'yicha bitta yig'ma hajm qatori + band/tasdiq/bekor RPC so'raladi (`_t2_hm_kvota_v1` uni qo'shib hisoblaydi). Bu Platforma ishi, PR4 dan oldin kerak. |
| Push | Har xabarni `t2_outbox` yoki `t2_bildirishnoma`'ga **yozish yo'q**, aks holda Postgres to'ladi. `SuhbatUser` DO quyidagicha ishlaydi: foydalanuvchi oflayn bo'lsa va o'qilmagan xabar bo'lsa, alarm 2 daqiqadan keyin yig'ma xabar yuboradi: «3 ta yangi xabar: Ali, Obyekt-7 guruhi» va deep-link. Xabar mavjud Telegram bot orqali ketadi, BFF `/api/suhbat-push` ichida `_shared/telegram.ts` ishlatiladi, `chat_id` mavjud `t2_tg_*` bog'lanishidan olinadi. Matn ko'rsatish foydalanuvchi sozlamasi bilan. Android uchun background push hozir yo'q (FCM yo'q), ilova ochiq bo'lsa WS ishlaydi, fonda Telegram ishlaydi, FCM keyinroq Ilovalar sessiyasi bilan. |
| Oflayn navbat | Klientda IndexedDB outbox bor, Android'da Room. Har xabarda `klient_id` (uuid = `operation_id`) bor. DO'da `unique(klient_id)` turadi, takror yuborishda xuddi shu xabar qaytadi (idempotent). |
| Qidiruv | Suhbat ichida DO SQLite'da `qidiruv` ustuni bo'ylab qidiriladi. Ustun lotin va kirillni bir xil qiladi (`qidiruvKaliti` mantiqi). FTS5 yo'q, chunki u qator yozuvini ko'paytiradi. Kerak bo'lsa M2'da o'lchab qo'shiladi. |
| Arxiv | Jarvis naqshi (`t2_jarvis_suhbat_sync_archive`, `jarvis-conversation-archive`) qo'llanadi. DO'dagi 180 kundan eski xabarlar gzip partiyalarda R2'ga ko'chadi: `suhbat-arxiv/<suhbat>/<seq_from>-<seq_to>.json.gz`. DO'da faqat `(seq oralig'i, sha256, bayt)` indeksi qoladi. Eski tarix aylantirilganda BFF orqali R2'dan olinadi. |

## 2. Free limitlar va hajm hisobi
Manba: developers.cloudflare.com/durable-objects/platform/pricing va limits, 2026-12 holati. Faqat SQLite DO.
Kunlik limit 00:00 UTC'da tiklanadi. Oshsa, amal xato beradi, pul yechilmaydi.

| Resurs (Free, kunlik) | Limit | Taxmin [T]: 300 faol / ~1000 foydalanuvchi, 10 000 xabar/kun, o'rtacha 4 a'zo |
|---|---|---|
| DO so'rovlari (HTTP, RPC, WS xabar, alarm) | 100 000 | Xabar 1 (WS) + 1 (User→Chat RPC) + 4 (a'zolarga fan-out) ≈ 60 000. Fan-out 1–2 s oynada birlashtiriladi, ulanish va tarix ≈ 10 000. **Jami ≈ 55–70 000** |
| SQLite qator yozish | 100 000 | Xabar 1 + kursor (debounce) ≈ 1 + User ro'yxat yangilanishi ≈ 1–2 → **≈ 40–50 000** |
| SQLite qator o'qish | 5 000 000 | Tarix 50 qatorlik sahifa bilan → ≈ 0,5–1 mln |
| Duration | 13 000 GB-s | Hibernation bilan ≈ 1–3 000 GB-s |
| DO xotirasi | 5 GB (akkaunt) | 300 B/xabar → ≈ 1 GB/yil. 180 kunlik arxiv bilan 0,5 GB atrofida turadi |
| Pages/Workers so'rov (sayt bilan umumiy) | 100 000 | Faqat WS upgrade + BFF ≈ 3–5 000. WS xabarlari Pages Function'dan o'tmaydi |
| R2 (bucket umumiy) | 10 GB, A 1 mln/oy, B 10 mln/oy, egress bepul | Foto o'rtacha 300 KB × 1 000/kun ≈ **9 GB/oy. Media Free uchun asosiy xavf** |

**Bosqichma-bosqich hisob [T]** — taxminlar: o'rtacha 4 a'zo, xabarlarning 10% ida media (siqilgan, 150 KB),
matn 300 B; faol foydalanuvchi har biri ~20 ulanish/tarix so'rovi/kun.

| Xabar/kun | Faol odam | DO so'rov/kun (limit 100k) | SQLite yozish/kun (limit 100k) | DO xotira/yil (5 GB) | R2 media/oy (10 GB, umumiy) |
|---|---|---|---|---|---|
| 100 | ~20 | ~1 000 (1%) | ~500 (0,5%) | ~11 MB | ~45 MB |
| 1 000 | ~100 | ~8 000 (8%) | ~5 000 (5%) | ~110 MB | ~450 MB |
| 10 000 | ~300 | ~66 000 (66%) | ~50 000 (50%) | ~1,1 GB (arxiv bilan ~0,55) | **~4,5 GB → 2 oyda 10 GB** |

**Qayerda chegaraga yetadi:** (1) **birinchi R2**: ~3–5 ming xabar/kun (10% media) da 10 GB bucket (sayt bilan umumiy)
2–4 oyda to'ladi → chora: originalni 60–90 kundan keyin o'chirish (eskiz qoladi) yoki R2 ortig'i ($0.015/GB-oy,
to'lov usuli kerak → egasi qarori); (2) **DO so'rovlari**: ~15 000 xabar/kun (fan-out 4), birlashtirish (coalescing)
bilan ~20 000; (3) **SQLite yozish**: ~20 000 xabar/kun. Xotira (5 GB) yillar davomida yetadi.

**Xulosa.** Matnli messenger pilot hajmida Free'ga sig'adi. Limitning taxminan 2/3 qismi ishlatiladi. Yangi oylik to'lov kerak emas.
Ikki xavf bor:
- **Media R2 hajmi.** Choralar: klientda siqish (foto ≤ 1600 px, ~150 KB), 90 kundan keyin original o'chiriladi va faqat eskiz qoladi (sozlanadi), kompaniyaga kvota.
- **Katta guruhlarda fan-out.** 50 a'zoli guruh xabar boshiga ~50 so'rov beradi. Chora: guruh ≥ 20 a'zo bo'lsa, oflayn a'zolarga bump faqat alarm partiyasida (30 s) yuboriladi.

Kuzatuv: Worker kunlik hisoblagichni yuritadi. 3 kun ketma-ket 70% dan oshsa, bosh sessiyaga xabar boradi, egasi Workers Paid ($5/oy) bo'yicha qaror qiladi. Hozir **so'ralmaydi**.
M3 qo'ng'iroqlar (Cloudflare Realtime/TURN) alohida xarajat hisobi bilan keyin ko'riladi.

## 3. Mavjud aktivlar xaritasi (dublikat yo'q)

| Ehtiyoj | Mavjud aktiv | Qanday ishlatiladi |
|---|---|---|
| Auth, sessiya | `_shared/auth.ts` (`sessiyaOl`), `_shared/role-authority.ts`, `mobil-bilet.ts`, desktop Bearer | BFF chaqiradi, **o'zgartirilmaydi** |
| R2 yozish/o'qish, dedup | `_shared/r2-saqlash.ts` (`r2Yoz/r2Oqi/sha256Hex`), `api/r2-dublikat.ts`, `R2_CANONICAL` binding | media va arxiv uchun |
| Arxiv naqshi | `t2_jarvis_suhbat_sync_archive` migratsiyasi, `_shared/jarvis-conversation-archive.ts`, `api/arxiv-tick.ts`, `jarvis-suhbat-sync.ts` (etag, sahifalash) | sha256 ko'rsatkichli gzip partiyalar, kursorli sahifalash |
| Telegram yetkazish | `_shared/telegram.ts` (`tgApi`), `telegram-tugma.ts`, `t2_tg_kirish_*` (chat bog'lanishi), `bildirishnoma-yetkaz` | push xulosasi shu bot orqali ketadi |
| Hodisa / qo'ng'iroqcha | `t2_outbox` → `t2_bildirishnoma` | Xabarlar uchun **ishlatilmaydi** (hajm). M2 hujjat kartalari mavjud hodisalardan o'qiladi |
| Service binding naqshi | `SMETA_MCP` → `smeta-mcp` Worker (`frontend/wrangler.toml`) | `SUHBAT` → `qurai-suhbat` xuddi shunday ulanadi |
| Tomon / kompaniya | `t2_kompaniya`, `t2_azolik`, `t2_tomon_aloqa` (E1) | kim bilan yozishish va kompaniya guruhi egaligi |
| Qidiruv kaliti | `qidiruvKaliti()` (i18n) | xabar `qidiruv` ustuni |
| Hujjat kartalari (M2) | V3 §3.3 `fz-*` karta, `t2_kutilmoqda_v1`, `t2_tomon_qaror_v1`, `t2_imzo_*` | kartadagi tugma mavjud RPC'ni chaqiradi |
| Jarvis bot (M2) | `t2_jarvis_*`, `/api/agent-ish` | bot a'zo bo'ladi, preview → tasdiq |

Nom ziddiyati: «suhbat» so'zi Jarvis'da ham bor (`t2_jarvis_suhbat`). Messenger kodi faqat `workers/suhbat/`, `frontend/src/suhbat/`, `api/suhbat*` va `t2_suhbat_*` ichida bo'ladi. Jarvis fayllariga tegilmaydi.
V3 §6.2'dagi `t2_suhbat_oqilgan` boshqa narsa: u "Kutilmoqda" kartalarining kursori, Platforma sessiyasiniki. Messenger kursori DO ichida turadi.

## 4. Boshqalardan kerak (bosh sessiya orqali)
1. **Platforma:** `frontend/wrangler.toml`'ga `[[services]] binding="SUHBAT" service="qurai-suhbat"` qo'shish. Bu PR2 bilan bir vaqtda kerak.
2. **Bosh sessiya / egasi:** `qurai-suhbat` Worker deploy'i, Free plan, yangi to'lov yo'q. `SUHBAT_ICHKI_KALIT` sirini Worker va Pages'ga o'rnatish. Bu push uchun, PR5.
3. **Platforma (PR4 dan oldin):** disk yadrosiga "tashqi hajm" qo'shilishi kerak. Bu egasi bo'yicha bitta yig'ma qator (`manba='suhbat'`) va uchta RPC: band qilish (kvota + narx preview), tasdiq (kerak bo'lsa token yechadi), bekor yoki qaytarish. `operation_id` bilan idempotent bo'ladi, `_t2_hm_kvota_v1` uni ishlatilgan hajmga qo'shadi.
4. **Ilovalar:** kontrakt `workers/suhbat/kontrakt/*.schema.json` (v1) bo'yicha Android va Windows yuzalari.

## 5. M1 PR rejasi (kichik vertikallar; har birida "Mavjud:" bo'limi bo'ladi)

| # | PR | Tarkib |
|---|---|---|
| 0 | **Q0 Suhbat: ADR** | shu hujjat |
| 1 | **Q2 Suhbat: yadro Worker + DO** | `workers/suhbat/`: `SuhbatChat`, `SuhbatUser`, 1:1 va guruh, matn, tarixni kursor bilan sahifalash, WS hibernation, `klient_id` idempotentligi, kontrakt JSON sxemasi v1, sof-funksiya va kontrakt testlari |
| 2 | **Q4 Suhbat: BFF + sayt "Suhbatlar"** | `api/suhbat.ts` (auth, WS proxy), `frontend/src/suhbat/**`: ro'yxat, oyna, real vaqt, o'qilmaganlar soni; reestrga e'lon; i18n `qism/suhbat.json` |
| 3 | **Q2 Suhbat: xabar amallari** | javob, forward, tahrir, o'chirish, o'qildi, "yozmoqda", onlayn holat, suhbat ichida qidiruv |
| 4 | **Q2 Suhbat: media** | foto, fayl, ovoz (R2), eskiz; kvota Platforma disk yadrosi orqali (band → R2 → tasdiq, tugasa narx preview → tasdiq) |
| 5 | **Q2 Suhbat: push + oflayn navbat** | Telegram yig'ma xabari, IndexedDB outbox, qayta ulanish |
| 6 | **Q2 Suhbat: arxiv** | R2 sovuq arxiv, eski tarixni yuklash, hisoblagich va 70% ogohlantirish |

**AI suhbat ishtirokchisi (egasi, 05.12: «tizimning eng kuchli tomoni AI»).** Jarvis suhbatga a'zo sifatida qo'shiladi
(`azo.rol = 'bot'`, mavjud `t2_jarvis_*` va `/api/agent-ish` orqali, yangi AI tizimi yo'q). Uch amal: (a) **xulosa**
(o'qilmaganlar yoki tanlangan oraliq), (b) **xabardan topshiriq** (mavjud P1 topshiriq RPC, preview → tasdiq),
(c) **javob taklifi** (faqat so'ragan odamga ko'rinadi, yuborilmaydi). M1 da joy qoldiriladi: kontraktda `rol:'bot'`,
xabar `turi` kengaytiriladigan (`matn` → keyin `ai`, `karta`), WS'da `ai_sorov` freymi zaxira. Ishga tushishi — M2
(token: AI amallari mavjud Jarvis token qoidasi bo'yicha; oddiy yozishma bepul qoladi).

M2: kanallar, @eslatma, pin, reaksiya, so'rovnoma, kontakt va katalog, hujjat kartalari, avtomatik obyekt guruhi, Jarvis bot (AI ishtirokchi). M2'da `t2_suhbat_obyekt` (obyekt → suhbat id) bo'lishi mumkin: < 0,1 MB, rollback va kontrakt test bilan.
M3: qo'ng'iroqlar, yopiq arxiv eksporti.

Qaytarish: Worker alohida. BFF binding olib tashlansa, sayt ishlashda davom etadi va "Suhbatlar" yashiriladi. Postgres'da o'zgarish yo'q.

## 7. F3 push qatlami (2026-12-14): bitta WS, polling o'rniga

Klient (sayt, Windows, Android) faqat bitta WebSocket ochadi (/api/suhbat-ws -> SuhbatUser DO). Server kichik hodisalarni itaradi:
salom{oq} (o'qilmaganlar), oyxat/xabar (suhbat), signal{k} — ildirish | kutilmoqda | alans | ersiya (ma'lumotsiz: klient o'z sessiyasi bilan bir marta qayta o'qiydi).

| Hodisa | Manba (ishlab chiqaruvchi) | Narx |
|---|---|---|
| suhbat xabari, o'qilmagan soni | SuhbatChat -> SuhbatUser fan-out (mavjud) | DO ichida, bazaga tegmaydi |
| yangi bildirishnoma (+ kutilmoqda) | 	2_bildirishnoma INSERT, statement-level trigger -> _t2_signal_push_yubor_v1 -> pg_net -> /api/signal-tick -> SUHBAT binding /v1/signal -> DO | operator uchun 1 ta pg_net so'rovi; DO bazaga QAYTMAYDI |
| token balansi | 	2_token_harakat INSERT trigger (kompaniya a'zolariga, <= 200) | shu |
| yangi versiya | /api/signal-tick {k:'versiya'} (deploydan keyin CI/qo'lda chaqiriladi) | 1 so'rov |

Yoqish (egasi, qo'lda; migratsiya 20270212003700_t2_signal_push_v1 qo'llangandan keyin): create extension pg_net; vault'ga qurai_push_kalit; t2_signal_push_sozlama da url/yoqilgan; Pages sirri PUSH_KALIT. Sozlanmaguncha trigger hech narsa qilmaydi.
Zaxira: WS tushganda ekranlar >= 10 daqiqada ko'rinib turgan varaqda bir marta o'qiydi; WS ochiq bo'lsa davriy so'rov yo'q. Android'da FCM klienti yo'q: WS faqat ilova oldingi planda.