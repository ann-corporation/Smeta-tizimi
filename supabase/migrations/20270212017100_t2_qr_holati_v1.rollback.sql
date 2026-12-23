-- Rollback: 20270212017100_t2_qr_holati_v1. t2_nashr (tokenlar) va hujjat jadvallariga tegilmaydi; ikki funksiya 20261218000000 dagi holatiga qaytadi.
-- DIQQAT: t2_nashr_manba yozuvlari (qaysi QR qaysi hujjatdan chiqqani va nashr paytidagi xeshlar) o'chadi va qayta tiklab bo'lmaydi; avval nusxa oling.
begin;
drop function if exists public.t2_nashr_holat_v1(text, bigint);
drop function if exists public.t2_nashr_manba_v1(bigint, text, text, bigint);
drop function if exists public.t2_nashr_imzodan_v1(text);
drop function if exists public._t2_nashr_korish_v1(bigint, public.t2_nashr, text, bigint, jsonb, bigint);
create or replace function public.t2_nashr_tayyor_v1(p_actor_id bigint, p_kompaniya_id bigint, p_obyekt_id bigint, p_turi text, p_atama text, p_xesh text, p_token text)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare n public.t2_nashr%rowtype;
begin
  if p_actor_id is null or p_kompaniya_id is null or not exists (select 1 from public.t2_azolik a where a.kompaniya_id = p_kompaniya_id and a.foydalanuvchi_id = p_actor_id and a.holat = 'faol') then
    return jsonb_build_object('ok', false, 'code', 'RUXSAT_YOQ');
  end if;
  if length(btrim(coalesce(p_turi, ''))) not between 1 and 60 or p_xesh is null or p_xesh !~ '^[0-9a-f]{64}$' or p_token is null or p_token !~ '^[A-Za-z0-9_-]{22}$'
     or length(coalesce(p_atama, '')) > 160 then
    return jsonb_build_object('ok', false, 'code', 'TALAB_NOTOGRI');
  end if;
  if p_obyekt_id is not null and not exists (select 1 from public.t2_obyekt o where o.id = p_obyekt_id and o.kompaniya_id = p_kompaniya_id) then
    return jsonb_build_object('ok', false, 'code', 'RUXSAT_YOQ');
  end if;
  insert into public.t2_nashr (token, kompaniya_id, obyekt_id, turi, atama, mazmun_xesh, chiqargan_id)
  values (p_token, p_kompaniya_id, p_obyekt_id, btrim(p_turi), nullif(btrim(coalesce(p_atama, '')), ''), p_xesh, p_actor_id)
  on conflict (kompaniya_id, turi, mazmun_xesh) do nothing returning * into n;
  if found then return jsonb_build_object('ok', true, 'token', n.token, 'yangi', true, 'hujjat_id', null); end if;
  select * into n from public.t2_nashr where kompaniya_id = p_kompaniya_id and turi = btrim(p_turi) and mazmun_xesh = p_xesh;
  return jsonb_build_object('ok', true, 'token', n.token, 'yangi', false, 'hujjat_id', n.hujjat_id);
end $$;

create or replace function public._t2_nashr_joriy_v1(n public.t2_nashr) returns jsonb language sql stable set search_path = public, pg_temp as $$
  select coalesce((select jsonb_build_object('joriy', false, 'joriy_token', x.token) from public.t2_nashr x
    where x.kompaniya_id = n.kompaniya_id and x.turi = n.turi and x.atama is not distinct from n.atama and x.obyekt_id is not distinct from n.obyekt_id
      and n.atama is not null and x.id > n.id order by x.id desc limit 1), jsonb_build_object('joriy', true, 'joriy_token', null))
$$;
drop function if exists public._t2_nashr_oxirgi_v1(bigint, timestamptz);
drop function if exists public._t2_nashr_farq_v1(jsonb, jsonb, jsonb);
drop function if exists public._t2_nashr_manba_holat_v1(text, bigint);
drop function if exists public._t2_nashr_xesh_v1(text);
drop table if exists public.t2_nashr_manba;
drop function if exists public._t2_nashr_manba_himoya_trg();
commit;
