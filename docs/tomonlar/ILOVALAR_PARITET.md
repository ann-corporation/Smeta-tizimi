# Ilovalar ↔ sayt pariteti (sahifa darajasida)

Sana: 2026-12-05, `origin/main` 67df6baed. Faqat statik o'qish (ishga tushirib sinalmagan). Qoida: **bor** = sayt sahifasining asosiy mazmunini ko'rsatadigan native ekran bor; **qisman** = ekran bor, lekin to'liq emas (nima yo'qligi yozilgan); **yo'q (WebView)** = native ekran yo'q.
Mavjud: sayt sahifalari `docs/architecture/EKOTIZIM_ILOVALAR_V1.md` §A1 va `frontend/src/lib/reestr/sahifa.ts` (navReestr shundan hosil bo'ladi); funksiya matritsasi va ADR — `docs/architecture/PLATFORMA_PARITET.md` (#822, ochiq; u yerdagi ADR/BFF qismi o'sha hujjatda qoladi, bu sahifa — sahifa darajasidagi dalil jadvali). Windows menyusi: `desktop/Shell.kt:77 enum Mod` (14 ta id; `QNav.visible(Mod.ids)` boshqasini ko'rsatmaydi), ekranlar `Shell.kt:212-225`. Android: `app/.../MainActivity.kt:199-310` nav graph + `NativeTarget` (`:222-235`); `modul/<kod>` = umumiy o'qish lentasi (`shared/.../core/data/ModuleFeed.kt:183-215`).
Qisqartma: W = `android-native/desktop/src/main/kotlin/uz/anncorp/qurai/desktop/`, A = `android-native/app/src/main/java/uz/anncorp/smeta/`.

| Sayt yo'li | Windows | Windows dalil | Android | Android dalil | Ochiq PR |
|---|---|---|---|---|---|
| /admin/dashboard (rahbar paneli) | qisman | W Modules.kt:356 MoneyScreen (obyekt summalari + qarzdorlar tab); rahbar paneli yo'q | bor | A feature/rahbar/RahbarScreen.kt, MainActivity:281 | #838 |
| /admin/obyektlar | bor | W ObjectsTree.kt:134 ObjectsScreen | bor | A feature/work/ObjectsScreen.kt, ObjectCardScreen.kt | — |
| /admin/loyiha, /participants, /mindmap, /smeta-studio, /grafik, /loyiha-smeta | yo'q (WebView yo'q ham) | Mod enumda yo'q | yo'q (WebView) | NativeTarget da yo'q | — |
| /admin/holat (smeta/fakt daraxti) | qisman | W Modules.kt:117 SmetaScreen (qidiruv bor; summa ustunlari xom) | bor | A feature/smeta/SmetaBrowseScreen.kt | #843 (daraxt summalari) |
| /admin/smeta-narxlash, /narx-dalil, /narx-tekshiruv, /nakrutka, /narxlar, /narx-manbalari, /oferta | qisman | W Modules.kt:323 NarxScreen (faqat o'qish, 1 ekran) | qisman | A modul/narx lentasi (MainActivity:232), jadval; tahrir yo'q | — |
| /admin/fakt | bor | W FaktJurnal.kt:127 FaktScreen, FaktTenglash.kt | bor | A feature/work/FaktScreen.kt | #737 (Windows etalon, draft), #832 (oflayn navbat) |
| /admin/naryad | yo'q | Mod enumda yo'q | bor | A feature/naryad/NaryadScreen.kt | — |
| /admin/foto | bor | W FotoDalil.kt:60 FotoScreen | bor | A feature/photo/PhotoScreen.kt | — |
| /admin/m29 | yo'q | W da m29 yo'q | bor | A feature/m29/M29Screen.kt | #833 (faqat o'qish) |
| /admin/f2-tayyorlash | bor | W F2Tayyorlash.kt:56 F2DraftScreen | bor | A feature/f2/F2DraftScreen.kt | — |
| /admin/f2 (import) | yo'q | importga ekran yo'q | yo'q (WebView) | — | — |
| /admin/f2-tarix, /f2-reestr | qisman | W Modules.kt:191 F2Screen: faqat BITTA obyekt aktlari; kompaniya reestri yo'q (faqat DemoApi.kt:83) | bor | A feature/f2/F2ListScreen.kt, F2RegistryScreen.kt (MainActivity:262) | #843 (F-2 summalari), #847 (storno qator) |
| /admin/nakopitelniy (+F3) | qisman | W Modules.kt:285 NakopScreen: faqat hujjat yuklash; qator jadvali yo'q | qisman | A feature/nakop/NakopScreen.kt (xuddi shu cheklov) | — |
| /admin/solishtiruv | yo'q | — | yo'q (WebView) | — | — |
| /admin/moliya, /shartnoma-liniya | qisman | W Modules.kt:356 MoneyScreen (obyekt bo'yicha F2/smeta summalari); shartnoma yo'q | qisman | A modul/moliya lentasi (jadval) | — |
| /admin/qarzdorlik | bor | W Modules.kt:358,391 qarzdorlar tabi | bor | A feature/qarzdor/QarzdorScreen.kt | #838 (drill-down) |
| /admin/buxgalteriya | yo'q | — | qisman | A modul/buxgalteriya lentasi (o'qish) | #860–866 (sayt tomoni) |
| /admin/kontragentlar, /subpudrat, /yetkazuvchi, /subpudratchi | yo'q | — | yo'q (WebView) | — | — |
| /admin/documents (Disk), /hujjat-nazorat | bor | W Modules.kt:415 DiskScreen, Hujjatlar.kt:49 | bor | A feature/disk/*, feature/docs/DocumentsScreen.kt | — |
| /admin/hujjat-aylanish | qisman | W Modules.kt:532 DocsScreen: tasdiq navbati; kiruvchi xat yo'q | bor | A feature/hujjat/HujjatScreen.kt (MainActivity:300), feature/approval/* | #841 (paket delta) |
| /admin/aosr | yo'q | W da aosr yo'q | qisman | A modul/aosr lentasi; yaratish/imzo yo'q | #834 |
| /admin/nazorat (texnadzor) | yo'q | — | bor | A feature/nazorat/NazoratScreen.kt, qabul/QabulScreen.kt | — |
| /admin/zakazchik, /taqdimlar, /murojaatlar, /chizmalar, /loyihachi | yo'q | — | yo'q (WebView) | — | — |
| /admin/laboratoriya | yo'q | — | yo'q (WebView) | — | #845 (sayt tomoni) |
| /admin/logistika (ombor/sklad) | qisman | W Ombor.kt:66 OmborScreen (kirim/chiqim, qoldiq, hisobot); skaner/ta'minot yo'q | bor | A feature/ombor/OmborScreen.kt | #736 (draft, Android 1:1) |
| /admin/zayavka | yo'q | — | bor | A feature/zayavka/ZayavkaListScreen.kt | — |
| /admin/tender, /yuk-birjasi, /bozor-*, /yuk-chaqirish, /haydovchi | yo'q | — | qisman | A modul/tender lentasi (o'qish) | — |
| /admin/erp, /hr | yo'q | — | qisman | A modul/hr lentasi (o'qish) | — |
| /admin/sotuv | yo'q | — | qisman | A modul/sotuv lentasi (o'qish) | #874 (sayt tomoni) |
| /admin/kompaniya, /tizim-sozlama, /tokenlar, /ai-agentlar, /korzinka | yo'q | — | qisman | A modul/kompaniya lentasi; people/* taklif | #840 |
| /admin/ish-joylarim, /topshiriqlar, /mutaxassis, /akkaunt, /sozlamalar, /imzo | qisman | W Modules.kt:605 SettingsScreen; ish joyi tanlash Shell.kt:121 | qisman | A feature/settings/*, profile/*, onboarding/*; qurilma sessiyalari | #835 |
| /admin/bugun, bildirishnomalar | bor | W Today.kt:39 TodayScreen, Modules.kt:566 NotifScreen | bor | A feature/today/TodayScreen.kt, NotificationsScreen.kt | #851 (obyekt filtri) |
| /admin/kutilmoqda (Sizdan kutilmoqda) | yo'q (hali sayt ham yo'q) | `sahifa.ts` da yo'q | yo'q | — | #872 |
| /admin/pult, /system-control, /boshqaruv, /tizim-xaritasi, /fayl-boglash (platforma) | yo'q | maqsad emas (superadmin) | yo'q | — | — |

## Eng katta bo'shliqlar (Windows) — foydalanish ustuvorligi bo'yicha

1. **F-2 reestri + hujjatni ochish (PDF/Excel).** Hujjat ochish/yuklash BOR: `W Modules.kt:262 generate` -> `shared/.../DocGen.kt:79 DocGenRepository.generate` -> `ApiClient.kt:146 bffPostBytes` -> `W Files.kt:11 saveAndOpen` (Documents\QURAI, `Desktop.open`); Disk uchun `Hujjatlar.kt:70 fetch` + `:72 open`. YO'Q: kompaniya bo'yicha F-2 reestri (`akt_reestr_kompaniya_v1` faqat `DemoApi.kt:83`; Windows `F2Screen` (`Modules.kt:191`) bitta obyekt aktlarini ko'rsatadi) va aktni bir bosishda PDF/Excel ochish tugmasi (eksport faqat `GenRow` ro'yxati orqali, `DocGenRepository.list` bo'sh bo'lsa ko'rinmaydi). Summalar: #843.
2. **Nakopitelniy.** `Modules.kt:285 NakopScreen` faqat tayyor hujjatni yuklaydi; qator darajasidagi jadval yo'q (BFF `/api/hujjat-nazorat` yo'q — `ROADMAP.md` P8), F3 qatorlari ko'rinmaydi.
3. **Ombor.** `Ombor.kt:66` kirim/chiqim buyrug'i, qoldiq, hisobot bor; skaner, ta'minot/zayavka (`/admin/zayavka`), M-29 (`#833` kutilmoqda) yo'q.
4. **Moliya ko'rinishi.** `Modules.kt:356 MoneyScreen` obyekt summalari va qarzdorlar; rahbar paneli (foyda/zarar, pult), shartnomalar/tomonlar, buxgalteriya yo'q (#838 rahbar panelini qo'shadi).
5. **Smeta daraxti va qidiruv.** `Modules.kt:117 SmetaScreen` daraxt + kod/nom qidiruvi + fakt/F-2 ustunlari bor; hajm/summa ustunlari va yig'indi #843 da; kompaniya bo'yicha qator qidiruvi (`normativ_qidir`) va smeta tahriri/import yo'q.
