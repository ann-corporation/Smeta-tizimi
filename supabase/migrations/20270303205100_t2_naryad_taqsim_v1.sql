-- BRIGADA ULUSHI (KTU) SERVERDA: naryad puli a'zolarga qanday bo'lingani.
-- OLDIN: tanlangan taqsimot faqat brauzer xotirasida turardi (localStorage): bo'lgan odam ko'rardi, buxgalter va ishchining o'zi hisob varaqasida boshqa sonni ko'rardi,
--   telefon almashsa yo'qolardi. ENDI: bitta yozuv - usul, asos, har a'zoning KTU si, soati va ulushi. Buxgalter shuni, ishchi faqat o'z ulushini ko'radi.
-- Pul hisobi YANGI EMAS: ulushlar ekrandagi mavjud formula bilan (lib/hr/zanjir.ts) keladi; baza naryad summasini O'ZI, naryad satrlaridan topadi va
--   yig'indi shunga tengligini, odamlar shu naryad obyektida ishlashini va shu oyning oyligi hali tasdiqlanmaganini tekshiradi. Brauzer yuborgan jami dalil emas. To'lov ham, provodka ham yozilmaydi.
-- O'ziga ulushni o'zi yozmaydi: boshqa vakolatli odam (rahbar, kadrlar, boshqa prorab) yozadi. Kompaniyada boshqa vakolatli odam bo'lmasa - o'zi yozadi.
-- Naryad keyin o'zgarsa eski ulush ESKIRGAN deb belgilanadi va daromadga qo'shilmaydi, toki qayta saqlanmaguncha.
-- Qabul qilinmagan naryad ulushi ham daromadga qo'shilmaydi: «qabul kutilmoqda» deb alohida ko'rinadi (egasi: naryad ikki imzo va qabuldan keyin tan olinadi).
-- Yozadi: hr.tabel.write VA pul ko'radigan huquq (smeta.write, hr.write yoki payroll.write), o'z obyekti doirasida. O'qiydi: shular va payroll.read - hammasini; qolganlar - faqat o'z ulushini.
begin;
set local lock_timeout = '3s';

create table if not exists public.t2_maydon_naryad_taqsim (
  naryad_id bigint primary key references public.t2_naryad(id) on delete cascade,
  kompaniya_id bigint not null references public.t2_kompaniya(id),
  oy text not null check (oy ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  usul text not null check (usul in ('teng', 'soat', 'ktu')),
  asos text not null check (asos in ('narx', 'smeta')),
  jami numeric(18, 2) not null check (jami >= 0),
  qatorlar jsonb not null check (jsonb_typeof(qatorlar) = 'array' and jsonb_array_length(qatorlar) between 1 and 100),
  versiya integer not null default 1 check (versiya > 0),
  kim bigint not null references public.t2_foydalanuvchi(id),
  yangilandi timestamptz not null default now()
);
create index if not exists t2_maydon_naryad_taqsim_oy_idx on public.t2_maydon_naryad_taqsim (kompaniya_id, oy);
alter table public.t2_maydon_naryad_taqsim enable row level security;
revoke all on public.t2_maydon_naryad_taqsim from public, anon, authenticated;
grant select, insert, update, delete on public.t2_maydon_naryad_taqsim to service_role;
comment on table public.t2_maydon_naryad_taqsim is 'Naryad pulining brigada a''zolariga taqsimoti: qatorlar = [{kadr_id, ktu, soat, summa}], yig''indi = jami. Hisob varaqasi manbasi, to''lov emas.';

create or replace function public._t2_naryad_taqsim_yozadi_v1(p_kompaniya_id bigint, p_actor_id bigint) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'hr.tabel.write'), false)
     and (coalesce(public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'smeta.write'), false)
       or coalesce(public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'hr.write'), false)
       or coalesce(public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'payroll.write'), false)) $$;

create or replace function public.t2_maydon_naryad_taqsim_v1(p_actor_id bigint, p_kompaniya_id bigint, p_operation_id uuid, p_naryad_id bigint, p_kutilgan_versiya integer, p_usul text, p_asos text,
  p_jami numeric, p_qatorlar jsonb) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_prev jsonb; n record; e public.t2_maydon_naryad_taqsim; v_oy text; v_soni int; v_kadrlar bigint[]; v_yigindi numeric; v_q jsonb; v_pul record; v_begona jsonb;
begin
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  if not public._t2_naryad_taqsim_yozadi_v1(p_kompaniya_id, p_actor_id) then raise exception 'PERMISSION_DENIED: brigada ulushi' using errcode = '42501'; end if;
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_KERAK'); end if;
  v_prev := public._t2_maydon_takror(p_kompaniya_id, p_operation_id, 'naryad_taqsim');
  if v_prev is not null then return case when (v_prev->>'naryad_id')::bigint = p_naryad_id then v_prev else jsonb_build_object('ok', false, 'code', 'OPERATION_ID_ZIDDIYAT') end; end if;
  if coalesce(p_usul, '') not in ('teng', 'soat', 'ktu') or coalesce(p_asos, '') not in ('narx', 'smeta') or p_jami is null or p_jami < 0 or scale(trim_scale(p_jami)) > 2
     or coalesce(jsonb_typeof(p_qatorlar), '') <> 'array' or jsonb_array_length(p_qatorlar) not between 1 and 100
     or exists (select 1 from jsonb_array_elements(p_qatorlar) x where coalesce(jsonb_typeof(x), '') <> 'object' or coalesce(jsonb_typeof(x->'kadr_id'), '') <> 'number'
          or coalesce(jsonb_typeof(x->'ktu'), '') <> 'number' or coalesce(jsonb_typeof(x->'summa'), '') <> 'number' or coalesce(jsonb_typeof(x->'soat'), 'null') not in ('number', 'null')) then
    return jsonb_build_object('ok', false, 'code', 'TAQSIM_NOTOGRI');
  end if;
  select count(*), array_agg(distinct (x->>'kadr_id')::numeric::bigint), sum((x->>'summa')::numeric),
         jsonb_agg(jsonb_build_object('kadr_id', (x->>'kadr_id')::numeric::bigint, 'ktu', (x->>'ktu')::numeric, 'soat', (x->>'soat')::numeric, 'summa', (x->>'summa')::numeric) order by (x->>'kadr_id')::numeric)
    into v_soni, v_kadrlar, v_yigindi, v_q from jsonb_array_elements(p_qatorlar) x;
  if v_soni <> cardinality(v_kadrlar) or exists (select 1 from jsonb_array_elements(v_q) x where (x->>'ktu')::numeric not between 0 and 10 or (x->>'summa')::numeric < 0
       or scale(trim_scale((x->>'summa')::numeric)) > 2 or (x->>'soat')::numeric not between 0 and 2000) then
    return jsonb_build_object('ok', false, 'code', 'TAQSIM_NOTOGRI');
  end if;
  if v_yigindi <> p_jami then return jsonb_build_object('ok', false, 'code', 'TAQSIM_YIGINDI', 'yigindi', v_yigindi, 'jami', p_jami); end if;
  select x.id, x.obyekt_id, x.holat, x.raqam, coalesce(x.davr_gacha, x.davr_dan, (x.yaratildi at time zone 'Asia/Tashkent')::date) as kun
    into n from public.t2_naryad x where x.id = p_naryad_id and x.kompaniya_id = p_kompaniya_id for update;
  if not found then return jsonb_build_object('ok', false, 'code', 'TOPILMADI'); end if;
  if not coalesce(public._t2_obyekt_doira_ok(p_actor_id, p_kompaniya_id, n.obyekt_id), false) then return jsonb_build_object('ok', false, 'code', 'OBYEKT_DOIRA'); end if;
  if n.holat = 'bekor' then return jsonb_build_object('ok', false, 'code', 'NARYAD_BEKOR'); end if;
  if (select count(*) from public.t2_kadr_mustaqil k where k.kompaniya_id = p_kompaniya_id and k.id = any(v_kadrlar)) <> cardinality(v_kadrlar) then
    return jsonb_build_object('ok', false, 'code', 'KADR_TOPILMADI');
  end if;
  -- Summa: naryad satrlaridan. Ekran har satrni tiyinga yaxlitlaydi, shuning uchun farq satr boshiga ko'pi bilan bir tiyin.
  select * into v_pul from public._t2_naryad_puli_v1(n.id, p_asos);
  if v_pul.jami is null then return jsonb_build_object('ok', false, 'code', 'NARYAD_PULI_NOMALUM'); end if;
  if abs(v_pul.jami - p_jami) > 0.01 * v_pul.satr then return jsonb_build_object('ok', false, 'code', 'NARYAD_PULI_BOSHQA', 'naryad_puli', v_pul.jami, 'jami', p_jami); end if;
  -- Pul oladigan odam shu naryad obyektida bo'lsin: obyektga biriktirilgan, hech qayerga biriktirilmagan yoki shu obyekt tabelida soati bor.
  select jsonb_agg(k.ism_sharif order by k.ism_sharif) into v_begona from jsonb_array_elements(v_q) x join public.t2_kadr_mustaqil k on k.id = (x->>'kadr_id')::bigint
   where (x->>'summa')::numeric > 0 and exists (select 1 from public.t2_kadr_bog b where b.kadr_id = k.id and b.holat = 'faol')
     and not exists (select 1 from public.t2_kadr_bog b where b.kadr_id = k.id and b.holat = 'faol' and b.obyekt_id = n.obyekt_id)
     and not exists (select 1 from public.t2_maydon_davomat d where d.kompaniya_id = p_kompaniya_id and d.kadr_id = k.id and d.obyekt_id = n.obyekt_id and d.soat > 0);
  if v_begona is not null then return jsonb_build_object('ok', false, 'code', 'KADR_BEGONA_OBYEKT', 'odamlar', v_begona); end if;
  -- O'ziga ulush: boshqa vakolatli va shu obyektni ko'radigan odam bo'lsa, shu odam yozadi.
  if exists (select 1 from jsonb_array_elements(v_q) x join public.t2_kadr_mustaqil k on k.id = (x->>'kadr_id')::bigint where k.foydalanuvchi_id = p_actor_id and (x->>'summa')::numeric > 0)
     and exists (select 1 from public.t2_azolik a join public.t2_foydalanuvchi u on u.id = a.foydalanuvchi_id and u.holat = 'faol'
                  where a.kompaniya_id = p_kompaniya_id and a.holat = 'faol' and a.foydalanuvchi_id <> p_actor_id
                    and public._t2_naryad_taqsim_yozadi_v1(p_kompaniya_id, a.foydalanuvchi_id) and coalesce(public._t2_obyekt_doira_ok(a.foydalanuvchi_id, p_kompaniya_id, n.obyekt_id), false)) then
    return jsonb_build_object('ok', false, 'code', 'OZIGA_ULUSH');
  end if;
  v_oy := to_char(n.kun, 'YYYY-MM');
  select * into e from public.t2_maydon_naryad_taqsim where naryad_id = n.id for update;
  if coalesce(e.versiya, 0) <> coalesce(p_kutilgan_versiya, 0) then return jsonb_build_object('ok', false, 'code', 'VERSION_CONFLICT', 'versiya', coalesce(e.versiya, 0)); end if;
  -- Oyligi tasdiqlangan odamning ulushi endi o'zgarmaydi: varaqa allaqachon berilgan (yangi va olib tashlanayotgan odam uchun ham).
  if exists (select 1 from public.t2_hr_oylik y where y.kompaniya_id = p_kompaniya_id and y.holat = 'tasdiqlangan'
       and to_char(y.oy, 'YYYY-MM') in (v_oy, e.oy) and y.kadr_id in (select unnest(v_kadrlar) union select (x->>'kadr_id')::bigint from jsonb_array_elements(coalesce(e.qatorlar, '[]'::jsonb)) x)) then
    return jsonb_build_object('ok', false, 'code', 'OY_TASDIQLANGAN');
  end if;
  insert into public.t2_maydon_naryad_taqsim as t (naryad_id, kompaniya_id, oy, usul, asos, jami, qatorlar, kim)
    values (n.id, p_kompaniya_id, v_oy, p_usul, p_asos, p_jami, v_q, p_actor_id)
    on conflict (naryad_id) do update set oy = excluded.oy, usul = excluded.usul, asos = excluded.asos, jami = excluded.jami, qatorlar = excluded.qatorlar, kim = excluded.kim,
      versiya = t.versiya + 1, yangilandi = now()
    returning * into e;
  perform public.t2_audit_yoz(p_kompaniya_id, 'maydon_naryad_taqsim', 'maydon', n.obyekt_id,
    format('naryad=%s; usul=%s; asos=%s; odam=%s; versiya=%s; actor_id=%s', n.id, p_usul, p_asos, v_soni, e.versiya, p_actor_id), 'actor:' || p_actor_id, null);
  return public._t2_maydon_jurnal(p_kompaniya_id, p_operation_id, 'naryad_taqsim', p_actor_id, jsonb_build_object('ok', true, 'naryad_id', n.id, 'versiya', e.versiya, 'oy', e.oy));
end $$;

-- Naryadning haqiqiy puli (lib/naryad naryadJami bilan bir xil qoida): berilgan naryadda reja hajmi, keyin qabul qilingan -> bajarilgan -> reja. Birorta satr puli noma'lum bo'lsa - null (0 emas).
-- Smeta mehnati 0 ham noma'lum: naryad yaratish noma'lum mehnatni 0 qilib yozadi (t2_naryad_yoz_v1, greatest).
create or replace function public._t2_naryad_puli_v1(p_naryad_id bigint, p_asos text, out jami numeric, out satr integer)
language sql stable security definer set search_path = public, pg_temp as $$
  select case when bool_and(z.s is not null) then sum(z.s) end, count(*)::integer from (
    select h.x * case when p_asos = 'smeta' then nullif(case when q.kat = 'ЧЕЛ' then q.smeta_mehnat_birlik else q.smeta_kat_birlik end, 0)
                      when q.usta_narx_birlik is not null and q.koef > 0 then q.usta_narx_birlik / q.koef else q.usta_narx end as s
      from public.t2_naryad n join public.t2_naryad_qator q on q.naryad_id = n.id
      cross join lateral (select case when n.holat = 'berildi' then q.hajm else coalesce(q.qabul_hajm, q.bajarilgan_hajm, q.hajm) end as x) h
     where n.id = p_naryad_id) z $$;

-- Saqlangan ulush naryadning hozirgi puliga to'g'ri kelmaydimi (hajm yoki narx keyin o'zgargan, yoki pul noma'lum bo'lib qolgan).
create or replace function public._t2_naryad_ulush_eskirgan_v1(p_naryad_id bigint, p_asos text, p_jami numeric) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(abs(p.jami - p_jami) > 0.01 * p.satr, true) from public._t2_naryad_puli_v1(p_naryad_id, p_asos) p $$;

-- O'qish: hammasini ko'radigan - to'liq yozuv; boshqa a'zo - faqat o'z ulushi (boshqa odam, KTU va umumiy summa berilmaydi).
create or replace function public.t2_hr_taqsim_ol_v1(p_kompaniya_id bigint, p_actor_id bigint, p_oy text default null) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v jsonb; v_kadr bigint;
begin
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  if p_oy is not null and p_oy !~ '^\d{4}-(0[1-9]|1[0-2])$' then return jsonb_build_object('ok', false, 'code', 'OY_NOTOGRI'); end if;
  if coalesce(public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'payroll.read'), false) or public._t2_naryad_taqsim_yozadi_v1(p_kompaniya_id, p_actor_id) then
    select coalesce(jsonb_agg(jsonb_build_object('naryad_id', t.naryad_id, 'raqam', t.raqam, 'oy', t.oy, 'qabul', t.nholat in ('qabul', 'hisoblandi'), 'usul', t.usul, 'asos', t.asos, 'jami', t.jami, 'versiya', t.versiya, 'eskirgan', public._t2_naryad_ulush_eskirgan_v1(t.naryad_id, t.asos, t.jami), 'qatorlar', t.qatorlar) order by t.naryad_id desc), '[]'::jsonb)
      into v from (select x.*, n.raqam, n.holat as nholat from public.t2_maydon_naryad_taqsim x join public.t2_naryad n on n.id = x.naryad_id
                    where x.kompaniya_id = p_kompaniya_id and n.holat <> 'bekor' and (p_oy is null or x.oy = p_oy) and coalesce(public._t2_obyekt_doira_ok(p_actor_id, p_kompaniya_id, n.obyekt_id), false)
                    order by x.naryad_id desc limit 1000) t;
    return jsonb_build_object('ok', true, 'hammasi', true, 'taqsimlar', v);
  end if;
  select k.id into v_kadr from public.t2_kadr_mustaqil k where k.kompaniya_id = p_kompaniya_id and k.foydalanuvchi_id = p_actor_id and coalesce(k.holat, 'faol') <> 'bekor' order by k.id limit 1;
  select coalesce(jsonb_agg(jsonb_build_object('naryad_id', x.naryad_id, 'raqam', n.raqam, 'oy', x.oy, 'qabul', n.holat in ('qabul', 'hisoblandi'), 'eskirgan', public._t2_naryad_ulush_eskirgan_v1(x.naryad_id, x.asos, x.jami), 'qatorlar', jsonb_build_array(jsonb_build_object('kadr_id', v_kadr, 'summa', q->'summa'))) order by x.naryad_id desc), '[]'::jsonb)
    into v from public.t2_maydon_naryad_taqsim x join public.t2_naryad n on n.id = x.naryad_id cross join lateral jsonb_array_elements(x.qatorlar) q
   where x.kompaniya_id = p_kompaniya_id and n.holat <> 'bekor' and (p_oy is null or x.oy = p_oy) and (q->>'kadr_id')::bigint = v_kadr;
  return jsonb_build_object('ok', true, 'hammasi', false, 'taqsimlar', v);
end $$;

-- «Mening oyligim»: o'z ulushi shu mavjud o'qishda keladi (hammaga ochiq yangi o'qish ochilmaydi). Taqsimot bo'lmasa null.
do $p$
declare d text := pg_get_functiondef('public.t2_hr_men_v1(bigint,bigint,text)'::regprocedure); l constant text := $l$'oylar', v_oylar, 'qator', v_qator$l$;
begin
  if position('/*TQS*/' in d) = 0 then
    if (length(d) - length(replace(d, l, ''))) / length(l) <> 1 then raise exception 'TQS langari bitta emas'; end if;
    execute replace(d, l, l || $l$/*TQS*/, 'naryad_ulush', (select sum((e->>'summa')::numeric) from public.t2_maydon_naryad_taqsim x join public.t2_naryad n on n.id = x.naryad_id cross join lateral jsonb_array_elements(x.qatorlar) e
      where x.kompaniya_id = p_kompaniya_id and x.oy = v_oy_t and n.holat in ('qabul', 'hisoblandi') and (e->>'kadr_id')::bigint = v_kadr and not public._t2_naryad_ulush_eskirgan_v1(x.naryad_id, x.asos, x.jami)),
      'naryad_ulush_kutilmoqda', (select sum((e->>'summa')::numeric) from public.t2_maydon_naryad_taqsim x join public.t2_naryad n on n.id = x.naryad_id cross join lateral jsonb_array_elements(x.qatorlar) e
      where x.kompaniya_id = p_kompaniya_id and x.oy = v_oy_t and n.holat in ('berildi', 'bajarildi') and (e->>'kadr_id')::bigint = v_kadr and not public._t2_naryad_ulush_eskirgan_v1(x.naryad_id, x.asos, x.jami)),
      'naryad_ulush_eskirgan', exists (select 1 from public.t2_maydon_naryad_taqsim x join public.t2_naryad n on n.id = x.naryad_id cross join lateral jsonb_array_elements(x.qatorlar) e
      where x.kompaniya_id = p_kompaniya_id and x.oy = v_oy_t and n.holat in ('qabul', 'hisoblandi') and (e->>'kadr_id')::bigint = v_kadr and public._t2_naryad_ulush_eskirgan_v1(x.naryad_id, x.asos, x.jami))/*/TQS*/$l$);
  end if;
end $p$;

revoke all on function public._t2_naryad_puli_v1(bigint, text) from public, anon, authenticated;
grant execute on function public._t2_naryad_puli_v1(bigint, text) to service_role;
revoke all on function public._t2_naryad_ulush_eskirgan_v1(bigint, text, numeric) from public, anon, authenticated;
grant execute on function public._t2_naryad_ulush_eskirgan_v1(bigint, text, numeric) to service_role;
revoke all on function public._t2_naryad_taqsim_yozadi_v1(bigint, bigint) from public, anon, authenticated;
revoke all on function public.t2_maydon_naryad_taqsim_v1(bigint, bigint, uuid, bigint, integer, text, text, numeric, jsonb) from public, anon, authenticated;
revoke all on function public.t2_hr_taqsim_ol_v1(bigint, bigint, text) from public, anon, authenticated;
grant execute on function public._t2_naryad_taqsim_yozadi_v1(bigint, bigint) to service_role;
grant execute on function public.t2_maydon_naryad_taqsim_v1(bigint, bigint, uuid, bigint, integer, text, text, numeric, jsonb) to service_role;
grant execute on function public.t2_hr_taqsim_ol_v1(bigint, bigint, text) to service_role;
commit;
