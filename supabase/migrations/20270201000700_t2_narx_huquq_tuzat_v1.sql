-- NARX-DINAMIKA huquq tuzatish (prodda 2026-12-05 qo'llangan).
-- Supabase default privileges yangi jadval/funksiyalarga service_role uchun to'liq huquq beradi;
-- F1/F3/F4/F6 acceptance testlari (ACC3/ACC4/ACC6) talab qilgan cheklov: jadvallarga faqat RPC (security definer) orqali yozish,
-- ichki funksiyalar service_role ga ochiq emas. Barcha yozuvchi funksiya/triggerlar security definer — tekshirildi.
revoke insert, update, delete, truncate on public.t2_narx_kuzatuv, public.t2_narx_davr, public.t2_narx_indeks,
  public.t2_shartnoma_narx_shart, public.t2_obyekt_narx_kesh, public.t2_obyekt_narx_iflos, public.t2_narx_signal_sozlama from service_role;
revoke execute on function public._t2_narx_dinamika_hisobla_v1(bigint, date, date, integer) from service_role;
revoke execute on function public._t2_narx_signal_tekshir_v1(bigint, bigint, date, jsonb) from service_role;
