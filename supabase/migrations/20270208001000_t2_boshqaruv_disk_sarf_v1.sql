-- QO'LLANMAYDI (egasi tasdiqlaydi). Q1: superadmin pult uchun barcha kompaniyalar disk sarfi (faqat o'qish).
-- Mavjudni qayta ishlatadi: _t2_boshqaruv_tekshir (superadmin), _t2_hm_limit_v1 (limit), ishlatilgan = _t2_hm_kvota_v1 / t2_hm_hisobla_v1 bilan
-- BIR XIL ta'rif: kompaniya fayllarining barcha versiyalari (kutish va savatdagilar ham) bayt yig'indisi. Yangi formula yo'q, limit o'zgarmaydi.
-- NULL = noma'lum; faylsiz kompaniya = 0 bayt (haqiqiy nol). Shaxsiy (kompaniyasiz) fayllar bu ro'yxatga kirmaydi.
begin;
set local lock_timeout = '3s';

create or replace function public.t2_boshqaruv_disk_sarf_v1(p_actor_id bigint, p_limit integer default 100, p_offset integer default 0)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp set statement_timeout to '5s' as $$
declare v_lim integer := least(greatest(coalesce(p_limit, 100), 1), 500); v_off integer := greatest(coalesce(p_offset, 0), 0); v_res jsonb;
begin
  perform public._t2_boshqaruv_tekshir(p_actor_id);
  with ish as (  -- _t2_hm_kvota_v1 dagi "ishlatilgan" bilan bir xil ta'rif, hamma kompaniya uchun bir o'tishda
    select f.kompaniya_id, sum(v.bayt)::bigint as bayt
      from public.t2_hm_versiya v join public.t2_hm_fayl f on f.id = v.fayl_id
     where f.kompaniya_id is not null group by f.kompaniya_id
  ), q as (
    select k.id as kompaniya_id, k.nom, coalesce(i.bayt, 0)::bigint as bayt, public._t2_hm_limit_v1(k.id) as limit_bayt,
           (select count(*) from public.t2_azolik a where a.kompaniya_id = k.id and a.holat = 'faol') as foydalanuvchi
      from public.t2_kompaniya k left join ish i on i.kompaniya_id = k.id
  ), r as (
    select q.*, greatest(q.bayt - q.limit_bayt, 0)::bigint as ortiqcha_bayt from q
  )
  select jsonb_build_object(
    'jami', jsonb_build_object('kompaniya_soni', (select count(*) from r), 'bayt', (select coalesce(sum(bayt), 0) from r),
                               'ortiqcha_bayt', (select coalesce(sum(ortiqcha_bayt), 0) from r)),
    'limit', v_lim, 'offset', v_off,
    'qatorlar', coalesce((select jsonb_agg(jsonb_build_object('kompaniya_id', p.kompaniya_id, 'nom', p.nom, 'bayt', p.bayt,
                'limit_bayt', p.limit_bayt, 'ortiqcha_bayt', p.ortiqcha_bayt, 'foydalanuvchi', p.foydalanuvchi) order by p.bayt desc, p.kompaniya_id)
              from (select * from r order by bayt desc, kompaniya_id limit v_lim offset v_off) p), '[]'::jsonb))
  into v_res;
  return v_res;
end $$;

revoke all on function public.t2_boshqaruv_disk_sarf_v1(bigint, integer, integer) from public, anon, authenticated;
grant execute on function public.t2_boshqaruv_disk_sarf_v1(bigint, integer, integer) to service_role;
commit;
