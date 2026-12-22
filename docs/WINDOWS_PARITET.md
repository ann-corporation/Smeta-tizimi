# Windows ilovasi — sayt bilan paritet (22.12.2026)

Windows ilovasi = `android-native/desktop` (Compose Multiplatform Desktop, JBR 21). Navigatsiya sayt bilan
bitta reestrdan: `shared/src/main/resources/qobiq/qobiq-reestr.json` (`QobiqNav.hal`, platforma `WINDOWS`).
Jadvalni test o'zi tuzadi: `WindowsParitetInventarTest` → `android-native/desktop/build/windows-paritet.txt`.

## Paritet jadvali (har bir saytdagi joy → Windows'da nima)

| Qism | Jami | Nativ ekran | Ilova ichida veb (yangi) | Yo'q |
|---|---|---|---|---|
| Rels bo'limlari (bosh, suhbat, asboblar, ai, kompaniya, pult, men) | 7 | 6 | 0 | 1 (`pult` — superadmin, faqat saytda, reestr bo'yicha) |
| Bosh oynasi panellari | 5 | 4 | 1 | 0 |
| Obyekt tablari | 7 | 6 | 1 | 0 |
| Hujjat tugmalari | 6 | 4 | 2 | 0 |
| Asboblar katalogi | 36 | 22 | 11 | 3 (`normativ`, `kalk`, `sxema` — reestrda «keyin», saytda ham hali yo'q) |
| Sahifa kalitlari | 18 | 14 | 4 | 0 |
| Bitim kabinetlari | 13 | 13 | 0 | 0 |
| Men qismlari | 12 | 5 | 7 | 0 |
| Kompaniya qismlari | 7 | 7 | 0 | 0 |
| «+» amallari | 2 | 0 | 2 | 0 |
| **Jami** | **113** | **81** | **28** | **4** |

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
| F-2 ro'yxati va akt kartasi, hujjatlar (XLSX/PDF) | nativ; F-2 reestri (barcha obyektlar) — ilova ichida veb |
| Ombor qoldig'i va kirim | nativ |
| Ta'minot so'rovlari | nativ |
| Shartnomalar (svod) | nativ |
| Yordamchi (Jarvis) | nativ (AI bo'limi) |
| Suhbat ichi (chat) | ilova ichida veb |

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
`QURAI_BOLIM`, `QURAI_START` (nativ ekran id), `QURAI_SAHIFA` (reestr sahifa kaliti).

## Windows xususiyatlari

| Talab | Holat |
|---|---|
| Ikonka va nom | bor edi: `qurai.ico`, nom «QURAI», menyu guruhi, `upgradeUuid` |
| Oyna o'lchami va joyi eslab qolinadi | yangi: `%APPDATA%\QURAI\window.txt` (ekrandan tashqarida bo'lsa markazga) |
| Oflayn: bo'sh ekran o'rniga xabar | ichki veb: «Internet yo'q» + «Qayta urinish»; nativ ekranlar avvaldan keshdan |
| Eksport qilingan hujjatni yuklab ochish | nativ: `Documents\QURAI` ga saqlab ochadi; ichki vebdagi blob/yuklab olish ham shu papkaga (25 MB chegara) |
| Yangilanish tekshiruvi | yangi: ochiq `/desktop-release.json` (sayt allaqachon e'lon qiladi) → «Yangi versiya» qatori, yuklab olish brauzerda |

## Ichki veb qanday ishlaydi

* JavaFX 21 WebView (`org.openjfx`, Maven Central) Compose `SwingPanel` ichida.
* Har sahifa bir martalik bilet bilan ochiladi; seans cookie'lari faqat xotirada, chiqishda tozalanadi;
  har seans uchun alohida `userDataDirectory` (ishga tushishda eski papkalar o'chiriladi).
* Navigatsiya qoidalari Android bilan bitta: `QobiqVeb.navAmal` — o'z hosti ilovada, tashqi havola brauzerda,
  qolgani rad. `alert/confirm` faqat o'z sahifasi uchun.
* Ish joyi (kompaniya) almashtirilsa sahifa shu kompaniya bilan qayta ochiladi.
* Server funksiyalari, BFF, pul hisobi o'zgarmadi; ilova serverdan kelganini ko'rsatadi.

## Hali yo'q / tekshirilmagan

* MSI o'rnatuvchi lokal yig'ilmadi (jpackage yo'q) — CI natijasi kerak.
* JavaFX WebKit sayt SPA'sining barcha sahifalarida tekshirilmadi: Solishtiruv va F-2 reestri haqiqiy seansda
  ochildi; suhbat ichi, Men qismlari, «+» oynalari ko'z bilan ko'rilmadi.
* Ichki veb sub-so'rovlarning 401 holatini ko'rmaydi (Android jim qayta bilet oladi); seans tugasa
  «Yangilash» tugmasi yangi bilet oladi.
* Og'ir (heavyweight) veb panel header'dagi ochiluvchi menyularni (qidiruv natijasi, ish joyi ro'yxati)
  tagida qoldirishi mumkin — sinalmadi.
* Ichki vebdagi yozuv amallari (forma yuborish) sinalmadi — prod'ga yozmaslik uchun.
