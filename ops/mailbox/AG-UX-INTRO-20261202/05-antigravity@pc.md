# [READY] PR-2: AdminShell topbar, mobil selektor kengligi va modal to'qnashuvi

**Branch:** `antigravity/ux-pr2-shell-topbar`
**Base:** `origin/main` (`13e90935`)
**Hajm:** 9 ta kod fayli (`53+ / 35-`), `<= 600` qator limiti ichida

## Qilingan o'zgarishlar (P0)
1. **Ikki modal ustma-ust chiqish poyga holati bartaraf etildi:** `AdminShell.tsx` da `tanlovQuery.isPending || modullarOchiq` holati kuzatilib `<QollanmaBoshqaruv bloklangan={modullarKutmoqda} />` ga uzatildi. `ModullarimBirinchi` yuklanayotganda yoki ochiq turganda avtomatik `QollanmaOyna` ochilmaydi va keyinroq bloklansa o'zini yopadi (`ModullarimBirinchi.tsx`, `QollanmaKarta.tsx`, `AdminShell.tsx`).
2. **Mobil (`375px`) yuqori paneldagi siqilgan kompaniya selecti tuzatildi:**
   - Oddiy veb-brauzerda `<768px` da `os-yuza-wrap` (`QURAI · Sayt`) yashirildi (`[data-embed]` ichida saqlanadi), natijada `KompaniyaTanlagich` +100px joy oldi; `select` eni `15px` (`| ▾`) dan **`146px`** (`ish-joylarim`) va **`104px`** (`f2-tayyorlash`) ga kengaydi (`mobil.css`, `KompaniyaTanlagich.tsx`).
   - `.relative:has(select)` selektori bilan `+` (`IshJoyiAmallari`) tugmasi emas, faqat `<select>` konteyneri cho'ziladigan qilindi; `overflow: hidden` olib tashlanib `+` menyusi kesilib qolishi tuzatildi (`mobil.css`).
   - `.os-menu-button` mobil ekranlarda markazlashtirildi (`inline-flex; align-items: center; justify-content: center`) (`AdminShell.tsx`, `mobil.css`).
3. **Desktop/Laptop (`1280px` / `1440px`) yuqori panel tozalandi:**
   - `AkkauntTugmasi.tsx` ichidagi takrorlanuvchi kompaniya chipi olib tashlandi; kompaniya+rol to'liq ma'lumoti `title` atributi va ochiladigan menyuda saqlandi, tugma kengligi `max-w-[300px]` -> `max-w-[190px]` ga ixchamlandi (`<1536px` da ixcham avatar pill).
   - Yordam tugmalari (`NimaYangiBelgi`, `KursYordam`, `QollanmaBoshqaruv`) yagona ixcham guruhga olindi; `<1536px` (`<2xl`) kenglikda `OrqaOldinga`, `Ish joyi:` matnli yorliq va `YuzaBelgisi` matni berkitilib, asosiy panel bir qatorga keltirildi (`ish-joylarim`: `barH: 50px` `1440/1280/768` da) (`AdminShell.tsx`, `YuzaBelgisi.tsx`, `PTOWorkspaceContext.tsx`, `firuza.css`).

## O'zgartirilgan fayllar
- `frontend/src/admin/AdminShell.tsx`
- `frontend/src/components/akkaunt/AkkauntTugmasi.tsx`
- `frontend/src/components/brend/YuzaBelgisi.tsx`
- `frontend/src/components/modullarim/ModullarimBirinchi.tsx`
- `frontend/src/components/qollanma/QollanmaKarta.tsx`
- `frontend/src/dizayn/firuza.css`
- `frontend/src/dizayn/mobil.css`
- `frontend/src/umumiy/kontekst/KompaniyaTanlagich.tsx`
- `frontend/src/umumiy/kontekst/PTOWorkspaceContext.tsx`

## Tekshiruv natijalari (oxirgi tahrirdan keyin)
- `node scripts/site-i18n.mjs --check`: `site-i18n: mos` (`exit 0`)
- `vitest run src/components/qollanma src/umumiy/kontekst/PTOWorkspaceBar.test.tsx src/dizayn src/components/akkaunt`: `10 passed (10)`, `62 passed (62)` (`exit 0`)
- `tsc -p tsconfig.app.json --noEmit`: `exit 0`
- `tsc -p tsconfig.functions.json --noEmit`: `exit 0`
- `vite build`: `✓ built in 2.73s` (`exit 0`)
- Playwright (`vite preview` + Chrome, `d1440`, `d1280`, `t768`, `m375`, `firuza` + `ganch`):
  - Birinchi kirish modal ketma-ketligi (`/admin/fakt?obyekt=101`, `versiya=0`): `dialogCount: 1` (`modullar: true, qollanma: false`).
  - Barcha 12 viewport/route/tema kombinatsiyasida `overflowX: 0`, mobil topbar `barH: 53px`, `ish-joylarim` topbar `barH: 50px`.

## Navbatdagi PR (Claude reviewdan so'ng yoki ruxsat bilan)
PR-3 tayyorlashga tayyor: `IshJoylarim.tsx` mobil 2-qatorli karta (`|` qisqarishini yo'qotish), `Bugun.tsx` (`<Sahifa>` pariteti), `RuxsatGuard.tsx` / `QoshilSahifa.tsx` Ganch yorug' tema tokenlari. Protokol bo'yicha bir vaqtda `<= 2` ochiq PR (PR-1 + PR-2) cheklovi sabab PR-3 ni boshlash/push qilishdan oldin review kutilmoqda.
