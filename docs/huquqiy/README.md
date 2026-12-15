# Huquqiy hujjatlar va rozilik daftari

**Loyiha — yurist ko'rib chiqishi tavsiya etiladi.** (Bu eslatma faqat shu papkada; foydalanuvchiga banner sifatida ko'rsatilmaydi.)

## Matnlar qayerda
- `frontend/sayt-matn/sinov-shartlar.{uz,ru}.html` -> `/sinov-shartlar` (`/ru/...`)
- `frontend/sayt-matn/maxfiylik-siyosati.{uz,ru}.html` -> `/maxfiylik-siyosati`
- `frontend/sayt-matn/rozilik.{uz,ru}.html` -> `/rozilik` (shaxsga doir ma'lumotlarga alohida rozilik)
- Versiyalar: `frontend/sayt-matn/huquqiy-versiya.json`. Xesh va versiya: `frontend/src/lib/huquqiy/versiyalar.generated.json` (generator).
- `/maxfiylik` (eski Play-Market statik sahifasi) tegilmagan; ikki siyosat sahifasi borligini yurist ko'rsin.

## Rejim va rekvizitlar (egasi to'ldiradi): `frontend/public/kompaniya-rekvizit.json`
- `rejim`: `"sinov"` (hozir) yoki `"ishchi"` (MChJ ochilgach).
- `operator.fio`, `operator.manzil` (ixtiyoriy): YaTT/jismoniy shaxs operator.
- `aloqa.telegram`, `aloqa.email`: administrator bilan bog'lanish.
- MChJ uchun: `kompaniya.*`, `bank.*`, `tasdiqlangan: true`, `rejim: "ishchi"`, so'ng hujjat versiyasini oshiring. `ishchi` da to'lov tugmalari va schet qaytadi (kod o'chirilmagan).

## Versiyani oshirish
1. `sayt-matn/*.html` ni tahrirlang, `huquqiy-versiya.json` dagi sanani yangilang.
2. `cd frontend && node scripts/huquqiy-yigish.mjs && node scripts/sayt-yigish.mjs`
3. Yangi migratsiya: `t2_royxat_hujjat_versiya` ga yangi qator (yangi hash), eski qatorda `joriy=false`. Shundan keyin barcha foydalanuvchiga blokirovka oynasi chiqadi.

## Rozilik daftari
`t2_royxat_rozilik` (insert-only, RLS yopiq, faqat service_role RPC), `t2_royxat_hujjat_versiya`. Migratsiya `20270212004975` — **prodga qo'llanmagan** (egasi qo'llaydi). Superadmin: Boshqaruv -> «Shubhali ro'yxatlar» tabi ostida «Huquqiy rozilik».
Egasi `t2_huquqiy_rozilik` nomini so'ragan edi; `domen.ts` PREFIKS reestriga `t2_huquqiy` yozilmagani uchun mavjud `t2_royxat_*` prefiksi ishlatildi. Nomni o'zgartirish uchun reestrga `'t2_huquqiy'` (platforma) qo'shishni egasi tasdiqlashi kerak; migratsiya hali qo'llanmagani uchun nom almashtirish bitta migratsiya.

## Yurist tekshirishi kerak
Saqlash muddatlari (hisob + 30 kun, rozilik daftari 3 yil, xavfsizlik jurnali 12 oy, murojaatlar 12 oy), ma'lumotlar bazasini ro'yxatdan o'tkazish majburiyati, chet elga uzatish, 27¹-modda (`LOKALIZATSIYA_XAVF.md`), sinov shartlaridagi javobgarlik cheklovlari.

## Keyingi ish
Android/Windows native ekranlarida rozilik darvozasi: server tomoni tayyor (`GET /api/profil?rozilik=1`, `POST /api/profil {amal:"rozilik_qabul"|"rozilik_qaytar"}`, kanal sarlavhadan aniqlanadi), native ekran keyingi ish; hozir ular buzilmaydi.
