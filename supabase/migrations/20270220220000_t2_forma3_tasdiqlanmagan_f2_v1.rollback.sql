-- Orqaga qaytarish: 20270220220000. To'siqlar va PTO o'qishi olinadi; yaratilgan qoralamalar saqlanib qoladi (yozuv o'chirilmaydi).
begin;
drop trigger if exists t2_topshiriq_forma3_trg on public.t2_topshiriq;
drop trigger if exists t2_forma3_akt_tasdiqlanmagan_trg on public.t2_forma3_akt;
drop trigger if exists t2_forma3_tasdiqlanmagan_trg on public.t2_forma3;
do $p$
declare
  d text; n text; f text;
begin
  foreach f in array array['public.t2_forma3_dastlabki_v1(bigint,bigint)', 'public.t2_forma3_shartnoma_royxat_v1(bigint,bigint)'] loop
    d := pg_get_functiondef(f::regprocedure);
    n := replace(d, 'not in (''boss'',''superadmin'',''rahbar'',''bugalter'',''pto'') then', 'not in (''boss'',''superadmin'',''rahbar'',''bugalter'') then');
    if n <> d then execute n; end if;
  end loop;
  d := pg_get_functiondef('public.t2_forma3_esf_holat_v1(bigint,bigint,text,text)'::regprocedure);
  n := regexp_replace(d, '  if p_holat in \(''tayyor'',''yuborildi'',''qabul''\) and public\._t2_forma3_tasdiqlanmagan_v1.*?end if;\n', '');
  if n <> d then execute n; end if;
end $p$;
create or replace function public.t2_forma3_shartnoma_royxat_v2(p_shartnoma_id bigint, p_actor_id bigint)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $fn$
declare v jsonb := public.t2_forma3_shartnoma_royxat_v1(p_shartnoma_id, p_actor_id);
begin
  if v->>'ok' is distinct from 'true' then return v; end if;
  return v || jsonb_build_object('forma3lar', (select coalesce(jsonb_agg(r.q || jsonb_build_object('versiya', f.versiya,
    'f2_eskirgan', f.holat = 'qoralama' and coalesce(f.esf_holat, '') not in ('yuborildi', 'qabul')
      and f.f2_manba_versiya is distinct from public._t2_forma3_f2_versiya_v1(f.id, f.kompaniya_id)) order by r.n), '[]'::jsonb)
    from jsonb_array_elements(v->'forma3lar') with ordinality r(q, n) join public.t2_forma3 f on f.id = (r.q->>'id')::bigint));
end $fn$;
drop function if exists public.t2_topshiriq_forma3_trg();
drop function if exists public.t2_forma3_akt_tasdiqlanmagan_trg();
drop function if exists public.t2_forma3_tasdiqlanmagan_trg();
drop function if exists public._t2_forma3_tasdiqlanmagan_v1(bigint, bigint);
commit;
