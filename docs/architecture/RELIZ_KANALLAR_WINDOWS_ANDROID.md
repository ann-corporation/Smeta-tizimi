# Reliz kanallari: Windows (MSI) va Android (APK/AAB) — yangilash, imzo, CI artefakt

Sana: 2026-12-03. Hamroh ADR: `ADR_WINDOWS_ILOVA_ROLLARI.md` (Taklif). Mavjud hujjatlar: `RELEASE_UCH_PLATFORMA.md`, `DESKTOP_M2_DOWNLOAD.md`, `android-native/RELEASE.md`. Bu hujjat **hech qanday kalit/maxfiy ma'lumotga tegmaydi**; faqat jarayonni tasvirlaydi. Kod/workflow o'zgarmadi.

## 1. Kanallar (hozirgi holat)

| Kanal | Artefakt | Qayerda yig'iladi | Imzo | Tarqatish |
|---|---|---|---|---|
| Windows MSI (mahsulot) | `QURAI-<ver>.msi` + `BUILD.txt` (`proguard=`), artefakt `qurai-desktop-msi` | `.github/workflows/windows-desktop.yml` (windows-latest, JDK 17, WiX; `:desktop:packageReleaseMsi`, fallback `packageMsi`) | **imzosiz** (`NotSigned`), secret ishlatilmaydi | qo'lda L0: `android-native/desktop/release-manifest.ps1` → R2 `windows/<ver>/<sha256>/` → `generate-desktop-release.mjs` → `frontend/public/desktop-release.json`; same-origin `functions/windows/[[path]].ts` |
| Windows NSIS (Tauri, legacy) | `windows-installer` | `mobile.yml` `windows` job | imzosiz | `desktop-release-r2.ps1` |
| Android APK | `android-native-apk` (+ `android-native-manifest.json`) | `android-native.yml` | `main` push da `apksigner` (4 ta repo secret `ANDROID_KEYSTORE_*`, faqat sign qadamida) | `reliz-yukla.ps1` → R2 `reliz/android/…` → `mobile-release.json` |
| Android AAB (Play) | `android-native-aab` | `android-native.yml` (`-Pplay=true`) | upload key, `jarsigner` | `docs/play-market/` |

## 2. Avto-yangilash

- **Android:** `core/data/AppUpdate.kt` `UpdateChecker.newer()` `mobile-release.json` ni o'qiydi, `UpdateBanner` ko'rsatadi, `ApkDownload.kt` yuklaydi; Play build'da o'chiq (`SELF_UPDATE`).
- **Windows (Compose):** hozir **yo'q**. Taklif (W3):
  1. Ilova ishga tushganda `GET /desktop-release.json` (same-origin, `https://qurai.uz`) o'qiydi: `version`, `file`, `bytes`, `sha256`, `signature`.
  2. Versiya yangi bo'lsa — banner «Yangilanish bor»; foydalanuvchi bosganda MSI `…/windows/<ver>/<sha256>/<file>` dan tizim papkasiga yuklanadi, **SHA-256 manifestga tekshiriladi** (mos kelmasa o'chiriladi), so'ng `msiexec /i` ishga tushadi (perUser install, `upgradeUuid` doimiy — joyida yangilanadi, `desktop/build.gradle.kts`).
  3. Majburiy minimal versiya serverda bor (`X-Smeta-Desktop-Version`, `Screens.kt` «Ilovani yangilash kerak») — bannerni shu holatda bloklovchiga aylantirish.
  4. Imzosiz paketda avto-o'rnatish yoqilmaydi: avval imzo (§3) yoki faqat «yuklab, qo'lda ishga tushiring».
- **Tauri:** yangilanish plagini yo'q; onlayn qobiq saytni jonli yuklagani uchun veb tomoni har doim yangi.

## 3. Kod imzolash jarayoni (tasvir; sertifikat egasi — L0)

1. Egasi OV/EV Authenticode sertifikatini sotib oladi (qaror kutilmoqda, ADR §6). Maxfiy fayl repoga **qo'yilmaydi**.
2. Variant A (mavjud skript naqshi, lokal): sertifikat L0 mashinasining foydalanuvchi omborida; `signtool sign /sha1 <thumbprint> /fd SHA256 /tr <RFC3161 HTTPS> /td SHA256 QURAI-<ver>.msi` — `DESKTOP_M1_WINDOWS_RELEASE.md` dagi `-SignerThumbprint` / `SMETA_SIGN_TIMESTAMP_URL` qoidasi bilan bir xil.
3. Variant B (CI): bulutli imzo xizmati (Azure Trusted Signing yoki HSM-token) — maxfiy kalit runner'ga chiqmaydi; workflow'da alohida `environment: windows-signing` (qo'lda tasdiq) job; secret nomlari egasi belgilaydi.
4. Imzodan keyin `release-manifest.ps1 -Msi … -Out manifest.json`: `Get-AuthenticodeSignature` `Valid` bo'lsa `signature=Valid`, `signerThumbprint` yoziladi; imzosiz MSI `NotSigned` va R2 ga yuklanmaydi (siyosat: faqat imzolangan — `RELEASE_UCH_PLATFORMA.md`).
5. Tekshiruv: `Get-AuthenticodeSignature` + `Get-FileHash` qayta hisob, manifest bytes/sha256 bilan solishtirish.
6. Android: mavjud tartib (`android-native/RELEASE.md`): bir xil keystore, `versionCode` hech qachon kamaymaydi.

## 4. CI artefakt (mavjud; yangi workflow talab qilinmaydi)

`windows-desktop.yml` allaqachon `actions/upload-artifact@v4` bilan `qurai-desktop-msi` ni (`android-native/out/*`: `.msi` + `BUILD.txt`) chiqaradi, secret yo'q, PR da ham ishlaydi. Taklif qilingan, lekin **bu PR'da qo'shilmadi** (alohida PR, kichik):
- `release-manifest.ps1` ni CI ichida chaqirib `windows-manifest.json` ni artefaktga qo'shish (imzosiz: `signature=NotSigned`);
- `retention-days: 30` aniq yozish;
- `BUILD.txt` dagi `proguard=false` bo'lsa job'ni `main` push da ogohlantirish bilan qizartirish.

## 5. Reliz tekshiruv ro'yxati (L0)

1. CI yashil (`:shared:test :ui-common:desktopTest :desktop:test`), artefakt yuklangan, `proguard=true`.
2. Versiya: `desktop/build.gradle.kts appVersion` ↔ fayl nomi ↔ manifest.
3. Imzo (§3) yoki «NotSigned» ogohlantirishi bilan egasi roziligi.
4. R2 → `desktop-release.json` → deploy (alohida L0 qadam); orqaga qaytarish: manifestni oldingi versiyaga qaytarish.
5. Eski Tauri NSIS foydalanuvchilariga ko'chish yo'riqnomasi (ADR W4).
