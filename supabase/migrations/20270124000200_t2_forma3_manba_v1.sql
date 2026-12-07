-- F-3 qoralamasining manba versiyasi va yagona hisob yadrosidagi qayta hisob.
-- Tarixiy hujjat va shartnoma summalariga migratsiyada yozilmaydi.
alter table public.t2_forma3 add column if not exists f2_manba_versiya jsonb;
create index if not exists t2_forma3_akt_akt_izlash_idx on public.t2_forma3_akt (akt_id, forma3_id);

create or replace function public._t2_forma3_f2_versiya_v1(p_forma3 bigint, p_kompaniya bigint)
returns jsonb language sql stable set search_path = public, pg_temp as $fn$
  select coalesce(jsonb_object_agg(b.akt_id::text, jsonb_build_array(a.versiya, a.holat, a.lifecycle_status, a.hujjat_jami)), '{}'::jsonb)
    from public.t2_forma3_akt b left join public.t2_akt a on a.id = b.akt_id and a.kompaniya_id = p_kompaniya
   where b.forma3_id = p_forma3
$fn$;

create or replace function public.t2_forma3_f2_eskirgan_trg()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $fn$
declare f record;
begin
  if new.tur <> 'f2' or (new.versiya, new.holat, new.lifecycle_status, new.hujjat_jami)
      is not distinct from (old.versiya, old.holat, old.lifecycle_status, old.hujjat_jami) then return null; end if;
  for f in select d.id, d.obyekt_id from public.t2_forma3_akt b join public.t2_forma3 d on d.id = b.forma3_id
    where b.akt_id = new.id and d.kompaniya_id = new.kompaniya_id and d.holat = 'qoralama'
      and coalesce(d.esf_holat, '') not in ('yuborildi', 'qabul')
  loop
    perform public._t2_hujjat_yangila_belgila_v1(new.kompaniya_id, 'forma3', f.id, f.obyekt_id);
  end loop;
  return null;
end $fn$;
create trigger t2_forma3_f2_eskirgan_trg after update of versiya, holat, lifecycle_status, hujjat_jami on public.t2_akt
  for each row execute function public.t2_forma3_f2_eskirgan_trg();

create or replace function public.t2_forma3_qayta_hisobla_v1(p_forma3_id bigint, p_kompaniya_id bigint, p_actor_id bigint,
  p_kutilgan_versiya integer default null, p_manba_xesh text default null, p_yoz boolean default false)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $fn$
declare
  f public.t2_forma3%rowtype;
  v_aktlar bigint[];
  v_obyektlar bigint[];
  v_core jsonb;
  v_versiyalar jsonb;
  v_xesh text;
  v_summa numeric;
  v_natija jsonb;
begin
  if public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id) not in ('boss','superadmin','rahbar','bugalter') then
    return jsonb_build_object('ok', false, 'code', 'FORMA3_DENIED');
  end if;
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'f2.read');
  if p_yoz is true then
    select * into f from public.t2_forma3 where id = p_forma3_id and kompaniya_id = p_kompaniya_id for update;
  else
    select * into f from public.t2_forma3 where id = p_forma3_id and kompaniya_id = p_kompaniya_id;
  end if;
  if not found then return jsonb_build_object('ok', false, 'code', 'FORMA3_TOPILMADI'); end if;
  if f.holat is distinct from 'qoralama' or coalesce(f.esf_holat, '') in ('yuborildi', 'qabul') then
    return jsonb_build_object('ok', false, 'code', 'FORMA3_MUZLAGAN');
  end if;

  if p_yoz is true then
    perform a.id from public.t2_forma3_akt b join public.t2_akt a on a.id = b.akt_id and a.kompaniya_id = f.kompaniya_id
      where b.forma3_id = f.id order by a.id for share of a;
  end if;
  select array_agg(a.id order by a.id), array_agg(distinct a.obyekt_id) into v_aktlar, v_obyektlar
    from public.t2_forma3_akt b join public.t2_akt a on a.id = b.akt_id and a.kompaniya_id = f.kompaniya_id
   where b.forma3_id = f.id and a.tur = 'f2' and a.holat <> 'bekor'
     and coalesce(a.lifecycle_status, '') not in ('cancelled', 'superseded');
  if v_aktlar is null or cardinality(v_aktlar) <> (select count(*) from public.t2_forma3_akt where forma3_id = f.id) then
    return jsonb_build_object('ok', false, 'code', 'FORMA3_AKT_INVALID');
  end if;
  v_versiyalar := public._t2_forma3_f2_versiya_v1(f.id, f.kompaniya_id);
  select public._t2_summa_paket_jam_v1(jsonb_agg(s.paket)) into v_core
    from public._t2_summa_paket_v1(v_obyektlar, 'aktlar', v_aktlar) s
  having count(*) = cardinality(v_obyektlar) and bool_and(s.paket->>'ustamasiz' is not null);
  v_summa := (v_core->>'ustamasiz')::numeric;
  if v_summa is null then return jsonb_build_object('ok', false, 'code', 'FORMA3_HISOB_TOLIQ_EMAS'); end if;
  v_xesh := md5(v_versiyalar::text || jsonb_build_array(v_core->'ustamasiz', v_core->'ustamali', v_core->'qqs', v_core->'qqs_bilan')::text);
  if p_yoz is true and p_manba_xesh is distinct from v_xesh then
    return jsonb_build_object('ok', false, 'code', 'FORMA3_MANBA_ESKIRGAN', 'versiya', f.versiya);
  end if;
  v_natija := jsonb_build_object('ok', true, 'forma3_id', f.id, 'versiya', f.versiya,
    'aktlar', cardinality(v_aktlar), 'oldingi_ustamasiz', f.bajarilgan_f2_summa, 'yadro', v_core, 'manba_xesh', v_xesh, 'dry_run', p_yoz is not true);
  if p_yoz is not true then return v_natija; end if;
  if f.f2_manba_versiya is not distinct from v_versiyalar and f.bajarilgan_f2_summa is not distinct from v_summa then
    return v_natija || jsonb_build_object('takror', true);
  end if;
  if p_kutilgan_versiya is distinct from f.versiya then
    return jsonb_build_object('ok', false, 'code', 'FORMA3_VERSIYA_ESKIRGAN', 'versiya', f.versiya);
  end if;
  update public.t2_forma3 set bajarilgan_f2_summa = v_summa, f2_manba_versiya = v_versiyalar,
    versiya = versiya + 1, yangilandi = now() where id = f.id and kompaniya_id = f.kompaniya_id and holat = 'qoralama';
  perform public.t2_audit_yoz(f.kompaniya_id, 'forma3_qayta_hisobla', 'smeta', f.obyekt_id,
    format('forma3_id=%s versiya=%s aktlar=%s', f.id, f.versiya + 1, cardinality(v_aktlar)), 'actor:'||p_actor_id, null);
  return v_natija || jsonb_build_object('versiya', f.versiya + 1, 'takror', false);
end $fn$;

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

create or replace function public.t2_forma3_shartnoma_smeta_ol_v1(p_shartnoma_id bigint, p_actor_id bigint)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $fn$
declare v_k bigint; v_ob bigint[]; v_yadro jsonb;
begin
  select kompaniya_id into v_k from public.t2_shartnoma where id = p_shartnoma_id and holat <> 'bekor';
  if v_k is null then return jsonb_build_object('ok', false, 'code', 'SCOPE_NOT_FOUND'); end if;
  perform public.t2_actor_kompaniya_azo_tekshir(v_k, p_actor_id);
  perform public.t2_require_permission_v2(v_k, p_actor_id, 'f2.read');
  select array_agg(distinct o.id) into v_ob from public.t2_shartnoma_bog b join public.t2_obyekt o on o.id = b.obyekt_id
   where b.shartnoma_id = p_shartnoma_id and b.holat = 'faol' and o.kompaniya_id = v_k;
  if v_ob is null then return jsonb_build_object('ok', false, 'code', 'FORMA3_OBYEKTLAR_YOQ'); end if;
  select jsonb_object_agg(s.obyekt_id::text, s.paket) into v_yadro from public._t2_summa_paket_kesh_v1(v_ob, 'smeta_joriy') s;
  return jsonb_build_object('ok', true, 'obyektlar', coalesce(v_yadro, '{}'::jsonb));
end $fn$;

revoke all on function public._t2_forma3_f2_versiya_v1(bigint,bigint), public.t2_forma3_f2_eskirgan_trg(),
  public.t2_forma3_qayta_hisobla_v1(bigint,bigint,bigint,integer,text,boolean), public.t2_forma3_shartnoma_royxat_v2(bigint,bigint),
  public.t2_forma3_shartnoma_smeta_ol_v1(bigint,bigint) from public, anon, authenticated;
grant execute on function public.t2_forma3_qayta_hisobla_v1(bigint,bigint,bigint,integer,text,boolean),
  public.t2_forma3_shartnoma_royxat_v2(bigint,bigint), public.t2_forma3_shartnoma_smeta_ol_v1(bigint,bigint) to service_role;
