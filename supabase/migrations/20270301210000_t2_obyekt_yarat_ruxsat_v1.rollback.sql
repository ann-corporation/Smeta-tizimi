-- Rollback 20270301210000: ATAYLAB hech narsa o'zgartirmaydi.
-- Migratsiya faqat ruxsat tekshiruvini tiklaydi (productionda hech narsa qilmagan). Orqaga qaytarish tekshiruvni
-- o'chirish bo'lardi - productionda u migratsiyadan oldin ham bor edi.
select 'rollback: ozgarish yoq, object.write tekshiruvi saqlanadi' as natija;
