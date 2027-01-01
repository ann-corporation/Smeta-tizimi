# Logistika — alohida bo'lim: tadqiqot va dizayn

Sana: 23.12.2026. Barcha tashqi manbalar shu kuni o'qilgan. Kod holati: `docs/YUK_TAKSI.md` (oldingi bosqich) ustiga quriladi, parallel oqim yo'q.

Egasining bahosi: Yandex Taxi darajasidan uzoq; xarita, marshrut, har rol uchun muhit yo'q; joy kenglik/uzunlik bilan so'raladi; bo'lim Ta'minot ichida yashiringan. Baho to'g'ri. Quyida nima uchun shunday bo'lgani va nima qilingani.

## 0. Xarita nega ko'rinmagan

Xarita kodda bor edi, lekin uch qavat ichkarida: Ta'minot › Yuk birjasi › «Yuk chaqirish» tugmasi. Yuk e'lon qilish formasida («Yangi yuk») esa xarita umuman yo'q edi — kenglik/uzunlik yozish so'ralardi. Logist uchun hamma reys turgan xarita ham yo'q edi.

Texnik xavf (23.12.2026, ikki so'rov bilan tekshirildi): OpenStreetMap so'rov qaysi saytdan kelganini (`Referer`) bilmasa, har plitka o'rniga «403 Access blocked» rasmini beradi va javob kodi 200 bo'lgani uchun xato ko'rinmaydi. Saytda umumiy `Referrer-Policy` cheklovi yo'q (`_headers` dagi `no-referrer` faqat `/bitim-eshik/*` uchun), demak oddiy brauzerda bu holat kutilmaydi. Ilova ichidagi veb-oynada (WebView) tekshirilmagan. Himoya: sahifa bitta plitka bilan o'zini sinaydi, bloklangan bo'lsa buzilgan xarita o'rniga joy nomlari va «Navigatorda ochish» ko'rsatiladi. Kelajakda butun saytga `no-referrer` qo'yilsa — OSM xaritasi o'chadi.
## 1. To'liq sikl: har rol nima ko'radi

Belgilar: **bor** — oldin ham ishlardi; **yo'q edi** — endi qurildi; **bema'ni edi** — bor edi, lekin odam ishlata olmasdi; **qolgan** — qurilmagan.

### Buyurtmachi (prorab, ta'minotchi)
| Qadam | Ko'radi | Holat |
|---|---|---|
| Nima tashiladi | nom, tonna yoki m³; zayavka/buyurtmadan o'zi to'ladi | bor |
| Qayerdan | ro'yxat: yaqinda ishlatilgan, omborlar, yetkazuvchilar, karyerlar | bema'ni edi (`41.3111, 69.2797` yozish so'ralardi) |
| Qayerga | obyektlar loyiha › shartnoma › obyekt bo'yicha; obyektning nuqtasi o'zi keladi | bema'ni edi; obyekt nuqtasi bazada bor edi (`t2_obyekt.lat/lng`), lekin ishlatilmasdi |
| Bir nechta joyga tushirish | «Yana tushirish joyi», surib tartiblash, «Qulay tartib» | yo'q edi |
| Qachongacha | sana va soat | yarmi bor edi (faqat sana) |
| Narx va tasdiq | narx, sababi, tasdiq | bor (o'zgarmadi) |
| Kuzatish | qadamlar, oxirgi ma'lum joy, eskirgan bo'lsa aytiladi | bor |

### Logist / dispetcher
| Qadam | Ko'radi | Holat |
|---|---|---|
| Umumiy ahvol | bir gap: «3 ta reys kechikyapti» | yo'q edi |
| Hamma buyurtma | xaritada va loyiha › shartnoma › obyekt bo'yicha | yo'q edi (tekis jadval) |
| Bo'sh mashina | o'z parki: bo'sh / reysda / ta'mirda | yo'q edi |
| Haydovchi topish | takliflar, tanlash | bor |
| Marshrutni o'zgartirish | tushirish tartibi reys paytida ham o'zgaradi (joylar to'plami kelishuvdan keyin o'zgarmaydi — narx shunga kelishilgan) | yo'q edi |
| O'z mashinasini o'z yukiga biriktirish | — | **qolgan**: o'z parki (`t2_tr_reys`) va birja (`t2_yb_*`) alohida; birlashtirish pul qoidasiga tegadi |

### Haydovchi (telefon)
| Qadam | Ko'radi | Holat |
|---|---|---|
| Keyingi ish | bitta karta: qayerga, nima, bitta katta tugma | yarmi bor edi |
| Yo'l | «Navigatorda ochish» — radar, belgi, post, tirbandlik navigatorda | yo'q edi |
| Keldim | tugma; joylashuvga ruxsat bo'lsa server joygacha masofani yozadi | tugma bor edi, dalil yo'q edi |
| Yukladim / tushirdim | foto, qabul qiluvchi, imzo | bor; bir nechta bekat — yo'q edi |
| Hujjatlar | TTN, akt | bor (`/admin/yuk-reys`) |

### Tashuvchi (tashqi firma)
Kelgan buyurtmalar, o'z mashinasi va haydovchisini biriktirish, hujjatlar — **bor** edi, lekin uni topib bo'lmasdi. Endi o'z muhiti bor.

| Qadam | Ko'radi | Holat |
|---|---|---|
| Firma ochish | «Tashuvchi» tabida: nom kompaniyadan, birinchi mashina | bor (oldin firma profilini ochadigan ekran yo'q edi) |
| Haydovchi | ism va telefon; login ixtiyoriy. Son hamma joyda bitta ta'rifdan (`firmaHaydovchilari`) | bor |
| Akkauntsiz haydovchini reysga tayinlash, qadamni uning nomidan belgilash (kim belgilagani yoziladi) | reys qatorida «Qadamni belgilash» | yozilgan, `20270303130000` **qo'llanmagan** — qo'llanguncha sababi ko'rsatiladi |
| Haydovchi va pul | firma reysida narxni firma dispetcheri ko'radi, haydovchi yo'l va reys sonini (server narxni bermaydi, `pul_korinadi`). Yakka tashuvchi o'z narxini ko'radi. Haydovchi firma transportidagi o'z ishlarini o'qiydi, tannarx va reys puli unga yuborilmaydi | yozilgan; reys kartasi `20270303130000` bilan |
| Menga kim qancha to'laydi | mijoz bo'yicha kelishilgan summa (QQS siz, QQS alohida) | o'sha migratsiyada. To'lov tushgani tizimda saqlanmaydi — ekran shuni ochiq aytadi |
| Bepul savollar | faol reys, bo'sh mashina, hujjat muddati | bor (modelsiz) |

Qolgan: tashuvchi mashinalarini jonli xaritada ko'rish; o'zining yakka profili bor yoki bir nechta firmada dispetcher bo'lgan odamga firma avtomatik tanlanmaydi.

### Ombor / qabul
Yetkazilgach «qabul qiling» so'rovi, qabul qilingan miqdor, TTN — **bor**. Yangi: har bekatda tushirilgan miqdor alohida yoziladi, farq ko'rinadi. Qolgan: bekat bo'yicha kirim hujjatini avtomatik yaratish.

### Mexanik: shina hisobi
«Texnika» → «Shinalar» (`/admin/erp?modul=shina`, migratsiya `20270304110200`, qo'llanmagan). Mashina bitta: umumiy park `t2_tr_mashina`.
- Har shinaga karta: o'lcham, marka, seriya, qaysi mashinaning qaysi joyida, qachondan, necha km yurdi. Bitta joyda bitta shina.
- Ombordan chiqqan shina mavjud chiqim qatoriga bog'lanadi, ikkinchi hisob yo'q; miqdordan ortiq bog'lanmaydi. Ta'mirga ketgan ehtiyot qism chiqimi (TO va ta'mir bo'limi) shina bo'lmaydi.
- Yurgan km davrlar farqidan; bitta davrning km i yozilmagan bo'lsa jami noma'lum. Me'yorni odam yozadi, tizim taklif qilmaydi.
- Xato yozuv sabab bilan ortga qaytadi. Pul ko'rsatilmaydi. Yozish `machinery.write`, o'qish `machinery.read` yoki `logistics.read`.

### Buxgalter
Reys narxini obyekt xarajatiga yozish **tayyor, lekin yoqilmagan**: `20270218110000` migratsiyasi va egasining qarori kutilmoqda. Bu ishda pul qoidasiga tegilmadi.

## 2. Xaritalar: nima mumkin, nima mumkin emas

### Yandex Maps API — bepul shart QURAI ga to'g'ri kelmaydi
Manba: [foydalanish shartlari](https://yandex.ru/legal/maps_api/ru/) (hujjat sanasi 01.09.2026), [bepul shartlar izohi](https://yandex.ru/dev/commercial/doc/ru/), [Routing sahifasi](https://yandex.ru/routing/mapsapi/javascript).

- 4.1.1-band: bepul faqat cheklanmagan doiraga ochiq va bepul sayt/ilovada. QURAI — login bilan kiriladigan pullik tizim, demak **bepul JS API, Geocoder, Geosuggest, MapKit ishlatib bo'lmaydi**.
- 5.1.3-band: transportni real vaqtda kuzatish va dispetcherlik tizimi qurish bepul versiyada taqiqlangan — aynan bizning ish.
- 5.1.6-band: ma'lumotni saqlash taqiqlangan, faqat 30 kungacha vaqtinchalik kesh. Ya'ni Yandex Geocoder topgan koordinatani manzillar daftariga yozib bo'lmaydi.
- Majburiy: logotip, mualliflik yozuvi, «Открыть в Картах» tugmasi, shartlar havolasi.

Narxlar ([tariflar](https://yandex.ru/maps-api/tariffs)):

| Xizmat | Bepul chegara (shart bajarilsa) | Pulli |
|---|---|---|
| JS API | 500 so'rov/kun | litsenziya 195 000 ₽/yil, oshsa 390 ₽ / 500 |
| Geocoder | 1 000/kun | 226 200 ₽/yil, oshsa 390 ₽ / 1 000 |
| Geosuggest | 1 000/kun | 208 800 ₽/yil, oshsa 360 ₽ / 10 000 |
| Router, Distance Matrix | bepul daraja ko'rsatilmagan | 226 200 ₽/yil (har biri) |
| MapKit (telefon) | 1 000 foydalanuvchi/kun | 195 000 ₽/yil |
| [Tiles API](https://yandex.ru/maps-api/docs/tiles-api/request.html) | 30 so'rov/soniya | shartlarda yopiq tizimda ham mumkin deyilgan (6.5.1); shart xat orqali kelishiladi |

Aniq emas: 2 000 ₽/oylik «reklamasiz» tarif yopiq tizimni qoplaydimi — sahifada yozilmagan, Yandex'dan yozma so'rash kerak.

### Yandex Navigator / Xaritalar havolasi — hozir ishlaydigan yo'l
- [Navigator URL](https://yandex.ru/dev/yandex-apps-launch/navigator/doc/concepts/navigator-url-params.html): `yandexnavi://build_route_on_map?lat_to&lon_to`, oraliq bekatlar `lat_via_0`, `lon_via_0`…
- [Cheklov](https://yandex.ru/dev/yandex-apps-launch/navigator/doc/concepts/navigator-commercial-use-docpage/): imzosiz havola bitta telefonda **24 soatda 5 marta**; keyin ilova o'rniga brauzer sahifasi ochiladi. [Imzo](https://yandex.ru/dev/navigator/doc/ru/concepts/navigator-commercial-use-signature) uchun Yandex'dan kalit olinadi; narxi sahifada yozilmagan.
- [Navigator litsenziyasi](https://yandex.ru/legal/navigator_mobile_agreement/en/): tijorat maqsadida ishlatish yozma ruxsat talab qiladi, ma'lumot shaxsiy foydalanish uchun. Bu haydovchining o'z ilovasiga tegishli; yurist bilan aniqlashtirish kerak.
- [Yandex Xaritalar havolasi](https://yandex.ru/dev/yandex-apps-launch-maps/doc/ru/concepts/yandexmaps-web): `rtext=lat,lng~lat,lng&rtt=auto`, kalit kerak emas. Hujjatda ikki nuqta ko'rsatilgan; ko'p nuqta hujjatda tasdiqlanmagan.

**Radar, belgi, post, tirbandlik** — faqat navigator ilovasining o'zida. Ularni QURAI ichiga olib kirish uchun ochiq API topilmadi. Shuning uchun haydovchi navigatorni bitta tugma bilan ochadi.

### 2GIS
[Narxlar](https://docs.2gis.com/en/platform-manager/subscription/pricing): Tiles 100 000 ta/oy — 8 000 ₽ (yillik 86 400 ₽), Geocoder 10 000/oy — 4 700 ₽, Routing 10 000/oy — 6 700 ₽. Bepul faqat bir martalik demo kalit. O'zbekiston qamrovi va mualliflik/kesh shartlari bu sahifada yo'q.

### OpenStreetMap — hozirgi nol xarajatli qatlam
- [Plitka siyosati](https://operations.osmfoundation.org/policies/tiles/): tijorat taqiqlanmagan, lekin kafolat yo'q, istalgan payt uzilishi mumkin; mualliflik ko'rinib turishi, to'g'ri Referer shart (0-bo'lim); ommaviy yuklab olish taqiqlangan.
- [Nominatim](https://operations.osmfoundation.org/policies/nominatim/): soniyasiga 1 so'rov, yozayotganda avtomatik taklif taqiqlangan. Bizda faqat tugma bosilganda.
- [OSRM demo](https://github.com/Project-OSRM/osrm-backend/wiki/Api-usage-policy): tijorat mahsulot faqat ochiq va pullik devorsiz bo'lsa ishlata oladi. **Mavjud `/api/yuk-marshrut` sukut bo'yicha shu serverga boradi — bu shartga to'g'ri kelmaydi.** Yechim: o'z OSRM serveri (`ROUTING_URL`). Bu ishda ko'p bekatli marshrut unga so'rov yubormaydi: masofa «taxminiy» deb ko'rsatiladi. So'rov endi o'zini tanitadi (`User-Agent: QURAI/1.0`), 429/5xx/kutish tugaganda bir marta qayta urinadi va javobni 30 kun keshlaydi (`_shared/yuk-marshrut.ts`) — bu yukni kamaytiradi, lekin litsenziya masalasini yechmaydi.

### Xulosa
| | Hozir, 0 so'm | Keyin, pulga |
|---|---|---|
| Xarita | OSM plitkasi | Yandex Tiles/JS yoki 2GIS — batafsilroq uylar, o'zbekcha nomlar |
| Yo'l ko'rsatish | Yandex Navigator havolasi | Navigator kaliti — kunlik 5 ta cheklov yo'qoladi |
| Manzil qidirish | o'z daftarimiz + Nominatim (tugma) | Geosuggest — yozayotganda taklif |
| Masofa, vaqt | taxminiy yoki OSRM | Yandex Router — tirbandlik bilan vaqt, yuk mashinasi yo'li |

Hammasi bitta interfeys orqasida: `frontend/src/lib/logistika/xarita.ts` (`XaritaProvayder`). `VITE_XARITA=osm|yandex|yoq`; Yandex faqat `VITE_YANDEX_XARITA_KALIT` berilsa. Kalit yo'q — xarita o'rnida joy nomlari va navigator tugmasi.

## 3. Tuzilma

Logistika — qobiqda o'z bo'limi (`/q/logistika`), eski menyuda o'z guruhi. Ta'minotda faqat «Yuk buyurtma qilish» havolasi qoladi. Eski manzillar (`/admin/yuk-birjasi`, `?id=`, `?chaqirish=1`, `?yangi=1`, `/admin/yuk-chaqirish`, `/admin/haydovchi`, `/admin/yuk-dispetcher`) ishlayveradi.

| Muhit | Kimga | Birinchi ko'rinadigan narsa | Bosish |
|---|---|---|---|
| Doska | logist, rahbar | kechikayotganlar soni, xarita, loyiha › shartnoma › obyekt | yukni ochish 1 |
| Yuk buyurtma | prorab, ta'minotchi | nima, qayerdan, qayerga, qachon | zayavkadan ochilsa 2 (chaqirish, tasdiq) |
| Haydovchi | haydovchi | keyingi ish va bitta tugma | navigator 1, qadam 1 |
| Tashuvchi | logistika firmasi | kelgan buyurtmalar, o'z mashinasi | qabul 2 |
| Joylar | hammaga (yozish — ta'minot huquqi) | manzillar daftari | joy qo'shish 3 |

Qaysi muhit birinchi ochilishi rolga bog'liq (`useLogistikaRoli`): yetkazuvchi — Jo'natmalarim; parkida mashina bor tashuvchi firma (yoki faqat dispetcherlik huquqi) — Tashuvchi; ta'minot huquqi bor — Doska; yo'q — Haydovchi. Oxirgi tanlov har rol uchun alohida eslanadi. Kompaniya profilida «tashuvchi» mavqesi yo'q: rol noma'lum bo'lsa taxmin qilinmaydi, bir bosishlik taklif chiqadi.

**Joylar qoidasi.** Joy nom bilan yashaydi. Koordinata saqlanadi, lekin ko'rsatilmaydi va hech qachon so'ralmaydi. Joy to'rt yo'l bilan beriladi: daftardan, «Hozir turgan joyim», xaritadan, nom bo'yicha qidiruv. Obyekt, ombor va yetkazuvchi daftarda o'zi paydo bo'ladi; nuqtasi bir marta belgilangach qayta so'ralmaydi.

**Kechikish qoidasi.** Yetkazilmagan va muddati o'tgan reys kechikkan. Muddat — `kerak_vaqt`; u yo'q bo'lsa `sana_gacha` kunining oxiri; ikkalasi ham yo'q bo'lsa «muddat noma'lum» (kechikkan deb sanalmaydi).

**Shlyuzlar.** Joylar daftari, doska, bekat tuzish va muddat obyektga bog'langan, shuning uchun `/api/logistika` orqali: ta'minot huquqi middleware'da ham, bazada ham tekshiriladi. Kompaniyasiz haydovchiga ochiq `/api/yuk-tashish` da faqat haydovchi chaqiradiganlari bor: bekatlarni ko'rish, tartib, belgi va qadam joylashuvi.

**Hujjat izi.** Joy, bekatlar tartibi, bekatga kelish va tushirish, qadamdagi joylashuv — har biri kim va qachon bilan yoziladi (`t2_yb_hodisa` va o'z jadvallari).

## 4. Fon joylashuvi (jonli kuzatuv) — faqat dizayn, qurilmagan

Hozir joy faqat haydovchi rozilik bergach, reys faol va sahifa ochiq paytda yuboriladi. Telefon ekrani o'chsa — to'xtaydi. Yandex'dagidek jonli kuzatuv uchun:

1. **Rozilik matni** (yurist tasdig'i bilan): nima yig'iladi, faqat reys davomida, kim ko'radi, qancha saqlanadi, qanday o'chiriladi. Rozilik har haydovchi uchun sana bilan saqlanadi, istalgan payt qaytarib olinadi.
2. **Android ilovasi**: `foreground service` turi `location`, doimiy ko'rinib turadigan bildirishnoma, reys tugashi bilan o'chadi. `ACCESS_BACKGROUND_LOCATION` so'ralmasligi afzal (Play tekshiruvi og'ir).
3. **Yuborish**: 15–30 soniyada bir yoki 200 m siljiganda; tarmoq yo'q — telefonda navbat; paketlab yuborish.
4. **Server**: Postgres'ga har nuqta yozilmaydi (disk yuki allaqachon chegarada). Oxirgi joy — Durable Object xotirasida, iz — R2 da reys tugagach. Bu pulli infratuzilma.
5. **Saqlash**: oxirgi joy reys tugaguncha, iz 90 kun, keyin faqat masofa va davomiylik.
6. **Xarita**: jonli kuzatuv uchun Yandex'da tijorat tarifi shart (5.1.3).

## 5. Egasi qilishi kerak

1. Yandex Navigator kaliti: Yandex kabinetida ro'yxatdan o'tib kalit so'rash; tijorat ishlatish uchun yozma ruxsat so'rash.
2. Yandex Maps tijorat taklifi: `paid-api-maps@yandex-team.ru` ga yozib yopiq B2B tizim, dispetcherlik, koordinatani saqlash va O'zbekiston yuridik shaxsi uchun narx so'rash.
3. O'z OSRM serveri uchun qaror (kichik VPS) yoki masofa «taxminiy» bo'lib qolishi.
4. `20270219160000` migratsiyasini qo'llashga ruxsat; `20270218110000` bo'yicha kutilayotgan qaror.
5. Fon joylashuvi uchun rozilik matni va byudjet.

Bu ishda hech qayerda ro'yxatdan o'tilmadi, kalit olinmadi, shart qabul qilinmadi.
