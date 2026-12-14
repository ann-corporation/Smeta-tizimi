-- T2-F6-BOTLAR-001 2-bosqich: bot FAKTLARI (SQL, LLMsiz) + fon navbati. Hammasi kuniga bir marta, fon ishida; xabar kelganda hisob YO'Q (§7).
--  * kutilmoqda  — mavjud t2_kutilmoqda_v1 (indeksli, har kompaniya <= 700 qator) dan foydalanuvchi bo'yicha jamlama; qayta hisoblanmaydi.
--  * f2_tayyor   — fakt aktida bor, lekin F-2 aktiga kirmagan qatorlar (obyekt bo'yicha); KOMPANIYA bo'yicha kuniga bir marta t2_bot_kesh ga.
--  * ombor       — qoldig'i MINUS pozitsiyalar (t2_sklad_ombor_qoldiq_v1: chiqim > kirim); kompaniya bo'yicha kuniga bir marta kesh.
-- "versiya: tarix" — F-2/fakt akt qatorlari (B toifa, t2_akt_qator orqali); t2_qator o'qilmaydi.
-- Hech qaysi funksiya pul/hujjatga yozmaydi; yozuv faqat t2_bot_* jadvallariga (IS DISTINCT / on conflict do nothing).

create or replace function public._t2_bot_kutilmoqda_v1(p_user bigint) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare a record; r jsonb; v_q jsonb := '[]'::jsonb; v_kid bigint; v_soni integer; v_kech integer; v_tur text; v_ob text; v_matn text; v_imzo text; v_band jsonb; v_it text; v_kor integer;
begin
  for a in select distinct x.kompaniya_id from public.t2_azolik x where x.foydalanuvchi_id = p_user and x.holat = 'faol' order by 1 limit 15 loop
    begin
      r := public.t2_kutilmoqda_v1(a.kompaniya_id, p_user, 100, 0, null);
      if coalesce((r ->> 'ok')::boolean, false) and jsonb_array_length(coalesce(r -> 'qatorlar', '[]'::jsonb)) > 0 then
        v_q := v_q || (select jsonb_agg(e || jsonb_build_object('kid', a.kompaniya_id)) from jsonb_array_elements(r -> 'qatorlar') e);
        v_kid := coalesce(v_kid, a.kompaniya_id);
      end if;
    exception when others then null;   -- ruxsatsiz/xato kompaniya jim o'tkaziladi
    end;
  end loop;
  select count(*), count(*) filter (where coalesce((e ->> 'kechikkan')::boolean, false)) into v_soni, v_kech from jsonb_array_elements(v_q) e;
  if v_soni = 0 then return jsonb_build_object('soni', 0); end if;
  select string_agg(t.tur || ' ' || t.n, ' · ' order by t.n desc, t.tur) into v_tur
    from (select e ->> 'tur' as tur, count(*) as n from jsonb_array_elements(v_q) e group by 1) t;
  select string_agg('• ' || z.nom || ' — ' || z.n, E'\n' order by z.n desc, z.oid nulls last), coalesce(jsonb_agg(jsonb_build_object('obyekt_id', z.oid, 'nom', z.nom, 'soni', z.n) order by z.n desc, z.oid nulls last), '[]'::jsonb)
    into v_ob, v_band
    from (select y.oid, coalesce(left(o.nom, 60), 'Obyektsiz') as nom, y.n
            from (select nullif(e ->> 'obyekt_id', '')::bigint as oid, count(*) as n from jsonb_array_elements(v_q) e group by 1) y
            left join public.t2_obyekt o on o.id = y.oid
           order by y.n desc, y.oid nulls last limit 5) z;
  -- Karta o'zi yetarli bo'lishi kerak: har element uchun obyekt, tur, sarlavha, muddat (yoki necha kun kechikkan); eng shoshilinchlari birinchi, qolgani «+K ta yana».
  select string_agg(format('• %s — %s: %s%s', t.onom, t.tur, t.sar, t.kun), E'\n' order by t.kech desc, t.muddat nulls last, t.tur, t.sar),
         count(*) filter (where t.r <= 8)
    into v_it, v_kor
    from (select coalesce(left(o.nom, 40), 'Obyektsiz') as onom, e ->> 'tur' as tur, left(coalesce(nullif(btrim(e ->> 'sarlavha'), ''), '(sarlavhasiz)'), 80) as sar,
                 coalesce((e ->> 'kechikkan')::boolean, false) as kech, nullif(e ->> 'muddat', '')::date as muddat,
                 case when nullif(e ->> 'muddat', '') is null then ''
                      when (e ->> 'muddat')::date < current_date then format(' (muddat %s, %s kun kechikdi)', to_char((e ->> 'muddat')::date, 'DD.MM'), current_date - (e ->> 'muddat')::date)
                      else format(' (muddat %s)', to_char((e ->> 'muddat')::date, 'DD.MM')) end as kun,
                 row_number() over (order by coalesce((e ->> 'kechikkan')::boolean, false) desc, nullif(e ->> 'muddat', '')::date nulls last, e ->> 'tur', e ->> 'sarlavha') as r
            from jsonb_array_elements(v_q) e
            left join public.t2_obyekt o on o.id = nullif(e ->> 'obyekt_id', '')::bigint) t
   where t.r <= 8;
  select md5(string_agg((e ->> 'manba_jadval') || ':' || (e ->> 'manba_id'), ',' order by (e ->> 'manba_jadval'), (e ->> 'manba_id')::bigint)) into v_imzo from jsonb_array_elements(v_q) e;
  v_matn := format('Sizdan kutilmoqda: %s ta%s', v_soni, case when v_kech > 0 then format(' (muddati o''tgan: %s)', v_kech) else '' end) || E'\n' || v_tur || E'\n\n' || coalesce(v_it, '')
            || case when v_soni > coalesce(v_kor, 0) then format(E'\n+%s ta yana (Bosh sahifa -> Sizdan kutilmoqda)', v_soni - coalesce(v_kor, 0)) else '' end
            || E'\n\nObyektlar:\n' || coalesce(v_ob, '');
  return jsonb_build_object('soni', v_soni, 'sarlavha', format('Kutilmoqda: %s ta', v_soni), 'matn', v_matn, 'bandlar', v_band, 'imzo', v_imzo, 'kompaniya_id', v_kid, 'yol', '/q/bosh');
end $$;

-- Kompaniya bo'yicha kunlik kesh (f2_tayyor): kuniga BIR marta hisoblanadi.
create or replace function public._t2_bot_f2_kesh_v1(p_kid bigint) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_p jsonb; v_kun date := (now() at time zone 'utc')::date;
begin
  select k.payload into v_p from public.t2_bot_kesh k where k.kompaniya_id = p_kid and k.bot_kod = 'f2_tayyor' and k.sana = v_kun;
  if found then return v_p; end if;
  with f as (
    select a.obyekt_id, aq.qator_id from public.t2_akt a join public.t2_akt_qator aq on aq.akt_id = a.id
     where a.kompaniya_id = p_kid and a.tur = 'fakt' and a.holat <> 'bekor' and coalesce(aq.hajm, 0) > 0 group by 1, 2),
  g as (
    select a.obyekt_id, aq.qator_id from public.t2_akt a join public.t2_akt_qator aq on aq.akt_id = a.id
     where a.kompaniya_id = p_kid and a.tur = 'f2' and a.holat <> 'bekor' group by 1, 2),
  x as (
    select f.obyekt_id, count(*) as fakt, count(*) filter (where g.qator_id is null) as f2siz
      from f left join g on g.obyekt_id = f.obyekt_id and g.qator_id = f.qator_id group by 1)
  select jsonb_build_object('obyektlar', coalesce(jsonb_agg(jsonb_build_object('id', x.obyekt_id, 'nom', left(o.nom, 60), 'fakt', x.fakt, 'f2siz', x.f2siz) order by x.f2siz desc, x.obyekt_id), '[]'::jsonb))
    into v_p
    from x join public.t2_obyekt o on o.id = x.obyekt_id and o.holat = 'faol' and o.tur = 'obyekt' and o.nom !~* '^\s*sinov'
   where x.f2siz > 0;
  insert into public.t2_bot_kesh (kompaniya_id, bot_kod, sana, payload) values (p_kid, 'f2_tayyor', v_kun, v_p)
  on conflict (kompaniya_id, bot_kod) do update set sana = excluded.sana, payload = excluded.payload, hisoblandi = now()
    where t2_bot_kesh.sana is distinct from excluded.sana;
  return v_p;
end $$;

create or replace function public._t2_bot_ombor_kesh_v1(p_kid bigint) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_p jsonb; v_kun date := (now() at time zone 'utc')::date;
begin
  select k.payload into v_p from public.t2_bot_kesh k where k.kompaniya_id = p_kid and k.bot_kod = 'ombor' and k.sana = v_kun;
  if found then return v_p; end if;
  select jsonb_build_object('soni', count(*),
           'pozitsiyalar', coalesce(jsonb_agg(jsonb_build_object('sklad', left(z.sklad_nomi, 40), 'nom', left(z.material_nomi, 60), 'birlik', z.birligi, 'qoldiq', z.qoldiq) order by z.qoldiq, z.material_nomi) filter (where z.rn <= 5), '[]'::jsonb))
    into v_p
    from (select q.sklad_nomi, q.material_nomi, q.birligi, q.qoldiq, row_number() over (order by q.qoldiq, q.material_nomi) as rn
            from public.t2_sklad_ombor_qoldiq_v1 q where q.kompaniya_id = p_kid and q.qoldiq < 0) z;
  insert into public.t2_bot_kesh (kompaniya_id, bot_kod, sana, payload) values (p_kid, 'ombor', v_kun, v_p)
  on conflict (kompaniya_id, bot_kod) do update set sana = excluded.sana, payload = excluded.payload, hisoblandi = now()
    where t2_bot_kesh.sana is distinct from excluded.sana;
  return v_p;
end $$;

-- Foydalanuvchining ruxsat etilgan kompaniyalari bo'yicha jamlama kartalar.
create or replace function public._t2_bot_f2_v1(p_user bigint) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare a record; p jsonb; v_ob jsonb := '[]'::jsonb; v_kid bigint; v_n integer; v_jami bigint; v_matn text; v_imzo text; v_band jsonb; v_it text; v_kor integer;
begin
  for a in select distinct x.kompaniya_id from public.t2_azolik x
            where x.foydalanuvchi_id = p_user and x.holat = 'faol' and x.rol in ('superadmin', 'admin', 'boss', 'rahbar', 'director', 'pto', 'prorab') order by 1 limit 15 loop
    p := public._t2_bot_f2_kesh_v1(a.kompaniya_id);
    if jsonb_array_length(coalesce(p -> 'obyektlar', '[]'::jsonb)) > 0 then
      v_ob := v_ob || (p -> 'obyektlar'); v_kid := coalesce(v_kid, a.kompaniya_id);
    end if;
  end loop;
  select count(*), coalesce(sum((e ->> 'f2siz')::bigint), 0) into v_n, v_jami from jsonb_array_elements(v_ob) e;
  if v_n = 0 then return jsonb_build_object('soni', 0); end if;
  select coalesce(jsonb_agg(t order by (t ->> 'f2siz')::bigint desc, (t ->> 'id')::bigint), '[]'::jsonb) into v_band
    from (select e as t from jsonb_array_elements(v_ob) e order by (e ->> 'f2siz')::bigint desc, (e ->> 'id')::bigint limit 5) s;
  select string_agg('• ' || (e ->> 'nom') || ' — ' || (e ->> 'f2siz') || ' / ' || (e ->> 'fakt') || ' qator', E'\n' order by (e ->> 'f2siz')::bigint desc, (e ->> 'id')::bigint)
    into v_matn from jsonb_array_elements(v_band) e;
  -- imzo: obyektlar to'plami + 25 lik chelak (kundalik kichik o'zgarishda qayta yubormaslik)
  select md5(string_agg((e ->> 'id') || ':' || floor((e ->> 'f2siz')::numeric / 25)::text, ',' order by (e ->> 'id')::bigint)) into v_imzo from jsonb_array_elements(v_ob) e;
  return jsonb_build_object('soni', v_n, 'sarlavha', format('F-2 tayyorlik: %s ta obyekt', v_n),
    'matn', format('F-2 aktiga kirmagan bajarilgan ish: %s ta obyektda, jami %s qator (F-2 / fakt).', v_n, v_jami) || E'\n' || coalesce(v_matn, ''),
    'bandlar', v_band, 'imzo', v_imzo, 'kompaniya_id', v_kid, 'yol', '/q/bosh');
end $$;

create or replace function public._t2_bot_ombor_v1(p_user bigint) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare a record; p jsonb; v_poz jsonb := '[]'::jsonb; v_kid bigint; v_n integer := 0; v_matn text; v_imzo text; v_band jsonb; v_it text; v_kor integer;
begin
  for a in select distinct x.kompaniya_id from public.t2_azolik x
            where x.foydalanuvchi_id = p_user and x.holat = 'faol' and x.rol in ('superadmin', 'admin', 'boss', 'rahbar', 'director', 'bugalter', 'pto', 'prorab', 'ombor', 'omborchi') order by 1 limit 15 loop
    p := public._t2_bot_ombor_kesh_v1(a.kompaniya_id);
    if coalesce((p ->> 'soni')::integer, 0) > 0 then
      v_n := v_n + (p ->> 'soni')::integer; v_poz := v_poz || (p -> 'pozitsiyalar'); v_kid := coalesce(v_kid, a.kompaniya_id);
    end if;
  end loop;
  if v_n = 0 then return jsonb_build_object('soni', 0); end if;
  select coalesce(jsonb_agg(t order by (t ->> 'qoldiq')::numeric, t ->> 'nom'), '[]'::jsonb) into v_band
    from (select e as t from jsonb_array_elements(v_poz) e order by (e ->> 'qoldiq')::numeric, e ->> 'nom' limit 5) s;
  select string_agg('• ' || (e ->> 'sklad') || ': ' || (e ->> 'nom') || ' — ' || (e ->> 'qoldiq') || ' ' || coalesce(e ->> 'birlik', ''), E'\n' order by (e ->> 'qoldiq')::numeric, e ->> 'nom')
    into v_matn from jsonb_array_elements(v_band) e;
  select md5(string_agg((e ->> 'sklad') || ':' || (e ->> 'nom'), ',' order by (e ->> 'sklad'), (e ->> 'nom'))) into v_imzo from jsonb_array_elements(v_poz) e;
  return jsonb_build_object('soni', v_n, 'sarlavha', format('Ombor: %s pozitsiyada qoldiq minus', v_n),
    'matn', format('Ombor qoldig''i MINUSga tushgan pozitsiyalar: %s ta (chiqim kirimdan oshgan — prixod yoki M-29 ni tekshiring).', v_n) || E'\n' || coalesce(v_matn, ''),
    'bandlar', v_band, 'imzo', v_imzo, 'kompaniya_id', v_kid, 'yol', '/q/bosh');
end $$;

-- Fon ishi navbati: bugun hisoblanmagan (soat o'tgan) yoki yetkazilmagan kartasi bor yoqilgan sozlamalar. 1-sahifada: 45 kundan eski kartalar o'chadi va
-- 30 kunda >= 5 karta chiqib birortasi ham qabul qilinmagan bot shu foydalanuvchi uchun O'ZI O'CHADI (yashash qoidasi, Fable 4.5).
create or replace function public.t2_bot_navbat_v1(p_limit integer default 4, p_keyin_id bigint default 0) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_lim integer := least(greatest(coalesce(p_limit, 4), 1), 20); v_kun date := (now() at time zone 'utc')::date; v_soat integer := extract(hour from (now() at time zone 'utc'))::integer;
        v_items jsonb; v_ochdi integer := 0; v_ochirildi integer := 0; v_keyingi bigint;
begin
  if coalesce(p_keyin_id, 0) = 0 then
    update public.t2_bot_sozlama s set yoqilgan = false, yangilandi = now()
     where s.yoqilgan and (select count(*) from public.t2_bot_xabar x where x.foydalanuvchi_id = s.foydalanuvchi_id and x.bot_kod = s.bot_kod and x.yaratildi >= now() - interval '30 days') >= 5
       and not exists (select 1 from public.t2_bot_xabar x where x.foydalanuvchi_id = s.foydalanuvchi_id and x.bot_kod = s.bot_kod and x.yaratildi >= now() - interval '30 days' and x.holat in ('ochildi', 'bajarildi'));
    get diagnostics v_ochdi = row_count;
    delete from public.t2_bot_xabar where yaratildi < now() - interval '45 days';
    get diagnostics v_ochirildi = row_count;
  end if;
  select coalesce(jsonb_agg(jsonb_build_object('id', z.id, 'foydalanuvchi_id', z.foydalanuvchi_id, 'bot_kod', z.bot_kod) order by z.id), '[]'::jsonb) into v_items
    from (select s.id, s.foydalanuvchi_id, s.bot_kod from public.t2_bot_sozlama s
           where s.id > coalesce(p_keyin_id, 0) and s.yoqilgan
             and ((s.oxirgi_hisob is distinct from v_kun and v_soat >= s.soat)
                  or exists (select 1 from public.t2_bot_xabar x where x.foydalanuvchi_id = s.foydalanuvchi_id and x.bot_kod = s.bot_kod and x.yaratildi > now() - interval '2 days'
                                and (not x.suhbat_yuborildi or (x.tg_kerak and not x.tg_yuborildi))))
           order by s.id limit v_lim) z;
  if jsonb_array_length(v_items) = v_lim then
    v_keyingi := (v_items -> (v_lim - 1) ->> 'id')::bigint;
    if not exists (select 1 from public.t2_bot_sozlama s where s.id > v_keyingi and s.yoqilgan
                    and ((s.oxirgi_hisob is distinct from v_kun and v_soat >= s.soat)
                         or exists (select 1 from public.t2_bot_xabar x where x.foydalanuvchi_id = s.foydalanuvchi_id and x.bot_kod = s.bot_kod and x.yaratildi > now() - interval '2 days'
                                       and (not x.suhbat_yuborildi or (x.tg_kerak and not x.tg_yuborildi))))) then v_keyingi := null; end if;
  end if;
  return jsonb_build_object('ok', true, 'royxat', v_items, 'keyingi', v_keyingi, 'ozi_ochdi', v_ochdi, 'ochirildi', v_ochirildi);
end $$;

-- Bitta (foydalanuvchi, bot) uchun ish: kerak bo'lsa bugungi hisob -> yetkazilmagan karta (suhbat va/yoki Telegram). Natija: yetkazish ma'lumoti.
create or replace function public.t2_bot_ish_v1(p_user bigint, p_bot text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare s public.t2_bot_sozlama%rowtype; f jsonb; v_kun date := (now() at time zone 'utc')::date; v_old text; v_xid bigint; x public.t2_bot_xabar%rowtype; v_tg jsonb := jsonb_build_object('yuborish', false); u public.t2_telegram_ulanish%rowtype; b public.t2_bot%rowtype;
begin
  select * into s from public.t2_bot_sozlama where foydalanuvchi_id = p_user and bot_kod = p_bot and yoqilgan;
  if not found then return jsonb_build_object('ok', true, 'xabar', null, 'sabab', 'OCHIQ'); end if;
  select * into b from public.t2_bot where kod = p_bot and faol;
  if not found then return jsonb_build_object('ok', true, 'xabar', null, 'sabab', 'BOT_YOQ'); end if;
  if not public._t2_bot_ruxsat_v1(p_user, p_bot) then
    update public.t2_bot_sozlama set yoqilgan = false, yangilandi = now() where id = s.id;
    return jsonb_build_object('ok', true, 'xabar', null, 'sabab', 'RUXSAT_YOQ');
  end if;
  if s.oxirgi_hisob is distinct from v_kun and extract(hour from (now() at time zone 'utc')) >= s.soat then
    update public.t2_bot_sozlama set oxirgi_hisob = v_kun where id = s.id;
    f := case p_bot when 'kutilmoqda' then public._t2_bot_kutilmoqda_v1(p_user) when 'f2_tayyor' then public._t2_bot_f2_v1(p_user) when 'ombor' then public._t2_bot_ombor_v1(p_user) else '{"soni":0}'::jsonb end;
    if coalesce((f ->> 'soni')::integer, 0) > 0 then
      select imzo into v_old from public.t2_bot_xabar where foydalanuvchi_id = p_user and bot_kod = p_bot and yaratildi > now() - interval '7 days' order by id desc limit 1;
      if v_old is distinct from (f ->> 'imzo') then
        insert into public.t2_bot_xabar (foydalanuvchi_id, kompaniya_id, bot_kod, sana, sarlavha, matn, bandlar, soni, imzo, tg_kerak)
        values (p_user, nullif(f ->> 'kompaniya_id', '')::bigint, p_bot, v_kun, left(f ->> 'sarlavha', 200), left(f ->> 'matn', 3400), coalesce(f -> 'bandlar', '[]'::jsonb), (f ->> 'soni')::integer, f ->> 'imzo',
                s.telegram and exists (select 1 from public.t2_telegram_ulanish tu where tu.foydalanuvchi_id = p_user and tu.holat = 'faol'))
        on conflict (foydalanuvchi_id, bot_kod, sana) do nothing;
      end if;
    end if;
  end if;
  select * into x from public.t2_bot_xabar
   where foydalanuvchi_id = p_user and bot_kod = p_bot and yaratildi > now() - interval '2 days' and (not suhbat_yuborildi or (tg_kerak and not tg_yuborildi)) order by id desc limit 1;
  if not found then return jsonb_build_object('ok', true, 'xabar', null, 'sabab', 'YANGI_YOQ'); end if;
  if x.tg_kerak and not x.tg_yuborildi then
    select * into u from public.t2_telegram_ulanish where foydalanuvchi_id = p_user and holat = 'faol';
    if found then v_tg := jsonb_build_object('yuborish', true, 'chat_id', u.chat_id, 'til', u.til); end if;
  end if;
  return jsonb_build_object('ok', true, 'xabar', jsonb_build_object('id', x.id, 'bot_id', b.bot_id, 'bot_nom', b.nom, 'sarlavha', x.sarlavha, 'matn', x.matn, 'yol', '/q/bosh',
    'suhbatga', not x.suhbat_yuborildi, 'telegram', v_tg));
end $$;

create or replace function public.t2_bot_yuborildi_v1(p_xabar_id bigint, p_suhbat boolean, p_telegram boolean) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  update public.t2_bot_xabar set suhbat_yuborildi = suhbat_yuborildi or coalesce(p_suhbat, false), tg_yuborildi = tg_yuborildi or coalesce(p_telegram, false)
   where id = p_xabar_id and ((coalesce(p_suhbat, false) and not suhbat_yuborildi) or (coalesce(p_telegram, false) and not tg_yuborildi));
  return jsonb_build_object('ok', found);
end $$;

-- Monitor (/api/telegram/monitor ai:true) endi botlarni kuzatadi: yoqilgan = yoqilgan sozlamalar; ish_24s = oxirgi 24 soatda hisoblangan sozlamalar;
-- xato_24s = yetkazilmay qolgan kartalar. (Eski AI ishchilar o'chirilgan, 20270212004500.)
create or replace function public.t2_ai_ishchi_holat_v1()
returns jsonb language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object('ok', true,
    'yoqilgan', (select count(*) from public.t2_bot_sozlama where yoqilgan),
    'ish_24s', (select count(*) from public.t2_bot_sozlama where yoqilgan and oxirgi_hisob >= (now() at time zone 'utc')::date - 1),
    'xato_24s', (select count(*) from public.t2_bot_xabar where yaratildi > now() - interval '24 hours' and yaratildi < now() - interval '3 hours' and not suhbat_yuborildi))
$$;

do $grant$ declare f text; begin
  foreach f in array array['public._t2_bot_kutilmoqda_v1(bigint)', 'public._t2_bot_f2_kesh_v1(bigint)', 'public._t2_bot_ombor_kesh_v1(bigint)', 'public._t2_bot_f2_v1(bigint)',
                           'public._t2_bot_ombor_v1(bigint)', 'public.t2_bot_navbat_v1(integer,bigint)', 'public.t2_bot_ish_v1(bigint,text)', 'public.t2_bot_yuborildi_v1(bigint,boolean,boolean)',
                           'public.t2_ai_ishchi_holat_v1()'] loop
    execute 'revoke all on function ' || f || ' from public, anon, authenticated';
    execute 'grant execute on function ' || f || ' to service_role';
  end loop;
end $grant$;
