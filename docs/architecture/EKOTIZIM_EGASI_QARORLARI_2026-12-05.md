# Ekotizim: egasi qarorlari (2026-12-05) — barcha sessiyalar uchun majburiy

Holat: **QAROR** (egasi og'zaki, 2026-12-04 kech / 12-05). Bu hujjat `EKOTIZIM_ARXITEKTURA_V3.md` dan **ustun**:
ziddiyat bo'lsa shu hujjat amal qiladi. Narxlar raqami bu yerda YO'Q — ular token narx jadvalida sozlanadi (§1.4).

## 0. Egasi so'zlari (asos)

> «Qurilishni nazorat qilish buyurtmachiga ham qiziq, u quruvchini tanlashi, tender qilishi, loyihachi tanlashi kerak.
> Bu narsalar uchun tizim tekinga ishlamaydi. Laboratoriya va qolgan tomonlar ham shu tizim orqali ishlasa, shundan pul
> topadi — ulardan ham kerakli pulini olishi kerak. Bunaqada kasod bo'ladi tizim.»
> «Har bir tomon ichida bo'limlari bo'ladi, ularni ham bitirish kerak.»
> «Tizimda bor narsalar ko'p — qaytadan qurib dublikatga to'ldirmasligi kerak.»

## 1. Pul modeli v2 — «qiymat olgan to'laydi»

1.1. **Asosiy qoida.** QURAI orqali qiymat olgan yoki pul topgan har bir tomon to'laydi. «Javob beruvchi doim bepul»
qoidasi (V3 §5, 04.12 kechki tasdiq) **bekor qilindi**. Hech bir tomon doimiy bepul emas.

1.2. **Ishqalanishsiz kirish saqlanadi.** Tashqi tomon birinchi amalni hisob ochmasdan, havola orqali bajara oladi
(tarmoq o'sishi uchun). Lekin u amal ham kimdir hisobidan: amalni boshlagan tomon to'laydi **yoki** pul topgan tomon
qiymatni olganda to'laydi. Bepul faqat: tanishuv uchun cheklangan sinov hajmi (bir martalik, kompaniyaga).

1.3. **Kim nima uchun to'laydi (yo'nalish; narx emas):**

| Tomon | Nima uchun to'laydi |
|---|---|
| **Buyurtmachi** (direksiya, investor, davlat buyurtmachisi) | obyekt nazorat paneli va hisobotlari, F-2 tekshiruvi/qizil bayroq, tender o'tkazish, quruvchi va loyihachi tanlash (taklif yig'ish, solishtirish, reyting ko'rish), to'lov va qarz nazorati |
| **Quruvchi** (bosh pudratchi) | hujjatlar (F-2, AOSR, M-29, nakopitelniy…), smeta/narx, ombor, moliya, tender va buyurtmalarga ishtirok, sub boshqaruvi |
| **Subpudratchi / brigada** | buyurtma yoki sub-akt orqali pul olganda (komissiya yoki amal tokeni) |
| **Laboratoriya** | QURAI orqali buyurtma olganda va protokol topshirganda |
| **Texnadzor** (mustaqil / tashkilot) | QURAI orqali shartnoma/obyekt olganda; ish vositalari (qabul, hisobot) uchun |
| **Loyihachi** | tender/buyurtma olganda, muallif nazorati, hujjat almashinuvi |
| **Yetkazuvchi, haydovchi, texnika egasi** | so'rov (RFQ) / reys / buyurtma olganda, premium ko'rinish |
| **Bank, sug'urta, auditor, UK** | dalil paneli, tekshiruv, ma'lumot so'rovi |
| **Davlat organlari** | o'z vositalari uchun to'lamaydi (ochiq tekshiruv); ma'lumot eksporti quruvchi/buyurtmachi hisobidan |

1.4. **Texnik qoida.** Faqat token (obuna yo'q — oldingi qaror o'z kuchida). Har pullik amal = token narx jadvalidagi
bitta yozuv (amal kodi → token), kod ichida qattiq narx yo'q; komissiya turi ham shu jadvalda. Yangi pullik amal
qo'shgan PR narx jadvaliga yozuv qo'shadi (sukut narxi egasi tasdiqlaguncha `0` va `tasdiqlanmagan` belgisi bilan).
Mavjud token daftari (`t2_token_*`, `t2_token_sarfla_v1`) ishlatiladi — yangi billing tizimi YO'Q.

1.5. Simulyatsiya (`docs/simulyatsiya/`) bu modelga qayta hisoblanadi — **faqat egasi so'raganda**.

## 2. Tomon → bo'lim → rol (har tomon ichini ham bitirish)

2.1. Model allaqachon bor: `docs/architecture/ekotizim/E1_TOMON_MODELI.md` — tomon = `t2_kompaniya`, tomonlar
munosabati = `t2_tomon_aloqa` (turi/roli), kompaniya ichidagi lavozim = a'zo roli (§4). **Bo'lim** — a'zo rollarining
kompaniya ichidagi guruhi; yangi «party» jadvali qurilmaydi (E1 §1). Bo'lim kerak bo'lsa — Platforma sessiyasi E1/E2
ustiga kengaytiradi.

2.2. Har tomon sessiyasi o'z tomonining **har bir bo'limi** uchun ish joyini bitiradi: bo'lim → asosiy 3–7 vazifa →
har biri ≤3 bosishda. Bo'limlarning boshlang'ich ro'yxati (sessiya dalil bilan aniqlaydi va to'ldiradi):

| Tomon | Bo'limlar |
|---|---|
| Buyurtmachi | rahbariyat; texnik nazorat; PTO / smeta ekspertizasi; tender komissiyasi; moliya / buxgalteriya; yuridik / shartnoma; ekspluatatsiyaga qabul |
| Quruvchi | rahbariyat; PTO va smeta; uchastka (prorab, master, usta); ta'minot; ombor; mexanizatsiya / transport; moliya va buxgalteriya; kadrlar; sifat (OTK); mehnat muhofazasi; yuridik |
| Loyihachi | GIP; bo'limlar (AR, KJ, OViK, VK, EOM, smeta); muallif nazorati |
| Texnadzor | inspektor; AOSR qabuli; hisobot |
| Laboratoriya | buyurtma qabuli; sinov; protokol; metrologiya |
| Yetkazuvchi | savdo; ombor; logistika; buxgalteriya |
| Yuk / texnika | dispetcher; haydovchi / mexanik |
| Davlat | inspeksiya; ekspertiza; «Shaffof qurilish» |

## 3. Dublikat yo'q — «avval mavjudini top»

3.1. Har PR oldidan majburiy qadam: mavjudini qidirish va PR tavsifida **«Mavjud:»** bo'limi — nima topildi, qayta
ishlatildi yoki kengaytirildi. Yangi jadval / RPC / sahifa faqat o'xshashi yo'qligi dalil bilan ko'rsatilsa.

3.2. Qayerdan qidirish (kamida): `frontend/src/lib/nav/navReestr.ts` va `frontend/src/App.tsx` (sahifalar),
`supabase/migrations/` (`t2_*` jadval va RPC), `docs/architecture/ekotizim/E0–E7`,
`docs/architecture/EKOTIZIM_ILOVALAR_V1.md` (§A inventar — marshrut → ilova → rol), `android-native/ROADMAP.md`.

3.3. Ma'lum mavjud aktivlar (qayta qurilmaydi, kengaytiriladi): tender (`frontend/src/admin/tender/TenderSahifa.tsx`,
P2 primitivi), buyurtmachi kabineti (`frontend/src/admin/zakazchik/`), taqdimlar va murojaatlar, texnadzor qabuli
(`/api/tomon`, `nazorat_qaror`, `f2_tekshiruv`), P1–P5 primitivlari (E7), modul yoqish (`t2_capability`,
`t2_modul_holat_v1`), signal dvigateli (`t2_signal`), hodisa shinasi (`t2_outbox`), token daftari.

3.4. Eski marshrut yoki sahifa yangisi bilan almashtirilsa — eskisi shu PR'da yo'naltiriladi yoki o'chiriladi
(ikki manzil qolmaydi).

## 4. Sessiyalar tuzilmasi (bosh sessiya boshqaradi)

| Sessiya | Egalik |
|---|---|
| Bosh sessiya | tartib, qarorlar (Q0), sessiyalararo so'rovlar, egasiga yagona merge ro'yxati |
| Platforma | Q1–Q3: umumiy jadval/RPC/migratsiya, token narx jadvali, tomon/bo'lim/rol modeli, BFF, `ops/governance*` |
| Quruvchi tomoni | quruvchi va sub/brigada bo'limlari yuzalari (Q4) |
| Buyurtmachi va nazorat tomoni | buyurtmachi bo'limlari (nazorat, tender, quruvchi/loyihachi tanlash, moliya), texnadzor, laboratoriya, davlat yuzalari |
| Ilovalar (Windows + Android) | `android-native/**` (app, desktop, shared, ui-common), mobil BFF ro'yxatiga mavjud RPC qo'shish |
| Keyingi fazalar | ta'minot/yuk, loyihachi, moliya tomonlari — Q1–Q3 tayyor bo'lgach ochiladi |

Ish tartibi: yuqori qatlamdan pastga (Q0 → Q5); har sessiyada bir vaqtda ≤2 agent, ikkalasi doim band; hisobot faqat
merge / bloker / qaror bo'lganda; merge faqat egasining «ha»si bilan, bosh sessiya ro'yxat qilib so'raydi.
