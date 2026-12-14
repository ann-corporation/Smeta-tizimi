/**
 * Jarvis QAMROV GOLDEN: haqiqiy qurilish so'rovlari (uz-lotin, uz-kirill, ru) -> kutilgan o'qish vositasi (server deterministik router),
 * plus yozuv/pul so'rovlari o'qish vositasiga TUSHMASLIGI (negativ) va ruxsat/rol/tenant rad etishlari.
 * Sarlavha prefikslari scripts/jarvis-eval.mjs bo'yicha: `tool/routing`, `permission/`, `tenant/`. Chegaralar o'zgarmagan.
 */
import { beforeEach, expect, it, vi } from 'vitest';
import { firstReadTool, jarvisReadTools } from './read-tools';
import { jarvisToolNames, jarvisTools, type JarvisToolName } from '../../../src/lib/jarvis/tool-registry';
import type { RpcNatija } from '../agent-rpc';
import type { JarvisEnv } from './chat';

const m = vi.hoisted(() => ({ rpc: vi.fn(), metric: vi.fn() }));
vi.mock('../agent-rpc', () => ({ rpcData: (...args: unknown[]) => m.rpc(...args) }));
vi.mock('../ai-telemetriya', () => ({ telemetriyaYoz: m.metric }));

const routing: Array<[JarvisToolName, string[]]> = [
  ['shartnoma_svod', ['Shartnomalar svodini ko‘rsat', 'Shartnoma svodi qanday?', 'Shartnomalar bo‘yicha yig‘ma holat', 'Nechta shartnoma bor?', 'Шартномалар сводини кўрсат',
    'Покажи свод по договорам', 'Сводка по договорам компании', 'Список договоров со статусом', 'Сколько у нас договоров?', 'Shartnoma holati qanday?', 'Shartnomalar ro‘yxatini ber', 'Договоры: общий свод']],
  ['zakazchik_tolov', ['Buyurtmachi to‘lovlari holati', 'Zakazchik to‘lov xabarlari', 'Zakazchik to‘lovlarini ko‘rsat', 'Buyurtmachi to‘lovi tasdiqlanganmi?', 'Платежи от заказчика',
    'Оплаты заказчика по объектам', 'Статус платежей заказчика', 'Заказчик оплатил?', 'Уведомления об оплате от заказчика', 'Буюртмачи тўловлари ҳолати', 'Buyurtmachidan kelgan to‘lovlar']],
  ['tolov_zanjir', ['Buyurtmachi qarzi qancha?', 'Zakazchikning qarzdorligi', 'Qarzdorlik holati', 'To‘lov zanjirini ko‘rsat', 'Avans zachyoti to‘lov zanjirida qanday?', 'Retention holati',
    'Долг заказчика', 'Задолженность заказчика по оплате', 'Цепочка платежей по договору', 'Аванс заказчика: долг и зачёт', 'Буюртмачи қарзи', 'Qarzdorlik zanjiri']],
  ['forma3_royxat', ['F-3 ro‘yxatini ko‘rsat', 'Obyektning F-3 holati', 'F3 lar holati qanday?', 'Nechta F-3 bor?', 'Ф-3 список по объекту', 'Статус КС-3', 'Покажи список форма 3',
    'Сколько КС-3 выставлено?', 'Forma 3 ro‘yxati', 'F-3 qaysi holatda?', 'Ф-3 ҳолати']],
  ['m29_holat', ['M-29 holati', 'M-29 ro‘yxati', 'Material chiqimi M-29 holati qanday?', 'M29 nechta?', 'Статус М-29', 'Список М-29 по объекту', 'Сколько М-29 по объекту?', 'М-29 ҳолати', 'М-29 рўйхати', 'M-29 holatini ko‘rsat']],
  ['aosr_holat', ['AOSR holati', 'AOSR ro‘yxatini ko‘rsat', 'Nechta AOSR imzolangan?', 'AOSR yetishmayotganlar', 'Ijro hujjatlari holati', 'АОСР статус по объекту', 'Список АОСР',
    'Сколько АОСР подписано?', 'Исполнительная документация: статус', 'АОСР ҳолати', 'Каких АОСР не хватает?']],
  ['kadr_holat', ['Xodimlar soni qancha?', 'Nechta xodim ishlaydi?', 'Kadrlar holati', 'Oylik holati 2026-11', 'Численность сотрудников', 'Сколько сотрудников в штате?', 'Статус зарплаты за 2026-11',
    'Ходимлар сони', 'Ишчилар сони қанча', 'Xodimlar soni va oylik holati']],
  ['token_balans', ['Token balansi qancha?', 'Tokenim qancha qoldi?', 'Tokenlar qoldig‘i', 'Сколько токенов осталось?', 'Баланс токенов', 'Остаток токенов', 'Токен балансини кўрсат', 'Token qoldiq qancha', 'Token balansini ko‘rsat']],
  ['obyekt_pnl', ['Obyekt foyda va zarari qancha?', 'Foyda zarar hisoboti', 'Obyekt rentabelligi', '2026-11 oyi foydasi', 'P&L obyekt bo‘yicha', 'Прибыль по объекту', 'Убыток по объекту за 2026-10',
    'Рентабельность объекта', 'Покажи P&L', 'Фойда ва зарар', 'Obyekt zarar qilyaptimi?']],
  // Mavjud vositalar (qamrov: hammasi)
  ['warehouse_balance', ['Ombor #3 qoldig‘i: armatura', 'Остатки склада №2: цемент']],
  ['cumulative', ['Nakopitelniy 2026-09', 'Накопительная ведомость 2026-10']],
  ['f2_register', ['F2 № S-5 holati qanday?', 'Статус КС-2 № S-5']],
  ['discrepancy', ['Slichitelniy vedomost ko‘rsat', 'Сличительная ведомость по объекту']],
  ['transport_tekshir', ['Transport tekshir', 'Проверь транспорт объекта']],
  ['task_list', ['Mening ochiq topshiriqlarim', 'Мои задачи на сегодня']],
  ['approval_queue', ['Tasdiqlash navbati', 'Что ждёт моего согласования? Моя очередь согласования']],
  ['document_search', ['Hujjat №12 ni och', 'Открой документ №12']],
  ['object_search', ['Obyektni top Sinov bino', 'Найди объект Синтетический корпус']],
  ['estimate_row', ['Smeta qatori E06-01-002-3', 'Найди позицию Е06-01-002-3']],
  ['norm_reference', ['ShNQ 4.02.06-04', 'Покажи ШНК 4.02.06-04']],
  ['catalog_price', ['Katalogdagi #12 narxi?', 'Цена каталога №12']],
  ['narx_dinamika', ['Obyektda qolgan ish qancha qimmatlashadi?', 'На сколько подорожают оставшиеся работы на объекте?']],
];
const langOf = (q: string) => /[ўқғҳ]|[а-я]/i.test(q) ? (/[ўқғҳ]|(?:^|\s)(?:қ|ҳ)|ларини|нинг|ни кўр|ҳолати|рўйхати|сони/.test(q) ? 'uz-Cyrl' : 'ru') : 'uz-Latn';
it.each(routing.flatMap(([name, queries]) => queries.map(query => ({ label: `${langOf(query)}/${name}`, name, query }))))('tool/routing $label — $query', ({ name, query }) => {
  expect(firstReadTool(jarvisToolNames, query)?.name).toBe(name);
});

const NEW: readonly JarvisToolName[] = ['shartnoma_svod', 'zakazchik_tolov', 'tolov_zanjir', 'forma3_royxat', 'm29_holat', 'aosr_holat', 'kadr_holat', 'token_balans', 'obyekt_pnl'];
// Yozuv / pul yozish / tashqi mavzu: o'qish vositasiga TUSHMASLIGI shart.
const notRead = ['Buyurtmachi to‘lovini yoz', 'F-3 yarat', 'AOSR qoralama tuz', 'To‘lov qil 5 mln', 'M-29 ni bajar', 'Oylikni hisobla va yoz', 'Создай Ф-3 по объекту', 'Создай задачу для прораба',
  'Проведи оплату заказчика', 'Salom, qalaysan', 'Ob-havo qanday?', 'Qarzni to‘la', 'Tokenni to‘ldir', 'Закрой АОСР', 'Оплатить долг заказчика', 'Buyurtmachi qarzini yopib qo‘y'];
it.each(notRead)('tool/routing negative — %s', query => {
  expect(NEW).not.toContain(firstReadTool(jarvisToolNames, query)?.name);
});

const env = { SUPABASE_URL: 'https://synthetic.supabase.co', SUPABASE_KEY: 'synthetic' } as JarvisEnv;
const scope = { actor: 901, company: 902, question: 'Sinov', objectId: 5, history: [] };
const context = (permissions: string[], role = 'pto', company = 902): RpcNatija => ({ ok: true, status: 200, data: { context_kompaniyalar: [{ kompaniya_id: company, permissions, effective_role: role }] } });
const ALL = ['f2.read', 'fakt.read', 'document.read', 'company.read', 'hr.read', 'payroll.read', 'accounting.read', 'financial.read'];
beforeEach(() => {
  vi.clearAllMocks(); vi.unstubAllGlobals();
  vi.stubGlobal('fetch', vi.fn(async () => Response.json([])));
  m.rpc.mockImplementation(async (_e: unknown, name: string) => name === 't2_agent_fakt_v1'
    ? { ok: true, status: 200, data: { ok: true, fakt: { obyektlar: [{ id: 5, nom: 'Sinov obyekt' }] } } } : { ok: true, status: 200, data: { ok: true } });
});

it.each(NEW.map(name => [name]))('permission/%s hidden and refused without any relevant permission', async name => {
  const tools = jarvisReadTools(env, scope, context(['smeta.read']), ['smeta_pul']);
  expect(tools.visible(name)).toBe(false);
  expect(await tools.run({ name, args: 'Sinov so‘rov' }, true)).toMatchObject({ rad: true });
  expect(m.rpc).not.toHaveBeenCalled(); expect(fetch).not.toHaveBeenCalled();
});
it.each(['shartnoma_svod', 'zakazchik_tolov', 'tolov_zanjir', 'forma3_royxat', 'token_balans'] as const)('permission/%s needs accounting.read or financial.read, not f2.read/company.read alone', name => {
  const base = jarvisTools[name].permissions as readonly string[];
  const noMoney = jarvisReadTools(env, scope, context([...base, 'f2.read', 'company.read', 'fakt.read']), []);
  expect(noMoney.visible(name)).toBe(false);
  for (const money of ['accounting.read', 'financial.read'])
    expect(jarvisReadTools(env, scope, context([...base, money]), []).visible(name)).toBe(true);
});
it.each(['pto', 'prorab', 'rahbar', 'director', 'worker', 'omborchi'])('permission/obyekt_pnl refuses role %s even with accounting.read and never reads the ledger', async role => {
  const tools = jarvisReadTools(env, scope, context(ALL, role), ['smeta_pul']);
  expect(tools.visible('obyekt_pnl')).toBe(false);
  expect(await tools.run({ name: 'obyekt_pnl', args: { from: null, to: null } }, true)).toMatchObject({ rad: true });
  expect(m.rpc).not.toHaveBeenCalled();
});
it.each(['boss', 'admin', 'bugalter'])('permission/obyekt_pnl allows role %s with accounting.read and shows unknown profit as unknown, not zero', async role => {
  m.rpc.mockImplementation(async (_e: unknown, name: string) => name === 't2_agent_fakt_v1'
    ? { ok: true, status: 200, data: { ok: true, fakt: { obyektlar: [{ id: 5, nom: 'Sinov obyekt' }] } } }
    : { ok: true, status: 200, data: { ok: true, pnl: { obyektlar: [{ obyekt_id: 5, daromad: 1000, qqs: 120, foyda_A: null, sabab_A: ['xarajat_2010_yoq'], foyda_B: 250.5, ustamali_A: null }] } } });
  const tools = jarvisReadTools(env, scope, context(['accounting.read'], role), []);
  expect(tools.visible('obyekt_pnl')).toBe(true);
  const answer = await tools.run({ name: 'obyekt_pnl', args: { from: null, to: null } }, true);
  expect(answer?.javob).toContain('noma’lum'); expect(answer?.javob).toContain('xarajat 2010 yoq');
  expect(m.rpc).toHaveBeenCalledWith(env, 't2_kesh_bux_pnl_v1', expect.objectContaining({ p_actor_id: 901, p_kompaniya_id: 902, p_obyekt_ids: [5] }), expect.any(AbortSignal));
});
it('permission/kadr_holat payroll needs payroll.read AND a money permission; headcount alone never shows payroll', async () => {
  m.rpc.mockImplementation(async (_e: unknown, name: string) => name === 't2_hr_xodimlar_v1'
    ? { ok: true, status: 200, data: { ok: true, xodimlar: [{ holat: 'faol' }, { holat: 'faol' }, { holat: 'ketgan' }] } } : { ok: true, status: 200, data: { ok: true, qatorlar: [] } });
  const hrOnly = jarvisReadTools(env, scope, context(['hr.read']), []);
  expect(hrOnly.visible('kadr_holat')).toBe(true);
  expect(await hrOnly.run({ name: 'kadr_holat', args: { oy: '2026-11', payroll: true } }, true)).toMatchObject({ rad: true });
  expect(m.rpc.mock.calls.some(call => call[1] === 't2_hr_oylik_buxgalteriya_v1')).toBe(false);
  const headcount = await hrOnly.run({ name: 'kadr_holat', args: { oy: null, payroll: false } }, true);
  expect(headcount?.javob).toContain('2'); expect(headcount?.javob).not.toMatch(/ism|pinfl|maosh/i);
});
it('tenant/new tools are invisible and unreadable for a foreign company context', async () => {
  const tools = jarvisReadTools(env, scope, context(ALL, 'boss', 999), ['smeta_pul']);
  for (const name of NEW) { expect(tools.visible(name)).toBe(false); expect(await tools.run({ name, args: 'x' }, true)).toMatchObject({ rad: true }); }
  expect(m.rpc).not.toHaveBeenCalled();
});
it('tenant/aosr and m29 read only the resolved object of this company', async () => {
  const tools = jarvisReadTools(env, scope, context(ALL, 'pto'), []);
  await tools.run({ name: 'aosr_holat', args: true }, true); await tools.run({ name: 'm29_holat', args: true }, true);
  const urls = (fetch as unknown as ReturnType<typeof vi.fn>).mock.calls.map(call => String(call[0]));
  expect(urls[0]).toContain('t2_aosr_reestr_v2?obyekt_id=eq.5&kompaniya_id=eq.902');
  expect(urls[1]).toContain('t2_m29_hujjat?obyekt_id=eq.5');
});
