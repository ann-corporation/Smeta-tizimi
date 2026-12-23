/** Shared read-tool contract. The server binds the actor, company and handler. */
export const jarvisTools = {
  object_search: { mode: 'read', description: 'Find a company object by name. Query example: Obyektni top Sinov obyekt.', permissions: ['smeta.read'] },
  estimate_row: { mode: 'read', description: 'Find an exact estimate shifr. Query example: Smeta qatori E06-01-001-1.', permissions: ['smeta.read'] },
  material_prices: { mode: 'read', description: 'Compare source estimate unit prices across company objects. Receipt prices are not included. Query: Obyektlar bo‘yicha M200 beton narxlari.', permissions: ['smeta.read'] },
  estimate_price: { mode: 'read', description: 'Read resource prices in an object estimate. Query example: Smetada M200 beton narxi?', permissions: ['smeta.read'] },
  work_usage: { mode: 'read', description: 'Read company-wide work and resource counts in active estimates. Accepts up to eight explicit norm codes or a searched work name. Example: G‘isht terish necha marta ishlatilgan?', permissions: ['smeta.read'] },
  norm_reference: { mode: 'read', description: 'Read a normative reference by ShNQ code. Query example: ShNQ 4.02.06-04.', permissions: ['company.read'] },
  catalog_price: { mode: 'read', description: 'Read the price catalog by name, code or row number. Query example: Katalogda M200 beton narxi?', permissions: ['company.read'] },
  f2_register: { mode: 'read', description: 'Read the F2 register or act status. Query example: F2 № S-1 holati.', permissions: ['f2.read'] },
  cumulative: { mode: 'read', description: 'Read a cumulative statement. Query example: Nakopitelniy 2026-06.', permissions: ['f2.read'] },
  discrepancy: { mode: 'read', description: 'Read estimate and actual quantity discrepancies. Query example: Slichitelniy vedomost.', permissions: ['fakt.read', 'document.read'] },
  warehouse_balance: { mode: 'read', description: 'Read warehouse stock. Query example: Ombor #7 qoldig‘i: sement.', permissions: ['warehouse.read'] },
  transport_tekshir: { mode: 'read', description: 'Audit the transport kind (foiz / tkm / narx_ichida) of an object and its errors (double transport). Query example: Transport tekshir.', permissions: ['smeta.read'] },
  document_search: { mode: 'read', description: 'Find a document by ID or quoted filename. Query example: «Sinov.xlsx» ni top.', permissions: ['document.read'] },
  task_list: { mode: 'read', description: 'Read my open tasks or tasks due today in the current object context. Query: Mening ochiq topshiriqlarim.', permissions: ['company.read'] },
  approval_queue: { mode: 'read', description: 'Read documents awaiting my decision; does not approve or sign. Query: Tasdiqlash navbati.', permissions: ['document.read'] },
  estimate_total: { mode: 'read', description: 'Read object estimate cost with source footer markup and VAT using the existing money core. Query: Smeta qiymati ustama va QQS bilan.', permissions: ['smeta.read'] },
  narx_dinamika: { mode: 'read', description: 'Read resource price dynamics of an object from the cache: remaining-work price growth, sensitivity of one resource to a percent change, resources with unknown price, and a labelled PROGNOZ trend. No live recalculation. Query: Obyektda qolgan ish qancha qimmatlashadi? Sement 20% oshsa foydamiz qancha kamayadi?', permissions: ['smeta.read'] },
  shartnoma_svod: { mode: 'read', description: 'Read the company contract summary: contract amount, DS, F-2, F-3, payments. Money tool. Query: Shartnoma svodi.', permissions: ['f2.read'] },
  zakazchik_tolov: { mode: 'read', description: 'Read customer payment notices (incoming/outgoing) and their status. Money tool; never posts a payment. Query: Buyurtmachi to‘lovlari holati.', permissions: ['f2.read'] },
  tolov_zanjir: { mode: 'read', description: 'Read the payment chain (F-2, F-3, payments, advance offset) and customer debt. Money tool. Query: Buyurtmachi qarzi, to‘lov zanjiri.', permissions: ['f2.read'] },
  forma3_royxat: { mode: 'read', description: 'List F-3 documents of the current object with status. Money tool. Query: Obyektning F-3 ro‘yxati va holati.', permissions: ['f2.read'] },
  m29_holat: { mode: 'read', description: 'Read M-29 material issue status of the current object (period, status, rows, negative balance). Query: M-29 holati.', permissions: ['fakt.read'] },
  aosr_holat: { mode: 'read', description: 'Read AOSR / executive document status of the current object (draft, signed, missing). Query: AOSR holati.', permissions: ['document.read'] },
  kadr_holat: { mode: 'read', description: 'Read HR headcount and, for payroll readers, the monthly payroll posting status. No personal data. Query: Xodimlar soni, oylik holati.', permissions: [] },
  token_balans: { mode: 'read', description: 'Read the company token balance and plan. Money tool. Query: Token balansi qancha?', permissions: ['company.read'] },
  obyekt_pnl: { mode: 'read', description: 'Read object profit and loss (P&L) from the ledger cache. Boss, admin and accountant only. Query: Obyekt foyda va zarari.', permissions: ['accounting.read'] },
  yuk_holat: { mode: 'read', description: 'Read company cargo (yuk birjasi) and trip status: counts by status, or one cargo trip step by id. No prices, phones or coordinates. Query: Yuklar holati. Yuk #12 holati.', permissions: ['procurement.read'] },
  narx_tannarx: { mode: 'read', description: 'Read real cost and prices over time: what an object really cost by year, remaining work at current prices, cheaply closed F-2 lines, price history of a resource, supplier prices over 12 months. Query: Obyekt aslida qancha turdi? Qolgan ish bugungi narxda qancha? Beton narxi tarixi.', permissions: ['financial.read'] },
  pul_qotgan: { mode: 'read', description: 'Where money is stuck (not yet F-2, F-3, unpaid, unused material, advances) as on the Moliya page. Query example: "Pul qayerda qotib qolgan?" / "Где застряли деньги?".', permissions: ['financial.read'] },
  obyekt_zarar: { mode: 'read', description: 'Which objects of the company are loss-making and why. Query example: "Qaysi obyekt zararda va nega?" / "Какие объекты в убытке?".', permissions: ['financial.read'] },
  kim_kechiktiryapti: { mode: 'read', description: 'Who is delaying work, how many items and how long. Query example: "Kim kechiktiryapti?" / "Кто задерживает?".', permissions: ['financial.read'] },
  material_farq: { mode: 'read', description: 'Material estimate versus actual, including F-2 lines closed below the real receipt price. Query example: "Material smeta va haqiqat farqi qancha?" / "Расхождение материалов по смете и факту".', permissions: ['financial.read'] },
  oy_kerak: { mode: 'read', description: 'What money is needed this month and what is expected from the customer. Query example: "Bu oyga qancha pul kerak?" / "Сколько денег нужно в этом месяце?".', permissions: ['financial.read'] },
  taminot_narx: { mode: 'read', description: 'Supply price control: receipts priced or unpriced and why, suppliers whose price rose. Query example: "Qaysi yetkazib beruvchi qimmatlashtirdi?" / "Какой поставщик подорожал?".', permissions: ['document.read'] },
  imzo_nazorat: { mode: 'read', description: 'Signature control: waiting signatures, copies changed or cancelled after issue (managers only). Query example: "Imzo kutayotgan hujjatlar va o‘zgargan nusxalar" / "Что ждут подписи?".', permissions: ['document.read'] },
  pto_qarz: { mode: 'read', description: 'PTO document debt: hidden-work acts and other documents missing, unsigned, undated. Query example: "PTO hujjat qarzi qancha?" / "Долг ПТО по документам".', permissions: ['document.read', 'smeta.read'] },
} as const;

export type JarvisToolName = keyof typeof jarvisTools;
export const JARVIS_MONEY_ANY = ['accounting.read', 'financial.read'] as const;
/** Extra visibility rules: `any` — at least one listed permission; `roles` — the effective company role must be listed. Enforced by the server, never by the model. */
export const jarvisToolRules: Partial<Record<JarvisToolName, { any?: readonly string[]; roles?: readonly string[] }>> = {
  shartnoma_svod: { any: JARVIS_MONEY_ANY }, zakazchik_tolov: { any: JARVIS_MONEY_ANY }, tolov_zanjir: { any: JARVIS_MONEY_ANY },
  forma3_royxat: { any: JARVIS_MONEY_ANY }, token_balans: { any: JARVIS_MONEY_ANY },
  kadr_holat: { any: ['hr.read', 'payroll.read'] },
  obyekt_pnl: { roles: ['boss', 'admin', 'bugalter'] },
  imzo_nazorat: { roles: ['superadmin', 'admin', 'boss', 'rahbar', 'director'] },
};
export const jarvisToolNames = Object.keys(jarvisTools) as JarvisToolName[];
export const jarvisToolParameters = {
  type: 'object', additionalProperties: false, required: ['query'],
  properties: { query: { type: 'string', minLength: 2, maxLength: 240 } },
} as const;
export const jarvisToolCallSchema = {
  type: 'object', additionalProperties: false, required: ['name', 'arguments'],
  properties: { name: { type: 'string', enum: jarvisToolNames }, arguments: jarvisToolParameters },
} as const;

export function parseJarvisToolCall(value: unknown): { name: JarvisToolName; query: string } | null {
  if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).length !== 2) return null;
  const { name, arguments: args } = value as { name?: unknown; arguments?: unknown };
  if (typeof name !== 'string' || !Object.hasOwn(jarvisTools, name) || !args || typeof args !== 'object' ||
      Array.isArray(args) || Object.keys(args).length !== 1 || !Object.hasOwn(args, 'query')) return null;
  const query = (args as { query: unknown }).query;
  if (typeof query !== 'string' || query.trim().length < 2 || query.length > 240) return null;
  return { name: name as JarvisToolName, query: query.trim() };
}
