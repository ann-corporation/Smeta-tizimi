# AI har joyda — yordamchi (Jarvis / QURAI AI) inventari va sahifa konteksti shartnomasi

Sana: 2026-12-22. Egasi: «AI tizimning hamma joyiga integratsiya bo'lishi kerak». Bu hujjat — bugungi holat inventari
va yangi BITTA mexanizm (sahifa konteksti shartnomasi) tavsifi.

## 1. Yordamchi bugun qanday ishlaydi (o'zgarishdan oldin)

| Qism | Fayl | Vazifasi |
|---|---|---|
| Panel (yagona yordamchi) | `frontend/src/umumiy/ui/AiHelper.tsx` | Oyna (kichik / yon panel / to'liq ekran / telefonda to'liq varaq), tablar: Suhbat, Jurnal, Fikr, Sozlamalar. `ai:ochish` hodisasini eshitadi (ixtiyoriy tayyor savol bilan). |
| Suhbat | `frontend/src/umumiy/ui/AiChat.tsx` | Mahalliy qatlam (navigatsiya, sahifa amallari, vositalar — `ui/yordamchi/ishlov.ts`), keyin server `/api/agent-ish` `kasb_savol` (NDJSON oqim). |
| Server quvuri | `frontend/functions/_shared/jarvis/chat.ts` (`kasbQuvur`) | Lavozim → mavzu qo'riqchisi → mahalliy o'qish vositalari (modelsiz) → rolga ruxsat etilgan faktlar → model → o'qish/preview vositalari sikli. |
| O'qish vositalari | `src/lib/jarvis/tool-registry.ts`, `functions/_shared/jarvis/read-tools.ts` | 28 ta nomli o'quvchi (F2 reestri, nakopitelniy, smeta qiymati, ombor, M-29, AOSR, shartnoma svodi, to'lov zanjiri, P&L …). Ruxsat serverda (`reads.visible`). |
| Yozuv | `src/lib/jarvis/write-tools.ts`, `src/lib/reestr/amal*.ts` | Faqat preview + foydalanuvchi tasdig'i (o'zgartirilmadi). |
| Shlyuz | `frontend/functions/api/agent-ish.ts` | Kirish, kompaniya, oqim. |
| Alohida panellar | `F2AiYordamchi`, `FaktAiYordamchi`, `F2BayroqAi`, `QabulTayyorlikAi`, `SmetaAiChat` (umumiy `AiYordamchiPanel`) | Sahifaga xos vositalar bilan 5 ta mahalliy panel. |

**Qayerdan ochiladi:** admin sarlavhasidagi Jarvis tugmasi (`AiHelperTugma`), `Ctrl+K`, telefonda pastki tab «Jarvis»,
matn belgilansa «AI: tushuntir» (`AiSelektsiya`), istalgan komponentdan `ai:ochish` hodisasi; Qobiq (`/q`) — «QURAI AI» qatori
(birinchi bosishda yuklanadi). `/boss` qobig'ida yashirin (o'z darchasi bor).

**Qanday kontekst olardi:** sahifa yo'li (`yolNaqshi`), tanlangan obyekt (PTO workspace), F2 akt id — faqat `/admin/f2-tarix`
va `/admin/f2-tayyorlash` da (serverda tekshiriladi, `verifiedPageContext`), Smeta Studio qoralamasi (faqat `/admin/smeta-studio`),
oldingi javob id lari (`entity-ctx`), kim (lavozim/ruxsat). Tanlangan qatorlar, ko'rinadigan jami va uning manbasi, davr — YO'Q.
Qobiq `/q` da yordamchi `/q/a/...` yo'lini olardi: sahifa bilimi, F2 akt va studio tekshiruvi bu yo'lni tanimasdi.

## 2. Qamrov: oldin → keyin (81 ta reestr sahifasi)

| | Oldin | Keyin |
|---|---|---|
| Yordamchi ochiladi (≤1 bosish) | 81 / 81 (admin); `/q` da ham | 81 / 81, admin va `/q` da bir xil panel |
| Nimani ko'rayotganini biladi (obyekt / hujjat / qoralama id) | 11 (10 obyekt sahifasi + Smeta Studio); `/q` da 0 | 81 (umumiy shartnoma: sahifa kaliti, domen, obyekt, davr, hujjat URL dan); `/q` da ham |
| Boy profil (hujjat turi va/yoki ko'rsatkichlar) | 0 | 32 sahifa profili, 18 ta «eng ko'p ishlatiladigan» |
| «Bu raqam qayerdan olingan?» (e'lon qilingan manba) | 0 | 20 sahifa (manba = mavjud o'qish vositasi; manbasiz ko'rsatkich — «noma'lum») |
| Hech biri (faqat sahifa nomi) | 70 (admin), 81 (`/q`) | 0 |

## 3. Mexanizm: sahifa konteksti shartnomasi

Fayl: `frontend/src/lib/jarvis/sahifa-kontekst.ts` (sof), `useSahifaKontekst.ts` (React), server `functions/_shared/jarvis/sahifa-kontekst.ts`.

```ts
type SahifaKontekst = { schema: 1; kalit; yol; nom; domen; kompaniyaId; obyektId; hujjat: { tur, id } | null; davr: 'YYYY-MM' | null;
  tanlangan: { tur, idlar[≤20] } | null; korsatkichlar: Array<{ kalit; nom; birlik: 'pul'|'miqdor'|'foiz'|'soni'; manba: { vosita, sorov } | null }> }
```

Uch qatlam:
1. **Umumiy (hamma sahifa):** `umumiyKontekst()` — reestrdan (`SAHIFALAR`, eng uzun mos yo'l, eski yo'llar, `/q/a/*`) va URL dan
   (`obyekt`, `oy`/`davr`, profil e'lon qilgan hujjat parametri). Sahifa kodi o'zgarmaydi.
2. **Profil (`PROFILLAR`):** sahifa domeni, hujjat parametri, ko'rinadigan ko'rsatkichlar va ularning MANBASI. Qiymat yo'q — faqat
   havola. Har manba so'rovi tegishli o'quvchi tahlilchisidan o'tishi testda tekshiriladi (`functions/_shared/jarvis/sahifa-kontekst.test.ts`).
3. **Sahifaning o'zi (ixtiyoriy):** `useSahifaKontekst({ kalit, kompaniyaId, tanlangan, hujjat, korsatkichlar })` — tanlangan
   qatorlar va h.k. Boshqa kompaniya yoki boshqa sahifa kaliti bilan kelgan qo'shimcha e'tiborsiz.

Qobiq oynasi (iframe) ichidagi sahifa kontekstini `postMessage` (`qobiq:sahifa-kontekst`, faqat o'z origin va o'z iframe)
orqali ota Qobiq yordamchisiga beradi; ota uni `sahifaKontekstTekshir` dan o'tkazadi va faqat shu sahifa ochiq bo'lsa ishlatadi.

**Taklif savollari** (`sahifaTakliflari`): har ko'rsatkichga ««X» qayerdan olingan?» (2 tagacha), «Bu yerda nima yetishmaydi?»,
domen bo'yicha «… tayyorlashga yordam ber» (yozuv baribir mavjud preview vositalari + tasdiq orqali), «Keyingi qadam nima?».
Panel tepasidagi «Shu sahifa: …» qatorida ko'rinadi (1 bosish; telefonda gorizontal aylantiriladi).

**«Bu raqamni tushuntir»:** tugma yoki belgilangan matn `[data-ai-korsatkich="kalit"]` ichida bo'lsa → so'rovga `izoh_korsatkich`.
Server modelni CHAQIRMAYDI: ko'rsatkichning e'lon qilingan o'quvchisi ishga tushadi va uning natijasi o'zgartirilmasdan,
manba nomi bilan qaytadi. Manba e'lon qilinmagan — «noma'lum, o'zim hisoblamayman». Ko'rsatkich kontekstda yo'q yoki ruxsat
tufayli tashlangan — rad. Token sarflanmaydi.

## 4. Xavfsizlik va token

- Mijoz yuborgan kontekst ishonchsiz. Server: `sahifaKontekstTekshir` (shakl, kompaniya mosligi, yo'l = kalit) →
  `navigationVisible` (menyu/route bilan bir xil ruxsat, taqiq va modul filtri) → ko'rsatkich vositasi `reads.visible` dan
  o'tmasa tashlanadi → obyekt so'rovdagi (a'zolik tekshiriladigan) obyektdan farq qilsa olib tashlanadi. Boshqa kompaniya
  konteksti butunlay tashlanadi. Testlar: `functions/_shared/jarvis/sahifa-kontekst.test.ts`, `chat.sahifa-kontekst.test.ts`.
- Modelga `sahifa-konteksti` bloki (~300–600 belgi): havolalar va nomlar, qiymat yo'q. Tafsilot kerak bo'lsa model mavjud
  o'qish vositalarini chaqiradi. Qoida: «raqamni hisoblama, manba=null — noma'lum, kontekst yozuvga ruxsat bermaydi».
- AI bazaga to'g'ridan yozmaydi; amal reestri (`amal.ts`, `amal-hali-yoq.ts`), billing, limit, model tanlash o'zgartirilmadi.

## 5. Xotira agenti uchun interfeys

`sahifaKontekstOl({ kompaniyaId, pathname, search, obyektId })` — joriy, tekshirilgan kontekst; `sahifaKontekstObuna(f)` —
o'zgarish; `sahifaKontekstXulosa(k)` — saqlash/modelga ixcham shakl; React: `useJoriySahifaKonteksti`. Xotira bu yerda qurilmadi.

## 6. Qolgan ishlar

- Sahifalar o'z ichida `useSahifaKontekst` (tanlangan qatorlar) va raqamlar ustida `data-ai-korsatkich` belgisini hali qo'ymagan —
  mexanizm tayyor, sahifa egalari bosqichma-bosqich qo'shadi.
- Logistika (yuk birjasi, haydovchi) uchun o'qish vositasi yo'q: ko'rsatkich «noma'lum» bo'lib e'lon qilingan.
- 5 ta alohida AI panel (F2/Fakt/bayroq/qabul/Studio) umumiy Jarvis bilan birlashtirilmadi.

## 7. Har sahifa (oldin → keyin)

| Kalit | Sahifa | Domen | Ochiladi | Oldin bilardi | Keyin biladi |
|---|---|---|---|---|---|
| dashboard | Rahbar paneli | rahbar | ha | faqat yo‘l | kalit+domen; ko‘rsatkich:shartnoma_svod→shartnoma_svod,qarz→tolov_zanjir |
| obyektlar | Obyektlar | obyekt | ha | faqat yo‘l | kalit+domen |
| loyiha | Loyihalar | obyekt | ha | faqat yo‘l | kalit+domen |
| mindmap | Mindmap (xarita) | obyekt | ha | faqat yo‘l | kalit+domen |
| grafik | Ish grafigi va pul oqimi | obyekt | ha | faqat yo‘l | kalit+domen |
| smeta-studio | Smeta studiyasi | smeta | ha | qoralama | kalit+domen; hujjat:smeta |
| holat | Smeta va Fakt / LRV | smeta | ha | obyekt | kalit+domen; ko‘rsatkich:smeta_qiymati→estimate_total,farq→discrepancy |
| loyiha-smeta | Loyiha ↔ Smeta ↔ Fakt | smeta | ha | faqat yo‘l | kalit+domen |
| begona-smeta | Begona smetani tekshirish | smeta | ha | faqat yo‘l | kalit+domen |
| smeta-narxlash | Smetani narxlash (RES) | smeta | ha | obyekt | kalit+domen; ko‘rsatkich:narx_osishi→narx_dinamika |
| narx-dalil | Narx dalili (Обоснование цен) | smeta | ha | faqat yo‘l | kalit+domen |
| narx-tekshiruv | Narx tekshiruvi (usta narxi) | smeta | ha | faqat yo‘l | kalit+domen |
| nakrutka | Nakrutka (ustama) | smeta | ha | faqat yo‘l | kalit+domen |
| narxlar | Narxlar nazorati | smeta | ha | obyekt | kalit+domen |
| narx-manbalari | Narx manbalari (katalog, faktura, КП) | smeta | ha | faqat yo‘l | kalit+domen |
| narx-indekslari | Narx indekslari (oʻzgarish koeffitsientlari) | smeta | ha | faqat yo‘l | kalit+domen |
| oferta | Tender oferta | smeta | ha | faqat yo‘l | kalit+domen |
| fakt | Fakt kiritish | fakt | ha | obyekt | kalit+domen; ko‘rsatkich:farq→discrepancy |
| naryad | Naryad (brigada topshirig‘i) | fakt | ha | faqat yo‘l | kalit+domen |
| foto | Foto-dalil | fakt | ha | faqat yo‘l | kalit+domen |
| m29 | M-29 (material sarfi) | m29 | ha | faqat yo‘l | kalit+domen; ko‘rsatkich:m29_holat→m29_holat |
| f2-tayyorlash | F2 tayyorlash | f2 | ha | obyekt+akt | kalit+domen; hujjat:f2; ko‘rsatkich:f2_holat→f2_register |
| f2 | F2 import (tayyor F2 faylidan) | f2 | ha | obyekt | kalit+domen |
| f2-tarix | F2 tarixi va tasdiqlash | f2 | ha | obyekt+akt | kalit+domen; hujjat:f2; ko‘rsatkich:f2_holat→f2_register,f3→forma3_royxat |
| f2-reestr | F2 reestri | f2 | ha | faqat yo‘l | kalit+domen; ko‘rsatkich:f2_reestr→f2_register |
| nakopitelniy | Nakopitelniy va F3 | f2 | ha | obyekt | kalit+domen; ko‘rsatkich:nakopitelniy→cumulative,f3→forma3_royxat |
| solishtiruv | Solishtiruv (qayerda farq bor) | moliya | ha | faqat yo‘l | kalit+domen |
| moliya | Moliya (to‘lov, xarajat) | moliya | ha | faqat yo‘l | kalit+domen; ko‘rsatkich:tolovlar→zakazchik_tolov,qarz→tolov_zanjir |
| shartnoma-liniya | Shartnomalar va tomonlar | shartnoma | ha | faqat yo‘l | kalit+domen; hujjat:shartnoma; ko‘rsatkich:shartnoma_svod→shartnoma_svod |
| qarzdorlik | Qarzdorlik (postavshik, subpudrat) | moliya | ha | faqat yo‘l | kalit+domen; ko‘rsatkich:qarz→tolov_zanjir |
| buxgalteriya | Buxgalteriya (provodka, hisob-kitob) | moliya | ha | faqat yo‘l | kalit+domen; ko‘rsatkich:pnl→obyekt_pnl |
| kontragentlar | Kontragentlar | moliya | ha | faqat yo‘l | kalit+domen |
| yetkazuvchi | Yetkazuvchi: bugun | taminot | ha | faqat yo‘l | kalit+domen |
| subpudratchi | Subpudratchi: bugun | hujjat | ha | faqat yo‘l | kalit+domen |
| subpudrat | Subpudrat boshqaruvi | hujjat | ha | obyekt | kalit+domen |
| documents | Disk | hujjat | ha | faqat yo‘l | kalit+domen; hujjat:hujjat |
| hujjat-nazorat | Hujjat nazorati | hujjat | ha | obyekt | kalit+domen |
| aosr | Yashirin ishlar akti (АОСР) | hujjat | ha | faqat yo‘l | kalit+domen; hujjat:aosr; ko‘rsatkich:aosr→aosr_holat |
| nazorat | Texnik nazorat | nazorat | ha | faqat yo‘l | kalit+domen |
| nazorat/tekshiruv | Yangi tekshiruv (sayt) | nazorat | ha | faqat yo‘l | kalit+domen |
| nazorat/jurnal | Tekshiruvlar jurnali | nazorat | ha | faqat yo‘l | kalit+domen |
| zakazchik | Buyurtmachi kabineti | tomon | ha | faqat yo‘l | kalit+domen |
| taqdimlar | Tomonlar hujjatlari | tomon | ha | faqat yo‘l | kalit+domen |
| murojaatlar | Murojaatlar (remark, so‘rov) | tomon | ha | faqat yo‘l | kalit+domen |
| chizmalar | Chizmalar va revizyalar | hujjat | ha | faqat yo‘l | kalit+domen |
| loyihachi | Loyihachi: bugun | hujjat | ha | faqat yo‘l | kalit+domen |
| laboratoriya | Laboratoriya (sinov so‘rovlari) | nazorat | ha | faqat yo‘l | kalit+domen |
| hujjat-aylanish | Hujjat aylanishi (kiruvchi, xat, tasdiq) | hujjat | ha | faqat yo‘l | kalit+domen; hujjat:hujjat; ko‘rsatkich:navbat→approval_queue |
| logistika | Ta‘minot va sklad | ombor | ha | faqat yo‘l | kalit+domen; hujjat:zayavka; ko‘rsatkich:qoldiq→warehouse_balance |
| xarid | Xarid navbati | taminot | ha | faqat yo‘l | kalit+domen |
| tender | Tender / xarid | taminot | ha | faqat yo‘l | kalit+domen |
| yuk-birjasi | Yuk birjasi | logistika | ha | faqat yo‘l | kalit+domen; hujjat:reys; ko‘rsatkich:reys→noma’lum |
| bozor-sorov | Bozordan narx so‘rash | taminot | ha | faqat yo‘l | kalit+domen |
| bozor-kabinet | Bozor kabineti (sotuvchi) | taminot | ha | faqat yo‘l | kalit+domen |
| bozor-moderatsiya | Bozor moderatsiyasi | taminot | ha | faqat yo‘l | kalit+domen |
| tender-ochiq | Ochiq tender (lot, taqqos, bayonnoma) | taminot | ha | faqat yo‘l | kalit+domen |
| haydovchi | Haydovchi rejimi | logistika | ha | faqat yo‘l | kalit+domen; hujjat:reys |
| erp | Texnika | taminot | ha | faqat yo‘l | kalit+domen |
| hr | Kadrlar, KPI va ish haqi | hr | ha | faqat yo‘l | kalit+domen; ko‘rsatkich:kadr→kadr_holat |
| sotuv | Uy sotish | sotuv | ha | faqat yo‘l | kalit+domen |
| kompaniya | Kompaniya, a‘zolar va modullar | kompaniya | ha | faqat yo‘l | kalit+domen |
| system-control | Integratsiyalar va audit | kompaniya | ha | faqat yo‘l | kalit+domen |
| hujjat-dizayn | Hujjatlar dizayni | kompaniya | ha | faqat yo‘l | kalit+domen |
| tokenlar | Tokenlar va obuna | kompaniya | ha | faqat yo‘l | kalit+domen; ko‘rsatkich:token→token_balans |
| ai-agentlar | AI ishchilar | kompaniya | ha | faqat yo‘l | kalit+domen |
| korzinka | Korzinka | kompaniya | ha | faqat yo‘l | kalit+domen |
| kutilmoqda | Sizdan kutilmoqda | shaxsiy | ha | faqat yo‘l | kalit+domen; ko‘rsatkich:navbat→approval_queue |
| ish-joylarim | Ish joylarim | shaxsiy | ha | faqat yo‘l | kalit+domen |
| kurs | Kurs (o‘rganish) | shaxsiy | ha | faqat yo‘l | kalit+domen |
| topshiriqlar | Mening topshiriqlarim | shaxsiy | ha | faqat yo‘l | kalit+domen; ko‘rsatkich:topshiriq→task_list |
| mutaxassis | Mening xizmatlarim | shaxsiy | ha | faqat yo‘l | kalit+domen |
| osuvchi | Tizim o‘rganishi | shaxsiy | ha | faqat yo‘l | kalit+domen |
| akkaunt | Akkaunt markazi | shaxsiy | ha | faqat yo‘l | kalit+domen |
| imzo | Mening imzom | shaxsiy | ha | faqat yo‘l | kalit+domen |
| sozlamalar | Sozlamalar markazi | shaxsiy | ha | faqat yo‘l | kalit+domen |
| tomonlar-katalog | Tomonlar (katalog, hamkorlarim) | shaxsiy | ha | faqat yo‘l | kalit+domen |
| suhbatlar | Suhbatlar | shaxsiy | ha | faqat yo‘l | kalit+domen |
| bugun | Bugun | shaxsiy | ha | faqat yo‘l | kalit+domen |
| ruxsatlar-jadvali | Ruxsatlar jadvali | kompaniya | ha | faqat yo‘l | kalit+domen |
| boshqaruv | Platforma boshqaruvi | platforma | ha | faqat yo‘l | kalit+domen |
| tizim-xaritasi | Tizim xaritasi | platforma | ha | faqat yo‘l | kalit+domen |
