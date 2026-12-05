# XATO KUZATUVI: SENTRY YOKI O'Z SERVERIDAGI GLITCHTIP - DIZAYN (V1)

Holat: TAKLIF (faqat dizayn). SDK o'rnatilmaydi, DSN/sir yo'q, `package.json`/gradle/wrangler o'zgarmaydi. Vazifa: TOKEN-SENTRY-DIZAYN-20261203 (kecha dasturi 6). Muallif: Claude.
Narx raqamlari tashqi manbadan taxminiy; qaror oldidan sotuvchi sahifasida qayta tekshirilsin (§9).

## 1. Hozirgi holat (kodda tekshirilgan)
| Yuza | Hozir nima bor | Kamchilik |
|---|---|---|
| Sayt (React/Vite) | `main.tsx` ildiz `ErrorBoundary` (faqat `console.error`); `umumiy/ui/XatoChegarasi.tsx` (`SahifaChegarasi`, `PanelXatoChegarasi`); `_shared/kuzatuv.ts` (`window error` + `unhandledrejection` -> `gas('apiXatoYoz')`); `_shared/versiya.ts` (eski chunk aniqlash) | xatolar Google Apps Script jurnaliga ketadi: guruhlanmaydi, stek/release/brauzer yo'q, qidirib bo'lmaydi, ogohlantirish yo'q |
| `/api/xato` | `functions/api/xato.ts`: faqat o'z origin, 8000 bayt, GAS ga yozadi | GAS kvotasi; sessiyasiz; React render xatosi (`componentDidCatch`) bu yo'lga TUSHMAYDI |
| Pages Functions | `frontend/functions/**` (api/*, `_middleware.ts`, `_shared`), `wrangler.toml`: `nodejs_als`, smart placement, R2, AI, Service Binding `SMETA_MCP` | server xatolari faqat Cloudflare logida; yo'qolib ketadi |
| Android | `android-native` (`versionName 0.2.0`, `isMinifyEnabled = true`); Crashlytics/Sentry yo'q; global exception handler yo'q (grep) | R8 bilan stek o'qib bo'lmaydi (mapping kerak); Play Console ANR/crash dan boshqa ko'rinish yo'q |
| Desktop (`android-native/desktop`) | alohida | xuddi shunday kuzatuv yo'q |
| MCP server (`mcp/smeta-mcp`) | stdout - faqat MCP protokoli; diagnostika `process.stderr.write(... yashir(...))`, `maxfiy.ts` redaktor, `audit.ts` bazaga audit | tool xatolari markazlashmagan; stderr egasining kompyuterida qoladi |
| Monitoring | `.github/workflows/monitor.yml` (uptime -> Telegram bot) | API xato sakrashi o'lchanmaydi (workflow izohida ham yozilgan) |
| Release belgisi | `vite build` hash'li fayllar; `package.json` version `0.0.0` | release nomi/sourcemap yo'q |

## 2. Nimani yig'ish (capture)
| Yuza | Yig'iladi | Yig'ilmaydi |
|---|---|---|
| Sayt | ushlanmagan xato, `unhandledrejection`, React `componentDidCatch` (3 ta chegara), API `5xx`/tarmoq xatosi (status + yo'l shabloni), chunk yuklash xatosi (alohida teg `chunk=1`, ogohlantirish emas) | foydalanuvchi matni, forma qiymatlari, smeta/F-2 raqamlari, sessiya, URL query |
| Pages Functions | ushlanmagan istisno, RPC xato kodi (`code`), `5xx`, vaqt tugashi; teg: `api`, `rpc`, `kompaniya_id` (raqam) | so'rov/javob tanasi, `SUPABASE_KEY`, Authorization, cookie |
| Android/Desktop | crash, ANR, ushlanmagan istisno, native stek (R8 mapping bilan) | ekran tarkibi, hujjat nomlari, lokal DB |
| MCP | tool nomi + xato kodi + davomiylik; qayta yozilgan `yashir()` xabari | SQL matni, argumentlar, qator ma'lumoti |
| Performance | faqat tanlab: sahifa yuklanishi, sekin RPC (> N soniya) - sinov bosqichida | to'liq tracing (narx va PII xavfi) |
Foydalanuvchi aloqasi: faqat `user.id` = **xeshlangan** ichki raqam (tuzoq: `foydalanuvchi_id` o'zi emas, tuz bilan xesh); email, login, ism - hech qachon. `kompaniya_id` - teg (tenant bo'yicha filtr uchun), nomi emas.

## 3. PII va maxfiylikni tozalash (majburiy, ikki qatlam)
Egasi qoidalari: **pul ma'lumoti, shaxs nomi, tokenlar yig'ilmasin.**
1. **Mijozda `beforeSend` / `beforeBreadcrumb`** (SDK ichida, yuborishdan OLDIN):
   - `request.data`, `request.cookies`, `request.headers` (Authorization, Cookie, apikey) o'chiriladi; `user` = faqat xesh id.
   - URL: query va hash olib tashlanadi; `/obyekt/123/...` yo'llari shablonga (`/obyekt/:id`); `token=` (imzo/nashr QR tokeni!) qiymatlari `[tok]`.
   - Xabar matni regex: Bearer/JWT (`eyJ...`), `sb_`, `sk-`, uzun hex/base64 (> 32), telefon, email, `\d[\d\s.,]{5,}` (pul/raqam uzun) -> `[raqam]`. Bu `functions/_shared/tizim-maxfiy.ts` (`tokenJavobTozala`) va `mcp/.../maxfiy.ts` (`yashir`) mavjud qoidalari bilan MOS bo'lishi kerak - yangi regex yozilmaydi, mavjudlari umumiy modulga chiqariladi (kelajak PR; ikki nusxa emas).
   - Breadcrumb: `console` va `fetch/xhr` breadcrumb tanasi yo'q (faqat metod+yo'l+status); `ui.click` matni o'chiriladi (tugma yozuvi shaxs/summa bo'lishi mumkin).
   - Replay/skrinshot/«user feedback» - **O'CHIRILGAN** (ekranda smeta narxlari bor).
2. **Serverda (Sentry: Inbound Data Filters + Advanced Data Scrubbing; GlitchTip: o'z buyrug'i yo'q - 1-qatlam yetarli bo'lishi shart)**: `[Filtered]` qoidalari: `password|secret|token|authorization|apikey|jwt|summa|narx|jami|login|email|telefon`.
3. **Pul ma'lumoti:** xato xabarlari ichiga summa tushmasligi uchun kodda `throw new Error(\`... ${summa}\`)` ni qidirish (kelajak sinov: `grep`-qorovul) - xabarlarda raqam o'rniga kod.
4. Test: `beforeSend` sof funksiya sifatida alohida modulda, vitest bilan: JWT, summa, email, URL tokeni, `kompaniya_id` qolishi.
5. Sinov hodisasi: Sentry/GlitchTip ga «PII yo'qligi» qo'lda tekshiruv (1 hodisa) joriy etishdan OLDIN.

## 4. Namuna olish (sampling) va hajm
- Xatolar: 100% (sayt xato soni kam bo'lishi kerak), lekin **dedup**: bir xil fingerprint 1 daqiqada ko'pi bilan 5.
- Shovqin filtri (`ignoreErrors`): `ResizeObserver loop`, brauzer kengaytmalari (`chrome-extension://`), `Failed to fetch` offline holatda, `ChunkLoadError` (yangi deploy; versiya.ts allaqachon sahifani yangilaydi) - hisobda alohida teg, ogohlantirishsiz.
- Tracing: boshlang'ich `0` (o'chiq); keyin 5-10% faqat `/api/*` (savol 5).
- `maxBreadcrumbs: 20`; `attachStacktrace: true`; payload <= 8 KB (mavjud `/api/xato` chegarasiga mos).
- `/api/xato` (GAS) - SDK yoqilgandan keyin ikki yo'l 2 hafta parallel, keyin o'chiriladi (egasi qarori, savol 6).
- Rate: kompaniya/brauzer bo'yicha sessiyada <= 50 hodisa (sozlama).

## 5. Release teglash va sourcemap
- `release` = `qurai-web@<git sha qisqa>` (CI `GITHUB_SHA`); `environment` = `production` | `preview` | `dev` (dev: yuborilmaydi).
- Android: `qurai-android@<versionName>+<versionCode>`; Desktop: alohida `dist`. MCP: `smeta-mcp@<VERSIYA>` (mavjud `VERSIYA` konstantasi).
- **Sourcemap (sayt):** `vite build` da `build.sourcemap: 'hidden'` (xaritalar `dist` ga CHIQMAYDI/foydalanuvchiga berilmaydi), CI da Sentry CLI / GlitchTip (Sentry bilan mos API) bilan yuklanadi va `dist/**/*.map` yuklangach O'CHIRILADI (Pages ga yetmasin). Auth-token faqat GitHub Actions sirida, kodda emas. Hozir `vite.config.ts` da `sourcemap` yo'q - kelajak PR.
- **Pages Functions:** `wrangler`/Pages build sourcemap va release yuklash - SDK versiyasiga bog'liq; sinov PR da tekshiriladi (savol 7).
- **Android:** R8 `mapping.txt` har release da yuklanadi (`isMinifyEnabled = true` bo'lgani uchun MAJBURIY, aks holda stek o'qilmaydi); Play Console ga ham mapping yuklash alohida mavjud.
- Release gate: `release` yo'q bo'lsa hodisa `unknown` bilan chiqadi (guruhlanishni buzadi) - build paytida teg majburiy.

## 6. Cloudflare Pages Functions mosligi
- Sentry: rasmiy `@sentry/cloudflare` Pages uchun `sentryPagesPlugin` beradi (`functions/_middleware.ts` ga ulanadi) va Workers/Pages ni qo'llaydi; `nodejs_als` flagi (`wrangler.toml` da bor) kerak, bor. Cheklov: har so'rovda `flush` (ctx.waitUntil), CPU/vaqt cheklovi; mavjud `_middleware.ts` (eski-host yo'naltirish) bilan zanjir tartibi sinaladi.
- GlitchTip Sentry SDK bilan mos (Sentry ingestion protokoli): bir xil `@sentry/*` SDK, faqat DSN boshqa host. Mos bo'lmagan qismlar (sinaladi): Sentry'ning yangi xususiyatlari (replay, profiling, ba'zi performance), Advanced Data Scrubbing.
- Service Binding `SMETA_MCP` orqali o'tgan so'rov: trace propagation (sentry-trace sarlavhasi) - tracing yoqilsa; hozir yo'q.
- Pages Functions da `Date.now()`/uzoq setTimeout cheklovlari: SDK ichida; qo'shimcha ish yo'q.
- Frontend `@sentry/react` + `ErrorBoundary` ni mavjud 3 ta chegara ichiga `captureException` qo'shish bilan (yangi chegara yaratilmaydi, mavjud `XatoChegarasi` kengaytiriladi - AGENTS §6.3).
- Bundle hajmi: SDK ~ qo'shimcha o'nlab KB gzip; Replay/Tracing integratsiyalari qo'shilmaydi; dinamik `import()` bilan kechiktirib yuklash (mavjud tez yuklash qoidasi: `main.tsx` til lug'ati keyin).
- DSN: ommaviy qiymat (brauzerga tushadi) - sir emas, lekin proyektlar alohida (web, functions, android, mcp) va **ingest rate limit** shu yerda. Sozlama Cloudflare/GitHub da egasi tomonidan (bu hujjatda YO'Q).
- Maxfiylik: ma'lumot rezidenti. Sentry SaaS - AQSh/EI (US yoki DE region tanlanadi); GlitchTip o'z serverida. O'zbekiston qonunchiligi shaxsiy ma'lumotni saqlash joyi bo'yicha talab qo'yishi mumkin - PII baribir yig'ilmaydi (§3), lekin egasi/yurist tasdig'i (savol 3).

## 7. Sentry vs GlitchTip taqqoslash
| Mezon | Sentry (SaaS) | GlitchTip (o'z serveri) |
|---|---|---|
| Joriy etish tezligi | soatlar, boshqarish kerak emas | server + Postgres (v4: Redis shart emas) + yangilash + zaxira; kunlar |
| Xarajat | bepul daraja (kichik kvota, ~5 ming xato/oy, 1 foydalanuvchi) -> pullik Team (taxminan 26 USD/oy dan, kvotaga qarab) | dastur bepul (MIT); VPS ~ 5-12 USD/oy + ish vaqti (egasining/operatorning vaqti - yashirin narx) |
| Hajm (bizda ~ kam foydalanuvchi) | kvota tez tugamasligi uchun dedup/ignore kerak | kvota yo'q, diskka bog'liq |
| SDK | rasmiy | Sentry SDK bilan mos; DSN almashtirib o'tish oson (SDK kodi bir xil) |
| Xususiyat | to'liq: replay, performance, release health, kuchli alert, data scrubbing | asosiy: xato guruhlash, release, sourcemap, uptime, oddiy performance |
| Maxfiylik | uchinchi tomon serverida (PII filtri majburiy) | o'z nazoratimizda |
| Ishonchlilik | Sentry kafolati | biz javobgarmiz (zaxira, disk, yangilash, kuzatuv) - xato kuzatuvchi o'zi yiqilsa yo'q bo'ladi |
| Android/Desktop | Android SDK bor (NDK, ANR, R8 mapping) | Sentry SDK mos, lekin xususiyat sinaladi |
| Bizning jamoa | bitta egasi + agentlar; operator vaqti tanqis | qo'shimcha infra yuki - tanqis resurs |
Eslatma: GlitchTip o'z VPS da Pages/Cloudflare ichida emas - alohida server kerak (O'zbekistondan kechikish: xato yuborish asinxron, ahamiyatsiz).

## 8. Tavsiya
**Boshlash: Sentry SaaS bepul daraja (yoki eng arzon Team), PII-filtr + dedup bilan; mijoz kodi Sentry SDK da yoziladi. Hajm yoki maxfiylik muammosi chiqsa - DSN ni o'z serveridagi GlitchTip ga almashtirish (SDK kodi o'zgarmaydi).**
Sabab: jamoada operatsion resurs tanqis (egasi ko'p ishni qo'lda boshqaradi: «tizim yiqildi» ko'rsatkichining o'zi yiqilmasligi kerak), SaaS bilan 1 kunda ishga tushadi, SDK mosligi sababli GlitchTip ga ko'chish arzon (qaytib bo'ladigan qaror). Agar egasi uchun ma'lumot rezidenti yoki oylik narx hal qiluvchi bo'lsa - GlitchTip birinchi variant.

## 9. Joriy etish bosqichlari (kelajak PR lar)
1. Egasi: §10 savollari, tarif/hosting tanlovi, loyiha va DSN larni yaratish (sir sifatida GitHub/Cloudflare da; repo ga yozilmaydi).
2. PR-A (sayt, faqat shu): `beforeSend` modul + vitest, `@sentry/react` dinamik init, mavjud 3 chegaraga `captureException`, `vite sourcemap:'hidden'` + CI yuklash, i18n (foydalanuvchiga ko'rinadigan matn o'zgarmaydi).
3. PR-B (Pages Functions): `sentryPagesPlugin` middleware zanjiriga, `kompaniya_id`/`api` teglar, tozalash.
4. PR-C (Android/Desktop): crash+ANR, mapping yuklash, global handler; gradle build + test.
5. PR-D (MCP): faqat tool xato kodi + `yashir`; stdout ga TEGMASLIK (MCP protokoli) - SDK stderr/HTTP orqali.
6. Sinov: 1 hafta `preview` muhitida; PII qo'lda tekshiruv; kvota o'lchovi; keyin production.
7. `/api/xato` (GAS) va `kuzatuv.ts` ni olib tashlash - 2 hafta parallel, keyin.
8. Ogohlantirish: yangi xato turi / xato sakrashi -> mavjud Telegram bot (`monitor.yml` yo'li); webhook sozlamasi egasi tomonida.
Qaytarish: DSN ni bo'sh qoldirish = SDK o'chiq (init yo'q), kod o'zgarishsiz.

## 10. Egasiga savollar (raqamli)
1. Sentry SaaS (tez, boshqaruvsiz) yoki o'z serveringizda GlitchTip (arzon/nazorat, lekin server va zaxira sizda)?
2. Oylik byudjet chegarasi (so'm yoki USD)? Bepul daraja kvotasi tugasa to'lanadimi yoki hodisalar kesiladimi?
3. Ma'lumot joyi (rezident) talabi bormi: xorijiy SaaS serveriga (hatto PII siz xato izlari) ruxsat berasizmi?
4. Qaysi yuzalardan boshlaymiz (tavsiya: sayt, so'ng Pages Functions, keyin Android, so'ng MCP)?
5. Performance/tracing kerakmi (sekin RPC ko'rish) yoki faqat xatolar?
6. Eski GAS jurnali (`/api/xato`) 2 hafta parallel yuritilib o'chirilsinmi?
7. Pages Functions uchun sinov muhiti (preview) ruxsat etiladimi (build sozlamalariga tegmasdan)?
8. Ogohlantirish kimga/qayerga: Telegram bot (mavjud) yoki email?
9. Foydalanuvchi aloqasi: xeshlangan ichki id va `kompaniya_id` tegi yetarlimi (ism/email hech qachon)?
10. Android: Crashlytics (Google) o'rniga Sentry ham yetarlimi yoki ikkalasi?
11. Kim xatolarni ko'radi/hal qiladi (siz, agent, boshqa) - kunlik navbat?
12. Saqlash muddati (30/90 kun) va xatolarni o'chirish talabi?
