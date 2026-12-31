-- 20270303210500 — imzolangan nusxasi belgilanmagan aktlar SONI (buxgalterning birinchi ekrani uchun bitta yengil o'qish). Yangi funksiya va t2_boss_decision_v1 dagi ikki son (faqat o'qish).
-- Nega kerak: rekvizit bitta akt bo'yicha o'qiladi (t2_akt_rekvizit_ol_v1), hamma aktni birma-bir so'rash N+1 bo'lardi. Pul, qator va ism QAYTARILMAYDI.
-- Ruxsat o'zgarmaydi: a'zolik + f2.read (t2_akt_rekvizit_ol_v1 bilan bir xil).
begin;
set local lock_timeout = '3s';

do $$
begin
  if to_regclass('public.t2_akt_rekvizit') is null then raise exception '20270303210500: avval 20270212012600 qo''llanishi kerak'; end if;
end $$;

create or replace function public.t2_akt_imzosiz_v1(p_kompaniya_id bigint, p_actor_id bigint)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_res jsonb;
begin
  if p_kompaniya_id is null or p_actor_id is null then return jsonb_build_object('ok', false, 'code', 'PARAMS'); end if;
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'f2.read');
  select jsonb_build_object('ok', true,
           'tasdiqlangan', count(*),
           'imzo_sanasiz', count(*) filter (where r.imzo_sana is null),
           'raqamsiz', count(*) filter (where coalesce(nullif(btrim(r.raqam), ''), nullif(btrim(a.raqam), '')) is null),
           'skansiz', count(*) filter (where nullif(btrim(r.skan_ref), '') is null),
           'eng_eski_oy', to_char(min(a.oy) filter (where r.imzo_sana is null), 'YYYY-MM'))
    into v_res
    from public.t2_akt a
    left join public.t2_akt_rekvizit r on r.akt_id = a.id and r.kompaniya_id = a.kompaniya_id
   where a.kompaniya_id = p_kompaniya_id and a.tur = 'f2' and a.holat = 'tasdiqlangan';
  return v_res;
end $$;
comment on function public.t2_akt_imzosiz_v1(bigint, bigint) is
  'Tasdiqlangan F-2 aktlardan imzo sanasi / raqami / skani kiritilmaganlari soni (faqat o''qish; a''zolik + f2.read; summasiz)';
revoke all on function public.t2_akt_imzosiz_v1(bigint, bigint) from public, anon, authenticated;
grant execute on function public.t2_akt_imzosiz_v1(bigint, bigint) to service_role;

-- Direktor sahifasi: F-2 va shartnoma soni javobda qotirilgan 0 edi (R-BOSS-1). Endi bazadan sanaladi (bekor qilinganlarsiz). Summa avvalgidek null: pul «executive» va rahbar panelidan.
do $mig$
declare
  d text := pg_get_functiondef('public.t2_boss_decision_v1(bigint,bigint)'::regprocedure); p text[];
begin
  foreach p slice 1 in array array[
    [$s$'f2',jsonb_build_object('jami',null,'soni',0,'tasdiqlangan',0,'qoralama',0,'oxirgi_oy',null),$s$,
     $s$'f2',(select jsonb_build_object('jami',null,'soni',count(*),'tasdiqlangan',count(*) filter (where a.holat in ('tasdiqlangan','yakunlangan')),'qoralama',count(*) filter (where a.holat='qoralama'),'oxirgi_oy',to_char(max(a.oy),'YYYY-MM')) from public.t2_akt a where a.kompaniya_id=k.id and a.tur='f2' and a.holat<>'bekor'),$s$],
    [$s$'shartnoma',jsonb_build_object('soni',0,'jami_summa',null,'faol',0),$s$,
     $s$'shartnoma',(select jsonb_build_object('soni',count(*),'jami_summa',null,'faol',count(*) filter (where s.holat='faol')) from public.t2_shartnoma s where s.kompaniya_id=k.id and s.holat<>'bekor'),$s$]] loop
    continue when position(p[2] in d) > 0;
    if (length(d) - length(replace(d, p[1], ''))) / length(p[1]) <> 1 then raise exception '20270303210500: t2_boss_decision_v1 langari aynan 1 marta topilmadi'; end if;
    d := replace(d, p[1], p[2]);
  end loop;
  execute d;
end $mig$;
commit;
