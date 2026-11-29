# QURAI kritik tuzatishlari

30-noyabr 2026, Toshkent vaqti. Branch `codex/hujjat-navbat-barqarorligi` asosida. Production holati o‘qish orqali tekshirildi. Ushbu branch sinovlari lokal muhitda bajarildi.

## Dalillar va qamrov

| Oqim | Ildiz sabab va o‘zgarish | Dalil |
| --- | --- | --- |
| Navbat | Ishlovchi bir nechtasini oldindan band qilgan. Vaqt budjeti tugaganda ishlov ko‘rmagan qatorlar ham xato bo‘lib qolgan. Endi har siklda bitta olinadi, amaldagi band vaqti yakunlashda tekshiriladi va uzilgan ishlar cheklab tiklanadi. | 64 ishchi, 100 kompaniya, 1 000 noyob ish, parallel chegaralar 8 va kompaniyaga 2. Bandlikni tiklash indeksi ayni 30 qatorni qaytardi. |
| Paket tayyorlash | Har tayyorlash so‘rovi faol F‑2'ni qayta yasashga belgilab, xato backoff’ini qisqartirgan. Endi mavjud navbat o‘z versiyasini saqlaydi. Veb server 202 qaytaradi va fon ishlovchisini topshiradi. | Bir paytda 20 ta PostgreSQL tayyorlash so‘rovi ishlanayotgan, tayyor va terminal ishlarni hamda backoff’ni saqladi. Bitta yangi ish qo‘shildi. |
| Tarixiy F‑2 | Eski import bitta tranzaksiyaga juda ko‘p navbat satrini olgan. Ko‘chirish navbat bo‘shaganda kichik partiyada ketadi. | Lokal PostgreSQL'da 24 + 24 + 4, mavjud ish ustiga yozilmadi. |
| Fayl va ZIP | Tayyor F‑2 generator kirishiga bog‘langan va eski yoki qisman yig‘ilgan fayl qaytishi mumkin bo‘lgan. Ruxsat hamda joriy versiya tekshiriladi va tayyor F‑2 uchun R2 yo‘li tanlanadi. Chala ZIP xato qaytaradi. | Band generator yonida 300 parallel F‑2 API so‘rovi 200 qaytardi. R2 va token servisi taqlid qilingan. Sayt, Telegram va MCP paket regressiyalari o‘tdi. |
| F‑3 qoralama | Joriy smeta va shartnoma baseline’i alohida manbadan olinadi. Bog‘langan F‑2 o‘zgarsa qoralama hisob va fayl eskiradi. Qayta hisob manba versiyasi va hash bilan bir operatsiyada tekshiriladi. | SQL sinovida o‘zgargan manba, tasdiqlangan F‑3 va yuborilgan hisob-faktura rad etildi. Savdo F‑3 generatoridan ikkinchi svod chaqiruvi olib tashlandi. |
| F‑2 hisob va Excel | MCP preview alohida TypeScript hisobiga suyangani uchun transport va akt podvali ajralgan. Endi preview va saqlash bir SQL hisobini ishlatadi. Qoralama Excelida amaldagi resurs sarfi, portfelda haqiqiy 0, manfiy va NULL farqlanadi. | MCP va frontend regressiyalari o‘tdi. Real 825-akt va 16 aktli lot summalari qayta o‘lchanishi kerak. |
| Versiya ko‘chirmasi | `t2_f2_versiya_kochirma_v1` har nishon uchun bir xil CTE’ni takror skan qilgan. Akt ID’lari oldindan bir marta guruhlanadi. | 12 000 test satri, butun JSON xeshi bir xil. Manfiy summa, NULL, array takrori va mos kelmagan qatorlar bor. |
| Ombor | Import previewida aniq birlik nomuvofiqligi, shubhali katta miqdor va bir hujjat doirasidagi tafovutlar ko‘rsatiladi. | Import sinovlari o‘tdi. Skladni mustaqil hisob-faktura qatorlari bilan solishtirish keyingi tekshiruvda qolgan. |

### O‘lchovlar

| Sinov | Oldin | Keyin |
| --- | --- | --- |
| Navbatda muddati o‘tgan ishlar, 100 030 satr | 0,674 ms, 107 blok | 0,033 ms, 2 blok |
| F‑2 versiya ko‘chirmasining aktlar guruhi, 12 000 satr | 3 993,361 ms | 101,670 ms |
| Navbat, 1 000 ta ish | Bir xil eski variant uchun parallel o‘lchov olinmagan | 5,305 s, claim p95 19,42 ms, takror yo‘q |
| Tayyor F‑2 API, 300 parallel so‘rov, generator 300 ms band | 300/300 HTTP 200, p95 337,70 ms | 300/300 HTTP 200, p95 39,95 ms |

Bular lokal sinov o‘lchovlari. API taqqosida `f2e9fd41` va reliz nomzodiga bir xil 300 so‘rov, band slot va taqlid qilingan servislar berildi. SQL optimallashtirish raqami izolyatsiyadagi CTE’ga tegishli. Butun production RPC va tarmoq javobini stagingda alohida o‘lchash kerak. PostgreSQL yuklama testida Excel, Supabase HTTP va R2 ishlashi hisobga kiritilmagan.

```bash
npm ci --ignore-scripts --prefix mcp/smeta-mcp
node ops/hujjat-navbat-yuklama.mjs
QURAI_DOC_TEST_METRICS=1 npm --prefix frontend test -- --no-file-parallelism --reporter verbose functions/api/hujjat-yarat-tayyor.test.ts functions/api/hujjat-paket-tayyorla.test.ts
npm --prefix frontend run typecheck:functions
npm --prefix mcp/smeta-mcp test
npm --prefix mcp/smeta-mcp-remote test
```

PostgreSQL dasturlari `pg_config` orqali yoki `QURAI_TEST_PG_BIN` bilan ko‘rsatiladi. Skript o‘z lokal test klasterini ochadi. API sinovida vaqtlarni chiqarish uchun `QURAI_DOC_TEST_METRICS=1` ishlatiladi.

### Jonli kuzatuv

- So‘nggi 24 soatlik Supabase edge logida HTTP 522, jumladan `t2_men_v1` 16 ta, `t2_hujjat_yangila_ol_v2` 7 ta, `t2_hujjat_yangila_backfill_v1` 3 ta va `t2_bildirishnoma_tg_navbat_v1` 3 ta. Shu filtrlarda 500 va 503 ko‘rinmadi. Cloudflare Worker loglari va R2 telemetriyasi bu o‘lchovga kirmagan.
- PostgreSQL va Smeta MCP o‘qishlari ulanish timeoutiga uchradi. Joriy baza hajmi, CPU, IO, pool bandligi, query plan, bloklanish va 522 ichki sababi yopilmagan. Eski auditdagi 553 MB va 25 s tarixiy qiymatlar bo‘lib qoladi. Bo‘sh Postgres logi hodisa yo‘qligini tasdiqlamaydi. Ulangan Supabase loyihasi PostgreSQL 17.6'da. Staging loyihasi ko‘rinmadi, asosiy yuklama sinovi lokal PostgreSQL 18.7'da o‘tdi.
- `t2_mindmap_grafi_v4`, `t2_rahbar_panel_v1`, `t2_f2_portfel_v1`, `t2_f2_portfel_summa_v1`, `t2_nakopitelniy_v2`, `t2_daraxt`, `t2_qator_holat` va kesh ishlovchisiga o‘zgarish kiritishdan avval parametrlar bo‘yicha joriy reja va natija tengligi kerak. Indekslar global ogohlantirish asosida o‘zgartirilmagan.
- Git bazasida eski `FaylMenejer` o‘rnini `HujjatMaydoni` egallagan. F‑2 yaratishda bitta faol shartnomani avtomatik tanlash va scope triggeri bor. Bir nechta faol shartnoma yoki tarixiy yozuvda `NULL` qolishi mumkin. Joriy aktlar va eski `t2_akt.fayl_id` qamrovi, `main` branch protection hamda butun BFF bo‘ylab service-role auditi ochiq.
- Legacy mobil `amal=yig`, mustaqil `disk_afzal`siz generatsiya, tayyor fayli yo‘q ayrim hujjat yo‘llari va shartnoma F‑3'ning to‘liq fon generatsiyasi alohida tekshiruvda qolgan. `waitUntil` ishi uzilsa DB navbati saqlanadi.

## Chiqarishdan avval

1. Staging Cloudflare/R2 va PostgreSQL'ga joriy schema nusxasi hamda ruxsatli test ma’lumotlarini qo‘yish. Har bir migratsiyaning old shartlarini tekshirish. `20270124000100` migratsiyasi oldingi navbat va Disk RPC’lariga, `20270124000400` migratsiyasi oldingi `tezlat_v1` ga bog‘liq.
2. Stagingda real Excel va R2 bilan kamida 300 bir vaqtdagi so‘rovni aralashtirib o‘lchash. Tayyor F‑2, hali generatsiya qilinmagan F‑2, kattaroq F‑3 va ZIP testlari alohida hisoblanadi. p50/p95/p99, CPU, DB connections/IO, navbatning eng eski bajarilmagan ishi, 500/503/522, R2 xatolari, qayta generatsiya va token qaytarish hodisalari yoziladi. Avvalgi reliz va nomzod bir xil fixture bilan ishlatiladi.
3. Notion audit jurnalidagi real F‑3 va navbat holatini ruxsatli staging nusxasidagi 21 obyekt bilan solishtirish. Joriy smeta summalari shartnoma baseline’idan alohida olinadi. Nazorat F‑2 aktini preview, saqlangan akt, Excel va svod bilan tiyingacha tekshirish. Noyabr lotining 16 ta F‑2 yig‘indisini ustamasiz, ustamali, QQS va yakuniy summada solishtirish. Tasdiqlangan hujjatlar, fakt va asl smeta xeshlarini oldin/keyin taqqoslash.
4. Ayrim migratsiyalar jadvallarga indeks va trigger qo‘shadi. Stagingda qulf davomiyligi va kerakli joyda qisqa `lock_timeout` bilan sinash. Production uchun backup yoki PITR nuqtasi hamda R2 tiklash siyosatini amalda tasdiqlash. Hisob va fayl tekshiruvlari uchun tanlangan snapshot qiymatlari, manifest va joriy Cloudflare/MCP release ID saqlanadi.
5. Global scheduler holatini tekshirish. GitHub cron ishga tushishi kechikishi mumkin. Stagingda doimiy Cloudflare trigger yoki mavjud cron ishlashini o‘lchab, uning tezligi navbat lag’iga yetishini tasdiqlash.

## Production va qaytarish tartibi

1. O‘zgarishlar stagingda o‘tgach va egasi aynan shu relizga ruxsat bergach, rejalashtirilgan oynada kanareyka uchun barqaror backup va rollback nuqtasini tasdiqlash.
2. SQL relizini `20270124000100` → `00200` → `00300` → `00400` tartibida qo‘llash. Fayllarning `.rollback.sql` va `.acceptance.sql` nusxalari migratsiya sifatida ishga tushirilmaydi. Ma’lumot yozuvchi acceptance faqat stagingda bajariladi. Productionda metadata va ruxsatlar SELECT bilan tekshiriladi.
3. Mos backend, MCP va frontend relizlarini sinov kompaniyasi bilan bosqichma-bosqich yoqish. Tasdiqlangan F‑2 va F‑3 nazorat yozuvlari faqat o‘qiladi. Jonli ishni qo‘lda tahrirlash yoki ommaviy qayta navbatlash faqat alohida ruxsat va test bilan.
4. Qisman ZIP, noto‘g‘ri moliyaviy qiymat, noto‘g‘ri fayl versiyasi yoki tenantlararo kirish aniqlansa relizni to‘xtatish. 5xx, eskirgan band ishlar, navbat yoshi va regressiyadagi p95 bo‘yicha staging baseline bilan solishtirish.
5. Qaytarishda avval yangi client/backend va MCP relizini qaytarib, optimallashtirilgan cron chaqiruvini to‘xtatish. Yangi versiyada band qilingan ishlar tugashiga yoki lease muddati o‘tishiga vaqt berish. Kerak bo‘lsa mos SQL rollback’ni `00400` → `00300` → `00200` → `00100` tartibida bajarish. Qaytarish fayllari saqlangan hujjatlar va moliyaviy tarixni o‘chirmaydi. Tasdiqlangan hujjat, fakt yoki smeta xeshi farq qilsa tiklash ko‘lami alohida hal qilinadi.

## Masshtablash chegaralari

- Global 8 va kompaniyaga 2 limitlar boshlang‘ich server himoyasi. Foydalanuvchi sonidan ko‘ra bir paytda keladigan yangi generatsiyalar, hujjat hajmi, tayyor fayl ulushi va queue lag bilan quvvat hisoblanadi. 300 tayyor fayl so‘rovi million faol foydalanuvchi quvvatini o‘lchamaydi.
- Katta ZIP baytlari hozir yig‘ish vaqtida xotirada turadi. R2ga tayyor fayl berishdan avval fayl va jami paket hajmi bo‘yicha haqiqiy Worker xotira/CPU o‘lchovi kerak. Tasdiqlangan versiya kalitiga asoslangan bitta background ZIP va takroriy R2 yetkazish shu yo‘lni kengaytiradi.
- Tayyor F‑2 yo‘lida ham ruxsat nazorati, token va disk yuklama hisobi mavjud. `t2_hm_yuklab_v1` kompaniya hisoblagichidagi qatorni ko‘p parallel so‘rovlarda band qilishi mumkin. Stagingda lock-wait va DB kattaligi o‘lchanmaguncha limitlarni ko‘tarmaslik.
- `pg_stat_statements` qaytganda endpoint bo‘yicha qamrov va vaqt oynasini saqlash. Og‘ir portfel va qator holati query’lari uchun stagingda `EXPLAIN (ANALYZE, BUFFERS)` hamda oldingi/keyingi aniq summa tengligi. Snapshot tarixi va moliyaviy qatlamlar saqlanadi.
