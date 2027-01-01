import { tekshir } from '../_shared/auth';
import { roleAuthority, sessiyaSekinmi, sessiyaYaroqsizmi, yaroqsizSessiyaJavob } from '../_shared/role-authority';
import { SCOPED_APIS, muqobilRadmi, requestPermission, yopiqModul } from '../_shared/permission-policy';
import { supabaseBaseUrl } from '../_shared/supabase-url';
import { niqobJavob, oynaNarxCheklov, oynaTorayt } from '../_shared/oyna-narx';
import { oynaErkin } from '../_shared/oyna-narx-royxat';
import { webGate } from '../_shared/mobil-bilet';
import { ozSuratmi } from '../_shared/oz-ish-surati';
import { qulfDarvoza } from '../_shared/qulf-darvoza';
import { ozKompaniyaOqishi } from '../_shared/tomon-oqish';
import { fondaYangila } from '../_shared/hujjat-fon';
import { vebSeansTekshir } from '../_shared/veb-seans';
import { azolikDarvoza } from '../_shared/azolik-doira';
import { hamkorYozuviYopiq, qarshiTomonKalitlari } from '../_shared/tomon-nishon';

type Env = { SUPABASE_URL:string; SUPABASE_KEY:string; SESSIYA_KALIT:string; HAMKOR_YOZISH?:string };
const positive = (v:unknown) => Number.isSafeInteger(Number(v)) && Number(v)>0 ? Number(v) : null;
const fail = (code:string, status=403) => Response.json({ok:false,code,error:code==='AUTH_REQUIRED'?'Tizimga qayta kiring.':'Bu amal uchun ruxsatingiz yo‘q yoki ruxsatlar yangilangan.'},{status});

const apiNomi = (url:URL):string|null => { try { return decodeURIComponent(url.pathname.split('/').filter(Boolean).at(-1)||''); } catch { return null; } };

/** Imzoli cookie -> DB vakolati. `men`/`sessiya` da shlyuz jim qayta urinmaydi; `men` ga xom javob kontekst orqali beriladi (ikkinchi o'qish yo'q). */
async function vakolatOl(ctx:Parameters<PagesFunction<Env>>[0], api:string) {
  const verified = await tekshir(ctx.request.headers.get('Cookie'),ctx.env.SESSIYA_KALIT);
  if (!verified) return { verified:null, authority:null };
  const authority = await roleAuthority(verified,ctx.env,{ sekinQaytasiz: api==='men'||api==='sessiya', men: api==='men' ? j => { ctx.data.menJavob = j; } : undefined });
  return { verified, authority };
}

/** Veb-sessiya tekshiruvi va vakolat o'qishi bir-biriga bog'liq emas - parallel boshlanadi. Qaror tartibi o'zgarmaydi:
 *  yopilgan sessiya baribir 401 oladi, bu o'qish natijasi ishlatilmaydi. */
function vakolatOldindan(ctx:Parameters<PagesFunction<Env>>[0]) {
  const url = new URL(ctx.request.url);
  const api = apiNomi(url);
  if (!api || !SCOPED_APIS.has(api) || url.pathname === '/api/mobil/hujjat-yukla') return null;
  if (api==='agent-ish' && ctx.request.headers.has('X-Kuzatuv-Kalit')) return null;
  if (!ctx.request.headers.get('Cookie')?.includes('sess=')) return null;
  const p = vakolatOl(ctx,api);
  p.catch(() => {});
  return p;
}

const oynaRad = (n:'rad'|'ai'|'xato') => n==='xato' ? fail('SCOPE_UNAVAILABLE',503) : fail(n==='ai'?'SCOPED_AI_REQUIRED':'PERMISSION_DENIED');

/** SCOPED_APIS da yo'q, lekin narx berishi mumkin bo'lgan yo'l (f2-buyruq, tekshiruv, ro'yxatga yozilmagan yangi API): faqat subpudratchi prorabi qoidasi qo'llanadi,
 *  qolgan hamma uchun handlerning o'z tekshiruvi o'zgarishsiz qoladi (_shared/oyna-narx-royxat.ts). */
async function doirasizOyna(ctx:Parameters<PagesFunction<Env>>[0], api:string, url:URL):Promise<Response> {
  const { verified, authority } = await vakolatOl(ctx,api);
  if (!verified || (!authority && sessiyaYaroqsizmi(verified))) return ctx.next(); // kirish xatosini handlerning o'zi aytadi
  if (!authority) return sessiyaSekinmi(verified) ? sekin() : fail('AUTHORITY_UNAVAILABLE',503);
  let tana:Record<string,unknown>={};
  if (ctx.request.method!=='GET' && /application\/json/i.test(ctx.request.headers.get('Content-Type')||'')) {
    try { const j=await ctx.request.clone().json(); if (j && typeof j==='object' && !Array.isArray(j)) tana=j as Record<string,unknown>; } catch { /* yaroqsiz tanani handler rad etadi */ }
  }
  const oyna=await oynaNarxCheklov(ctx.env,authority,{api,method:ctx.request.method,ruxsat:'',tana,q:url.searchParams});
  if (oyna==='ok') return ctx.next();
  if (oyna!=='niqob') return oynaRad(oyna);
  ctx.data.roleAuthority=oynaTorayt(authority);
  return niqobJavob(await ctx.next());
}

/** Bir kalit bir nechta joyda (tana, manzil, filtr) turli raqam bilan kelsa, birinchisidan QOLGANLARI: aks holda o'z obyekti raqami yonida boshqasini so'rash mumkin edi. */
async function qolganNishonlar(env:Env, jadvallar:Record<string,string>, b:Record<string,unknown>, q:URLSearchParams, filtr:string):Promise<number[]|'TARGET_SCOPE_INVALID'|'SCOPE_UNAVAILABLE'> {
  const izla:[string,number][]=[];
  for (const [key,table] of Object.entries(jadvallar)) {
    const f=[...filtr.matchAll(new RegExp(`(?:^|&)${key}=eq\\.(\\d+)(?=&|$)`,'g'))].map(m=>m[1]);
    const birinchi=positive(b[key] ?? q.get(key) ?? f[0]);
    for (const id of new Set([b[key],...q.getAll(key),...f].map(positive))) if (id && id!==birinchi) izla.push([table,id]);
  }
  if (izla.length>20) return 'TARGET_SCOPE_INVALID';
  const out:number[]=[];
  for (const [table,id] of izla) try {
    const r=await fetch(supabaseBaseUrl(env.SUPABASE_URL)+`/rest/v1/${table}?id=eq.${id}&select=kompaniya_id&limit=1`,{headers:{apikey:env.SUPABASE_KEY,Authorization:'Bearer '+env.SUPABASE_KEY}});
    if (!r.ok) return 'SCOPE_UNAVAILABLE';
    const company=positive((await r.json() as {kompaniya_id:number}[])[0]?.kompaniya_id);
    if (!company) return 'TARGET_SCOPE_INVALID'; out.push(company);
  } catch { return 'SCOPE_UNAVAILABLE'; }
  return out;
}

/** Mandatory tenant feature gate; underlying endpoints retain ownership/version/business validation. */
const inner = async (ctx:Parameters<PagesFunction<Env>>[0], oldindan:ReturnType<typeof vakolatOldindan>):Promise<Response> => {
  const url = new URL(ctx.request.url);
  const api = apiNomi(url);
  if (api===null) return fail('PATH_INVALID',400);
  /* QULF/TASDIQ (step-up): imzo / hujjat zanjiri qarori ham shu yerda (SCOPED emas); sb-yoz pul buyruqlari ham. Tanani bir marta o'qiydi. */
  if (ctx.request.method==='POST' && (api==='sb-yoz'||api==='imzo'||api==='hujjat-aylanish'||api==='tomon'||api==='f2-buyruq') && /application\/json/i.test(ctx.request.headers.get('Content-Type')||'')) {
    let sb:Record<string,unknown>|null=null;
    try { const parsed=await ctx.request.clone().json(); if (parsed && typeof parsed==='object' && !Array.isArray(parsed)) sb=parsed as Record<string,unknown>; } catch { sb=null; }
    if (sb) { const g=await qulfDarvoza(ctx.request,ctx.env,api,sb); if (g) return g; }
  }
  /* Ilovadan Diskka yuklash: oxirgi bo'lak nomi saytning `/api/hujjat-yukla` yo'li bilan bir xil, lekin bu boshqa endpoint — cookie emas, qurilma Bearer'i.
   * Shu yerda cookie so'ralsa javob doim 401 bo'ladi va ilova odamni hisobidan chiqaradi. Faqat shu ANIQ yo'l: qurilma, jonli hisob, ruxsat, hajm va tur
   * mobil/hujjat-yukla.ts va hmYukla ichida tekshiriladi (mobil/yukla, mobil/avatar kabi). */
  if (url.pathname === '/api/mobil/hujjat-yukla') return ctx.next();
  if (!SCOPED_APIS.has(api)) return oynaErkin(api)||!ctx.request.headers.get('Cookie')?.includes('sess=') ? ctx.next() : doirasizOyna(ctx,api,url);
  if (api==='agent-ish' && ctx.request.headers.has('X-Kuzatuv-Kalit')) return ctx.next(); // Existing key auth + action whitelist remains mandatory inside that endpoint.
  const { verified, authority } = await (oldindan ?? vakolatOl(ctx,api));
  if (!verified) return fail('AUTH_REQUIRED',401);
  if (!authority && sessiyaYaroqsizmi(verified)) return yaroqsizSessiyaJavob();
  if (!authority) return sessiyaSekinmi(verified) ? sekin() : fail('AUTHORITY_UNAVAILABLE',503);
  ctx.data.roleAuthority = authority;
  let b:Record<string,unknown>={};
  const contentType=ctx.request.headers.get('Content-Type')||'';
  if (ctx.request.method==='POST' && !/multipart\/form-data|application\/octet-stream/i.test(contentType)) {
    try { const parsed=await ctx.request.clone().json(); if (parsed && typeof parsed==='object' && !Array.isArray(parsed)) b=parsed as Record<string,unknown>; }
    catch { return fail('BODY_INVALID',400); }
  } else if (ctx.request.method==='POST' && !['hujjat-yukla','smeta-yukla','darvoza-foto'].includes(api)) {
    return fail('BODY_INVALID',400);
  }
  let permission=requestPermission(api,ctx.request.method,b,url.searchParams);
  if (!permission) return ctx.next();
  if (permission==='command.unregistered') return fail('PERMISSION_DENIED');
  /* L0 2026-10-22: modul holati alohida so'rov bilan OLINMAYDI (Codex 17eecd54 qaytarilgan). T4: u t2_men_v1 javobida
   * (`modullarOffByCompany`), 60 s keshlangan — tekshiruv pastda, ruxsatdan keyin. */
  if (authority.rol==='superadmin') return ctx.next(); // Fresh DB fact, not a cookie role or membership label.
  if (permission.startsWith('control.global')) return fail('PLATFORM_ROLE_REQUIRED');
  if (!authority.permissionsByCompany) return fail('AUTHORITY_SCHEMA_REQUIRED',503);
  const targets=new Set<number>();
  if(api==='company') for(const key of ['profile','azolik_ruxsatlari']) { const id=positive(url.searchParams.get(key)); if(id)targets.add(id); }
  const filtrKompaniya=[...String(b.filtr||'').matchAll(/(?:^|&)kompaniya_id=eq\.(\d+)(?=&|$)/g)].map(m=>m[1]);
  for (const key of ['kompaniya_id','company_id','tenant_id']) {
    for (const v of [b[key], ...url.searchParams.getAll(key), ...filtrKompaniya]) { const id=positive(v); if (id) targets.add(id); }
  }
  const filter=String(b.filtr||'');
  const companyFilter=filter.match(/(?:^|&)kompaniya_id=eq\.(\d+)(?=&|$)/);
  if (companyFilter) targets.add(Number(companyFilter[1]));
  /* Foto lenta va grafikning tomon ko'rinishi: obyekt QARSHI tomonniki, grantni RPC tekshiradi (_shared/tomon-oqish.ts). */
  const tomonOynasi=ozKompaniyaOqishi(api,ctx.request.method,url.searchParams);
  // Resolve entity ownership even if a caller also supplies an allowed company_id.
  const entities:Record<string,string>={obyekt_id:'t2_obyekt',obyekt:'t2_obyekt',loyiha_id:'t2_loyiha',qator_id:'t2_qator',akt_id:'t2_akt',job_id:'t2_f2_import_job',document_id:'t2_document_registry',azolik_id:'t2_azolik'};
  /* Ikki kompaniya orasidagi amallarning aniq ro'yxati: obyekt/akt qarshi tomonniki — aloqa va grantni RPC tekshiradi (_shared/tomon-nishon.ts). */
  if (hamkorYozuviYopiq(api,ctx.request.method,b,ctx.env.HAMKOR_YOZISH)) return Response.json({ok:false,code:'PERMISSION_DENIED',sabab:'HAMKOR_YOZISH_YOPIQ',error:'Pudratchi obyektiga so‘rovsiz yozish hali ochilmagan. Pudratchi sinov so‘rovi yuborsin, javobni o‘sha so‘rovda yozasiz.'},{status:403});
  const qarshiTomon=qarshiTomonKalitlari(api,ctx.request.method,b,url.searchParams,ctx.env.HAMKOR_YOZISH);
  for (const [key,table] of Object.entries(entities)) {
    if (qarshiTomon.has(key)) continue;
    const filterId=filter.match(new RegExp(`(?:^|&)${key}=eq\\.(\\d+)(?=&|$)`))?.[1];
    const id=positive(b[key] ?? url.searchParams.get(key) ?? filterId); if (!id || (tomonOynasi && key==='obyekt_id')) continue;
    try {
      const r=await fetch(supabaseBaseUrl(ctx.env.SUPABASE_URL)+`/rest/v1/${table}?id=eq.${id}&select=kompaniya_id&limit=1`,{headers:{apikey:ctx.env.SUPABASE_KEY,Authorization:'Bearer '+ctx.env.SUPABASE_KEY}});
      if (!r.ok) return fail('SCOPE_UNAVAILABLE',503);
      const rows=await r.json() as {kompaniya_id:number}[]; const company=positive(rows[0]?.kompaniya_id);
      if (!company) return fail('TARGET_SCOPE_INVALID'); targets.add(company);
    } catch { return fail('SCOPE_UNAVAILABLE',503); }
  }
  const qolgan=await qolganNishonlar(ctx.env,entities,b,url.searchParams,filter); // yuqoridagi halqa har kalitdan birinchisini oladi
  if (typeof qolgan==='string') return fail(qolgan,qolgan==='SCOPE_UNAVAILABLE'?503:403); qolgan.forEach(k=>targets.add(k));
  const candidates=targets.size?[...targets]:(authority.kompaniyalar??[]).map(a=>a.kompaniya_id);
  /* Subpudratchi prorabi kelishuvdan tug'ilgan obyektda hajmni ko'radi, narxni emas (_shared/oyna-narx.ts). */
  const oyna=await oynaNarxCheklov(ctx.env,authority,{api,method:ctx.request.method,ruxsat:permission,tana:b,q:url.searchParams});
  if (oyna!=='ok'&&oyna!=='niqob') return oynaRad(oyna);
  // |b (masalan naryad «bajarildi»: self.work.write YOKI smeta.write): bitta ruxsat tanlanadi — hamma nishon kompaniyada bor bo'lgani, aks holda birinchisi (rad).
  if (permission.includes('|')) { const alt=permission.split('|'); const talab=permission; const yopiq=candidates.some(id=>muqobilRadmi(talab,authority.explicitDenialsByCompany?.[id])); permission=(yopiq?undefined:alt.find(p=>candidates.every(id=>authority.permissionsByCompany![id]?.includes(p))))??alt[0]; }
  // Missing scope may never pick a more privileged company. All possible targets must permit it.
  /* Yagona istisno: haydovchi (bu ruxsati yo'q) O'ZI yuklagan ish suratini qayta ochadi — faqat shu hujjat, rol granti emas (_shared/oz-ish-surati.ts). Qolganini keyingi qator hal qiladi. */
  if (api==='hujjat-ol' && ctx.request.method==='GET' && !(candidates.length && candidates.every(id=>authority.permissionsByCompany![id]?.includes(permission)))) {
    const oz = await ozSuratmi(ctx.env,authority,Number(url.searchParams.get('id')));
    if (oz===null) return fail('SCOPE_UNAVAILABLE',503);
    if (oz) return ctx.next();
  }
  if (!candidates.length || !candidates.every(id=>authority.permissionsByCompany![id]?.includes('company.read')&&authority.permissionsByCompany![id]?.includes(permission))) return fail('PERMISSION_DENIED');
  // T4: modul holati keshlangan vakolat ichida (qo'shimcha so'rov yo'q). Faqat yozish; o'qish va PTO yadrosi ochiq.
  const modul=yopiqModul(permission,candidates,authority.modullarOffByCompany);
  if (modul) return Response.json({ok:false,code:'MODULE_DISABLED',modul,error:'Bu modul ish joyingizda o‘chirilgan. Uni Kompaniya → Modullar bo‘limida yoqish mumkin.'},{status:403});
  // General AI/GAS can aggregate several domains. Explicitly restricted staff cannot use it to bypass a deny.
  if (['agent-ish','agent-control','ai-savol','ai-parse','smeta-ai','smeta-narx-agent'].includes(api)) {
    const readOnly=['savol','kasb_savol','suhbat_sync','suhbat_page','veb_tahlil','veb_ol','rivojlanish_tahlil','qadam_taklif','bilim_yigish','royxat','ol','holat'];
    const mayAct=(api==='agent-control'||api==='agent-ish')&&ctx.request.method!=='GET'&&!readOnly.includes(String(b.amal||b.action||''));
    if(candidates.some(id=>(authority.explicitDenialsByCompany?.[id]??[]).some(p=>p.endsWith('.read')||mayAct))) return fail('SCOPED_AI_REQUIRED');
  }
  if (oyna==='niqob') {
    if (!['sb','kesh','sb-yoz'].includes(api)) ctx.data.roleAuthority=oynaTorayt(authority); // bu uchtasi huquqni o'zi qayta tekshiradi: qator va javob niqobi yetadi
    return niqobJavob(await ctx.next());
  }
  if (targets.size===1) {
    const companyRole=authority.kompaniyalar?.find(a=>a.kompaniya_id===[...targets][0])?.rol;
    if (companyRole) ctx.data.roleAuthority={...authority,rol:companyRole};
  }
  return ctx.next();
};

/** 503 AUTHORITY_UNAVAILABLE (kodi o'zgarmagan) + `sekin`: DB muddatida javob bermadi. */
const sekin = () => Response.json({ok:false,code:'AUTHORITY_UNAVAILABLE',sekin:true,error:'Server sekin javob beryapti.'},{status:503,headers:{'Cache-Control':'no-store','Retry-After':'1'}});

/** WebView cookie (api/mobil/web-kirish) is bound to the enrolled device: re-verified on EVERY request, so revoking the device
 *  revokes the web session; 2 h sliding refresh. Normal cookies / Bearer requests pass straight through. */
export const onRequest: PagesFunction<Env> = async ctx => {
  const gate = await webGate(ctx.request, ctx.env).catch(() => ({ deny: true as const, xato: undefined }));
  // Baza javob bermadi: qurilma bekor qilingan EMAS. 401 bo'lsa ilova butun sahifani qayta ochadi va rasmlar hech qachon oxirigacha yuklanmaydi.
  if (gate?.deny && gate.xato) return Response.json({ ok: false, code: 'AUTHORITY_UNAVAILABLE', error: 'Server vaqtincha javob bermadi. Birozdan so‘ng qayta urining.' }, { status: 503, headers: { 'Cache-Control': 'no-store', 'Retry-After': '2' } });
  if (gate?.deny) return Response.json({ ok: false, code: 'AUTH_REQUIRED', error: 'Tizimga qayta kiring.' }, { status: 401, headers: { 'Cache-Control': 'no-store' } });
  /* Veb sessiyalar: egasi yopgan sessiya (Sozlamalar → Xavfsizlik) shu yerda to'xtaydi; yangi sessiya ro'yxatga olinadi.
   * Tekshiruv 60 s keshlanadi (_shared/veb-seans.ts); migratsiya qo'llanmagan bo'lsa — o'zgarishsiz. */
  const oldindan = vakolatOldindan(ctx);
  const veb = await vebSeansTekshir(ctx.request, ctx.env).catch(() => 'ok' as const);
  if (veb === 'bekor') return yaroqsizSessiyaJavob();
  if (veb === 'xato') return fail('AUTHORITY_UNAVAILABLE', 503);
  /* Ilova / bot / Mini App sessiyasi (`doira: 'azolik'`): superadmin begona kompaniya raqami bilan ham faqat o'z a'zoliklarida. */
  const doira = await azolikDarvoza(ctx.request, ctx.env);
  if (doira) return doira;
  const res = await inner(ctx, oldindan);
  // «Hujjat doim tayyor»: javob qaytgach fonda navbatdan bitta hujjat (functions/_shared/hujjat-fon.ts). Javobga ta'sir qilmaydi.
  fondaYangila(ctx as never, new URL(ctx.request.url).pathname.split('/').filter(Boolean).at(-1) || '', res.status);
  if (!gate || !gate.refresh) return res;
  const h = new Headers(res.headers); h.append('Set-Cookie', gate.refresh);
  return new Response(res.body, { status: res.status, statusText: res.statusText, headers: h });
};
