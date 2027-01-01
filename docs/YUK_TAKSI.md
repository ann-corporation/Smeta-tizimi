# Yuk-taksi: logistika taksi ilovasidek, faqat yuk uchun

Egasining maqsadi: qurilish maydoni mashinani xuddi odam taksi chaqirgandek chaqiradi — **nima, qayerdan, qayerga, qachon** deydi; **tasdiqdan oldin narxni ko'radi**; yaqindagi mos haydovchi qabul qiladi; mashina qayerdaligini hamma ko'radi; reys **isbot bilan yopiladi**, pul va hujjatlar **o'zi** keladi. Bu maqsad boshqa ishlar orasida unutilmasin.

Bu hujjat koddan yozilgan (22.12.2026). «Bor» — kodda bor va qaysi fayl; «Yo'q» — kamchilik. Prodda qaysi migratsiya qo'llangani bu yerda tekshirilmagan.

## Mavjud asos (qisqa)

| Qism | Qayerda |
|---|---|
| Yuk e'loni, taklif, bron, isbot, baho, nizo, to'lov ko'zgusi | `supabase/migrations/20261201000000_t2_yuk_birjasi_v1.sql` (`t2_yb_*`) |
| Haydovchi onlayn/joy, yaqin yuklar, qadamlar, jonli joy, qat'iy narx / taklif | `20261216400000_t2_logistika_yuk_p1_v1.sql` |
| Firma parki (haydovchi qo'shish, tayinlash), iz arxivi R2 ga, bekor sabablari, yangi yuk bildirishnomasi | `20261216410000_t2_logistika_yuk_p2_v1.sql` |
| Yuk egasi ekrani «Yuk chaqirish» | `frontend/src/admin/yuk-tashish/YukChaqirish.tsx` (`/admin/yuk-chaqirish` → `/admin/yuk-birjasi?chaqirish=1`) |
| Kuzatuv kartasi | `frontend/src/admin/yuk-tashish/YukKuzatuv.tsx` |
| Haydovchi ekrani (veb) | `frontend/src/admin/yuk-tashish/HaydovchiSahifa.tsx` (`/admin/haydovchi`) |
| Android haydovchi | `android-native/.../feature/haydovchi/*` |
| Shlyuz | `functions/api/yuk-tashish.ts` (oq ro'yxat `functions/_shared/yuk-tashish.ts`), `functions/api/yuk-dalil.ts`, `functions/api/mobil/yuk-dalil.ts` |
| Narx | **Server:** `20270220150000_t2_yuk_tizim_narxi_v1.sql` (t·km, yuk turi, tarif jadvali). Server yangilanmagan bo'lsa avvalgi baho: `lib/yuk-birjasi/narx.ts`, `lib/yuk-tashish/narx-p2.ts` |
| Moslik, kuzatuv, buyurtma yordamchilari | `lib/yuk-tashish/moslik.ts`, `kuzatuv.ts`, `buyurtma.ts` |

Uchta mashina reestri bor va hali bitta emas: `t2_tr_*` (o'z parki, reys, yoqilg'i), `t2_yb_*` (birja), `t2_texnika_*` (ijara). Ko'prik: `t2_yb_mashina.tr_mashina_id` ustuni bor, lekin uni to'ldiradigan oqim yo'q.

## Jarayon boshidan oxirigacha (holat: 18.02.2027 kodi)

| # | Haqiqiy qadam | Tizimda | Bosish (kim) | Qolgan kamchilik |
|---|---|---|---|---|
| 1 | Buyurtma: nima, qayerdan, qayerga, og'irlik/hajm, mashina turi | Bor: «Yuk chaqirish», zayavka/buyurtmadan to'ladi, obyekt nuqtasi bir marta saqlanadi | 2 (buyurtmachi) | Ombor chiqim/ko'chirishdan ochish yo'q |
| 2 | Narx va takliflar | Bor: qat'iy narx yoki taklif so'rash | 1 | Narxni server qulflamaydi (egasi qarori) |
| 3 | Haydovchi tanlash / biriktirish | Bor: yaqin yuklar lentasi, navbat bilan taklif, firma tayinlashi | 1 (haydovchi), 2 (dispetcher) | Navbat sukutda o'chiq (egasi qarori). Akkauntsiz haydovchi — `20270303130000` (qo'llanmagan) |
| 4 | Yuklash | Bor: «Keldim», «Yuklandi», foto | 2-3 (haydovchi) | Tarozi cheki alohida dalil emas |
| 5 | Yo'lda | Qisman: oxirgi joy (sahifa ochiq paytda), marshrut bo'yicha ETA | 0 | Jonli GPS va fon joylashuvi yo'q (pastda) |
| 6 | Tushirish | Bor: foto, qabul qiluvchi, imzo/kod, yakuniy tasdiq | 3 (haydovchi), 1 (buyurtmachi) | — |
| 7 | Hujjatlar: TTN, yo'l varag'i, akt | Bor (ekranda), buyurtma ma'lumotidan; raqam `ЮТ-<reys>`. **Yangi:** fotolar va qadam vaqtlari kuzatuv va reys sahifasida | 1 | Yuklab olish: token kaliti va huquqiy tasdiq |
| 8 | Obyekt omboriga kirim | **Yangi:** reys kartasidan shu buyurtmaning qabul oynasi (`?qabul=`), mavjud `t2_buyurtma_qabul_v1` | 2 (ombor) | Buyurtmasiz (faqat zayavka yoki qo'lda) reys kirimga bog'lanmaydi |
| 9 | Xarajat va to'lov | **Yangi:** reys narxi obyekt xarajatiga (mavjud `t2_xarajat_kirit_v1`, МАШ, QQS siz, bir reys — bitta yozuv) | 1 (moliya) | Tashuvchi o'zi uchun mijozlar bo'yicha kelishilgan summani ko'radi (`t2_yb_haqim_v1`, qo'llanmagan); to'lov tushgani yuritilmaydi |

Reys yakuni migratsiyasi: `20270218110000_t2_yuk_reys_yakun_v1` (yozilgan, **qo'llanmagan**; qo'llanguncha yangi blok ko'rinmaydi). Taxmin: xarajat moddasi o'z parki reysidagidek МАШ, QQS siz — egasi boshqasini aytsa o'zgaradi.

**Real vaqtli GPS uchun kerak bo'ladiganlar:** Android/iOS ilovasida fon joylashuvi (ruxsat matni va do'kon tekshiruvi), joy oqimi uchun doimiy kanal (WebSocket/Durable Object) va saqlash chegarasi, pulli xarita/marshrut provayderi (tirbandlik bilan ETA) va shartnomasi, haydovchidan joylashuvga rozilik matni.

## Buyurtmachi (prorab / ta'minotchi)

| Qadam | Bor | Yo'q |
|---|---|---|
| 1. Buyurtma ochish | Zayavka qatoridan (`TestZayavka.tsx`: nom, tonna — birlik «t» bo'lsa, zayavka id), buyurtmadan (`BuyurtmaRoyxati` «Mashina top», `BuyurtmaKabinet` → `lib/yetkazuvchi/transport-sorov.ts`: nom, tonna, olish/yetkazish manzili matni), Jarvisdan (`lib/yordamchi/yuk-slot.ts`). | Ombor hujjatidan (chiqim/ko'chirish) ochish yo'q. Hajm (m³) formada yo'q, ustun (`hajm_m3`) bor. |
| 2. Qayerdan / qayerga | Matn + Nominatim qidiruv yoki xaritada bosish. **Yangi:** havola `a_lat/a_lng/b_lat/b_lng` bersa nuqta o'zi qo'yiladi; bir marta tanlangan manzil keyingi safar nomi bo'yicha o'zi to'ladi (shu brauzer, shu kompaniya), manbasi kichik matnda («so'rovdan», «oldingi tanlovdan»). | Tuzatish (23.12): `t2_obyekt.lat/lng` ustunlari bor, lekin ko'p obyektda to'ldirilmagan. Joy bir marta belgilanadi va joylar daftarida qoladi — `docs/LOGISTIKA.md` §3. |
| 3. Qachon | Sana; bugun/ertaga shoshilinchlik narxga ta'sir qiladi. | Soat oralig'i yo'q (faqat kun). |
| 4. Narx tasdiqdan oldin | Narxni **server** hisoblaydi (pastdagi «Tizim narxi»): to'lanadigan tonna × km × 1 t·km narxi. Shaklda bitta raqam va bir qatorli hisob. Tarif yo'q bo'lsa «Narx hisoblanmadi: tarif kiritilmagan». | E'lon narxini baribir odam tasdiqlaydi yoki o'zgartiradi. |
| 5. Haydovchi topish | E'londa trigger yaqin radiusdagi (sukut 150 km) eng yaqin 30 ta onlayn haydovchiga bildirishnoma (outbox `yuk.yaqin_yangi`) yuboradi. Qat'iy narxda birinchi qabul qilgan yutadi (`t2_yb_taklif_ber_v1` yuk qatorini qulflaydi); taklif rejimida auktsion. | Taksidagi kabi **bitta haydovchiga taklif + vaqt + keyingisiga o'tish** yo'q (hamma bir vaqtda ko'radi). |
| 6. Kuzatuv | `t2_yb_p2_ega_kuzat_v1`: holat, qadam, haydovchi, telefon, reyting, qabul kodi, oxirgi joy va necha soniya oldin, iz. **Yangi:** holat chizig'i (qidirilmoqda → qabul qildi → keldi → yuklandi → yo'lda → yetkazildi → yopildi), joy vaqti Toshkent soatida; joy 10 daqiqadan eski bo'lsa **nuqta ko'rsatilmaydi** — «Joy: ma'lumot yo'q · oxirgi signal HH:MM»; javob shakli tekshiriladi (buzuq javobda sahifa yiqilmaydi). | Jonli oqim yo'q (20 s so'rov). Yetib kelish vaqti (ETA) yo'q. |
| 7. Qabul | Qabul kodi buyurtmachida; haydovchi «yetkazdim» da foto + qabul qiluvchi ismi + imzo talab qilinadi. Yuk egasi tasdiqlaydi (`yb_yuk_tasdiq_v1`) yoki `tasdiq_soat` (48 soat) dan keyin avtomatik yopiladi. | Tarozi cheki alohida dalil turi emas. |
| 8. Bekor qilish | Yuk egasi: `yb_yuk_bekor_v1` (sabab bilan). | Bekor qilish to'lovi / jarima qoidasi yo'q → egasi qarori. |
| 9. Baho | Ikki tomonlama (`t2_yb_baho`), tashuvchi reytingi. | — |

## Haydovchi

| Qadam | Bor | Yo'q |
|---|---|---|
| Ro'yxatdan o'tish | Ism, telefon, davlat raqami, sig'im (yakka haydovchi kompaniyasiz). | Hujjat (guvohnoma, tex-pasport) tekshiruvi yo'q. |
| Liniyaga chiqish | `onlayn` + joy (`t2_yb_tashuvchi.joy_*`). | Onlayn holat o'z-o'zidan o'chmaydi: telefon o'chsa ham «onlayn» qoladi va bildirishnoma oladi. |
| Yuk tanlash | `t2_yb_p1_yaqin_v1`: radius, sig'im (eng katta faol mashina `yuk_t`) bo'yicha filtr, masofa bo'yicha tartib. **Yangi:** ro'yxat `lib/yuk-tashish/moslik.ts` bo'yicha tartiblanadi — sig'im mos > noma'lum, mashina turi mos > boshqa, keyin masofa (server `joydan_km`); har yukda belgi («Sig'im mos», «Mashina turi boshqa»); sig'im yetmasa «Qabul qilish» o'chiq (server ham `SIGIM_YETMAYDI` bilan rad etadi). | Server mashina turini (`mashina_sinf`) filtrlamaydi. Taklif + taymer yo'q (yuqoridagi 5-qadam). |
| Reys | Qadamlar keldi → yukladi → yo'lda → yetkazdi (har biri bitta tugma), yuklash va yetkazish fotosi, qabul qiluvchi + imzo; faol reysda har 20 s joy (ekran yoniq tutiladi), server 5 s cheklov; iz ≤120 nuqta, yetkazgach R2 ga arxiv. | Fon joylashuvi faqat sahifa ochiq paytda (PWA cheklovi). Odometr/yoqilg'i birja reysida yo'q. |
| Android | Native ish joyi, durable outbox. **Yangi:** `/api/mobil/yuk-dalil` — foto/imzo yuklash nuqtasi (qurilma tokeni, aktor prefiksi `yb/u<id>/`). | Android ilovasi hali bu nuqtani chaqirmaydi: «yetkazdim» qadami hozircha vebda. |
| Daromad | Yetkazilgan reyslar va kelishilgan narx (QQS siz). | Haydovchiga to'lov holati platformada ushlanmaydi. |

## Park egasi / dispetcher

| Bor | Yo'q |
|---|---|
| Firma profilini ochish (`/admin/yuk-birjasi?m=tashuvchi`); haydovchini ism va telefon bilan yoki login bo'yicha (firma a'zosi) qo'shish; qabul qilingan reysni o'z haydovchisi va mashinasiga tayinlash; firma hamma reysni ko'radi (`logistics.dispatch`). | Hamma mashinalar bir xaritada yo'q. O'z parki (`t2_tr_mashina`) birja mashinasi bilan bog'lanmagan. Dispetcher ekrani (`/admin/yuk-dispetcher`): kelgan buyurtma → o'z mashinasi (sig'im tekshiruvi) → qabul → haydovchi tayinlash → reys hujjatlari. |

## Hujjatlar va avtomatik bog'lanishlar

| Kerak | Holat |
|---|---|
| Товарно-транспортная накладная (TTN) | **Bor (ekranda)** — `/admin/yuk-reys`; yuklab olish token kaliti kutilmoqda. |
| Путевой лист | **Bor (ekranda)** birja reysi uchun; o'z parki `t2_tr_reys` uchun — `TexnikaHujjat`. |
| Bajarilgan xizmat akti | **Bor (ekranda)**; shuningdek заявка, договор перевозки (2/3 tomon), доверенность, сверка рейсов. |
| Reys → omborga kirim | Qisman: `buyurtma_id` bo'lsa yetkazilganda bir marta «omborga qabul qiling» so'rovi (`qabul_so_rov_vaqt`, outbox) va havola; kirimni odam mavjud `t2_buyurtma_qabul_v1` bilan qiladi. |
| Reys → obyekt xarajati | **Yo'q** birja reysi uchun (o'z parki uchun `t2_tr_xarajat_otkaz_v1` bor). |

## Platforma qanday daromad qiladi (faqat qaror uchun, qilinmagan)

`t2_yb_sozlama.komissiya_foiz` bor (sukut 0, izohda «pilotda 0; keyin 3»), lekin u faqat platforma orqali to'lov (escrow) yo'lida qo'llanadi; forma `escrow: false` yuboradi, ya'ni hozir hech narsa olinmaydi. Har reys uchun token yechish yo'q.

## Kamchiliklar (qiymat bo'yicha) — yopildi / qoldi

| # | Kamchilik | Holat |
|---|---|---|
| 1 | Narx tasdiqdan oldin ko'rinsin, e'lon bir bosishda ketmasin | **Yopildi** (tasdiq oynasi) |
| 2 | Narx formulasi foydalanuvchiga ko'rinardi (stavka × koeffitsiyent) — maxfiylik qoidasiga zid | **Yopildi** (faqat narx + sabab) |
| 3 | Kuzatuvda eskirgan joy yangi deb ko'rsatilardi | **Yopildi** (10 daqiqa chegara, nuqta yo'q) |
| 4 | Holat chizig'i yo'q edi (xom `yolda` matni) | **Yopildi** |
| 5 | Haydovchi ro'yxati faqat masofa bo'yicha; sig'im/tur ko'rinmasdi | **Yopildi** (moslik tartibi va belgilar) |
| 6 | Android «yetkazdim» qadami shlyuzda yopiq | **Server tomoni yopildi** (`/api/mobil/yuk-dalil`); Android mijozi — qoldi |
| 7 | Server javobi tekshirilmasdi (reys, yaqin, ega_kuzat) | **Yopildi** |
| 8 | Manzil har safar qayta qidirilardi | **Qisman yopildi** (havola koordinatasi + brauzer xotirasi); joylar daftari — `docs/LOGISTIKA.md` §3, migratsiya 20270219160000 kutilmoqda |
| 9 | Obyekt/yetkazuvchi koordinatasi bazada yo'q | Obyektda ustun bor (`t2_obyekt.lat/lng`), qiymati to'ldiriladi; yetkazuvchi va karyer uchun `t2_lg_joy` (20270219160000, hali qo'llanmagan) |
| 10 | Bitta haydovchiga taklif + taymer + keyingisiga o'tish | Qoldi — migratsiya + server ishi (taklif navbati jadvali, muddati o'tganda keyingisi); qaysi biri (hammaga / navbat bilan) — egasi tanlovi |
| 11 | Onlayn holat va joy eskirsa bildirishnoma ketmasin | Qoldi — triggerga `joy_vaqt` sharti (migratsiya) |
| 12 | TTN, yo'l varag'i, xizmat akti (rasmiy shakl, ruscha) | **Kodda yopildi** (pastdagi «Reys bitimi va hujjatlari»): ekranda ko'rinadi; yuklab olish — token kaliti va huquqiy tasdiq kutilmoqda |
| 13 | Reys narxi → obyekt xarajati | **Kodda yopildi** (20270218110000, qo'llanmagan): foydalanuvchi bosganda, МАШ, QQS siz |
| 14 | Server narxni hisoblasin | **Kodda yopildi** (20270220150000, qo'llanmagan): hisob yuk bilan saqlanadi; e'lon narxi qulflanmaydi — qulflash egasi qarori |
| 15 | Hajm (m³) formada; tarozi cheki dalil turi; ETA; jonli oqim | Qoldi |
| 16 | Uchta mashina reestrini bog'lash (`tr_mashina_id`) | Qoldi |

## Egasi qarori kerak

1. **Tarif:** boshlang'ich 1 t·km narxlari, eng kam reys narxi, yaxlitlash va eng kam yuklanish foizi. Jadval tayyor (kompaniya: Logistika → Tariflar; platforma: superadmin pulti → Sozlamalar), raqam kiritilmagan. Kod tarif o'ylab topmaydi.
2. **Komissiya / token:** reys uchun platforma haqi — komissiya foizi (hozir 0), har yopilgan reysga token, yoki obuna ichida.
3. **Bekor qilish:** haydovchi yo'lga chiqqach bekor qilsa yoki buyurtmachi kechikib bekor qilsa — to'lov/jarima bormi, qancha, kimga. Hozir faqat sabab va hisoblagich (`bekor_soni`).
4. **Moslash usuli:** hammaga bir vaqtda (hozirgi) yoki taksidagidek navbat bilan bittadan (taklif muddati necha soniya).
5. **Hujjat shakli:** TTN va yo'l varag'ining qaysi rasmiy shakli (hozir klassik 1-Т va 4-П tuzilishi; elektron TTN operatori orqali talab bo'lsa — alohida ish).
6. **Reys xarajati obyektga:** qaysi moddaga, ustamasiz/ustamali.
7. **Hujjat token kalitlari:** yuk tashish hujjatlari uchun yangi kalit va narx (taklif: `YUK_ZAYAVKA`, `YUK_SHARTNOMA`, `YUK_ISHONCHNOMA`, `YUK_TTN`, `YUK_PUTEVOY`, `YUK_AKT`, `YUK_SVERKA` — yoki bitta `YUK_HUJJAT`). Qaror bo'lguncha yuklab olish o'chiq (`YUK_TOKEN_KODI`, `lib/yuk-tashish/hujjat-eksport.ts`).
8. **Huquqshunos tekshiruvi:** shakllar matni, elektron qabul/qadam belgilari imzo o'rnida qabul qilinishi (hozir yozilgan: «информационный характер, юридическую силу имеет подписанный экземпляр»), uch tomonlama shartnoma bandlari (4.1, 5.1), договор-заявка bir martalik reysda shartnoma o'rnida ishlatilishi.

## Reys bitimi va hujjatlari (20270212013400)

Bitim modeli: qabul qilingan reys (`t2_yb_bron`) — bitimning o'zi. Tomonlar har safar reysdan hosil bo'ladi; qo'shimcha ma'lumot `t2_yb_reys_hujjat` da (sxema, yuk jo'natuvchi/qabul qiluvchi, ishonchnoma kerakmi), mashina markasi/tirkama `t2_yb_mashina` da, haydovchi guvohnomasi `t2_yb_haydovchi_hujjat` da — bir marta kiritiladi, keyingi reyslarga o'zi to'ladi.

| Sxema | Tomonlar | Bitim reestri |
|---|---|---|
| `ikki_haydovchi` | yuk egasi — yakka haydovchi | Yo'q (yakka haydovchi kompaniya emas, `t2_bitim_tomon` faqat kompaniya) — shartnoma qog'ozda, tizimdagi qabul/qadamlar dalil |
| `ikki_firma` | yuk egasi — logistika firmasi (firma o'z haydovchisini tayinlaydi) | Ha: `t2_yb_bitim_bogla_v1` → `t2_bitim` (turi `yuk_tashish`, manba `t2_yb_bron`), imzo — mavjud bitim «imzo» kartasi (faqat hisob orqali sanaladi) |
| `uch_firma_haydovchi` | yuk egasi — firma — haydovchi | Firma qismi reestrda; haydovchi imzosi qog'ozda |
| `uch_yetkazuvchi` | yuk egasi — yetkazuvchi (buyurtmadagi `ijrochi_kompaniya_id` yoki reysda yozilgan) — tashuvchi | Yuk egasi–tashuvchi qismi reestrda (firma bo'lsa); yetkazuvchi imzosi qog'ozda |

Hujjatlar (`lib/yuk-tashish/hujjat-eksport.ts`, reestrda `yuk_*`): Заявка на перевозку (договор-заявка), Договор перевозки (2/3 tomon), Доверенность (М-2 tuzilishi), ТТН (1-Т tuzilishi), Путевой лист (4-П tuzilishi), Акт оказанных услуг, Акт сверки рейсов (davr). Imzo/tasdiq manbai: e'lon tasdig'i, qabul, tayinlash, «Keldim»/«Yuklandi»/«Yetkazdim» qadamlari, yuklash fotosi, qabul qiluvchi ismi+imzo/kod, yuk egasining yakuniy tasdig'i; mexanizmi yo'q imzo «qog'ozda» deb ochiq yoziladi.

Ekranlar: `/admin/yuk-reys?bron=ID` (bitta reys — bitta ekran), `/admin/yuk-dispetcher` (firma: kelgan buyurtmalar → o'z mashinasi (sig'im — `moslik.ts`) → qabul; tayinlash; reyslar hujjat holati bilan). Haydovchi narxni ko'rmaydi (server `null` beradi). Bitim reestri holat funksiyasi (`_t2_bitim_holat_v1`) `t2_yb_bron` uchun tarmoqqa ega emas — bitim kartasida qadamlar bo'sh ko'rinadi (qoldi).

## Tizim narxi (20270220150000)

`narx = eng kattasi(to'lanadigan tonna × km × 1 t·km narxi, oldingi masofa pog'onasi oxiri, eng kam reys narxi) + tanlangan qo'shimchalar`, keyin yaxlitlash. Hammasi QQS siz.

| Qoida | Qanday |
|---|---|
| Yuk turi | Material nomidan serverda (`_t2_yb_yuk_sinfi`): sochma, beton, sement/qop, metall, g'isht/blok, uzun, uskuna, boshqa. Odam almashtira oladi. Xavfli va muzlatilgan yuk narxlanmaydi. |
| To'lanadigan tonna | Eng kattasi: og'irlik; hajm × 1 m³ og'irligi; mashina sig'imi × eng kam yuklanish %. Qiymat kiritilmagan bo'lsa qoida ishlamaydi. |
| Masofa | Yo'l bo'yicha bo'lmasa (to'g'ri chiziq, bir nechta bekat) — «taxminiy» deb yoziladi. To'g'ri chiziqdan qisqa masofa qabul qilinmaydi. |
| Stavka | Avval kompaniyaning oxirgi tarifi, unda shu tur bo'lmasa — platformaniki. Qoidalar (eng kam narx va h.k.) stavka olingan tarifniki. Hech qayerda yo'q — narx null va sababi. |
| Qo'shimcha | Bo'sh qaytish, yuklash-tushirish, kutish: faqat tanlansa, alohida qatorda. Yashirin koeffitsiyent yo'q. |
| Saqlash | E'londan oldin yukka kirish qiymatlari va tarif versiyasi bilan yoziladi; e'londan keyin o'zgarmaydi. Yuk ma'lumoti o'zgarsa qoralamadagi hisob bekor bo'ladi. |
| Haydovchi | «Tizim narxidan N% past / baland». Qat'iy narxli yukda yuk bilan saqlangan narxga nisbatan; u egasining o'z tarifidan bo'lsa shunday yoziladi. Narxi kelishiladigan yukda faqat platforma tarifi (egasining hisobi savdodan oldin chiqmaydi); platforma tarifi bo'sh bo'lsa belgi yo'q. |
| Asos | Tarif ekranida taklif: smetadagi t·km qatorlari medianasi, tugagan reyslar medianasi (kompaniyaniki ≥5; umumiy ≥20 reys va ≥3 kompaniya). O'zi qo'llanmaydi, «Olish» bosiladi. |

Buxgalteriya yozuvlari, token va komissiyaga ta'sir qilmaydi. Hali ulanmagan: `YukTahrir` shakli va Android'dagi alohida buyurtma ekrani.
