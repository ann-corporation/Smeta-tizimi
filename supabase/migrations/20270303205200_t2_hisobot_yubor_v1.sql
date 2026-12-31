-- BUYURTMACHIGA KUNLIK HISOBOT YETIB BORADI.
-- OLDIN: «Buyurtmachiga kunlik hisobot» faqat pudratchining o'zida saqlanardi, buyurtmachi uni hech qayerda ko'rmasdi.
-- ENDI: (1) rahbar «Tomonlar bilan aloqa»da obyekt bo'yicha «Kunlik hisobot» ko'rinishini ochadi (yangi katalog yozuvi; hech kimga o'zidan o'zi OCHILMAYDI, shablonga qo'shilmagan);
--   (2) prorab saqlangan hisobotni «Buyurtmachiga yuborish» bilan yuboradi; (3) buyurtmachi (yoki uning vakili) faqat YUBORILGAN hisobotni ko'radi.
-- Buyurtmachiga ketadi: ishlar va hajmlar, odam soni va odam-soat (brigada bo'yicha son), texnika, to'xtalish soati, foto soni.
-- KETMAYDI: ishchilarning ismi va kelmaganlik sababi, to'xtalishda kim aybdorligi, material so'rovlari, ichki izoh, narx.
begin;
set local lock_timeout = '3s';

alter table public.t2_maydon_kunlik_hisobot add column if not exists yuborildi timestamptz;
alter table public.t2_maydon_kunlik_hisobot add column if not exists yubordi_actor_id bigint;
create index if not exists t2_maydon_kunlik_hisobot_yuborilgan_idx on public.t2_maydon_kunlik_hisobot (sana, kompaniya_id, obyekt_id) where yuborildi is not null;

insert into public.t2_tomon_resurs (kalit, nom, nom_ru, guruh, amallar, taqdim_mumkin, faol, tartib, izoh)
values ('kunlik_hisobot', 'Kunlik hisobot (yuborilgani)', U&'\0415\0436\0435\0434\043D\0435\0432\043D\044B\0439 \043E\0442\0447\0451\0442 (\043E\0442\043F\0440\0430\0432\043B\0435\043D\043D\044B\0439)', 'nazorat', array['korish'], false, true, 56,
        'Prorab yuborgan kunlik hisobotlar: ishlar, hajm, odam soni, texnika, to''xtalish soati. Ism, sabab, narx va ichki izoh ko''rinmaydi.')
on conflict (kalit) do update set faol = true, amallar = excluded.amallar, izoh = excluded.izoh;

-- Hisobotni kim ko'ra oladi (nomlari) - yuborishdan oldin ham, keyin ham shu ro'yxat.
create or replace function public._t2_maydon_hisobot_oluvchilar_v1(p_kompaniya_id bigint, p_obyekt_id bigint) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(jsonb_agg(k.nom order by k.nom), '[]'::jsonb) from public.t2_kompaniya k
   where k.id in (select case when a.taklif_kompaniya_id = p_kompaniya_id then a.qabul_kompaniya_id else a.taklif_kompaniya_id end
                    from public.t2_tomon_aloqa a where a.holat = 'faol' and p_kompaniya_id in (a.taklif_kompaniya_id, a.qabul_kompaniya_id))
     and coalesce(public.t2_tomon_ruxsat_bor(k.id, p_kompaniya_id, 'kunlik_hisobot', 'korish', p_obyekt_id), false) $$;

create or replace function public.t2_maydon_hisobot_yubor_v1(p_actor_id bigint, p_kompaniya_id bigint, p_operation_id uuid, p_hisobot_id bigint) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_prev jsonb; h public.t2_maydon_kunlik_hisobot; v_kim jsonb;
begin
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'fakt.write');
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_KERAK'); end if;
  v_prev := public._t2_maydon_takror(p_kompaniya_id, p_operation_id, 'hisobot_yubor'); if v_prev is not null then return v_prev; end if;
  select * into h from public.t2_maydon_kunlik_hisobot x where x.id = p_hisobot_id and x.kompaniya_id = p_kompaniya_id for update;
  if not found then return jsonb_build_object('ok', false, 'code', 'TOPILMADI'); end if;
  if not coalesce(public._t2_obyekt_doira_ok(p_actor_id, p_kompaniya_id, h.obyekt_id), false) then return jsonb_build_object('ok', false, 'code', 'OBYEKT_DOIRA'); end if;
  if exists (select 1 from public.t2_maydon_kunlik_hisobot x where x.kompaniya_id = h.kompaniya_id and x.obyekt_id = h.obyekt_id and x.sana = h.sana and x.versiya > h.versiya) then
    return jsonb_build_object('ok', false, 'code', 'HISOBOT_ESKI');
  end if;
  v_kim := public._t2_maydon_hisobot_oluvchilar_v1(p_kompaniya_id, h.obyekt_id);
  if jsonb_array_length(v_kim) = 0 then return jsonb_build_object('ok', false, 'code', 'OLUVCHI_YOQ'); end if;
  if h.yuborildi is null then
    update public.t2_maydon_kunlik_hisobot set yuborildi = now(), yubordi_actor_id = p_actor_id where id = h.id returning * into h;
    perform public.t2_audit_yoz(p_kompaniya_id, 'maydon_hisobot_yuborildi', 'maydon', h.obyekt_id,
      format('hisobot=%s; raqam=%s; versiya=%s; sana=%s; actor_id=%s', h.id, h.raqam, h.versiya, h.sana, p_actor_id), 'actor:' || p_actor_id, null);
  end if;
  return public._t2_maydon_jurnal(p_kompaniya_id, p_operation_id, 'hisobot_yubor', p_actor_id, jsonb_build_object('ok', true, 'id', h.id, 'yuborildi', h.yuborildi, 'oluvchilar', v_kim));
end $$;

-- Qarshi tomon o'qishi: so'rovda begona obyekt raqami YO'Q - faqat o'z kompaniyasi va oy; nimaga ruxsat borini baza topadi.
create or replace function public.t2_tomon_kunlik_hisobot_v1(p_kompaniya_id bigint, p_actor_id bigint, p_oy text default null) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v jsonb; v_dan date;
begin
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'object.read');
  if p_oy is not null and p_oy !~ '^\d{4}-(0[1-9]|1[0-2])$' then return jsonb_build_object('ok', false, 'code', 'OY_NOTOGRI'); end if;
  v_dan := coalesce(to_date(p_oy || '-01', 'YYYY-MM-DD'), date_trunc('month', now() at time zone 'Asia/Tashkent')::date);
  with juft as materialized (select distinct x.kompaniya_id, x.obyekt_id from public.t2_maydon_kunlik_hisobot x
      where x.yuborildi is not null and x.sana >= v_dan and x.sana < (v_dan + interval '1 month')::date and x.kompaniya_id <> p_kompaniya_id),
  ochiq as (select * from juft j where coalesce(public.t2_tomon_ruxsat_bor(p_kompaniya_id, j.kompaniya_id, 'kunlik_hisobot', 'korish', j.obyekt_id), false)),
  oxirgi as (select distinct on (x.obyekt_id, x.sana) x.* from public.t2_maydon_kunlik_hisobot x join ochiq o on o.kompaniya_id = x.kompaniya_id and o.obyekt_id = x.obyekt_id
      where x.yuborildi is not null and x.sana >= v_dan and x.sana < (v_dan + interval '1 month')::date order by x.obyekt_id, x.sana, x.versiya desc)
  select coalesce(jsonb_agg(jsonb_build_object('id', h.id, 'obyekt_id', h.obyekt_id, 'obyekt', o.nom, 'beruvchi', k.nom, 'sana', h.sana, 'raqam', h.raqam, 'versiya', h.versiya, 'yuborildi', h.yuborildi,
      'odam_soni', od.soni, 'odam_soat', od.soat, 'brigadalar', od.brigadalar,
      'ishlar', (select coalesce(jsonb_agg(jsonb_build_object('kod', e->>'kod', 'nom', e->>'nom', 'birlik', e->>'birlik', 'hajm', e->'hajm') order by n), '[]'::jsonb) from jsonb_array_elements(h.tarkib->'fakt') with ordinality x(e, n)),
      'texnika', (select coalesce(jsonb_agg(jsonb_build_object('nom', e->>'nom', 'reys', e->'reys', 'soat', e->'soat') order by n), '[]'::jsonb) from jsonb_array_elements(h.tarkib->'texnika') with ordinality x(e, n)),
      'prostoy_soat', (select sum((e->>'soat')::numeric) from jsonb_array_elements(h.tarkib->'prostoy') e), 'foto_soni', h.tarkib->'foto_soni') order by h.sana desc, o.nom, h.id), '[]'::jsonb)
    into v from oxirgi h join public.t2_obyekt o on o.id = h.obyekt_id join public.t2_kompaniya k on k.id = h.kompaniya_id
    -- Tabel to'ldirilmagan kun: odam soni noma'lum (null), 0 emas.
    cross join lateral (select case when count(*) > 0 then count(*) filter (where b.soat > 0) end as soni, sum(b.soat) filter (where b.soat > 0) as soat,
        (select coalesce(jsonb_agg(jsonb_build_object('nom', z.nom, 'soni', z.soni) order by z.nom nulls last), '[]'::jsonb) from (select e->>'brigada' as nom, count(*) as soni from jsonb_array_elements(h.tarkib->'odamlar') e
           where (e->>'soat')::numeric > 0 group by 1) z) as brigadalar
      from (select (e->>'soat')::numeric as soat from jsonb_array_elements(h.tarkib->'odamlar') e) b) od;
  return jsonb_build_object('ok', true, 'oy', to_char(v_dan, 'YYYY-MM'), 'hisobotlar', v);
end $$;

-- Pudratchining o'z ro'yxatida yuborilgan-yuborilmagani ko'rinsin.
do $p$
declare d text := pg_get_functiondef('public.t2_maydon_ol_v1(bigint,bigint,text,jsonb)'::regprocedure); l text;
begin
  if position('/*KHY*/' in d) = 0 then
    foreach l in array array[$l$'versiya', h.versiya, 'yaratildi', h.yaratildi$l$, $l$'tarkib', h.tarkib, 'yaratildi', h.yaratildi$l$] loop
      if (length(d) - length(replace(d, l, ''))) / length(l) <> 1 then raise exception 'KHY langari bitta emas: %', l; end if;
      d := replace(d, l, l || $l$/*KHY*/, 'yuborildi', h.yuborildi/*/KHY*/$l$);
    end loop;
    execute d;
  end if;
end $p$;

revoke all on function public._t2_maydon_hisobot_oluvchilar_v1(bigint, bigint) from public, anon, authenticated;
revoke all on function public.t2_maydon_hisobot_yubor_v1(bigint, bigint, uuid, bigint) from public, anon, authenticated;
revoke all on function public.t2_tomon_kunlik_hisobot_v1(bigint, bigint, text) from public, anon, authenticated;
grant execute on function public._t2_maydon_hisobot_oluvchilar_v1(bigint, bigint) to service_role;
grant execute on function public.t2_maydon_hisobot_yubor_v1(bigint, bigint, uuid, bigint) to service_role;
grant execute on function public.t2_tomon_kunlik_hisobot_v1(bigint, bigint, text) to service_role;
commit;
