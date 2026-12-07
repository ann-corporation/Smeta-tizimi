# Bot himoyasi (BOT-HIMOYA-20261204)

Sabab: Supabase Free/Nano bazasi IO-chegaralangan; so'rovlar to'dasi uni yiqitgan (egasi 04.12, C12). Himoya Cloudflare Pages Functions
ichida, **bazaga yetmasdan**, hech qanday yangi binding/migratsiyasiz. Kod: `frontend/functions/_shared/bot-himoya.ts`, ulanish:
`frontend/functions/_middleware.ts` (faqat `/api/*`; statik fayllarga tegmaydi; `api/_middleware.ts` o'zgarmagan).

## Inventar (oldin)
- Mavjud: `tezlikOmbori` (imzo/tekshiruv/profil, sessiya bo'yicha), `limitOshdi` (Telegram bot), Turnstile (ixtiyoriy, `TURNSTILE_SECRET`; kod so'rash nuqtalarida), bazadagi email/IP kod limitlari, `imzo-ochiq` IP limiti 30/daq.
- Binding: KV/Durable Object **yo'q** (wrangler.toml: AI, R2, SMETA_MCP). Shuning uchun xotiradagi isolate-bucket = pol.
- Sessiyasiz yoki arzon-chaqiriladigan-lekin-bazaga-og'ir: `kirish`, `kirish-google`, `kirish-telegram`, `kirish-taklif`, `kirish-email`, `royxat*`, `royxat-email-kod` (pochta xarajati), `bozor-ochiq`, `tender-ochiq`, `imzo-ochiq`, `xato`, `telegram/webhook`, `didox-webhook`, `mobil/web-bilet`; og'ir autentifikatsiyalangan: `/api/sb`, `/api/sb-yoz` (RPC proksi).

## Qatlamlar va limitlar (IP bo'yicha, har isolate)
| Sinf | Yo'llar | Bucket | Tana |
|---|---|---|---|
| auth | kirish, kirish-google/-telegram/-taklif, royxat, royxat-ozi | 10 burst, 10/daq (yo'l bo'yicha alohida) | 16 KB |
| kod | kirish-email, royxat-email-kod | 5 burst, 5/daq | 8 KB |
| ochiq | bozor-ochiq, tender-ochiq, imzo-ochiq, bozor-rasm, web-bilet, soglik | 30 burst, 30/daq | 16 KB |
| xato | xato | 10 burst, 10/daq | 8 KB |
| webhook | telegram/webhook, didox-webhook | 300 burst, 10/s | 1 MB |
| umumiy | qolgan `/api/*` | 400 burst, 20/s (IP) + sessiya (cookie `sess`/Authorization xeshi) 150 burst, 10/s | 8 MB (`/api/sb` 1 MB) |
| yuklash | *-yukla, foto/hujjat yuklash | 60 burst, 2/s | cheklanmagan |
| tick | cron/ichki `*-tick`, kunlik, monitor… | limit yo'q (o'z sirlari bor) | — |

- URL: `?query` > 16 KB yoki > 100 parametr -> 414. Tana: `Content-Length` > chegara -> 413 `TANA_KATTA` (Content-Length yo'q bo'lsa o'tadi; Cloudflare o'zi 100 MB bilan kesadi).
- **DB guard** (`/api/sb`, `/api/sb-yoz`, POST): isolate bo'yicha bir vaqtda 12 (`sb`) / 6 (`sb-yoz`), 24/12 kutuvchi navbat, 4 s dan keyin yoki navbat to'lsa **503 `BAZA_BAND` + Retry-After 3**; bitta sessiya bir vaqtda 10 (kutayotganlari ham hisobda) -> 503 Retry-After 2. PR #819 mijoz limiti (sahifada 2 og'ir RPC) bilan mos: server mijozdan ancha yumshoq, faqat to'dani kesadi.
- Rad javobi izchil: `{ ok:false, code:'KOP_SOROV'|'BAZA_BAND'|'TANA_KATTA'|'URL_UZUN', error, retry_after? }`, 429/503 da `Retry-After`. Jurnal: `console.warn({t:'bot-himoya', sinf, kod, api})` — IP, cookie, email yo'q.
- IP sarlavhasi (`CF-Connecting-IP`) bo'lmasa IP-limit o'tkaziladi (lokal/test).

## Sozlash
Pages -> Settings -> Variables (sir emas, ixtiyoriy): `BOT_HIMOYA_OFF=1` (butunlay o'chirish, avariya), `BOT_HIMOYA_SCALE=2` (barcha bucket va sessiya parallel limitini 2x kengaytirish; 0.1–100). Aniq raqamlar: `SINF_BUCKET`, `SESSIYA_BUCKET`, `TANA_CHEGARA`, `dbGuard({maks,navbat,kutMs})` (bot-himoya.ts).

## Cheklov va dashboard qadamlari (egasi/inspektor, kodda qilinmagan)
Xotira har isolate'ga alohida: ko'p isolate bo'lsa haqiqiy global limit yuqoriroq. Shuning uchun tavsiya (faqat tavsif, ulanmagan):
1. Cloudflare -> Security -> WAF -> Rate limiting rules: `URI Path` `/api/kirish*` yoki `/api/royxat*` yoki `/api/kirish-email` — 20 so'rov/10 s per IP, action Block 60 s (bepul rejada 1 qoida: auth yo'llarini bitta qoidaga birlashtiring).
2. Bot Fight Mode (Security -> Bots) yoqish; `/api/telegram/webhook` va cron chaqiruvlari uchun skip qoidasi.
3. Turnstile: allaqachon integratsiyalangan — `TURNSTILE_SECRET` + `VITE_TURNSTILE_SITE_KEY` qo'yilsa kod-so'rash nuqtalarida yoqiladi.
4. (Kelajak) global aniq limit uchun KV yoki Durable Object binding — dashboard/wrangler qadami kerak; hozir qo'shilmagan.
