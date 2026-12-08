# ADR: Windows ilovasi — Compose Desktop (`android-native/desktop`) va Tauri (`frontend/src-tauri`) rollari

Holat: **Taklif — egasi tasdiqlaydi.** Sana: 2026-12-03. Vazifa: WINDOWS-ADR-20261203. Faqat hujjat; kod/CI o'zgarmadi.
Bog'liq: `PLATFORMA_PARITET.md`, `KMP_SHARED_REJA.md`, `RELIZ_KANALLAR_WINDOWS_ANDROID.md`, `DESKTOP_M1_WINDOWS_RELEASE.md`, `ANDROID_QAMROV.md`.

## 1. Hozirgi holat (repodan, 2026-12-03 `origin/main`)

| | Compose Desktop | Tauri |
|---|---|---|
| Yo'l | `android-native/desktop` (+ `:shared` JVM yadro, `:ui-common` KMP UI) | `frontend/src-tauri` |
| Versiya | `appVersion = "0.3.0"` (`desktop/build.gradle.kts`) | `0.1.1` (`tauri.conf.json`) |
| Nima | Native ilova: obyekt daraxti, smeta, F-2 qoralama, fakt jurnali, ombor, hujjat, Jarvis, shifrlangan kesh (`Modules.kt`, `FaktJurnal.kt`, `F2Tayyorlash.kt`, `Ombor.kt`, `Services.kt`) | Standart rejimda «onlayn qobiq»: oyna saytni jonli yuklaydi (`DESKTOP_M1_WINDOWS_RELEASE.md`, 2026-11-15 qarori); eski `local-bff` rejimi default o'chiq |
| Windows paketi | MSI (`windows-desktop.yml`, `packageReleaseMsi`) | NSIS `.exe` (`mobile.yml` `windows` job; `desktop-windows.yml` e2e) |
| Jonli reliz | `frontend/public/desktop-release.json` = `QURAI-0.2.6.msi`, `NotSigned` | oldingi `.exe` (0.1.x) |
| Boshqa platforma | Android uchun `:shared`/`:ui-common` ni ulashadi | macOS DMG (`mobile-release.json`) va iOS qobig'i hamon shu Tauri crate'dan |
| Avto-yangilash | yo'q (desktop kodida tekshiruv topilmadi; Android'da `AppUpdate.kt` bor) | yo'q (`tauri-plugin-updater` Cargo.toml'da yo'q) |

Muhim: `desktop-release.ts` allaqachon `.exe|.msi` ni qabul qiladi, ya'ni sayt Windows kartasi Compose MSI ni tarqatmoqda. Qaror amaldagi holatni rasmiylashtiradi.

## 2. Qaror

1. **Windows mahsulot ilovasi = Compose Desktop (`android-native/desktop`).** Yagona Windows nashri MSI. Android bilan bitta mantiq (`:shared`) va bitta dizayn tizimi (`:ui-common`).
2. **Tauri = (a) macOS/iOS uchun onlayn qobiq va (b) Windows'da «zaxira/qobiq» kanali** — faqat Compose'da hali yo'q sahifalar uchun fallback sifatida (qarang §3), yangi funksiya Tauri'ga yozilmaydi. `local-bff` rejimi muzlatiladi (yangi ish yo'q), 2 reliz tsiklidan keyin o'chirish taklif qilinadi.
3. **Yangi funksiya tartibi:** server (BFF + RPC) → `:shared` (kontrakt + sof mantiq + test) → Android UI → Windows UI. Veb sahifa manba haqiqat: summa/qoida qayta yozilmaydi, server paketidan olinadi (AGENTS §2b, `ANDROID_QAMROV.md` §1).
4. Windows'da veb-konteyner (Android'dagi `WebModuleScreen` kabi) **hali yo'q**; parite bo'shliqlari uchun avval native ekran, bo'lmasa tizim brauzerida ochish (`desktop/Files.kt` yo'li) — qarang `PLATFORMA_PARITET.md`.

## 3. Migratsiya yo'li (Tauri → Compose)

| Bosqich | Nima | Chiqish mezoni |
|---|---|---|
| W0 (hozir) | Ikkala kanal yonma-yon; sayt kartasi MSI'ni beradi | parite matritsasi chop etilgan |
| W1 | Compose'da «veb-modul» fallback: tizim brauzerida bir martalik bilet (`/api/mobil/web-bilet`) bilan ochish tugmasi (WebView'siz) | yo'q sahifalar «Veb'da ochish» orqali ochiladi |
| W2 | P1 bo'shliqlar native: M-29, AOSR, notifikatsiya markazi, rahbar panel to'liq (`PLATFORMA_PARITET.md` §3) | matritsada «yo'q» P0/P1 qolmaydi |
| W3 | Avto-yangilash + imzo (`RELIZ_KANALLAR_WINDOWS_ANDROID.md`) | imzolangan MSI + yangilash tekshiruvi |
| W4 | Tauri Windows NSIS reliz kanalini to'xtatish; macOS/iOS uchun crate qoladi | egasi tasdig'i; `desktop-release.json` faqat MSI |

## 4. Variantlar

- **A (tanlandi):** Compose = mahsulot. + Android bilan kod ulashish (`:shared` 80+ fayl, ~50 test), + oflayn shifrlangan kesh va fakt navbati JVM'da; − har veb funksiya uchun native ekran kerak, parite bo'shlig'i katta.
- **B:** Tauri onlayn qobiq = mahsulot. + 100 % veb parite, 0 qo'shimcha ish; − oflayn yo'q (offline sahifa faqat «qayta urinish»), Android'dagi native tajriba bilan farq, bitta UI ikki marta (veb + Compose) yuritilmaydi — lekin Windows foydalanuvchisi ilovaga qaytmaydi.
- **C:** Ikkalasi teng. − ikki release kanali, ikki imzo, foydalanuvchi qaysi biri haqiqat ekanini bilmaydi. Rad etildi.

## 5. Xavflar

1. **Parite bo'shlig'i:** Compose'da M-29, AOSR, Narx dinamikasi, smeta tahrir yo'q (§ parite). Mitigatsiya: W1 «Veb'da ochish».
2. **Imzosiz MSI:** `NotSigned`, SmartScreen ogohlantirishi; kod imzo sertifikati egasidan (qaror kerak).
3. **Avto-yangilash yo'q:** eski versiyalar serverda `X-Smeta-Desktop-Version` minimal versiya bilan to'silishi mumkin (`Screens.kt` «Ilovani yangilash kerak»), lekin ilova o'zi yuklamaydi.
4. **Qurilma identifikatori:** `ApiClient` Android origin (`app://qurai-android`) bilan ishlaydi (`shared/.../ApiClient.kt:27`); desktop ham shu orqali ketishi tekshirilmagan — admin «qurilmalar» ro'yxatida Windows'ni ajratish uchun alohida origin/OS maydoni kerak bo'lishi mumkin (TEKSHIRILMAGAN).
5. **ProGuard release:** CI da `continue-on-error` va fallback (`windows-desktop.yml`) — himoyalanmagan MSI sezdirmay chiqishi mumkin; `BUILD.txt` dagi `proguard=` ni reliz oldidan tekshirish.
6. **Tauri bilan parallel foydalanuvchilar:** bir xil `identifier uz.anncorp.smeta` va `upgradeUuid` MSI ↔ NSIS o'rtasida avtomatik almashmaydi; eski NSIS foydalanuvchi qo'lda o'chirishi kerak (W4 yo'riqnomasi).
7. **Pul:** native ekranlar summani serverdan oladi; qurilmada qayta hisoblash taqiqlanadi (AGENTS §2b). `shared/.../fakt/*ParityTest` testlari shu uchun.

## 6. Egasi qarori kerak

- [ ] Variant A tasdiqlanadimi?
- [ ] Windows kod imzo sertifikati (xarid/egasi) — ha/yo'q, qachon.
- [ ] Tauri Windows NSIS kanalini qaysi bosqichda (W4) to'xtatish.
