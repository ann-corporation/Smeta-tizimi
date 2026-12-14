-- T2-F6-BOTLAR-001 3-bosqich: ishlamagan AI ishchilarni TO'XTATISH (egasi 08.12: «AI ishchilar hech qachon ishlamagan, foyda bermadi — axlat»).
-- Prod dalili (faqat o'qish, 14.12): 6 ishchi; oxirgi 30 kunda 27 ish bajarildi (kunlik_nazoratchi 23, tizim_sogligi 3, hujjat_tekshiruvchi 1), 0 ta natija qabul qilindi
-- (t2_ai_natija holat oqildi/bajarildi = 0), aosr_tekshiruvchi / narx_kuzatuvchi / internet_kuzatuvchi — 0 ish. Ularning o'rniga F6 botlari (20270212004200/4300).
-- Ma'lumot O'CHIRILMAYDI (27 natija qatori tarix sifatida qoladi, 30 kunda avto-tozalash eski funksiyada qoladi); faqat o'chiriladi: faol=false (ro'yxat/jadval/ish navbati ko'rmaydi) va yoqilgan=false.
-- Qayta yoqish: rollback (yoki t2_ai_ishchi.faol = true + sozlamani qayta yoqish).
update public.t2_ai_sozlama set yoqilgan = false where yoqilgan;
update public.t2_ai_ishchi set faol = false where faol;
