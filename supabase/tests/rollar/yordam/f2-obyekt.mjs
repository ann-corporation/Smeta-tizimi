// PTO / direktor / bugalter sinovlari uchun ikkinchi obyekt: hammasi SHLYUZ orqali, ekran yuboradigan shaklda quriladi (SQL ga to'g'ridan yozilmaydi).
// F-2 haqiqiy shaklda (frontend/src/lib/f2-tayyor.ts): ISH qatori narxsiz, pul RESURS qatorlarida. rol-sahna.mjs dagi S.f2 da esa pul ish qatorida —
// server yadrosi (barg qoidasi) uni 0 deb sanaydi, shuning uchun pul tengligi shu obyektda tekshiriladi.
// Noyabr: A 6 m3 = 10 560 000 (beton 3 060 000 + armatura 7 200 000 + ishchi 300 000; qoplama narxsiz), B 12 m2 = 12 000 000. Jami 22 560 000.
export const OYLAR = { noy: '2026-11-01', dek: '2026-12-01' };
const kes = (x, n) => Math.round((x + Number.EPSILON) * 10 ** n) / 10 ** n;

export async function f2Obyekt({ S, kim, one, sql }, { nom = 'Sinov obyekt 2', raqam = 'SH-2' } = {}) {
  const pto = kim('K', 'pto'), boss = kim('K', 'boss'), prorab = kim('K', 'prorab');
  const ok = (n, r) => { if (r.status >= 300 || r.j?.ok === false) throw new Error(`QURISH: ${n} -> ${r.status} ${JSON.stringify(r.j).slice(0, 300)}`); return r.j; };
  const O = ok('obyekt', await pto.yoz('obyekt_yarat', { nom, loyiha_id: S.loyiha })).obyekt_id;
  const sh = ok('shartnoma', await pto.yoz('shartnoma_saqla_v2', { obyektlar: [O], malumot: { raqam, nom: 'Sinov shartnoma 2', loyiha_id: S.loyiha, summa_bez_nds: 100000000, nds: 12000000, jami_nds_bilan: 112000000, asosiy: true },
    tomonlar: [{ rol: 'zakazchik', nom: S.B.nom, inn: S.B.inn }, { rol: 'pudratchi', nom: S.K.nom, inn: S.K.inn }] })).id;
  const bolim = ok("bo'lim", await pto.yoz('smeta_bolim_yarat_v1', { obyekt_id: O, nom: 'Poydevor', sabab: 'sinov' })).qator_id;
  const ish = async (n, birlik, hajm, kod, resurslar) => ok(n, await pto.yoz('ish_abc_saqla_v1', { obyekt_id: O, command: 'additional', ota_qator_id: bolim, ish: { nom: n, birlik, hajm, kod }, resurslar, sabab: 'sinov smeta',
    kutilgan_versiya: (await one(`select versiya from t2_qator where id = $1`, [bolim])).versiya })).qator_id;
  const A = await ish('Beton quyish', 'm3', 10, 'S-A', [{ nom: 'Beton M300', birlik: 'm3', norma: 1.02, kat: 'МАТ', narx: 500000 }, { nom: 'Armatura A500', birlik: 't', norma: 0.1, kat: 'МАТ', narx: 12000000 },
    { nom: 'Ishchi', birlik: 'soat', norma: 5, kat: 'ЧЕЛ', narx: 10000 }, { nom: 'Qoplama', birlik: 'm2', norma: 2, kat: 'МАТ' }]);
  const B = await ish('Qolip', 'm2', 20, 'S-B', [{ nom: 'Qolip taxtasi', birlik: 'm3', norma: 0.5, kat: 'МАТ', narx: 2000000 }]);
  /** Ekrandagidek F-2 qatorlari: ish narxsiz, resurs hajmi = norma x ish hajmi, summa = hajm x narx. Almashtirilgan resurs kirmaydi. */
  const qur = async (juftlar) => {
    const q = await sql(`select r.id, r.ota_id, r.norma, r.narx from t2_qator r where r.obyekt_id = $1 and r.tur = 'rs' and r.versiya_holat = 'faol' and not exists (select 1 from t2_qator z where z.replaces_line_id = r.id) order by r.id`, [O]);
    return juftlar.flatMap(([w, h]) => [{ qator_id: w, certified_quantity: h, price_intentionally_absent: true }, ...q.filter((x) => x.ota_id === w).map((x) => {
      const hajm = kes(h * Number(x.norma), 6); return x.narx == null ? { qator_id: x.id, certified_quantity: hajm, price_intentionally_absent: true }
        : { qator_id: x.id, certified_quantity: hajm, certified_unit_price: Number(x.narx), certified_amount: kes(hajm * Number(x.narx), 2) }; })]);
  };
  const versiya = async (id) => (await one(`select versiya from t2_akt where id = $1`, [id])).versiya;
  const holat = async (odam, akt_id, to_status, b = {}) => odam.yoz('akt_lifecycle_transition_v1', { akt_id, to_status, kutilgan_versiya: await versiya(akt_id), ...b });
  const tasdiqla = async (akt_id) => { for (const [to, k] of [['submitted', pto], ['checked', boss], ['approved', boss]]) ok('F-2 ' + to, await holat(k, akt_id, to)); };
  for (const [id, hajm, sana] of [[A, 6, '2026-11-12'], [B, 12, '2026-11-20']]) ok('fakt', await prorab.yoz('fakt_yoz_v2', { obyekt_id: O, sana, qatorlar: [{ qator_id: id, hajm }] }));
  const f2n = ok('F-2 noyabr', await pto.yoz('akt_yarat_v2', { obyekt_id: O, oy: OYLAR.noy, qatorlar: await qur([[A, 6], [B, 12]]), raqam: `${raqam}/11` })).akt_id;
  await tasdiqla(f2n);
  return { O, sh, bolim, A, B, f2n, qur, versiya, holat, tasdiqla, ok };
}
