# Planyorka (obyekt yig'ilishi) bayoni

Yo'l: Murojaatlar sahifasi, «Planyorka bayonlari» bo'limi (`/admin/murojaatlar?bolim=planyorka&id=`). Yangi menyu ochilmagan.

## Qoida
1. Bayonni **obyekt egasi bo'lgan kompaniya** yozadi (rahbar, PTO, prorab: `fakt.write` + murojaat huquqi, o'z obyekti doirasida). Qoralama faqat unga ko'rinadi.
2. Qatnashchi tanlovi: shu obyekt ochilgan tomonlar, shu obyektda ishi bor subpudratchilar, buyurtmachi tayinlagan nazoratchi.
3. **Ikkinchi topshiriq tizimi yo'q.** Yakunlanganda mas'uli bor har qaror `t2_topshiriq_ber_v1` orqali oddiy topshiriq bo'ladi. Muddat, holat, rad va tasdiq faqat `t2_topshiriq` da; bayon ularni jonli o'qiydi. Mas'ulsiz band «ma'lumot uchun».
4. Yakunlash atomar: bitta qaror o'tmasa (aloqa to'xtagan, muddat yo'q) hech biri yozilmaydi, xato bandning raqamini aytadi.
5. Yakunlangan bayon o'zgarmaydi. Yopilmagan qarorlar keyingi bayonda «oldingi» bo'lib ko'rinadi.
6. Ko'rish: qatnashgan firma, obyekt unga **hozir ham ochiq** bo'lsa. Aloqa yoki ruxsat tugasa bayon, ro'yxat va karta yopiladi. Begona xodim ismi va rad izohi uchinchi tomonga chiqmaydi. Pul yo'q.
7. Bevosita aloqasi yo'q (buyurtmachi tayinlagan) nazoratchiga topshiriq berilmaydi: u bayonni ko'radi.

## Birinchi ekran
Navbat yadrosi `_t2_kutilmoqda_asos` ning oxirgi satri yamaladi (`_t2_planyorka_navbat_v1`): har obyektga bitta karta, «muddati o'tgan qaror N ta» (egasiga rad etilganlar ham). O'z firmasi bajaradigan qaror bu yerda sanalmaydi, u topshiriq kartasi bo'lib chiqadi.

Qo'llash tartibi: #1352 ning `20270303210000` migratsiyasi `t2_kutilmoqda_v1` ni qayta yozadi, yadroga esa tegmaydi (faqat matn yamaydi). Shuning uchun u oldin, keyin yoki qayta qo'llansa ham planyorka kartasi yo'qolmaydi.

## Hujjat
«ПРОТОКОЛ СОВЕЩАНИЯ» xlsx va PDF: qatnashganlar, qaror, mas'ul, muddat, chop etilgan kundagi holat, eski yopilmagan qarorlar, imzo joylari. Yuklab olish mavjud pullik yo'ldan (`hujjat` toifasining amaldagi narxi, yangi narx qatori yo'q).

## Ochiq savollar (egasi)
- Buyurtmachi va nazoratchi o'zi bayon yozishi: hamkor yozishi ochilganda.

Sinov: `supabase/tests/planyorka-pglite.mjs`, `functions/api/tomon-planyorka.test.ts`, `src/admin/zakazchik/planyorka.test.tsx`, `src/lib/planyorka/hujjat.test.ts`.

# Hamkor yozishini ochishga tayyorlik (20270304130100)

Yozish hamon yopiq (`HAMKOR_YOZISH = "0"`), bu migratsiya uni ochmaydi. Nazoratning 14-tekshiruvidagi uch band yopildi:
1. **Imzochi roli obyekt bo'yicha.** Rol faqat shu obyektni ochgan aloqadan olinadi. Hamkor tanlagan imzochini hamkorlik davom etganda boshqa hech kim o'zgartirmaydi. Aloqa yopilsa yoki obyekt undan olinsa, obyekt egasi yoki yangi tomon uni almashtiradi, auditda eski odam qoladi.
2. **O'z to'lovini o'zi tasdiqlamaslik** (`OZ_TOLOV_TASDIQ`): to'lovchi kompaniyada ham a'zo odam to'lov xabarini tasdiqlamaydi, javob kim tasdiqlay olishini aytadi. Rad etish ochiq.
3. **Kunlik chek** (`KUNLIK_CHEK`): bitta hamkorga bir tomondan kuniga 100 murojaat va 30 to'lov xabari.

Ataylab qilinmadi: `vakolat_ber` ni `TOMON_YOZISH` ro'yxatiga qo'shish. U ro'yxatga yangi nom qo'shadi, egasining alohida roziligi kerak. Hamkorga yozishni ochish ham egasining qarori.

Sinov: `supabase/tests/hamkor-yozish-tayyor-pglite.mjs`. Tashqi tomonlarning birinchi kuni: `frontend/e2e/tashqi` (telefon o'lchamidagi brauzer).
