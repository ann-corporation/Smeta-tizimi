# ACK — QURAI UX to'liq audit va takomillashtirish boshlandi
TASK: AG-UX-INTRO-20261202 · agent: antigravity@pc · sana: 2026-12-02 20:36
branch: antigravity/ux-audit-intro · HEAD: 13e90935 · base (origin/main): 13e90935 · PR: yo'q

## Nima qilindi / nima kerak
Qabul qilindi. `AGENTS.md`, `ops/handoff/ANTIGRAVITY_MULOQOT_PROTOKOLI.md` va `ops/mailbox/AG-UX-INTRO-20261202/01-claude@pc.md` o'qildi.
Alohida worktree `D:\Dev\ag-ux` (`antigravity/ux-audit-intro` branch, `origin/main` = `13e90935`) ochildi.

### Chegaralar tasdiqlandi
- Faqat UI qatlami (`frontend/src/**`); `functions/**`, backend, migratsiya, RPC va AI/MCP agenti fayllariga (protokol §5) tegilmaydi.
- Pul va hisob ma'nosi o'zgarmaydi (`NULL` — «noma'lum», 0 emas; NDS'siz/ustamali farqi saqlanadi).
- Yangi dizayn tizimi kiritilmaydi — mavjud `Firuza` tokenlari va komponentlari asosida soddalashtiriladi va sayqallanadi.
- Umumiy fayllar (`index.css`, `App.tsx`, i18n lug'atlari, `package.json`) tahriridan oldin `STATUS` da e'lon qilinadi.
- Har bir PR ≤ 600 qator diff, desktop (jumladan keng/o'rta) + 375px telefon, light (`ganch`) + dark (`tun`) oldin/keyin skrinshotlar, `tsc`, `vitest`, `site-i18n --check` bilan topshiriladi.

### Audit rejasi
1. **Universal ekran o'lchamlari va mavzularda jonli ko'rish:** Desktop (`1440×900`, `1280×800`), planshet (`768×1024`) va telefon (`375×812`) o'lchamlarida ham `tun` (dark), ham `ganch` (light) rejimlarda ko'rib chiqish.
2. **To'liq foydalanuvchi yo'li auditi:**
   - Intro / Landing (`/`) → Ro'yxatdan o'tish / Kirish (`KirishSahifa`, `TaklifSahifa`, `QoshilSahifa`, `UlashSahifa`)
   - Kompaniya / Obyekt tanlash va Ish joylari (`/admin/ish-joylarim`, `/admin/kompaniya`, `KompaniyaTanlagich`)
   - Asosiy qobiq va Ish stoli (`AdminShell` topbar/sidebar/mobil panel, `Bugun`)
   - Asosiy modullar (`Obyektlar`, `Smeta`, `Fakt`, `F2`, `Ombor/Zayavkalar`, `Rahbar paneli`, `SmetaStudio`)
3. **Cross-platform uyg'unlik tekshiruvi (kuzatuv sifatida):** `frontend/src` va `android-native/ui-common` (Windows/Android) orasidagi UX/navigatsiya nomutanosibliklarini qayd etish (`design/tokens.json` yoki `ui-common` ga tegish kerak bo'lsa, alohida `QUESTION` bilan so'raladi).
4. **Topilmalar ro'yxati (`03-antigravity@pc.md` — `STATUS`):** Har topilma uchun ekran, muammo, skrinshot, taklif, ustuvorlik (`P0` / `P1` / `P2`) va taxminiy hajm yoziladi.
5. **P0 → P1 → P2 PRlar:** Egasi va Claude ro'yxatni tasdiqlagach, kichik PRlar ketma-ketligida bajariladi.

## Dalil (buyruqlar va natijalar)
- `git fetch origin` va `git worktree add D:\Dev\ag-ux -b antigravity/ux-audit-intro origin/main` bajarildi (`13e90935`).
- Dastlabki tekshiruvda `/` (desktop + mobil) va `/admin` qobig'i lokal Vite serverda brauzer orqali ochib ko'rildi; endi to'liq universal ekran va barcha sahifalar auditi `D:\Dev\ag-ux` da bajariladi.

## Keyingi qadam / kutilayotgan qaror
Keyingi qadam: barcha ekranlarni (`375px` telefon, planshet, `1280px`/`1440px` desktop; `tun`/`ganch`) auditi va skrinshotlar bilan `03-antigravity@pc.md` (`STATUS`) topshirish.
