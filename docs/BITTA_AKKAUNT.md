# Bir odam — bitta akkaunt

Holat: 2026-12-23, migratsiya `20270220120000_t2_bitta_akkaunt_v1` (hali prodga qo'llanmagan). Fayl yo'llari `supabase/migrations/` ga nisbatan.

**Xulosa.** Bitta telefon bilan ikkita akkaunt ochib bo'lmaydi, lekin telefonsiz (faqat email yoki Google bilan) istagancha ochsa bo'ladi. Shuning uchun haqiqiy langar — tasdiqlangan telefon, u esa hozir majburiy emas. Bu ish raqam to'qnashuvini to'g'ri yopadi, shubhali juftliklarni superadminga ko'rsatadi va xatosiz birlashtirish beradi. Hech kim avtomatik bloklanmaydi.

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
| Birlashtirishda asosiy akkauntning roli qoladi | Birlashtirish orqali huquq oshmasin | Kerak bo'lsa rolni kompaniya rahbari o'zgartiradi |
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

Faqat superadmin. Avval sinov: server hammasini bajarib, darhol qaytaradi va nima ko'chishini aytadi. Tasdiqlangach bajariladi, har qator jurnalga eski va yangi qiymati bilan yoziladi.

- **Ko'chadi:** a'zoliklar, baholar, haydovchi profili, mashina, reyslar, bozor e'lonlari, vazifalar, kadr bog'i, ruxsatlar, shaxsiy obuna va limit sarfi, bonus olingani belgisi, kirish usullari.
- **Hisobdan chiqadi:** ikki akkaunt bir-biriga qo'ygan baho (jurnalda qoladi).
- **O'zgarmaydi:** imzolar, hujjat va audit mualliflari, kompaniya token puli.
- **Ikkinchi akkaunt:** o'chirilmaydi, `birlashtirildi` holatiga o'tadi. Uning usuli bilan kirgan odam asosiysiga tushadi.
- **Qaytarish:** 30 kun ichida (`qaytarish_kun`). Birlashtirishdan keyin o'zgargan qatorga tegilmaydi, soni aytiladi.

Odamning o'zi ham birlashtira oladi: Akkaunt → Kirish usullari (`t2_hisob_birlashtir_v2`, isbot bilan). **Kamchilik:** o'sha yo'l baho va haydovchi profilini ko'chirmaydi va jurnalsiz. Uni shu yangi yadroga o'tkazish keyingi qadam.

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
| Shaxs hujjati raqamini (pasport, JShShIR) yig'ish | Yo'q. Telefon va guvohnoma yetadi |
| Xorijiy raqam | Birinchi haqiqiy talab chiqqanda alohida ish |
| Voyaga yetmaganlar | Yosh so'ramaslik, ofertada 18+ yozish |

## 5. Tekshiruv

`supabase/tests/bitta-akkaunt-pglite.mjs`, `ShubhaliJuftliklar.test.tsx`, `RaqamBand.test.tsx`. Rollback: qaytarish muddati tugamagan birlashtirish bo'lsa to'xtaydi, chunki jurnal ham o'chadi.
