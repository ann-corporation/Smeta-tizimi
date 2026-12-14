-- Rollback: AI ishchilarni qayta ko'rsatadi. Oldin yoqilgan edi (14.12 holati): kunlik_nazoratchi, hujjat_tekshiruvchi, aosr_tekshiruvchi, tizim_sogligi (har biri 1 ta sozlama).
update public.t2_ai_ishchi set faol = true where kod in ('aosr_tekshiruvchi', 'hujjat_tekshiruvchi', 'internet_kuzatuvchi', 'kunlik_nazoratchi', 'narx_kuzatuvchi', 'tizim_sogligi') and not faol;
update public.t2_ai_sozlama set yoqilgan = true where ishchi_kod in ('aosr_tekshiruvchi', 'hujjat_tekshiruvchi', 'kunlik_nazoratchi', 'tizim_sogligi') and not yoqilgan;
