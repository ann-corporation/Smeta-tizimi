# Platforma pariteti: sayt ↔ Android ↔ Windows

Sana: 2026-12-03 (`origin/main` c3f5fb259). Hamroh ADR: `ADR_WINDOWS_ILOVA_ROLLARI.md` (Taklif — egasi tasdiqlaydi).
«Windows» = Compose Desktop (`android-native/desktop`). Windows'da hozir veb-konteyner yo'q; Tauri onlayn qobig'i (`frontend/src-tauri`) butun saytni ochadi, lekin mahsulot ilovasi emas.
Belgilar: **native** = o'z ekrani bor; **WebView** = ilova ichidagi xavfsiz veb konteyner (Android: `feature/web/*`, bilet `/api/mobil/web-bilet`); **yo'q** = ilovadan ochilmaydi.
Dalil = repodagi yo'l. Kodni ishga tushirib sinash o'tkazilmadi (faqat statik o'qish); «qisman» — ekran bor, lekin saytdagi hamma amal emas.

## 1. Matritsa

| Funksiya | Sayt (dalil) | Android | Windows |
|---|---|---|---|
| Smeta daraxti (o'qish, qidiruv, qator fakti) | `/admin/holat` (`lib/reestr/sahifa.ts:100`) | **native** — `feature/smeta/SmetaBrowseScreen.kt`, `core/data/SmetaTree.kt`, Room `smeta_node` (ROADMAP «done P5») | **native** — `desktop/Modules.kt:117 SmetaScreen`, `desktop/ObjectsTree.kt`, `shared/core/data/ObjectTree.kt` |
| Smeta tahrir / import / narxlash | `/admin/smeta-studio`, `smeta-narxlash` (`api/smeta-studio.ts`, `smeta-yukla.ts`) | WebView (ROADMAP #6 «web-only on purpose»; `NATIVE_YOL` da yo'q) | **yo'q** |
| Fakt kiritish / jurnal | `/admin/fakt` (`sahifa.ts:109`) | **native** — `feature/work/FaktScreen.kt`, `shared/core/fakt/*` + `*ParityTest` | **native** — `desktop/FaktJurnal.kt`, `FaktTenglash.kt` («Fakt = F2»), `shared/core/fakt/*` |
| F-2 ro'yxati / reestr | `/admin/f2`, `/admin/f2-reestr` (`sahifa.ts:114,116`) | **native** — `feature/f2/F2ListScreen.kt`, `F2RegistryScreen.kt` | **native** — `desktop/Modules.kt:191 F2Screen` (+ `Approve.kt` holat o'tishlari) |
| F-2 qoralama (tahrir, preview, taklif) | `/admin/f2-tayyorlash` (`sahifa.ts:113`) | **native** — `feature/f2/F2DraftScreen.kt`, `shared/feature/f2draft/F2Draft.kt` | **native** — `desktop/F2Tayyorlash.kt:56`, `shared/feature/f2*/F2Draft.kt` |
| Nakopitelniy / slichitelniy | `/admin/nakopitelniy` (`sahifa.ts:117`) | **native** (hujjat serverda yasaladi) — `feature/nakop/NakopScreen.kt`, `core/data/Nakop.kt`. Qator darajasidagi jadval yo'q (ROADMAP P8: `/api/hujjat-nazorat` BFF'da yo'q) | **native** (xuddi shu cheklov) — `desktop/Modules.kt:285 NakopScreen`, `shared/core/data/DocGen.kt` |
| AOSR / ijro hujjatlari | `/admin/aosr` (`sahifa.ts:132`) | qisman — umumiy modul lentasi `feature/modul/ModuleScreen.kt` (`Modules.kt:60 aosr → NativeTarget.AOSR`, `shared/core/data/ModuleFeed.kt`); yaratish/imzo yo'q (ROADMAP #8) | **yo'q** (kodda `aosr` yo'q); umumiy hujjat ro'yxati: `desktop/Hujjatlar.kt`, `Modules.kt:532 DocsScreen` |
| Hujjatlar / paket / Disk / foto-dalil | `/admin/hujjat-*`, `foto` | **native** — `feature/docs/*`, `feature/hujjat/PaketScreen.kt`, `feature/disk/*`, `feature/photo/*` | **native** — `desktop/Hujjatlar.kt`, `Modules.kt:415 DiskScreen`, `FotoDalil.kt`, `Upload.kt` |
| Ombor | `/admin/ombor` | **native** — `feature/ombor/*` (qoldiq, tarix, skaner, ovoz, outbox) | **native** — `desktop/Ombor.kt` (buyruq, qoldiq, hisobot, obyektlar); skaner yo'q |
| M-29 | `/admin/m29` (`sahifa.ts:112`) | **native** — `feature/m29/M29Screen.kt`, `M29Contract.kt` | **yo'q** (`desktop/` da m29 yo'q; faqat `DemoApi`/`CoreTypes` tur) |
| Rahbar panel / qarzdorlar | `/admin/dashboard`, `/admin/qarzdorlik` | **native** — `feature/rahbar/RahbarScreen.kt`, `feature/qarzdor/QarzdorScreen.kt`, `core/data/Rahbar.kt` | qisman — `desktop/Modules.kt:356 MoneyScreen` (`PackStrip` summa paketlari); qarzdor drill-down alohida ekran sifatida topilmadi (`shared/core/data/Qarzdor.kt` bor, UI yo'q) |
| Narx katalogi (resurs narxi) | `/admin/narxlar`, `/admin/narx-dalil` | modul lentasi `NativeTarget.NARX` (`MainActivity.kt:231`); WebView | **native** — `desktop/Modules.kt:323 NarxScreen` (faqat o'qish) |
| **Narx dinamikasi** | sayt tomoni hali `main` da yo'q (`frontend/src/lib/narx-dinamika/**`, `api/narx-dinamika*` boshqa agentda ishlanmoqda) | **yo'q** | **yo'q** |
| Bildirishnomalar | `hujjat-aylanish?bolim=bildirishnomalar` | **native** — `feature/today/NotificationsScreen.kt` (to'liq ro'yxat), `shared/core/data/Approvals.kt:230,240` | **native** — `desktop/Modules.kt:566 NotifScreen`, `Today.kt` |
| Tasdiq navbati (approvals) | `/admin/hujjat-aylanish` | **native** — `feature/approval/*` | **native** — `desktop/Approve.kt` |
| Texnadzor qabuli | `/api/tomon` | **native** — `feature/nazorat/NazoratScreen.kt` | **yo'q** |
| Oflayn | onlayn (PWA kesh yo'q deb qabul qilindi — TEKSHIRILMAGAN) | **native**: Room + SQLCipher, FTS, WorkManager outbox (`core/db/*`, `core/data/Outbox.kt`, `PhotoQueue.kt`, `feature/ombor/OmborOutbox.kt`) | qisman: o'qish keshi `EncryptedCache` (`desktop/Services.kt:27`, `Main.kt:57` oflayn kirish), `JarvisOutbox`; **yozuv navbati yo'q** — oflayn yozish xato qaytaradi (`FaktJurnal.kt:266 Tx.offlineWrite`) |
| Jarvis (AI) | `AiChat` | **native** — `feature/jarvis/*` | **native** — `desktop/Shell.kt:237 JarvisPanel`, `JarvisJournal.kt`, `Voice.kt` |
| Sozlama / profil / qulf | `/profil` | **native** — `feature/settings/*`, `feature/lock/*` | qisman — `desktop/Modules.kt:605 SettingsScreen` (profil tahriri); biometrik qulf/PIN yo'q (`shared/core/security/*` mantiq tayyor) |
| Avto-yangilash | — | APK yuklash `core/data/AppUpdate.kt` + `UpdateBanner.kt` (`SELF_UPDATE`; Play'da o'chiq) | **yo'q** |

## 2. BFF (`frontend/functions/api/**`) da native uchun yetishmaydigan endpointlar

Manba: `frontend/functions/api/mobil/bff.ts` `MOBIL_PATH` (29 yo'l: sessiya, ish-joyi, modullarim, company, sb, sb-yoz, obyekt-paket, obyekt-tugun-summa, hujjat-aylanish, foto-dalil, profil, kirish-taklif, ai-savol, agent-ish, qulf, hujjat-royxat, hujjat-ol, hujjat-maydoni(+ol), hujjat-buyruq, hujjat-yarat, tomon, telegram, ombor-buyruq, ombor-ovoz, f2-buyruq, hujjat-paket, tekshiruv, yuk-tashish). Android ham, Windows ham aynan shu darvoza orqali ishlaydi (`shared/.../ApiClient.kt:141`). `/api/sb` ichidagi RPC ruxsat ro'yxati (`sb.ts`, `sb.ilova-darvoza.test.ts`) bu hujjatda **inventarizatsiya qilinmadi**.

| Yetishmaydi (fayl mavjud, BFF'da yo'q) | Kimga kerak | Dalil |
|---|---|---|
| `api/hujjat-nazorat.ts` | qator darajasidagi nakopitelniy jadvali | `ROADMAP.md` P8 «Still open» |
| `api/narx-dinamika*` (hali main'da yo'q) | Narx dinamikasi ekrani | sayt tomoni boshqa agentda |
| `api/topshiriq.ts`, `api/laboratoriya.ts`, `api/hujjat-nazorat.ts` | AOSR yaratish/laboratoriya/imzo oqimi | `ROADMAP.md` #8; fayllar `functions/api/` da |
| `api/smeta-studio.ts`, `smeta-yukla.ts`, `loyiha-smeta.ts`, `f2-moslash.ts` | smeta tahrir/import/loyiha↔smeta | `ROADMAP.md` #6 |
| `api/normativ-qidir.ts`, `norm-katalog.ts`, `narx-katalog.ts` | normativ/narx qidiruvi to'liq (hozir faqat `sb` RPC orqali bo'lsa) | bff.ts da yo'q; `sb` orqali qamrovi tekshirilmagan |
| `api/object-financials.ts`, `boss-dashboard.ts`, `boss-documents.ts` | rahbar panelini saytdagidek to'liq qilish (hozir `rahbar_panel_v1` `/api/sb` orqali) | bff.ts da yo'q |
| `api/grafik.ts`, `transport.ts` | grafik / transport paneli | bff.ts da yo'q |
| `api/profil` qurilmalar ro'yxati amali | «boshqa sessiyalar» haqiqiy ro'yxati | `ROADMAP.md` P10 |
| Windows uchun alohida origin | admin ro'yxatida Windows'ni Androiddan ajratish | `ApiClient.kt:27` yagona `ANDROID_ORIGIN` (TEKSHIRILMAGAN) |

Qoida: yangi endpoint `MOBIL_PATH` + `amalRuxsat` darvozasiga qo'shiladi (`bff.ts:112`), `mobil-bff.test.ts` kengaytiriladi; ruxsatni server hosil qiladi, qurilma emas.

## 3. Windows bo'shliqlari (ustuvorlik)

| P | Bo'shliq | Nima kerak |
|---|---|---|
| P0 | M-29 | `feature/m29/M29Contract.kt` ni `:shared` ga ko'chirib, `desktop` ekrani (KMP_SHARED_REJA §3) |
| P0 | Oflayn yozuv navbati (fakt, ombor) | `core/data/Outbox.kt` mantig'ini JVM'ga (fayl asosli); hozir yozish oflaynda rad |
| P1 | AOSR (ro'yxat → yaratish) | modul lentasi + BFF `topshiriq`/`hujjat-nazorat` |
| P1 | Texnadzor qabuli | `feature/nazorat` kontrakti → shared, `/api/tomon` allaqachon BFF'da |
| P1 | Qarzdorlar + to'liq rahbar panel | `shared/core/data/Qarzdor.kt` tayyor, UI kerak |
| P2 | Avto-yangilash, imzo, qulf | `RELIZ_KANALLAR_WINDOWS_ANDROID.md` |
| P2 | Narx dinamikasi | avval sayt + BFF, keyin ikkala ilova |
| P3 | Smeta tahrir | ikkala ilovada ham web-only qoladi (offlayn nizo qoidalari yo'q) |

## 4. Bitta ekotizim: bosqichlar (2026-12-13, ILOVA-QOBIQ-REESTR-20261213)

Holat: ranglar, o'lchamlar, shrift va holat yorliqlari allaqachon bitta manbada (`design/tokens.json` -> sayt CSS/TS + `ui-common` `DesignTokens.kt`); ikkala ilova `QuraiTheme` va `QNav` ni ulashadi, qo'lda yozilgan rang deyarli yo'q. Asosiy farq endi **qobiq**: sayt 08.12 dan yangi Telegramsimon qobiqqa (`/q/*`, `frontend/src/qobiq/qobiq-reestr.json`: Bosh + Asboblar, obyekt tablari) o'tmoqda, Windows va Android esa eski 7 bo'limli menyuda (`QNav`).

| Bosqich | Nima | Holat |
|---|---|---|
| E1 | `qobiq-reestr.json` ning aynan nusxasi `:shared` resursida (`frontend/scripts/qobiq-reestr-ilova.mjs`, sayt testi `src/lib/ilova/qobiq-reestr-ilova.test.ts` eskirganini rad etadi) + Kotlin modeli `core/qobiq/QobiqReestr.kt` (sahifa kaliti -> QNav id, yo'q bo'lsa «vebda ochish») + testlar | shu PR |
| E2 | `ui-common` `nav/QobiqShell.kt`: `QNavRail` (72dp) + `QQobiqShell` (rail / pastki hujayralar, `BottomCell` qayta ishlatilgan) + `QAsboblar` panjara («Veb» chip) + `QNav.asbobIcon`; obyekt tablari — mavjud `QTabs`. `ui-common` :shared ni bilmaydi: reestr oddiy qiymatlarga o'tkaziladi | shu PR |
| E3 | Windows: `DesktopPrefs.qobiq` (Sozlamalar, opt-in; eski menyu sukut), rail Bosh/Asboblar + obyekt tablari `QobiqIlova.obyektTablari`. Android: «Barcha ilovalar» `QobiqIlova.modulGuruhlari` (`ANDROID_MODUL`) bo'yicha guruhlangan; Android `HomeScreen` qobig'i o'zgarmadi (pastki 5 bo'lim) | shu PR |
| E4 | Windows: `native = false` asboblar `openWeb(QobiqIlova.vebYol(kalit))` = `/q/a/<kalit>` (bitta `openWeb`, Disk ham shuni ishlatadi). Bir martalik bilet bilan kirish (ADR W1) — hali yo'q: brauzerda sayt o'z sessiyasi bilan ochiladi | shu PR (bilet — keyingi) |
| E5 | Android: `iconFor()` (QNav ikonkasi + lucide zaxira), Hub qidiruv/bildirishnoma/menyu va `HomeScreen` pastki paneli `QIcons` ga; 11 ta yangi lucide vektor (`tools/gen-lucide.cjs`, `LUCIDE_DIR`). Qolgan ~220 `Icons.*` — keyingi PR lar | shu PR (boshlanishi) |

## 5. Suhbatlar ro'yxati ilovalarda (2026-12-14, ILOVA-SUHBAT-ROYXAT-20261214)

Manba bitta: sayt va ilovalar bir xil `POST /api/suhbat {amal:"royxat"}` (BFF `frontend/functions/api/suhbat.ts` -> Worker `workers/suhbat`) ni chaqiradi; server, Worker, BFF va migratsiya o'zgarmadi. Ilova qurilma Bearer'i bilan to'g'ridan-to'g'ri chaqiradi (BFF `sessiyaOl` Android/Windows Origin'ini allaqachon qabul qiladi); `/api/mobil/bff` ruxsat ro'yxatiga qo'shilmadi.

| Qatlam | Nima | Sayt bilan moslik |
|---|---|---|
| `:shared` `core/suhbat/SuhbatKontrakt.kt` | v1 kontrakt modellari (`royxatElement`, `xabar`, profil, javob), id naqshi | `SuhbatKontraktTest` maydonlar, majburiylar, `turi` enum va id naqshini `workers/suhbat/kontrakt/v1/suhbat.schema.json` bilan solishtiradi |
| `:shared` `core/suhbat/SuhbatRoyxat.kt` | tartib, birlashtirish, o'qilmaganlar jami, sarlavha, lotin/kirill qidiruv (mavjud `searchKey`), suhbat + obyekt aralash ro'yxati, vaqt yorlig'i | `frontend/src/suhbat/holat.ts`, `frontend/src/qobiq/bosh.ts` (`aralashRoyxat`, `sinovNomiMi`) |
| `:shared` `core/suhbat/SuhbatKlient.kt` | `royxat()` (503 `SUHBAT_OCHIQ_EMAS` -> «yoqilmagan», tarmoq -> oflayn), `SuhbatYol.imzoliUrl` (bilet `/admin/suhbatlar?s=<id>`, zaxira `/q/bosh?s=<id>`, faqat o'z serverimiz) | `BILET_YOL` regex testda tekshiriladi |
| `ui-common` `screens/Suhbatlar.kt` | `QSuhbatRoyxati`: avatar harflari, sarlavha, ko'rinish, vaqt, o'qilmagan nishon; bo'sh / oflayn / yoqilmagan / xato holatlari; yig'iladigan ro'yxat | — |
| Android | qobiq «Bosh» (tab 3): «Mening ishim» tepada, bugungi ishlar pastda; obyekt qatori obyekt kartasini ochadi | klassik interfeys o'zgarmadi |
| Windows | qobiq «Bosh» (`Mod.Today`, `DesktopPrefs.qobiq`): xuddi shunday; obyekt qatori Obyektlar moduliga o'tadi; chat — `openWebSigned(sv, bilet, veb)` | klassik interfeys o'zgarmadi |

Hali yo'q: ilovada chat oynasi (qator saytdagi suhbatni brauzerda ochadi), jonli yangilanish (WebSocket) — ro'yxat ekran ochilganda, tugma va F5 bilan yangilanadi, fon so'rovi yo'q. Matnlar: `strings_suhbat_royxat.xml` (uz/ru/en; Windows `I18n.s` orqali o'qiydi).
