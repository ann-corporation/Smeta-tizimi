# Kanallar holati (2026-12-24)

Marketing agenti uchun boshlang'ich nuqta. Faqat repo va hujjatlardan olingan; kanallarning o'zi ochilmagan, shu sabab «nima chiqqani» repoda yozilmagan joyda **noma'lum**.

## Egasining qoidalari

1. Chala dizaynli mahsulot rasmi yoki videosi chiqmaydi. **Hozir UI qayta chizilmoqda** (`claude/wt32-dizayn`; egasi: «90-yillarga o'xshaydi») — u `main` ga tushmaguncha yangi skrinshot va video olinmaydi.
2. Mayda postlar ko'p bo'lmaydi: har bo'limga BITTA a'lo ovozli video.
3. Matn odam tilida, sun'iy intellekt yozgani sezilmasin.
4. Faqat odamni tizimga tortadigan post.
5. Yuborishdan oldin post Telegramda qanday ko'rinishi tekshiriladi.
6. Telegram **kanal** — faqat yangilik va versiyalar. Qo'llanma — saytda va Jarvis da. Instagram/Facebook — tizim kuchini ko'rsatadi, darslik emas.
7. **Hech narsa egasining tasdig'isiz chiqmaydi.** Haqiqiy ichki narx, kompaniya va shartnoma nomlari qoralamaga yozilmaydi; billing sirligi.

## Holat

| Kanal | Holat | Oxirgi o'zgarish | Nima to'xtagan |
|---|---|---|---|
| Bot `@qur_uz_bot` | ishlaydi | kod 2026-12-15; shu PR: ish joyi ko'rinishlari | yangi bo'limlar botga yetib bormagan edi (`ops/TELEGRAM_BOT_QAMROV.md`) |
| Kanal `@qurai_uz` | vosita tayyor, postlar tarixi noma'lum | 2026-12-14 (`/post`, `/post_ai`) | qoralama → tasdiq oqimidan keyin kontent rejasi yo'q |
| Guruh | ulangan (`TG_GURUH`): salom va spamdan himoya | 2026-12-14 | guruh uchun kontent rejasi yo'q |
| Reliz e'loni (bot) | vosita tayyor | 2026-11-19 | — |
| Facebook / Instagram | kod bor, sozlama to'liqligi noma'lum | 2026-11-17 (#601) | kontent rejasi yo'q; `META_TOKEN` egasida |
| Qo'llanma (`ops/qollanma`) | 2026-12-17 dan beri to'xtagan | 2026-12-17 (#1041) | egasi sifatni rad etgan; yangi dizayn va ovozli video kerak |
| Sayt «Nima yangi» | ishlaydi | `frontend/yangiliklar/` | — |

## Nima qayerda

- **Yangiliklar:** `frontend/yangiliklar/*.json` (`sana`, `sarlavha`, `bandlar`) → build da `frontend/scripts/yangiliklar-yigish.mjs` → `/yangiliklar.json` → saytdagi «Nima yangi», Android (`core/nazorat/Yangiliklar.kt`), botning reliz xabari (izoh bo'lmasa yuqoridagi 3 sarlavha). `frontend/yangiliklar-qoralama/` chiqmaydi. **Kanalga o'zi yuborilmaydi.** Fayl nomidagi sanalar kelajakka surilgan (2027) — nashr sanasi deb olinmasin.
- **Kanalga chiqarish:** egasi botga `/post <matn>` (yoki qoralamaga `/post` deb javob) → aynan ko'rinishi → «Chiqarish» → havola. uz va ru: `---` qatori bilan ajratiladi. ≤600 belgi, havola faqat `https://qurai.uz/...?m=tg` yoki `https://t.me/qur_uz_bot`. Kod: `functions/_shared/telegram-kanal.ts`, `telegram-guruh-kanal.ts`; API: `POST /api/telegram/kanal` (superadmin); skript: `frontend/scripts/tg-kanal.mjs`. Audit: R2 `tg-kanal/audit/`.
- **Qoralamalar:** marketing agenti `docs/marketing/qoralama-YYYY-MM-DD.md` ni `claude/marketing-qoralama` branchiga yozadi (PR «Marketing qoralamalari»). Bot bu faylni o'zi o'qimaydi — egasi matnni botga yuboradi.
- **Facebook / Instagram:** `functions/_shared/meta-graph.ts`; `post_taklif` da `tarmoqlar` va media bilan. Sozlamalar: `META_TOKEN` (sir), `META_PAGE_ID`, `META_IG_ID`, `META_GRAPH_VERSION`.
- **Qo'llanma:** `ops/qollanma/` (README, `postlar/` 36 ta matn, surat/video va `yubor` skriptlari). Qoralama faqat ko'rsatuv sifatida yuboriladi, egasi «Chiqarish» bosadi. Qaysilari chiqqani repoda qayd etilmagan (`ops/tasks/QOLLANMA-KANAL-20261216.json` — `in_progress`). `.sessiya.json` o'qilmaydi.
- **Bot hujjatlari:** `docs/ops/TELEGRAM_BOT_QAMROV.md`, `TELEGRAM_KIRISH.md`, `TELEGRAM_RELIZ.md`, `docs/architecture/TELEGRAM_BOT_V2.md`; workflowlar `.github/workflows/telegram-kunlik.yml`, `telegram-haftalik.yml`, `reliz-elon.yml`.
- **QURAI belgisi:** `docs/CHIQUVCHI_BELGI.md` (kanal postlariga qo'yilmaydi).

## Egasidan kerak

- `TG_EGASI_IDS` (egasining QURAI hisob id si) Pages sozlamasida.
- Botning kanalda «post yozish» huquqi borligini tekshirish.
- Facebook/Instagram davom etsa: `META_TOKEN` holati va sahifa.
