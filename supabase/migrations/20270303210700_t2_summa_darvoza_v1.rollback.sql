-- Rollback 20270303210700: olti funksiya oldingi ta'rifiga qaytadi (summa yana hamma a'zoga ochiladi). Ma'lumot o'zgarmaydi.
begin;
set local lock_timeout = '3s';
create or replace function public.t2_bitim_ol_v1(p_actor_id bigint, p_kompaniya_id bigint, p_bitim_id bigint)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare b public.t2_bitim; bt public.t2_bitim_turi; v_rol text; v_obs bigint[]; v_summa numeric; v_summa_bor boolean := false;
begin
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'company.read');
  v_rol := public._t2_bitim_korish_v1(p_actor_id, p_kompaniya_id, p_bitim_id, null);
  -- Tomon bo'lmagan kompaniyaga bitim mavjudligi ham bildirilmaydi.
  if v_rol is null then return jsonb_build_object('ok', false, 'code', 'TOPILMADI'); end if;
  select * into b from public.t2_bitim where id = p_bitim_id;
  select * into bt from public.t2_bitim_turi where kalit = b.turi;
  v_obs := public._t2_bitim_obyektlar_v1(b.id);
  -- Summa: faqat shartnoma manbasi; egasi yoki 'shartnoma_xulosa' ruxsati (grant; vakil uchun — buyurtmachi bergan vakolat ∩ grant).
  -- Yagona manba: t2_tomon_ruxsat_bor. Hisob YO'Q.
  if b.manba_jadval = 't2_shartnoma' and (b.egasi_kompaniya_id = p_kompaniya_id
       or exists (select 1 from unnest(v_obs) o where public.t2_tomon_ruxsat_bor(p_kompaniya_id, b.egasi_kompaniya_id, 'shartnoma_xulosa', 'korish', o))) then
    select s.summa_bez_nds into v_summa from public.t2_shartnoma s where s.id = b.manba_id;
    v_summa_bor := true;
  end if;
  return jsonb_build_object('ok', true, 'bitim', jsonb_build_object(
      'id', b.id, 'turi', b.turi, 'turi_nom', bt.nom, 'turi_nom_ru', bt.nom_ru, 'nom', public._t2_bitim_nom_v1(b.id),
      'holat', b.holat, 'mening_rolim', v_rol, 'egasimi', b.egasi_kompaniya_id = p_kompaniya_id,
      'manba_jadval', b.manba_jadval, 'manba_id', b.manba_id, 'ota_bitim_id', b.ota_bitim_id,
      'obyektlar', (select coalesce(jsonb_agg(jsonb_build_object('id', o.id, 'nom', o.nom) order by o.id), '[]'::jsonb)
                      from public.t2_obyekt o where o.id = any (v_obs)),
      'tomonlar', (select coalesce(jsonb_agg(x.e order by x.tartib, x.nom), '[]'::jsonb) from (
                     select jsonb_build_object('rol', t.rol, 'nom', public._t2_bitim_tomon_nom_v1(t.id), 'holat', t.holat,
                                               'kirish_usuli', t.kirish_usuli, 'ozimiz', t.kompaniya_id = p_kompaniya_id) as e,
                            case t.rol when 'buyurtmachi' then 1 when 'ijrochi' then 2 else 4 end as tartib, public._t2_bitim_tomon_nom_v1(t.id) as nom
                       from public.t2_bitim_tomon t where t.bitim_id = b.id and t.holat <> 'chiqgan'
                     union all
                     select jsonb_build_object('rol', 'vakil', 'nom', k.nom, 'holat', 'faol', 'kirish_usuli', null,
                                               'ozimiz', v.vakil_kompaniya_id = p_kompaniya_id, 'vakil_qilgan', kb.nom), 3, k.nom
                       from (select distinct vakil_kompaniya_id, beruvchi_kompaniya_id from public._t2_bitim_vakillar_v1(b.id)) v
                       join public.t2_kompaniya k on k.id = v.vakil_kompaniya_id
                       join public.t2_kompaniya kb on kb.id = v.beruvchi_kompaniya_id) x),
      'bosqichlar', bt.bosqichlar,
      'holat_chizigi', public._t2_bitim_holat_v1(b.id),
      'asboblar', coalesce(bt.asboblar -> v_rol, '[]'::jsonb))
    || case when v_summa_bor then jsonb_build_object('summa_qqs_siz', v_summa) else '{}'::jsonb end);
end $$;

create or replace function public.t2_bitim_kafolat_royxat_v1(
  p_actor_id bigint, p_kompaniya_id bigint, p_obyekt_id bigint default null, p_shartnoma_id bigint default null, p_sinf text default null, p_limit integer default 100)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v jsonb;
begin
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'company.read');
  select coalesce(jsonb_agg(x order by x.muddat_tugash, x.id), '[]'::jsonb) into v from (
    select k.id, k.turi, case when k.turi in ('avans', 'bajarish', 'kafolat_muddati') then 'kafolat' else 'sugurta' end as sinf,
           k.emitent_nom, k.raqam, k.summa, k.shartnoma_id, s.raqam as shartnoma_raqam, k.obyekt_id, o.nom as obyekt_nom, k.predmet,
           k.muddat_boshi, k.muddat_tugash, k.holat, k.izoh, k.versiya,
           public._t2_bitim_kafolat_holat_v1(k.muddat_tugash, k.holat) as holat_hosila, (k.muddat_tugash - current_date) as qolgan_kun
      from public.t2_bitim_kafolat k
      left join public.t2_obyekt o on o.id = k.obyekt_id
      left join public.t2_shartnoma s on s.id = k.shartnoma_id
     where k.kompaniya_id = p_kompaniya_id
       and (p_obyekt_id is null or k.obyekt_id = p_obyekt_id)
       and (p_shartnoma_id is null or k.shartnoma_id = p_shartnoma_id)
       and (p_sinf is null or (p_sinf = 'kafolat') = (k.turi in ('avans', 'bajarish', 'kafolat_muddati')))
       and (k.obyekt_id is null or public._t2_obyekt_doira_ok(p_actor_id, p_kompaniya_id, k.obyekt_id))
     order by k.muddat_tugash, k.id
     limit least(greatest(coalesce(p_limit, 100), 1), 200)) x;
  return jsonb_build_object('ok', true, 'kafolatlar', v);
end $$;

create or replace function public.t2_shartnoma_liniya_v1(p_kompaniya_id bigint, p_actor_id bigint)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_res jsonb;
begin
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  with sh as (
    select s.*, (
        select coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'rol', t.rol, 'nom', t.nom, 'inn', t.inn, 'kontragent_id', t.kontragent_id,
                 'tomon_kompaniya_id', t.tomon_kompaniya_id, 'rekvizit', t.rekvizit) order by t.tartib, t.id), '[]'::jsonb)
          from public.t2_shartnoma_tomon t where t.shartnoma_id = s.id) tomonlar,
      case when s.asosiy then (select coalesce(jsonb_agg(b.obyekt_id order by b.obyekt_id), '[]'::jsonb) from public.t2_shartnoma_bog b where b.shartnoma_id = s.id and b.holat = 'faol')
           else (select coalesce(jsonb_agg(b.obyekt_id order by b.obyekt_id), '[]'::jsonb) from public.t2_shartnoma_qoshimcha_bog b where b.shartnoma_id = s.id and b.holat = 'faol') end obyektlar
      from public.t2_shartnoma s where s.kompaniya_id = p_kompaniya_id and s.holat <> 'bekor'
  )
  select jsonb_build_object(
    'loyihalar', (select coalesce(jsonb_agg(jsonb_build_object('id', l.id, 'nom', l.nom, 'holat', l.holat) order by l.id), '[]'::jsonb) from public.t2_loyiha l where l.kompaniya_id = p_kompaniya_id),
    'shartnomalar', (select coalesce(jsonb_agg(jsonb_build_object('id', sh.id, 'loyiha_id', sh.loyiha_id, 'raqam', sh.raqam, 'nom', sh.nom, 'turi', sh.turi,
        'asosiy', sh.asosiy, 'holat', sh.holat, 'summa_bez_nds', sh.summa_bez_nds, 'nds', sh.nds, 'jami_nds_bilan', sh.jami_nds_bilan,
        'izoh', sh.izoh, 'versiya', sh.versiya, 'tomonlar', sh.tomonlar, 'obyektlar', sh.obyektlar,
        'faol_obyektlar', (select coalesce(jsonb_agg(o.id order by o.id), '[]'::jsonb)
          from jsonb_array_elements_text(sh.obyektlar) linked(id)
          join public.t2_obyekt o on o.id = linked.id::bigint
          where o.kompaniya_id = p_kompaniya_id and o.holat <> 'bekor')) order by sh.loyiha_id nulls last, sh.asosiy desc, sh.id), '[]'::jsonb) from sh),
    'obyektlar', (select coalesce(jsonb_agg(jsonb_build_object('id', o.id, 'nom', o.nom, 'loyiha_id', o.loyiha_id,
        'asosiy_shartnoma_id', (select b.shartnoma_id from public.t2_shartnoma_bog b where b.obyekt_id = o.id and b.holat = 'faol' limit 1)) order by o.nom), '[]'::jsonb)
        from public.t2_obyekt o where o.kompaniya_id = p_kompaniya_id and o.holat <> 'bekor'),
    'rollar', (select coalesce(jsonb_agg(distinct t.rol), '[]'::jsonb) from public.t2_shartnoma_tomon t where t.kompaniya_id = p_kompaniya_id),
    'turlar', (select coalesce(jsonb_agg(distinct s.turi), '[]'::jsonb) from public.t2_shartnoma s where s.kompaniya_id = p_kompaniya_id and s.turi is not null))
    into v_res;
  return v_res;
end $$;

create or replace function public.t2_forma3_royxat_v1(p_loyiha_id bigint, p_obyekt_id bigint, p_actor_id bigint)
returns jsonb language plpgsql stable security definer set search_path=public,pg_temp as $$
declare v_komp bigint; v_rol text; v_rows jsonb;
begin
  if p_obyekt_id is not null then select kompaniya_id, loyiha_id into v_komp, p_loyiha_id from public.t2_obyekt where id = p_obyekt_id;
  elsif p_loyiha_id is not null then select kompaniya_id into v_komp from public.t2_loyiha where id = p_loyiha_id; end if;
  if v_komp is null then return jsonb_build_object('ok',false,'code','SCOPE_NOT_FOUND'); end if;
  v_rol := public.t2_actor_kompaniya_azo_tekshir(v_komp, p_actor_id);
  select coalesce(jsonb_agg(jsonb_build_object('id', f.id, 'raqam', f.raqam, 'obyekt_id', f.obyekt_id,
           'davr_boshi', f.davr_boshi, 'davr_oxiri', f.davr_oxiri, 'holat', f.holat,
           'qoida_holat', f.qoida_holat, 'qoida_manba', f.qoida_manba,
           'bajarilgan_f2_summa', f.bajarilgan_f2_summa,
           'aktlar', (select coalesce(jsonb_agg(x.akt_id), '[]'::jsonb) from public.t2_forma3_akt x where x.forma3_id = f.id)
         ) order by f.davr_boshi desc), '[]'::jsonb) into v_rows
  from public.t2_forma3 f
  where (p_obyekt_id is not null and f.obyekt_id = p_obyekt_id)
     or (p_obyekt_id is null and f.loyiha_id = p_loyiha_id);
  return jsonb_build_object('ok',true,'forma3lar',v_rows,
    'unresolved_soni', (select count(*) from public.t2_forma3 f
      where ((p_obyekt_id is not null and f.obyekt_id = p_obyekt_id) or (p_obyekt_id is null and f.loyiha_id = p_loyiha_id))
        and f.qoida_holat = 'FORMA3_RULE_UNRESOLVED'));
end $$;

create or replace function public.t2_tomon_tolov_royxat_v1(p_actor_id bigint, p_kompaniya_id bigint, p_yonalish text, p_holat text, p_limit integer)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v jsonb; v_lim integer := least(greatest(coalesce(p_limit, 100), 1), 300);
begin
  perform public._t2_tomon_azo(p_actor_id, p_kompaniya_id, 'korish');
  select coalesce(jsonb_agg(x order by (x->>'id')::bigint desc), '[]'::jsonb) into v from (
    select jsonb_build_object('id', t.id, 'aloqa_id', t.aloqa_id, 'obyekt_id', t.obyekt_id,
        'obyekt_nom', (select o.nom from public.t2_obyekt o where o.id = t.obyekt_id),
        'qarshi_nom', (select k.nom from public.t2_kompaniya k where k.id = case when t.oluvchi_kompaniya_id = p_kompaniya_id then t.tolovchi_kompaniya_id else t.oluvchi_kompaniya_id end),
        'summa', t.summa, 'sana', t.sana, 'hujjat_raqam', t.hujjat_raqam, 'izoh', t.izoh, 'holat', t.holat, 'forma3_id', t.forma3_id,
        'forma3_raqam', (select f.raqam from public.t2_forma3 f where f.id = t.forma3_id),
        'kelgan', t.oluvchi_kompaniya_id = p_kompaniya_id, 'qaror_izoh', t.qaror_izoh, 'qaror_vaqti', t.qaror_vaqti, 'yaratildi', t.yaratildi) x
      from public.t2_tomon_tolov t
     where ((p_yonalish = 'menga' and t.oluvchi_kompaniya_id = p_kompaniya_id)
         or (p_yonalish = 'mendan' and t.tolovchi_kompaniya_id = p_kompaniya_id)
         or (coalesce(p_yonalish, '') not in ('menga', 'mendan') and p_kompaniya_id in (t.oluvchi_kompaniya_id, t.tolovchi_kompaniya_id)))
       and (p_holat is null or p_holat = '' or t.holat = p_holat)
     order by t.id desc limit v_lim
  ) s;
  return v;
end $$;

do $mig$
declare
  d text := pg_get_functiondef('public.t2_qarz_svod_v1(bigint,bigint)'::regprocedure);
  v_eski constant text := 'if not (public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, ''financial.read'') or public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, ''accounting.read'')) then /* summa_darvoza_v1 */ raise exception ''PERMISSION_DENIED'' using errcode = ''42501''; end if;';
  v_yangi constant text := 'perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, ''f2.read'');';
begin
  if position('summa_darvoza_v1' in d) > 0 then
    if (length(d) - length(replace(d, v_eski, ''))) / length(v_eski) <> 1 then raise exception 'SUMMA_DARVOZA: t2_qarz_svod_v1 langari aynan 1 marta topilmadi'; end if;
    execute replace(d, v_eski, v_yangi);
  end if;
end $mig$;

revoke all on function public.t2_bitim_ol_v1(bigint, bigint, bigint), public.t2_bitim_kafolat_royxat_v1(bigint, bigint, bigint, bigint, text, integer),
  public.t2_shartnoma_liniya_v1(bigint, bigint), public.t2_forma3_royxat_v1(bigint, bigint, bigint),
  public.t2_tomon_tolov_royxat_v1(bigint, bigint, text, text, integer), public.t2_qarz_svod_v1(bigint, bigint) from public, anon, authenticated;
grant execute on function public.t2_bitim_ol_v1(bigint, bigint, bigint), public.t2_bitim_kafolat_royxat_v1(bigint, bigint, bigint, bigint, text, integer),
  public.t2_shartnoma_liniya_v1(bigint, bigint), public.t2_forma3_royxat_v1(bigint, bigint, bigint),
  public.t2_tomon_tolov_royxat_v1(bigint, bigint, text, text, integer), public.t2_qarz_svod_v1(bigint, bigint) to service_role;

create or replace function public.t2_shartnoma_hujjat_royxat_v1(p_kompaniya_id bigint, p_actor_id bigint, p_shartnoma_id bigint)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_sh public.t2_shartnoma%rowtype;
begin
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'document.read');
  select * into v_sh from public.t2_shartnoma where id = p_shartnoma_id and kompaniya_id = p_kompaniya_id;
  if not found then return jsonb_build_object('ok', false, 'code', 'SHARTNOMA_NOT_FOUND'); end if;
  return jsonb_build_object('ok', true, 'generated_at', now(),
    'shartnoma', jsonb_build_object('id', v_sh.id, 'raqam', v_sh.raqam, 'sana', v_sh.sana, 'nom', v_sh.nom, 'predmet', v_sh.predmet,
                   'jami_nds_bilan', v_sh.jami_nds_bilan, 'holat', v_sh.holat, 'versiya', v_sh.versiya),
    'ds', (select coalesce(jsonb_agg(jsonb_build_object('id', d.id, 'raqam', d.raqam, 'sana', d.sana, 'jami_nds_bilan', d.jami_nds_bilan,
                     'izoh', d.izoh, 'versiya', d.versiya) order by d.sana, d.id), '[]'::jsonb)
             from public.t2_shartnoma_ds d where d.shartnoma_id = v_sh.id and d.kompaniya_id = p_kompaniya_id and d.holat = 'faol'),
    'hujjatlar', (select coalesce(jsonb_agg(jsonb_build_object('id', h.id, 'ds_id', h.ds_id, 'tur', h.tur, 'izoh', h.izoh, 'yaratildi', h.yaratildi,
                     'document_id', r.id, 'original_filename', r.original_filename, 'mime_type', r.mime_type, 'size_bytes', r.size_bytes,
                     'sha256', r.sha256, 'saqlangan', r.canonical_storage_status = 'stored', 'yuklangan', r.created_at)
                     order by h.ds_id nulls first, h.yaratildi, h.id), '[]'::jsonb)
             from public.t2_shartnoma_hujjat h join public.t2_document_registry r on r.id = h.document_id
            where h.shartnoma_id = v_sh.id and h.kompaniya_id = p_kompaniya_id and h.holat = 'faol'),
    'boglanmagan', (select coalesce(jsonb_agg(jsonb_build_object('document_id', x.id, 'original_filename', x.original_filename,
                     'size_bytes', x.size_bytes, 'yuklangan', x.created_at) order by x.created_at desc), '[]'::jsonb)
             from (select r.id, r.original_filename, r.size_bytes, r.created_at from public.t2_document_registry r
                    where r.kompaniya_id = p_kompaniya_id and r.document_type = 'shartnoma' and r.canonical_storage_status = 'stored' and r.status = 'active'
                      and not exists (select 1 from public.t2_shartnoma_hujjat h where h.document_id = r.id and h.holat = 'faol')
                    order by r.created_at desc limit 50) x));
end $$;

do $rb2$
declare x record; f record; d text;
begin
  for x in select * from (values
    ('t2_hujjat_paket_nomzod_v1', $s$_t2_hm_daraja_v1(p_actor, p_kompaniya, null, null, null) < 1 then return jsonb_build_object('ok', false, 'code', 'RUXSAT_YOQ'); end if;
  if (v_dan$s$,
      $s$_t2_hm_daraja_v1(p_actor, p_kompaniya, null, null, null) < 1 or not public.t2_permission_allowed_v2(p_kompaniya, p_actor, 'f2.read') then return jsonb_build_object('ok', false, 'code', 'RUXSAT_YOQ'); end if;
  if (v_dan$s$),
    ('t2_grafik_reja_v1', $s$return public._t2_grafik_json_v1(p_obyekt_id) || jsonb_build_object('tomon', false);$s$,
      $s$return public._t2_grafik_pulsiz_v1(p_actor_id, p_kompaniya_id, p_obyekt_id, public._t2_grafik_json_v1(p_obyekt_id)) || jsonb_build_object('tomon', false);$s$),
    ('t2_grafik_kalendar_ol_v1', $s$  select * into r from public.t2_grafik_kalendar g where g.obyekt_id = p_obyekt_id;$s$,
      $s$  if not public._t2_obyekt_doira_ok(p_actor_id, p_kompaniya_id, p_obyekt_id) then raise exception 'OBYEKT_YOPIQ' using errcode = '42501'; end if;
  select * into r from public.t2_grafik_kalendar g where g.obyekt_id = p_obyekt_id;$s$)) v(nom, eski, yangi) loop
    for f in select p.oid from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = x.nom loop
      d := pg_get_functiondef(f.oid);
      if position(x.yangi in d) > 0 then execute replace(d, x.yangi, x.eski); end if;
    end loop;
  end loop;
end $rb2$;
drop function if exists public._t2_grafik_pulsiz_v1(bigint, bigint, bigint, jsonb);

commit;
