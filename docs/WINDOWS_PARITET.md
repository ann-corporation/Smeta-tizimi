# Windows ilovasi — sayt bilan paritet (23.12.2026)

Windows ilovasi = `android-native/desktop` (Compose Multiplatform Desktop, JBR 21). Navigatsiya sayt bilan
bitta reestrdan: `shared/src/main/resources/qobiq/qobiq-reestr.json` (`QobiqNav.hal`, platforma `WINDOWS`).
Jadvalni test o'zi tuzadi: `WindowsParitetInventarTest` → `android-native/desktop/build/windows-paritet.txt`.

## Paritet jadvali (har bir saytdagi joy → Windows'da nima)

| Qism | Jami | Nativ ekran | Ilova ichida veb | Yo'q |
|---|---|---|---|---|
| Rels bo'limlari (bosh, suhbat, asboblar, ai, kompaniya, pult, men) | 7 | 6 | 0 | 1 (`pult` — superadmin, faqat saytda, reestr bo'yicha) |
| Bosh oynasi panellari | 5 | 5 (suhbat ichi — yangi) | 0 | 0 |
| Obyekt tablari | 7 | 7 (Bitimlar — yangi) | 0 | 0 |
| Hujjat tugmalari | 6 | 4 | 2 | 0 |
| Asboblar katalogi | 37 | 24 (Qurilish maydoni — yangi, qisman) | 10 | 3 (`normativ`, `kalk`, `sxema` — reestrda «keyin», saytda ham hali yo'q) |
| Sahifa kalitlari | 18 | 14 | 4 | 0 |
| Bitim kabinetlari | 13 | 13 | 0 | 0 |
| Men qismlari | 12 | 7 (maxfiylik, token — yangi) | 5 | 0 |
| Kompaniya qismlari | 7 | 7 | 0 | 0 |
| «+» amallari | 2 | 2 (yangi obyekt, yangi suhbat — yangi) | 0 | 0 |
| **Jami** | **114** | **89** | **21** | **4** |

### 3-to'lqin (23.12)

* **Qurilish maydoni** (yangi asbob): Bugun, Brigada, Ijro — faqat o'qish. Qisman: «Bugun rejadagi» va
  «Kechikayotgan ishlar» nativda yo'q — kalendar grafik `/api/grafik` qurilma shlyuzida (`mobil/bff.ts`) yo'q va
  uning hisobi nativda qayta yozilmaydi. Texnika, Kirish nazorati, Eslatma, Hafta tablari — «Saytda ochish».
  Saytdagi `/admin/maydon` havolalari hozircha veb ochiladi: ularni nativga bog'lash uchun `design/tokens.json`
  `nav` → `obyekt` bo'limiga `maydon` («Qurilish maydoni») bandi kerak (`DesignTokensTest.navigationMatchesTokens`
  va `QobiqNavMoslikTest`); guard o'zgartirilmadi.
* **Ombor → Kirimlar**: narxli kirim ro'yxati va kirim yozish (birlik narxi yoki jami summa; hujjat raqami;
  QQS bilan / siz / noma'lum). Hujjat sanasi uchun serverda alohida ustun yo'q — izohga yoziladi.
* **Suhbat**: shaxsiy suhbatda kontaktga qo'shish / bloklash (`/api/suhbat` `kontakt`, `blok`).

### 4-to'lqin (23.12): AOSR va skaner

* **AOSR** (umumiy `ui-common`, ikkala ilovada): avtomatik qoralamalarni ko'rib tasdiqlash, halol imzo holati, boshqa
  obyektga o'tkazish va nusxa, to'liqlik sanoqlari; «Hujjat qarzi» (faqat o'qish, `GET hujjat-nazorat amal=pto-qarz`);
  «Sifat va geodeziya» (kirish nazorati: o'qish, yozish, yopish; sxema va geodeziya faqat o'qish).
* **Hujjatlar → Skaner / QR**: havola yoki hujjat kodi tekshiruvi; PDF yoki rasm fayli uchun «Nima qilamiz?».
  Rasm faylidagi QR o'qilmaydi (JVM QR kutubxonasi, `com.google.zxing:core`, qo'shilmagan).

### 2026-12-30: qolgan asboblar

* Katalogdagi 52 asbobdan 46 tasi o'z ekranida (3 tasi AI), 3 tasi saytda (smeta studiyasi, darvoza, yuk dispetcheri), 3 tasi «keyin».
* Umumiy ekranlar (`AsbobBolim.kt`): versiya, ish ajratish, chizmalar, F-3, kontragentlar, ta'minot nazorati, ko'chirish; `dala`: akt-sverka, F-2 izohlari, kassa, narx chegarasi (keng ko'rinish); «Keyingi qadam» Bosh → Bugun da.
* `SotuvBuxg.kt`: uy sotish va buxgalteriya (o'qish, CSV, chop; yozuv faqat kassa orderi).
* Ctrl+S: Svod shartnoma va DS formalari, ish ajratish (tasdiq oynasini ochadi).
* Oflayn o'qish: kabinetlar, umumiy ekranlar, AOSR, Qurilish maydoni (kunlik hisobotdan tashqari). Naryad qabuli Windows'da hali yo'q.
* Ekranlar CI'da namunaviy ma'lumot bilan chiziladi (`YangiEkranlarTest` → `desktop/build/yangi-ekranlar`); haqiqiy oynada ko'rilmagan.

### «Yo'q» 4 joy — aniq to'siq

| Joy | To'siq |
|---|---|
| `pult` | reestrda bo'limning `platforma` ro'yxatida `windows` yo'q (superadmin — faqat veb, egasi qarori kerak) |
| `normativ`, `kalk`, `sxema` | `qobiq-reestr.json` da `"keyin": true`, `"sahifalar": []` — saytda ham sahifa va endpoint yo'q; avval server/sayt qismi yozilishi kerak |

23.12 da nativga o'tdi (7 joy): suhbat ichi (xabarlar, yuborish, qayta urinish, eski xabarlar, o'qildi belgisi),
obyekt «Bitimlar» tabi, «+ Yangi obyekt» va «+ Yangi suhbat» (shaxsiy va guruh) oynalari, Men → Maxfiylik
(sozlamalar yoziladi), Men → Tokenlar (balans faqat o'qish; to'ldirish/tarix — saytdagi tugma), Asbob → Disk
(Hujjatlar markazi). Bundan tashqari F-2 reestri ustiga va Hujjatlar markaziga **Hujjatlar paketi** (ZIP/Excel,
narx serverdan) nativ qo'shildi.

Veb qolganlar va sababi:

| Joy | Nega veb |
|---|---|
| Men → kirish (xavfsizlik), imzo, xizmatlar | qurilma tokeni uchun BFF'da yozuv yo'li yo'q / imzolangan veb oqim |
| Men → pin | faqat Android qurilma qulfi |
| Men → korzinka | mobil shlyuzda o'qish yo'li yo'q |
| Asboblar: smeta-studiya, darvoza, yuk-dispetcher (qolganlari 2026-12-30 da o'z ekraniga o'tdi) | murakkab muharrir yoki ish haqi/pul hisobi — nativda qayta yozilmaydi; buxg Android nativi `:app` ichida, ko'chirish katta |
| Hujjat tugmalari / sahifa kalitlari: chizmalar, hujjat-nazorat, smeta-studio, solishtiruv | murakkab veb ekranlar |

**Oldin:** 28 ta «veb» joy ilovada ochilmasdi — «Bu bo'lim saytda ochiladi» kartasi chiqardi va tugma tashqi
brauzerni ochardi (foydalanuvchi ilovadan chiqib ketardi). **Endi:** shu 28 joy ilovaning o'zida, shu oynada,
qobiq (header, rels, qidiruv) bilan birga ochiladi; foydalanuvchi qayta kirmaydi (bir martalik bilet
`/api/mobil/web-bilet` — Android bilan bir xil mexanizm). «Saytda ochish» tugmasi ixtiyoriy qoldi.

Quruvchining kundalik ishi (vazifa tartibi bo'yicha):

| Ish | Windows'da |
|---|---|
| Qobiq: suhbatlar ro'yxati, obyekt tanlash, qidiruv (Ctrl+K) | nativ |
| Bugungi ishlar | nativ (Bosh → Bugun / Kutilmoqda) |
| Smeta ko'rish | nativ |
| Fakt kiritish | nativ (yozuv faqat onlayn; oflayn navbat bor) |
| F-2 ro'yxati va akt kartasi, hujjatlar (XLSX/PDF) | nativ; F-2 reestri + «Hujjatlar paketi» — nativ |
| Ombor qoldig'i va kirim | nativ |
| Ta'minot so'rovlari | nativ |
| Shartnomalar (svod) | nativ |
| Yordamchi (Jarvis) | nativ (AI bo'limi) |
| Suhbat ichi (chat) | nativ (Ctrl+N — yangi suhbat; Enter — yuborish, Shift+Enter — yangi qator) |
| Obyekt bitimlari | nativ (obyekt → Bitimlar tabi → bitim kabineti / suhbati) |

## Ishga tushirish va yig'ish (tekshirilgan)

```
cd android-native
$env:JAVA_HOME='C:\Program Files\Android\Android Studio\jbr'
.\gradlew :desktop:run                       # ishlaydi (demo: $env:QURAI_DEMO='1')
.\gradlew :shared:test :ui-common:desktopTest :desktop:test   # BUILD SUCCESSFUL
.\gradlew :desktop:packageMsi                 # lokal: FAIL — JBR ichida jpackage.exe yo'q
```

MSI o'rnatuvchi CI'da (`.github/workflows/windows-desktop.yml`, Temurin 17) yig'iladi. Lokal mashinada
jpackage'li JDK yo'q, shuning uchun o'rnatuvchi bu yerda tekshirilmadi.

QA uchun muhit o'zgaruvchilari: `QURAI_DEMO=1`, `QURAI_DAVOM=1` (saqlangan hisob bilan tanlov ekranisiz),
`QURAI_BOLIM`, `QURAI_START` (nativ ekran id), `QURAI_SAHIFA` (reestr sahifa kaliti), `QURAI_SUHBAT` (+`QURAI_SUHBAT_NOM`),
`QURAI_QOSH` (`obyekt`/`chat`), `QURAI_MEN` (Men qismi), `QURAI_OBYEKT_TAB` (birinchi obyekt shu tabda).

## Windows xususiyatlari

| Talab | Holat |
|---|---|
| Ikonka va nom | bor edi: `qurai.ico`, nom «QURAI», menyu guruhi, `upgradeUuid` |
| Oyna o'lchami va joyi eslab qolinadi | yangi: `%APPDATA%\QURAI\window.txt` (ekrandan tashqarida bo'lsa markazga) |
| Oflayn: bo'sh ekran o'rniga xabar | ichki veb: «Internet yo'q» + «Qayta urinish»; nativ ekranlar avvaldan keshdan |
| Eksport qilingan hujjatni yuklab ochish | nativ: `Documents\QURAI` ga saqlab ochadi; ichki vebdagi blob/yuklab olish ham shu papkaga (25 MB chegara) |
| Yangilanish tekshiruvi | yangi: ochiq `/desktop-release.json` (sayt allaqachon e'lon qiladi) → «Yangi versiya» qatori, yuklab olish brauzerda |
| Tray ikonka + bildirishnoma | yangi (`WinBildirish`, yangi kutubxonasiz): ikonkada o'qilmaganlar soni (rels nishoni bilan bir xil), yangi «Sizdan kutilmoqda» kartasi Windows bildirishnomasini chiqaradi (WS push `kutilmoqda` signali → qayta o'qish); menyu: Ochish / Sizdan kutilmoqda / Chiqish |

## Ichki veb qanday ishlaydi

* JavaFX 21 WebView (`org.openjfx`, Maven Central) Compose `SwingPanel` ichida.
* Har sahifa bir martalik bilet bilan ochiladi; seans cookie'lari faqat xotirada, chiqishda tozalanadi;
  har seans uchun alohida `userDataDirectory` (ishga tushishda eski papkalar o'chiriladi).
* Navigatsiya qoidalari Android bilan bitta: `QobiqVeb.navAmal` — o'z hosti ilovada, tashqi havola brauzerda,
  qolgani rad. `alert/confirm` faqat o'z sahifasi uchun.
* Ish joyi (kompaniya) almashtirilsa sahifa shu kompaniya bilan qayta ochiladi.
* Server funksiyalari, BFF, pul hisobi o'zgarmadi; ilova serverdan kelganini ko'rsatadi.

## Hali yo'q / tekshirilmagan

* 4-to'lqin ekranlari (AOSR hayot yo'li, hujjat qarzi, sifat va geodeziya, Skaner / QR) ko'z bilan ko'rilmadi.
* 3-to'lqin ekranlari (Qurilish maydoni, Ombor → Kirimlar, suhbatdagi kontakt/blok) ko'z bilan ko'rilmadi:
  faqat kompilyatsiya va testlar. Haqiqiy hisobda o'qish/yozish sinalmadi.

* MSI o'rnatuvchi lokal yig'ilmadi (jpackage yo'q) — CI natijasi kerak.
* JavaFX WebKit sayt SPA'sining barcha sahifalarida tekshirilmadi (qolgan 21 veb joy).
* Yangi nativ ekranlardan suhbat, bitimlar tabi, «+» oynalari, maxfiylik va token demo rejimda ko'z bilan ko'rildi
  (faqat keng oyna, tun mavzusi). Hujjatlar paketi, Disk tabi, tray ikonka va tor oyna ko'z bilan ko'rilmadi; haqiqiy hisobda yozuv (xabar yuborish, obyekt yaratish, maxfiylik saqlash) sinalmadi.
* Ichki veb seansi tugashi: endi sahifaning o'z `/api/` so'roviga 401 kelsa (fetch/XHR kuzatuvi `SESSIYA_JS`
  → `QuraiBridge.s401`) jim qayta bilet olinadi, foydalanuvchi turgan sahifa qayta ochiladi, 20 s da ko'pi
  bilan bir marta (`VebMantiq.qaytaKirish`, test bor). Haqiqiy tugagan seansda ko'z bilan ko'rilmadi.
* Header menyulari veb panel ustida: `compose.layers.type=WINDOW` (Compose Desktop o'z bayrog'i) — popup va
  dialoglar alohida oynada chiziladi (`OynaQatlam`, test bor). Haqiqiy veb sahifa ustida ko'z bilan ko'rilmadi.
* Tray bildirishnomasi haqiqiy server push'i bilan sinalmadi (demo bildirishnoma chiqarmaydi).
* Ichki vebdagi yozuv amallari (forma yuborish) sinalmadi — prod'ga yozmaslik uchun.
