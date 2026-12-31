/**
 * Construction read tools (shartnoma svod, buyurtmachi to'lovi/qarzi, F-3, M-29, AOSR, kadr, token, obyekt P&L).
 * Faqat o'qish: mavjud nomli RPC lar yoki tenant-tekshirilgan REST. Yangi formula YO'Q: summalar serverdan, null = noma'lum (0 emas).
 * Ruxsat `read-tools.ts` dagi `visible()` (permissions + jarvisToolRules) da; bu yerda ikkinchi qatlam (defense in depth).
 */
import { haqiqiyAkt } from '../../../src/lib/aosr-hayot';
import { jarvisMoney } from '../../../src/lib/jarvis/answers';
import { JARVIS_MONEY_ANY } from '../../../src/lib/jarvis/tool-registry';
import type { RpcNatija } from '../agent-rpc';
import { jarvisHasPermission } from './authority';
import { resolveJarvisObject, type JarvisObjectScope, type JarvisReadRpc } from './object-scope';
import { jarvisText } from './reply-language';

export type JarvisRestRead = (path: string) => Promise<unknown[] | null>;
type Rec = Record<string, unknown>;
const norm = (q: string) => q.toLowerCase().replace(/[‘’ʻʼ'`]/g, '').replace(/[‐‑–—]/g, '-');
const WRITE = /yarat|tuz\b|tuzib|qoralama|yoz\b|yozib|kirit|qosh\b|bekor|tasdiqla\b|o.zgartir|созда|сформир|добав|внес|запиш|удал|отмен|утверд|провед|оплатить|оплати\b|ярат|қоралама|киргиз|yopib|qo.y\b|to.la\b|tolang|тўла\b/u;
const rec = (v: unknown): Rec | null => v && typeof v === 'object' && !Array.isArray(v) ? v as Rec : null;
const arr = (v: unknown): Rec[] => Array.isArray(v) ? v.map(rec).filter((x): x is Rec => x !== null) : [];
const num = (v: unknown) => typeof v === 'number' && Number.isFinite(v) ? v : null;
const plain = (v: unknown) => String(v ?? '').replace(/[\r\n<>[\]*_\x60]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120);
const month = (q: string) => q.match(/(?<!\d)(\d{4})-(0[1-9]|1[0-2])(?!\d)/)?.[0] ?? null;
const hasAny = (men: RpcNatija | null, company: number, list: readonly string[]) => list.some(p => jarvisHasPermission(men, company, p));

/* ───────────── intents ───────────── */
export const shartnomaSvodIntent = (question: string): true | null => {
  const q = norm(question);
  return !WRITE.test(q) && /shartnoma|договор|шартнома/u.test(q) && /svod|свод|jamlanma|yigma|умумий|сводк|holat|статус|royxat|список|ro.yxat|nechta|сколько/u.test(q) &&
    !/qarz|долг|задолж/u.test(q) ? true : null;
};
export const zakazchikTolovIntent = (question: string): true | null => {
  const q = norm(question);
  return !WRITE.test(q) && /buyurtmachi|zakazchik|заказчик|буюртмачи/u.test(q) && /tolov|платеж|оплат|тулов|тўлов/u.test(q) && !/qarz|қарз|долг|задолж|zanjir|цепочк|avans|аванс/u.test(q) ? true : null;
};
export const tolovZanjirIntent = (question: string): { retention: boolean } | null => {
  const q = norm(question);
  if (WRITE.test(q)) return null;
  const debt = /qarz|қарз|qarzdor|долг|задолж|дебитор|авансов?|avans|zanjir|цепочк|retention|ретенц|удержан/u.test(q);
  return debt && /buyurtmachi|zakazchik|заказчик|буюртмачи|tolov|платеж|оплат|тулов|тўлов|qarzdorlik|задолженност|zanjir|цепочк|retention|ретенц/u.test(q)
    ? { retention: /retention|ретенц|удержан|ushlab|ушлаб/u.test(q) } : null;
};
export const forma3Intent = (question: string): true | null => {
  const q = norm(question);
  return !WRITE.test(q) && /(?:^|[^\p{L}\p{N}])(?:f-?3|ф-?3|forma ?3|форма ?3|кс-?3)(?![\p{L}\p{N}])/u.test(q) &&
    /royxat|ro.yxat|holat|ҳолат|рўйхат|список|статус|qaysi|nechta|qancha|сколько|ко.ра|корсат|покаж/u.test(q) ? true : null;
};
export const m29Intent = (question: string): true | null => {
  const q = norm(question);
  return !WRITE.test(q) && /(?:^|[^\p{L}\p{N}])(?:m-?29|м-?29)(?![\p{L}\p{N}])/u.test(q) && /holat|ҳолат|статус|royxat|ro.yxat|рўйхат|список|nechta|сколько|chiqim|списани|материал сарф/u.test(q) ? true : null;
};
export const aosrIntent = (question: string): true | null => {
  const q = norm(question);
  return !WRITE.test(q) && /aosr|аоср|ijro hujjat|ижро ҳужжат|исполнительн/u.test(q) && /holat|ҳолат|статус|royxat|ro.yxat|рўйхат|список|nechta|qancha|сколько|yetishm|не хват|imzolan|подписан/u.test(q) ? true : null;
};
export const kadrIntent = (question: string): { oy: string | null; payroll: boolean } | null => {
  const q = norm(question);
  if (WRITE.test(q)) return null;
  const payroll = /oylik|ish haqi|зарплат|оплата труда|payroll|ойлик/u.test(q);
  const people = /xodim|kadr|ishchilar|сотрудник|кадр|штат|численност|ходим|ишчилар/u.test(q);
  return (payroll || people) && /soni|nechta|qancha|holat|сколько|статус|численност|headcount|сони|ҳолат/u.test(q) ? { oy: month(q), payroll } : null;
};
export const tokenIntent = (question: string): true | null => {
  const q = norm(question);
  return !WRITE.test(q) && /(?:^|[^\p{L}])(?:token\p{L}*|токен\p{L}*)/u.test(q) && /balans|qoldiq|qoldig|qancha|баланс|остаток|сколько|қолдиқ/u.test(q) ? true : null;
};
export const pnlIntent = (question: string): { from: string | null; to: string | null } | null => {
  const q = norm(question);
  if (WRITE.test(q) || !/foyda|zarar|rentabel|p&l|pnl|pl hisobot|прибыл|убыт|рентабельн|фойда|зарар/u.test(q)) return null;
  const m = month(q);
  return { from: m ? m + '-01' : null, to: m ? new Date(Date.UTC(+m.slice(0, 4), +m.slice(5, 7), 0)).toISOString().slice(0, 10) : null };
};

/* ───────────── shared helpers ───────────── */
function ctx(scope: JarvisObjectScope) {
  const text = scope.text ?? jarvisText();
  const denied = (uz: string, ru: string) => ({ rad: true as const, javob: text(uz, ru) });
  const unavailable = { javob: text('Manbani hozir tekshirib bo‘lmadi. Keyinroq urinib ko‘ring.', 'Не удалось проверить источник. Повторите запрос позже.') };
  const unknown = text('noma’lum', 'неизвестно');
  const money = (v: unknown) => { const n = num(v); return n === null ? unknown : jarvisMoney(n, text('so‘m', 'сум')); };
  return { text, denied, unavailable, unknown, money };
}
const moneyDenied = (c: ReturnType<typeof ctx>) => c.denied('Bu pul ma’lumotini ko‘rish uchun buxgalteriya yoki moliya ruxsati kerak.', 'Для просмотра этих финансовых данных нужен доступ к бухгалтерии или финансам.');
const rpcFail = (c: ReturnType<typeof ctx>, r: RpcNatija | null) => r?.status === 403 ? moneyDenied(c) : c.unavailable;
async function pickObject(rpc: JarvisReadRpc, scope: JarvisObjectScope, c: ReturnType<typeof ctx>) {
  const o = await resolveJarvisObject(rpc, scope).catch(() => ({ tur: 'unavailable' as const }));
  if (o.tur === 'denied') return { stop: c.denied('Bu obyektga ruxsat yo‘q.', 'Нет доступа к этому объекту.') };
  if (o.tur === 'unavailable') return { stop: c.unavailable };
  if (o.tur === 'noaniq') return { stop: { javob: c.text('Qaysi obyekt?', 'Какой объект?') + ' ' + o.variantlar.map(r => plain(r.nom)).join(' · ') } };
  if (o.tur === 'yoq') return { stop: { javob: c.text('Qaysi obyekt bo‘yicha? Obyekt nomini yozing.', 'По какому объекту? Укажите название.') } };
  return { object: o.obyekt };
}

/* ───────────── company-level money reads ───────────── */
export async function shartnomaSvodAnswer(rpc: JarvisReadRpc, scope: JarvisObjectScope, men: RpcNatija | null) {
  const c = ctx(scope);
  if (!jarvisHasPermission(men, scope.company, 'f2.read') || !hasAny(men, scope.company, JARVIS_MONEY_ANY)) return moneyDenied(c);
  const r = await rpc('t2_shartnoma_svod_v1', { p_kompaniya_id: scope.company, p_actor_id: scope.actor }).catch(() => null);
  if (!r?.ok || r.data.ok !== true || !Array.isArray(r.data.shartnomalar)) return rpcFail(c, r);
  const rows = arr(r.data.shartnomalar);
  const lines = rows.slice(0, 8).map(s => `- ${plain(s.raqam)} ${plain(s.nom)} · ${c.text('QQS bilan', 'с НДС')}: ${c.money(s.jami_nds_bilan)} · F-2: ${arr(s.f2).length} · F-3: ${arr(s.f3).length}${s.tolov_yopiq === true ? '' : ` · ${c.text('to‘lovlar', 'платежи')}: ${arr(s.tolovlar).length}`}`);
  if (!lines.length) lines.push(c.text('Shartnoma topilmadi.', 'Договоры не найдены.'));
  if (rows.length > 8) lines.push(c.text('… yana {n} ta shartnoma', '… ещё договоров: {n}', { n: rows.length - 8 }));
  return { javob: c.text('**Shartnomalar svodi** ({n} ta)\n\n', '**Свод по договорам** ({n})\n\n', { n: rows.length }) + lines.join('\n') + '\n\n' + c.text('[Shartnoma liniyasi](/admin/shartnoma-liniya)', '[Линия договоров](/admin/shartnoma-liniya)'),
    dalil: { tur: 'shartnoma-svod', rpc: 't2_shartnoma_svod_v1', soni: rows.length }, sahifalar: [{ yol: '/admin/shartnoma-liniya', nom: c.text('Shartnoma liniyasi', 'Линия договоров') }] };
}

export async function zakazchikTolovAnswer(rpc: JarvisReadRpc, scope: JarvisObjectScope, men: RpcNatija | null) {
  const c = ctx(scope);
  if (!jarvisHasPermission(men, scope.company, 'f2.read') || !hasAny(men, scope.company, JARVIS_MONEY_ANY)) return moneyDenied(c);
  const r = await rpc('t2_tomon_tolov_royxat_v1', { p_actor_id: scope.actor, p_kompaniya_id: scope.company, p_yonalish: null, p_holat: null, p_limit: 20 }).catch(() => null);
  if (!r?.ok || r.data.ok === false) return rpcFail(c, r);
  const rows = arr(r.data.qatorlar ?? r.data.royxat ?? r.data.tolovlar);
  const lines = rows.slice(0, 8).map(t => `- ${plain(t.qarshi_nom)} · ${c.money(t.summa)} · ${plain(t.sana)} · ${plain(t.holat)}`);
  if (!lines.length) lines.push(c.text('To‘lov xabarlari topilmadi.', 'Уведомления об оплате не найдены.'));
  return { javob: c.text('**Buyurtmachi to‘lov xabarlari**\n\n', '**Уведомления об оплате от заказчика**\n\n') + lines.join('\n'),
    dalil: { tur: 'zakazchik-tolov', rpc: 't2_tomon_tolov_royxat_v1', soni: rows.length } };
}

export async function tolovZanjirAnswer(rpc: JarvisReadRpc, scope: JarvisObjectScope, query: { retention: boolean }, men: RpcNatija | null) {
  const c = ctx(scope);
  if (!jarvisHasPermission(men, scope.company, 'financial.read')) return moneyDenied(c);
  const r = query.retention
    ? await rpc('t2_retention_holat_v1', { p_kompaniya_id: scope.company, p_actor_id: scope.actor, p_shartnoma_id: null }).catch(() => null)
    : await rpc('t2_tolov_zanjir_v1', { p_kompaniya_id: scope.company, p_actor_id: scope.actor, p_obyekt_id: scope.objectId, p_shartnoma_id: null }).catch(() => null);
  if (!r?.ok || r.data.ok === false) return rpcFail(c, r);
  const chain = [...arr(r.data.yuqori), ...arr(r.data.qatorlar)];
  const lines = chain.slice(0, 6).map(s => {
    const h = rec(s.hisob) ?? {};
    const fields = Object.entries(h).filter(([, v]) => v === null || typeof v === 'number').slice(0, 5)
      .map(([k, v]) => `${plain(k).replace(/_/g, ' ')}: ${c.money(v)}`);
    return `- ${plain(s.raqam)} ${plain(s.nom)}${fields.length ? ' · ' + fields.join(' · ') : ''}`;
  });
  if (!lines.length) lines.push(c.text('Zanjir bo‘yicha qator topilmadi.', 'Строки цепочки не найдены.'));
  return { javob: c.text('**To‘lov zanjiri / qarz** (QQS bilan, server hisobi)\n\n', '**Цепочка платежей / долг** (с НДС, расчёт сервера)\n\n') + lines.join('\n') + '\n\n' + c.text('[Qarzdorlik](/admin/qarzdorlik)', '[Задолженность](/admin/qarzdorlik)'),
    dalil: { tur: 'tolov-zanjir', rpc: query.retention ? 't2_retention_holat_v1' : 't2_tolov_zanjir_v1' }, sahifalar: [{ yol: '/admin/qarzdorlik', nom: c.text('Qarzdorlik', 'Задолженность') }] };
}

export async function forma3Answer(rpc: JarvisReadRpc, scope: JarvisObjectScope, men: RpcNatija | null) {
  const c = ctx(scope);
  if (!jarvisHasPermission(men, scope.company, 'f2.read') || !hasAny(men, scope.company, JARVIS_MONEY_ANY)) return moneyDenied(c);
  const p = await pickObject(rpc, scope, c); if (!p.object) return p.stop;
  const r = await rpc('t2_forma3_royxat_v1', { p_loyiha_id: null, p_obyekt_id: p.object.id, p_actor_id: scope.actor }).catch(() => null);
  if (!r?.ok || r.data.ok === false) return rpcFail(c, r);
  const rows = arr(r.data.forma3 ?? r.data.qatorlar ?? r.data.royxat);
  const lines = rows.slice(0, 8).map(f => `- F-3 ${plain(f.raqam ?? f.id)} · ${plain(f.holat)} · ${plain(f.davr_boshi)}..${plain(f.davr_oxiri)} · ${c.money(f.sotuv_summa ?? f.summa)}`);
  if (!lines.length) lines.push(c.text('F-3 hujjati topilmadi.', 'Документы Ф-3 не найдены.'));
  return { javob: `**${plain(p.object.nom)}** · F-3\n\n` + lines.join('\n') + '\n\n' + c.text('[F-3 / nakopitelniy](/admin/nakopitelniy)', '[Ф-3 / накопительная](/admin/nakopitelniy)'),
    dalil: { tur: 'forma3-royxat', id: p.object.id, rpc: 't2_forma3_royxat_v1', soni: rows.length } };
}

export async function tokenBalansAnswer(rpc: JarvisReadRpc, scope: JarvisObjectScope, men: RpcNatija | null) {
  const c = ctx(scope);
  if (!hasAny(men, scope.company, JARVIS_MONEY_ANY)) return moneyDenied(c);
  const r = await rpc('t2_token_holat_v1', { p_kompaniya_id: scope.company, p_actor_id: scope.actor }).catch(() => null);
  const balance = num(r?.data?.balans);
  if (!r?.ok || balance === null) return rpcFail(c, r);
  const plan = rec(r.data.reja);
  return { javob: c.text('**Token balansi:** {n}', '**Баланс токенов:** {n}', { n: new Intl.NumberFormat('ru-RU').format(balance) }) +
    (plan ? '\n' + c.text('Tarif: {k}, tugaydi: {d}', 'Тариф: {k}, до: {d}', { k: plain(plan.kod), d: plain(plan.tugaydi) }) : '') + '\n\n' + c.text('[Tokenlar](/admin/tokenlar)', '[Токены](/admin/tokenlar)'),
    dalil: { tur: 'token-balans', rpc: 't2_token_holat_v1' }, sahifalar: [{ yol: '/admin/tokenlar', nom: c.text('Tokenlar', 'Токены') }] };
}

/* ───────────── object-level non-money reads (REST, object resolved inside the company) ───────────── */
export async function m29Answer(rpc: JarvisReadRpc, rest: JarvisRestRead, scope: JarvisObjectScope, men: RpcNatija | null) {
  const c = ctx(scope);
  if (!jarvisHasPermission(men, scope.company, 'fakt.read')) return c.denied('M-29 holatini ko‘rish uchun fakt o‘qish ruxsati kerak.', 'Для просмотра М-29 нужен доступ к факту.');
  const p = await pickObject(rpc, scope, c); if (!p.object) return p.stop;
  const rows = await rest(`t2_m29_hujjat?obyekt_id=eq.${p.object.id}&select=id,davr,holat,qator_soni,manfiy_qoldiq,bajarildi,bekor_vaqt&order=davr.desc,id.desc&limit=12`).catch(() => null);
  if (!rows) return c.unavailable;
  const list = arr(rows);
  const lines = list.slice(0, 8).map(m => `- ${plain(m.davr)} · ${plain(m.holat)} · ${c.text('qator', 'строк')}: ${num(m.qator_soni) ?? c.unknown}${m.manfiy_qoldiq ? ' · ' + c.text('manfiy qoldiq bor', 'есть отрицательный остаток') : ''}`);
  if (!lines.length) lines.push(c.text('Bu obyekt bo‘yicha M-29 hujjati yo‘q.', 'По объекту нет документов М-29.'));
  return { javob: `**${plain(p.object.nom)}** · M-29\n\n` + lines.join('\n') + '\n\n' + c.text('[M-29](/admin/m29)', '[М-29](/admin/m29)'),
    dalil: { tur: 'm29-holat', id: p.object.id, soni: list.length } };
}

export async function aosrAnswer(rpc: JarvisReadRpc, rest: JarvisRestRead, scope: JarvisObjectScope, men: RpcNatija | null) {
  const c = ctx(scope);
  if (!jarvisHasPermission(men, scope.company, 'document.read')) return c.denied('Ijro hujjatlarini ko‘rish uchun hujjat o‘qish ruxsati kerak.', 'Для просмотра исполнительной документации нужен доступ к документам.');
  const p = await pickObject(rpc, scope, c); if (!p.object) return p.stop;
  // select=*: `qoralama_sabab` ustuni hali yo'q serverda ham so'rov ishlaydi.
  const rows = await rest(`t2_aosr_reestr_v2?obyekt_id=eq.${p.object.id}&kompaniya_id=eq.${scope.company}&select=*&order=sana.desc.nullslast,id.desc&limit=200`).catch(() => null);
  if (!rows) return c.unavailable;
  const hammasi = arr(rows) as Array<Rec & Parameters<typeof haqiqiyAkt>[0]>;
  const qoralama = hammasi.filter(a => a.holat !== 'bekor' && !haqiqiyAkt(a)).length;
  const list = hammasi.filter(haqiqiyAkt);
  const byState = new Map<string, number>();
  for (const a of list) byState.set(plain(a.holat) || '—', (byState.get(plain(a.holat) || '—') ?? 0) + 1);
  const stats = [...byState].map(([k, v]) => `- ${k}: ${v}`);
  const last = list.slice(0, 5).map(a => `  · ${plain(a.tur)} ${plain(a.raqam)} · ${plain(a.holat)} · ${plain(a.ish_nomi).slice(0, 60)}`);
  return { javob: `**${plain(p.object.nom)}** · AOSR (${list.length})\n\n` + (stats.join('\n') || c.text('AOSR hujjati yo‘q.', 'Актов АОСР нет.')) +
    (last.length ? '\n\n' + last.join('\n') : '') +
    (qoralama ? '\n\n' + c.text('Avtomatik qoralama (hisobga kirmagan): {n}', 'Автоматические черновики (не учтены): {n}', { n: qoralama }) : '') +
    '\n\n' + c.text('[AOSR](/admin/aosr)', '[АОСР](/admin/aosr)'),
    dalil: { tur: 'aosr-holat', id: p.object.id, soni: list.length } };
}

/* ───────────── HR ───────────── */
export async function kadrAnswer(rpc: JarvisReadRpc, scope: JarvisObjectScope, query: { oy: string | null; payroll: boolean }, men: RpcNatija | null) {
  const c = ctx(scope);
  if (!hasAny(men, scope.company, ['hr.read', 'payroll.read'])) return c.denied('Kadr ma’lumotini ko‘rish uchun HR ruxsati kerak.', 'Для просмотра кадровых данных нужен доступ HR.');
  const r = await rpc('t2_hr_xodimlar_v1', { p_kompaniya_id: scope.company, p_actor_id: scope.actor }).catch(() => null);
  if (!r?.ok || r.data.ok === false || !Array.isArray(r.data.xodimlar)) return r?.status === 403 ? c.denied('Kadr ma’lumotiga ruxsat yo‘q.', 'Нет доступа к кадровым данным.') : c.unavailable;
  const staff = arr(r.data.xodimlar);
  const active = staff.filter(x => (x.holat ?? 'faol') === 'faol').length;
  let out = c.text('**Xodimlar:** jami {a} (faol), ro‘yxatda {n}', '**Сотрудники:** активных {a}, всего в списке {n}', { a: active, n: staff.length });
  let payroll: string | null = null;
  if (query.payroll) {
    // Oylik — pul: payroll.read VA moliya ruxsati birga kerak (faqat son/holat, ism yoki maosh ko'rsatilmaydi).
    if (!jarvisHasPermission(men, scope.company, 'payroll.read') || !hasAny(men, scope.company, JARVIS_MONEY_ANY)) return { rad: true as const, javob: out + '\n' + c.text('Oylik holatini ko‘rish uchun payroll va moliya ruxsati kerak.', 'Для статуса зарплаты нужен доступ payroll и финансов.') };
    const oy = query.oy ?? new Date(Date.now() + 5 * 3600_000).toISOString().slice(0, 7);
    const p = await rpc('t2_hr_oylik_buxgalteriya_v1', { p_kompaniya_id: scope.company, p_actor_id: scope.actor, p_oy: oy }).catch(() => null);
    if (!p?.ok || p.data.ok === false) return rpcFail(c, p);
    const rows = arr(p.data.qatorlar);
    const posted = rows.filter(x => x.provodka_holat != null && x.provodka_holat !== 'yoq').length;
    payroll = c.text('**Oylik {oy}:** tasdiqlangan {n} ta, provodka qilingan {p} ta', '**Зарплата {oy}:** утверждено {n}, проведено {p}', { oy, n: rows.length, p: posted });
  }
  return { javob: out + (payroll ? '\n' + payroll : '') + '\n\n' + c.text('[HR](/admin/hr)', '[HR](/admin/hr)'), dalil: { tur: 'kadr-holat', rpc: 't2_hr_xodimlar_v1', soni: staff.length } };
}

/* ───────────── object P&L (boss/admin/bugalter only) ───────────── */
export const PNL_ROLES = ['boss', 'admin', 'bugalter'] as const;
export function jarvisRole(men: RpcNatija | null, company: number): string | null {
  const rows = Array.isArray(men?.data?.context_kompaniyalar) ? (men!.data.context_kompaniyalar as unknown[]).map(rec).filter((x): x is Rec => !!x && x.kompaniya_id === company) : [];
  return rows.length === 1 && typeof rows[0].effective_role === 'string' ? rows[0].effective_role : null;
}
export async function pnlAnswer(rpc: JarvisReadRpc, scope: JarvisObjectScope, query: { from: string | null; to: string | null }, men: RpcNatija | null) {
  const c = ctx(scope);
  const role = jarvisRole(men, scope.company);
  if (!role || !(PNL_ROLES as readonly string[]).includes(role) || !jarvisHasPermission(men, scope.company, 'accounting.read'))
    return c.denied('Obyekt foyda/zararini faqat boss, admin va buxgalter ko‘ra oladi.', 'Прибыль и убыток объекта доступны только boss, admin и бухгалтеру.');
  const p = await pickObject(rpc, scope, c); if (!p.object) return p.stop;
  const r = await rpc('t2_kesh_bux_pnl_v1', { p_kompaniya_id: scope.company, p_actor_id: scope.actor, p_dan: query.from, p_gacha: query.to, p_obyekt_ids: [p.object.id] }).catch(() => null);
  if (!r?.ok || r.data.ok === false) return rpcFail(c, r);
  if (r.data.hisoblanmoqda === true) return { javob: c.text('Foyda/zarar fonda hisoblanmoqda. Bir ozdan so‘ng qayta so‘rang.', 'Прибыль/убыток считается в фоне. Повторите запрос чуть позже.') };
  const row = arr(rec(r.data.pnl)?.obyektlar).find(o => o.obyekt_id === p.object.id);
  if (!row) return c.unavailable;
  const why = (v: unknown) => Array.isArray(v) && v.length ? ' (' + v.map(plain).join(', ') + ')' : '';
  const stale = r.data.eskirgan === true ? '\n' + c.text('Eslatma: ma’lumot keshdan, yangilanmoqda.', 'Примечание: данные из кэша, обновляются.') : '';
  return { javob: `**${plain(p.object.nom)}** · ${c.text('foyda/zarar (daftardan)', 'прибыль/убыток (по учёту)')}\n` + c.text('Ustamasiz, QQS ajratilgan.', 'Прямые затраты, НДС отдельно.') + '\n\n' +
    `- ${c.text('Daromad', 'Доход')}: ${c.money(row.daromad)}\n- ${c.text('QQS (alohida)', 'НДС (отдельно)')}: ${c.money(row.qqs)}\n` +
    `- ${c.text('Foyda (A)', 'Прибыль (A)')}: ${c.money(row.foyda_A)}${why(row.sabab_A)}\n- ${c.text('Foyda (B)', 'Прибыль (B)')}: ${c.money(row.foyda_B)}${why(row.sabab_B)}\n` +
    `- ${c.text('Ustamali foyda (A)', 'Прибыль с накладными (A)')}: ${c.money(row.ustamali_A)}${why(row.ustamali_sabab)}` + stale + '\n\n' + c.text('[Buxgalteriya](/admin/buxgalteriya)', '[Бухгалтерия](/admin/buxgalteriya)'),
    dalil: { tur: 'obyekt-pnl', id: p.object.id, rpc: 't2_kesh_bux_pnl_v1' } };
}
