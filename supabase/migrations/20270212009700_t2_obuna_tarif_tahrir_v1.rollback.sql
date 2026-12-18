-- Rollback: 20270212009700. Faqat tahrir funksiyasi olib tashlanadi; tarif qiymatlari saqlanadi.
drop function if exists public.t2_boshqaruv_obuna_tarif_saqla_v1(bigint, jsonb, uuid);
