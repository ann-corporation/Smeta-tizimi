-- QO'LLANMAYDI (egasi tasdiqlaydi). Q1: superadmin pult uchun hujjat daromadi — oy x kompaniya x amal kesimida sof token sarfi (faqat o'qish).
-- Manba: t2_token_harakat (o'zgarmas daftar). Sarf qatori: tur='sarf' (miqdor manfiy). Qaytarish: tur='qaytarish' (miqdor musbat),
-- bogliq_operation_id = sarf qatorining operation_id (har sarfga ko'pi bilan bitta, unique indeks). Sof token = -sarf.miqdor - qaytarish.miqdor.
-- Qaytarish sarf qatorining OYIGA yoziladi (sarf oyi), qaytarilgan token boshqa oyda ham sarf oyidan ayriladi.
-- Narx: token_som = t2_token_sozlama (id=1) dagi hozirgi 1 token narxi so'mda; qator yo'q bo'lsa NULL (hech qachon 0 emas).
-- NULL = noma'lum; amal NULL bo'lsa NULL qoladi; qatori yo'q oy ro'yxatda yo'q (0 deb to'ldirilmaydi). Yangi jadval/formula yo'q, yozuv yo'q.
begin;
set local lock_timeout = '3s';

create or replace function public.t2_boshqaruv_hujjat_daromad_v1(p_actor_id bigint, p_oy_dan date, p_oy_gacha date)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp set statement_timeout to '5s' as $$
declare v_res jsonb;
begin
  perform public._t2_boshqaruv_tekshir(p_actor_id);
  with s as (  -- sarf qatorlari + ularga bog'langan qaytarish (bittadan ko'pi yo'q: t2_token_qaytarish_bir_marta)
    select date_trunc('month', h.yaratildi)::date as oy, h.kompaniya_id, h.amal, h.birlik_soni,
           (-h.miqdor) - coalesce(q.miqdor, 0) as sof, (q.id is not null) as qaytarilgan
      from public.t2_token_harakat h
      left join public.t2_token_harakat q on q.tur = 'qaytarish' and q.bogliq_operation_id = h.operation_id
     where h.tur = 'sarf'
       and (p_oy_dan is null or date_trunc('month', h.yaratildi)::date >= date_trunc('month', p_oy_dan)::date)
       and (p_oy_gacha is null or date_trunc('month', h.yaratildi)::date <= date_trunc('month', p_oy_gacha)::date)
  ), g as (
    select s.oy, s.kompaniya_id, s.amal, count(*)::integer as soni, sum(s.sof) as token,
           count(*) filter (where s.qaytarilgan)::integer as qaytarilgan_soni, sum(s.birlik_soni) as birlik
      from s group by s.oy, s.kompaniya_id, s.amal
  )
  select jsonb_build_object('ok', true,
    'qatorlar', coalesce((select jsonb_agg(jsonb_build_object('oy', to_char(g.oy, 'YYYY-MM-01'), 'kompaniya_id', g.kompaniya_id, 'kompaniya', k.nom,
                'amal', g.amal, 'soni', g.soni, 'token', g.token, 'qaytarilgan_soni', g.qaytarilgan_soni, 'birlik', g.birlik)
                order by g.oy desc, g.token desc, g.kompaniya_id, g.amal nulls last)
              from g left join public.t2_kompaniya k on k.id = g.kompaniya_id), '[]'::jsonb),
    'token_som', (select z.token_som from public.t2_token_sozlama z where z.id = 1))
  into v_res;
  return v_res;
end $$;

revoke all on function public.t2_boshqaruv_hujjat_daromad_v1(bigint, date, date) from public, anon, authenticated;
grant execute on function public.t2_boshqaruv_hujjat_daromad_v1(bigint, date, date) to service_role;
commit;
