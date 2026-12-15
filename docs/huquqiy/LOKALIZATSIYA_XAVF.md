# Shaxsga doir ma'lumotlarni lokalizatsiya qilish xavfi (egasi uchun)

Holat: 2026-12-16. Bu hujjat QURAI ning hozirgi holatini halol bayon qiladi; **muvofiqlik da'vo qilinmaydi**.

## Muammo
O'zbekiston qonuniga (ZRU-547, 27¹-modda) ko'ra O'zbekiston fuqarolarining shaxsga doir ma'lumotlari ularni yig'ish, tizimlashtirish va saqlash vaqtida **O'zbekiston hududidagi texnik vositalarda, belgilangan tartibda ro'yxatdan o'tgan ma'lumotlar bazalarida** qayta ishlanishi kerak.

QURAI hozir: Supabase (ma'lumotlar bazasi, O'zbekiston tashqarisida), Cloudflare (Pages/Functions/R2), Resend (email), Telegram, Google (kirish). Ya'ni asosiy ma'lumotlar bazasi chet elda. Maxfiylik siyosati (`/maxfiylik-siyosati`, 8-bo'lim) buni foydalanuvchiga ochiq aytadi va alohida rozilik so'raydi, lekin **rozilik 27¹-moddadagi lokalizatsiya talabini o'zi bajarmaydi** (yurist tasdiqlashi kerak).

## Variantlar
1. **Mahalliy replika (asosiy nusxa)**: O'zbekiston hududidagi serverda (ro'yxatdan o'tgan bazada) shaxsga doir ma'lumotlar (`t2_foydalanuvchi`, kirish usullari, rozilik daftari, email/telefon) asosiy nusxasi; chet eldagi tizim undan foydalanadi yoki unga sinxronlanadi. Kamchilik: murakkab arxitektura, sinxronlash xavfi, xarajat.
2. **Butun xizmatni O'zbekiston hostingiga ko'chirish** (lokal Postgres + ilova): eng toza huquqiy holat, lekin Supabase/Cloudflare imkoniyatlarini yo'qotish va katta ish.
3. **Sinov davrida o'zgartirmaslik, xavfni qabul qilish**: hozirgi holat; faqat ochiq ogohlantirish va alohida rozilik bilan, kichik sinov auditoriyasi bilan cheklangan. Ommaviy ishga tushirishdan oldin 1 yoki 2 ni tanlash kerak.

## Tavsiya
Ommaviy (ishchi) rejimga o'tishdan oldin yurist bilan 27¹-modda, ma'lumotlar bazasini ro'yxatdan o'tkazish va chet elga uzatish tartibini aniqlang, so'ng 1 yoki 2 ni tanlang. Tanlovgacha: sinov auditoriyasini kichik tuting, matnlardagi ochiq ogohlantirishni saqlang.
