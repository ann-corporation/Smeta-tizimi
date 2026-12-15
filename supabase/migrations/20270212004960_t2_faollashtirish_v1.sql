-- 20270212004960 - FAOLLASHTIRISH v1 (prod, oxirgi 30 kun: 6 yangi foydalanuvchi; 21 kompaniyadan 3 tasi obyekt yaratgan, 0 ta F-2, 0 ta hamkasb taklifi,
-- 1-kundan keyin qaytgan 0). Uch qism:
--  1) NAMUNA OBYEKT: bir tugma - kompaniyada «Namuna obyekt» (2 bo'lim, 18 ish, narxlari bilan) + fakt + 1 ta F-2 QORALAMA. MAVJUD RPC lar qayta ishlatiladi:
--     t2_obyekt_yarat_v1 (obyekt), t2_smeta_import_bulk_v1 (qatorlar), t2_fakt_yoz_v2 (fakt), t2_akt_yarat (F-2 qoralama). Yangi pul formulasi YO'Q:
--     summa = hajm x narx faqat shu uydirma butun sonlar (yig'indi aniq); token YECHILMAYDI (token_* funksiyalari chaqirilmaydi, 0 token); kompaniya 17 yopiq;
--     har kompaniyaga BITTA faol namuna (qisman unique indeks); o'chirish - korzinka (holat='bekor') + qoralama aktlar bekor, tasdiqlangan akt YO'Q.
--  2) FAOLLIK CHEKLISTI: t2_faollik_holat_v1 - haqiqiy ma'lumotdan (obyekt, smeta, telefon, F-2, hamkasb). NAMUNA obyekt «haqiqiy» hisoblanmaydi.
--  3) ESLATMALAR: t2_faollik_nudge (yuborilgan belgilar, bir foydalanuvchi x qadam x kun = BIR marta), t2_foydalanuvchi.faollik_eslatma (o'chirish bayrog'i),
--     navbat/natija/o'chirish RPC lari. Mavjud bildirishnoma-yetkaz tikidan chaqiriladi (yangi workflow yo'q).
-- Asl smeta o'zgarmaydi; pul arifmetikasi o'zgarmaydi; faqat service_role. Applied: YO'Q (L0 qo'llaydi: avval acceptance, ROLLBACK).
-- versiya: t2_qator o'quvchisi faqat versiya_holat='faol' (smeta asosi, A toifa).

alter table public.t2_obyekt add column if not exists namuna boolean not null default false;
create unique index if not exists t2_obyekt_namuna_uq on public.t2_obyekt (kompaniya_id) where namuna and holat <> 'bekor';
comment on column public.t2_obyekt.namuna is 'Namuna (uydirma) obyekt: yangi foydalanuvchi smeta -> fakt -> F-2 ni ko''rishi uchun (t2_namuna_obyekt_yarat_v1). Faollik cheklistida haqiqiy obyekt hisoblanmaydi.';

alter table public.t2_foydalanuvchi add column if not exists faollik_eslatma boolean not null default true;
comment on column public.t2_foydalanuvchi.faollik_eslatma is 'false = faollashtirish eslatmalari (1 va 3-kun) yuborilmaydi (xatdagi «obunani bekor qilish» havolasi).';

create table if not exists public.t2_faollik_nudge (
  id bigint generated always as identity primary key,
  foydalanuvchi_id bigint not null references public.t2_foydalanuvchi(id) on delete cascade,
  kompaniya_id bigint not null references public.t2_kompaniya(id) on delete cascade,
  qadam text not null check (qadam in ('obyekt', 'smeta', 'f2', 'taklif')),
  kun smallint not null check (kun in (1, 3)),
  kanal text not null check (kanal in ('telegram', 'email')),
  holat text not null default 'navbat' check (holat in ('navbat', 'yuborildi', 'xato')),
  yaratildi timestamptz not null default now(),
  yuborildi_at timestamptz,
  unique (foydalanuvchi_id, qadam, kun)
);
alter table public.t2_faollik_nudge enable row level security;
revoke all on public.t2_faollik_nudge from public, anon, authenticated;

-- ═══ Checklist (ichki): haqiqiy ma'lumotdan. Namuna obyekt hisobga olinmaydi. ═══
create or replace function public._t2_faollik_qadamlar_v1(p_kompaniya_id bigint, p_foydalanuvchi_id bigint)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_ob boolean; v_sm boolean; v_tel boolean; v_f2 boolean; v_tk boolean; v_kei text;
begin
  v_ob := exists (select 1 from public.t2_obyekt o where o.kompaniya_id = p_kompaniya_id and o.holat <> 'bekor' and not o.namuna);
  v_sm := exists (select 1 from public.t2_qator q join public.t2_obyekt o on o.id = q.obyekt_id
                   where o.kompaniya_id = p_kompaniya_id and o.holat <> 'bekor' and not o.namuna and q.versiya_holat = 'faol');
  v_f2 := exists (select 1 from public.t2_akt a join public.t2_obyekt o on o.id = a.obyekt_id
                   where o.kompaniya_id = p_kompaniya_id and o.holat <> 'bekor' and not o.namuna and a.tur = 'f2' and a.holat <> 'bekor');
  v_tel := coalesce((select f.telefon_tasdiqlangan from public.t2_foydalanuvchi f where f.id = p_foydalanuvchi_id), false);
  v_tk := (select count(*) from public.t2_azolik z where z.kompaniya_id = p_kompaniya_id and z.holat = 'faol') > 1
       or exists (select 1 from public.t2_kompaniya_taklif t where t.kompaniya_id = p_kompaniya_id and t.holat in ('kutmoqda', 'qabul'));
  v_kei := case when not v_ob then 'obyekt' when not v_sm then 'smeta' when not v_f2 then 'f2' when not v_tk then 'taklif' end;
  return jsonb_build_object('obyekt', v_ob, 'smeta', v_sm, 'telefon', v_tel, 'f2', v_f2, 'taklif', v_tk,
    'keyingi', v_kei, 'tayyor', v_kei is null);
end $$;

-- ═══ Checklist (RPC): a'zo o'qiydi ═══
create or replace function public.t2_faollik_holat_v1(p_kompaniya_id bigint, p_actor_id bigint)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_q jsonb; v_n record;
begin
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  v_q := public._t2_faollik_qadamlar_v1(p_kompaniya_id, p_actor_id);
  select o.id, o.nom into v_n from public.t2_obyekt o where o.kompaniya_id = p_kompaniya_id and o.namuna and o.holat <> 'bekor' limit 1;
  return jsonb_build_object('ok', true) || v_q
    || jsonb_build_object('namuna_obyekt_id', v_n.id, 'namuna_nom', v_n.nom);
end $$;

-- ═══ Namuna obyekt yaratish ═══
create or replace function public.t2_namuna_obyekt_yarat_v1(p_kompaniya_id bigint, p_actor_id bigint, p_operation_id uuid)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_prev jsonb; v_rol text; v_bor bigint; v_nom text := 'Namuna obyekt'; v_res jsonb; v_ob bigint; v_akt bigint; v_fakt jsonb;
  v_rows jsonb; v_qat jsonb; v_f2 jsonb; v_fk jsonb; v_oy date := date_trunc('month', current_date)::date;
begin
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_REQUIRED'); end if;
  select natija into v_prev from public.t2_onboarding_command_log where operation_id = p_operation_id;
  if found then return v_prev || jsonb_build_object('takror', true); end if;
  -- Kompaniya 17 (prod, haqiqiy mijoz) hech qachon tegilmaydi.
  if p_kompaniya_id is null or p_kompaniya_id = 17 then return jsonb_build_object('ok', false, 'code', 'KOMPANIYA_YOPIQ'); end if;
  v_rol := public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  if v_rol not in ('admin', 'superadmin', 'boss', 'director', 'pto') then raise exception 'WRITE_ROLE_REQUIRED' using errcode = '42501'; end if;
  perform pg_advisory_xact_lock(hashtextextended('t2_namuna_obyekt:' || p_kompaniya_id, 0));
  -- Kompaniyaga BITTA faol namuna: bor bo'lsa - o'sha (token ham, qator ham ikkinchi marta yaratilmaydi).
  select id into v_bor from public.t2_obyekt where kompaniya_id = p_kompaniya_id and namuna and holat <> 'bekor' limit 1;
  if v_bor is not null then
    return jsonb_build_object('ok', true, 'takror', true, 'obyekt_id', v_bor,
      'akt_id', (select a.id from public.t2_akt a where a.obyekt_id = v_bor and a.tur = 'f2' and a.holat <> 'bekor' order by a.id limit 1));
  end if;
  if exists (select 1 from public.t2_obyekt where kompaniya_id = p_kompaniya_id and nom = v_nom and holat <> 'bekor') then
    v_nom := 'Namuna obyekt ' || to_char(now(), 'YYMMDDHH24MISS');
  end if;

  begin
    v_res := public.t2_obyekt_yarat_v1(p_kompaniya_id, p_actor_id, null, v_nom, md5(p_operation_id::text || ':obyekt')::uuid);
    if coalesce((v_res ->> 'ok')::boolean, false) is not true then raise exception 'NAMUNA_OBYEKT:%', coalesce(v_res ->> 'code', '?'); end if;
    v_ob := (v_res ->> 'obyekt_id')::bigint;
    update public.t2_obyekt set namuna = true, izoh = 'Namuna (uydirma) ma''lumot - tizimni sinash uchun. Istalgan vaqt o''chirishingiz mumkin.' where id = v_ob;

    -- 2 bo'lim x 9 ish. Narx/hajm butun yoki 1 xonali o'nli son: summa = hajm x narx AYNAN (yaxlitlashsiz). Asl smeta formulasi o'zgarmaydi.
    v_rows := '[
      {"local_id":"s1","tur":"rz","kod":"1","nom":"ЗЕМЛЯНЫЕ И ФУНДАМЕНТНЫЕ РАБОТЫ"},
      {"local_id":"b1","parent_local_id":"s1","tur":"bl","kod":"1.1","nom":"Разработка грунта экскаватором","birlik":"м3","hajm":320,"narx":18500,"summa":5920000},
      {"local_id":"b2","parent_local_id":"s1","tur":"bl","kod":"1.2","nom":"Планировка площадей","birlik":"м2","hajm":480,"narx":4200,"summa":2016000},
      {"local_id":"b3","parent_local_id":"s1","tur":"bl","kod":"1.3","nom":"Уплотнение грунта щебнем","birlik":"м3","hajm":45,"narx":215000,"summa":9675000},
      {"local_id":"b4","parent_local_id":"s1","tur":"bl","kod":"1.4","nom":"Устройство песчаной подготовки","birlik":"м3","hajm":38,"narx":142000,"summa":5396000},
      {"local_id":"b5","parent_local_id":"s1","tur":"bl","kod":"1.5","nom":"Бетонная подготовка В7.5","birlik":"м3","hajm":22,"narx":780000,"summa":17160000},
      {"local_id":"b6","parent_local_id":"s1","tur":"bl","kod":"1.6","nom":"Армирование фундаментов","birlik":"т","hajm":3.5,"narx":9200000,"summa":32200000},
      {"local_id":"b7","parent_local_id":"s1","tur":"bl","kod":"1.7","nom":"Бетон фундаментов В15","birlik":"м3","hajm":64,"narx":920000,"summa":58880000},
      {"local_id":"b8","parent_local_id":"s1","tur":"bl","kod":"1.8","nom":"Гидроизоляция обмазочная","birlik":"м2","hajm":210,"narx":38500,"summa":8085000},
      {"local_id":"b9","parent_local_id":"s1","tur":"bl","kod":"1.9","nom":"Обратная засыпка пазух","birlik":"м3","hajm":150,"narx":26500,"summa":3975000},
      {"local_id":"s2","tur":"rz","kod":"2","nom":"СТЕНЫ И КРОВЛЯ"},
      {"local_id":"b10","parent_local_id":"s2","tur":"bl","kod":"2.1","nom":"Кладка наружных стен из кирпича","birlik":"м3","hajm":85,"narx":1480000,"summa":125800000},
      {"local_id":"b11","parent_local_id":"s2","tur":"bl","kod":"2.2","nom":"Кладка перегородок","birlik":"м2","hajm":260,"narx":118000,"summa":30680000},
      {"local_id":"b12","parent_local_id":"s2","tur":"bl","kod":"2.3","nom":"Устройство перемычек","birlik":"шт","hajm":42,"narx":175000,"summa":7350000},
      {"local_id":"b13","parent_local_id":"s2","tur":"bl","kod":"2.4","nom":"Монтаж плит перекрытия","birlik":"шт","hajm":30,"narx":960000,"summa":28800000},
      {"local_id":"b14","parent_local_id":"s2","tur":"bl","kod":"2.5","nom":"Устройство стяжки","birlik":"м2","hajm":410,"narx":64000,"summa":26240000},
      {"local_id":"b15","parent_local_id":"s2","tur":"bl","kod":"2.6","nom":"Устройство кровли из профнастила","birlik":"м2","hajm":360,"narx":142000,"summa":51120000},
      {"local_id":"b16","parent_local_id":"s2","tur":"bl","kod":"2.7","nom":"Монтаж водосточной системы","birlik":"м","hajm":96,"narx":87000,"summa":8352000},
      {"local_id":"b17","parent_local_id":"s2","tur":"bl","kod":"2.8","nom":"Штукатурка стен","birlik":"м2","hajm":920,"narx":52000,"summa":47840000},
      {"local_id":"b18","parent_local_id":"s2","tur":"bl","kod":"2.9","nom":"Окраска фасада","birlik":"м2","hajm":540,"narx":41000,"summa":22140000}
    ]'::jsonb;
    v_res := public.t2_smeta_import_bulk_v1(p_kompaniya_id, p_actor_id, v_ob, md5(p_operation_id::text || ':smeta')::uuid, null, v_rows);
    if coalesce((v_res ->> 'ok')::boolean, false) is not true then raise exception 'NAMUNA_SMETA:%', coalesce(v_res ->> 'code', '?'); end if;

    -- FAKT: birinchi 8 ish (bajarilgan hajm; 7-ish qisman). Keyin F-2 qoralama AYNAN shu fakt hajmi bilan (F-2 faktdan oshmaydi).
    select jsonb_agg(jsonb_build_object('qator_id', q.id, 'hajm', f.h) order by q.tartib) into v_fk
      from public.t2_qator q
      join (values ('1.1', 320::numeric), ('1.2', 480), ('1.3', 45), ('1.4', 38), ('1.5', 22), ('1.6', 3.5), ('1.7', 40), ('1.8', 120)) f(kod, h) on f.kod = q.kod
     where q.obyekt_id = v_ob and q.tur = 'bl' and q.versiya_holat = 'faol';
    if v_fk is null or jsonb_array_length(v_fk) <> 8 then raise exception 'NAMUNA_QATOR_TOPILMADI'; end if;
    v_fakt := public.t2_fakt_yoz_v2(v_ob, current_date, v_fk, p_actor_id, md5(p_operation_id::text || ':fakt')::uuid, 'Namuna fakt', null, null);
    if coalesce((v_fakt ->> 'ok')::boolean, false) is not true then raise exception 'NAMUNA_FAKT:%', coalesce(v_fakt ->> 'code', v_fakt ->> 'sabab', '?'); end if;

    v_f2 := public.t2_akt_yarat(v_ob, 'f2', v_oy, v_fk, 'NAMUNA-1', md5(p_operation_id::text || ':f2')::uuid, 'frontend', 'actor:' || p_actor_id, false);
    if coalesce((v_f2 ->> 'ok')::boolean, false) is not true then raise exception 'NAMUNA_F2:%', coalesce(v_f2 ->> 'sabab', '?'); end if;
    v_akt := (v_f2 ->> 'akt_id')::bigint;
  exception when others then
    return jsonb_build_object('ok', false, 'code', 'NAMUNA_XATO', 'xato', left(sqlerrm, 200));
  end;

  perform public.t2_audit_yoz(p_kompaniya_id, 'namuna_obyekt_yarat', 'obyekt', v_ob, format('obyekt=%s; akt=%s; actor_id=%s', v_ob, v_akt, p_actor_id), 'actor:' || p_actor_id, null);
  v_prev := jsonb_build_object('ok', true, 'takror', false, 'obyekt_id', v_ob, 'akt_id', v_akt, 'nom', v_nom, 'qator_soni', 20, 'token', 0);
  insert into public.t2_onboarding_command_log (operation_id, actor_id, command, natija) values (p_operation_id, p_actor_id, 'namuna_obyekt_yarat', v_prev);
  return v_prev;
end $$;

-- ═══ Namuna obyektni o'chirish (korzinka; tasdiqlangan akt yo'q, faqat namuna) ═══
create or replace function public.t2_namuna_obyekt_ochir_v1(p_kompaniya_id bigint, p_actor_id bigint, p_obyekt_id bigint, p_operation_id uuid)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_prev jsonb; v_rol text; v_a record;
begin
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_REQUIRED'); end if;
  select natija into v_prev from public.t2_onboarding_command_log where operation_id = p_operation_id;
  if found then return v_prev || jsonb_build_object('takror', true); end if;
  if p_kompaniya_id is null or p_kompaniya_id = 17 then return jsonb_build_object('ok', false, 'code', 'KOMPANIYA_YOPIQ'); end if;
  v_rol := public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  if v_rol not in ('admin', 'superadmin', 'boss', 'director', 'pto') then raise exception 'WRITE_ROLE_REQUIRED' using errcode = '42501'; end if;
  -- FAQAT namuna belgili o'z kompaniyasi obyekti; haqiqiy obyekt bu yo'l bilan o'chirilmaydi.
  if not exists (select 1 from public.t2_obyekt where id = p_obyekt_id and kompaniya_id = p_kompaniya_id and namuna and holat <> 'bekor') then
    return jsonb_build_object('ok', false, 'code', 'NAMUNA_TOPILMADI');
  end if;
  if exists (select 1 from public.t2_akt where obyekt_id = p_obyekt_id and holat = 'tasdiqlangan') then
    return jsonb_build_object('ok', false, 'code', 'NAMUNA_TASDIQLANGAN', 'xato', 'Namunada tasdiqlangan hujjat bor - uni bekor qilish orqali o''zgartiring.');
  end if;
  for v_a in select id from public.t2_akt where obyekt_id = p_obyekt_id and holat <> 'bekor' order by id loop
    perform public.t2_akt_bekor(v_a.id, 'namuna o''chirildi', null, 'actor:' || p_actor_id);
  end loop;
  update public.t2_obyekt set holat = 'bekor' where id = p_obyekt_id;
  perform public.t2_audit_yoz(p_kompaniya_id, 'namuna_obyekt_ochir', 'obyekt', p_obyekt_id, format('actor_id=%s', p_actor_id), 'actor:' || p_actor_id, null);
  v_prev := jsonb_build_object('ok', true, 'obyekt_id', p_obyekt_id);
  insert into public.t2_onboarding_command_log (operation_id, actor_id, command, natija) values (p_operation_id, p_actor_id, 'namuna_obyekt_ochir', v_prev);
  return v_prev;
end $$;

-- ═══ Eslatma navbati: 1 va 3-kun, keyingi qadam bajarilmagan bo'lsa; marker DARHOL yoziladi (ikki marta ketmaydi) ═══
create or replace function public.t2_faollik_nudge_navbat_v1(p_limit int default 25)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare c record; v_q jsonb; v_kun smallint; v_kanal text; v_id bigint; v_out jsonb := '[]'::jsonb;
begin
  for c in
    select f.id uid, f.email, f.til, f.yaratildi, a.kompaniya_id, tg.chat_id, tg.til tg_til
      from public.t2_foydalanuvchi f
      join lateral (select z.kompaniya_id from public.t2_azolik z where z.foydalanuvchi_id = f.id and z.rol = 'boss' and z.holat = 'faol' and z.kompaniya_id <> 17 order by z.id limit 1) a on true
      left join public.t2_telegram_ulanish tg on tg.foydalanuvchi_id = f.id and tg.holat = 'faol'
     where f.holat = 'faol' and f.faollik_eslatma and f.yaratildi <= now() - interval '1 day' and f.yaratildi > now() - interval '7 days'
     order by f.id
  loop
    exit when jsonb_array_length(v_out) >= greatest(1, least(coalesce(p_limit, 25), 100));
    v_kanal := case when c.chat_id is not null then 'telegram'
                    when coalesce(btrim(c.email), '') <> '' and exists (select 1 from public.t2_foydalanuvchi x where x.id = c.uid and x.email_tasdiqlandi_at is not null) then 'email' end;
    continue when v_kanal is null;
    v_q := public._t2_faollik_qadamlar_v1(c.kompaniya_id, c.uid);
    continue when v_q ->> 'keyingi' is null;
    v_kun := case when c.yaratildi <= now() - interval '3 days' then 3 else 1 end;
    insert into public.t2_faollik_nudge (foydalanuvchi_id, kompaniya_id, qadam, kun, kanal)
      values (c.uid, c.kompaniya_id, v_q ->> 'keyingi', v_kun, v_kanal)
      on conflict (foydalanuvchi_id, qadam, kun) do nothing returning id into v_id;
    if v_id is not null then
      v_out := v_out || jsonb_build_object('id', v_id, 'foydalanuvchi_id', c.uid, 'kompaniya_id', c.kompaniya_id, 'qadam', v_q ->> 'keyingi', 'kun', v_kun,
        'kanal', v_kanal, 'chat_id', c.chat_id, 'email', case when v_kanal = 'email' then c.email end, 'til', coalesce(c.tg_til, c.til, 'uz'));
    end if;
    v_id := null;
  end loop;
  return jsonb_build_object('ok', true, 'qatorlar', v_out);
end $$;

create or replace function public.t2_faollik_nudge_natija_v1(p_natijalar jsonb)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_n int;
begin
  if p_natijalar is null or jsonb_typeof(p_natijalar) <> 'array' then return jsonb_build_object('ok', false, 'code', 'NATIJA_NOTOGRI'); end if;
  update public.t2_faollik_nudge n set holat = case when x.holat = 'yuborildi' then 'yuborildi' else 'xato' end,
         yuborildi_at = case when x.holat = 'yuborildi' then now() end
    from (select (e ->> 'id')::bigint id, e ->> 'holat' holat from jsonb_array_elements(p_natijalar) e) x
   where n.id = x.id and n.holat = 'navbat';
  get diagnostics v_n = row_count;
  return jsonb_build_object('ok', true, 'yangilandi', v_n);
end $$;

-- Eslatmani o'chirish (xatdagi havola; imzo Function da tekshiriladi). Idempotent.
create or replace function public.t2_faollik_nudge_ochir_v1(p_foydalanuvchi_id bigint)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
begin
  update public.t2_foydalanuvchi set faollik_eslatma = false where id = p_foydalanuvchi_id and faollik_eslatma;
  return jsonb_build_object('ok', true);
end $$;

revoke all on function public._t2_faollik_qadamlar_v1(bigint, bigint), public.t2_faollik_holat_v1(bigint, bigint),
  public.t2_namuna_obyekt_yarat_v1(bigint, bigint, uuid), public.t2_namuna_obyekt_ochir_v1(bigint, bigint, bigint, uuid),
  public.t2_faollik_nudge_navbat_v1(int), public.t2_faollik_nudge_natija_v1(jsonb), public.t2_faollik_nudge_ochir_v1(bigint)
  from public, anon, authenticated;
grant execute on function public._t2_faollik_qadamlar_v1(bigint, bigint), public.t2_faollik_holat_v1(bigint, bigint),
  public.t2_namuna_obyekt_yarat_v1(bigint, bigint, uuid), public.t2_namuna_obyekt_ochir_v1(bigint, bigint, bigint, uuid),
  public.t2_faollik_nudge_navbat_v1(int), public.t2_faollik_nudge_natija_v1(jsonb), public.t2_faollik_nudge_ochir_v1(bigint)
  to service_role;
