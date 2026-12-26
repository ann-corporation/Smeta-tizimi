-- 20270301100000 - LABORATORIYA: namuna seriyalari (quyish sanasi -> 7/28 kunlik sinov navbati) + kompaniya talab jadvali (klass -> MPa) + kub natijalari.
-- Nega yangi jadval: quyilgan, lekin hali sinalmagan namuna hech bir mavjud yozuvda yo'q (sinov so'rovi faqat pudratchi so'rasa paydo bo'ladi,
-- noma'lum natijada maydonlar saqlanmaydi). Shuning uchun «Bugun sinov kuni kelganlar» navbati boshqa manbadan hisoblab bo'lmaydi.
-- Norma: beton klassi -> talab qilinadigan mustahkamlik jadvali repoda YO'Q. Shuning uchun u kompaniya sozlamasi va BO'SH boshlanadi —
-- raqamni laboratoriya o'z standartidan kiritadi (migratsiya hech qanday normativ son yozmaydi).
-- Katalog: beton_kub ga ixtiyoriy maydonlar (kub1..kub3 natijalari, standart tahriri). Mavjud yozuvlar o'zgarmaydi.
-- Izolyatsiya: har qator laboratoriya kompaniyasiniki; boshqa tenant ma'lumoti o'qilmaydi (obyekt nomi matn bo'lib saqlanadi).
begin;

create table if not exists public.t2_lab_sozlama (
  kompaniya_id bigint primary key references public.t2_kompaniya(id),
  klass_talab jsonb not null default '{}'::jsonb check (jsonb_typeof(klass_talab) = 'object' and length(klass_talab::text) <= 2048),
  standart text check (standart is null or length(standart) <= 200),
  versiya integer not null default 1,
  yangilagan_actor_id bigint,
  yangilandi timestamptz not null default now()
);
alter table public.t2_lab_sozlama enable row level security;
revoke all on table public.t2_lab_sozlama from anon, authenticated;

create table if not exists public.t2_lab_namuna (
  id bigint generated always as identity primary key,
  kompaniya_id bigint not null references public.t2_kompaniya(id),
  aloqa_id bigint,
  obyekt_id bigint,
  obyekt_nom text check (obyekt_nom is null or length(obyekt_nom) <= 300),
  konstruksiya text not null check (length(btrim(konstruksiya)) between 1 and 300),
  klass text check (klass is null or length(klass) <= 20),
  quyish_sana date not null,
  kub_soni integer not null default 3 check (kub_soni between 1 and 100),
  izoh text check (izoh is null or length(izoh) <= 500),
  sinov7_id bigint references public.t2_lab_sinov_sorov(murojaat_id),
  sinov28_id bigint references public.t2_lab_sinov_sorov(murojaat_id),
  holat text not null default 'faol' check (holat in ('faol', 'bekor')),
  operation_id uuid,
  yaratdi_actor_id bigint,
  yaratildi timestamptz not null default now(),
  yangilandi timestamptz not null default now(),
  unique (kompaniya_id, operation_id)
);
create index if not exists t2_lab_namuna_komp_idx on public.t2_lab_namuna (kompaniya_id, quyish_sana) where holat = 'faol';
alter table public.t2_lab_namuna enable row level security;
revoke all on table public.t2_lab_namuna from anon, authenticated;

-- Katalog: faqat yo'q bo'lgan kalitlar qo'shiladi (takroriy qo'llash xavfsiz).
update public.t2_lab_sinov_turi t
   set maydonlar = t.maydonlar || coalesce((select jsonb_agg(n.e order by n.i)
         from jsonb_array_elements('[{"kalit":"kub1_mpa","nom":"1-kub natijasi","tur":"son","birlik":"MPa"},
                                     {"kalit":"kub2_mpa","nom":"2-kub natijasi","tur":"son","birlik":"MPa"},
                                     {"kalit":"kub3_mpa","nom":"3-kub natijasi","tur":"son","birlik":"MPa"},
                                     {"kalit":"standart_tahrir","nom":"Standart tahriri","tur":"matn"}]'::jsonb) with ordinality n(e, i)
        where not exists (select 1 from jsonb_array_elements(t.maydonlar) m where m->>'kalit' = n.e->>'kalit')), '[]'::jsonb)
 where t.kalit = 'beton_kub';

create or replace function public.t2_lab_ish_v1(p_actor_id bigint, p_kompaniya_id bigint)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  perform public._t2_lab_azo(p_actor_id, p_kompaniya_id, 'korish');
  return jsonb_build_object('ok', true,
    'sozlama', coalesce((select jsonb_build_object('klass_talab', s.klass_talab, 'standart', s.standart, 'versiya', s.versiya)
                           from public.t2_lab_sozlama s where s.kompaniya_id = p_kompaniya_id),
                        jsonb_build_object('klass_talab', '{}'::jsonb, 'standart', null, 'versiya', 0)),
    'namunalar', coalesce((select jsonb_agg(jsonb_build_object('id', n.id, 'aloqa_id', n.aloqa_id, 'obyekt_id', n.obyekt_id, 'obyekt_nom', n.obyekt_nom,
                              'konstruksiya', n.konstruksiya, 'klass', n.klass, 'quyish_sana', n.quyish_sana, 'kub_soni', n.kub_soni, 'izoh', n.izoh,
                              'sinov7_id', n.sinov7_id, 'sinov7_natija', a.natija, 'sinov28_id', n.sinov28_id, 'sinov28_natija', b.natija) order by n.quyish_sana desc, n.id desc)
                             from (select * from public.t2_lab_namuna x where x.kompaniya_id = p_kompaniya_id and x.holat = 'faol' order by x.quyish_sana desc, x.id desc limit 300) n
                             left join public.t2_lab_sinov_sorov a on a.murojaat_id = n.sinov7_id and a.lab_kompaniya_id = p_kompaniya_id
                             left join public.t2_lab_sinov_sorov b on b.murojaat_id = n.sinov28_id and b.lab_kompaniya_id = p_kompaniya_id), '[]'::jsonb));
end $$;

create or replace function public.t2_lab_sozlama_saqla_v1(p_actor_id bigint, p_kompaniya_id bigint, p_klass_talab jsonb, p_standart text, p_kutilgan_versiya integer)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_k text; v_v text; v_ver integer;
begin
  perform public._t2_lab_azo(p_actor_id, p_kompaniya_id, 'natija');
  if p_klass_talab is null or jsonb_typeof(p_klass_talab) <> 'object' then return jsonb_build_object('ok', false, 'code', 'FORMAT', 'error', 'Talab jadvali noto‘g‘ri'); end if;
  for v_k, v_v in select key, value from jsonb_each_text(p_klass_talab) loop
    if v_k !~ '^B[0-9]{1,2}(,5)?$' then return jsonb_build_object('ok', false, 'code', 'FORMAT', 'error', 'Klass noto‘g‘ri: ' || left(v_k, 20)); end if;
    if v_v is null or v_v !~ '^[0-9]{1,3}(\.[0-9]+)?$' or v_v::numeric <= 0 or v_v::numeric >= 200 then
      return jsonb_build_object('ok', false, 'code', 'QIYMAT', 'error', 'Talab 0 dan katta va 200 MPa dan kichik bo‘lsin: ' || v_k);
    end if;
  end loop;
  select versiya into v_ver from public.t2_lab_sozlama where kompaniya_id = p_kompaniya_id for update;
  if coalesce(v_ver, 0) <> coalesce(p_kutilgan_versiya, 0) then
    return jsonb_build_object('ok', false, 'code', 'VERSIYA', 'error', 'Sozlama boshqa joyda o‘zgargan - qayta yuklang');
  end if;
  insert into public.t2_lab_sozlama (kompaniya_id, klass_talab, standart, yangilagan_actor_id)
  values (p_kompaniya_id, p_klass_talab, nullif(btrim(left(coalesce(p_standart, ''), 200)), ''), p_actor_id)
  on conflict (kompaniya_id) do update set klass_talab = excluded.klass_talab, standart = excluded.standart, versiya = public.t2_lab_sozlama.versiya + 1,
    yangilagan_actor_id = excluded.yangilagan_actor_id, yangilandi = now()
  returning versiya into v_ver;
  return jsonb_build_object('ok', true, 'versiya', v_ver);
end $$;

create or replace function public.t2_lab_namuna_yoz_v1(p_actor_id bigint, p_kompaniya_id bigint, p_malumot jsonb, p_operation_id uuid)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare mm jsonb := coalesce(p_malumot, '{}'::jsonb); v_id bigint; v_sana date; v_son integer; v_kons text := nullif(btrim(coalesce(mm->>'konstruksiya', '')), '');
begin
  perform public._t2_lab_azo(p_actor_id, p_kompaniya_id, 'natija');
  if p_operation_id is not null then
    select id into v_id from public.t2_lab_namuna where kompaniya_id = p_kompaniya_id and operation_id = p_operation_id;
    if found then return jsonb_build_object('ok', true, 'id', v_id, 'qayta', true); end if;
  end if;
  if v_kons is null then return jsonb_build_object('ok', false, 'code', 'KONSTRUKSIYA', 'error', 'Konstruksiya nomini yozing'); end if;
  begin
    v_sana := (mm->>'quyish_sana')::date; v_son := coalesce(nullif(mm->>'kub_soni', '')::integer, 3);
  exception when others then return jsonb_build_object('ok', false, 'code', 'FORMAT', 'error', 'Sana yoki kub soni noto‘g‘ri'); end;
  if v_sana is null or v_sana > current_date + 1 then return jsonb_build_object('ok', false, 'code', 'SANA', 'error', 'Quyish sanasi bo‘sh yoki kelajakda'); end if;
  if v_son not between 1 and 100 then return jsonb_build_object('ok', false, 'code', 'KUB_SONI', 'error', 'Kub soni 1–100'); end if;
  insert into public.t2_lab_namuna (kompaniya_id, aloqa_id, obyekt_id, obyekt_nom, konstruksiya, klass, quyish_sana, kub_soni, izoh, operation_id, yaratdi_actor_id)
  values (p_kompaniya_id, nullif(mm->>'aloqa_id', '')::bigint, nullif(mm->>'obyekt_id', '')::bigint, left(nullif(btrim(coalesce(mm->>'obyekt_nom', '')), ''), 300),
          left(v_kons, 300), left(nullif(btrim(coalesce(mm->>'klass', '')), ''), 20), v_sana, v_son, left(nullif(btrim(coalesce(mm->>'izoh', '')), ''), 500), p_operation_id, p_actor_id)
  returning id into v_id;
  return jsonb_build_object('ok', true, 'id', v_id);
end $$;

create or replace function public.t2_lab_namuna_amal_v1(p_actor_id bigint, p_kompaniya_id bigint, p_namuna_id bigint, p_amal text, p_kun integer, p_murojaat_id bigint)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare n public.t2_lab_namuna;
begin
  perform public._t2_lab_azo(p_actor_id, p_kompaniya_id, 'natija');
  select * into n from public.t2_lab_namuna where id = p_namuna_id and kompaniya_id = p_kompaniya_id and holat = 'faol' for update;
  if not found then return jsonb_build_object('ok', false, 'code', 'TOPILMADI', 'error', 'Namuna topilmadi'); end if;
  if p_amal = 'bekor' then
    update public.t2_lab_namuna set holat = 'bekor', yangilandi = now() where id = n.id;
  elsif p_amal = 'bog' and p_kun in (7, 28) then
    if not exists (select 1 from public.t2_lab_sinov_sorov where murojaat_id = p_murojaat_id and lab_kompaniya_id = p_kompaniya_id) then
      return jsonb_build_object('ok', false, 'code', 'SINOV_BEGONA', 'error', 'Protokol topilmadi');
    end if;
    update public.t2_lab_namuna set sinov7_id = case when p_kun = 7 then p_murojaat_id else sinov7_id end,
      sinov28_id = case when p_kun = 28 then p_murojaat_id else sinov28_id end, yangilandi = now() where id = n.id;
  else
    return jsonb_build_object('ok', false, 'code', 'AMAL', 'error', 'Amal noto‘g‘ri');
  end if;
  return jsonb_build_object('ok', true, 'id', n.id);
end $$;

do $$
declare f text;
begin
  foreach f in array array[
    't2_lab_ish_v1(bigint,bigint)', 't2_lab_sozlama_saqla_v1(bigint,bigint,jsonb,text,integer)',
    't2_lab_namuna_yoz_v1(bigint,bigint,jsonb,uuid)', 't2_lab_namuna_amal_v1(bigint,bigint,bigint,text,integer,bigint)'
  ] loop
    execute format('revoke all on function public.%s from public, anon, authenticated', f);
    execute format('grant execute on function public.%s to service_role', f);
  end loop;
end $$;

comment on function public.t2_lab_ish_v1(bigint, bigint) is 'Laboratoriya: talab jadvali va namuna seriyalari. versiya: texnik (smeta o‘qilmaydi).';

commit;
