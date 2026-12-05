/**
 * NARX DINAMIKASI F6 — Jarvis o'qish vositasi `narx_dinamika`.
 *   «Obyekt X da qolgan ish qancha qimmatlashadi?»  -> kutilayotgan o'sish (ustamasiz asosiy; ustamali — taxminiy)
 *   «Sement 20% oshsa foydamiz qancha kamayadi?»    -> sezgirlik = qolgan hajm x JORIY narx x foiz/100 (ustamasiz, QQS siz)
 *   «Qaysi resurslar narxi noma'lum?»               -> noma'lum narxli resurslar (baza narxda, qoldiq qiymati bo'yicha)
 *   «Sement narxi prognozi 2027-06 gacha»           -> «PROGNOZ» (chiziqli trend, >=3 oylik nuqta; fakt EMAS)
 * Manba: FAQAT `t2_narx_dinamika_v1` (kesh; jonli hisob/yozish YO'Q) va `t2_narx_davr_v1`. Raqamlar kodda hisoblanadi va formatlanadi
 * (src/lib/narx-dinamika/javob.ts) — model arifmetika qilmaydi, tool AI'siz ham (deterministik yo'l) ishlaydi. Noma'lum/yo'q = «ma'lumot yo'q», 0 EMAS.
 */
import type { RpcNatija } from '../agent-rpc';
import { qidiruvSozlari } from '../../../src/lib/jarvis/qidiruv-sozlari';
import { qamrovDaraja, kutilayotganOsish } from '../../../src/lib/narx-dinamika/hisob';
import {
  belgiliSom, foizMatni, nomalumRoyxat, paketTekshir, resursTanla, sezgirlikHisobla, somMatni, sonMatni,
} from '../../../src/lib/narx-dinamika/javob';
import { PROGNOZ_MIN_OY, prognozQur, type DavrNuqta } from '../../../src/lib/narx-dinamika/prognoz';
import type { NarxDinamikaPaket } from '../../../src/lib/narx-dinamika/tiplar';
import { jarvisHasPermission } from './authority';
import { resolveJarvisObject, type JarvisObjectScope, type JarvisReadRpc } from './object-scope';
import { jarvisText } from './reply-language';

export type NarxDinamikaIntent =
  | { tur: 'osish' }
  | { tur: 'nomalum' }
  | { tur: 'sezgirlik'; resurs: string[]; foiz: number }
  | { tur: 'prognoz'; resurs: string[]; tugash: string | null };

const source = 't2_narx_dinamika_v1';
const davrSource = 't2_narx_davr_v1';
const plain = (value: string) => value.replace(/[\r\n<>[\]*_\x60]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 160);

/** Yozuvchi/o'zgartiruvchi iboralar bu yerga KIRMAYDI (faqat o'qish). Qat'iy belgilar — boshqa vositalar bilan to'qnashmaslik uchun. */
export function narxDinamikaIntent(question: string): NarxDinamikaIntent | null {
  const q = question.toLowerCase().replace(/[’ʻʼ‘']/g, '');
  if (/kirit|qoy\b|yoz\b|ozgartir|saqla|bekor|yarat|внеси|измени|установи|сохрани|кирит|ўзгартир|ярат/u.test(q)) return null;
  const narx = /narx|нарх|цен[аыуе]|стоимост/u.test(q);
  const resurs = qidiruvSozlari(question).resurs;
  const foizM = /(-?\d+(?:[.,]\d+)?)\s*(?:%|foiz|фоиз|процент\w*)/u.exec(q);
  const tushish = /tushsa|arzonlas|kamaysa|pasaysa|камайса|арзонла|тушса|пасайса|снизит|подешев|упад|сниз/u.test(q);
  const oshish = /oshsa|oshib|oshdi|koʻtaril|kotaril|ortsa|ortib|qimmatlas|ошса|ошиб|кўтарил|қимматла|подорож|вырастет|вырасти|выросл|повысит|повыш/u.test(q);
  const tasir = /foyda|zarar|xarajat|tannarx|фойда|зарар|харажат|прибыл|затрат|убыт|маржа|себестоим/u.test(q);
  if (foizM && (oshish || tushish) && tasir && resurs.length) {
    const son = Number(foizM[1].replace(',', '.'));
    if (Number.isFinite(son) && son > 0 && son <= 1000) return { tur: 'sezgirlik', resurs, foiz: tushish && !oshish ? -son : son };
  }
  if (/prognoz|прогноз|bashorat|башорат/u.test(q) && narx && resurs.length) {
    const t = /(\d{4}-\d{2}(?:-\d{2})?)/.exec(q);
    return { tur: 'prognoz', resurs, tugash: t ? t[1] : null };
  }
  if (narx && /nomalum|номаълум|неизвестн|narxi yoq|narxsiz|без цен|нет цен/u.test(q) && /resurs|ресурс|material|материал/u.test(q)) return { tur: 'nomalum' };
  if (/qolgan|qoldiq|қолган|оставш|остаток/u.test(q) && /(?:^|[^\p{L}])(?:ish|иш)|работ/u.test(q) &&
      /qimmat|osish|osadi|қиммат|ўсиш|удорож|подорож|вырастет|подорожа/u.test(q)) return { tur: 'osish' };
  return null;
}

const fin = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

export async function narxDinamikaAnswer(rpc: JarvisReadRpc, scope: JarvisObjectScope, intent: NarxDinamikaIntent, men: RpcNatija | null) {
  const text = scope.text ?? jarvisText();
  const unavailable = { javob: text('Narx dinamikasini hozir tekshirib bo‘lmadi. Keyinroq qayta urinib ko‘ring.', 'Не удалось проверить динамику цен. Повторите запрос позже.') };
  const denied = { rad: true, javob: text('Narx dinamikasini ko‘rish uchun smetani o‘qish ruxsati kerak.', 'Для просмотра динамики цен нужен доступ к смете.') } as const;
  if (!jarvisHasPermission(men, scope.company, 'smeta.read')) return denied;
  const selected = await resolveJarvisObject(rpc, scope).catch(() => ({ tur: 'unavailable' as const }));
  if (selected.tur === 'denied') return denied;
  if (selected.tur === 'unavailable') return unavailable;
  if (selected.tur === 'noaniq') return { javob: text('Qaysi obyekt?', 'Какой объект?') + ' ' + selected.variantlar.map(row => plain(row.nom)).join(' · ') };
  if (selected.tur === 'yoq') return { javob: text('Qaysi obyektning narx dinamikasini ko‘ray? Obyekt nomini yozing.', 'Динамику цен какого объекта показать? Укажите название.') };
  const { id, nom } = selected.obyekt;
  const result = await rpc(source, { p_kompaniya_id: scope.company, p_actor_id: scope.actor, p_obyekt_id: id, p_resurs_limit: 300 }).catch(() => null);
  if (!result?.ok) return result?.status === 403 ? denied : unavailable;
  const d = result.data;
  if (d.ok !== true || d.obyekt_id !== id || (d.kesh !== 'toza' && d.kesh !== 'eskirgan' && d.kesh !== 'yoq')) return unavailable;
  const name = plain(nom);
  const yol = '/admin/holat/' + id;
  const dalil = { tur: 'narx-dinamika', id, rpc: source, yol, kesh: d.kesh };
  const link = '\n\n' + text('[Obyektni ochish]({url})', '[Открыть объект]({url})', { url: yol });
  if (d.kesh === 'yoq') {
    return { javob: text('**{name}** · narx dinamikasi hali hisoblanmagan (ma’lumot yo‘q). Obyekt sahifasidagi «Narx dinamikasi» bo‘limida yangilang.',
      '**{name}** · динамика цен ещё не рассчитана (данных нет). Обновите её в разделе «Динамика цен» объекта.', { name }) + link, dalil };
  }
  const paket = paketTekshir(d.paket);
  if (!paket) return unavailable;
  const sana = typeof d.hisob_sana === 'string' ? d.hisob_sana.slice(0, 10) : '';
  const eskirgan = d.kesh === 'eskirgan' ? text(' Hisob eskirgan (smeta/F2/narx keyin o‘zgargan) — yangilash tavsiya etiladi.', ' Расчёт устарел (смета/Ф-2/цены изменились) — рекомендуется обновить.') : '';
  const bosh = text('**{name}** · narx dinamikasi (hisob sanasi {sana}; QQS siz).', '**{name}** · динамика цен (дата расчёта {sana}; без НДС).', { name, sana }) + eskirgan;

  if (intent.tur === 'osish') return { javob: bosh + '\n\n' + osishMatni(paket, text) + link, dalil };
  if (intent.tur === 'nomalum') return { javob: bosh + '\n\n' + nomalumMatni(paket, text) + link, dalil };
  if (intent.tur === 'sezgirlik') return { javob: bosh + '\n\n' + sezgirlikMatni(paket, intent.resurs, intent.foiz, text) + link, dalil };
  // prognoz
  const tanlov = resursTanla(paket, intent.resurs);
  if (tanlov.tur === 'yoq') {
    return { javob: bosh + '\n\n' + text('Bu resurs narx dinamikasi ro‘yxatida topilmadi — prognoz uchun ma’lumot yo‘q.', 'Ресурс не найден в списке динамики цен — данных для прогноза нет.') + link, dalil };
  }
  if (tanlov.tur === 'kop') {
    return { javob: bosh + '\n\n' + text('Bir nechta mos resurs bor, qaysi biri? ', 'Подходит несколько ресурсов, какой именно? ') + tanlov.royxat.map(r => plain(r.nom ?? r.kod ?? r.kalit)).join(' · ') + link, dalil };
  }
  const r = tanlov.r; const rn = plain(r.nom ?? r.kod ?? r.kalit);
  if (!intent.tugash) {
    return { javob: bosh + '\n\n' + text('Prognoz qaysi sanagacha kerak? Loyiha tugash sanasini yozing (masalan 2027-06). Tizim tugash sanasini o‘ylab topmaydi.',
      'До какой даты нужен прогноз? Укажите дату окончания проекта (например 2027-06). Система дату не придумывает.') + link, dalil };
  }
  const davr = await rpc(davrSource, { p_kompaniya_id: scope.company, p_actor_id: scope.actor, p_kalit: r.kalit, p_birlik: r.birlik, p_oy_soni: 24 }).catch(() => null);
  if (!davr?.ok) return davr?.status === 403 ? denied : unavailable;
  if (davr.data.ok !== true || davr.data.kalit !== r.kalit || !Array.isArray(davr.data.oylar)) return unavailable;
  const nuqta: DavrNuqta[] = (davr.data.oylar as Array<Record<string, unknown>>).flatMap(o =>
    o && typeof o.oy === 'string' && fin(o.ortacha_narx) ? [{ oy: o.oy, ortacha_narx: o.ortacha_narx, n: fin(o.n) ? o.n : undefined }] : []);
  const p = prognozQur(nuqta, intent.tugash);
  const dalil2 = { ...dalil, davr: davrSource };
  if (!p.ok) {
    const sabab = p.sabab === 'KAM_NUQTA' ? text('prognoz uchun kamida {min} ta oylik kuzatuv kerak, hozir {n} ta (ma’lumot yetarli emas).',
        'для прогноза нужно минимум {min} месячных наблюдения, сейчас {n} (данных недостаточно).', { min: PROGNOZ_MIN_OY, n: p.oySoni })
      : p.sabab === 'TUGASH_NOTOGRI' ? text('tugash sanasi noto‘g‘ri (YYYY-MM).', 'неверная дата окончания (YYYY-MM).')
      : p.sabab === 'TUGASH_OTGAN' ? text('tugash sanasi oxirgi kuzatuvdan oldin — prognoz kerak emas.', 'дата окончания раньше последнего наблюдения — прогноз не нужен.')
      : text('trend manfiy narxga olib keladi — prognoz ishonchsiz, berilmadi.', 'тренд даёт неположительную цену — прогноз ненадёжен, не выдан.');
    return { javob: bosh + '\n\n' + rn + ': ' + text('PROGNOZ yo‘q — ', 'ПРОГНОЗА нет — ') + sabab + link, dalil: dalil2 };
  }
  const birlik = r.birlik ? ' / ' + plain(r.birlik) : '';
  const javob = text('**PROGNOZ** (fakt emas, oddiy chiziqli trend): {nom} narxi {tugash} oyiga taxminan {narx}{birlik}. Trend: {qiya} oyiga; {n} ta oylik nuqta ({dan} — {oxirgi}); R²: {rr}. Joriy narx: {joriy}{birlik}.',
    '**ПРОГНОЗ** (не факт, простой линейный тренд): цена {nom} к {tugash} около {narx}{birlik}. Тренд: {qiya} в месяц; {n} месячных точек ({dan} — {oxirgi}); R²: {rr}. Текущая цена: {joriy}{birlik}.',
    { nom: rn, tugash: p.tugash, narx: somMatni(p.narx), birlik, qiya: belgiliSom(p.qiyaOy), n: p.oySoni, dan: p.dan, oxirgi: p.oxirgi, rr: p.r2 === null ? '—' : sonMatni(p.r2, 2), joriy: somMatni(r.joriy_narx) });
  return { javob: bosh + '\n\n' + javob + link, dalil: dalil2 };
}

type Text = ReturnType<typeof jarvisText>;

function osishMatni(p: NarxDinamikaPaket, text: Text): string {
  const k = kutilayotganOsish(p);
  const daraja = qamrovDaraja(p);
  const lines = [
    text('- Qolgan ish narxi o‘sishi (ustamasiz, narxi ma’lum qism): {son}', '- Рост стоимости оставшихся работ (без накрутки, часть с известной ценой): {son}', { son: belgiliSom(k.ustamasiz) }),
    k.ustamali === null
      ? text('- Ustamali: hisoblanmadi (ustama yadrosi natija bermadi)', '- С накруткой: не рассчитано (ядро накрутки не дало результата)')
      : text('- Ustamali (TAXMINIY): {son}', '- С накруткой (ПРИБЛИЗИТЕЛЬНО): {son}', { son: belgiliSom(k.ustamali) }),
    text('- Joriy narxi noma’lum qism (baza narxda, yuqoridagi o‘sishga qo‘shilmagan): {son}{foiz}',
      '- Часть с неизвестной текущей ценой (в базовых ценах, в рост не включена): {son}{foiz}',
      { son: somMatni(k.nomalumQismBaza), foiz: k.nomalumQismFoiz === null ? '' : ' (' + foizMatni(k.nomalumQismFoiz) + ')' }),
  ];
  if (k.taxminiyResurs > 0) lines.push(text('- Indeks bahosidagi (taxminiy) narxli resurslar: {n} ta', '- Ресурсов с оценочной (приблизительной) ценой: {n}', { n: k.taxminiyResurs }));
  lines.push(daraja === 'toliq' ? text('- Qamrov: qolgan ish qiymatining barchasi uchun joriy narx ma’lum.', '- Охват: текущая цена известна для всей стоимости оставшихся работ.')
    : daraja === 'qisman' ? text('- Qamrov: qolgan ish qiymatining {foiz} qismi uchun joriy narx ma’lum — o‘sish faqat shu qism uchun.', '- Охват: текущая цена известна для {foiz} стоимости оставшихся работ — рост только для этой части.', { foiz: foizMatni(p.qamrov.malum_foiz) })
    : daraja === 'yoq' ? text('- Qamrov: hech bir resurs uchun joriy narx yo‘q — o‘sishni aytib bo‘lmaydi (ma’lumot yo‘q).', '- Охват: текущей цены нет ни у одного ресурса — рост назвать нельзя (данных нет).')
    : text('- Qamrov: qolgan ish qiymati 0 — ulush aniqlanmaydi.', '- Охват: стоимость оставшихся работ 0 — доля не определяется.'));
  return lines.join('\n');
}

function nomalumMatni(p: NarxDinamikaPaket, text: Text): string {
  const n = nomalumRoyxat(p);
  if (!n.qatorlar.length && n.jami === 0) return text('Qolgan ishda joriy narxi noma’lum resurs yo‘q.', 'В оставшихся работах нет ресурсов с неизвестной текущей ценой.');
  const bosh = text('Joriy narxi noma’lum resurslar: jami {jami} ta (ro‘yxatda {n} ta). Ularning qolgan ish qiymati (baza narxda): {son}.',
    'Ресурсов с неизвестной текущей ценой: всего {jami} (в списке {n}). Стоимость оставшихся работ по ним (в базовых ценах): {son}.', { jami: n.jami, n: n.royxatda, son: somMatni(n.nomalumBaza) });
  const rows = n.qatorlar.map(r => '- ' + plain(r.nom ?? r.kod ?? r.kalit) + (r.birlik ? ' (' + plain(r.birlik) + ')' : '') + ' — ' +
    text('qolgan {hajm}, baza qiymati {son}', 'осталось {hajm}, базовая стоимость {son}', { hajm: sonMatni(r.qoldiq_hajm, 3).replace(/,?0+$/, ''), son: somMatni(r.qoldiq_baza) }));
  const kes = n.jami > n.royxatda ? '\n' + text('Ro‘yxat kesilgan: eng kattalari ko‘rsatildi.', 'Список усечён: показаны крупнейшие.') : '';
  return bosh + '\n' + rows.join('\n') + kes;
}

function sezgirlikMatni(p: NarxDinamikaPaket, terms: string[], foiz: number, text: Text): string {
  const s = sezgirlikHisobla(p, terms, foiz);
  const nomi = terms.join(' ');
  if (s.tur === 'narx_nomalum') {
    const baza = s.resurslar.reduce((a, r) => a + r.qoldiq_baza, 0);
    return text('«{nomi}» uchun joriy narx noma’lum — sezgirlikni hisoblab bo‘lmaydi (ma’lumot yo‘q). Qolgan ish qiymati baza narxda: {son}. Avval narx kuzatuvini kiriting.',
      'Текущая цена «{nomi}» неизвестна — чувствительность рассчитать нельзя (данных нет). Остаток в базовых ценах: {son}. Сначала внесите наблюдение цены.', { nomi, son: somMatni(baza) });
  }
  if (s.tur === 'royxatda_yoq') {
    return text('«{nomi}» bo‘yicha ma’lumot yo‘q: resurs narx dinamikasi ro‘yxatida topilmadi.{kes}',
      'По «{nomi}» данных нет: ресурс не найден в списке динамики цен.{kes}', { nomi, kes: s.kesilgan
        ? text(' Ro‘yxat kesilgan ({royxatda} / {jami}) — kichik resurs ro‘yxatda bo‘lmasligi mumkin; nolga teng deb hisoblanmadi.', ' Список усечён ({royxatda} / {jami}) — малый ресурс может отсутствовать; нулём не считалось.', { royxatda: s.malumRoyxatda, jami: s.malumJami }) : '' });
  }
  const oshdi = foiz > 0;
  const bosh = oshdi
    ? text('«{nomi}» narxi {f} oshsa qolgan ish xarajati taxminan {son} ko‘payadi (ustamasiz, QQS siz) — foyda shuncha kamayadi.',
      'Если цена «{nomi}» вырастет на {f}, стоимость оставшихся работ увеличится примерно на {son} (без накрутки, без НДС) — прибыль уменьшится на эту сумму.', { nomi, f: foizMatni(Math.abs(foiz)), son: somMatni(Math.abs(s.jami)) })
    : text('«{nomi}» narxi {f} tushsa qolgan ish xarajati taxminan {son} kamayadi (ustamasiz, QQS siz) — foyda shuncha oshadi.',
      'Если цена «{nomi}» снизится на {f}, стоимость оставшихся работ уменьшится примерно на {son} (без накрутки, без НДС) — прибыль вырастет на эту сумму.', { nomi, f: foizMatni(Math.abs(foiz)), son: somMatni(Math.abs(s.jami)) });
  const rows = s.qatorlar.slice(0, 5).map(r => '- ' + plain(r.nom ?? r.kalit) + (r.birlik ? ' (' + plain(r.birlik) + ')' : '') + ': ' +
    text('qolgan ish qiymati joriy narxda {qiymat} × {f} = {son}{tax}', 'стоимость остатка по текущей цене {qiymat} × {f} = {son}{tax}',
      { qiymat: somMatni(r.qoldiq_joriy), f: foizMatni(foiz), son: belgiliSom(r.sezgirlik), tax: r.taxminiy ? text(' (narx TAXMINIY)', ' (цена ПРИБЛИЗИТЕЛЬНАЯ)') : '' }));
  const tail = [text('Ustamali summa: hisoblanmadi (ustama yadrosi resurs darajasida natija bermaydi); ustamali o‘sish faqat butun obyekt bo‘yicha va TAXMINIY.',
    'Сумма с накруткой: не рассчитана (ядро накрутки не даёт результата по ресурсу); рост с накруткой только по объекту в целом и ПРИБЛИЗИТЕЛЬНО.'),
  text('Shartnomaning narx o‘zgarishi sharti noma’lum — kompensatsiya hisobga olinmadi.', 'Условие изменения цены по договору неизвестно — компенсация не учтена.')];
  if (s.kesilgan) tail.push(text('Ro‘yxat kesilgan bo‘lishi mumkin — boshqa mos resurslar hisobga olinmagan bo‘lishi mumkin.', 'Список может быть усечён — другие подходящие ресурсы могут быть не учтены.'));
  return bosh + '\n' + rows.join('\n') + '\n\n' + tail.join('\n');
}
