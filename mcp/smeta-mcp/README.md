# smeta-mcp — Smeta tizimi (T2) uchun MCP server

Claude Code va Codex tizim bilan **to'g'ridan-to'g'ri** ishlaydi: Postgres (Supabase, project `tuoyrzadkgoltpqkdiyx`) ga
`pg` orqali ulanadi. Brauzer va skrinshot kerak emas. Har nuqtani o'qish va tahrirlash mumkin — cheklov yo'q;
himoya = **avtomatik snapshot + audit + dry_run**, rad etish emas.

Hisob-kitob frontend sof mantig'idan olinadi (`frontend/src/lib/*` bundle qilinadi, nusxa yozilmagan):
pereraschet, ustamali summa (kaskad + podval), bo'lim summalari, F2 import (parser → moslash → exact yozish),
F2 dublikat tekshiruvi, Qamrov %. Pul — NDS siz; har summa ustamasiz va ustamali (ИТОГО-4), NDS alohida; `null` — noma'lum (0 emas).

## Toollar

| Tool | Tur | Nima qiladi |
|---|---|---|
| `sql_oqish(sql, params, limit, offset, jami, format)` | o'qish | istalgan SELECT (READ ONLY tranzaksiya), sahifalash, markdown jadval |
| `sxema(jadval? \| funksiya? \| qidir?)` | o'qish | jadvallar, ustunlar, PK/FK, indeks, trigger, RLS, view/funksiya ta'rifi |
| `obyektlar(kompaniya_id?)` | o'qish | obyektlar ro'yxati |
| `obyekt_holat(obyekt_id, daraja?, bolim_id?)` | o'qish | bo'lim daraxti: smeta/fakt/F2/qoldiq/almashtirilgan (ustamasiz+ustamali), Nakopitelniy jami |
| `qator(id)` / `qator_qidir(obyekt_id, matn\|kod\|tur)` | o'qish | qator + ota zanjiri + bolalar + fakt/F2 tarixi |
| `f2_royxat(obyekt_id, tur?)` / `f2(akt_id)` | o'qish | aktlar; akt qatorlari va jami |
| `pereraschet(obyekt_id, bolim_id?)` | o'qish | `lib/pereraschet-yagona.ts` — slichitelniy modeli: к доплате / к снятию (hujjat bilan bir xil son) |
| `snapshot_royxat`, `snapshot_farq` | o'qish | `snapshot` sxemasi |
| `aktor(qidir?)`, `aktor_tanla(id)` | sessiya | RPC aktorini tanlash (t2_foydalanuvchi) |
| `rpc(nom, args, obyekt_id?, dry_run)` | **yozish** | istalgan RPC; `p_actor_id`/`p_kim`/`p_actor_label`/`p_operation_id` avtomatik |
| `fakt_qamrov(obyekt_id, qamrov_id, foiz, sana, …, dry_run)` | **yozish** | Qamrov % (`lib/fakt-qamrov.ts`) → `t2_fakt_yoz_v2` |
| `f2_import(obyekt_id, fayl_yoli, …, dry_run)` | **yozish** | lokal Excel F2 → qoralama akt (`t2_akt_yarat_v2`) |
| `qator_tahrir(id, maydonlar)`, `qator_qosh`, `qator_ochir` | **yozish** | `t2_qator` to'g'ridan-to'g'ri (asl smeta — ogohlantirish bilan) |
| `sql_yozish(sql, params, obyekt_id?, dry_run)` | **yozish** | istalgan DML/DDL |
| `snapshot_ol`, `snapshot_qaytar` | **yozish** | qo'lda snapshot / qaytarish |

**Har yozish** bitta tranzaksiyada: obyekt aniqlanadi → `snapshot.ol(obyekt,'mcp_oldi',…)` (sxema bazada bo'lsa;
bo'lmasa — ogohlantirish) → amal → `t2_audit_yoz` (modul=`mcp`) → COMMIT. `dry_run:true` — to'liq preview, so'ng ROLLBACK.
Triggerlar uchun `t2.manba='mcp'`, `t2.kim='mcp:actor:<id>'`. Har tool chaqiruvi lokal auditga ham yoziladi:
`%LOCALAPPDATA%\smeta-mcp\audit.jsonl` (argumentlar maxfiy qiymatlarsiz).

## Sozlash (egasi bajaradi)

### 1. Build

```powershell
cd "<repo>\mcp\smeta-mcp"
npm ci
npm run build          # → dist\index.js
```

> Repo Google Drive papkasida bo'lsa, `node_modules` sinxronlanmasligi uchun repo'ning lokal nusxasida
> (masalan `C:\Temp\...` worktree yoki `git clone`) build qilish tavsiya etiladi. Frontend `lib/` o'zgarganda — `npm run build` qayta.

### 2. Ulanish satri (faqat muhit o'zgaruvchisi)

Supabase Dashboard → loyiha → **Connect** → **Session pooler** → URI (`postgresql://postgres.tuoyrzadkgoltpqkdiyx:[PAROL]@aws-…pooler.supabase.com:5432/postgres`),
`[PAROL]` o'rniga baza parolini qo'ying. Uni Windows **foydalanuvchi** muhitiga yozing (parol buyruqlar tarixiga tushmasligi uchun — maxfiy kiritish):

```powershell
$s = Read-Host 'SMETA_DB_URL' -AsSecureString
[Environment]::SetEnvironmentVariable('SMETA_DB_URL', [Runtime.InteropServices.Marshal]::PtrToStringBSTR([Runtime.InteropServices.Marshal]::SecureStringToBSTR($s)), 'User')
Remove-Variable s
```

Ixtiyoriy (o'zingizning `t2_foydalanuvchi.id` — `aktor` tooli bilan topiladi):

```powershell
[Environment]::SetEnvironmentVariable('SMETA_AKTOR_ID', '<id>', 'User')
```

Yangi muhit o'zgaruvchisi ko'rinishi uchun Claude Code / Codex / terminalni qayta oching.
Boshqa sozlamalar: `SMETA_MCP_AUDIT` (audit fayli yo'li), `SMETA_MCP_TIMEOUT_MS` (standart 120000),
`SMETA_DB_ROLE` (tranzaksiyada `set local role`, masalan `service_role`), `SMETA_DB_SSL=verify` (TLS sertifikatini qat'iy tekshirish).

### 3. Tekshirish (faqat o'qish)

```powershell
node "<repo>\mcp\smeta-mcp\dist\index.js" --smoke 153
```

### 4. Claude Code'ga ro'yxatdan o'tkazish

```powershell
claude mcp add smeta -s user -- node "<repo>\mcp\smeta-mcp\dist\index.js"
claude mcp list
```

(`SMETA_DB_URL` foydalanuvchi muhitidan meros oladi — config faylga yozilmaydi.)

### 5. Codex (`%USERPROFILE%\.codex\config.toml`)

```toml
[mcp_servers.smeta]
command = "node"
args = ['<repo>\mcp\smeta-mcp\dist\index.js']
env_vars = ["SMETA_DB_URL", "SMETA_AKTOR_ID", "LOCALAPPDATA"]
startup_timeout_sec = 30
tool_timeout_sec = 600
```

`env_vars` — muhit o'zgaruvchilarini nomi bo'yicha uzatadi (qiymat config'ga yozilmaydi). Parolni `env = {…}` ichiga yozmang.

## Ish oqimlari (chatdan kundalik PTO ishi)

Yuqori darajali toollar — UI'dagi amallar bilan bir xil RPC'lar orqali. **`dry_run` standart `true`**: server tekshiruvlari
(RPC ham) to'liq ishlaydi, so'ng ROLLBACK; yozish uchun `dry_run:false` (obyekt bo'yicha alohida tranzaksiya → snapshot → amal →
audit → COMMIT). Javob ixcham: sonlar, summa **ustamasiz / ustamali (ИТОГО-4) / QQS bilan** (`t2_obyekt_nakrutka` kf_*), namuna qatorlar
(`korsat`). `operation_id` (uuid) — idempotentlik (ko'p obyektda har biriga barqaror hosila). Tasdiqlangan F2 tahrirlanmaydi; null ≠ 0.

| Tool | RPC | Nima qiladi |
|---|---|---|
| `yoyilma(obyekt_idlar \| shartnoma_id, narx_override?)` | — (o'qish) | fakt / F2-mumkin / F2 qoralama / F2 tasdiqlangan — «summa qayerdan» jadvali |
| `f2_qoralama_yarat(obyekt_idlar, oy, raqam?, narx_override?, chang_pul?)` | `t2_akt_yarat_v2` | fakt qoldig'idan (f2_mumkin) F2 qoralama; ish narxsiz, resurs smeta narxida, narxsiz — avto |
| `f2_holat(akt_idlar, holat, sabab?, toliq_tasdiq?)` | `t2_akt_lifecycle_transition_v1` | draft→submitted→checked→approved, rad/bekor; xato kodlari izohli |
| `f2_qoralama_tahrir(akt_id, ozgartir?, olib_tashla?, qosh_mumkindan?)` | `t2_f2_qoralama_yangila_v1` | qoralama qatorlari: hajm/narx/narxsiz, olib tashlash, qoldiqdan qo'shish (storno tegilmaydi) |
| `podval_tahrir(obyekt_idlar, foizlar, baza?, dalil?, katak?)` | `t2_nakrutka_podval_saqla_v1` | podval foizlari (tr_mat, skl_mat, skl_mk, tr_kab, prochie, tr_ob, zag_ob, strax, risk, nds); kf/ИТОГО-4 oldin→keyin |
| `narx_tuzat(sabab, narxlar? \| nusxa?)` | t2_qator (to'g'ridan) | narx → summa = hajm×narx, ish (bl) summasi qayta; boshqa versiyadan × koef |
| `bajarilmadi(obyekt_id, amal, qatorlar, sabab_kod, faktni_nol?)` | `t2_bajarilmadi_belgila_v1` / `_bekor_v1` | «bajarilmadi» belgisi (+ faktni −delta bilan nolga) |
| `qoshimcha_ish(obyekt_id, ish, resurslar, fakt_hajm?, sabab)` | `t2_ish_abc_saqla_v1` (additional) | smetadan tashqari ish + resurslar (+ fakt) |
| `fakt_yoz(obyekt_id, qatorlar[{qator_id,hajm}], sana?, izoh?)` | `t2_fakt_yoz_v2` | fakt delta (minus — kamaytirish); asosga yozilsa MINUS («normaga keltirish») jufti ulush bo'yicha avtomatik ergashadi (izoh «minus juft») |
| `minus_fakt(obyekt_id, amal: korik\|juftlar\|qollash, sana?)` | `t2_fakt_minus_juft_v1`, `t2_fakt_minus_korik_v1`, `t2_fakt_minus_qollash_v1` | eski MINUS fakt bo'shliqlarini ko'rish / aniqlanmagan juftlar / obyektma-obyekt to'ldirish (dry_run standart true) |

Namunalar:

- Oy yopish: `yoyilma {obyekt_idlar:[11,12]}` → `f2_qoralama_yarat {obyekt_idlar:[11,12], oy:"2026-10", chang_pul:1000}` (preview) →
  `… dry_run:false` → narxsizlar bo'lsa `f2_qoralama_tahrir {akt_id, ozgartir:[{qator_id, narx}]}` → `f2_holat {akt_idlar:[…], holat:"approved", toliq_tasdiq:true, dry_run:false}`.
- Rad etish: `f2_holat {akt_idlar:[5], holat:"rejected", sabab:"hajm qayta tekshirilsin", dry_run:false}`.
- Podval: `podval_tahrir {obyekt_idlar:[11], foizlar:{tr_mat:4.5, prochie:8, nds:12}, dalil:"smeta podvali, 1-varaq"}`.
- Narx: `narx_tuzat {sabab:"protokol №3", narxlar:[{qator_id:101, narx:12500}]}` yoki
  `narx_tuzat {sabab:"eski versiya narxi", nusxa:{obyekt_idlar:[11], koef:1.07}}`.
- Bajarilmadi: `bajarilmadi {obyekt_id:11, qator_idlar:[201,202], sabab_kod:"loyiha_ozgardi", faktni_nol:true}`.

### PTO qamrovi v1 (to'liq xarita — `docs/mcp/QAMROV_AUDIT.md`)

| Tool | RPC | Nima qiladi |
|---|---|---|
| `zamena_qosh(obyekt_id, almashtirilayotgan_qator_id, rejim?, ish?, resurslar?, almashtirish_hajm?, sabab)` | `t2_ish_abc_saqla_v1` (replacement / resurs_zamena) | ish yoki resurs zamenasi, resurslar bilan; ota/versiya avtomatik |
| `ish_ochir(obyekt_id, qator_id, sabab, fakt_bilan?)` | `t2_ish_abc_ochir_v2` / `_v1` | qo'shilgan ish/zamenani o'chirish; sof nol fakt xavfsiz arxivlanadi, F2 da — rad |
| `f2_qoralama_yangila(akt_idlar, narxlar?, narx_qoida?, qosh_yangi?)` | `t2_f2_qoralama_yangila_v1` | qoralama hajmi = joriy fakt qoldig'i (boshqa qoralamalar ayirilgan), narx = max(smeta, xarid) |
| `f2_yarat(obyekt_id, oy, qatorlar[{qator_id,hajm,narx?,summa?}], raqam?)` | `t2_akt_yarat_v2` | aniq certified_* qatorli F2; bl/narx 0 — price_intentionally_absent |
| `akt_bekor(akt_idlar, sabab)` | `t2_akt_bekor` / lifecycle cancelled | fakt hujjati yoki F2 (qoralama va tasdiqlangan) ni bekor qilish; tasdiqlangan F2 — lifecycle, bog'liq Forma 3/storno/muhr bo'lsa DEPENDENTS_EXIST aniq ro'yxat bilan |
| `forma3(amal, obyekt_id \| loyiha_id, davr_boshi?, davr_oxiri?, akt_idlar?)` | `t2_forma3_royxat_v1` / `t2_forma3_yarat_v1` | Форма 3 ro'yxati / yaratish |
| `nakopitelniy(obyekt_id, davr?, bolim_id?, matn?)` | `t2_nakopitelniy_v2` (o'qish) | barcha sahifalar, server jami, bo'lim kesimi |
| `ostatka(obyekt_id, bolim_id?, faqat?)` | `t2_qator_holat` (o'qish) | qoldiq / ortiqcha / zamena / almashtirilgan — qator va bo'lim bo'yicha |
| `shartnoma_moslash(obyekt_idlar \| shartnoma_id, pozitsiyalar)` | — (o'qish) | shartnoma/hisob-faktura pozitsiyalari → smeta qatori nomzodlari (ishonch bilan) |
| `fakt_jurnal(obyekt_id, qator_idlar? \| bolim_id?, sana_dan?, sana_gacha?)` | — (o'qish) | fakt yozuvlari tarixi va qator bo'yicha sof fakt |
| `normativ_qidir(obyekt_id, matn, tur?)` | `t2_normativ_qidir_v1` / `t2_resurs_qidir_v1` / `t2_ish_turi_qidir_v1` | ShNK, resurs va ish turi variantlari |
| `slichitelniy(obyekt_id, faqat?, limit?)` | `t2_aosr_slichitelniy_v1` | slichitelniy tayyorligi: farqli qatorlar + asos (АОСР, texnadzor qarori) + «nima yetishmaydi» (o'qish) |

### Rasmiy Ф-2 Excel — `f2_excel` (brauzersiz)

| Tool | Nima qiladi |
|---|---|
| `f2_excel(akt_id \| akt_idlar[], papka?, disk?, tasdiq?, dry_run?)` | saytdagi Ф-2 bilan AYNAN bir hujjat: bo'limlar, podval/nakrutka, imzo, КАЛИТ ustuni, kompaniya dizayni, fayl nomi (`hujjatFaylNomi`); jami: ustamasiz / ustamali / QQS bilan, qator soni |

- **Bitta dvigatel.** Sayt (`/api/hujjat-yarat`) ham, MCP ham `frontend/functions/_shared/hujjat-f2.ts` dagi `f2Yasa` ni chaqiradi; token — `serverSarfla`, Disk — `diskArxivla`
  (ikkalasi ham `frontend/functions/_shared`). Ikkinchi quruvchi yo'q. Farq faqat ma'lumot manbasida: frontend yuklovchilari (`src/api/*`) nisbiy `/api/sb`, `/api/tomon`,
  `/api/kompaniya-sozlama` so'rovlari `src/sayt-shim.ts` orqali MCP ning Postgres ulanishiga boradi (oq ro'yxat: 4 ta `soro`, 6 ta jadval, 5 ta RPC; boshqa yo'l — xato).
  Paritet testi: `test/f2-excel.test.ts` (MCP yo'li saytning `f2AktTayyorla → f2Hujjat` natijasi bilan kolontituldan tashqari bayt-bayt teng).
- **Token (egasi qoidasi: har hujjat token yechadi, bir xil mazmunni qayta yuklash bepul).** Standart `tasdiq:false` — PREVIEW: hujjat yasaladi, narx haqiqiy `t2_token_sarfla_v1` dan
  (ROLLBACK) ko'rsatiladi (`token.sarflandi` / `bepul_takror` / yetmasa `yetmaydi, kerak, balans`), fayl yozilmaydi. `tasdiq:true` — token yechiladi (kalit obyekt+oy+raqam, sayt bilan bir xil)
  va fayl yoziladi; hammasi bitta tranzaksiyada (token yechilmasa — fayl yo'q). Aktor: `SMETA_AKTOR_ID` / `aktor_tanla`.
- **Rad etiladi:** bekor (`holat='bekor'`) akt; obyektda shu oyga bittadan ortiq bekor qilinmagan F-2 (xatoda akt idlari ko'rsatiladi).
- **Chiqish papkasi:** `papka` argumenti, aks holda `SMETA_EKSPORT_PAPKA`, aks holda `~/Downloads/smeta-f2`.
- **Disk:** `disk:true` (+ `tasdiq:true`) — faqat tasdiqlangan F-2, sayt bilan bir xil yo'l (reserve → R2 → finalize → Disk). R2 ga yozish Cloudflare REST orqali:
  `CLOUDFLARE_API_TOKEN` + `CLOUDFLARE_ACCOUNT_ID` (+ ixtiyoriy `SMETA_R2_BUCKET`) kerak; yo'q bo'lsa token yechilishidan OLDIN xato. (REST orqali `customMetadata` yozilmaydi.)
- Masofaviy Worker (`smeta-mcp-remote`) da bu tool ochilmaydi (`TAQIQLANGAN`): lokal fayl yozadi va token yechadi.

### v0.7.0 — xavfsiz standart (changelog, WP-07)

- **Yozish siyosati ikkala serverda BIR XIL** (src/xavfsiz.ts; lokal stdio ham, masofaviy Worker ham shuni ishlatadi): har yozuvchi tool sukut bo'yicha PREVIEW (dry_run:true, ROLLBACK). Haqiqiy yozish faqat `dry_run:false` + `tasdiq:true`; preview rejimi yo'q toolda (`snapshot_ol`) faqat `tasdiq:true`. Eskidan lokal server `dry_run` ni sukut false qilardi (`f2_excel`/`hujjat_paket`/`fakt_qamrov`/`rpc`/`sql_yozish`/`qator_*`/`f2_import`/`snapshot_qaytar`) — endi yo'q.
- **Xato kodlari:** `TASDIQ_KERAK`, `ARGUMENT_XATO`, `OPERATION_ID_BOSHQA` (+ mavjud `VAQT_OSHDI`, `RUXSAT_YOQ`); har birida «Maslahat:» (keyingi qadam).
- **Idempotent amal:** har yozuvchi toolda ixtiyoriy `operation_id` (uuid). O'zida bor toollarda server RPC idempotent; yo'q toollarda shu sessiyada bir xil id + bir xil argument qayta yozmaydi (`takror_chaqiruv:true`), boshqa argument — `OPERATION_ID_BOSHQA`. `operation_id` bazaviy auditga ham yoziladi.
- **timeout_ms:** `transport_tekshir` (standart 30 s), `rahbar_panel`, `shartnoma_svod`, `obyekt_moliya` (1000–30000 ms).
- **rahbar_panel ixcham rejim:** standart `ixcham:true` — panel < 10 000 belgi; qisqargan massiv `<kalit>_toliq_emas:true` + `<kalit>_jami_soni`. `ixcham:false` — to'liq.
- **Javob hajmi:** chegaradan (`SMETA_JAVOB_MAX`, standart 200 000 belgi) oshsa jim qirqilmaydi — `{toliq_emas:true, javob_belgi, chegara_belgi, maslahat, boshi}` konverti (lokal va masofaviy).
- **Server nomi:** ko'rsatmalar boshida qaysi server («smeta» lokal / «smeta-remote» masofaviy) va versiyasi aytiladi. Versiya: ikkala paket 0.7.0.
- Pul arifmetikasi va SQL funksiyalari o'zgarmadi.
### v0.6.0 — smeta auditi va bilim bazasi (changelog)

Eski `antigravity/mcp-ai-v0.5.0` (b1c6323a0) dan qayta ko'chirilgan 7 toolning 3 tasi (`smeta_audit`, `bilim_oqish`, `bilim_yoz`) va yangidan yozilgan `tizim_tadqiqot`; qolganlari ko'chirilmadi
(`smeta_loyiha_yasa` — `bolim_yarat` + `ish_qosh` qoplaydi; `smeta_studio_narxla` — `smeta_audit` taklifi + `smeta_versiya_boshqar(res_narxla)`; `smeta_excel` — ixtiyoriy papkaga fayl yozardi va o'z formulasi bor edi).

| Tool | Tur | Nima qiladi |
|---|---|---|
| `smeta_audit(obyekt_id, chegara_foiz?, limit?)` | o'qish | FAOL smeta: narxsiz (null) / ongli nol (0), minus hajm, ichki dublikat narx, birlik narxini `t2_narx_taklif` (kompaniya + platforma manbalari, faqat `nds_siz`) bilan taqqoslash va narxsiz resursga manba narxi TAKLIFI. Jami — `smetaSummaServer` (ustamasiz + ustamali). Foyda/rentabellik hisoblanmaydi |
| `bilim_oqish(kompaniya_id, turi?)` | o'qish | `xotira` (`t2_smeta_xotira_v1`: tizim + kompaniya + aktorning O'ZI) · `agent_muhit` · `tajriba` (aktorning o'zi) · `alias` · `norma` (anonim agregat) |
| `bilim_yoz(amal, kompaniya_id, …, dry_run?)` | **yozish** | `xotira` (daraja foydalanuvchi \| kompaniya; kalit `smeta.*`) · `tajriba` (`t2_osuvchi_yoz_v1`). `dry_run` standart true; masofada `dry_run:false` + `tasdiq:true`. Platforma darajasi yo'q; xotira matniga sir tushsa rad |
| `tizim_tadqiqot(bolim)` | o'qish, superadmin | `friksiya` · `osuvchi_taklif` · `versiya_audit` · `rivojlanish` — faqat DB, hech narsa yozmaydi, tashqi manbaga bormaydi |

## Ishlatish namunalari

- «153 obyekt holati, 2-darajagacha» → `obyekt_holat {obyekt_id:153, daraja:2}`
- F2 import: `f2_import {obyekt_id, fayl_yoli, raqam, dry_run:true}` → `qolgan`/`takliflar` ni ko'rib, `boglar`/`taklif_qabul` bilan qayta (`dry_run:false`).
- Fakt: `fakt_qamrov {obyekt_id, qamrov_id:<bo'lim>, foiz:70, dry_run:true}`.
- Xato bo'lsa: `snapshot_royxat` → `snapshot_farq` → `snapshot_qaytar {snapshot_id, tasdiq:true, obyekt_id}`.

## Qayta qurish va ishga tushirish (frontend o'zgarganda ham)

`f2_excel` (va umuman hamma hisob) `frontend/` kodini `dist/index.js` ichiga bundle qiladi — frontend `lib/`, `api/` yoki `functions/_shared/` o'zgarganda **qayta qurish shart**:

```powershell
cd "<repo>\mcp\smeta-mcp"; npm ci; npm run build     # → dist\index.js
```

MCP stdio serveri har sessiyada alohida jarayon: build'dan keyin Claude Code / Codex'da MCP'ni qayta ulang (`/mcp` → smeta → Reconnect yoki sessiyani qayta oching).
**Diqqat:** MCP aniq qaysi papkadan ishga tushayotganini tekshiring (`claude mcp list` / `~/.codex/config.toml`); masalan `C:\smeta-mcp-repo\mcp\smeta-mcp\dist\index.js`
boshqa checkout bo'lsa — build o'sha papkada (o'sha checkout'da `main` yangilangan bo'lishi kerak), aks holda eski `dist` ishlayveradi.
## Ishlab chiquvchi uchun

```powershell
npm run typecheck; npm test; npm run build
```

- `stubs.mjs`: Node'da brauzer moduli almashtiriladi (`i18n/til` → oddiy `t()`). `api/supabase` HAQIQIY modul: uning nisbiy `fetch('/api/...')` chaqiruvlari faqat `f2_excel` ichida `src/sayt-shim.ts` orqali Postgres'ga yo'naladi; boshqa joyda `relativFetchQoriqchi` aniq xato beradi.
  Ixtiyoriy modul (`@frontend-ixtiyoriy/fakt-qamrov`) — fayl bo'lsa haqiqiysi, bo'lmasa «yo'q» stubi.
- Testlar haqiqiy ulanishsiz (mock pg); real mijoz ma'lumoti fixture'larda yo'q.
- Ulanish satri hech qachon chop etilmaydi: `src/maxfiy.ts` (xato, javob, audit — hammasi `yashir()` dan o'tadi).
