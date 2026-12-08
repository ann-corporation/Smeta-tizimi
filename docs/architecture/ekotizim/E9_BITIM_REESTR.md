# E9. Bitim reestri va obyekt pasporti (3-bosqich «Obyekt va bitim»)

Sana: 08.12.2026 · Holat: TAKLIF, migratsiya QO'LLANMAGAN, backfill ISHGA TUSHIRILMAGAN (egasi tasdig'iga).
Asos: `D:\BOG_MIYASI\90_HISOBOTLAR\2026-12-08_QURAI_IA\04_FABLE_ARXITEKTURA.md` §0, §2.3, §2.4, §5.4 (#1, #2), §6 (3-qator), §8 (egasi qarorlari).
Kod: `supabase/migrations/20270212001900_t2_bitim_reestr_v1.sql` (+ `.rollback.sql`, `.acceptance.sql`),
sinov `supabase/tests/bitim-reestr-pglite.mjs`, shlyuz `frontend/functions/api/bitim.ts`, sahifa `/admin/bitimlar`.

## 1. G'oya bir qatorda

Qurilishdagi har ish — ikki tomon orasidagi **bitim**: kelishuv → ijro → topshirish-qabul → to'lov.
Bitim — **yupqa reestr qatori**: tur + tomonlar + obyekt + `manba_jadval/manba_id`. Pul, hujjat, smeta, F-2, nakopitelniy
o'z jadvallarida qoladi; bitim ularga faqat **eshik**. Hech narsa nusxalanmaydi, pul hisoblanmaydi (HISOB_YADRO tegilmagan).

## 2. Jadvallar

| Jadval | Nima | Hajm |
|---|---|---|
| `t2_bitim_turi` | Bitim turlari **katalogi** (kod emas, qator): rollar, 4 qadam nomlari, rol bo'yicha asbob tugmalari, manba jadvallar, obyekt bosqichlari. Boshlang'ich 4 tur: `pudrat`, `subpudrat`, `yetkazib_berish`, `laboratoriya`. | 4 qator |
| `t2_bitim_kirish_usul` | Tashqi tomon kirish usuli abstraksiyasi: `havola`, `telegram` (faol), `sms` (o'rni bor, `faol=false`). SMS qo'shish = bitta `update`. | 3 qator |
| `t2_bitim` | Bitim: `turi`, `egasi_kompaniya_id` (manba yozuvi tenanti), `ota_bitim_id` (daraxt), `manba_jadval`+`manba_id`, `holat`. **Nom, summa, holat chizig'i, obyektlar saqlanmaydi.** Unique: `(manba_jadval, manba_id)` — bitta shartnoma/aloqa = bitta bitim. | bitim boshiga 1 |
| `t2_bitim_tomon` | Tomonlar: `rol` (buyurtmachi / ijrochi / nazoratchi), `kompaniya_id` yoki hali kirmagan o'rin (`holat='kutilmoqda'` — `kirish_usuli` majburiy, check). Faol tomon doim kompaniya. Texnadzor bu yerda **yo'q** — u buyurtmachi tomonining vakili (§5a). | bitim boshiga 2–3 |
| `t2_obyekt_pasport` | Obyekt hayot sikli bosqichi (`goya … ekspluatatsiya`) va pasport boshqaruvchisi. Qator yo'q = hosila bosqich (`yakuniy_qabul_sana` → `qabul`, aks holda `qurilish`). `t2_obyekt` (issiq jadval) o'zgarmaydi. | obyekt boshiga ≤1 |

Hammasi: RLS yoqilgan, `anon/authenticated` dan revoke, faqat `service_role` (security definer RPC lar). Xabarlar Postgres'ga yozilmaydi
(bitim suhbati va shtab chati — Durable Object). Free 447/500 MB: NEW TIMES uchun 5 bitim + 10 tomon qatori ≈ bir necha KB.

## 3. Mavjud jadvallarga xarita (ma'lumot takrorlanmaydi)

| Bitim turi | `manba_jadval` | Tomonlar qayerdan | Holat chizig'i qayerdan (faqat `exists`) |
|---|---|---|---|
| pudrat | `t2_shartnoma` | ijrochi = `t2_shartnoma.kompaniya_id`; buyurtmachi = `zakazchik_kompaniya_id` → `t2_shartnoma_tomon.tomon_kompaniya_id` → shu shartnomaga `shartnoma_xulosa` grant bergan faol `t2_tomon_aloqa` qarshi tomoni → aks holda «kutilmoqda» o'rni (nom `t2_shartnoma_tomon.nom` / `zakazchik_toliq_nom` dan jonli) | kelishuv: shartnoma faol/yopilgan; ijro: `t2_akt` (bekor emas); topshirish: `t2_akt` f2 tasdiqlangan; to'lov: `t2_tolov` faol |
| subpudrat | `t2_tomon_aloqa` (pudratchi↔subpudratchi) | aloqa tomonlari (buyurtmachi = pudratchi rol) | ijro: `t2_sub_topshiriq`/`t2_sub_akt`; topshirish: `t2_sub_akt.holat='qabul'`; to'lov: `t2_tomon_tolov` tasdiqlangan |
| yetkazib_berish | `t2_tomon_aloqa` (pudratchi↔taminotchi/yetkazuvchi) | aloqa tomonlari | ijro/topshirish: `t2_buyurtma.holat`; to'lov: `t2_tomon_tolov` |
| laboratoriya | `t2_tomon_aloqa` (pudratchi↔laboratoriya) | aloqa tomonlari | ijro: `t2_lab_sinov_sorov`; topshirish: natija/protokol; to'lov: `t2_tomon_tolov` |
| (keyin) uy sotish | `t2_sotuv_bitim` | developer ↔ xaridor | `bosqich`, `t2_sotuv_tolov` — katalog qatori 6-bosqichda qo'shiladi; `manba_jadval` check'ida o'rni bor |

**Bitim ↔ obyekt — ko'p-ko'p (egasi 08.12 #3).** Ko'p obyektli shartnoma (№5 — 9 obyekt, №6 — 21 obyekt) bitta bitim; bog'lanish saqlanmaydi,
`_t2_bitim_obyektlar_v1` jonli hosil qiladi: shartnoma → `t2_shartnoma_bog`; aloqa → grantlar (`obyekt_id` yoki `loyiha_id` → egasining obyektlari),
`t2_buyurtma.obyekt_id`, `t2_lab_sinov_sorov.obyekt_id`. Bitim har bir obyekti ichida ko'rinadi (`royxat(obyekt_id)` filtri, pasportdagi ishtirokchilar).
Bitta aloqa = bitta bitim (obyektlar soni qancha bo'lsa ham).
`t2_buyurtma`, `t2_lab_sinov_sorov`, `t2_sub_*` — alohida bitim emas, aloqa bitimining **ijro dalili**.

## 4. Holat chizig'i

To'rt qadam har doim bir xil (`kelishuv`, `ijro`, `topshirish`, `tolov`), nomi turga qarab katalogdan (pudratda «F-2, F-3», laboratoriyada «Protokol»).
`joriy` = birinchi bajarilmagan qadam. Qiymat **saqlanmaydi**: `_t2_bitim_holat_v1` har o'qishda manbadan `exists` bilan hosil qiladi —
shuning uchun eskirmaydi va ikkinchi haqiqat manbai paydo bo'lmaydi. Summa yo'q.

## 5. Ko'rinish qoidasi (egasi 08.12 #1) va uning isboti

**Qoida.** Aktor kompaniya K nomidan (ish joyi) bitimni faqat K shu bitimning **faol tomoni** bo'lsa ko'radi. Obyekt ichida umumiy pul/hujjat hovuzi yo'q.

1. Shlyuz: `/api/bitim` — `SCOPED_APIS` + `company.read` (K ning faol a'zosi; `obyekt_id` berilsa middleware uning egasi kompaniyasini ham tekshiradi). Actor faqat sessiyadan.
2. Baza (har RPC birinchi qatori): `t2_require_permission_v2(K, actor, 'company.read')`, keyin `_t2_bitim_korish_v1`:
   - K `t2_bitim_tomon` da `holat='faol'` bo'lmasa → `NULL` (ro'yxatda yo'q, `t2_bitim_ol_v1` → `TOPILMADI`, mavjudligi ham bildirilmaydi);
   - K bitim egasi bo'lsa qo'shimcha obyekt doirasi: `_t2_obyekt_doira_ok` (usta/brigadir faqat ruxsatli obyekt).
3. Summa: ro'yxatda umuman yo'q. `t2_bitim_ol_v1` da `summa_qqs_siz` (manbadagi qiymat, hisob yo'q) faqat egasi yoki
   `t2_tomon_ruxsat_bor(K, egasi, 'shartnoma_xulosa', 'korish', obyekt)` granti bor qarshi tomonga (OTORITET: tomon ko'rinishi). UI summani ko'rsatmaydi.
4. Obyekt pasporti: egasi (doira bilan) yoki obyektdagi biror bitimning faol tomoni (yoki vakili); ishtirokchilar ro'yxati — pulsiz (1-qatlam).

### 5a. Texnadzor = buyurtmachi vakili; loyihachi = nazoratchi (egasi 08.12 #2)

- O'zbekistonda texnadzorni odatda buyurtmachining o'zi tayinlaydi. Shuning uchun texnadzor **alohida tomon ham, alohida bitim turi ham emas** —
  buyurtmachi tomonining vakili. Mexanizm yangi emas: mavjud `t2_tomon_vakolat` (beruvchi = buyurtmachi, vakil = texnadzor kompaniyasi,
  `obyekt_id`, `resurslar[]`, `amallar[]`, `holat`). `_t2_bitim_vakillar_v1(bitim)`: faqat pudrat bitimi, beruvchi — bitimning faol buyurtmachisi,
  vakolat va aloqa faol, vakolat obyekti bitim obyektlaridan biri.
- Vakil bitimni ko'radi (`mening_rolim='vakil'`, asboblar `nazorat`, `zakazchik` — hujjat ko'rish/imzo), tomonlar ro'yxatida «Buyurtmachi vakili (kim tayinlagan)».
  **Pul** — faqat buyurtmachi ko'rsatgan joyda: `t2_tomon_ruxsat_bor` vakil yo'li (vakolat `resurslar` ∩ buyurtmachiga berilgan `shartnoma_xulosa` granti).
  Vakolat bekor → bitim ko'rinmaydi. Pudratchi o'zi bilan to'g'ridan texnadzor aloqasini ochgan bo'lsa ham, bu bitim tomoni qilmaydi (backfill o'tkazadi).
- Loyihachi (mualliflik nazorati) — pudrat bitimida `nazoratchi` o'rni: bitimni ko'radi, summasiz, asbob `loyihachi`.
  Backfill: pudratchi ↔ loyihachi aloqasining grant obyektlari pudrat bitimi obyektlari bilan kesishsa — o'sha bitimlarga nazoratchi tomon.

**Isbot** (`supabase/tests/bitim-reestr-pglite.mjs`, haqiqiy migratsiya, sintetik NEW TIMES zanjiri):
- NT 5 bitimni ko'radi; Direksiya faqat pudrat; Sub faqat subpudrat; Yetkazuvchi faqat yetkazish; Lab faqat laboratoriya; Loyihachi 2 pudratni (nazoratchi, summasiz);
  NT bilan to'g'ridan texnadzor aloqasi bor begona 0.
- Texnadzor (Direksiya vakolati bilan) faqat Direksiyaning pudrat bitimini ko'radi, summasiz; Direksiya vakolatga `shartnoma_xulosa` qo'shsa — ko'radi; vakolat bekor — 0.
- Ko'p-ko'p: obyekt 2 filtri bitta bitimlarni (BP2, BS) qaytaradi, BS obyektlari 2 ta.
- Yetkazuvchi ro'yxatida pudrat summasi ham, `summa` maydoni ham yo'q; `t2_bitim_ol_v1(yetkazuvchi, pudrat)` = `TOPILMADI`; Sub ham, Direksiya yetkazish bitimini ham ko'rmaydi.
- Yetkazuvchi NT nomidan so'rasa — 42501. Direksiya summani grant bilan ko'radi, grant bekor bo'lsa — yo'q.
- Usta ruxsatsiz obyektda 0, ruxsat berilgach 5.

Pulsiz umumiy **shtab chati** alohida (Suhbat, Durable Object) — bu reestrdan ko'rinish bermaydi.

## 6. Obyekt pasporti va bosqich

`t2_obyekt_pasport_v1(actor, K, obyekt)`: nom, tur, hudud, manzil, holat, **bosqich** (pasportdan yoki hosila, `bosqich_hosila` belgisi),
boshqaruvchi (sukut — obyekt egasi kompaniyasi), `egasimi`, `mening_bitimlarim` (faqat o'zimniki), `ishtirokchilar` (nom + rol + tur, pulsiz).
Bosqich katalogi: `goya, loyiha, ekspertiza, tender, qurilish, qabul, sotuv, ekspluatatsiya` (§2.4).

**Bosqichni kim o'zgartiradi (egasi 08.12 #5, qoida):** bosh pudratchi (obyekt egasi kompaniyasi, boss/admin) **va** buyurtmachi (obyektdagi pudrat
bitimining faol buyurtmachi tomoni). Boshqa tomonlar (sub, yetkazuvchi, lab, loyihachi, vakil) — yo'q. Har o'zgarish `t2_audit_yoz` ga
(eski → yangi bosqich, kim, qaysi kompaniya nomidan, `operation_id`). Yozuvchi RPC `t2_obyekt_bosqich_ozgartir_v1` — keyingi PR
(operation_id + write-command-policy); bu PR faqat o'qiydi va qoidani jadval izohida qayd etadi.

## 7. Backfill (dry-run sukut, ISHGA TUSHIRILMAGAN)

`t2_bitim_backfill_v1(actor, K, dry_run=true, operation_id)`: faqat platforma superadmini; dry-run hech narsa yozmaydi (temp jadvalsiz — read-only
tranzaksiyada ham ishlaydi); haqiqiy yurish `operation_id` talab qiladi, idempotent (unique indeks), daraxtni (`ota_bitim_id`) faqat obyektda yagona
pudrat bitimi bo'lsa bog'laydi. **SINOV chiqariladi (egasi 08.12 #4):** shartnoma raqami/nomi, buyurtmachi yoki qarshi tomon kompaniyasi nomida
alohida so'z `sinov|test|синов|тест` bo'lsa yoki barcha obyektlari SINOV bo'lsa (qoida `sinovFiltr.ts` bilan bir xil). Kompaniya yaratilmaydi:
buyurtmachi tizimda bo'lmasa — «kutilmoqda» o'rni, `kirish_usuli='havola'` (egasi 08.12 #1: Direksiya havola bilan chaqiriladi).
O'tkazilganlar sabab bilan qaytadi: sinov; zakazchik aloqasi — pudrat shartnomasining kirish kanali; texnadzor — buyurtmachi vakili;
loyihachi — mos pudrat yo'q bo'lsa.

Prod (08.12, faqat SELECT) bo'yicha kompaniya 123 dry-run hisobi: **5 bitim, 10 tomon qatori** — pudrat 5 (shartnomalar 22–26, buyurtmachi
Direksiya tizimda yo'q → «kutilmoqda» havola o'rni; №5 — 9 obyekt, №6 — 21 obyekt, har biri bitta bitim); o'tkazildi 8: shartnoma 67 (SINOV-1)
va aloqalar 91–97 (hammasi SINOV kompaniyalari 433–440). Nazoratchi qo'shilmaydi (yagona loyihachi aloqasi SINOV).

## 8. Domen va qo'riqchilar

- Domen: `t2_bitim*` → **tomonlar** (`domen.ts` PREFIKS); `t2_obyekt_pasport*` → loyiha. O'xshash mexanizm yaratilmadi: tomon ko'rinishi
  `t2_tomon_ruxsat_bor`, a'zolik `t2_require_permission_v2`, obyekt doirasi `_t2_obyekt_doira_ok` qayta ishlatildi.
- `t2_qator` o'qilmaydi (versiya: texnik). Pul arifmetikasi yo'q. Yozuvchi RPC faqat backfill (superadmin, dry-run sukut).
- Kirish: havola + Telegram (`t2_bitim_kirish_usul`), SMS o'rni tayyor. Havola tokeni jadvali — 4-bosqich (muddatli, kichik).

## 9. Egasi qarorlari (08.12, #965 bo'yicha)

1. Direksiya — havola bilan taklif: bitimda «kutilmoqda» o'rni, havola orqali to'ldiriladi; kompaniyani biz yaratmaymiz.
2. Texnadzor — buyurtmachi tayinlagan vakil (`t2_tomon_vakolat`), alohida tomon/tur emas; hujjatni ko'radi va imzolaydi, pulni faqat buyurtmachi
   ko'rsatgan joyda. Loyihachi (mualliflik nazorati) — pudrat bitimida `nazoratchi` o'rni (§5a).
3. Ko'p obyektli shartnoma — bitta bitim; obyekt bog'lanishi ko'p-ko'p, har obyekt ichida ko'rinadi (§3).
4. SINOV kompaniyalari backfillga kirmaydi (§7).
5. Bosqichni bosh pudratchi (obyekt egasi) va buyurtmachi o'zgartiradi, har o'zgarish auditga; yozuvchi RPC keyingi PR (§6).
