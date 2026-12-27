-- To'lov muddati va «Tizim topdi» yopishlari (server). Qo'shimcha (additive): mavjud jadval/funksiya o'zgarmaydi. QO'LLANMAGAN.
-- To'lov muddati provodkaga emas, HUJJATGA bog'lanadi (manba_tur + manba_id): «Hujjatlardan yangilash» storno qilib qayta yozsa ham saqlanadi.
create table if not exists public.t2_bux_tolov_muddat (
  kompaniya_id bigint not null references public.t2_kompaniya(id) on delete cascade,
  manba_tur text not null,
  manba_id bigint not null,
  muddat date not null,
  aktor_id bigint,
  yangilandi timestamptz not null default now(),
  primary key (kompaniya_id, manba_tur, manba_id)
);
create table if not exists public.t2_bux_topilma_yopish (
  id bigint generated always as identity primary key,
  kompaniya_id bigint not null references public.t2_kompaniya(id) on delete cascade,
  kalit text not null check (char_length(kalit) between 1 and 200),
  imzo text not null default '',
  sabab text not null check (char_length(btrim(sabab)) between 3 and 300),
  yopdi_id bigint,
  yopildi timestamptz not null default now(),
  qaytardi_id bigint,
  qaytarildi timestamptz
);
create unique index if not exists t2_bux_topilma_yopish_ochiq_uq on public.t2_bux_topilma_yopish(kompaniya_id, kalit) where qaytarildi is null;
alter table public.t2_bux_tolov_muddat enable row level security;
alter table public.t2_bux_topilma_yopish enable row level security;
revoke all on public.t2_bux_tolov_muddat, public.t2_bux_topilma_yopish from anon, authenticated;
revoke all on sequence public.t2_bux_topilma_yopish_id_seq from anon, authenticated;

-- Muddat yozish (p_muddat = null — o'chirish). Faqat 6010 ga kredit bo'lgan yozuvning hujjatiga.
create or replace function public.t2_bux_tolov_muddat_yoz_v1(p_actor_id bigint, p_kompaniya_id bigint, p_provodka_id bigint, p_muddat date, p_operation_id uuid)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_prev jsonb; v_p public.t2_bux_provodka%rowtype; v_manba bigint; v_res jsonb;
begin
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_REQUIRED'); end if;
  perform public._t2_bux_ruxsat(p_kompaniya_id, p_actor_id, 'accounting.write');
  select natija into v_prev from public.t2_onboarding_command_log where operation_id = p_operation_id and actor_id = p_actor_id and command = 'bux_tolov_muddat_yoz_v1';
  if found then return v_prev; end if;
  select * into v_p from public.t2_bux_provodka where id = p_provodka_id and kompaniya_id = p_kompaniya_id;
  if not found then return jsonb_build_object('ok', false, 'code', 'PROVODKA_YOQ'); end if;
  if v_p.kt_kod <> '6010' or v_p.tur = 'storno' then return jsonb_build_object('ok', false, 'code', 'QARZ_YOZUVI_EMAS'); end if;
  v_manba := coalesce(v_p.manba_id, v_p.id);
  if p_muddat is null then
    delete from public.t2_bux_tolov_muddat where kompaniya_id = p_kompaniya_id and manba_tur = v_p.manba_tur and manba_id = v_manba;
  else
    insert into public.t2_bux_tolov_muddat(kompaniya_id, manba_tur, manba_id, muddat, aktor_id) values (p_kompaniya_id, v_p.manba_tur, v_manba, p_muddat, p_actor_id)
    on conflict (kompaniya_id, manba_tur, manba_id) do update set muddat = excluded.muddat, aktor_id = excluded.aktor_id, yangilandi = now()
    where t2_bux_tolov_muddat.muddat is distinct from excluded.muddat;
  end if;
  perform public.t2_audit_yoz(p_kompaniya_id, 'bux_tolov_muddat', 'buxgalteriya', v_p.obyekt_id, format('provodka=%s muddat=%s', v_p.id, p_muddat), 'actor:' || p_actor_id, null);
  v_res := jsonb_build_object('ok', true);
  insert into public.t2_onboarding_command_log(operation_id, actor_id, command, natija) values (p_operation_id, p_actor_id, 'bux_tolov_muddat_yoz_v1', v_res);
  return v_res;
end $$;

-- 6010 ochiq qarzlari: to'lovlar eng eski hujjatdan boshlab yopilgan deb olinadi. hafta = muddati p_gacha + 7 kungacha (o'tganlari ham).
create or replace function public.t2_bux_tolov_muddat_v1(p_actor_id bigint, p_kompaniya_id bigint, p_gacha date default null)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_sana date := coalesce(p_gacha, current_date); v_res jsonb;
begin
  perform public._t2_bux_ruxsat(p_kompaniya_id, p_actor_id, 'accounting.read');
  with q as (
    select coalesce(kontragent_id, 0) as k, manba_tur, coalesce(manba_id, storno_id, id) as manba_id, min(sana) as sana, min(id) as birinchi, sum(summa) as summa
    from public.t2_bux_provodka where kompaniya_id = p_kompaniya_id and kt_kod = '6010' and sana <= v_sana group by 1, 2, 3
  ), t as (
    select coalesce(kontragent_id, 0) as k, sum(summa) as tolangan from public.t2_bux_provodka where kompaniya_id = p_kompaniya_id and dt_kod = '6010' and sana <= v_sana group by 1
  ), h as (
    select q.*, sum(q.summa) over (partition by q.k order by q.sana, q.birinchi) as yigma from q where q.summa > 0
  ), o as (
    select h.manba_tur, h.manba_id, h.sana, h.birinchi, k.nom as kontragent, greatest(0, least(h.summa, h.yigma - coalesce(t.tolangan, 0))) as ochiq, m.muddat
    from h left join t on t.k = h.k
    left join public.t2_kontragent k on k.id = h.k and k.kompaniya_id = p_kompaniya_id
    left join public.t2_bux_tolov_muddat m on m.kompaniya_id = p_kompaniya_id and m.manba_tur = h.manba_tur and m.manba_id = h.manba_id
  )
  select jsonb_build_object('ok', true, 'sana', v_sana,
    'muddatli_soni', count(*) filter (where ochiq > 0 and muddat is not null),
    'muddatsiz_soni', count(*) filter (where ochiq > 0 and muddat is null),
    'hafta_summa', sum(ochiq) filter (where ochiq > 0 and muddat <= v_sana + 7),
    'royxat', coalesce(jsonb_agg(jsonb_build_object('provodka_id', birinchi, 'manba_tur', manba_tur, 'manba_id', manba_id, 'kontragent', kontragent, 'sana', sana, 'muddat', muddat, 'summa', ochiq, 'hafta', coalesce(muddat <= v_sana + 7, false)) order by muddat nulls last, sana) filter (where ochiq > 0), '[]'::jsonb))
  into v_res from o;
  return v_res;
end $$;

-- Topilmani sababi bilan yopish (p_sabab = null — qaytarish). Tarix o'chmaydi.
create or replace function public.t2_bux_topilma_yopish_v1(p_actor_id bigint, p_kompaniya_id bigint, p_kalit text, p_imzo text, p_sabab text, p_operation_id uuid)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_prev jsonb; v_res jsonb;
begin
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_REQUIRED'); end if;
  perform public._t2_bux_ruxsat(p_kompaniya_id, p_actor_id, 'accounting.write');
  select natija into v_prev from public.t2_onboarding_command_log where operation_id = p_operation_id and actor_id = p_actor_id and command = 'bux_topilma_yopish_v1';
  if found then return v_prev; end if;
  if p_sabab is not null and char_length(btrim(p_sabab)) < 3 then return jsonb_build_object('ok', false, 'code', 'SABAB_QISQA'); end if;
  update public.t2_bux_topilma_yopish set qaytarildi = now(), qaytardi_id = p_actor_id where kompaniya_id = p_kompaniya_id and kalit = p_kalit and qaytarildi is null;
  if p_sabab is not null then
    insert into public.t2_bux_topilma_yopish(kompaniya_id, kalit, imzo, sabab, yopdi_id) values (p_kompaniya_id, p_kalit, coalesce(p_imzo, ''), left(btrim(p_sabab), 300), p_actor_id);
  end if;
  v_res := jsonb_build_object('ok', true);
  insert into public.t2_onboarding_command_log(operation_id, actor_id, command, natija) values (p_operation_id, p_actor_id, 'bux_topilma_yopish_v1', v_res);
  return v_res;
end $$;

create or replace function public.t2_bux_topilma_yopish_ol_v1(p_actor_id bigint, p_kompaniya_id bigint)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  perform public._t2_bux_ruxsat(p_kompaniya_id, p_actor_id, 'accounting.read');
  return jsonb_build_object('ok', true, 'qatorlar', (select coalesce(jsonb_agg(jsonb_build_object('kalit', y.kalit, 'imzo', y.imzo, 'sabab', y.sabab, 'kim', coalesce(nullif(u.ism, ''), u.login), 'vaqt', y.yopildi) order by y.yopildi), '[]'::jsonb)
    from public.t2_bux_topilma_yopish y left join public.t2_foydalanuvchi u on u.id = y.yopdi_id where y.kompaniya_id = p_kompaniya_id and y.qaytarildi is null));
end $$;

revoke all on function public.t2_bux_tolov_muddat_yoz_v1(bigint, bigint, bigint, date, uuid) from public, anon, authenticated;
revoke all on function public.t2_bux_tolov_muddat_v1(bigint, bigint, date) from public, anon, authenticated;
revoke all on function public.t2_bux_topilma_yopish_v1(bigint, bigint, text, text, text, uuid) from public, anon, authenticated;
revoke all on function public.t2_bux_topilma_yopish_ol_v1(bigint, bigint) from public, anon, authenticated;
grant execute on function public.t2_bux_tolov_muddat_yoz_v1(bigint, bigint, bigint, date, uuid) to service_role;
grant execute on function public.t2_bux_tolov_muddat_v1(bigint, bigint, date) to service_role;
grant execute on function public.t2_bux_topilma_yopish_v1(bigint, bigint, text, text, text, uuid) to service_role;
grant execute on function public.t2_bux_topilma_yopish_ol_v1(bigint, bigint) to service_role;
