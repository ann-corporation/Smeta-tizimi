# KMP `shared` reja: Android logikasini platformaga bog'liq bo'lmagan qatlamga chiqarish

Sana: 2026-12-03. Vazifa: VAZIFALAR «Windows'ga tayyorlik: Android logikasi platformaga bog'liq bo'lmagan qatlamda (KMP chegarasi)». Hamroh ADR: `ADR_WINDOWS_ILOVA_ROLLARI.md`. Faqat reja; kod ko'chirilmadi.

## 1. Hozirgi modullar (`android-native/settings.gradle.kts`)

| Modul | Plagin | Mazmun |
|---|---|---|
| `:shared` | `kotlin.jvm` (sof JVM 17; okhttp, kotlinx-serialization, coroutines) | `core/data` (ApiClient, Auth, Money, F2*, DocGen, Jarvis, Approvals…), `core/fakt/*`, `core/security`, `feature/{ombor,hujjat,f2,f2draft,foto,disk,common}`; 40+ test |
| `:ui-common` | `kotlin.multiplatform` (androidTarget + jvm "desktop") + Compose MP | dizayn tizimi, `Controls/Data/GridModel/Nav`, ekranlar `Disk/Gallery/Jarvis` |
| `:desktop` | `kotlin.jvm` + Compose Desktop | Windows ilovasi |
| `:app` | Android | UI + Room/Hilt/WorkManager + `core/data/*` repolari |

Ya'ni «shared» allaqachon bor, lekin **JVM-only** (KMP emas). Android+Windows uchun ikkalasi ham JVM, shuning uchun hozir KMP'ga o'tish **shart emas**; kerak bo'lsa (iOS/macOS native) `:shared` ni `kotlin.multiplatform` ga aylantirish alohida qaror (okhttp → ktor).

## 2. Bosqichlar

**S0 — chegarani qotirish (xavfsiz, 1 PR).** `:shared` ga `android.*|androidx.*|dagger|javax.inject` import qiluvchi fayl qo'shilmasligini tekshiruvchi test/Gradle task (grep). Hozir `:shared` toza.

**S1 — `:app/core/data` dan sof fayllarni ko'chirish** (statik tekshiruv: Android importi 0; `R.`/Hilt/`BuildConfig` ishlatilishi tekshirilgan):

| Fayl (`app/.../core/data`) | Qator | Izoh |
|---|---|---|
| `SmetaTree.kt`, `NodeSums.kt`, `Hierarchy.kt`, `WorkspaceOpen.kt`, `Visuals.kt` | 106/70/25/30/46 | daraxt/summa paketi — Windows `ObjectTree` bilan birlashtirish |
| `Rahbar.kt`, `Documents.kt`, `Contract.kt`, `Settings.kt`, `F2List.kt`, `Nazorat.kt`, `Sinov.kt`, `HostFallback.kt`, `PhotoQueue.kt` | 166/166/164/238/33/127/78/62/144 | sof mantiq; `HostFallback`/`Settings` tekshirilsin |
| `feature/m29/M29Contract.kt`, `feature/zayavka/ZayavkaContract.kt`, `feature/hujjat/HujjatContract.kt` | 158/148/103 | Windows M-29 (P0) shu bilan ochiladi |
| **Qoldiriladi** (Android bog'liq): `Modules.kt` (`R.string`), `AppUpdate.kt`, `feature/naryad/NaryadContract.kt` (`R./Context` — S2 da matnni kalitga aylantirish), `Repositories.kt`, `DataModule.kt`, `Outbox.kt` (Room/WorkManager), `KeystoreCipher.kt`, `Prefs.kt` | | |

Tartib: (1) M29Contract → desktop `M29Screen` (P0 bo'shliq); (2) `Rahbar`+`Documents`+`Nazorat`; (3) `SmetaTree`+`NodeSums`; (4) qolgani.
Har ko'chirishda: faylni `git mv` (tarix saqlansin), paket nomi o'zgarmasin (`uz.anncorp.smeta.*`), `:app` importlari buzilmasin.

**S2 — platforma interfeyslari (expect/interface).** `Outbox` → `OutboxStore` interfeysi (`:shared`) + Android Room / Windows fayl-asosli (`JarvisOutbox` naqshi, `desktop/Services.kt:37`) amalga oshirishlari; `KeystoreCipher` → `Cipher` interfeysi (Desktop: `EncryptedCache` allaqachon `cipher` oladi); `R.string` → `site-i18n` kalitlari (`shared/.../SiteI18n.kt`, `desktop/I18n.kt`).

**S3 — UI ulashish.** `:ui-common` ga Android `feature/*` ekranlaridan ulashiladiganlarini Compose MP ga ko'chirish (qora ro'yxat: kamera, skaner, biometrika). Data qiymat sifatida kiradi (`:ui-common` `:shared` ga bog'liq emas — saqlansin).

**S4 (ixtiyoriy) — `:shared` → `kotlin.multiplatform`.** Faqat iOS/macOS native qaror qilinsa.

## 3. Testlar

- Har ko'chirilgan fayl uchun mavjud test (agar `app/src/test` da bo'lsa) `shared/src/test` ga ko'chadi (hozir `app/src/test` da 33 test fayl).
- Pul/summa mantig'i (Rahbar, NodeSums, fakt): **OLD-vs-NEW ekvivalent test** — ko'chirishdan oldingi va keyingi natija bir xil fixturada (`shared/.../*ParityTest` naqshi; fixture `app/src/main/assets`, `shared/build.gradle.kts` `sourceSets.test.resources`).
- CI: `windows-desktop.yml` (`:shared:test :ui-common:desktopTest :desktop:test`) va `android-native.yml` (`:shared:test … testDebugUnitTest`) ikkalasi ham yashil bo'lishi shart; `paths` filtri `android-native/**` qamrab oladi.
- S0 qo'riqchi test: `:shared` da Android importi yo'q.

## 4. Xavflar

- `:shared` ning `compose`-siz bo'lishi saqlansin (UI `:ui-common`da).
- Ikki joyda bir xil `F2Draft.kt` (`feature/f2` va `feature/f2draft`, shared) — S1 oldidan qaysi biri jonli ekanini aniqlab, dublikatni olib tashlash (TEKSHIRILMAGAN).
- `ui-common` AGP+Compose MP versiyalari (`kotlin.mpp.androidGradlePluginCompatibility.nowarn=true`) — yangilashda qayta tekshirish.
