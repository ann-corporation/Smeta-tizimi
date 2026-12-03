# STATUS — QURAI to‘liq UX/UI auditi (universal ekranlar + tun/ganch) va PR rejasi
TASK: AG-UX-INTRO-20261202 · agent: antigravity@pc · sana: 2026-12-03 10:45
branch: antigravity/ux-audit-intro · HEAD: 4737569d · base (origin/main): 13e90935 · PR: yo‘q

## Nima qilindi / nima kerak
To‘liq foydalanuvchi yo‘li (**intro → kirish/ro‘yxat → kompaniya/ish joyi → ish stoli → asosiy modullar**) lokal `vite preview` + Chromium orqali 4 ta ekran o‘lchamida (**1440×900**, **1280×800**, **768×1024**, **375×812**) hamda **Firuza (tun)** va **Ganch (yorug‘)** mavzularida tekshirildi (78 ta skrinshot + DOM o‘lchovlari va manba kod tahlili).

> Eslatma (chegara): `01-claude@pc.md` ga ko‘ra hozircha barcha PR rejasi faqat `frontend/src/**` doirasida tuzildi. Egasi **Windows va Android** (`android-native/ui-common`) bilan bir muhit hissini ham so‘ragan — veb qobiq va kirish soddalashtirilgach, `design/tokens.json` / `ui-common` (`Login.kt`, `Nav.kt`) uyg‘unlashtirish bo‘yicha alohida ruxsat (`QUESTION`) so‘raymiz.

---

### Topilmalar ro‘yxati (P0 → P1 → P2)

#### P0 — Asosiy oqimni buzadi / darhol tuzatiladi
1. **Intro/Login headeri mobil va planshetda sinadi; desktopda dublikat tugma**
   - **Ekran:** `/` (`PublicEntry.tsx`, `public-entry.css`)
   - **Muammo:** `375px` (`390px`) da `.entry-yuza` (`· Sayt`) 2 qatorga sinadi, `.entry-small-button` («Tizimga kirish» / «Boshqaruv paneliga o‘tish») 2–3 qatorga bo‘linib 64px headerdan pastga chiqib ketadi va skroll paytida `#entry-account` sarlavhasini yopadi. Desktopda sessiya faol bo‘lsa (`kirgan = true`), headerda bir xil matnli 2 ta tugma yonma-yon chiqadi.
   - **Skrinshot:** `01-intro-guest__m375__firuza.png`, `02-login-guest__m375__firuza.png`, `step_4_shot_1.png`, `step_45_shot_1.png`
   - **Taklif:** Headerda `white-space: nowrap`, mobilda `· Sayt` yorlig‘ini yashirish va ixcham CTA (`Kirish`), `kirgan=true` holatida faqat bitta asosiy CTA qoldirish.
   - **Hajm:** ~180–250 qator (PR-1).

2. **Kirish formasi sahifa oxiriga ko‘milgan; suzuvchi «Qo‘llanma» tugmasi tugmalarni yopadi; Ganch mavzusi `/` da ishlamaydi**
   - **Ekran:** `/` (`PublicEntry.tsx`, `KirishSahifa.tsx`, `public-entry.css`)
   - **Muammo:** Kirish/ro‘yxatdan o‘tish bloki (`#entry-account`) ~12 bo‘limdan keyin sahifa eng oxirida joylashgan; o‘tishda karta sticky header ostiga taqaladi. O‘ng pastdagi `.entry-help-toggle` tugmasi desktopda `iPhone/iPad`, `08` modul, `Windows/Android` yuklab olish tugmalarini, mobilda esa `Kod yuborish →` ni yopadi. Shuningdek `public-entry.css` faqat `@media (prefers-color-scheme: light)` ni tekshiradi, foydalanuvchi tanlagan `data-mavzu="ganch"` ni e’tiborsiz qoldiradi.
   - **Skrinshot:** `02-login-guest__d1280__firuza.png`, `02-login-guest__m375__firuza.png`, `step_4_shot_2.png`, `step_20_shot_5.png`
   - **Taklif:** 1-ekrandan (Hero) tezkor kirish/ro‘yxatdan o‘tish imkoniyati (to‘g‘ridan-to‘g‘ri inline/tezkor panel yoki yuqori kirish oqimi + uzun intro bo‘limlarini ixchamlash), `.entry-help-toggle` ni kontent ustiga chiqmaydigan holatga olish, `scroll-margin-top` va `[data-mavzu="ganch"]` qo‘llash.
   - **Hajm:** ~350–450 qator (PR-1/PR-2).

3. **Birinchi kirishda ikkita modal ustma-ust ochiladi (`ModullarimBirinchi` + `QollanmaBoshqaruv`)**
   - **Ekran:** `/admin/obyektlar`, `/admin/holat/*`, `/admin/smeta-studio` (`ModullarimBirinchi.tsx`, `QollanmaKarta.tsx`)
   - **Muammo:** Ikkala avtomatik modal bir vaqtda ochilib, foydalanuvchini ikki qavat modal ichida qoldiradi.
   - **Skrinshot:** birinchi audit run — `06-obyektlar__d1440__firuza.png`, `07-holat__d1440__firuza.png`, `13-smeta-studio__d1440__firuza.png`
   - **Taklif:** Birinchi tashrifda avtomatik `Qollanma` modalini to‘xtatish (yoki `ModullarimBirinchi` yopilguncha ko‘rsatmaslik; faqat `?` tugmasi / yengil banner orqali berish).
   - **Hajm:** ~80–120 qator (PR-3).

4. **Mobil (`375px`) yuqori panelda kompaniya tanlagich 15–21px gacha qisiladi**
   - **Ekran:** Barcha `/admin/*` sahifalari (`AdminShell.tsx`, `KompaniyaTanlagich.tsx`, `mobil.css`)
   - **Muammo:** `375px` ekranda `QURAI · Sayt`, `IshJoyiAmallari (+)` va o‘ngdagi tugmalar barcha joyni egallagani uchun kompaniya `<select>` 15–21px bo‘lib qoladi (`| ▾`), qaysi kompaniyada turgani ko‘rinmaydi; ikonka-tugmalar eni 21–34px (44px dan kichik).
   - **Skrinshot:** `03-ish-joylarim__m375__firuza.png`, `04-kompaniya__m375__firuza.png`, `07-holat__m375__firuza.png`, `08-fakt__m375__firuza.png`
   - **Taklif:** Mobilda `YuzaBelgisi` (`QURAI · Sayt`) va `+` tugmasini drawer/ish joylari menyusiga ko‘chirish, kompaniya tanlagichga `min-width: 120px; flex: 1` berish, barcha topbar tugmalarini kamida `40–44px` qilish.
   - **Hajm:** ~180–240 qator (PR-3).

5. **`IshJoylarim` mobil (`375px`) kartasida obyekt nomi 1 harfgacha qisiladi**
   - **Ekran:** `/admin/ish-joylarim` (`IshJoylarim.tsx`)
   - **Muammo:** «Mening ishlarim» qatorida obyekt nomi, shtamp (`TASDIQ KUTMOQDA`) va summa bitta gorizontal qatorda turgani uchun `375px` da obyekt nomi `|` / `Turar ...` bo‘lib qoladi.
   - **Skrinshot:** `03-ish-joylarim__m375__firuza.png`
   - **Taklif:** Kichik ekranda obyekt nomini to‘liq 1-qatorga chiqarish, shtamp va summani alohida quyi qatorga tushirish.
   - **Hajm:** ~100–140 qator (PR-4).

6. **Desktop (`1280px`/`1440px`) va planshet (`768px`) da 6–8 qavatli sarlavha/topbar uyumi**
   - **Ekran:** `/admin/*` qobig‘i va obyekt sahifalari (`AdminShell.tsx`, `PTOWorkspaceContext.tsx`, `BolimTablari.tsx`, `ZanjirChizigi.tsx`, `HolatNative.tsx`)
   - **Muammo:** `1440px` va `1280px` da topbar 2 qatorga, `PTOWorkspaceBar` bilan 3 qatorga sinadi; ustiga `BolimTablari`, `Sahifa` pagehead, 8 qadamli `ZanjirChizigi` va ichki tablar qo‘shilib ekran balandligining ~400–500px qismini yopadi. Akkaunt chipi kompaniya nomini 3-marta takrorlab, lavozimni kesadi (`Kompaniya rahb`).
   - **Skrinshot:** `03-ish-joylarim__d1440__firuza.png`, `07-holat__d1280__firuza.png`, `07-holat__t768__firuza.png`
   - **Taklif:** Topbarni qat’iy 1 qatorli (48px) ixcham holga keltirish (`OrqaOldinga`, `Kurs`, `NimaYangi`, `Til`, ikkinchi darajali vidjetlarni yig‘ish, akkaunt chipida kompaniyani takrorlamaslik); obyekt sahifalarida `PTOWorkspaceBar` va `ZanjirChizigi` ixcham birlashtirish.
   - **Hajm:** ~350 qator (PR-3) + ~280 qator (PR-5).

#### P1 — Chalg‘itadi / foydalanishni qiyinlashtiradi
7. **Mobilda `Fakt` sahifasidagi suzuvchi `AI yordamchi` tugmasi pastki tabni yopadi (`FaktStudioBar.tsx`, `MobilTabPanel.tsx`)**
   - *Skrinshot:* `08-fakt__m375__firuza.png` (`Jarvis` tabi ustini yopgan).
   - *Taklif:* `<768px` da dublikat suzuvchi tugmani olib tashlash (pastki panelda `Jarvis` bor). (~60 qator)
8. **`SmetaStudio` planshet (`768px`) va mobilda ustun sarlavhalari ustma-ust tushadi (`SmetaStudio.tsx`, `WorkSheet.tsx`, `studio-desk.css`)**
   - *Skrinshot:* `13-smeta-studio__t768__firuza.png`, `13-smeta-studio__m375__firuza.png`.
   - *Taklif:* Jadvalga gorizontal skroll / minimum ustun eni, tablar lentasiga `overflow-x-auto`, mobil panel tartibini tuzatish. (~220 qator)
9. **`BolimTablari` va `F2Tayyorlash` forma maydonlari planshet/mobilda kesiladi (`BolimTablari.tsx`, `F2TayyorlashNative.tsx`)**
   - *Skrinshot:* `07-holat__t768__firuza.png`, `09-f2-tayyorlash__m375__firuza.png` (`F2 raqami` maydoni `masalan ` kesilgan).
   - *Taklif:* Tablar lentasiga silliq skroll + aktiv tabni fokuslash; `F2 raqami` maydoniga mobil `min-w-[140px]`. (~120 qator)
10. **`Bugun` ish stoli karkassiz va siyrak; keng ekranda sidebardagi bo‘limlarni takrorlaydi (`Bugun.tsx`, `IshStoli.tsx`)**
    - *Skrinshot:* `05-bugun__d1440__ganch.png`, `05-bugun__m375__firuza.png`.
    - *Taklif:* `<Sahifa>` karkasi, harakat kartalariga ikonka + 1 qator izoh, keng ekranda dublikat `Ish joylari` qatorini yig‘ish. (~180 qator)
11. **`RuxsatGuard` va `QoshilSahifa` da `ganch` (yorug‘) mavzuga mos kelmaydigan ranglar (`RuxsatGuard.tsx`, `QoshilSahifa.tsx`)**
    - *Muammo:* `text-rose-100`, `text-rose-400`, `bg-white/10` yorug‘ fonda o‘qilmaydi.
    - *Taklif:* `fz-note--danger`, `text-danger`, `text-ok` tokenlariga o‘tkazish. (~80 qator)
12. **`KompaniyaPage` uzunligi va `UX_AUDIT_2026-11-15.md` qarzlari**
    - *Muammo:* `KompaniyaPage` da barcha bloklar uzun skroll ostida; `docs/ux/UX_AUDIT_2026-11-15.md` §3 bo‘yicha 40+ jadvallarda sticky `th` yo‘q va saqlash tugmalari pastda qolgan.
    - *Taklif:* Alohida kichik PRlarda (`SaqlashPaneli` + `fz-table-wrap` sticky `th`).

#### P2 — Sayqal va izchillik
13. **Intro sahifa mayda nuqsonlari (`PublicEntry.tsx`, `AppDownloads.tsx`, `public-entry.css`):** `04 Narxlar va oferta` kartasi dimming muammosi (`step_20_shot_5.png`); o‘zbekcha `oʻ` (U+02BB) shriftda bo‘shliq berishi (`o ‘ z` — `o‘` U+2018 ga birxillashtirish); yuklab olish kartalarining teng balandligi.
14. **Sidebar footeridagi `Eski menyuga qaytish` almashgichi (`AdminShell.tsx`):** Asosiy foydalanuvchiga ortiqcha murakkablik — yagona 7 ish joyi menyusini (`ui-common` `QNav` bilan bir xil) asosiy qilib, eski ko‘rinishni `Sozlamalar` ga olish.
15. **Sahifalararo konteyner eni birxilligi:** `Bugun` (`4xl`), `IshJoylarim` (`6xl`), `DirektorPult` (`1280px`), `BossDashboard` (`1680px`) uchun izchil responsiv en va bo‘shliqlar.

---

### Umumiy fayllar bo‘yicha oldindan e’lon (Protokol §5)
Keyingi PRlarda quyidagi umumiy fayllarga teginish kutiladi (har biri alohida PR va scope’da):
- `frontend/src/dizayn/firuza.css`, `frontend/src/dizayn/mobil.css`
- `frontend/src/admin/AdminShell.tsx`, `frontend/src/App.tsx` (faqat kerak bo‘lsa)
- `frontend/src/i18n/lugat/qism/*.json` (faqat yangi matn qo‘shilsa, o‘z qism faylimizda)

## Dalil (buyruqlar va natijalar)
- `D:\Dev\ag-ux\frontend`: `npx vite build` muvaffaqiyatli (`✓ built in 4.32s`).
- Playwright + Chromium audit: `1440×900`, `1280×800`, `768×1024`, `375×812` o‘lchamlarida `firuza` va `ganch` mavzularida 13 ta asosiy yo‘nalish tekshirildi (`AUDIT_DONE 78`).

## Keyingi qadam / kutilayotgan qaror
1. **Claude / Egasi tasdig‘i:** Yuqoridagi **P0 → P1 → P2** tartibini tasdiqlang. Tasdiq bilan darhol **PR-1 (`/` Intro va Login sahifasi mobil/desktop tuzatishlari va tezkor kirish)** dan boshlaymiz.
2. **Savol (`QUESTION`):** Windows va Android (`android-native/ui-common`) bilan 100% bir xil dizayn muhiti uchun keyingi bosqichda `design/tokens.json` va `android-native/ui-common` (`Login.kt`, `Nav.kt`, `QTheme.kt`) ga ham PR ochishga ruxsat beriladimi yoki avval faqat `frontend/src/**` tugatiladimi?
