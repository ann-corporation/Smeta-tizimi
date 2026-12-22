# ESF (ЭСФ) va E-IMZO integratsiyasi

Holat: 22.12.2026. Operator bilan shartnoma yo'q, shuning uchun hech narsa jonli servisda sinalmagan.
Maqsad: operator ulanganda ish **sozlash** bo'lsin, qayta yozish emas.

## 1. Hozir nima bor

| Qism | Joy | Nima qiladi |
|---|---|---|
| ESF tayyorlash (neytral) | `frontend/src/lib/esf/esf-tayyorlash.ts`, `components/forma3/Forma3EsfBolim.tsx` | Forma 3 dan rekvizit tekshiruvi, neytral JSON va CSV. Summa F3 dan ko'chiriladi |
| IKPU / birlik kodi xotirasi | `lib/esf/esf-kod-xotira.ts`, `t2_esf_kod` | Bir marta kiritilgan kod keyingi ESF da taklif qilinadi; taxmin yo'q |
| ESF holati | `t2_forma3.esf_holat`, `esf_tashqi_id` | Tayyor / yuborildi / qabul / rad + operatordagi hujjat ID. Buxgalteriya (`bux_qqs_holat_v1`) shuni o'qiydi |
| Kiruvchi QQS | `admin/buxgalteriya/EsfHolat.tsx`, `t2_qarz_asos.esf_*` | Xarid hujjatining ESF raqami, sanasi, xavf darajasi, to'lov sanasi |
| **Yangi:** kanonik ESF hujjati | `lib/esf/esf-hujjat.ts` | QURAI ma'lumotidan ESF tuzilmasi, summalar butun tiyinda; yo'q maydonlar ro'yxati |
| **Yangi:** qat'iy validator | `lib/esf/esf-validator.ts` | STIR, sana, IKPU (17 raqam), NDS siz + QQS = NDS bilan aynan, QQS stavkaga mos, jami = qatorlar |
| **Yangi:** provayder adapteri | `functions/_shared/esf/provayder.ts` | Interfeys: qoralama yaratish, holat olish, imzolangan faylni olish. Sukut: «sozlanmagan» |
| **Yangi:** webhook | `functions/_shared/esf/webhook.ts`, `functions/api/didox-webhook.ts`, migratsiya `20270212011400_t2_esf_webhook_v1` | Imzo va vaqt tekshiruvi, idempotent yozuv, Forma 3 ga bog'lash |
| **Yangi:** Soliq tuzilmasida yuklab olish | Forma 3 → «E-faktura (ESF) tayyorlash» | Buxgalter faylni operator kabinetiga qo'lda yuklaydi |
| **Yangi:** kiruvchi ESF JSON | Buxgalteriya → QQS → «ESF kiritish» | Fayldan ESF raqami va sanasi to'ldiriladi, summa va STIR solishtiriladi |

E-IMZO: QURAI imzosi hozir faqat `tizim` usuli (`lib/imzo/yadro.ts`). E-IMZO bilan imzolash yo'q.

## 2. Maqsadli oqim

1. F-2 imzolanadi → Forma 3 tuziladi (mavjud).
2. Forma 3 dan kanonik ESF hujjati quriladi (`esfHujjatQur`), validator o'tkaziladi (`esfValidatsiya`, `chiquvchi`).
3. Server provayder orqali operatorda **qoralama** yaratadi (`esfQoralamaYubor` → `qoralamaYarat`), tashqi ID `t2_forma3.esf_tashqi_id` ga yoziladi.
4. Foydalanuvchi **o'z brauzerida E-IMZO plagini** bilan imzolaydi. Imzo (PKCS#7) brauzerdan operatorga yoki server orqali uzatiladi — kalit va parol serverga hech qachon kelmaydi.
5. Operator webhook yuboradi → `/api/didox-webhook` → `t2_esf_webhook_qabul_v1` → Forma 3 `esf_holat` (yuborildi / qabul / rad).
6. Buxgalteriya QQS reyestri shu holatni ko'radi (alohida bog'lash kerak emas). Imzolangan fayl `imzolanganYuklab` bilan olinib Diskka qo'yiladi (keyingi bosqich).

Kiruvchi tomoni: yetkazuvchi ESF → (hozir) JSON fayl qo'lda yuklanadi → xarid hujjatiga ESF raqami/sanasi; (keyin) operatordan ro'yxat olinadi.

## 3. Xavfsizlik qoidalari

- Sukut: `ESF_PROVIDER` bo'sh → har amal `ESF_NOT_CONFIGURED`, serverdan tashqariga so'rov ketmaydi (test bilan isbotlangan).
- Nomi bor, adapteri yo'q → `ESF_PROVIDER_NOT_IMPLEMENTED`.
- Yaroqsiz hujjat operatorga hech qachon yuborilmaydi (avval validator).
- Webhook: `ESF_WEBHOOK_SECRET` (kamida 32 belgi) bo'lmasa 501; imzosiz, soxta imzoli, ±300 soniyadan eski, 64 KB dan katta, shakli noto'g'ri so'rov rad etiladi. Takror hodisa hech narsani o'zgartirmaydi; bir xil ID va boshqa tana — 409.
- Yakuniy holat (qabul/rad) kech kelgan «yuborildi» bilan pastga tushmaydi. Bekor qilingan Forma 3 bog'lanmaydi. Bir ID ikki Forma 3 da bo'lsa — hech biri o'zgarmaydi (`kop_mos`).
- Bazada ESF mazmuni, kalit, parol, sertifikat saqlanmaydi: faqat hodisa ID, tashqi ID, holat, tana sha256.

## 4. Tayangan ochiq manbalar va TEKSHIRILMAGAN narsalar

Rasmiy hujjatlar topilmadi yoki ochiq emas. Didox partnyor API hujjati (`api-partners.didox.uz`) ochiq qidiruvda chiqmadi; partnyor kirishi talab qilinadi.
Topilganlari (iqtibossiz, faqat yo'nalish uchun):

- `github.com/mirzaevoff/didox` — norasmiy Node.js SDK (README o'zi «unofficial» deydi): partnyor tokeni, yuridik shaxs bilan kirish, qoralama yaratish, hujjat turi «002» (hisob-faktura), qator maydonlari `catalogCode`, `measureId`, `vatRate`, `deliverySum`.
- buxgalter.uz maqolasi: Didox ESF ni ТТН bilan birlashtirgan «gibrid» hisob-faktura.
- E-IMZO: norasmiy paketlar (`imzo-agnost`, `eimzo-client`, `@truschery/eimzo`, `eimzo-sign-vue`) — E-IMZO kompyuterdagi ilova bilan lokal ulanish orqali ishlaydi; har domen uchun alohida API kalit kerak; PKCS#7 imzo.

Tekshirilmagan (operator bilan albatta solishtirilsin):

1. **Soliq JSON maydon nomlari** (`FacturaDoc`, `ContractDoc`, `SellerTin`, `ProductList.Products[].CatalogCode/MeasureId/DeliverySum/VatSum/DeliverySumWithVat` va h.k.) — umumiy tarqalgan tavsifdan, rasmiy sxema emas. Yuklab olingan fayl operator kabinetida qabul qilinishi sinalmagan.
2. Operator API manzillari, autentifikatsiya, qoralama → imzo → yuborish ketma-ketligi, holat nomlari.
3. Webhook imzo sxemasi: hozirgi HMAC-SHA256 (`X-ESF-Timestamp`, `X-ESF-Signature`) QURAI ning neytral sxemasi. Operator boshqa sxema ishlatsa (IP ro'yxati, boshqa sarlavha), adapter o'z tekshiruvchisini beradi.
4. Webhook tanasi shakli (`hodisa_id`, `tashqi_id`, `holat`) — bizning shakl; operator payloadini shu shaklga adapter o'giradi.
5. IKPU 17 raqam; ruxsat etilgan QQS stavkalari 0 va 12 % (`NDS_SUKUT_FOIZ`); QQS qator bo'yicha ±1 tiyin farqqa ruxsat. Rasmiy qoida bilan tasdiqlansin.
6. Birlik narxi miqdorga aniq bo'linmasa bo'sh qoldiriladi — operator bunday qatorni qanday qabul qilishi noma'lum.
7. E-IMZO brauzer integratsiyasi (plagin chaqiruvi, sertifikat tanlash) — hali yozilmagan.

## 5. Operatorni ulash (keyin)

1. Adapter fayli: `functions/_shared/esf/<operator>.ts` — `EsfProvayder` ni bajaradi, `ESF_ADAPTERLAR` ga qo'shiladi. Faqat HTTP chaqiruv va maydon o'girish; xarita, validator, webhook, baza o'zgarmaydi.
2. Server secretlari (faqat Cloudflare secret, kodga va chatga yozilmaydi): `ESF_PROVIDER`, `ESF_WEBHOOK_SECRET`, operator kalitlari.
3. Migratsiya `20270212011400_t2_esf_webhook_v1` egasi tasdig'i bilan qo'llanadi.
4. Sinov stendida: qoralama → brauzerda E-IMZO imzo → holat webhooki → Forma 3 holati → QQS reyestri.

## 6. Egasi beradi

- Operator (Didox yoki boshqa) bilan shartnoma va partnyor API hujjati.
- API kalitlari — faqat server secret sifatida.
- Sinov stendi (sandbox) kirishi va sinov STIR lari.
- Webhook imzo sxemasi va IP manzillari (operatordan).
- E-IMZO domen API kaliti (qurai domeni uchun).
- Buxgalter/yurist tasdig'i: majburiy maydonlar, IKPU, stavkalar.
