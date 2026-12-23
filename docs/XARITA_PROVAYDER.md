# Xarita provayderi: faktlar, qaror, sozlash

Sana: 2026-12-23. Har narx va shart yonida rasmiy sahifa havolasi turibdi; barchasi shu kuni o'qilgan. Rasmiy sahifada tasdiqlay olmaganim **tasdiqlanmagan** deb belgilangan.

Bizning holat: kirish talab qiladigan tijoriy tizim, dispetcherlik va mashina kuzatuvi, haydovchi ilovasi. Hozirgi hajm (taxmin): oyiga bir necha ming xarita ochilishi va bir necha yuz marshrut.

**Xulosa bir jumlada:** Google Maps Platform bizga shart bo'yicha ruxsat etilgan va hozirgi hajmda bepul chegaraga sig'adi, lekin u natijani (masofa, vaqt, yo'l chizig'i) saqlashga ruxsat bermaydi va to'liq yuk mashinasi marshruti yo'q.

## Solishtirish jadvali

100× hajm = oyiga 300 ming xarita ochilishi, 30 ming marshrut, 30 ming qidiruv. "Hisob" deb belgilangan summalar e'lon qilingan narxdan mening hisobim, provayder taklifi emas.

| Provayder | Bizning hajmda | 100× hajmda | Qidiruv (O'zbekiston) | Yuk mashinasi | Tirbandlik | Jonli kuzatuv | Egasi nima qiladi | Bog'lanib qolish |
|---|---|---|---|---|---|---|---|---|
| Google Maps | 0 $ (bepul chegara) | ~2 000 $/oy (hisob) | bor (geocoding) | to'liq profil yo'q | bor | taqiq topilmadi | hisob, karta, billing, 2 kalit | yuqori: natija faqat Google xaritasida, saqlanmaydi |
| Yandex | bepul tarif yopiq tizim va monitoringga **taqiq** | pullik: Router 226 200 ₽/yil dan, JS API 195 000 ₽/yil dan | bor (sifati tasdiqlanmagan) | tasdiqlanmagan | bor | faqat pullik; monitoring tarifi tasdiqlanmagan | shartnoma, rublda oldindan to'lov | o'rta–yuqori |
| 2GIS | demo kalit (cheklangan) | oyiga taxminan 56 000 + 100 000 + 100 000 ₽ toifasidagi paketlar (hisob) | Toshkent bor; Samarqand, Buxoro — matbuot xabari; Navoiy tasdiqlanmagan | bor (Truck Directions) | tasdiqlanmagan | tasdiqlanmagan | menejer orqali obuna | o'rta |
| Mapbox | 0 $ | web ~950 $/oy (hisob) + tijorat litsenziyasi | sifati tasdiqlanmagan | cheklangan | bor | avtomobil uchun yillik qo'shimcha litsenziya (narxi yo'q) | karta, litsenziya | o'rta |
| HERE | tasdiqlanmagan (~30 000 bepul) | tasdiqlanmagan | tasdiqlanmagan | bor | bor | Base Plan'da **taqiq** | shartnoma | o'rta |
| TomTom | 0 (bepul kvota) | narx tasdiqlanmagan | tasdiqlanmagan | bor (o'lcham, og'irlik) | bor | tasdiqlanmagan | hisob | o'rta |
| Stadia (OSM) | 20 $/oy (bepul tarifda tijorat taqiq) | 80 $ + ortiqchasi | OSM ma'lumoti (zaifroq) | bor (Valhalla truck) | jonli tirbandlik tasdiqlanmagan | ruxsat (obuna bilan) | hisob, karta | past |
| MapTiler (OSM) | 30 $/oy | 30 $ + har 1000 seansga 2,5 $ | tasdiqlanmagan | yo'q | yo'q | tasdiqlanmagan | hisob, karta | past |
| O'z serverimiz (Valhalla/OSRM + Nominatim) | server ijarasi (narxi tasdiqlanmagan) | o'sha server | OSM ma'lumoti | Valhalla'da bor; OSRM'da sukut bo'yicha yo'q | yo'q | ruxsat | server, texnik xizmat | yo'q |

## Google Maps Platform

Narxlar, 1000 so'rov uchun, oylik bepul chegara bilan — https://developers.google.com/maps/billing-and-pricing/pricing

| Xizmat (SKU) | Bepul/oy | Keyin |
|---|---|---|
| Dynamic Maps (saytdagi xarita) | 10 000 | 7 $ (100 minggacha), 5,6 $ (500 minggacha) |
| Maps SDK (Android) | cheksiz | 0 |
| Autocomplete so'rovlari | 10 000 | 2,83 $ (seans yopilsa seans bepul) |
| Geocoding | 10 000 | 5 $ |
| Compute Routes Essentials | 10 000 | 5 $ |
| Compute Routes Pro (tirbandlik bilan) | 5 000 | 10 $ |

Biz tirbandlik bilan so'raymiz, shuning uchun Pro toifasi qo'llanadi deb hisobladim (birinchi oyda hisobdan tekshirilsin).

- Billing hisobi va to'lov usuli majburiy: https://developers.google.com/maps/billing-and-pricing/overview , https://docs.cloud.google.com/billing/docs/how-to/create-billing-account . O'zbekistondan shaxs yoki korxona karta bilan ocha olishi **tasdiqlanmagan** (valyutalar ro'yxatida so'm yo'q: https://docs.cloud.google.com/billing/docs/resources/currency ).
- Qamrov: O'zbekistonda xarita, geocoding, tirbandlik qatlami va avtomobil yo'nalishi bor — https://developers.google.com/maps/coverage . Karyerlarga boradigan qishloq yo'llari sifati **tasdiqlanmagan** — ishga tushirgach 10–20 real reysda tekshirish kerak.
- Taqiqlangan hududlar ro'yxatida O'zbekiston yo'q: https://cloud.google.com/maps-platform/terms/maps-prohibited-territories

### Shartlar (bizga ta'siri)

https://cloud.google.com/maps-platform/terms va https://cloud.google.com/maps-platform/terms/maps-service-terms

- Yopiq (parolli), tijoriy tizim yoki mashina kuzatuvi taqiqlangan degan band **topilmadi**.
- **Natijani saqlash taqiq** (ToS 3.2.3 a, b; xizmat shartlari 6.3, 15.3, 20.3): marshrut masofasi, vaqti va chizig'ini bazaga yozib yoki keshlab bo'lmaydi. Faqat koordinata 30 kungacha, `place_id` esa muddatsiz saqlanishi mumkin. Shuning uchun so'ralgan "bir xil marshrutni keshlash" **qurilmadi**.
- Google natijasini boshqa (OSM) xaritada ko'rsatib bo'lmaydi (6.2, 15.2, 20.2). Zaxira OSM rejimida Google ma'lumoti chiqmaydi.
- Navigatorning o'rnini bosuvchi qadam-baqadam yo'l boshlash va avtomobilga o'rnatilgan tizim taqiq (3.2.3 d, f).
- Ilova foydalanish shartlari va maxfiylik siyosatida Google Maps shartlari eslatilishi kerak (3.2.2). **Bu hali qilinmagan.**

Koddagi talqin (yurist tasdiqlasin): Google qidiruvi faqat xaritani o'sha joyga suradi, nuqtani odam xaritada bosib belgilaydi va shu nuqta saqlanadi.

### Yuk mashinasi

Google'da balandlik, og'irlik, ko'prik cheklovi bo'yicha umumiy marshrut yo'q (xizmat shartlarida "Large Vehicle Routing" tilga olingan, O'zbekistonda mavjudligi **tasdiqlanmagan**). Borlari: tirbandlik, pullik yo'l / trassa / paromsiz, harakat yo'nalishi. Ekranda bu ochiq yozilgan.

## Yandex

- Bepul API faqat ochiq, hammaga bepul loyihalar uchun (4.1.1), mashina monitoringi taqiq (5.1.3), ma'lumot saqlash taqiq, kesh 30 kungacha (5.1.6): https://yandex.ru/legal/maps_api/ru/ ; yopiq va pullik tizimlar uchun tijorat litsenziyasi: https://yandex.ru/dev/commercial/doc/ru/
- Narx (rubl): https://yandex.ru/maps-api/tariffs — JS API 195 000/yil, MapKit 195 000/yil, Router 226 200/yil (bepul tarifi yo'q), Geocoder 226 200/yil, Geosuggest 208 800/yil.
- Jismoniy va yuridik shaxs, chet el rezidenti ham ulanadi; to'lov rublda, naqdsiz, oldindan: https://yandex.ru/legal/maps_api_offer/ru/ . Aloqa: paid-api-maps@yandex-team.ru.

## Boshqalar (manbalar)

- 2GIS narxlari: https://docs.2gis.com/en/platform-manager/subscription/pricing ; Toshkent: https://www.spot.uz/ru/2019/08/30/2gis/
- Mapbox: https://www.mapbox.com/pricing
- HERE: https://www.here.com/get-started/pricing , cheklov: https://www.here.com/get-started/pricing/base-plan-restrictions
- TomTom: https://docs.tomtom.com/pricing
- MapTiler: https://www.maptiler.com/cloud/pricing/
- Stadia: https://stadiamaps.com/pricing/ , https://stadiamaps.com/terms-of-service/

## Bepul "navigatorda ochish" havolalari

| Ilova | Format | Kalit/imzo | Manba |
|---|---|---|---|
| Yandex Navigator | `yandexnavi://build_route_on_map?lat_to=&lon_to=&lat_via_0=&lon_via_0=` | Tijorat uchun: qurilmada sutkada 5 ta imzosiz ochish, keyin brauzer sahifasi | https://yandex.ru/dev/yandex-apps-launch/navigator/doc/concepts/navigator-url-params.html , https://yandex.ru/dev/navigator/doc/ru/concepts/navigator-commercial-use |
| Yandex Xaritalar | `https://yandex.ru/maps/?rtext=lat,lng~lat,lng&rtt=auto` | ilovani ochishda ham 5/sutka cheklovi | https://yandex.ru/dev/yandex-apps-launch-maps/doc/ru/concepts/yandexmaps-web |
| Google Maps | `https://www.google.com/maps/dir/?api=1&destination=LAT%2CLNG&travelmode=driving&waypoints=a%7Cb` (mobil brauzerda 3 oraliqgacha) | kerak emas | https://developers.google.com/maps/documentation/urls/get-started |
| 2GIS | `dgis://2gis.ru/routeSearch/rsType/car/to/LON,LAT` | hujjatda talab yo'q | https://help.2gis.com/question/developers-launching-2gis-navigation-using-deeplink |
| Istalgan | `geo:0,0?q=lat,lng(nom)` (Android) | kerak emas | https://developer.android.com/guide/components/intents-common |

Koddagi Yandex Xaritalar havolasi `yandex.com/maps` va boshidagi `~` ("turgan joyimdan") bilan yozilgan — bu ko'rinish hujjatda **tasdiqlanmagan**. Yandex Navigator imzosi (RSA kalit) ariza bilan olinadi: https://yandex.ru/dev/navigator/doc/ru/concepts/navigator-commercial-use-signature ; narxi **tasdiqlanmagan**. Imzosiz haydovchi kuniga 5 martadan ko'p ochsa Navigator o'rniga brauzer chiqadi.

## Bugun nimadan foydalanyapmiz va xavfi

| Nima | Kodda | Holat |
|---|---|---|
| Xarita plitkalari: tile.openstreetmap.org | `frontend/src/lib/logistika/xarita.ts` | Ruxsat bor, lekin kafolatsiz; tijoriy foydalanishga kirish yopilishi mumkin — https://operations.osmfoundation.org/policies/tiles/ |
| Obyekt xaritalari `{s}.tile…` | `ObjectLocationMap.tsx`, `ObyektlarXaritasi.tsx` | Qoidaga zid edi — shu o'zgarishda tuzatildi |
| Qidiruv: ochiq Nominatim | `frontend/src/lib/yuk-tashish/geo.ts`, `frontend/src/lib/geo.ts` | **Xavf:** ilova bo'yicha sekundiga 1 so'rov va natijani keshlash talab qilinadi, bizda ikkalasi ham kafolatlanmagan — https://operations.osmfoundation.org/policies/nominatim/ |
| Marshrut: router.project-osrm.org | `frontend/functions/_shared/yuk-marshrut.ts` | **Qoidaga zid:** tijoriy foydalanish faqat ochiq (parolsiz) xizmatda — https://github.com/Project-OSRM/osrm-backend/wiki/Api-usage-policy . O'chirish: `ROUTING_URL=yoq` (masofa to'g'ri chiziqdan taxmin, "taxminiy" deb yoziladi) yoki o'z serveri manzili |

Muhim: **bazaga yoziladigan va narxga kiradigan masofa** (`masofa_km`) Google'dan olinmaydi (saqlash taqiq). U hozircha OSRM'dan keladi. Toza yechim — o'z Valhalla serveri (pastdagi bo'lim).

## Bazaga yoziladigan masofa: alohida tugma

Ekrandagi yo'l (Google, jonli, saqlanmaydi) va bazadagi `masofa_km` (narx va takliflar) ataylab ikki alohida manba. `MARSHRUT_SAQLANADIGAN`: bo'sh yoki `osrm` — hozirgi holat (`ROUTING_URL`); `valhalla` — `VALHALLA_URL` dagi server, yuk profili; boshqa har qanday qiymat (`google` ham) — tashqi so'rovsiz to'g'ri chiziq × 1,3, "taxminiy". Sinovlar: `functions/_shared/saqlanadigan-masofa.test.ts`, `src/admin/yuk-tashish/YukChaqirish.saqlash.test.tsx` (ekranda Google 999 km, saqlangan qiymat 10 km).

Rasmiy sahifalar 2026-12-23 da o'qilgan:

| Variant | Narx | Natijani saqlash | Yuk profili |
|---|---|---|---|
| Stadia Maps | Free 0 $ (tijorat taqiq), Starter 20 $, Standard 80 $, Pro 250 $/oy; marshrut 20 kredit — https://stadiamaps.com/pricing/ | Marshrut natijasini saqlashga aniq ruxsat yo'q (**tasdiqlanmagan**): serverda kesh taqiq (8.5), muddatsiz saqlash bandi (30.4) faqat geocoding haqida — https://stadiamaps.com/terms-of-service/ | bor: `truck`, og'irlik/balandlik/kenglik — https://docs.stadiamaps.com/routing/standard-routing/ |
| openrouteservice | bepul tarif; HeiGIT xodimi: tijorat foydalanishga ruxsat (2026-10-12) — https://ask.openrouteservice.org/t/free-plan-in-an-app-with-a-paid-tier-license-cc-by-sa-4-0-personal-data-and-attribution-questions/8079 . Chegaralar **tasdiqlanmagan** (https://account.heigit.org/info/plans o'qilmadi) | natija CC BY-SA 4.0 litsenziyasida (xuddi shu litsenziyada tarqatish sharti) | bepul tarifda yuk profili **tasdiqlanmagan** |
| GraphHopper | Free 0 € (faqat notijorat), Basic 69 €/oy, Standard 199 € — https://www.graphhopper.com/pricing/ | faqat mijoz tomonida vaqtinchalik kesh (5.2); bazada saqlashga aniq ruxsat yo'q — https://www.graphhopper.com/terms/ | tasdiqlanmagan |
| O'z Valhalla | server: Hetzner CX23 (2 vCPU, 4 GB) 5,99 €/oy dan, QQSsiz (sahifada vaqtincha mavjud emas deb turgan) — https://www.hetzner.com/cloud/cost-optimized | cheklovsiz (OSM atributsiyasi bilan) | bor: balandlik, kenglik, uzunlik, og'irlik, o'q yuki — https://valhalla.github.io/valhalla/api/route/api-reference/ |
| O'z OSRM | o'sha server | cheklovsiz | sukut bo'yicha yo'q |

O'zbekiston OSM ko'chirmasi 121 MB (https://download.geofabrik.de/asia/uzbekistan.html). Shu hajmga 4 GB server yetishi — mening **bahoyim**, sinalmagan.

**Tavsiya (bitta): o'z Valhalla serveri**, taxminan 6 €/oy (baho). Saqlashga ruxsati ochiq va yuk profili bor yagona variant. Server paydo bo'lguncha hozirgi OSRM qoladi.

## `ROUTING_URL=yoq` qilinsa nima bo'ladi (egasi qarori; hozir o'chirilmagan)

- Hech bir oqim to'xtamaydi va masofa raqami yo'qolmaydi: yo'l bo'yicha km o'rniga to'g'ri chiziq × 1,3 (vaqt 40 km/soat) keladi.
- "Mashina chaqirish": "(taxminiy)" belgisi, sababda "to'g'ri chiziq bo'yicha"; narx shu taxmindan hisoblanadi, ya'ni summalar o'zgaradi.
- Tahrirlash oynasi: "Taxminiy (yo'l xizmati javob bermadi)".
- Kuzatuvdagi yetib kelish vaqti "noma'lum" bo'ladi (Google jonli yo'li yoqilmagan bo'lsa).
- **Kamchilik:** taklif va yuk kartochkalaridagi "Yo'l: N km" da taxminiy belgisi yo'q.
- Ko'p bekatli reys hozir ham shu taxmindan foydalanadi.

## Nominatim: nechta so'rov

Ikki chaqiruv joyi: `lib/yuk-tashish/geo.ts` (`qidir`) va `lib/geo.ts` (`manzilQidir`). Faqat tugma bosilganda, bitta bosish — bitta so'rov; yozish paytida avtomatik so'rov yo'q. Kesh va ilova bo'yicha umumiy tezlik cheklovi yo'q; haqiqiy hajm **noma'lum** (o'lchanmaydi). Google kaliti qo'yilgach uchala qidiruv oynasi Google takliflarini ishlatadi va Nominatim chaqirilmaydi; u faqat kalitsiz yoki Google ishlamaganda zaxira bo'lib qoladi.

## Tavsiya

- **Hozir, pulsiz:** Google kalitisiz tizim OSM bilan ishlayveradi; navigator tugmalari bepul. OSRM demo va ochiq Nominatim vaqtinchalik — mijoz ko'payguncha almashtirilishi shart.
- **To'lay olganda:** (1) Google Maps — ekrandagi xarita, qidiruv, jonli yo'l (egasi qarori); (2) bazadagi masofa uchun o'z Valhalla serveri (yuqoridagi jadval).

## Koddagi yoqish tugmasi

Cloudflare Pages → loyiha → Settings → Variables and Secrets:

| Nom | Qiymat |
|---|---|
| `XARITA_PROVAYDER` | `google` (bo'sh bo'lsa OSM) |
| `GOOGLE_MAPS_BRAUZER_KALIT` | brauzer kaliti (secret) |
| `GOOGLE_MAPS_SERVER_KALIT` | server kaliti (secret) |
| `XARITA_KUNLIK_CHEGARA` | kunlik marshrut so'rovi chegarasi (sukut 150) |
| `ROUTING_URL` | o'z marshrut serveri (OSRM) yoki `yoq` |
| `MARSHRUT_SAQLANADIGAN` | bazaga yoziladigan masofa manbai: bo'sh/`osrm`, `valhalla`, `yoq` |
| `VALHALLA_URL` | o'z Valhalla serveri manzili |

Google faqat bayroq va ikkala kalit bo'lsa yoqiladi. Kalit rad etilsa yoki skript yuklanmasa ekran OSM ga qaytadi. Kunlik hisoblagich faqat marshrut so'rovlarini sanaydi (superadmin: Boshqaruv pulti → Funksiyalar va tizim) va parallel so'rovlarda kam sanashi mumkin. Xarita ochilishi va qidiruvni faqat Google Console kvotasi cheklaydi. **Kalitsiz sinovdan o'tgan; jonli Google kaliti bilan sinalmagan.**

## Egasi bajaradigan qadamlar (Google Cloud Console)

1. https://console.cloud.google.com da yangi loyiha oching.
2. Billing → to'lov hisobi va kartani ulang; shartlarni o'zingiz o'qib qabul qiling.
3. APIs & Services → Library: **Maps JavaScript API**, **Places API (New)**, **Routes API** → Enable.
4. Credentials → Create API key (brauzer): HTTP referrers = `https://qurai.uz/*`; API restrictions = Maps JavaScript API, Places API (New).
5. Yana bitta kalit (server): API restrictions = faqat Routes API.
6. Har API'da kunlik kvota qo'ying; Billing → Budgets & alerts da ogohlantirish yarating.
7. Cloudflare Pages → Settings → Variables and Secrets: `XARITA_PROVAYDER=google`, `GOOGLE_MAPS_BRAUZER_KALIT`, `GOOGLE_MAPS_SERVER_KALIT`; qayta deploy (kalitlarni chatga yubormang).
8. Foydalanish shartlari va maxfiylik sahifasiga Google Maps eslatmasini qo'shishni buyuring.

## CSP (hozir qo'shilmaydi — xavfsizlik qarori)

Saytda hozir umumiy CSP yo'q, shuning uchun hech narsa o'zgarmaydi. CSP joriy qilinsa Google uchun kerak bo'ladiganlar (https://developers.google.com/maps/documentation/javascript/content-security-policy):

```
script-src 'self' 'unsafe-inline' 'unsafe-eval' https://*.googleapis.com https://*.gstatic.com *.google.com https://*.ggpht.com *.googleusercontent.com blob:;
img-src 'self' https://*.googleapis.com https://*.gstatic.com *.google.com *.googleusercontent.com data:;
frame-src *.google.com;
connect-src 'self' https://*.googleapis.com *.google.com https://*.gstatic.com data: blob:;
font-src https://fonts.gstatic.com;
style-src 'self' 'unsafe-inline' https://fonts.googleapis.com;
worker-src blob:;
```

## Hali qilinmagan

- Joy bo'yicha "bu yo'ldan yuk mashina o'tmaydi" eslatmasi (bazaga ustun — migratsiya kerak).
- Android ilovasida ichki Google xaritasi (hozir: navigatorda ochish va veb-xarita).
- Valhalla serverini o'rnatish (kod tayyor, server yo'q; jonli serverda sinalmagan).
- Ekranlar sinov xaritasi bilan ko'rilgan; jonli Google plitkalari va kaliti bilan emas.
- Foydalanish shartlariga Google Maps eslatmasi.
