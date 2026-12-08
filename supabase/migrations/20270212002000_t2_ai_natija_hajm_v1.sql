-- t2_ai_natija.bandlar CHECK (<= 12000 belgi) buzilishi: "Hozir ishga tushir" (hujjat_tekshiruvchi) 502 berar edi.
-- Sabab: _t2_ai_quruq_v1 har F-2 hujjat uchun to'liq 'kamchilik' obyektini (namuna ro'yxatlari bilan) royxat'ga qo'yadi.
-- Tuzatish: (1) royxat hajmi cheklanadi; (2) BEFORE trigger har holda CHECK dan o'tishini kafolatlaydi. CHECK yumshatilmaydi.
-- Ma'lumot o'zgarmaydi, pul hisobi yo'q.

create or replace function public._t2_ai_royxat_kes_v1(p_royxat jsonb, p_max integer default 1200) returns jsonb
language plpgsql immutable set search_path = public, pg_temp as $$
declare v jsonb := coalesce(p_royxat, '[]'::jsonb); r jsonb; k text; e jsonb;
begin
  if length(v::text) <= p_max then return v; end if;
  if jsonb_typeof(v) = 'array' then
    r := '[]'::jsonb;
    for e in select x from jsonb_array_elements(v) x loop
      if length((r || jsonb_build_array(e))::text) > p_max then exit; end if;
      r := r || jsonb_build_array(e);
    end loop;
    return r;
  elsif jsonb_typeof(v) = 'object' then
    r := v;
    for k in select key from jsonb_each(v) where jsonb_typeof(value) = 'array' loop
      r := jsonb_set(r, array[k], coalesce((select jsonb_agg(x) from (select x from jsonb_array_elements(v -> k) x limit 3) s), '[]'::jsonb));
    end loop;
    if length(r::text) <= p_max then return r; end if;
    return jsonb_build_object('qisqartirildi', true);
  end if;
  return jsonb_build_object('qisqartirildi', true);
end $$;

create or replace function public._t2_ai_band_v1(p_tur text, p_daraja integer, p_matn text, p_royxat jsonb default '[]'::jsonb) returns jsonb
language sql immutable set search_path = public, pg_temp as $$
  select jsonb_build_object('tur', p_tur, 'daraja', p_daraja, 'matn', left(p_matn, 300), 'royxat', public._t2_ai_royxat_kes_v1(coalesce(p_royxat, '[]'::jsonb), 1200));
$$;

create or replace function public._t2_ai_natija_hajm_tr_v1() returns trigger
language plpgsql set search_path = public, pg_temp as $$
declare v_arr jsonb; v_n integer; v_keep jsonb; v_i integer; v_nom jsonb;
begin
  if new.bandlar is null or jsonb_typeof(new.bandlar) <> 'array' or length(new.bandlar::text) <= 11500 then return new; end if;
  -- 1) royxat larni tashlaymiz
  select coalesce(jsonb_agg(case when jsonb_typeof(b) = 'object' then jsonb_set(b, '{royxat}', '[]'::jsonb) else b end order by ord), '[]'::jsonb)
    into v_arr from jsonb_array_elements(new.bandlar) with ordinality t(b, ord);
  v_n := jsonb_array_length(v_arr);
  if length(v_arr::text) <= 11500 then new.bandlar := v_arr; return new; end if;
  -- 2) oxirgi bandlarni tashlab, bitta xabar band qo'shamiz
  for v_i in reverse v_n - 1 .. 0 loop
    select coalesce(jsonb_agg(b order by ord), '[]'::jsonb) into v_keep
      from jsonb_array_elements(v_arr) with ordinality t(b, ord) where ord <= v_i;
    v_nom := jsonb_build_object('tur', 'qisqartirildi', 'daraja', 0, 'matn', (v_n - v_i) || ' ta band sig''madi', 'royxat', '[]'::jsonb);
    if length((v_keep || jsonb_build_array(v_nom))::text) <= 11500 then new.bandlar := v_keep || jsonb_build_array(v_nom); return new; end if;
  end loop;
  new.bandlar := jsonb_build_array(jsonb_build_object('tur', 'qisqartirildi', 'daraja', 0, 'matn', v_n || ' ta band sig''madi', 'royxat', '[]'::jsonb));
  return new;
end $$;

drop trigger if exists t2_ai_natija_hajm_tr on public.t2_ai_natija;
create trigger t2_ai_natija_hajm_tr before insert or update on public.t2_ai_natija
  for each row execute function public._t2_ai_natija_hajm_tr_v1();
