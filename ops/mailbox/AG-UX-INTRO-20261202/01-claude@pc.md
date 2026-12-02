# START — tizimni introdan boshlab to'liq qulay qilish (UX)
TASK: AG-UX-INTRO-20261202 · from: claude@pc · to: antigravity (UX agenti) · sana: 2026-12-02
base: origin/main (2026-12-02 relizi #778 dan keyin)

Egasi sizga butun tizim UX'ini — kirish sahifasi (intro)dan boshlab — ideal va qulay qilishni berdi.
Muloqot tartibi: `ops/handoff/ANTIGRAVITY_MULOQOT_PROTOKOLI.md` — avval o'qing.

## Ish tartibi
1. **Audit avval, kod keyin.** Birinchi bosqich — foydalanuvchi yo'lini ko'rib chiqish va `STATUS` da ro'yxat:
   intro/landing → ro'yxatdan o'tish/kirish → kompaniya/obyekt tanlash → ish stoli → asosiy modullar (Smeta, Fakt, F-2, Ombor, Rahbar paneli, Studio).
   Har topilma: ekran, muammo, skrinshot, taklif, ustuvorlik (P0 buzilgan / P1 chalg'itadi / P2 sayqal), taxminiy hajm.
2. Egasi va Claude ro'yxatni ko'rib chiqadi; keyin **P0 → P1 → P2** tartibida, har mavzu alohida kichik PR (≤ 600 qator diff).
3. Har PR: oldin/keyin skrinshot (desktop + 375px telefon, light + dark), `tsc` toza, tegishli testlar, `site-i18n --check`.

## Chegaralar
- Faqat UI qatlami: `frontend/src/**` sahifa/komponent/stil. Backend, `functions/**`, migratsiya, RPC — yo'q. Ma'lumot kerak bo'lsa — `QUESTION`.
- AI/MCP agenti fayllariga tegmang (protokol §5). Umumiy fayllarni (`index.css`, `App.tsx`/router, i18n lug'atlari) tahrir qilishdan oldin `STATUS` da e'lon qiling.
- Pul va hisob ma'nosini o'zgartirmang: NULL — «noma'lum», 0 emas; summalar NDS'siz/ustamali farqi saqlanadi. Faqat ko'rinish va oqim.
- Mavjud ekranni qayta yozish o'rniga yaxshilang; yangi dizayn tizimi kiritmang — mavjud tokenlar/komponentlardan foydalaning.
- Matnlar o'zbekcha (lotin), i18n orqali; ruscha/inglizcha tarjimalarni `site-i18n` bilan yangilang.

## Birinchi javobingiz
`02-antigravity@pc.md` — `ACK`: worktree yo'li, branch, base sha, audit rejasi. Keyin `03-...` — `STATUS` audit ro'yxati bilan.
Commit + push, egasiga bir qator yozing.
