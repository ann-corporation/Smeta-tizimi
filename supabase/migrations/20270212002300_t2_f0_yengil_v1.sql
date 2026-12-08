-- F0 YENGILLASHTIRISH (2026-12-09, OTKAZISH_XARITASI §5.4 №2, №7). Pul mantig'i YO'Q: hisob funksiyalari va paket tanasi o'zgarmaydi.
--
-- №2  t2_obyekt_paket_muhr_v1 (ETag) O(qator) edi: har chaqiruvda t2_qator (26 ming), t2_akt_qator, akt_podval ... bo'yicha count/sum/max
--     (har If-None-Match so'rovida, o'rtacha ~8 s). Endi O(1): obyekt bo'yicha VERSIYA HISOBLAGICHI (t2_obyekt_versiya).
--     Hisoblagich mavjud t2_obyekt_jurnal (delta jurnali) ga INSERT bo'lganda oshadi. Jurnalni 10 ta jadval (t2_qator, t2_akt, t2_akt_qator,
--     t2_akt_podval, t2_nakrutka_podval, t2_nakrutka_koef, t2_svod_yaxlit, t2_smeta_versiya, t2_shartnoma_bog, snapshot.qaytarish_jurnal)
--     statement-level triggerlari yozadi (har INSERT/UPDATE/DELETE) - ya'ni eski muhr qamragan HAR BIR manba jadvali. Jurnal tozalansa
--     (t2_obyekt_jurnal_tozala_v1) hisoblagich kamaymaydi, shu sabab ETag hech qachon eski qiymatga qaytmaydi.
--     Muhrga qo'shimcha: obyekt nomi/kompaniya (t2_obyekt, PK o'qish), funksiya kodi + view matni xeshi (o'zgarmagan, ~15 ms).
--     ETag formati O'ZGARMAGAN (W/"t2-paket-1-<md5>"): faqat qiymat bir marta almashadi (bitta kesh o'tkazib yuborish).
-- №7  Cron t2_kesh_yengil har 5 daq to'liq tekshiruv skanerlardi (996 chaqiruv, ~0,25 s). Endi darvoza: iflos navbat bo'sh bo'lsa
--     tez chiqadi; "kesh yo'q / oy almashdi" tekshiruvi faqat soatning dastlabki 10 daqiqasida.
-- Qo'llashdan oldin: egasi ruxsati (cron o'zgarishi + triggerlar). Qo'llangach ETag qiymatlari bir marta o'zgaradi.

create table if not exists public.t2_obyekt_versiya (
  tur char(1) not null check (tur in ('o', 'k')),   -- 'o' = obyekt, 'k' = kompaniya darajasi (nakrutka koef, qaytarish)
  id bigint not null,
  v bigint not null default 0,
  primary key (tur, id)
);
alter table public.t2_obyekt_versiya enable row level security;
revoke all on public.t2_obyekt_versiya from public, anon, authenticated;
comment on table public.t2_obyekt_versiya is 'F0: obyekt/kompaniya bo''yicha o''zgarish hisoblagichi (ETag O(1)). t2_obyekt_jurnal INSERT triggeri oshiradi; faqat o''sadi.';

create or replace function public._t2_obyekt_versiya_oshir_tr() returns trigger
language plpgsql security definer set search_path to 'public', 'pg_temp' as $$
begin
  -- Tartib (order by): bir vaqtli tranzaksiyalar orasida deadlock bo'lmasin.
  insert into public.t2_obyekt_versiya as t (tur, id, v)
  select 'o', obyekt_id, count(*) from new_t where obyekt_id is not null group by obyekt_id order by obyekt_id
  on conflict (tur, id) do update set v = t.v + excluded.v;
  insert into public.t2_obyekt_versiya as t (tur, id, v)
  select 'k', kompaniya_id, count(*) from new_t where kompaniya_id is not null group by kompaniya_id order by kompaniya_id
  on conflict (tur, id) do update set v = t.v + excluded.v;
  return null;
end $$;
revoke all on function public._t2_obyekt_versiya_oshir_tr() from public, anon, authenticated;

drop trigger if exists t2_obyekt_versiya_oshir on public.t2_obyekt_jurnal;
create trigger t2_obyekt_versiya_oshir after insert on public.t2_obyekt_jurnal
  referencing new table as new_t for each statement execute function public._t2_obyekt_versiya_oshir_tr();

-- Muhr: avvalgi imzo/ruxsat/format; og'ir count/sum/to_jsonb agregatlar o'rniga hisoblagich.
create or replace function public.t2_obyekt_paket_muhr_v1(p_obyekt_id bigint, p_actor_id bigint)
 returns text
 language plpgsql
 stable security definer
 set search_path to 'public', 'pg_temp'
as $function$
declare
  v_komp bigint; v_nom text; v_o bigint; v_k bigint; v_meta jsonb;
begin
  if p_obyekt_id is null or p_obyekt_id <= 0 then raise exception 'obyekt_id majburiy' using errcode='22023'; end if;
  select kompaniya_id, nom into v_komp, v_nom from public.t2_obyekt where id=p_obyekt_id;
  if v_komp is null then raise exception 'obyekt topilmadi' using errcode='P0002'; end if;
  perform public.t2_actor_kompaniya_azo_tekshir(v_komp, p_actor_id);

  select coalesce((select v from public.t2_obyekt_versiya where tur='o' and id=p_obyekt_id), 0),
         coalesce((select v from public.t2_obyekt_versiya where tur='k' and id=v_komp), 0)
    into v_o, v_k;

  v_meta := jsonb_build_object(
    'obyekt_nom',v_nom,'kompaniya_id',v_komp,
    'ver',jsonb_build_array(v_o, v_k),
    'code',(select jsonb_agg(jsonb_build_array(p.oid::regprocedure::text,md5(pg_get_functiondef(p.oid))) order by p.oid)
      from pg_proc p where p.oid in (
        'public.t2_obyekt_paket_v1(bigint,bigint)'::regprocedure,
        'public.t2_obyekt_nakrutka_v1(bigint,bigint,bigint)'::regprocedure,
        'public.t2_nakrutka_default_v1()'::regprocedure,
        'public.t2_nakrutka_koef_ol_v1(bigint,bigint,bigint)'::regprocedure,
        'public.t2_nakrutka_podval_smeta_nk_v1(jsonb)'::regprocedure,
        'public.t2_svod_yaxlit_obyekt_v1(bigint)'::regprocedure,
        'public.t2_almashtirilgan_hajm(bigint)'::regprocedure,
        'public.t2_almashtirilgan_oz_hajm(bigint)'::regprocedure,
        'public._t2_f2_narxda_v1(numeric,numeric,numeric)'::regprocedure)),
    'views',jsonb_build_array(md5(pg_get_viewdef('public.t2_qator_holat'::regclass)),md5(pg_get_viewdef('public.t2_zamena_qoplash'::regclass))));
  return 'W/"t2-paket-1-' || md5(jsonb_build_array('t2-paket/1;etag/2',v_meta)::text) || '"';
end $function$;

-- Cron darvozasi: ish bo'lmasa tez chiqadi (natija o'zgarmaydi: ish bo'lganda eski funksiya aynan shunday chaqiriladi).
create or replace function public.t2_kesh_yengil_vorota_v1()
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public', 'pg_temp'
as $function$
begin
  if exists (select 1 from public.t2_obyekt_kesh_iflos)
     or extract(minute from now() at time zone 'UTC') < 10 then   -- soatiga bir: kesh yo'q / oy almashdi tekshiruvi
    return public.t2_kesh_yengil_yangila_v1(5, 20, 20);
  end if;
  return jsonb_build_object('ok', true, 'o_tkazildi', 'toza');
end $function$;
revoke all on function public.t2_kesh_yengil_vorota_v1() from public, anon, authenticated;

do $cron$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') and exists (select 1 from cron.job where jobname = 't2_kesh_yengil') then
    perform cron.alter_job((select jobid from cron.job where jobname = 't2_kesh_yengil'),
      command := $c$set statement_timeout = '60s'; select public.t2_kesh_yengil_vorota_v1()$c$);
  end if;
end $cron$;
