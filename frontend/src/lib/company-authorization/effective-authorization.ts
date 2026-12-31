/**
 * Company Control effective authorization core.
 *
 * Bu modul UI ruxsatini emas, server bilan bir xil fail-closed qaror
 * semantikasini ifodalaydi. Cloudflare BFF yakuniy qarorni DBdagi
 * t2_effective_authorization_v1 orqali olishi shart.
 */
export const PERMISSIONS = [
  'company.read', 'company.profile.update', 'company.member.manage',
  'control.company.read', 'control.company.write',
  'control.global.read', 'control.global.write',
  'project.read', 'project.write', 'object.read', 'object.write',
  'document.read', 'document.write', 'financial.read', 'financial.write',
  'f2.read','f2.import','f2.prepare','f2.approve','f2.cancel','f2.correct',
  'smeta.read','smeta.write','fakt.read','fakt.write','narx.read','narx.write',
  // Ekotizim (docs/architecture/ekotizim/E2 §3.1; SQL: 20261108010000_t2_ekotizim_f1_ruxsat_v1)
  'procurement.read','procurement.write','procurement.approve',
  'supply.offer','supply.fulfil',
  'logistics.read','logistics.dispatch','logistics.trip',
  'warehouse.read','warehouse.write','warehouse.receive',
  'quality.read','quality.inspect','quality.decide',
  'design.read','design.write','design.issue',
  'hr.read','hr.write','hr.pii.read','hr.pii.write','hr.tabel.write',
  'payroll.read','payroll.write',
  'machinery.read','machinery.write','machinery.log',
  'accounting.read','accounting.write','accounting.approve',
  'self.work.read','self.work.write',
  // Uy sotish (SQL: 20261124000000_t2_uy_sotuv_v1)
  'sales.read','sales.write','sales.price','sales.payment',
  // Darvoza jurnali (20270220100000)
  'gate.write',
  // Kassa daftari va orderi (20270303210000): qolgan moliya emas
  'cash.read','cash.write',
  // Geodezist: ijro sxemasi va geodezik akt (20270303210000)
  'survey.write',
] as const;
export type PermissionCode = typeof PERMISSIONS[number];

export const MEMBERSHIP_ROLES = [
  'superadmin', 'admin', 'boss', 'rahbar', 'bugalter', 'pto', 'prorab',
  'buyurtmachi', 'pudratchi', 'kuzatuvchi',
  // Ekotizim rollari (E2 §3.2)
  'omborchi', 'mexanik', 'kadr', 'taminotchi', 'usta', 'brigadir', 'haydovchi', 'inspektor', 'loyihachi',
  // Uy sotish menejeri (20261124000000)
  'sotuvchi',
  // Bo'limlar katalogi uchun yangi a'zo rollari (egasi 05.12; SQL: 20270208000700_t2_yangi_azo_rollar_v1)
  'yurist', 'laborant', 'dispetcher', 'sifat', 'mehnat_muhofaza', 'tender', 'ekspert',
  // Darvoza va oddiy ishchi (20270220100000)
  'qorovul', 'ishchi',
  // Idora rollari (20270303210000_t2_idora_rollar_v1)
  'bosh_muhandis', 'smetachi', 'kassir', 'geodezist',
] as const;
export type CompanyMembershipRole = typeof MEMBERSHIP_ROLES[number];
/**
 * Claude kontrakti bo‘yicha platform roli yangi jadval emas: u joriy,
 * faol `t2_azolik`lardagi superadmin/admin rolidan DBda qayta hisoblanadi.
 * Shu bilan birga active company membership roli mustaqil output bo‘lib qoladi.
 */
export type PlatformRole = 'superadmin' | 'admin' | 'none';
export type ScopeLevel = 'none' | 'read' | 'write' | 'manage';

export type AuthorizationReason =
  | 'ALLOW' | 'AUTH_REQUIRED' | 'UNKNOWN_ROLE' | 'COMPANY_MEMBERSHIP_REQUIRED'
  | 'PLATFORM_ROLE_REQUIRED' | 'CAPABILITY_DISABLED' | 'PROJECT_SCOPE_DENIED'
  | 'OBJECT_SCOPE_DENIED' | 'TARGET_SCOPE_INVALID';

export type AuthorizationContext = {
  actorId: number | null;
  companyId: number | null;
  projectId?: number | null;
  objectId?: number | null;
  permission: PermissionCode;
  capability?: string | null;
};

export type AuthorizationFacts = {
  permissions?: PermissionCode[];
  platformRole: PlatformRole;
  /** Faqat DBdan olingan, joriy kompaniyadagi faol a'zolik roli. */
  membershipRole: string | null;
  /** Platform superadmin target kompaniyani serverda explicit context sifatida tekshirgan. */
  platformCompanyContext?: boolean;
  /** Resolver natijasi: capability bo'lmasa undefined, off bo'lsa false. */
  capabilities?: Record<string, boolean>;
  projectScope?: ScopeLevel;
  objectScope?: ScopeLevel;
  /** Server entity chainni tekshirganini ifodalaydi. */
  targetScopeValid?: boolean;
};

export type EffectiveAuthorization = {
  allowed: boolean;
  reason: AuthorizationReason;
  platformRole: PlatformRole;
  membershipRole: CompanyMembershipRole | null;
  effectiveCapabilities: Record<string, boolean>;
  permissions: PermissionCode[];
  companyId: number | null;
  projectId: number | null;
  objectId: number | null;
};

/** Server sessioni va DBdan olingan targetlar bilan qurilgan yagona context. */
export function resolveAuthorizationContext(input: AuthorizationContext): AuthorizationContext {
  return {
    actorId: input.actorId,
    companyId: input.companyId,
    projectId: input.projectId ?? null,
    objectId: input.objectId ?? null,
    permission: input.permission,
    capability: input.capability ?? null,
  };
}

/** Exported so the Company Control Center's "Rollar va Ruxsatlar" tab can
 * render this SAME table instead of a hand-maintained duplicate — one
 * source of truth, never a parallel one (T2-COMPANY-CONTROL-CLOSEOUT). */
export const ROLE_PERMISSIONS: Record<CompanyMembershipRole, PermissionCode[]> = {
  superadmin: [...PERMISSIONS.filter((p) => !p.startsWith('control.global'))],
  admin: [...PERMISSIONS.filter((p) => !p.startsWith('control.global'))],
  boss: [...PERMISSIONS.filter((p) => !p.startsWith('control.global'))],
  rahbar: ['company.read', 'control.company.read', 'project.read', 'object.read', 'document.read', 'financial.read'],
  bugalter: ['company.read', 'financial.read', 'financial.write', 'document.read'],
  pto: ['company.read', 'project.read', 'project.write', 'object.read', 'object.write', 'document.read', 'document.write'],
  prorab: ['company.read', 'project.read', 'project.write', 'object.read', 'object.write', 'document.read', 'document.write'],
  buyurtmachi: ['company.read', 'project.read', 'object.read', 'document.read', 'financial.read'],
  pudratchi: ['company.read', 'project.read', 'object.read', 'document.read'],
  kuzatuvchi: ['company.read', 'project.read', 'object.read', 'document.read'],
  // Ekotizim rollari — ANIQ ro'yxat; pastdagi eski kengaytma ularga qo'llanmaydi.
  omborchi: ['company.read','object.read','document.read','fakt.read','warehouse.read','warehouse.write','warehouse.receive','procurement.read','logistics.read'],
  mexanik: ['company.read','object.read','document.read','machinery.read','machinery.write','machinery.log','warehouse.read'],
  kadr: ['company.read','object.read','document.read','hr.read','hr.write','hr.pii.read','hr.pii.write','hr.tabel.write'],
  taminotchi: ['company.read','object.read','document.read','procurement.read','procurement.write','procurement.approve','supply.offer','supply.fulfil','logistics.read','logistics.dispatch','warehouse.read'],
  usta: ['company.read','object.read','document.read','fakt.read','self.work.read','self.work.write'],
  brigadir: ['company.read','object.read','document.read','fakt.read','self.work.read','self.work.write','hr.tabel.write'],
  haydovchi: ['company.read','self.work.read','self.work.write','logistics.trip','machinery.log'],
  inspektor: ['company.read','object.read','document.read','quality.read','quality.inspect','quality.decide'],
  loyihachi: ['company.read','object.read','document.read','document.write','design.read','design.write','design.issue'],
  sotuvchi: ['company.read','project.read','object.read','sales.read','sales.write'],
  // Bo'limlar katalogi rollari (20270208000700) — ANIQ ro'yxat, document.read kengaytmasi YO'Q.
  yurist: ['company.read','project.read','object.read','document.read','document.write'],
  laborant: ['company.read','object.read','document.read','document.write','quality.read','quality.inspect'],
  dispetcher: ['company.read','object.read','document.read','logistics.read','logistics.dispatch','machinery.read','machinery.log'],
  sifat: ['company.read','object.read','document.read','fakt.read','quality.read','quality.inspect','quality.decide'],
  mehnat_muhofaza: ['company.read','object.read','document.read','document.write','quality.read','quality.inspect'],
  tender: ['company.read','project.read','document.read','procurement.read','procurement.write','procurement.approve','narx.read','smeta.read'],
  ekspert: ['company.read','project.read','object.read','document.read','document.write','smeta.read','narx.read'],
  qorovul: ['company.read','self.work.read','gate.write'],
  ishchi: ['company.read','self.work.read'],
  // Idora rollari (20270303210000) — ANIQ ro'yxat: bosh muhandis pul hisoboti va kadrni, smetachi fakt/F-2 yozishni, kassir kassadan boshqa hech narsani, geodezist faqat ijro sxemasi va geodezik aktni ko'radi.
  bosh_muhandis: ['company.read','project.read','object.read','document.read','document.write','smeta.read','narx.read','fakt.read','f2.read','f2.approve',
    'quality.read','quality.inspect','quality.decide','design.read','warehouse.read','machinery.read'],
  smetachi: ['company.read','project.read','object.read','document.read','document.write','smeta.read','smeta.write','narx.read','narx.write','fakt.read','f2.read','design.read'],
  kassir: ['company.read','cash.read','cash.write'],
  geodezist: ['company.read','self.work.read','survey.write'],
};

const EKOTIZIM_ROLLARI = new Set<string>(['omborchi','mexanik','kadr','taminotchi','usta','brigadir','haydovchi','inspektor','loyihachi','sotuvchi',
  'yurist','laborant','dispetcher','sifat','mehnat_muhofaza','tender','ekspert','qorovul','ishchi','bosh_muhandis','smetachi','kassir','geodezist']);
/** Mavjud rollarga faqat yangi domen capability lari (SQL bilan bir xil). */
const ESKI_ROLGA_QOSHIMCHA: Partial<Record<CompanyMembershipRole, PermissionCode[]>> = {
  rahbar: ['procurement.read','logistics.read','warehouse.read','quality.read','design.read','hr.read','payroll.read','machinery.read','sales.read'],
  bugalter: ['accounting.approve','payroll.read','payroll.write','procurement.read','warehouse.read','hr.read','sales.read','sales.payment'],
  pto: ['procurement.read','procurement.write','warehouse.read','logistics.read','quality.read','design.read','hr.read','machinery.read'],
  prorab: ['procurement.read','procurement.write','warehouse.read','warehouse.receive','logistics.read','quality.read','design.read','hr.read','hr.tabel.write','machinery.read'],
};

// Compatibility mirror of t2_role_permissions_v2. Individual decisions come from DB snapshots.
for (const role of MEMBERSHIP_ROLES) {
  if (['superadmin','admin','boss'].includes(role) || EKOTIZIM_ROLLARI.has(role)) continue;
  const p=ROLE_PERMISSIONS[role];
  // Egasi 2026-12-14 (20270212004905): kuzatuvchi tannarx (narx.read) ko'rmaydi; pto da financial.*/accounting.* yo'q.
  if(p.includes('document.read')) p.push('f2.read','smeta.read','fakt.read',...(role==='kuzatuvchi'?[]:(['narx.read'] as PermissionCode[])));
  // Egasi (JQA-10, 20261110100000): buxgalter F2 ni faqat o'qiydi — yozish capability lari faqat pto/prorab da.
  if(['pto','prorab'].includes(role)) p.push('f2.import','f2.prepare','f2.approve','f2.cancel','f2.correct');
  if(p.includes('object.write')) p.push('smeta.write','fakt.write','narx.write');
  p.push(...(ESKI_ROLGA_QOSHIMCHA[role] ?? []));
  if(p.includes('financial.read')) p.push('accounting.read');
  if(p.includes('financial.write')) p.push('accounting.write');
  ROLE_PERMISSIONS[role]=[...new Set(p)];
}

const PLATFORM_PERMISSIONS: Record<Exclude<PlatformRole, 'none'>, PermissionCode[]> = {
  superadmin: [...PERMISSIONS],
  admin: [],
};

const LEVEL: Record<ScopeLevel, number> = { none: 0, read: 1, write: 2, manage: 3 };
const isMembershipRole = (role: string | null): role is CompanyMembershipRole =>
  role != null && (MEMBERSHIP_ROLES as readonly string[]).includes(role);
const scopeNeeded = (permission: PermissionCode) => permission.startsWith('project.') || permission.startsWith('object.');
const scopeLevelNeeded = (permission: PermissionCode): ScopeLevel => permission.endsWith('.write') ? 'write' : 'read';

function denied(ctx: AuthorizationContext, facts: AuthorizationFacts, reason: AuthorizationReason, membershipRole: CompanyMembershipRole | null = null): EffectiveAuthorization {
  return {
    allowed: false, reason, platformRole: facts.platformRole, membershipRole,
    effectiveCapabilities: facts.capabilities ?? {}, permissions: [],
    companyId: ctx.companyId, projectId: ctx.projectId ?? null, objectId: ctx.objectId ?? null,
  };
}

/** DB facts bilan bir xil strict semantika. Noma'lumlik ruxsatga teng emas. */
export function effectiveAuthorization(ctx: AuthorizationContext, facts: AuthorizationFacts): EffectiveAuthorization {
  if (!Number.isInteger(ctx.actorId) || (ctx.actorId ?? 0) <= 0) return denied(ctx, facts, 'AUTH_REQUIRED');
  if (facts.targetScopeValid === false) return denied(ctx, facts, 'TARGET_SCOPE_INVALID');

  const membership = facts.membershipRole;
  if (membership != null && !isMembershipRole(membership)) return denied(ctx, facts, 'UNKNOWN_ROLE');

  // Global request hech qachon company membership bilan ko'tarilmaydi.
  if (ctx.companyId == null) {
    if (facts.platformRole === 'none') return denied(ctx, facts, 'PLATFORM_ROLE_REQUIRED');
    const permissions = PLATFORM_PERMISSIONS[facts.platformRole];
    if (!permissions.includes(ctx.permission)) return denied(ctx, facts, 'PLATFORM_ROLE_REQUIRED');
    if (ctx.capability && facts.capabilities?.[ctx.capability] === false) return denied(ctx, facts, 'CAPABILITY_DISABLED');
    return { allowed: true, reason: 'ALLOW', platformRole: facts.platformRole, membershipRole: null,
      effectiveCapabilities: facts.capabilities ?? {}, permissions,
      companyId: null, projectId: ctx.projectId ?? null, objectId: ctx.objectId ?? null };
  }

  // Synthetic membership yaratilmaydi: superadmin explicit server context bilan
  // company operationni bajarishi mumkin; domain command esa actor+targetni audit qiladi.
  const platformInCompany = facts.platformRole === 'superadmin' && facts.platformCompanyContext === true;
  if (!membership && !platformInCompany) return denied(ctx, facts, 'COMPANY_MEMBERSHIP_REQUIRED');
  const permissions = platformInCompany ? PLATFORM_PERMISSIONS.superadmin : (facts.permissions ?? ROLE_PERMISSIONS[membership!]);
  if (!permissions.includes(ctx.permission)) return denied(ctx, facts, 'COMPANY_MEMBERSHIP_REQUIRED', membership ?? null);
  if (ctx.capability && facts.capabilities?.[ctx.capability] === false) return denied(ctx, facts, 'CAPABILITY_DISABLED', membership ?? null);

  if (scopeNeeded(ctx.permission) && !platformInCompany && membership !== 'boss' && membership !== 'admin') {
    if (ctx.projectId == null) return denied(ctx, facts, 'TARGET_SCOPE_INVALID', membership ?? null);
    const needed = LEVEL[scopeLevelNeeded(ctx.permission)];
    const projectAllowed = LEVEL[facts.projectScope ?? 'none'] >= needed;
    const objectAllowed = ctx.objectId != null && LEVEL[facts.objectScope ?? 'none'] >= needed;
    if (!projectAllowed && !objectAllowed) {
      return denied(ctx, facts, ctx.objectId == null ? 'PROJECT_SCOPE_DENIED' : 'OBJECT_SCOPE_DENIED', membership ?? null);
    }
  }

  return { allowed: true, reason: 'ALLOW', platformRole: facts.platformRole, membershipRole: membership ?? null,
    effectiveCapabilities: facts.capabilities ?? {}, permissions,
    companyId: ctx.companyId, projectId: ctx.projectId ?? null, objectId: ctx.objectId ?? null };
}

/** UI faqat affordance uchun ishlatadi; server qarori o‘rnini bosa olmaydi. */
export function authorize(ctx: AuthorizationContext, facts: AuthorizationFacts): EffectiveAuthorization {
  return effectiveAuthorization(resolveAuthorizationContext(ctx), facts);
}

export function hasCapability(facts: AuthorizationFacts, capability: string): boolean {
  return facts.capabilities?.[capability] === true;
}

export function canAccessProject(ctx: Omit<AuthorizationContext, 'permission'>, facts: AuthorizationFacts, write = false): EffectiveAuthorization {
  return authorize({ ...ctx, permission: write ? 'project.write' : 'project.read' }, facts);
}

export function canAccessObject(ctx: Omit<AuthorizationContext, 'permission'>, facts: AuthorizationFacts, write = false): EffectiveAuthorization {
  return authorize({ ...ctx, permission: write ? 'object.write' : 'object.read' }, facts);
}

export type CompanyChoice = { kind: 'static' | 'selector' | 'onboarding' | 'global'; companyId: number | null };
export function companyChoice(companyIds: number[], savedCompanyId: number | null, platformRole: PlatformRole): CompanyChoice {
  const unique = [...new Set(companyIds.filter((id) => Number.isInteger(id) && id > 0))];
  if (unique.length === 0) return platformRole === 'superadmin' ? { kind: 'global', companyId: null } : { kind: 'onboarding', companyId: null };
  if (unique.length === 1) return { kind: 'static', companyId: unique[0] };
  return { kind: 'selector', companyId: unique.includes(savedCompanyId ?? -1) ? savedCompanyId : null };
}
