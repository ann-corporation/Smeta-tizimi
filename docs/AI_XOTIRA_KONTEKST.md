# AI xotirasi va konteksti (22.12.2026)

Egasi: «AI xotirasi va konteksti ideal ishlashi kerak». Bu hujjat — avval nima borligi (inventar), keyin nima qilindi va nima migratsiyani kutadi.

## 1. Inventar: bugun qanday ishlaydi

### Suhbat qayerda saqlanadi
| Qatlam | Joy | Nima |
|---|---|---|
| Brauzer | `src/lib/yordamchi/suhbatlar.ts` (localStorage, `jarvis-suhbatlar:<uid>:<kid>`) | ≤20 suhbat, har birida ≤12 xabar × ≤400 belgi, 30 kun |
| Brauzer kesh | `src/lib/jarvis/conversation-cache.ts` | joriy suhbat oynasi |
| Server | `t2_jarvis_suhbat` (+`_create_receipt`, `_append_receipt`, R2 arxiv `jarvis-conversation-archive.ts`, migratsiyalar 20261218400000, 20270101002000–002300) | to‘liq transkript, qurilmalar orasida sinxron (`/api/agent-ish`) |
| Server | `t2_jarvis_ctx` (20270202000200) | suhbatdagi «shu obyekt/akt/smeta» id lari (qiymat emas) |
| Server | `t2_agent_xotira` (20261106260000, 20261106440000) | uzoq xotira: tizim / kompaniya / foydalanuvchi, `kalit+mazmun`, ≤200 yozuv |
| Server | `t2_agent_uslub_*` | savol shakli (til, uzunlik) — matn emas |

Xulosa: suhbat qurilmalar orasida saqlanadi; uzoq xotira kompaniya bo‘yicha ajratilgan (foydalanuvchi xotirasi ham `kompaniya_id` bilan).

### Har navbatda modelga nima boradi (`functions/_shared/jarvis/chat.ts`)
1. **system**: statik qism (tizim prompti, kasb prompti, harakatlar, javob formati) → asbob ta’riflari (READ/WRITE/MCP/DISK/NAVIGATION) → o‘zgaruvchan qism (`kim` bloki: kim, sahifa, obyekt nomi; **XOTIRA bloki**; bilim; til/uslub; studio/aniq-qidiruv qoidalari).
2. **text** (bitta user xabari): `suhbat-tarixi` (mijoz yuborgan `tarix`, `suhbatKonteksti`: birinchi maqsad + so‘nggi ≤16 xabar, ≤24 000 belgi) → `tizim-faktlari` (har safar bazadan) → aniq qidiruv / narx indeksi / studio → savol → `oldingi-kontekst`, `joriy-sahifa`.
3. Asbob natijalari: bitta navbat ichida har davom chaqiruvida `read-tool-results` blokiga yig‘ilib qayta yuboriladi (`evidenceInput()`); keyingi navbatga faqat javob matni o‘tadi.

### Tarix uzun bo‘lsa
`suhbatKonteksti` maqsad + oxirgi xabarlarni oladi, qolganini **jim tashlaydi** (faqat «PARTIAL CONVERSATION CONTEXT» belgisi). Natija: model o‘rtadagi gaplarni bilmaydi.

### Doira (kompaniya / obyekt / foydalanuvchi)
- Kompaniya: RPC lar `t2_agent_scope_guard_v1` bilan; foydalanuvchi xotirasi `(kompaniya_id, foydalanuvchi_id)`.
- Obyekt: uzoq xotirada obyekt doirasi YO‘Q edi — obyektga oid gap kompaniya xotirasiga tushardi va boshqa obyekt suhbatida ham chiqardi.
- Xotira blokida manba/muallif/vaqt yo‘q edi; ekranda (`AiXotira.tsx`) faqat matn va o‘chirish.

### Ko‘rsatiladigan nosozliklar (testlar bilan)
| Nosozlik | Bugun | Test |
|---|---|---|
| Oldingi navbatlarni unutadi | 16 xabardan keyingilar jim tashlanadi | `ai-xotira.test.ts` «birinchi maqsad saqlanadi…», `chat.ai-xotira.test.ts` «uzun tarix» |
| Kompaniya/obyekt aralashadi | obyekt doirasi yo‘q; tanlovda ikkinchi qulf yo‘q | «A kompaniya xotirasi B suhbatiga…», «ikki obyekt aralashmaydi», pglite |
| Bilganini qayta so‘raydi / takror kiritish | rekvizit, shartnoma raqami xotiraga matn bo‘lib tushardi | «bir marta kiritish…» |
| Ma’lumot o‘zgargach eski fakt | xotiraga summa/holat yozish qisman to‘silgan (katta son, pul) | «jonli faktlar…», «server jonli fakt qaytarsa ham…» |
| Kontekst to‘lib ketishi | belgi limiti bor, token byudjeti yo‘q | «byudjet hech qachon oshmaydi» (300 tasodifiy suhbat) |
| Bir xil mazmun uchun takror token | xotira bloki o‘zgaruvchan qismda (kim/sahifadan keyin) — keshlanmaydi | «keshdan o‘qiladigan ulush» |
| Maxfiy ma’lumot | parol/kalit so‘zi to‘silgan; SMS kod, karta (Luhn), JWT, 20 xonali hisob — yo‘q | «maxfiy ma’lumot hech qachon saqlanmaydi» |

## 2. Nima qilindi

### Ishchi kontekst — `src/lib/ai-xotira/kontekst.ts`
Qadalgan faktlar (≤20%) + aylanma xulosa (≤15%) + so‘nggi navbatlar, qat’iy token byudjeti (UTF-8 bayt/3 — konservativ baho). Asbob chaqiruvi va natijasi bitta bo‘linmas birlik; natijasiz chaqiruv / chaqiruvsiz natija tashlanadi. Uzun natija bir marta `ombor`ga (mazmun xeshi) yoziladi, keyingi navbatlarda havola; oxirgi natija to‘liq. Deterministik.
Jarvis’ga ulangani: `tarix.ts` → `tarixXulosasi()` — sig‘magan eski xabarlar bir qatordan `suhbat-xulosasi` blokida (model chaqirilmaydi). Qisqa suhbatda matn bugungidek.

### Uzoq xotira — `src/lib/ai-xotira/xotira.ts`, `filtr.ts`
- Doiralar: foydalanuvchi, kompaniya, **obyekt**, tizim. Har yozuvda tur (afzallik/qaror/atama/havola/ochiq masala), manba (suhbat/qo‘lda/avvalgi), muallif, vaqt.
- `kontekstgaTanla()` — ikkinchi qulf: kompaniya mos, foydalanuvchi yozuvi faqat egasiga, obyekt yozuvi faqat shu obyektda; maxfiy/jonli matn qayta tekshiriladi.
- `xotiraFiltr()`: maxfiy (parol, SMS/PIN kod, karta Luhn, 20 xonali hisob, API kalit, JWT, bearer) → «bir marta kiritish» (STIR/MFO/rekvizit, rahbar, shartnoma raqami, obyekt manzili — qiymat emas, sahifaga havola) → jonli fakt (summa, foiz, holat, soni, qoldiq) → shakl. Eski `xotiraTekshir` ham maxfiylik filtridan o‘tadi.
- Ekran «Nimani eslab qoldim» (`src/umumiy/ui/AiXotiraEslab.tsx`, `AiXotira` ichida): doira bo‘yicha guruhlar, manba · muallif · sana, tuzatish, o‘chirish (tasdiq bilan), havola taklifi.

### Kesh — `src/lib/ai-xotira/kesh.ts`
Manba: Anthropic prompt caching hujjati (tools → system → messages; minimal 512–4096 token), OpenRouter prompt caching hujjati (22.12.2026 o‘qildi: OpenAI va Gemini 2.5 avtomatik, minimal 1024 token Flash uchun; o‘qilgan tokenlar `usage.prompt_tokens_details.cached_tokens`; Gemini birinchi system xabarini o‘zgarmas blok sifatida keshlaydi; sticky routing `session_id` bilan).
Yangi xotira bloki barqaror prefiksga (asbob ta’riflaridan keyin, o‘zgaruvchan qismdan oldin) qo‘yildi; blokda vaqt belgisi yo‘q, tartib id bo‘yicha. O‘lchov (sintetik 5 navbat, 1024 token minimum): eski tartib 73.6%, yangi 79.6% keshdan. `keshTokenlari()` — provayder javobidan keshlangan tokenni o‘qish (hisob-kitobga ulanmagan).

### Sahifa konteksti — `src/lib/ai-xotira/sahifa-kontekst.ts`
`SahifaKonteksti` kichik turi orqali iste’mol qilinadi (sahifa konteksti va kirish nuqtasi boshqa ishniki — ularning fayllari o‘zgartirilmadi).

## 3. Migratsiya 20270212013600_t2_ai_xotira_v1 (faqat fayl)
Mavjud `t2_agent_xotira` kengaytiriladi (`obyekt_id`, `tur`, `havola`, `muallif_id`, `operation_id`), `t2_ai_xotira_amal` — idempotentlik kvitansiyasi. RPC (faqat service_role, security definer, faol a’zolik `t2_actor_kompaniya_azo_tekshir`): `t2_ai_xotira_royxat_v1`, `t2_ai_xotira_yoz_v1`, `t2_ai_xotira_ochir_v1`; `t2_smeta_xotira_v1` obyekt yozuvlarini qaytarmaydi. Server qulfi `_t2_ai_xotira_maxfiy`. Test: `supabase/tests/ai-xotira-pglite.mjs` (35 tekshiruv).

| Migratsiyasiz ishlaydi | Migratsiyani kutadi |
|---|---|
| Tarix xulosasi (uzun suhbat), maxfiylik filtri (eski yo‘l ham), ishchi kontekst kutubxonasi, kesh o‘lchovi | Obyekt doirasi, manba/muallif/tur/havola, «Nimani eslab qoldim» ekrani, xotiraning barqaror prefiksga o‘tishi, server maxfiy qulfi |
| `FUNKSIYA_YOQ` → bugungi xotira bloki va bugungi ekran | |

## 4. Ochiq (egasi qarori)
- Gemini implicit keshi uchun o‘zgaruvchan ko‘rsatmalarni system’dan user xabariga ko‘chirish (system bir xil qolsa kesh to‘liq ishlaydi) — ko‘rsatmalar ustuvorligini o‘zgartiradi.
- OpenRouter `session_id` (sticky routing) — provayder yo‘naltirishiga ta’sir qiladi, shu ishda tegilmadi.
- Ishchi kontekstning to‘liq ulanishi (asbob natijalari navbatlararo) — hozir mijoz tarixida faqat matn bor; tuzilmali tarix kirish nuqtasi ishi bilan birga.
