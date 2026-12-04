# [READY] PR-1: Kirish va Intro (`/`) responsive, tema va oqim tuzatishlari

**Branch:** `antigravity/ux-pr1-intro-kirish`
**Base:** `origin/main` (`13e90935`)
**Hajm:** 4 ta kod fayli (`83+ / 41-`), qat'iy `<= 600` qator limiti ichida

## Qilingan o'zgarishlar (P0)
1. **Kirish kartasi (`#entry-account`) darhol Hero ostiga chiqarildi:** Yangi foydalanuvchi 12 ta sahifa pastga tushmasdan birinchi scroll'da `Kirish / Ro'yxatdan o'tish` formasini ko'radi; Hero'da esa `Tizimga kirish` ikkilamchi tugmasi qo'shildi (`PublicEntry.tsx`, `public-entry.css`).
2. **Kirgan holatda header dublikat CTA olib tashlandi:** `kirgan=true` bo'lganda header'da bitta asosiy `Boshqaruv paneliga o'tish` tugmasi qoladi; `<=760px` mobilda ham ko'rinadigan qilib va `<=560px` da siqilmasligi sozlandi (`PublicEntry.tsx`, `public-entry.css`).
3. **Hero scroll uzunligi va anchor offset:** `.entry-hero-scroll` `205vh` -> `135vh` ga tushirildi; barcha `[id^="entry-"]` bo'limlariga `scroll-margin-top` qo'shildi. Hero tugmalari `1440px` kenglikda bir qatorda chiroyli joylashishi ta'minlandi (`public-entry.css`).
4. **Mobil Qo'llanma tugmasi to'qnashuvi va koordinatasi bartaraf etildi:** `.entry-help-toggle` mobilda `right: 78px` o'rniga `right: 12px` ga tuzatildi va `IntersectionObserver` (`data-acc-visible="true"`) orqali `#entry-account` ko'ringanda yashiriladi — endi `Kod yuborish →`, `Windows 0.2.6`, `Android 0.1.21` ustini yopmaydi (`PublicEntry.tsx`, `public-entry.css`).
5. **Ganch (yorug' tema) `/` sahifasida to'liq qo'llandi va Reveal poligi yumshatildi:** `:root[data-mavzu="ganch"] .public-entry` qo'shildi; `Reveal.tsx` threshold `0.2` -> `0.05` (`04` modul kartasi xiralashib qolmaydi).
6. **Kirish tiles inline style'lardan klasslarga ko'chirildi:** `KirishSahifa.tsx` da `.entry-auth-tiles`, `.entry-auth-tile` va `[aria-pressed="true"]` Firuza accent chegarasi ishlatildi.

## O'zgartirilgan fayllar
- `frontend/src/components/public-entry/PublicEntry.tsx`
- `frontend/src/components/public-entry/intro/Reveal.tsx`
- `frontend/src/components/public-entry/public-entry.css`
- `frontend/src/kirish/KirishSahifa.tsx`

## Tekshiruv natijalari (oxirgi tahrirdan keyin)
- `node scripts/site-i18n.mjs --check`: `site-i18n: mos` (`exit 0`)
- `vitest run src/kirish src/components/public-entry src/dizayn`: `13 passed (13)`, `156 passed (156)` (`exit 0`)
- `tsc -p tsconfig.app.json --noEmit`: `exit 0`
- `tsc -p tsconfig.functions.json --noEmit`: `exit 0`
- `vite build`: `✓ built in 2.57s` (`exit 0`)
- Playwright (`vite preview` + Chrome, `d1440`, `d1280`, `t768`, `m375`, `firuza` + `ganch`, `guest` + `kirgan`): 10/10 ssenariy `overflowX: 0`, `headerH: 64`, `helpVisible: false` (`m375` `#entry-account` ustida).
  - Eslatma: `node ops/governance-check.cjs` ishlatilganda `origin/main` dagi oldindan mavjud parallel lock ziddiyatlari (`TENDER-V1` vs `TRANSPORT-V1`, `C11-WAREHOUSE`) sabab `GOV=1` chiqadi; PR-1 faqat `frontend/src/**` ichida ishlaydi.

## Keyingi qadam
PR-2 (`antigravity/ux-pr2-shell-topbar`) ishini parallel davom ettiryapman (`ModullarimBirinchi` + `QollanmaBoshqaruv` modal to'qnashuvi va `AdminShell` desktop/mobil topbar).
