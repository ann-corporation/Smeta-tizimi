/**
 * NAZORAT o'qish vositalari (yordamchi va MCP uchun BITTA hisob): sahifalar chaqiradigan RPC/o'qishlar, o'sha chegara tekshiruvi va o'sha sof funksiyalar.
 * Bu yerda ikkinchi formula yo'q. Javob: avval xulosa, keyin raqamlar (noma'lum = null, 0 emas), sahifa havolasi. Faqat o'qiydi.
 * Ruxsat sahifadagi bilan bir xil: ruxsatsiz rolga summa berilmaydi. Server javobi chala bo'lsa - «noma'lum», hech qachon «hammasi joyida».
 */
import { pulMatni } from '../../format-yagona';
import { ilovaModuli } from '../../ilova/ilovalar';
import { imzoNazoratTahlil } from '../../imzo/nazorat';
import { kechikishHisobla } from '../../nazorat-2/kechikish';
import { materialHisobla, type ArzonHolat } from '../../nazorat-2/material';
import { oyHisobla, oyUlushlari } from '../../nazorat-2/oy';
import { grafikShaklmi, kechikishShaklmi, materialShaklmi, oyShaklmi } from '../../nazorat-2/shakl';
import { jamla, ptoQarzTekshir, type PtoHujjatTur } from '../../pto-nazorat/shakl';
import { qotganHisobla } from '../../pul-va-zarar/qotgan';
import { qotganShaklmi, zararShaklmi } from '../../pul-va-zarar/shakl';
import { zararHisobla } from '../../pul-va-zarar/zarar';
import { juftXaritasi, sinonimXaritasi } from '../../taminot-nazorat/bir-c';
import { nazoratHisobla, QOIDA } from '../../taminot-nazorat/hisob';
import { bittaNds, narxBiriktir, type Kuzatuv } from '../../taminot-nazorat/kuzatuv';
import { narxsizSabablari } from '../../taminot-nazorat/narxsiz-sabab';
import { realNarxTopuvchi, yopishTahlili } from '../../taminot-nazorat/solishtirma';
import { davrBoshi } from '../../taminot-nazorat/statistika';
import { kirimlarOqi, kuzatuvQatorlari, STORNO, stornoIdlar, yopilganQatorlarOqi, type Oqi } from '../../taminot-nazorat/yuklash';
import type { NazoratNom } from './intent';

export type NazoratMatn = (uz: string, ru: string, qiymatlar?: Record<string, string | number>) => string;
export type NazoratCtx = {
  kompaniyaId: number; actorId: number; bugun: string; superadmin?: boolean; text: NazoratMatn;
  rpc: (nom: string, args: Record<string, unknown>) => Promise<{ status: number; data: unknown }>;
  oqi: Oqi; ruxsat: (capability: string) => boolean;
};
export type Raqam = { nom: string; qiymat: number | null; birlik: 'som' | 'ta' | 'kun' };
export type NazoratJavobi = {
  holat: 'tayyor' | 'rad' | 'nomalum'; xulosa: string; raqamlar: Raqam[]; qatorlar: string[]; izohlar: string[];
  manba: { rpc: string[]; yol: string; nom: string };
};

/** Sahifaning o'zi talab qiladigan capability lar (`dataPermission` bilan bir xil - testda solishtiriladi). */
export const NAZORAT_RUXSAT: Record<NazoratNom, readonly string[]> = {
  pul_qotgan: ['financial.read'], obyekt_zarar: ['financial.read'], kim_kechiktiryapti: ['financial.read'], material_farq: ['financial.read'], oy_kerak: ['financial.read'],
  taminot_narx: ['document.read'], imzo_nazorat: ['document.read'], pto_qarz: ['document.read', 'smeta.read'],
};
/** Moliya ilovasi o'chirilgan kompaniyada bu ko'rinishlar sahifada ham yopiq. */
const MOLIYA: readonly NazoratNom[] = ['pul_qotgan', 'obyekt_zarar', 'kim_kechiktiryapti', 'material_farq', 'oy_kerak'];
const SAHIFA: Record<NazoratNom, [string, string, string]> = {
  pul_qotgan: ['/admin/moliya?tab=qotgan', 'Pul qayerda qotgan', 'Где застряли деньги'],
  obyekt_zarar: ['/admin/moliya?tab=zarar', 'Qaysi obyekt zararda', 'Какие объекты в убытке'],
  kim_kechiktiryapti: ['/admin/moliya?tab=kechikish', 'Kim kechiktiryapti', 'Кто задерживает'],
  material_farq: ['/admin/moliya?tab=material', 'Material: smeta va haqiqat', 'Материалы: смета и факт'],
  oy_kerak: ['/admin/moliya?tab=oy', 'Bu oy nima kerak', 'Что нужно в этом месяце'],
  taminot_narx: ['/admin/taminot-nazorat', 'Ta’minot nazorati', 'Контроль снабжения'],
  imzo_nazorat: ['/admin/imzo?bolim=nazorat', 'Imzo nazorati', 'Контроль подписей'],
  pto_qarz: ['/admin/hujjat-nazorat', 'PTO hujjat qarzi', 'Долг ПТО по документам'],
};

class Rad extends Error {}
class Nomalum extends Error {}

export async function nazoratOqi(ctx: NazoratCtx, nom: NazoratNom): Promise<NazoratJavobi> {
  const { text } = ctx;
  const [yol, uz, ru] = SAHIFA[nom];
  const manba = { rpc: [] as string[], yol, nom: text(uz, ru) };
  const bosh = (holat: NazoratJavobi['holat'], xulosa: string): NazoratJavobi => ({ holat, xulosa, raqamlar: [], qatorlar: [], izohlar: [], manba });
  const rad = () => bosh('rad', text('Bu ma’lumotni ko‘rishga ruxsatingiz yo‘q.', 'Нет доступа к этим данным.'));
  if (!NAZORAT_RUXSAT[nom].every((p) => ctx.ruxsat(p))) return rad();
  const rpc = async (fn: string, args: Record<string, unknown>): Promise<unknown> => {
    if (!manba.rpc.includes(fn)) manba.rpc.push(fn);
    const r = await ctx.rpc(fn, args).catch(() => null);
    const code = (r?.data as { code?: unknown } | null)?.code;
    if (r?.status === 403 || code === 'RUXSAT_YOQ') throw new Rad();
    if (!r || r.status >= 300) throw new Nomalum();
    return r.data;
  };
  try {
    if (MOLIYA.includes(nom) && !ctx.superadmin) {
      // Holatni o'qib bo'lmasa - sahifa darvozasi kabi o'tkaziladi (bu ruxsat emas, ilova chegarasi).
      const h = await ctx.rpc('t2_modul_holat_v1', { p_kompaniya_id: ctx.kompaniyaId, p_actor_id: ctx.actorId }).catch(() => null);
      const xs = (h?.data as { modullar?: Array<{ kod?: string; holat?: string }> } | null)?.modullar;
      if (Array.isArray(xs) && xs.some((m) => m.holat === 'off' && m.kod === ilovaModuli('moliya'))) {
        return bosh('rad', text('Moliya ilovasi bu kompaniyada o‘chirilgan.', 'Приложение «Финансы» отключено в этой компании.'));
      }
    }
    return await KORINISH[nom]({ ctx, rpc, bosh });
  } catch (e) {
    if (e instanceof Rad) return rad();
    return bosh('nomalum', text('Manbani hozir tekshirib bo‘lmadi - natija noma’lum.', 'Источник сейчас недоступен - результат неизвестен.'));
  }
}

type Ish = { ctx: NazoratCtx; rpc: (fn: string, args: Record<string, unknown>) => Promise<unknown>; bosh: (holat: NazoratJavobi['holat'], xulosa: string) => NazoratJavobi };
const kesh = (i: Ish) => ({ p_kompaniya_id: i.ctx.kompaniyaId, p_actor_id: i.ctx.actorId });
const shakl = <T,>(x: unknown, mi: (v: unknown) => v is T): T => { if (!mi(x)) throw new Nomalum(); return x; };
const toza = (s: string | null | undefined) => (s ?? '').replace(/[\r\n<>[\]*_`|]/g, ' ').trim().slice(0, 100);
const som = (m: NazoratMatn, x: number | null) => (x == null ? m('noma’lum', 'неизвестно') : `${pulMatni(x, 0)} ${m('so‘m', 'сум')}`);

const JOY_RU = { f2siz: 'Работы выполнены, Ф-2 не оформлена', f3siz: 'Ф-2 утверждена, Ф-3 не выставлена', tolanmagan: 'Ф-3 выставлена, заказчик не оплатил', material: 'Материал получен, не списан', avans: 'Аванс субподрядчику без акта' } as const;

async function pulQotgan(i: Ish): Promise<NazoratJavobi> {
  const { text: m, bugun } = i.ctx;
  const n = qotganHisobla(shakl(await i.rpc('t2_kesh_pul_qotgan_v1', kesh(i)), qotganShaklmi), bugun);
  const nomalumBor = n.joylar.slice(0, 3).some((j) => j.summa == null);
  const ru = n.buyurtmachida > 0 ? `Ещё не получено от заказчика: ${som(m, n.buyurtmachida)}.`
    : nomalumBor ? 'Сколько денег застряло, пока сказать нельзя: не хватает данных.' : 'У заказчика застрявших денег не найдено.';
  const j = i.bosh('tayyor', m([n.bosh, n.ikkinchi, n.ogoh].filter(Boolean).join(' '), ru));
  j.raqamlar = n.joylar.map((x) => ({ nom: m(x.nom, JOY_RU[x.id]), qiymat: x.id === 'avans' ? x.qqsBilan : x.summa, birlik: 'som' }));
  j.qatorlar = n.joylar.filter((x) => x.soni > 0).map((x) => `${m(x.nom, JOY_RU[x.id])}: ${x.soni}${x.top[0] ? `, ${m('eng kattasi', 'крупнейший')}: ${toza(x.top[0].nom)}` : ''}${x.kun != null ? `, ${x.kun} ${m('kun', 'дн.')}` : ''}`);
  j.izohlar = [m('Summalar QQS siz; subpudrat avansi QQS bilan va jamiga qo‘shilmaydi. Buyurtmachidagi pul (sotuv narxi) va ombordagi material (tannarx) bir-biriga qo‘shilmaydi.', 'Суммы без НДС; аванс субподрядчику — с НДС и в итог не входит. Деньги у заказчика и материал на складе не складываются.')];
  return j;
}

async function obyektZarar(i: Ish): Promise<NazoratJavobi> {
  const { text: m } = i.ctx;
  const n = zararHisobla(shakl(await i.rpc('t2_kesh_pul_zarar_v1', kesh(i)), zararShaklmi));
  const hisoblangan = n.obyektlar.length - n.nomalumSoni;
  const ru = n.zararSoni ? `В убытке объектов: ${n.zararSoni}, всего ${som(m, n.zararJami)}.`
    : hisoblangan > 0 ? (n.nomalumSoni ? 'Среди посчитанных объектов убыточных нет.' : 'Убыточных объектов нет.') : 'Прибыль объектов пока посчитать нельзя.';
  const j = i.bosh('tayyor', m([n.bosh, n.ikkinchi].filter(Boolean).join(' '), ru));
  j.raqamlar = [
    { nom: m('Zararda (obyekt)', 'В убытке (объектов)'), qiymat: hisoblangan > 0 ? n.zararSoni : null, birlik: 'ta' },
    { nom: m('Jami zarar', 'Суммарный убыток'), qiymat: hisoblangan > 0 ? n.zararJami : null, birlik: 'som' },
    { nom: m('Hisoblab bo‘lmaydigan obyekt', 'Объектов без расчёта'), qiymat: n.nomalumSoni, birlik: 'ta' },
  ];
  j.qatorlar = n.obyektlar.filter((o) => o.holat !== 'foyda').slice(0, 8).map((o) => `${toza(o.nom)}: ${o.holat === 'zarar'
    ? `${som(m, o.foyda)}${o.sabablar[0] ? ` — ${m(o.sabablar[0].nom, o.sabablar[0].nom)} (${som(m, o.sabablar[0].summa)})` : ''}`
    : `${m('noma’lum', 'неизвестно')} — ${o.yetishmaydi ?? ''}`}`);
  return j;
}

async function kechikish(i: Ish): Promise<NazoratJavobi> {
  const { text: m } = i.ctx;
  const x = shakl(await i.rpc('t2_kesh_pul_kechikish_v1', kesh(i)), kechikishShaklmi);
  const n = kechikishHisobla(x);
  const ru = x.jami.kechikkan > 0 ? `Просрочено дел: ${x.jami.kechikkan}, виновных сторон: ${x.jami.kim_soni}.`
    : x.jami.sanasiz > 0 ? 'Просроченных дел не найдено, но у части дел не указана дата.' : x.jami.ochiq > 0 ? `Никто не задерживает: открытых дел ${x.jami.ochiq}.` : 'Открытых дел нет.';
  const j = i.bosh('tayyor', m([n.bosh, n.ikkinchi].filter(Boolean).join(' '), ru));
  j.raqamlar = [
    { nom: m('Kechikkan ish', 'Просрочено'), qiymat: x.jami.kechikkan, birlik: 'ta' },
    { nom: m('Ochiq ish', 'Открыто'), qiymat: x.jami.ochiq, birlik: 'ta' },
    { nom: m('Sanasi yo‘q ish', 'Без даты'), qiymat: x.jami.sanasiz, birlik: 'ta' },
  ];
  j.qatorlar = n.kimlar.filter((k) => k.kechikkan > 0).slice(0, 8).map((k) => `${toza(k.nom)}: ${k.kechikkan} ${m('ta', 'дел')}, ${m('eng uzoq', 'дольше всего')} ${k.engKun} ${m('kun', 'дн.')}${k.ishlar[0] ? ` — ${toza(k.ishlar[0].bosqich)}` : ''}`);
  j.izohlar = n.izohlar;
  return j;
}

/** Arzon yopilgan F-2: sahifadagi bilan bir xil o'qishlar va `yopishTahlili`. Ruxsat yoki o'qish yetmasa - «tekshirib bo'lmadi». */
async function arzonYopilgan(i: Ish): Promise<ArzonHolat> {
  const { ctx } = i;
  if (!['narx.read', 'f2.read', 'smeta.read', 'document.read'].every((p) => ctx.ruxsat(p))) return { tur: 'xato' };
  try {
    const kuz = await kuzatuvlar(ctx);
    if (!kuz) return { tur: 'xato' };
    if (!kuz.length) return { tur: 'narx_yoq' };
    const om = await ctx.oqi<{ id: number }>({ jadval: 't2_sklad_mustaqil', filtr: `kompaniya_id=eq.${ctx.kompaniyaId}&holat=eq.faol`, ustunlar: 'id', tartib: 'id.asc', limit: 1 });
    if (!om.ok) return { tur: 'xato' };
    let lugat: Parameters<typeof sinonimXaritasi>[0] = [];
    if (om.qatorlar?.[0]) {
      const l = await i.rpc('t2_ombor_lugat_royxat_v1', { ...kesh(i), p_sklad_id: om.qatorlar[0].id, p_tur: 'material', p_limit: 1000 }).catch(() => null) as { qatorlar?: unknown } | null;
      if (Array.isArray(l?.qatorlar)) lugat = l.qatorlar as typeof lugat;
    }
    const q = await yopilganQatorlarOqi(ctx.oqi, ctx.kompaniyaId);
    return q.ok ? { tur: 'tayyor', d: yopishTahlili(q.d, realNarxTopuvchi(kuz), sinonimXaritasi(lugat)) } : { tur: 'xato' };
  } catch { return { tur: 'xato' }; }
}

async function kuzatuvlar(ctx: NazoratCtx): Promise<Kuzatuv[] | null> {
  const s = await ctx.oqi<{ id: number; c11_storno_of_id: number | null }>({ jadval: 't2_sklad_harakat', filtr: STORNO(ctx.kompaniyaId), ustunlar: 'id,c11_storno_of_id', tartib: 'id.desc', limit: 5000 });
  if (!s.ok) return null;
  const r = await kuzatuvQatorlari(ctx.oqi, ctx.kompaniyaId, stornoIdlar(s.qatorlar!));
  return r.ok ? r.d : null;
}

const FARQ_RU = { ortiq_sarf: 'Списано сверх нормы', ortiq_olingan: 'Получено сверх сметы', kam_sarf: 'Работа выполнена, материал списан не полностью', faktsiz: 'Материал списан без записанной работы' } as const;

async function materialFarq(i: Ish): Promise<NazoratJavobi> {
  const { text: m } = i.ctx;
  const x = shakl(await i.rpc('t2_kesh_pul_material_farq_v1', kesh(i)), materialShaklmi);
  const arzon = await arzonYopilgan(i);
  const n = materialHisobla(x, arzon);
  const zarar = arzon.tur === 'tayyor' ? arzon.d.zarar : null;
  const ru = [zarar != null && zarar > 0 ? `В Ф-2 материал закрыт дешевле реальной цены: убыток ${som(m, zarar)}.` : null,
    ...n.bolimlar.filter((b) => (b.r.summa ?? 0) > 0).map((b) => `${FARQ_RU[b.id]}: ${som(m, b.r.summa)}.`)].filter(Boolean).join(' ')
    || 'Крупных денежных расхождений не посчитано (часть данных может отсутствовать).';
  const j = i.bosh('tayyor', m([n.bosh, n.ikkinchi].filter(Boolean).join(' '), ru));
  j.raqamlar = [
    { nom: m('F-2 da arzon yopilgan (zarar)', 'Закрыто в Ф-2 дешевле (убыток)'), qiymat: zarar, birlik: 'som' },
    ...n.bolimlar.map((b): Raqam => ({ nom: m(b.nom, FARQ_RU[b.id]), qiymat: b.r.summa, birlik: 'som' })),
  ];
  j.qatorlar = [
    ...(arzon.tur === 'tayyor' ? arzon.d.arzon.slice(0, 5).map((s) => `${toza(s.nomi)}: ${m('aktda', 'в акте')} ${som(m, s.narx)}, ${m('haqiqiy', 'реально')} ${som(m, s.real.narx)}, ${m('zarar', 'убыток')} ${som(m, s.zarar)}`) : []),
    ...n.bolimlar.filter((b) => b.r.soni > 0).map((b) => `${m(b.nom, FARQ_RU[b.id])}: ${b.r.soni} ${m('ta material', 'материалов')}`),
  ];
  j.izohlar = n.izohlar;
  return j;
}

const BOLAK_RU = { material: 'Закупка материалов', ish_haqi: 'Зарплата', mashina: 'Техника', qarz: 'Долг поставщикам' } as const;

async function oyKerak(i: Ish): Promise<NazoratJavobi> {
  const { text: m, bugun } = i.ctx;
  let g = shakl(await i.rpc('t2_kesh_pul_grafik_v1', kesh(i)), grafikShaklmi);
  // Server bir chaqiruvda ulgurganini keshlaydi (sahifadagidek davom etamiz); 4 tadan ortiq urinilmaydi, qolgani izohda aytiladi.
  for (let n = 0; n < 3 && g.qolgan_soni > 0; n++) {
    const y = shakl(await i.rpc('t2_kesh_pul_grafik_v1', kesh(i)), grafikShaklmi);
    const ilgari = y.qolgan_soni < g.qolgan_soni; g = y;
    if (!ilgari) break;
  }
  const u = oyUlushlari(g, bugun);
  const x = shakl(await i.rpc('t2_kesh_pul_oy_kerak_v1', { ...kesh(i), p_ulush: u.ulush, p_kech: u.kech }), oyShaklmi);
  const q = await i.rpc('t2_kesh_pul_qotgan_v1', kesh(i)).catch((e) => { if (e instanceof Rad) throw e; return null; });
  const n = oyHisobla(x, u, qotganShaklmi(q) ? q : null);
  const ru = n.kerak == null ? 'Сколько денег нужно в этом месяце, неизвестно (нет графика или цен).'
    : `До конца месяца нужно не менее ${som(m, n.kerak)}. Ожидаемый долг заказчика: ${som(m, n.kutilgan)}; не хватает: ${som(m, n.yetmaydi)}.`;
  const j = i.bosh('tayyor', m([n.bosh, n.ikkinchi].filter(Boolean).join(' '), ru));
  j.raqamlar = [
    { nom: m('Shu oyga kerak', 'Нужно в этом месяце'), qiymat: n.kerak, birlik: 'som' },
    { nom: m('Buyurtmachidan kutilmoqda', 'Ожидается от заказчика'), qiymat: n.kutilgan, birlik: 'som' },
    { nom: m('Yetmaydi', 'Не хватает'), qiymat: n.yetmaydi, birlik: 'som' },
    ...n.bolaklar.map((b): Raqam => ({ nom: m(b.nom, BOLAK_RU[b.id]), qiymat: b.summa, birlik: 'som' })),
  ];
  j.izohlar = [...n.bolaklar.flatMap((b) => (b.ogoh ? [`${m(b.nom, BOLAK_RU[b.id])}: ${b.ogoh}`] : [])), ...n.izohlar];
  return j;
}

async function taminotNarx(i: Ish): Promise<NazoratJavobi> {
  const { ctx } = i; const { text: m, kompaniyaId: k } = ctx;
  const kirim = await kirimlarOqi(ctx.oqi, k);
  if (!kirim.ok) throw new Nomalum();
  const narxRuxsat = ctx.ruxsat('narx.read');
  const kuz = narxRuxsat ? await kuzatuvlar(ctx) : [];
  if (!kuz) throw new Nomalum();
  // Sahifaning standart davri: oxirgi 12 oy, butun kompaniya.
  const dan = davrBoshi(ctx.bugun, '12');
  const davrda = narxBiriktir(kirim.d, kuz).filter((x) => !dan || x.sana >= dan);
  const nds = bittaNds(davrda);
  const n = nazoratHisobla(nds.kirimlar, {}, null);
  const narxli = narxRuxsat ? n.narxliSoni + nds.chetda : null;
  let juftlar: Parameters<typeof juftXaritasi>[0] = [];
  if (narxRuxsat) {
    const r = await i.rpc('t2_narx_nom_juft_royxat_v1', kesh(i)).catch(() => null) as { juftlar?: unknown } | null;
    if (Array.isArray(r?.juftlar)) juftlar = r.juftlar as typeof juftlar;
  }
  const sabab = narxRuxsat ? narxsizSabablari(davrda.filter((x) => x.narx == null), kuz, juftXaritasi(juftlar)) : null;
  const oshgan = n.taminotchilar.filter((t) => t.trend != null && t.trend >= QOIDA.kuzatuvFoiz).sort((a, b) => (b.trend as number) - (a.trend as number));
  const qimmat = n.taminotchilar.filter((t) => t.xulosa.kod === 'MUNTAZAM_QIMMAT');
  const narxsiz = narxli == null ? null : n.kirimSoni - narxli;
  const boshUz = narxli == null ? `So‘nggi 12 oyda ${n.kirimSoni} ta kirim; narxlarni ko‘rishga ruxsatingiz yo‘q.`
    : narxli === 0 ? `So‘nggi 12 oyda ${n.kirimSoni} ta kirimning hech birida narx yo‘q — ta’minotchilarni baholab bo‘lmaydi.`
      : `So‘nggi 12 oyda ${n.kirimSoni} ta kirimdan ${narxli} tasida narx bor. ${oshgan.length ? `Narxi oshgan ta’minotchi: ${oshgan.length} ta.` : 'Narxi oshgan ta’minotchi topilmadi.'}`;
  const boshRu = narxli == null ? `За 12 месяцев приходов: ${n.kirimSoni}; доступа к ценам нет.`
    : narxli === 0 ? `За 12 месяцев ни у одного из ${n.kirimSoni} приходов нет цены — оценить поставщиков нельзя.`
      : `За 12 месяцев цена есть у ${narxli} из ${n.kirimSoni} приходов. Поставщиков с ростом цены: ${oshgan.length}.`;
  const j = i.bosh('tayyor', m(boshUz, boshRu));
  j.raqamlar = [
    { nom: m('Kirim (12 oy)', 'Приходов (12 мес.)'), qiymat: n.kirimSoni, birlik: 'ta' },
    { nom: m('Narxli', 'С ценой'), qiymat: narxli, birlik: 'ta' },
    { nom: m('Narxsiz', 'Без цены'), qiymat: narxsiz, birlik: 'ta' },
    { nom: m('Ortiqcha to‘langan (taxmin)', 'Переплата (оценка)'), qiymat: narxRuxsat ? n.ortiqcha.summa : null, birlik: 'som' },
  ];
  j.qatorlar = [
    ...(sabab ? ([[sabab.nomTopilmadi, 'shu nom bo‘yicha tizimda narx yo‘q', 'в системе нет цены по этому названию'], [sabab.sanaUzoq, 'narx bor, lekin kirimdan 3 oydan uzoq', 'цена есть, но дальше 3 месяцев от прихода'],
      [sabab.yozilmagan, '3 oy ichida narx bor, lekin kirimga yozilmagan', 'цена есть в пределах 3 месяцев, но не записана в приход'], [sabab.nomsiz, 'kirimda nom yoki birlik yozilmagan', 'в приходе не указано название или единица']] as const)
      .filter(([s]) => s > 0).map(([s, u, r]) => `${m('Narx yo‘q', 'Нет цены')}: ${s} — ${m(u, r)}`) : []),
    ...oshgan.slice(0, 6).map((t) => `${toza(t.nom)}: +${Math.round(t.trend as number)}% ${m('(birinchi oydan oxirgi oyga)', '(от первого месяца к последнему)')}`),
    ...qimmat.slice(0, 5).map((t) => `${toza(t.nom)}: ${m('boshqalardan muntazam qimmat', 'постоянно дороже других')}${t.ortachaFarq != null ? ` (+${Math.round(t.ortachaFarq)}%)` : ''}`),
  ];
  j.izohlar = [m('Narxlar QQS siz. Narxi yo‘q kirim — noma’lum, 0 emas. Ortiqcha to‘lov — buxgalteriya hisobi emas, taxmin.', 'Цены без НДС. Приход без цены — неизвестно, не 0. Переплата — оценка, не бухгалтерский расчёт.')];
  return j;
}

async function imzoNazorat(i: Ish): Promise<NazoratJavobi> {
  const { text: m } = i.ctx;
  const r = await i.rpc('t2_imzo_nazorat_v1', { p_actor_id: i.ctx.actorId, p_kompaniya_id: i.ctx.kompaniyaId, p_dan: null }) as Record<string, unknown> | null;
  const n = r && r.ok === true ? imzoNazoratTahlil(r, null) : null;
  if (!n) throw new Nomalum();
  const bekor = n.nusxalar.filter((x) => x.xulosa === 'bekor').length, ozgargan = n.nusxalar.length - bekor;
  const j = i.bosh('tayyor', m('Imzo kutayotgan: {k} ta. Chiqarilgandan keyin o‘zgargan nusxa: {o} ta, bekor qilingan: {b} ta.', 'Ждут подписи: {k}. Копий, изменённых после выдачи: {o}, отменённых: {b}.', { k: n.jami, o: ozgargan, b: bekor }));
  j.raqamlar = [
    { nom: m('Imzo kutayotgan', 'Ждут подписи'), qiymat: n.jami, birlik: 'ta' },
    { nom: m('O‘zgargan nusxa', 'Изменённые копии'), qiymat: ozgargan, birlik: 'ta' },
    { nom: m('Bekor qilingan nusxa', 'Отменённые копии'), qiymat: bekor, birlik: 'ta' },
    { nom: m('Tekshirilgan nusxa', 'Проверено копий'), qiymat: n.tekshirildi, birlik: 'ta' },
  ];
  j.qatorlar = [
    ...(n.kutmoqda ?? []).slice(0, 6).map((q) => `${toza(q.nom)}: ${toza(q.kim) || m('kim ekani yozilmagan', 'исполнитель не указан')}${q.kun != null ? `, ${q.kun} ${m('kun', 'дн.')}` : ''}`),
    ...n.nusxalar.slice(0, 6).map((x) => `${toza(x.turi)} ${toza(x.raqam)} — ${x.sarlavha}`),
  ];
  if (n.keyingi) j.izohlar = [m('Nusxalarning faqat birinchi qismi tekshirildi — davomi sahifada.', 'Проверена только первая часть копий — остальное на странице.')];
  return j;
}

const HUJJAT: Record<PtoHujjatTur, [string, string]> = {
  aosr: ['Yashirin ish akti (AOSR)', 'Акт скрытых работ (АОСР)'], ijro_sxema: ['Ijro sxemasi', 'Исполнительная схема'], laboratoriya: ['Laboratoriya bayonnomasi', 'Лабораторный протокол'],
  sinov: ['Sinov akti', 'Акт испытаний'], oraliq_qabul: ['Oraliq qabul akti', 'Акт промежуточной приёмки'],
};

async function ptoQarz(i: Ish): Promise<NazoratJavobi> {
  const { text: m } = i.ctx;
  const d = ptoQarzTekshir(await i.rpc('t2_kesh_pto_qarz_v1', { ...kesh(i), p_obyekt_id: null }));
  const tayyor = d.obyektlar.filter((o) => o.holat === 'tayyor');
  const tur = (t: PtoHujjatTur) => tayyor.map((o) => o.hujjatlar?.find((h) => h.tur === t));
  const son = (v: number | null) => (v == null ? m('noma’lum', 'неизвестно') : String(v));
  const yoq = jamla(tur('aosr'), 'yoq'), imzosiz = jamla(tur('aosr'), 'imzosiz');
  const j = i.bosh('tayyor', tayyor.length
    ? m('Yashirin ish aktlari: akti yo‘q ish — {y}, imzosiz akt — {s} ({n} ta obyekt hisoblangan).', 'Акты скрытых работ: работ без акта — {y}, актов без подписи — {s} (посчитано объектов: {n}).', { y: son(yoq), s: son(imzosiz), n: tayyor.length })
    : m('Hujjat qarzi hali hisoblanmagan — noma’lum.', 'Долг по документам ещё не посчитан — неизвестно.'));
  j.raqamlar = [
    { nom: m('AOSR yo‘q ish', 'Работ без АОСР'), qiymat: yoq, birlik: 'ta' },
    { nom: m('Imzosiz AOSR', 'АОСР без подписи'), qiymat: imzosiz, birlik: 'ta' },
    { nom: m('Sanasiz AOSR', 'АОСР без даты'), qiymat: jamla(tur('aosr'), 'sanasiz'), birlik: 'ta' },
    { nom: m('Hisoblanmagan obyekt', 'Объектов не посчитано'), qiymat: d.hisoblanmoqda_soni, birlik: 'ta' },
  ];
  j.qatorlar = (Object.keys(HUJJAT) as PtoHujjatTur[]).map((t) => `${m(...HUJJAT[t])}: ${m('yo‘q', 'нет')} ${son(jamla(tur(t), 'yoq'))}, ${m('sanasiz', 'без даты')} ${son(jamla(tur(t), 'sanasiz'))}, ${m('imzosiz', 'без подписи')} ${son(jamla(tur(t), 'imzosiz'))}, ${m('skansiz', 'без скана')} ${son(jamla(tur(t), 'skansiz'))}`);
  if (d.hisoblanmoqda_soni) j.izohlar = [m('Ba’zi obyektlar hali hisoblanmagan — sonlar to‘liq emas.', 'Часть объектов ещё не посчитана — числа неполные.')];
  return j;
}

const KORINISH: Record<NazoratNom, (i: Ish) => Promise<NazoratJavobi>> = {
  pul_qotgan: pulQotgan, obyekt_zarar: obyektZarar, kim_kechiktiryapti: kechikish, material_farq: materialFarq, oy_kerak: oyKerak,
  taminot_narx: taminotNarx, imzo_nazorat: imzoNazorat, pto_qarz: ptoQarz,
};

/** Javob matni: xulosa, raqamlar, qatorlar, izoh, manba (sahifa va o'qish funksiyasi). */
export function nazoratMatni(j: NazoratJavobi, m: NazoratMatn): string {
  const qiymat = (r: Raqam) => (r.birlik === 'som' ? som(m, r.qiymat) : r.qiymat == null ? m('noma’lum', 'неизвестно') : String(r.qiymat));
  const manba = j.manba.rpc.length ? `\n\n${m('Manba', 'Источник')}: [${j.manba.nom}](${j.manba.yol}) (${j.manba.rpc.join(', ')})` : `\n\n[${j.manba.nom}](${j.manba.yol})`;
  return [`**${j.xulosa}**`, j.raqamlar.map((r) => `- ${r.nom}: ${qiymat(r)}`).join('\n'), j.qatorlar.map((q) => `- ${q}`).join('\n'), j.izohlar.join(' ')]
    .filter(Boolean).join('\n\n') + manba;
}
