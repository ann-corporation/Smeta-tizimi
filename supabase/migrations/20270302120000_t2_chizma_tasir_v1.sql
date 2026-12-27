-- 20270302120000 - CHIZMA REVIZYASI TA'SIRI («bu reviziya nimaga ta'sir qiladi»).
-- Loyihachi chiqarishda ta'sirlangan smeta bo'limlarini belgilaydi (tizim TAXMIN QILMAYDI); ta'sir kartasi belgilangan bo'limlar va
-- mavjud t2_chizma_boglanish (smeta qatori / АОСР -> eski revizya) bog'lanishlarini bajarilgan hajm bilan qaytaradi.
-- Pul yo'q (narx/summa o'qilmaydi). Faqat additiv: bitta ustun + uchta funksiya. Rollback: *.rollback.sql. Acceptance: *.acceptance.sql.

alter table public.t2_chizma_revizya add column if not exists tasir_bolimlar text[];

-- Loyihachi (egasi): obyektning smeta bo'limlari (faqat nom) va shu revizyada belgilanganlari.
-- Obyekt loyihachiga ochilmagan bo'lsa ro'yxat bo'sh va yopiq=true: bo'lim nomi qo'lda yoziladi.
create or replace function public.t2_chizma_bolimlar_v1(p_actor_id bigint, p_kompaniya_id bigint, p_revizya_id bigint)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare r public.t2_chizma_revizya; t public.t2_chizma_toplam; v_egasi bigint; v_ochiq boolean;
begin
  perform public._t2_tomon_azo(p_actor_id, p_kompaniya_id, 'korish');
  select * into r from public.t2_chizma_revizya where id = p_revizya_id;
  select * into t from public.t2_chizma_toplam where id = r.toplam_id and kompaniya_id = p_kompaniya_id;
  if t.id is null then return jsonb_build_object('ok', false, 'code', 'TOPILMADI', 'error', 'Revizya topilmadi'); end if;
  select o.kompaniya_id into v_egasi from public.t2_obyekt o where o.id = t.obyekt_id;
  v_ochiq := coalesce(v_egasi = p_kompaniya_id or public.t2_tomon_ruxsat_bor(p_kompaniya_id, v_egasi, 'obyekt_holat', 'korish', t.obyekt_id), false);
  return jsonb_build_object('ok', true, 'yopiq', not v_ochiq,
    'tanlangan', to_jsonb(coalesce(r.tasir_bolimlar, '{}'::text[])),
    'bolimlar', case when v_ochiq then coalesce((
       select jsonb_agg(x.nom order by x.tartib) from (
         select q.nom, min(q.tartib) as tartib from public.t2_qator q
          where q.obyekt_id = t.obyekt_id and q.tur = 'rz' and q.versiya_holat = 'faol' and length(btrim(coalesce(q.nom, ''))) > 0
          group by q.nom order by min(q.tartib) limit 200) x), '[]'::jsonb) else '[]'::jsonb end);
end $$;

create or replace function public.t2_chizma_bolim_belgila_v1(p_actor_id bigint, p_kompaniya_id bigint, p_revizya_id bigint, p_bolimlar text[])
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare r public.t2_chizma_revizya; v text[];
begin
  perform public._t2_tomon_azo(p_actor_id, p_kompaniya_id, 'korish');
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'design.write');
  select r2.* into r from public.t2_chizma_revizya r2 join public.t2_chizma_toplam t on t.id = r2.toplam_id and t.kompaniya_id = p_kompaniya_id
   where r2.id = p_revizya_id for update of r2;
  if not found then return jsonb_build_object('ok', false, 'code', 'TOPILMADI', 'error', 'Revizya topilmadi'); end if;
  if r.holat = 'bekor' then return jsonb_build_object('ok', false, 'code', 'HOLAT', 'error', 'Bekor qilingan revizya belgilanmaydi'); end if;
  select coalesce(array_agg(s.n order by s.i), '{}'::text[]) into v from (
    select left(btrim(u.x), 300) as n, min(u.i) as i from unnest(coalesce(p_bolimlar, '{}'::text[])) with ordinality as u(x, i)
     where length(btrim(coalesce(u.x, ''))) > 0 group by left(btrim(u.x), 300)) s;
  if cardinality(v) > 30 then return jsonb_build_object('ok', false, 'code', 'KOP', 'error', 'Ko''pi bilan 30 ta bo''lim'); end if;
  update public.t2_chizma_revizya set tasir_bolimlar = nullif(v, '{}'::text[]), versiya = versiya + 1, yangilandi = now() where id = r.id;
  return jsonb_build_object('ok', true, 'id', r.id, 'soni', cardinality(v));
end $$;

-- Ta'sir kartasi. Ko'rinish: o'z bog'lanishi; boshqa kompaniyaniki faqat u obyektni menga ochgan va shu varaqni olgan bo'lsa.
create or replace function public.t2_chizma_tasir_karta_v1(p_actor_id bigint, p_kompaniya_id bigint, p_revizya_id bigint)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare r public.t2_chizma_revizya; t public.t2_chizma_toplam; v_qator jsonb; v_aosr jsonb;
begin
  perform public._t2_tomon_azo(p_actor_id, p_kompaniya_id, 'korish');
  select * into r from public.t2_chizma_revizya where id = p_revizya_id;
  select * into t from public.t2_chizma_toplam where id = r.toplam_id;
  if t.id is null or not public._t2_chizma_revizya_kor(p_kompaniya_id, p_revizya_id) then
    return jsonb_build_object('ok', false, 'code', 'TOPILMADI', 'error', 'Revizya topilmadi');
  end if;
  with b as (
    select x.* from public.t2_chizma_boglanish x
     where x.toplam_id = t.id and x.revizya < r.revizya
       and (x.kompaniya_id = p_kompaniya_id
            or (public.t2_tomon_ruxsat_bor(p_kompaniya_id, x.kompaniya_id, 'obyekt_holat', 'korish', x.obyekt_id)
                and public._t2_chizma_oluvchi(x.kompaniya_id, t.id)))
  )
  select
    coalesce((select jsonb_agg(jsonb_build_object('qator_id', q.id, 'kod', q.kod, 'nom', q.nom, 'birlik', q.birlik, 'ishlatilgan', b.revizya,
        'obyekt_id', b.obyekt_id, 'kompaniya_nom', (select k.nom from public.t2_kompaniya k where k.id = b.kompaniya_id),
        'bolim', (with recursive ota as (
                    select q1.id, q1.ota_id, q1.tur, q1.nom, 0 as d from public.t2_qator q1 where q1.id = q.id
                    union all
                    select p.id, p.ota_id, p.tur, p.nom, o.d + 1 from public.t2_qator p join ota o on p.id = o.ota_id where o.d < 12)
                  select o.nom from ota o where o.tur = 'rz' order by o.d limit 1),
        'fakt_hajm', (select h.fakt_hajm from public.t2_qator_holat h where h.qator_id = q.id limit 1)) order by q.tartib, q.id)
      from b join public.t2_qator q on q.id = b.qator_id), '[]'::jsonb),
    coalesce((select jsonb_agg(jsonb_build_object('aosr_id', a.id, 'raqam', a.raqam, 'ish_nomi', a.ish_nomi, 'ishlatilgan', b.revizya,
        'obyekt_id', b.obyekt_id, 'kompaniya_nom', (select k.nom from public.t2_kompaniya k where k.id = b.kompaniya_id)) order by a.id)
      from b join public.t2_aosr a on a.id = b.aosr_id), '[]'::jsonb)
    into v_qator, v_aosr;
  return jsonb_build_object('ok', true, 'revizya', r.revizya, 'egasi', t.kompaniya_id = p_kompaniya_id,
    'bolimlar', to_jsonb(coalesce(r.tasir_bolimlar, '{}'::text[])), 'qatorlar', v_qator, 'aosr', v_aosr);
end $$;

comment on function public.t2_chizma_bolimlar_v1(bigint,bigint,bigint) is 'versiya: faol - faqat faol versiyaning bo''lim (rz) nomlari; hajm/narx o''qilmaydi.';
comment on function public.t2_chizma_tasir_karta_v1(bigint,bigint,bigint) is 'versiya: texnik - eski revizyaga bog''langan t2_qator qatori (id bo''yicha): kod, nom, birlik va fakt hajmi; narx/summa o''qilmaydi.';

revoke all on function public.t2_chizma_bolimlar_v1(bigint,bigint,bigint), public.t2_chizma_bolim_belgila_v1(bigint,bigint,bigint,text[]),
  public.t2_chizma_tasir_karta_v1(bigint,bigint,bigint) from public, anon, authenticated;
grant execute on function public.t2_chizma_bolimlar_v1(bigint,bigint,bigint), public.t2_chizma_bolim_belgila_v1(bigint,bigint,bigint,text[]),
  public.t2_chizma_tasir_karta_v1(bigint,bigint,bigint) to service_role;
