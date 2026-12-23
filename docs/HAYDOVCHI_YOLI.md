# Haydovchi yo'li: ilovani yukladim — qanday yuk olaman?

Egasining savoli (23.12.2026): «Masalan haydovchiman va yuk olmoqchiman. Dasturni yuklab, qanday qilib yuk olaman?»

Hujjat koddan yozilgan. Dalil — `fayl:qator`. «Tekshirilmagan» deganimiz haqiqiy telefonda yoki jonli bazada sinalmagan. Migratsiya `20270220110000_t2_haydovchi_yuk_topish_v1` hali **qo'llanmagan**: qo'llanmaguncha yuk egasining nomi, takliflarga javob va ikki tomonlama baho ko'rinmaydi, qolgani ishlayveradi.

Qisqartmalar: `yt/` = `frontend/src/admin/yuk-tashish/`, `and/` = `android-native/app/src/main/java/uz/anncorp/smeta/feature/`.

## Xulosa

**Oldin:** begona haydovchi yuk ololmasdi. Saytda haydovchi uchun havola yo'q edi, ilovada esa «Kompaniya oching yoki taklif kodini kiriting» ekranida to'xtardi. O'tib ketsa ham, sig'imsiz mashina bilan birinchi yukda «Mashina va sig'imni kiriting» xatosiga urilardi va uni tuzatadigan joy yo'q edi.

**Endi (veb):** havola → hisob → mashina (3 tanlov) → yuklar xaritasi → «Olaman» → reys qadamlari → foto bilan yetkazish → ikki tomon baholaydi.

## Qadamma-qadam

| # | Qadam | Oldin | Endi | Dalil |
|---|---|---|---|---|
| 1 | qurai.uz da haydovchi o'z yo'lini topadi | yo'q: `/yuk` sahifasi bor edi, unga havola yo'q | ishlaydi | `components/public-entry/PublicEntry.tsx:147`, `App.tsx:214`, `yt/YukOchiq.tsx:14` |
| 2 | Ilova (Android) yangi hisobga nima ko'rsatadi | yo'q: faqat kompaniya ochish yoki kod | ishlaydi (kodda): «Haydovchiman: yuk topish» tugmasi veb sahifani ilova ichida ochadi. Telefonda tekshirilmagan | `and/onboarding/OnboardingScreen.kt:88`, `and/home/HomeScreen.kt:131`, `:368` |
| 3 | Hisob ochish | chala: smeta va F-2 haqidagi matn, kirish shakli pastda | ishlaydi: shakl darhol ochiladi, matn haydovchiga mos. Email kodi yoki Google | `kirish/KirishSahifa.tsx:34`, `:162` |
| 4 | Telefon raqami bilan hisob ochish | yo'q: telefon+parol faqat taklif kodi bilan | yo'q — egasi qarori (1-savol) | `kirish/KirishSahifa.tsx` |
| 5 | Haydovchi bo'lish | chala: sig'im majburiy emas edi, keyin boshi berk ko'cha | ishlaydi: tur va tonna bosib tanlanadi, qo'lda faqat davlat raqami. Ism va telefon hisobdan olinadi | `yt/HaydovchiRoyxat.tsx` |
| 6 | Mashinani keyin tuzatish yoki qo'shish | yo'q | ishlaydi | `yt/HaydovchiRoyxat.tsx` |
| 7 | Ochiq yuklarni ko'rish | chala: joylashuvsiz «yuk yo'q» deb chiqardi | ishlaydi: xarita birinchi; joy nomi, viloyat yoki «hozir turgan joyim»; 150 / 500 km / butun O'zbekiston | `yt/YukTopish.tsx:33`, `yt/QidiruvJoyi.tsx` |
| 8 | Yuk kimniki ekanini bilish | yo'q | ishlaydi (migratsiyadan keyin): kompaniya nomi, tekshirilganmi, bahosi, tugagan reyslari | `yt/YukTopish.tsx:179`, migratsiya `:117` |
| 9 | Qat'iy narxli yukni olish | ishlaydi | ishlaydi: bitta tugma «Olaman» | `20270212013300…sql:208` |
| 10 | Narx taklif qilish va javobni ko'rish | chala: yuborilardi, javobi hech qayerda ko'rinmasdi | ishlaydi (migratsiyadan keyin): holati, qarshi narx, «Roziman, olaman», qaytarib olish | `yt/Takliflarim.tsx`, migratsiya `:144`, `:167` |
| 11 | Reys: keldim → yukladim → yo'lga chiqdim → yetkazdim | ishlaydi | ishlaydi: bitta katta tugma, navigator, qo'ng'iroq | `yt/HaydovchiSahifa.tsx` |
| 12 | Yetkazish isboti | ishlaydi: foto, qabul qiluvchi, imzo yoki kod | ishlaydi | `20261216410000…sql:127`, `:198` |
| 13 | Pul olish | chala: hech narsa aytilmasdi | ishlaydi: ekran ochiq aytadi — pulni yuk egasidan olasiz, QURAI ushlamaydi va kafolat bermaydi | `yt/HaydovchiSahifa.tsx`, `yt/YukTopish.tsx:167` |
| 14 | Telefonda ilova ichida joylashuv | yo'q: ilova ichidagi sahifa joylashuv so'rovini rad etardi | ishlaydi (kodda): faqat o'z saytimizga, telefon ruxsati bilan. Telefonda tekshirilmagan | `and/web/VebSahifa.kt:370` |

## Uber/Yandex darajasi

Faqat ma'lum foydalanish usuli solishtirildi; nom, rasm va matn olinmagan.

### Haydovchi

| Usul | Bizda | Izoh |
|---|---|---|
| Telefon bilan bir necha daqiqada kirish | chala | Email kodi yoki Google bor, telefon yo'q (1-savol) |
| Bitta «Liniyadaman» tugmasi | bor | `yt/HaydovchiSahifa.tsx` |
| Xarita birinchi | bor | `yt/YukTopish.tsx` |
| Buyurtma butun ekranli karta bo'lib keladi: qayerdan → qayerga, masofa, vaqt, yuk, narx, taymer | chala | Sahifa ochiq paytda (`yt/YukTopish.tsx:119`, `yt/TaklifOynasi.tsx`). Ekran o'chiq bo'lsa push kerak (8-savol) |
| Bitta «keyingi qadam», navigator, qo'ng'iroq | bor | Ilova ichidagi suhbat yo'q |
| Bugun va shu hafta topgani | bor | Kelishilgan narx yig'indisi, `yt/HaydovchiSahifa.tsx` |
| Baho va tarix | bor | «Mening bahom», tugagan reyslar |
| Rad etilganda sababi | bor | `api/t2-yuk-tashish.ts`, `YT_XATO` |

### Yuk egasi

| Usul | Bizda | Izoh |
|---|---|---|
| Qayerdan va qayerga: nom, xarita, saqlangan joylar | bor | `yt/YukChaqirish.tsx` |
| Yuk va mashina turini rasm bilan tanlash | bor | `yt/RasmTanlov.tsx`, `yt/MashinaRasm.tsx`; haydovchining mashina tanlovida ham |
| Buyurtmadan oldin narx | bor | Tizim o'zi hisoblaydi (t·km, yuk turi), `yt/TizimNarxi.tsx`; tarif kiritilmagan bo'lsa shuni aytadi (7-savol) |
| «Mashina qidirilmoqda» holati | bor | Kuzatuv kartasi, holat qatori |
| Haydovchi kartasi: ism, raqam, baho | bor | `yt/YukKuzatuv.tsx` |
| Jonli yo'l va yetib kelish vaqti | chala | Haydovchining sahifasi ochiq paytdagina (9-savol) |
| Reys havolasini ulashish | yo'q | 10-savol |
| Sababi bilan bekor qilish, yetkazish fotosi | bor | |
| Haydovchini baholash | bor | `yt/YukKuzatuv.tsx` |
| Bir bosishda takrorlash | bor | «Takrorlash» shaklni to'ldiradi, narx yana tasdiqlanadi, `yt/YukChaqirish.tsx` |

### Logist

| Usul | Bizda | Izoh |
|---|---|---|
| Hamma reys bitta xaritada, kechikkani birinchi | bor | `frontend/src/admin/logistika/LogistDoska.tsx` (bu ishdan oldin bor edi) |

### Holat qatori (posilka kuzatgandek)

Qabul qilindi → Mashina topildi → Yuklanmoqda → Yo'lda → Yetkazildi: bor, haydovchiga ham, yuk egasiga ham bir xil (`yt/HolatQatori.tsx`, `lib/yuk-tashish/holat-qatori.ts`).
Vaqti bor qadamlar: mashina topildi, yuklanmoqda, yo'lda, yetkazildi. «Qabul qilindi» vaqti yuk egasida e'lon vaqtidan olinadi (`elon_vaqt`, `yt/YukKuzatuv.tsx`). Haydovchida bo'sh: uning javoblarida (`t2_yb_p4_yakun_v1`, `t2_yb_p2_reys_v1`) bu vaqt yo'q, qo'shish uchun migratsiya kerak. «Yo'lda» vaqti sifatida yuk ortilgan vaqt olinadi.
Har o'zgarishda ichki bildirishnoma yozuvi bor (`yuk.bron`, `yuk.yolda`, `yuk.yetkazildi`…). Uning telefonga push bo'lib yetib borishi tekshirilmagan.

## Tor rol qobig'i (veb)

Bitta dastur, lekin bitta tor ishi bor odam faqat o'z ishini ko'radi. Kod: `frontend/src/qobiq/tor/`.

| Kim | Nima ko'radi |
|---|---|
| Faqat haydovchi: tashuvchi profili bor, kompaniyada a'zo emas, shaxsiy ish joyi bo'sh | Yuklar · Reys · Daromad · Men. Tepada ismi va bahosi. Kompaniya tanlagich, qurilish bo'limlari va yordamchi yo'q |
| Hali ro'yxatdan o'tmagan, «Haydovchi bo'lish»da | O'sha toza ekran, tabsiz; «Haydovchi emasman» — chiqish yo'li |
| Kompaniya a'zosi, obyekti bor odam, superadmin | Oddiy ko'rinish. Logistika → Reyslarim ichida «Haydovchi rejimi» tugmasi; qaytish — Men → «Oddiy ko'rinishga o'tish» |

- Begona manzil: «Bu sahifa sizga tegishli emas» va «Yuklarga qaytish». `/admin`, `/q` va Logistika havolasi Yuklarga olib boradi.
- Qobiq faqat yashiradi, ruxsatni o'zgartirmaydi: har so'rovni server avvalgidek tekshiradi.
- Aniqlab bo'lmasa (server xatosi) oddiy ko'rinish ochiladi. Oldin haydovchi deb aniqlangan qurilmada haydovchi ko'rinishi qoladi.
- Haydovchi keyin qurilish bilan ham ishlamoqchi bo'lsa: Men → «Qurilish bilan ham ishlayman» — kompaniya ochish sahifasi. Busiz u berk ko'chada qolardi.
- Android ichida ochilgan sahifada veb qobiq chizilmaydi, u yerda ilovaning o'z qobig'i bor.

**Android bilan bir xil:** rol kodi, nomi, tablar va tartibi (`TorRol.kt`). **Farqi:** Androidda kompaniyadagi yagona roli «haydovchi» bo'lgan a'zo ham tor qobiqqa tushadi. Vebda kompaniya a'zosi oddiy ko'rinishda qoladi — topshiriq shunday, mavjud `logistika-rollar.test.tsx` ham shuni talab qiladi. Qaysi biri to'g'ri — egasi hal qiladi.

**Boshqa tor rol qo'shish (qurilmagan):**
1. `torRol.ts` dagi `TOR_ROLLAR`ga ta'rif: rol, nomi, tablar (har biriga yo'l), ochiq yo'llar. Androidda ham xuddi shunday.
2. Tab ekranlari — oddiy qobiqda bor sahifalar yoki yangisi.
3. `TorDarvoza.tsx` hozir bitta ta'rif bilan ishlaydi (`TOR_HAYDOVCHI`, profil so'rovi). Qorovul va ishchi kompaniya a'zosi, shuning uchun ularda ta'rif joriy kompaniyadagi rol bo'yicha tanlanadi — tanlash shu faylda qo'shiladi.
4. Qorovul va ishchi rollari hamda ularning ekranlari #1225 bilan tizimda bor (`admin/darvoza/`, `api/t2-ish-joyi.ts`). Ular hozir oddiy qobiqda ochiladi; tor qobiqqa o'tkazish uchun faqat 1- va 3-qadam qoladi.

## Baholash qoidalari

Hammasini server majburlaydi (migratsiya `:31`–`:113`), sinovi `supabase/tests/haydovchi-yuk-topish-pglite.mjs`.

1. Faqat shu reysning ikki tomoni baholaydi, har biri bir marta.
2. Faqat yetkazilgan reys. Bekor qilingan reysda bekor qilgan tomon baho bermaydi, ikkinchisi beradi.
3. Muddat — 14 kun. O'zgartirish — 1 soat ichida va baho hali ochilmagan bo'lsa.
4. Ikkalasi baholagach yoki 14 kundan keyin ochiladi (bekor qilingan reysda — 1 soatdan keyin). Ungacha qarshi tomon ko'rmaydi.
5. 1–3 yulduzga sabab majburiy.
6. Ko'rinishi: «4,8 · 37 reys»; bahosi yo'q odam — «yangi».
7. Baholangan odam sabablarni faqat jamlangan holda, kamida 3 ta ochilgan bahodan keyin ko'radi. Kim yozgani aytilmaydi. Ikki kishilik reysda taxmin qilish mumkinligini butunlay yo'qotib bo'lmaydi.
8. O'z kompaniyasi yoki o'zini baholab bo'lmaydi.
9. Moderator soxta bahoni sababi bilan bekor qiladi: Boshqaruv paneli → Shubhali. Baho o'chmaydi, kim va nega bekor qilgani saqlanadi.
10. Baho odamning hisobiga bog'langan (`kimga_id`), shuning uchun hisoblar birlashtirilsa ko'chirsa bo'ladi. Baholarda summa va kompaniya ichki ma'lumoti yo'q.

Tuzatilgan sizish: eski `t2_yb_ol_v1` qarshi tomonning yulduzi va izohini darrov ko'rsatardi, hodisalar jurnalida ham baho turardi.

## Egasi hal qiladi

Kodda taxmin qilinmagan. Tavsiya — hozirgi holatga eng yaqin variant.

| # | Savol | Tavsiya |
|---|---|---|
| 1 | Telefon yoki Telegram orqali, emailsiz hisob ochilsinmi? | Telegram: SMS puli yo'q |
| 2 | Komissiya olinadimi, kimdan? | Hozircha 0 |
| 3 | Haydovchi token to'laydimi? | Yo'q; to'lov bo'lsa yuk egasidan |
| 4 | Haydovchi hujjati (guvohnoma, texpasport) tekshirilsinmi? | Kirishda so'ralmasin; katta yuk uchun keyin «tekshirilgan» belgisi |
| 5 | Kech bekor qilganga jarima bormi? | Jarima yo'q, soni hisobda ko'rinadi |
| 6 | «Olaman» bosilganda qanday shart va rozilik matni qabul qilinadi? | Yurist matni kerak; hozir ekranda faqat qoidalar tushuntirilgan |
| 7 | Boshlang'ich tarif (1 t·km) qancha? | Kiritilguncha narxni haydovchi taklif qiladi |
| 8 | Ekran o'chiq paytda yangi yuk haqida push yuborilsinmi? | Ha, faqat «Liniyadaman» yoqilganda |
| 9 | Fonda jonli joylashuv yig'ilsinmi? | Faqat faol reys paytida, alohida rozilik bilan |
| 10 | Reysni begona odam ko'radigan havola bo'lsinmi? | Ha, muddatli, telefon va narxsiz |
| 11 | Pulli xarita (tirbandlik bilan vaqt) olinsinmi? | Hozircha yo'q; vaqt taxminiy deb yozilgan |
| 12 | Past baho nimaga ta'sir qilsin? | Avtomatik bloklash yo'q; 20 reysdan keyin 4,0 dan past bo'lsa moderatorga chiqsin, ro'yxatda tartib keyin |

## Tekshirilmagan

- Haqiqiy telefonda to'liq yo'l: hisob → ilova ichidagi sahifa → joylashuv ruxsati.
- Jonli bazada qaysi migratsiyalar turgani va ochiq yuklar soni. Yuk bo'lmasa haydovchi bo'sh ro'yxat ko'radi, unga keyingi qadam aytiladi.
- Bildirishnomalarning telefonga yetib borishi.
- Ilovaning o'z haydovchi ekrani (boshqa ishda qurilmoqda): reysi yo'q haydovchiga u yerda ham «Yuk topish» tugmasi kerak.
