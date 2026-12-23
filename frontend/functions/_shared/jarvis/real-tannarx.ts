/**
 * Jarvis o'qish vositasi `narx_tannarx` (docs/REAL_TANNARX.md): aslida qancha turdi, qolgan ish bugungi narxda, arzon yopilgan qatorlar,
 * narx tarixi, yetkazib beruvchi 12 oyda. Ekran bilan BITTA RPC (t2_kesh_pul_*) va BITTA hisob (src/lib/real-tannarx): raqam ikki xil chiqmaydi.
 * Model arifmetika qilmaydi. Noma'lum = «noma'lum», 0 emas. Prognoz bu yerda berilmaydi (tugash oyini odam ekranda tanlaydi).
 */
import type { RpcNatija } from '../agent-rpc';
import { bugunToshkent } from '../../../src/lib/aosr-sana';
import { qidiruvSozlari } from '../../../src/lib/jarvis/qidiruv-sozlari';
import { belgiliSom, somMatni } from '../../../src/lib/narx-dinamika/javob';
import { davrlarga, oylari, qoldiqYigma, yigma } from '../../../src/lib/real-tannarx/davr';
import { narxAsosi, narxTarixi, qoldiqSabablari, yetkazuvchiTartibi } from '../../../src/lib/real-tannarx/narx';
import { narxTarixiTekshir, tannarxObyektTekshir, tannarxTekshir } from '../../../src/lib/real-tannarx/tekshir';
import { taminotShaklmi, yopishShaklmi } from '../../../src/lib/taminot-nazorat/shakl';
import { jarvisHasPermission } from './authority';
import { resolveJarvisObject, type JarvisObjectScope, type JarvisReadRpc } from './object-scope';
import { jarvisText } from './reply-language';

export type TannarxIntent = { tur: 'turdi' | 'qolgan' | 'yopilgan' | 'yetkazuvchi' } | { tur: 'tarix'; resurs: string[] };
const plain = (v: string) => v.replace(/[\r\n<>[\]*_\x60]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 160);
const foiz = (v: number) => `${v > 0 ? '+' : ''}${v.toFixed(1).replace('.', ',').replace(/,0$/, '')}%`;

/** Qat'iy iboralar: narx_dinamika (foiz oshsa, prognoz) va obyekt_pnl (foyda/zarar) savollari bu yerga tushmaydi. */
export function tannarxIntent(question: string): TannarxIntent | null {
  const q = question.toLowerCase().replace(/[’ʻʼ‘'`]/g, '');
  if (/kirit|qoy\b|yoz\b|ozgartir|saqla|bekor|yarat|внеси|измени|установи|сохрани|кирит|ўзгартир|ярат|prognoz|прогноз|башорат|\d\s*(?:%|foiz|фоиз|процент)/u.test(q)) return null;
  const narx = /narx|нарх|цен[аыуе]?(?:$|[^\p{L}])|стоимост/u.test(q);
  if (/yetkazib beruvchi|taminotchi|postavshik|поставщик|таъминотчи|етказиб берувчи/u.test(q) && (narx || /qimmat|alda|қиммат|алда|завыша|дорож|дорог|обман/u.test(q))) return { tur: 'yetkazuvchi' };
  if (/(?:arzon\w*|арзон\w*).{0,40}(?:yopil|ёпил)|(?:yopil|ёпил).{0,40}(?:arzon|арзон)|закры.{0,40}(?:дешев|дешёв|ниже)|(?:дешев|дешёв|ниже).{0,40}закры/u.test(q)) return { tur: 'yopilgan' };
  if (/qolgan ish|қолган иш|остав\p{L}* работ|остат\p{L}* работ/u.test(q) && /bugungi|hozirgi|joriy|бугунги|ҳозирги|текущ|сегодняшн/u.test(q)) return { tur: 'qolgan' };
  if (/tannarx|таннарх|себестоимост/u.test(q) || /(?:aslida|haqiqatda|асли|ҳақиқатда|реально|фактически).{0,40}(?:qancha|turdi|tushdi|қанча|турди|тушди|обош|стоил)/u.test(q)) return { tur: 'turdi' };
  if (narx && /tarix|qanday ozgar|oylar boyicha|yillar boyicha|тарих|қандай ўзгар|истори|как (?:из)?мен|по месяцам|по годам/u.test(q)) { const resurs = qidiruvSozlari(question).resurs; if (resurs.length) return { tur: 'tarix', resurs }; }
  return null;
}

export async function tannarxAnswer(rpc: JarvisReadRpc, scope: JarvisObjectScope, intent: TannarxIntent, men: RpcNatija | null) {
  const text = scope.text ?? jarvisText();
  const denied = { rad: true, javob: text('Tannarxni ko‘rish uchun moliya ruxsati kerak.', 'Для просмотра себестоимости нужен доступ к финансам.') } as const;
  const unavailable = { javob: text('Narx va tannarx hisobini hozir tekshirib bo‘lmadi. Keyinroq qayta urinib ko‘ring.', 'Не удалось проверить расчёт цен и себестоимости. Повторите запрос позже.'), source_unavailable: true as const };
  if (!jarvisHasPermission(men, scope.company, 'financial.read')) return denied;
  const base = { p_kompaniya_id: scope.company, p_actor_id: scope.actor };
  const oqi = async <T,>(nom: string, tekshir: (x: unknown) => T | null, qosh: Record<string, unknown> = {}): Promise<{ d: T } | { x: typeof denied | typeof unavailable }> => {
    const r = await rpc(nom, { ...base, ...qosh }).catch(() => null);
    if (!r?.ok) return { x: r?.status === 403 ? denied : unavailable };
    const d = tekshir(r.data); return d ? { d } : { x: unavailable };
  };
  const yakun = (savol: string, rpcNom: string, qatorlar: string[], obyekt: number | null, sana: string) => {
    const yol = `/admin/moliya?tab=tannarx&savol=${savol}${obyekt ? `&obyekt=${obyekt}` : ''}`;
    return { javob: [...qatorlar, '', text('Manba: «Narx va tannarx», hisoblangan {s}. QQS siz.', 'Источник: «Цены и себестоимость», рассчитано {s}. Без НДС.', { s: sana.slice(0, 10) }), text('[Batafsil]({u})', '[Подробнее]({u})', { u: yol })].join('\n'),
      dalil: { tur: 'narx-tannarx', savol, rpc: rpcNom, yol, ...(obyekt ? { id: obyekt } : {}) } };
  };

  if (intent.tur === 'yetkazuvchi' || intent.tur === 'tarix') {
    if (intent.tur === 'tarix') {
      const n = await oqi('t2_kesh_pul_narx_tarixi_v1', narxTarixiTekshir); if ('x' in n) return n.x;
      const a = narxAsosi(n.d);
      // Kirim nomi lotincha ham yozilgan bo'ladi: savol va nom bitta lug'at orqali solishtiriladi.
      const mos = narxTarixi(a).filter((r) => { const nom = [r.nomi.toUpperCase().replace(/Ё/g, 'Е'), ...qidiruvSozlari(r.nomi).resurs]; return intent.resurs.every((s) => nom.some((x) => x.includes(s))); });
      if (!mos.length) return yakun('tarix', 't2_kesh_pul_narx_tarixi_v1', [text('Bu resurs bo‘yicha yozilgan haqiqiy narx topilmadi.', 'Фактические цены по этому ресурсу не найдены.')], null, n.d.generated_at);
      return yakun('tarix', 't2_kesh_pul_narx_tarixi_v1', mos.slice(0, 3).flatMap((r) => [`**${plain(r.nomi)}** (${plain(r.birligi)})${r.smeta == null ? '' : ` · ${text('smetada', 'в смете')} ${somMatni(r.smeta)}`}`,
        ...r.oylar.slice(-12).map((o) => `- ${o.oy}: ${text('eng arzon {a}, mediana {m}, oxirgi {o} ({n} ta)', 'мин. {a}, медиана {m}, последняя {o} ({n})', { a: somMatni(o.min), m: somMatni(o.mediana), o: somMatni(o.oxirgi), n: o.soni })}`)]), null, n.d.generated_at);
    }
    // Ta'minot nazorati sahifasi bilan bitta server natijasi (oxirgi 12 oy, butun kompaniya); kesh kunlik, shuning uchun hisob sanasi — bugun.
    const n = await oqi('t2_kesh_pul_taminot_v1', (x) => (taminotShaklmi(x) ? x : null), { p_davr: '12' }); if ('x' in n) return n.x;
    if (!n.d.narxRuxsat) return denied;
    const xs = yetkazuvchiTartibi(n.d.taminotchilar).slice(0, 8);
    return yakun('yetkazuvchi', 't2_kesh_pul_taminot_v1', !xs.length ? [text('Oxirgi 12 oyda yetkazib beruvchisi yozilgan kirim yo‘q.', 'За 12 месяцев нет поступлений с указанным поставщиком.')]
      : [text('Oxirgi 12 oy, shu oydagi boshqa yetkazib beruvchilarga nisbatan:', 'За 12 месяцев, к другим поставщикам того же месяца:'), ...xs.map((x) => `- ${plain(x.nom)}: ${x.xulosa.daraja === 'kam' || x.ortachaFarq == null ? text('solishtirilgan kirim kam ({n} ta), xulosa yo‘q', 'мало сопоставимых поступлений ({n}), вывода нет', { n: x.solishtirilgan })
        : `${foiz(x.ortachaFarq)}, ${text('{q} / {n} kirim qimmat', '{q} из {n} поступлений дороже', { q: x.qimmatSoni, n: x.solishtirilgan })}${x.ortiqcha ? `, ${text('ortiqcha', 'переплата')} ${somMatni(x.ortiqcha)}` : ''}`}`),
        text('Bu isbot emas: sifat va to‘lov sharti farq qilishi mumkin.', 'Это не доказательство: качество и условия оплаты могут отличаться.')], null, bugunToshkent());
  }

  const selected = await resolveJarvisObject(rpc, scope).catch(() => ({ tur: 'unavailable' as const }));
  if (selected.tur === 'denied') return denied;
  if (selected.tur === 'unavailable') return unavailable;
  if (selected.tur === 'noaniq') return { javob: text('Qaysi obyekt?', 'Какой объект?') + ' ' + selected.variantlar.map((r) => plain(r.nom)).join(' · ') };
  const ob = selected.tur === 'bor' ? selected.obyekt : null;
  if (intent.tur === 'yopilgan') {
    if (!ob) return { javob: text('Qaysi obyektning yopilgan qatorlarini tekshiray? Obyekt nomini yozing.', 'По какому объекту проверить закрытые строки? Укажите название.') };
    const d = await oqi('t2_kesh_pul_yopilgan_narx_v1', (x) => (yopishShaklmi(x) ? x : null), { p_obyekt_id: ob.id }); if ('x' in d) return d.x;
    const y = d.d, nom = plain(ob.nom);
    return yakun('yopilgan', 't2_kesh_pul_yopilgan_narx_v1', [y.tekshirildi === 0 ? text('**{n}**: o‘sha paytdagi haqiqiy narx yozilmagan, tekshirib bo‘lmadi.', '**{n}**: фактических цен того периода нет, проверить нельзя.', { n: nom })
      : text('**{n}**: arzon yopilgan qatorlarda {z} yo‘qotilgan, qimmat yopilganlarida {f} yutilgan.', '**{n}**: на дешёвых строках потеряно {z}, на дорогих выиграно {f}.', { n: nom, z: somMatni(y.zarar ?? 0), f: somMatni(y.foyda ?? 0) }),
    ...y.arzon.slice(0, 8).map((x) => `- ${plain(x.nomi)} · ${text('akt', 'акт')} №${plain(x.akt ?? '—')}: ${somMatni(x.narx)} / ${text('haqiqiy', 'фактически')} ${somMatni(x.real.narx)} (${x.real.sana}) → −${somMatni(x.zarar)}`),
    ...(y.nomalum ? [text('- {k} ta qatorda o‘sha paytdagi narx noma’lum.', '- По {k} строкам цена того периода неизвестна.', { k: y.nomalum })] : [])], ob.id, bugunToshkent());
  }
  if (intent.tur === 'qolgan' && ob) {
    const d = await oqi('t2_kesh_pul_tannarx_obyekt_v1', tannarxObyektTekshir, { p_obyekt_id: ob.id }); if ('x' in d) return d.x;
    const p = d.d.qoldiq?.paket; if (!p) return yakun('qolgan', 't2_kesh_pul_tannarx_obyekt_v1', [text('**{n}**: qolgan ish hali hisoblanmagan.', '**{n}**: остаток работ ещё не рассчитан.', { n: plain(ob.nom) })], ob.id, d.d.generated_at);
    const malum = p.qoldiq.malum.baza !== 0 || p.qoldiq.malum.joriy !== 0;
    return yakun('qolgan', 't2_kesh_pul_tannarx_obyekt_v1', [malum ? text('**{n}**: smetada qoldi {a}, bugungi narxda {b}, farq {c}.', '**{n}**: по смете осталось {a}, в текущих ценах {b}, разница {c}.', { n: plain(ob.nom), a: somMatni(p.qoldiq.malum.baza), b: somMatni(p.qoldiq.malum.joriy), c: belgiliSom(p.qoldiq.malum.farq) }) : text('**{n}**: qolgan ishning bugungi narxi noma’lum.', '**{n}**: текущие цены остатка работ неизвестны.', { n: plain(ob.nom) }),
      ...qoldiqSabablari(p, 5).map((r) => `- ${plain(r.nom ?? r.kalit)}: ${belgiliSom(r.qoldiq_farq)}`), ...(p.qoldiq.nomalum.baza ? [text('- Bugungi narxi noma’lum qism (smeta narxida): {x}', '- Часть без текущей цены (в сметных ценах): {x}', { x: somMatni(p.qoldiq.nomalum.baza) })] : [])], ob.id, d.d.generated_at);
  }
  const q = await oqi('t2_kesh_pul_tannarx_v1', tannarxTekshir); if ('x' in q) return q.x;
  const xs = ob ? q.d.obyektlar.filter((x) => x.obyekt_id === ob.id) : q.d.obyektlar, nom = ob ? plain(ob.nom) : text('Hamma obyekt', 'Все объекты');
  if (intent.tur === 'qolgan') {
    const y = qoldiqYigma(xs);
    return yakun('qolgan', 't2_kesh_pul_tannarx_v1', [y.farq == null || y.malumBaza == null || y.malumJoriy == null ? text('**{n}**: qolgan ishning bugungi narxi noma’lum.', '**{n}**: текущая стоимость остатка неизвестна.', { n: nom })
      : text('**{n}**: smetada qoldi {a}, bugungi narxda {b}, farq {c}.', '**{n}**: по смете осталось {a}, в текущих ценах {b}, разница {c}.', { n: nom, a: somMatni(y.malumBaza), b: somMatni(y.malumJoriy), c: belgiliSom(y.farq) }),
    ...(y.nomalumBaza ? [text('- Bugungi narxi noma’lum qism (smeta narxida): {x}', '- Часть без текущей цены (в сметных ценах): {x}', { x: somMatni(y.nomalumBaza) })] : []), ...(y.hisoblanmagan ? [text('- {k} ta obyekt hali hisoblanmagan.', '- Не рассчитано объектов: {k}.', { k: y.hisoblanmagan })] : [])], null, q.d.generated_at);
  }
  const y = yigma(oylari(xs));
  if (y.jami == null) return yakun('turdi', 't2_kesh_pul_tannarx_v1', [text('**{n}**: narxi yozilgan kirim ham, xarajat ham yo‘q. Haqiqiy tannarx noma’lum.', '**{n}**: нет поступлений с ценой и расходов. Фактическая себестоимость неизвестна.', { n: nom })], ob?.id ?? null, q.d.generated_at);
  return yakun('turdi', 't2_kesh_pul_tannarx_v1', [
    y.narxsiz ? text('**{n}**: shu paytgacha kamida {p}. {k} ta kirimning narxi noma’lum, summaga kirmagan.', '**{n}**: не менее {p}. У {k} поступлений цена неизвестна, в сумму не вошли.', { n: nom, p: somMatni(y.jami), k: y.narxsiz }) : text('**{n}**: shu paytgacha {p}.', '**{n}**: на сегодня {p}.', { n: nom, p: somMatni(y.jami) }),
    ...davrlarga(xs, 'yil').map((d) => `- ${d.davr ?? text('sanasiz', 'без даты')}: ${d.jami == null ? text('noma’lum', 'неизвестно') : somMatni(d.jami)}${d.farq == null ? '' : ` (${text('material smetadan', 'материал к смете')} ${belgiliSom(d.farq)})`}`),
  ], ob?.id ?? null, q.d.generated_at);
}
