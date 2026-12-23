/** 20270218100000 (PTO 4-to'plam): bo'lim F-2 paketi == yagona yadro (har akt o'z podvali); minus qator «smetadan oshgan» emas. Sintetik, tarmoqsiz. */
import {readFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
const root=fileURLToPath(new URL('../../',import.meta.url));
const runtime=process.env.PGLITE_DIR;
if(!runtime)throw new Error('PGLITE_DIR local runtime path required');
const {PGlite}=await import(pathToFileURL(join(resolve(runtime),'dist/index.js')).href);
const mig=(n)=>readFile(join(root,'supabase/migrations',n),'utf8');
const lines=(s,a,b)=>s.split('\n').slice(a-1,b).join('\n');
const between=(s,from,to)=>{const i=s.indexOf(from);assert(i>=0,from);const j=s.indexOf(to,i);assert(j>i,to);return s.slice(i,j);};
const db=new PGlite();
await db.exec('create role service_role; create role anon; create role authenticated;');
await db.exec(`create table t2_obyekt(id bigint primary key,kompaniya_id bigint);
create table t2_qator(id bigint primary key,obyekt_id bigint,ota_id bigint,tur text,kat text,nom text,birlik text,transport_usul text,versiya_holat text default 'faol',change_type text,qoshimcha boolean default false,zamena boolean default false,summa numeric,hajm numeric);
create table t2_svod_yaxlit(id bigint primary key,obyekt_id bigint,qator_id bigint,turi text,kontragent_nom text,svod_summa numeric,qqs_stavka numeric,faol boolean default true);
create table t2_akt(id bigint primary key,obyekt_id bigint,kompaniya_id bigint,tur text,holat text,oy date);
create table t2_akt_qator(id bigserial primary key,akt_id bigint,qator_id bigint,hajm numeric,narx numeric,summa numeric generated always as (hajm*narx) stored,certified_quantity numeric,certified_unit_price numeric,certified_amount numeric,raw_snapshot jsonb);
create table t2_akt_podval(akt_id bigint,blok text default '',nk jsonb);
create table t2_qator_holat(qator_id bigint,obyekt_id bigint,fakt_summa numeric,fakt_hajm numeric,f2_hajm numeric,smeta_hajm numeric,smeta_narx numeric);
create function t2_qator_asl_v1(a text,b boolean,c boolean) returns boolean language sql immutable as 'select a is null and not coalesce(b,false) and not coalesce(c,false)';
create function _t2_smeta_qatlam_qator_v1(bigint[]) returns table(qator_id bigint,joriy_summa numeric,joriy_hajm numeric) language sql stable as 'select null::bigint,null::numeric,null::numeric where false';
create function t2_actor_kompaniya_azo_tekshir(bigint,bigint) returns void language sql as 'select';
create function t2_require_permission_v2(bigint,bigint,text) returns void language sql as 'select';`);
const hy=await mig('20261116000000_t2_hisob_yadro_sql_moslash_v1.sql');
await db.exec(lines(hy,35,177));
const nk=await mig('20261014090000_t2_nakrutka_v1.sql');
await db.exec(between(nk,'create or replace function public.t2_nakrutka_default_v1()','$$;')+'$$;');
await db.exec(`create function _t2_obyekt_nk_v1(p bigint) returns jsonb language sql stable as $$ select jsonb_build_object('nk', t2_nakrutka_default_v1(),'nk_manba','sukut','podval_id',null,'shartnoma_id',null) $$;`);
const t=await mig('20270120200000_t2_transport_turi_v1.sql');
await db.exec(between(t,'CREATE OR REPLACE FUNCTION public._t2_summa_paket_hisob_v1','$function$;')+'$function$;');
const rp=await mig('20261114600000_t2_rahbar_panel_v1.sql');
await db.exec(between(rp,'create or replace function public._t2_summa_paket_jam_v1','revoke all'));
// ESKI yadro: 7 arg agg + 5 arg paket (+ 5 arg agg wrapper)
await db.exec(await mig('20270123000101_t2_summa_transport_yagona.sql'));
const ap=await mig('20261121000000_t2_akt_podval_v1.sql');
await db.exec(between(ap,'create or replace function public._t2_summa_paket_v1(','revoke all on function public._t2_summa_paket_v1'));
// fixture: obyekt 1 (komp 7); smeta qatorlari (barglar) turli kat
await db.exec(`insert into t2_obyekt values(1,7);
insert into t2_qator(id,obyekt_id,ota_id,tur,kat,nom,birlik) values
(10,1,null,'rz',null,'Bo''lim',null),(11,1,10,'bl',null,'Ish A','m3'),
(12,1,11,'rs','ЧЕЛ','Mehnat','ЧЕЛ-ч'),(13,1,11,'mat','МАТ','Beton','m3'),(14,1,11,'rs','МАШ','Texnika','МАШ-ч'),
(15,1,11,'mat','М/К','Armatura','t'),(16,1,11,'ob','ОБ','Uskuna','dona'),(17,1,11,'mat','КАБ','Kabel','m'),(18,1,11,'mat',null,'Kat noma''lum','dona');
`);
await db.exec(`create function _t2_summa_paket_tashqari_v1(a jsonb, nk jsonb) returns jsonb language sql stable as $$ select '{}'::jsonb $$`);
await db.exec(await mig('20270203000300_t2_f2_qoralama_preview_v1.sql'));
const fayl=(n)=>mig(`20270218100000_t2_pto4_v1${n}.sql`);
// ikki bo'lim (10 va 20), uchta tasdiqlangan akt: 601 o'z podvali bilan, 602 obyekt ustamasi bilan, 603 faqat 2-bo'lim
await db.exec(`insert into t2_qator(id,obyekt_id,ota_id,tur,kat,nom,birlik) values (20,1,null,'rz',null,'Bo''lim 2',null),(21,1,20,'mat','МАТ','Gʻisht','dona'),(22,1,null,'rz',null,'Bo''sh',null);
insert into t2_akt values(601,1,7,'f2','tasdiqlangan','2026-10-01'),(602,1,7,'f2','tasdiqlangan','2026-11-01'),(603,1,7,'f2','tasdiqlangan','2026-11-01'),(604,1,7,'f2','qoralama','2026-12-01');`);
const q=async(akt,id,h,n)=>db.query('insert into t2_akt_qator(akt_id,qator_id,hajm,narx,certified_quantity,certified_unit_price,certified_amount) values($1,$2,$3,$4,$3,$4,$5)',[akt,id,h,n,h*n]);
await q(601,12,10,1000); await q(601,13,2,5000); await q(601,21,100,30);
await q(602,13,1,7000); await q(602,16,1,90000);
await q(603,21,50,40); await q(604,13,9,9999);
await db.query(`insert into t2_akt_podval select 601,'', jsonb_set(t2_nakrutka_default_v1(), '{ПРОЧИЕ_ПОДРЯДЧИК}', '50')`);
await db.exec(await fayl('')); await db.exec(await fayl('')); await db.exec(await fayl('.acceptance'));
const bolim=async(ids,actor=5)=>(await db.query('select t2_obyekt_f2_bolim_paket_v1(1,$1,$2::bigint[]) r',[actor,ids])).rows[0].r;
const r=await bolim('{10,20,22,999}');
assert.equal(r.ok,true);
assert.deepEqual(Object.keys(r.bolimlar).sort(),['10','20'],'F-2 siz va begona bo\'lim qaytmaydi');
const b1=r.bolimlar['10'],b2=r.bolimlar['20'];
assert.equal(b1.ustamasiz,10*1000+2*5000+1*7000+90000,'ustamasiz = qatorlar (qoralama akt kirmaydi)');
assert.equal(b2.ustamasiz,100*30+50*40);
const obyekt=(await db.query(`select paket from _t2_summa_paket_v1(array[1::bigint],'f2')`)).rows[0].paket;
for(const k of ['ustamasiz','ustamali','qqs','qqs_bilan']) assert.ok(Math.abs(b1[k]+b2[k]-obyekt[k])<=0.02,`bo'limlar yig'indisi = obyekt (${k}): ${b1[k]+b2[k]} / ${obyekt[k]}`);
// akt podvali haqiqatan qo'llangan: podval olib tashlansa bo'lim ustamalisi boshqacha
await db.exec('delete from t2_akt_podval');
assert.notEqual((await bolim('{20}')).bolimlar['20'].ustamali,b2.ustamali);
assert.equal((await bolim('{}')).code,'BOLIM_SONI');
// «smetadan oshgan»: minus smeta qatori sanalmaydi, musbat oshish sanaladi
await db.exec(`insert into t2_qator_holat(qator_id,obyekt_id,fakt_summa,fakt_hajm,f2_hajm,smeta_hajm,smeta_narx) values (13,1,0,0,-5,-10,100),(12,1,0,0,12,10,100)`);
const osh=async()=>(await db.query(`select agg from _t2_summa_agg_v1(array[1::bigint],'fakt',null::bigint[],null::date,null::date,null::text,null::text)`)).rows[0].agg;
let a=await osh();
assert.equal(a.smetadan_oshgan,200); assert.equal(a.smetadan_oshgan_soni,1);
await db.exec(await fayl('.rollback'));
a=await osh();
assert.equal(a.smetadan_oshgan_soni,2,'rollback eski shartni qaytaradi');
assert.equal((await db.query(`select to_regprocedure('t2_obyekt_f2_bolim_paket_v1(bigint,bigint,bigint[])') r`)).rows[0].r,null);
console.log('PASS pto4');
await db.close();
