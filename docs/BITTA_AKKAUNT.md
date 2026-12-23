# Bir odam — bitta akkaunt

Holat: 2026-12-23, migratsiya `20270220120000_t2_bitta_akkaunt_v1` (hali prodga qo'llanmagan). Fayl yo'llari `supabase/migrations/` ga nisbatan.

**Xulosa.** Bitta telefon bilan ikkita akkaunt ochib bo'lmaydi, lekin telefonsiz (faqat email yoki Google bilan) istagancha ochsa bo'ladi. Shuning uchun haqiqiy langar — tasdiqlangan telefon, u esa hozir majburiy emas. Bu ish raqam to'qnashuvini to'g'ri yopadi, shubhali juftliklarni superadminga ko'rsatadi va sinovli birlashtirish beradi. Pul izi yoki to'qnashuv bo'lsa birlashtirish to'xtaydi. Hech kim avtomatik bloklanmaydi.

## 1. Bugungi holat (koddan)

### Odamni nima aniqlaydi

`t2_foydalanuvchi.id`. Unga kirish usullari bog'lanadi: login+parol, email, Google, Telegram, telefon (`t2_kirish_usul`, `20261218600000_t2_yagona_akkaunt_v1.sql:14`).

| Nima | Bazada yagonami | Dalil |
|---|---|---|
| Telefon `telefon_e164` | Ha, bloklangan va birlashtirilgan akkauntni ham hisobga oladi | `20261217200000_t2_kirish_emailsiz_v1.sql:33` |
| Profildagi erkin `telefon` matni | Yo'q | `20261110200000_t2_profil_xavfsizlik_v1.sql:102` |
| Login, username, Google `sub` | Ha | `t2_foydalanuvchi_login_key`, `20261224100000_t2_username_v1.sql:14`, `20261105290000_t2_google_kirish_v1.sql:7` |
| Kirish usuli (tur + qiymat) | Ha | `20261218600000…:14` |
| Telegram | Faol ulanish 1:1; uzilgandan keyin boshqa akkauntga ulanadi | `20261114400000_t2_telegram_v1.sql` |
| Qurilma | Yo'q, push tokeni oxirgi kirgan odamga o'tadi | `20270203000500_t2_outbox_yetkazish_v1.sql` |
| Haydovchilik guvohnomasi | Yo'q | `20270212013400_t2_yuk_bitim_hujjat_v1.sql` |
| Mashina raqami | Faqat bitta tashuvchi ichida | `20261201000000_t2_yuk_birjasi_v1.sql` (`t2_yb_mashina`) |

### Ikkinchi akkauntni qanday ochish mumkin

| Yo'l | Bugun | Shu ishdan keyin |
|---|---|---|
| O'sha telefon, Telegram orqali | Ochilmaydi: `TELEFON_HISOB_BOR` (`20261218600000…:352`). Ammo ekranda «so'rov topilmadi» chiqardi — berk ko'cha | Tushunarli xabar va «Bu mening raqamim — kirish» |
| O'sha telefon, taklif kodi bilan | Ochilmaydi: `HISOB_BOR` (`20261217200000…:261`) | O'zgarmadi |
| Boshqa telefon | **Ochiladi** | Ochiladi; boshqa belgi bo'lsa ro'yxatga tushadi |
| Boshqa email yoki Google | **Ochiladi**, telefon so'ralmaydi (`20261218600000…:264`, `:396`). Faqat bir tarmoqdan kuniga 5 ta cheklov (`:303`, `:442`) | Ochiladi. Yopish uchun telefon majburiyligi kerak — egasi qarori |
| O'sha qurilma | **Ochiladi**, qurilma tekshirilmaydi | Ochiladi (qonuniy). Ism ham o'xshash bo'lsa ro'yxatga tushadi |
| O'sha Telegram | Birinchi akkauntdan uzib, boshqasiga ulansa bo'ladi | Ulansa bo'ladi, lekin ro'yxatga tushadi |
| Telefonni uzib, boshqa akkauntga o'tkazish (yomon bahodan qochish) | **Mumkin**: `t2_usul_uz_v1` (`20261218600000…:229`) raqamni bo'shatadi | Raqam izi (xesh) qoladi, kuchli belgi. Raqam login bo'lib qolgan bo'lsa — rad |

Yana bir kamchilik yopildi: `t2_telefon_gateway_boshla_v1` (`20270212004950_t2_sinov_bonus_himoya_v1.sql:232`) kod yuborishdan **oldin** «raqam band» derdi. Istalgan odam begona raqam ro'yxatda borligini tekshira olardi. Endi javob bo'sh raqamniki bilan bir xil, bandlik kod tasdiqlangach aytiladi. Narxi: band raqamga ham kod yuboriladi (mavjud limitlar ichida).

### Akkaunt nimaga ta'sir qiladi

| Soha | Bog'lanish | Ikkinchi akkaunt nima beradi |
|---|---|---|
| Baho | `t2_yb_tashuvchi` (odamga bitta), `t2_yb_baho`, `t2_reyting_baho`, `t2_baho` | Yomon bahodan qutulish, o'ziga o'zi baho qo'yish |
| Bepul limit | `t2_obuna_faol`, `t2_obuna_oyna` — odam bo'yicha | Limit ko'payadi |
| Bepul bonus | Bir telefonga umrida bir marta (`t2_token_sinov_telefon`) | Yopilgan |
| Token puli | `t2_token_harakat` — kompaniya bo'yicha | Ta'siri yo'q |
| Imzo va QR | `t2_imzo`, `t2_imzo_kalit` — akkaunt id | Kim imzolagani noaniq bo'ladi |
| Kadr | `t2_kadr_mustaqil.foydalanuvchi_id`, `t2_tr_haydovchi.foydalanuvchi_id` | Bir ishchi ikki marta |

### Qonuniy holatlar (to'silmaydi)

- **Bitta telefonda bir necha ishchi.** Har biri o'z akkauntiga kiradi, qurilma tokeni oxirgi kirganga o'tadi.
- **Bir odam bir necha kompaniyada.** Bitta akkaunt, ko'p a'zolik (`t2_azolik`), taklif mavjud akkauntga qo'shiladi (`t2_kirish_taklif_ulash_v1`).

## 2. Yechim

**Bir odam = bitta akkaunt, langar — tasdiqlangan telefon.** Qolgan usullar unga ulanadi.

| Qaror | Nega | Nimadan voz kechildi |
|---|---|---|
| Qurilma — belgi, shaxs emas | Maydonda telefon umumiy | Qurilma almashtirgan firibgarni ushlay olmaymiz |
| Belgi ko'rikka chiqaradi, bloklamaydi | Aka-uka, ota-bola bir xil belgi berishi mumkin | Superadmin vaqti ketadi |
| Raqam isboti eski akkauntga **kiritmaydi** | Operator raqamni boshqa odamga qayta sotadi | Eski usulini unutgan odam yordamga yozadi |
| Bir kompaniyada ikkalasi bo'lsa birlashtirish to'xtaydi | Rolni tizim emas, kompaniya rahbari tanlaydi | Avval rahbar ikkinchi akkauntni chiqarishi kerak |
| Pul hech qachon qo'shilmaydi | Bonus va limit ikki baravar bo'lmasin | Bonus olgan ikkinchi akkaunt egasi qarorigacha birlashmaydi |
| Bloklangan akkaunt birlashtirilmaydi | Blok boshqa akkaunt orqali yechilmasin | Avval blokni ochish kerak |

### Belgilar

| Belgi | Kuch |
|---|---|
| Raqam egaligi isbotlandi, lekin u boshqa akkauntda | kuchli |
| Bitta tasdiqlangan raqam ikkala akkauntda bo'lgan | kuchli |
| Bitta Telegram, bitta email, bitta guvohnoma | kuchli |
| Profil matnida bir xil telefon, bir xil mashina raqami | o'rta |
| Bir qurilma yoki bir tarmoq **va** ismi o'xshash | o'rta |

Ikki va undan ko'p o'rta belgi — kuchli. Qurilma yoki tarmoqning o'zi belgi emas. Raqam oltita va undan ko'p akkauntda yozilgan bo'lsa (idora telefoni), belgi emas. To'lov rekvizitlari paydo bo'lganda `_t2_akkaunt_belgilar_v1` ga yana bir qator qo'shiladi.

### Birlashtirish

Faqat superadmin. Har domen o'z jadvallarini o'zi ko'chiradi: `_t2_<domen>_akkaunt_kochir_v1(eski, yangi, sinov)`, qaytarish — `_t2_<domen>_akkaunt_qaytar_v1`. `t2_akkaunt_birlashtir_v1` ularni aniq ro'yxat bo'yicha bitta tranzaksiyada chaqiradi va har birining sonini jurnalga yozadi. Sinovda aynan shu kod ishlaydi va darhol qaytariladi. Dinamik SQL yo'q.

Bazadagi har «odam» ustuni bitta guruhda (`frontend/src/lib/reestr/akkaunt-tasnif.ts`). Yangi jadval guruhsiz qolsa `akkaunt-tasnif.test.ts` yiqiladi.

| Guruh | Ustun | Nima |
|---|---|---|
| Ko'chadi | 45 | A'zolik, haydovchi profili, mashina, reys, baho, e'lon, vazifa, kadr kartasi, ruxsat, shaxsiy fayl, mijoz mas'uli, bloklash, kirish usuli |
| To'xtatadi | 12 | Pul izi (11 ustun) va ombor javobgarligi |
| O'zgarmaydi: muallif | 363 | Kim yaratdi, imzoladi, qaror qildi, QR «kim», audit |
| O'zgarmaydi: texnik | 31 | Qurilma, sozlama, bildirishnoma, tizim xaritasi ruxsati |
| O'zgarmaydi: maxfiy | 6 | Jarvis suhbati va shaxsiy xotira |

Muallif ustunidagi eski id qayta yozilmaydi. Hozirgi odam `t2_asosiy_akkaunt_v1(eski id)` orqali topiladi (bog' — `birlashgan_id`).

**Birlashtirish to'xtaydigan holatlar** (sinovda ro'yxat chiqadi, haqiqiy bajarish `RAD_ETILDI` beradi):

| Holat | Kim hal qiladi |
|---|---|
| Bir kompaniyada ikkalasi ham (asosiysi chiqarilgan bo'lsa ham) | Kompaniya rahbari |
| Ikkalasida ochiq reys; bitta yukka yoki bozor so'roviga ikkala taklif | Odamning o'zi |
| Haydovchi yoki bozor profillari har xil kompaniyaniki; guvohnoma raqamlari har xil | Superadmin tekshiradi |
| Bir kompaniyada ikkita faol xodim kartasi | Kadrlar bo'limi |
| Ikkinchisida ochiq moddiy javobgarlik | Topshirish akti |
| Shaxsiy fayllarda bir xil nom | Odamning o'zi |
| Ikkinchisida shaxsiy obuna, obuna limiti sarfi, sinov bonusi, referal, ochiq to'lov yoki shaxsiy ish joyida token | **Egasi qarori** (4-bo'lim) |

**Birlashtirish hozircha qila olmaydi:**

- Yozishmalar (suhbat xabarlari) alohida xizmatda, akkaunt id si bilan turadi — ko'chmaydi.
- Ikki shaxsiy ish joyi bittaga qo'shilmaydi: asosiy akkaunt ikkinchisiga a'zolik orqali kiradi.
- Ikkinchi akkaunt ochgan yuk va bozor so'rovida muallif eski id. Shunga keyin qo'yilgan baho eski akkauntga yoziladi — baho modullari `t2_asosiy_akkaunt_v1` ni chaqirishi kerak.
- Imzo kaliti ko'chmaydi, asosiyda yangisi ochiladi.

**Baholar.** Hammasi asosiyga o'tadi. Ikki akkaunt bir-biriga qo'ygani hisobdan chiqadi: reys bahosi «bekor» belgilanadi, bozor bahosi olinadi va jurnalda to'liq saqlanadi.

**Qaytarish — to'liq emas.** 30 kun ichida (`qaytarish_kun`) birlashtirish ko'chirgan yozuvlar qaytadi. Darhol qaytarilsa hammasi joyiga tushadi, faqat yopilgan sessiyalar ochilmaydi. Orada ish bo'lgan bo'lsa:

- keyin o'zgargan yozuvga tegilmaydi, soni aytiladi;
- asosiy akkauntda qilingan yangi reys, taklif, e'lon, a'zolik o'sha yerda qoladi;
- 30 kundan keyin qaytarib bo'lmaydi.

### Odam o'zi birlashtirsa

Akkaunt → Kirish usullari. Ikkinchi akkauntga egalik isboti o'zgarmadi: login va parol (`t2_hisob_birlashtir_v1`) yoki email kodi, Google, Telegram (`t2_hisob_birlashtir_v2`). Qolgani superadmin yo'li bilan **bitta yadro** (`_t2_akkaunt_birlashtir_yadro_v1`): o'sha domen funksiyalari, o'sha rad qoidalari, o'sha jurnal. Superadmin qaytara oladi. Rad etilsa hech narsa o'zgarmaydi, ekranda sabab va keyingi qadam chiqadi.

Oldingi yo'l nima qilardi (`bitta-akkaunt-pglite.mjs`, 4.0 — eski funksiyalar ustida o'lchangan):

| Narsa | Oldin | Endi |
|---|---|---|
| Obuna limiti | Sarf yopilgan akkauntda qolardi, odam o'sha kompaniyaga toza limit bilan kirardi | To'xtaydi |
| Sinov bonusi | Bonus tokenli ish joyi asosiyga o'tardi, «olgan» belgisi o'tmasdi | To'xtaydi |
| Baho | Yomon baho yopilgan akkauntda qolib, asosiy toza ko'rinardi | Baholar ko'chadi |
| Bir kompaniyada ikkalasi | v2 kattaroq rolni berardi (usta jimgina boss bo'lardi) | To'xtaydi |
| Ochiq reys, har xil guvohnoma | Tekshirilmasdi | To'xtaydi |
| Qaytarish | Jurnalsiz, qaytarib bo'lmasdi | 30 kun, superadmin |

Farq: asosiy akkauntda email yoki Google bo'lmasa, ikkinchisiniki profil ustuniga endi yozilmaydi. U bilan kirish ishlaydi va asosiyga tushadi. Ikkalasi superadmin bo'lsa ham endi birlashtirilmaydi.

### Telefon yo'qolsa

1. Boshqa usul (email, Google, Telegram, parol) bilan kiradi va yangi raqamni tasdiqlaydi. Yangi akkaunt kerak emas.
2. Hech bir usul qolmagan bo'lsa — yordamga yozadi. Superadmin shaxsini kompaniyasi orqali tekshiradi, odam yangi akkaunt ochgan bo'lsa birlashtiradi.
3. Raqam yangi egaga o'tgan bo'lsa — yangi egasi «Yordamga yozing» orqali murojaat qiladi. Eski akkaunt unga ochilmaydi.

### Xorijiy raqam va voyaga yetmaganlar

Hozir faqat `+998` raqam qabul qilinadi (`t2_foydalanuvchi_telefon_e164_chk`). Xorijiy raqamli odam email yoki Google bilan ishlaydi va telefon talab qilinsa asosiy deb hisoblanmay qoladi. Yosh so'ralmaydi va saqlanmaydi. Ikkalasi — egasi qarori (4-bo'lim).

### Maxfiylik

- Telefon izi va qurilma izi — tuzli xesh, raqam va token saqlanmaydi. Tuz bazada: baza to'liq o'g'irlansa, xesh telefonni himoya qilmaydi (raqamlar soni kam).
- Superadmin ro'yxatida telefon niqoblangan. Guvohnoma, mashina raqami, Telegram id, IP — ko'rsatilmaydi, faqat «bir xil» deyiladi.
- Guvohnoma raqami yuk xati uchun allaqachon saqlanadi, bu ish yangi hujjat raqami **yig'maydi**.

### Boshqa modullar uchun

`t2_asosiy_akkaunt_v1(foydalanuvchi_id)` → `{ok, asosiy, asosiy_id, sabab, telefon_tasdiqlangan, shubhali}`. SQL ichida qisqasi — `_t2_asosiy_akkauntmi_v1(id)`.

- `asosiy = false` — birlashtirilgan, bloklangan yoki (majburiylik yoqilgan bo'lsa) telefonsiz yangi akkaunt.
- `shubhali = true` — ochiq kuchli belgi bor. Jazo emas: masalan, bahoni «tekshiruvda» deb ko'rsatish mumkin.
- Hozircha hech bir modul chaqirmaydi. Baho va limit modullari o'z ishida ulaydi.

## 3. Bosqichlar

1. **Hozir:** migratsiya, superadmin ro'yxati. Mavjud akkauntlarga tegilmaydi.
2. **O'qish:** quyidagi SQL bilan nechta juftlik borligi ko'riladi.
3. **Telefon tasdig'i yoqiladi:** Telegram Gateway tokeni yoki bot orqali kirish (`KIRISH_TELEGRAM_YOQILGAN`). Usiz odam raqamini tasdiqlay olmaydi.
4. **Yangi akkauntlar uchun majburiylik:** `update t2_akkaunt_sozlama set telefon_majburiy_dan = now()`. Faqat shundan keyin ochilganlarga ta'sir qiladi. Bungacha 3-qadam bajarilgan bo'lishi shart.
5. **Eskilar:** egasi qaroridan keyin.

### Mavjud dublikatlar — faqat o'qish SQL

Migratsiyadan oldin ham ishlaydi, shaxsiy qiymat chiqarmaydi (faqat id lar):

```sql
begin; set transaction read only; set local statement_timeout = '20s';
with f as (select id, login, email, telefon, telefon_e164 from public.t2_foydalanuvchi where holat = 'faol'),
kalit as (
  select 'telefon' as belgi, x.t as k, f.id from f cross join lateral (values (f.telefon_e164), (public.t2_telefon_norm_v1(f.telefon)), (public.t2_telefon_norm_v1(f.login))) x(t)
  union select 'email', x.e, f.id from f cross join lateral (values (lower(btrim(f.email))), (lower(btrim(f.login)))) x(e) where x.e like '%_@_%'
  union select 'telegram', u.telegram_user_id::text, f.id from public.t2_telegram_ulanish u join f on f.id = u.foydalanuvchi_id
  union select 'guvohnoma', upper(regexp_replace(h.guvohnoma_raqam, '[^0-9A-Za-zА-Яа-я]', '', 'g')), f.id from public.t2_yb_haydovchi_hujjat h join f on f.id = h.foydalanuvchi_id
  union select 'mashina', upper(regexp_replace(m.davlat_raqami, '[^0-9A-Za-zА-Яа-я]', '', 'g')), f.id
    from public.t2_yb_mashina m join public.t2_yb_tashuvchi t on t.id = m.tashuvchi_id and t.tur = 'yakka' join f on f.id = t.foydalanuvchi_id)
select belgi, count(*) as akkaunt_soni, array_agg(id order by id) as akkauntlar
  from kalit where coalesce(k, '') <> '' group by belgi, k having count(*) > 1 order by belgi, akkaunt_soni desc;
rollback;
```

Migratsiyadan keyin to'liq ro'yxat: Boshqaruv → «Shubhali juftliklar» yoki `select public.t2_akkaunt_shubha_royxat_v1(<superadmin id>, 200)`.

## 4. Egasi qarori kerak

| Savol | Tavsiya |
|---|---|
| Telefon tasdig'ini yoqish (Telegram Gateway tokeni yoki bot) | Yoqish. Usiz bitta akkaunt qoidasi ishlamaydi |
| Yangi akkaunt uchun telefon majburiymi | Ha, tasdiq yoqilgandan keyin |
| Mavjud dublikatlar | Superadmin bittalab ko'radi, avtomatik birlashtirish yo'q |
| Ikkinchi akkaunt sinov bonusini olgan | «Olgan» belgisi asosiyga o'tsin, token qo'shilmasin. Hozir birlashtirish to'xtaydi |
| Ikkinchi akkauntda shaxsiy obuna yoki limit sarfi | Obuna tugagach birlashtirish. Limitlar qo'shilmasin |
| Ikkinchisining shaxsiy ish joyida token qolgan | Token o'z ish joyida qolsin, asosiy unga kiradi. Hozir to'xtaydi |
| Ikkinchisida referal yozuvi | O'ziga o'zi taklif qilmagan bo'lsa asosiyga o'tsin. Hozir to'xtaydi |
| Shaxs hujjati raqamini (pasport, JShShIR) yig'ish | Yo'q. Telefon va guvohnoma yetadi |
| Xorijiy raqam | Birinchi haqiqiy talab chiqqanda alohida ish |
| Voyaga yetmaganlar | Yosh so'ramaslik, ofertada 18+ yozish |

## 5. Tekshiruv

`supabase/tests/bitta-akkaunt-pglite.mjs`, `akkaunt-tasnif.test.ts`, `ShubhaliJuftliklar.test.tsx`, `RaqamBand.test.tsx`. Rollback: qaytarish muddati tugamagan birlashtirish bo'lsa to'xtaydi, chunki jurnal ham o'chadi.
