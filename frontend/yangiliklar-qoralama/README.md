# «Nima yangi» — QORALAMA yozuvlar (hali e'lon qilinmagan)

Bu papka `scripts/yangiliklar-yigish.mjs` va vite plagini tomonidan O'QILMAYDI: bu yerdagi fayllar `/yangiliklar.json` ga tushmaydi va foydalanuvchiga ko'rinmaydi.
Ular 04.12 kechasidagi PR'lar uchun tayyorlangan; funksiya prodga chiqmaguncha e'lon qilinmaydi (yangilik «bor» deb aytib, tugma yo'q bo'lib qolmasin).

## E'lon qilish (har yozuv, o'z PR'i prodga chiqqanda)
1. Tegishli PR merge va deploy bo'lganini tekshiring.
2. `git mv frontend/yangiliklar-qoralama/<fayl>.json frontend/yangiliklar/<fayl>.json`
3. Kerak bo'lsa `sana` ni va fayl nomidagi `YYYYMMDD` ni haqiqiy deploy sanasiga o'zgartiring (yangi id eskilaridan katta bo'lishi uchun nom sanasi oxirgi e'lon qilingandan kam bo'lmasin). Matnni funksiyaning haqiqiy holatiga moslang (masalan, migratsiya qo'llanmagan bo'lsa — e'lon qilmang).
4. `npx vitest run src/_shared/versiya.test.ts` va `npx vite build`; PR; merge.

## Yozuv — PR
| Fayl | PR |
|---|---|
| obyekt-sahifa-tez-ochiladi | #819 |
| pto-nazorat-hisoboti | #823 |
| f2-saqlanmagan-jami | #828 |
| transport-smeta-importi | #830 |
| bildirishnoma-telegram-push | #831 |
| windows-oflayn-navbat | #832 |
| windows-m29 | #833 |
| aosr-qamrov-texnadzor-stoli | #834 |
| qurilmalar-royxati | #835 |
| android-bildirishnomalar-markazi | #827 |
| narx-dinamikasi | #806 va uning stekidagi #818 (F1–F6; to'liq stek merge bo'lgach) |
| nomalum-summalar | #825 va #836 |

Eslatma: yozuvlar faqat o'zbek lotinda (mexanizmda ru/en yo'q).
