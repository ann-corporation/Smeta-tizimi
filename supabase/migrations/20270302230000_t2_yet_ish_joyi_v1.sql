-- Yetkazuvchi ish joyi: prays-list (katalog), hujjat uchun xaridor rekviziti va qabul qilingan buyurtmalar ro'yxati.
-- Faqat qo'shadi: 2 yangi jadval + 4 funksiya. Mavjud jadval/funksiya va pul hisobi o'zgarmaydi.
-- Pul bazada hisoblanmaydi: qabul qilingan (shikastsiz) miqdor va narx qaytadi, summa frontend pul yadrosida.

begin;

create table if not exists public.t2_yet_prays (
  id              bigint generated always as identity primary key,
  kompaniya_id    bigint not null references public.t2_kompaniya(id) on delete cascade,
  nom             text not null check (length(btrim(nom)) between 2 and 200),
  birlik          text not null check (length(btrim(birlik)) between 1 and 30),
  narx            numeric(20,2) check (narx is null or narx >= 0),            -- QQS siz; NULL = noma'lum (0 emas)
  qqs_foiz        numeric(5,2) check (qqs_foiz is null or qqs_foiz between 0 and 100),
  zaxira          numeric(20,3) check (zaxira is null or zaxira >= 0),
  yetkazish       text check (yetkazish is null or length(yetkazish) <= 300),
  faol            boolean not null default true,
  yangilandi      timestamptz not null default now()
);
create unique index if not exists t2_yet_prays_nom_uq on public.t2_yet_prays (kompaniya_id, lower(btrim(nom)), lower(btrim(birlik)));
create table if not exists public.t2_yet_prays_amal (
  operation_id uuid primary key,
  kompaniya_id bigint not null references public.t2_kompaniya(id) on delete cascade,
  natija       jsonb not null,
  yaratildi    timestamptz not null default now()
);
alter table public.t2_yet_prays enable row level security;
alter table public.t2_yet_prays_amal enable row level security;
revoke all on public.t2_yet_prays, public.t2_yet_prays_amal from public, anon, authenticated;

create or replace function public.t2_yet_prays_v1(p_actor_id bigint, p_kompaniya_id bigint)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  perform public._t2_yet_azo(p_actor_id, p_kompaniya_id, 'korish');
  return jsonb_build_object('ok', true, 'qatorlar', coalesce((
    select jsonb_agg(jsonb_build_object('id', p.id, 'nom', p.nom, 'birlik', p.birlik, 'narx', p.narx, 'qqs_foiz', p.qqs_foiz,
                                        'zaxira', p.zaxira, 'yetkazish', p.yetkazish) order by lower(p.nom), p.id)
      from public.t2_yet_prays p where p.kompaniya_id = p_kompaniya_id and p.faol), '[]'::jsonb));
end $$;

-- Ko'p qatorli saqlash (Excel'dan qo'yish). Nom+birlik bo'yicha yangilanadi; "ochir": true — ro'yxatdan olinadi. Hammasi yoki hech biri.
create or replace function public.t2_yet_prays_saqla_v1(p_actor_id bigint, p_kompaniya_id bigint, p_operation_id uuid, p_qatorlar jsonb)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_old public.t2_yet_prays_amal; v_q jsonb; v_n integer := 0; v_natija jsonb;
begin
  perform public._t2_yet_azo(p_actor_id, p_kompaniya_id, 'taklif');
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID'); end if;
  perform pg_advisory_xact_lock(hashtext('t2_yet_prays'), p_kompaniya_id::int);
  select * into v_old from public.t2_yet_prays_amal where operation_id = p_operation_id;
  if found then
    if v_old.kompaniya_id <> p_kompaniya_id then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID'); end if;
    return v_old.natija;
  end if;
  if p_qatorlar is null or jsonb_typeof(p_qatorlar) <> 'array' or jsonb_array_length(p_qatorlar) not between 1 and 500 then
    return jsonb_build_object('ok', false, 'code', 'QATOR_SONI');
  end if;
  for v_q in select * from jsonb_array_elements(p_qatorlar) loop
    insert into public.t2_yet_prays as p (kompaniya_id, nom, birlik, narx, qqs_foiz, zaxira, yetkazish, faol)
    values (p_kompaniya_id, btrim(v_q->>'nom'), btrim(v_q->>'birlik'), nullif(v_q->>'narx', '')::numeric, nullif(v_q->>'qqs_foiz', '')::numeric,
            nullif(v_q->>'zaxira', '')::numeric, nullif(btrim(coalesce(v_q->>'yetkazish', '')), ''), not coalesce((v_q->>'ochir')::boolean, false))
    on conflict (kompaniya_id, lower(btrim(nom)), lower(btrim(birlik))) do update
      set narx = excluded.narx, qqs_foiz = excluded.qqs_foiz, zaxira = excluded.zaxira, yetkazish = excluded.yetkazish,
          faol = excluded.faol, yangilandi = now();
    v_n := v_n + 1;
  end loop;
  v_natija := jsonb_build_object('ok', true, 'soni', v_n);
  insert into public.t2_yet_prays_amal (operation_id, kompaniya_id, natija) values (p_operation_id, p_kompaniya_id, v_natija);
  return v_natija;
end $$;

-- Hisob / yuk xati uchun: xaridorning ochiq rekvizitlari va kelishilgan to'lov sharti. Faqat shu buyurtmaning YETKAZUVCHISI.
create or replace function public.t2_yet_rekvizit_v1(p_actor_id bigint, p_kompaniya_id bigint, p_buyurtma_id bigint)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_b public.t2_buyurtma; v_natija jsonb;
begin
  perform public._t2_yet_azo(p_actor_id, p_kompaniya_id, 'korish');
  select * into v_b from public.t2_buyurtma where id = p_buyurtma_id and ijrochi_kompaniya_id = p_kompaniya_id;
  if not found then return jsonb_build_object('ok', false, 'code', 'TOPILMADI'); end if;
  select jsonb_build_object('ok', true,
      'xaridor', jsonb_build_object('nom', k.nom, 'toliq_nom', k.toliq_nom, 'inn', k.inn, 'manzil', k.manzil),
      'tolov_sharti', (select coalesce(t.tolov_sharti, r.tolov_sharti) from (select 1) x
          left join public.t2_birja_taklif t on t.id = v_b.taklif_id
          left join public.t2_birja_rfq r on r.id = v_b.rfq_id))
    into v_natija from public.t2_kompaniya k where k.id = v_b.kompaniya_id;
  return v_natija;
end $$;

-- "Kim qancha to'lashi kerak": xaridor qabul qilgan buyurtmalar (yetkazuvchining o'z ma'lumoti, buxgalteriya moduli shart emas).
create or replace function public.t2_yet_qarz_v1(p_actor_id bigint, p_kompaniya_id bigint)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  perform public._t2_yet_azo(p_actor_id, p_kompaniya_id, 'korish');
  return jsonb_build_object('ok', true, 'qatorlar', coalesce((
    select jsonb_agg(jsonb_build_object('buyurtma_id', b.id, 'xaridor_nom', k.nom, 'yaratildi', b.yaratildi, 'qqs_foiz', b.qqs_foiz,
             'tolov_sharti', coalesce(t.tolov_sharti, r.tolov_sharti),
             'qabul', coalesce((select jsonb_agg(jsonb_build_object('miqdor', q.qabul_miqdor, 'narx', q.narx) order by q.id)
                                  from public.t2_buyurtma_qator q
                                 where q.buyurtma_id = b.id and coalesce(q.qabul_holat, 'butun') <> 'shikast'), '[]'::jsonb)) order by b.id desc)
      from public.t2_buyurtma b
      join public.t2_kompaniya k on k.id = b.kompaniya_id
      left join public.t2_birja_taklif t on t.id = b.taklif_id
      left join public.t2_birja_rfq r on r.id = b.rfq_id
     where b.ijrochi_kompaniya_id = p_kompaniya_id and b.holat in ('qabul_qilindi_yakuniy', 'qisman')), '[]'::jsonb));
end $$;

revoke all on function public.t2_yet_prays_v1(bigint, bigint) from public, anon, authenticated;
revoke all on function public.t2_yet_prays_saqla_v1(bigint, bigint, uuid, jsonb) from public, anon, authenticated;
revoke all on function public.t2_yet_rekvizit_v1(bigint, bigint, bigint) from public, anon, authenticated;
revoke all on function public.t2_yet_qarz_v1(bigint, bigint) from public, anon, authenticated;
grant execute on function public.t2_yet_prays_v1(bigint, bigint) to service_role;
grant execute on function public.t2_yet_prays_saqla_v1(bigint, bigint, uuid, jsonb) to service_role;
grant execute on function public.t2_yet_rekvizit_v1(bigint, bigint, bigint) to service_role;
grant execute on function public.t2_yet_qarz_v1(bigint, bigint) to service_role;

notify pgrst, 'reload schema';
commit;
