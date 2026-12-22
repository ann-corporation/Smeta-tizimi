# Tashqi eksport (bank, 1C, soliq)

Buxgalteriya sahifasi, «Eksport» bo'limi (`frontend/src/admin/buxgalteriya/Eksport.tsx`; kod: `frontend/src/lib/buxgalteriya/tashqi/`).
Hamma ma'lumot QURAI da allaqachon saqlanganidan olinadi; yangi hisob-kitob yozilmagan. Davr + nima eksport + **ko'rik** (son, jami) + **sverka qatori**
(eksport jami = daftar jami, farq ko'rsatiladi, yashirilmaydi). Hech narsa tashqariga yuborilmaydi: bu fayl chiqarish, ulanish emas.

## Nima sinalgan, nima sinalmagan
- Sinalgan: fayllar qayta o'qilib modelga solishtiriladi (testlar), tiyin aniqligi, rekvizit yetishmasligi, bo'sh davr.
- **Sinalmagan:** hech bir bank mijoz dasturi va hech bir 1C konfiguratsiyasi bilan. Format moslik haqida da'vo YO'Q. Bank bilan birinchi fayl qo'lda tekshiriladi.
- **Soliq:** faqat hisobotga tayyorlash. Soliq organiga topshirish, Didox, ESF yuborish YO'Q.

## 1. Bank: «1CClientBankExchange» (v1.03)
Manba: davrdagi `yonalish = chiqim` to'lovlar (`t2_tolov`, `bux_tolov_v1`). Alohida «tasdiqlangan» holati saqlanmaydi: buxgalter kiritgan to'lov = tasdiqlangan deb olinadi (qaror kutilmoqda, pastga qarang).

Rekvizitlar: to'lovchi — kompaniya profili (`toliq_nom|nom`, STIR, hisob raqam 20 raqam, MFO 5 raqam, bank nomi); oluvchi — kontragent (nom, STIR 9/14 raqam, hisob 20 raqam, MFO 5 raqam); to'lov — hujjat raqami, sana, summa, maqsad (izoh, bo'lmasa «Оплата по договору № …»).
Yetishmasa yoki formati noto'g'ri bo'lsa shu to'lov eksportdan chiqariladi va ro'yxat ko'rsatiladi; qiymat o'ylab topilmaydi. Oluvchi bank nomi saqlanmaydi → `ПолучательБанк1=` bo'sh (MFO bankni aniqlaydi).

- **Kodlash:** tanlov (sukut `windows-1251`, sarlavhada `Кодировка=Windows`; `UTF-8` → `Кодировка=UTF-8`, BOM yo'q). Sabab: format Windows/DOS kod sahifalari uchun yozilgan va bank dasturlari odatda shuni kutadi; UTF-8 ni yangi mijozlar o'qiydi — qaysi bank qaysini ishlatishi tekshirilmagan, shuning uchun ikkalasi ko'rinadigan tanlov. windows-1251 da yo'q belgi (masalan Қ, Ғ, Ҳ) jim `?` ga aylanmaydi: yuklash bloklanadi, UTF-8 tanlash taklif qilinadi. Apostroflar (ʻ ʼ ‘ ’) `'` ga normallanadi.
- **Satr oxiri:** CRLF (`\r\n`), fayl `КонецФайла` + CRLF bilan tugaydi.
- **Summa:** `1234.50` (nuqta, doim 2 xona), tiyinga aniq (bigint). 2 xonadan ko'p kasr — yaxlitlanmaydi, to'lov bloklanadi.
- Maydonlar: `Номер, Дата, Сумма, ПлательщикСчет, Плательщик (ИНН + nom), ПлательщикИНН, Плательщик1, ПлательщикРасчСчет, ПлательщикБанк1, ПлательщикБИК, Получатель…` (xuddi shunday), `ВидОплаты=01`, `НазначениеПлатежа`. MFO — `…БИК` maydonlariga yoziladi (bizning moslashtirish, bank bilan tasdiqlansin). КПП/КБК/Очередность yozilmaydi (Rossiyaga xos).
- Excel: har to'lov — alohida varaq «ПП №…» (hujjat dvigateli `RasmiyVaraq`), rus tilida, summa «прописью».

## 2. 1C: provodka, kontragent, hujjat
Davrni yarmlab bo'lsa ham **to'liq** o'qiladi (server 2000 qator beradi); to'liq bo'lmasa — xato, kesilgan fayl berilmaydi.
`Summa` tiyinga aniq; 2 xonadan ko'p bo'lsa shu provodka modelga kirmaydi va eksport bloklanadi.

### Excel (`QURAI_1C_<dan>_<gacha>.xlsx`), format versiyasi `1`
Barcha varaqda 1-qator — sarlavha, ma'lumot 2-qatordan. Sana — matn `YYYY-MM-DD`. Bo'sh qiymat — bo'sh katak. Tartib: sana, keyin Id.

| Varaq | Ustunlar (A dan boshlab, tartib barqaror) |
|---|---|
| `Meta` | `Kalit`, `Qiymat`: Format, Kompaniya, KompaniyaSTIR, DavrDan, DavrGacha, Yaratildi, ProvodkaSoni, JamiSumma (matn `1234.50`), KontragentSoni, HujjatSoni |
| `Provodkalar` | Id, Sana, Debet, Kredit, **Summa** (son, `0.00`), KontragentId, KontragentSTIR, KontragentNomi, ShartnomaRaqami, ObyektId, HujjatTuri, HujjatId, Hujjat, Qism, Turi (`avto`/`qolda`/`storno`), StornoId, Izoh |
| `Kontragentlar` | KontragentId, STIR, Nomi, Rahbar, Manzil, MFO, HisobRaqam, QQSTolovchi (`1`/`0`/bo'sh), Mavqe |
| `Hujjatlar` | HujjatTuri, HujjatId, Sana (eng erta provodka), Hujjat, KontragentId, ShartnomaRaqami, ProvodkaSoni, **Summa** (son) |

`Qism`: `asosiy` — QQS siz asos; `nds_sotuv` / `nds_xarid` — QQS qismi. Qo'lda yozilgan provodka: `HujjatTuri=qolda`, `HujjatId` bo'sh. Provodka Debet va Kredit hisob kodlari QURAI hisoblar rejasidagi kodlar (NSBU № 21 asosida, T — tasdiqlanmagan): 1C hisoblar rejasiga xaritalash — dasturchi ishi.

### XML (`.xml`, UTF-8, LF)
```xml
<QuraiEksport format="1" kompaniya="…" kompaniya_stir="…" dan="…" gacha="…" yaratildi="…">
  <Kontragentlar><Kontragent id stir nomi rahbar manzil mfo hisob_raqam qqs_tolovchi mavqe/></Kontragentlar>
  <Hujjatlar><Hujjat turi id sana nomi kontragent_id shartnoma provodka_soni summa/></Hujjatlar>
  <Provodkalar><Provodka id sana debet kredit summa kontragent_id shartnoma obyekt_id hujjat_turi hujjat_id hujjat qism turi storno_id izoh/></Provodkalar>
  <Jami provodka_soni summa/>
</QuraiEksport>
```
Hamma qiymat atribut; bo'sh qiymat — atribut yozilmaydi. `summa` — nuqtali matn `1234.50`; hisoblar uchun matndan o'qing (float emas). Bu CommerceML EMAS. `kontragent_id` bilan `Kontragentlar` ga bog'lanadi. Hujjatlar `turi`+`id` bo'yicha.

1C dasturchisi uchun: yuklovchi `format` ni tekshirsin (`1` dan boshqa bo'lsa to'xtasin), `Jami` ni hisoblangan yig'indi bilan solishtirsin.

## 3. Soliq: QQS reestrlari (Excel)
Varaqlar: «Продажи» (Forma-3 / schyot-faktura bo'yicha), «Покупки» (ombor kirimi, subpudrat dalolatnomalari), «Сверка с журналом». Har qatorda QQS siz / **QQS 12%** / QQS bilan; QQS 12% dan farq qilsa belgi (summa o'zgarmaydi). Reestr jami `bux_nds_v1`, daftar tomoni — jurnal (`qism = asosiy / nds_sotuv / nds_xarid`); ayirma Excel formulasi (reestr − jurnal) va ekranda ko'rsatiladi. Deklaratsiya shakli yo'q.

## Sverka (ekran)
- Bank: to'lovlar reestri jami (barcha chiquvchi) vs eksportga tayyor; farq = rekvizit yetishmagan to'lovlar. Alohida: jurnalga yozilmagan to'lovlar soni.
- 1C: eksport Σ`Summa` vs oborot-saldo Σ Debet (mustaqil so'rov).
- Soliq: reestr vs jurnal, mutlaq farq yig'indisi.

## Ruxsat va maxfiylik
Ko'rish: `accounting.read` yoki `financial.read` (server har o'qishda `accounting.read` ni tekshiradi). Eksport Buxgalteriya sahifasida allaqachon ko'rinadigan ma'lumotdan tashqariga chiqmaydi; obyekt foyda/zarari, tannarx, ustama foizi eksportga kirmaydi.

## Token (qaror kutilmoqda)
Excel hujjatlar mavjud `hujjatTokenBilan` yo'li orqali (hisoblangan formula kataklari bo'yicha); hujjat belgilari `BUX_EKSPORT_BANK`, `BUX_EKSPORT_1C`, `BUX_EKSPORT_QQS`. Matn (`.txt`) va `.xml` faylda formula katagi yo'q — tarifi belgilanmagan, **yuklash o'chiq**, sababi ekranda. Qaror: `MATN_FORMAT_TOKEN` (`lib/buxgalteriya/tashqi/ruxsat.ts`) ni `'qator'` (har eksport qatori — bir birlik) yoki boshqa qoidaga o'zgartirish. Disk (A5) ga saqlash yoqilmagan: yangi disk turi kerak.
