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
| Narx | `lib/yuk-birjasi/narx.ts` (t·km tavsiya), `lib/yuk-tashish/narx-p2.ts` (baza + km), qiymatlar `t2_yb_sozlama` da |
| Moslik, kuzatuv, buyurtma yordamchilari | `lib/yuk-tashish/moslik.ts`, `kuzatuv.ts`, `buyurtma.ts` |

Uchta mashina reestri bor va hali bitta emas: `t2_tr_*` (o'z parki, reys, yoqilg'i), `t2_yb_*` (birja), `t2_texnika_*` (ijara). Ko'prik: `t2_yb_mashina.tr_mashina_id` ustuni bor, lekin uni to'ldiradigan oqim yo'q.

## Buyurtmachi (prorab / ta'minotchi)

| Qadam | Bor | Yo'q |
|---|---|---|
| 1. Buyurtma ochish | Zayavka qatoridan (`TestZayavka.tsx`: nom, tonna — birlik «t» bo'lsa, zayavka id), buyurtmadan (`BuyurtmaRoyxati` «Mashina top», `BuyurtmaKabinet` → `lib/yetkazuvchi/transport-sorov.ts`: nom, tonna, olish/yetkazish manzili matni), Jarvisdan (`lib/yordamchi/yuk-slot.ts`). | Ombor hujjatidan (chiqim/ko'chirish) ochish yo'q. Hajm (m³) formada yo'q, ustun (`hajm_m3`) bor. |
| 2. Qayerdan / qayerga | Matn + Nominatim qidiruv yoki xaritada bosish. **Yangi:** havola `a_lat/a_lng/b_lat/b_lng` bersa nuqta o'zi qo'yiladi; bir marta tanlangan manzil keyingi safar nomi bo'yicha o'zi to'ladi (shu brauzer, shu kompaniya), manbasi kichik matnda («so'rovdan», «oldingi tanlovdan»). | Obyekt va yetkazuvchining **koordinatasi bazada yo'q** (`t2_obyekt.manzil` faqat matn). Shuning uchun zayavkadan ochilganda ≤3 bosish faqat koordinata ma'lum bo'lsa bo'ladi; aks holda A va B ni bir marta tanlash kerak (+2 bosish). |
| 3. Qachon | Sana; bugun/ertaga shoshilinchlik narxga ta'sir qiladi. | Soat oralig'i yo'q (faqat kun). |
| 4. Narx tasdiqdan oldin | Narx mijozda **mavjud dvigatel** bilan hisoblanadi: `t2_yb_sozlama` da `stavka_tkm` kiritilgan bo'lsa — t·km tavsiya (koeffitsiyentlar: yuk turi, bo'sh qaytish, shoshilinchlik, min tarif); bo'lmasa — taxminiy baho (`narx_baza` + km × mashina sinfi stavkasi, P2 migratsiyasidagi TAXMINIY qiymatlar). Qo'lda narx yozish mumkin. **Yangi:** «Mashina chaqirish» bosilganda tasdiq oynasi ochiladi: yuk, yo'nalish, sana, **narx va sababi** (masalan «18.4 km yo'l · 8 t yuk · bugun yuklash»); e'lon faqat «Tasdiqlash» bilan. Stavka, koeffitsiyent, formula endi ko'rsatilmaydi. | Narxni **server hisoblamaydi va qulflamaydi**: e'londagi `narx_taklif_qqs_siz` mijozdan keladi. `stavka_tkm` va `min_tarif` sukutda NULL. → egasi qarori (pastda). |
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
| Firma profili; haydovchini login bo'yicha qo'shish (firma a'zosi); qabul qilingan reysni o'z haydovchisi va mashinasiga tayinlash; firma hamma reysni ko'radi (`logistics.dispatch`). | Hamma mashinalar bir xaritada yo'q. O'z parki (`t2_tr_mashina`) birja mashinasi bilan bog'lanmagan. Yo'l varag'i, TTN chop etish yo'q. |

## Hujjatlar va avtomatik bog'lanishlar

| Kerak | Holat |
|---|---|
| Товарно-транспортная накладная (TTN) | **Yo'q.** Ma'lumot bor (yuk, tonna, A/B, tashuvchi, mashina, qabul qiluvchi, imzo, vaqtlar). |
| Путевой лист | **Yo'q** (birja reysi uchun ham, o'z parki `t2_tr_reys` uchun ham). |
| Bajarilgan xizmat akti | **Yo'q.** |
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
| 8 | Manzil har safar qayta qidirilardi | **Qisman yopildi** (havola koordinatasi + brauzer xotirasi); bazadagi koordinata — qoldi |
| 9 | Obyekt/yetkazuvchi koordinatasi bazada yo'q | Qoldi — migratsiya kerak (`t2_obyekt.lat/lng` yoki manzil jadvali) |
| 10 | Bitta haydovchiga taklif + taymer + keyingisiga o'tish | Qoldi — migratsiya + server ishi (taklif navbati jadvali, muddati o'tganda keyingisi); qaysi biri (hammaga / navbat bilan) — egasi tanlovi |
| 11 | Onlayn holat va joy eskirsa bildirishnoma ketmasin | Qoldi — triggerga `joy_vaqt` sharti (migratsiya) |
| 12 | TTN, yo'l varag'i, xizmat akti (rasmiy shakl, ruscha) | Qoldi — shablon va qaysi rasmiy shakl: egasi/huquqiy tasdiq |
| 13 | Reys narxi → obyekt xarajati | Qoldi — pul qoidasi: egasi qarori |
| 14 | Server narxni hisoblasin va qulflasin | Qoldi — tarif qoidasi: egasi qarori |
| 15 | Hajm (m³) formada; tarozi cheki dalil turi; ETA; jonli oqim | Qoldi |
| 16 | Uchta mashina reestrini bog'lash (`tr_mashina_id`) | Qoldi |

## Egasi qarori kerak

1. **Tarif:** `stavka_tkm`, `min_tarif`, `narx_baza`, km stavkalari — kim va qanday asos bilan belgilaydi; narxni server hisoblab qulflaydimi yoki tavsiya bo'lib qoladimi. Kod tarif o'ylab topmaydi.
2. **Komissiya / token:** reys uchun platforma haqi — komissiya foizi (hozir 0), har yopilgan reysga token, yoki obuna ichida.
3. **Bekor qilish:** haydovchi yo'lga chiqqach bekor qilsa yoki buyurtmachi kechikib bekor qilsa — to'lov/jarima bormi, qancha, kimga. Hozir faqat sabab va hisoblagich (`bekor_soni`).
4. **Moslash usuli:** hammaga bir vaqtda (hozirgi) yoki taksidagidek navbat bilan bittadan (taklif muddati necha soniya).
5. **Hujjat shakli:** TTN va yo'l varag'ining qaysi rasmiy shakli.
6. **Reys xarajati obyektga:** qaysi moddaga, ustamasiz/ustamali.
