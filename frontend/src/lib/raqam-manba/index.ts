/**
 * BITTA RAQAM — BITTA MANBA (egasi qarori). Har ko'rsatkich uchun bitta tanlovchi; ekranlar formulani o'zi yozmaydi.
 * Manba — rahbar paneli paketi (`useRahbarPanel(kompaniyaId)`, davrsiz). Pul arifmetikasi faqat lib/hisob-yadro orqali.
 * Noma'lum — null (ekranda «—»), 0 emas. Saqlangan pul o'zgarmaydi; ekrandagi ayirma ekrandagi yaxlitlangan sonlardan.
 *
 * Qarz = buyurtmachi QABUL QILGAN F-2 (QQS bilan) − to'lovlar (avans ichida). Qabul qilinmagan F-2 — alohida qator.
 * Qamrovda (kompaniya / obyekt / shartnoma) BIRORTA ham qabul belgisi bo'lmasa (egasi qarori): qarz = tasdiqlangan F-2 − to'lovlar,
 * «qabul belgilanmagan» belgisi bilan, ajratishsiz. Birinchi belgidan boshlab yuqoridagi qoida ishlaydi.
 * Server `qabul` kalitini bermasa (migratsiya 20270227110000 qo'llanmagan) — avvalgi asos (tasdiqlangan F-2) va ta'rifda shu aytiladi.
 */
import { t } from '../../i18n/til';
import { ayirma2, yaxlit2N, yigindi2, yigindi2Qatiy, kopBol2 } from '../hisob-yadro/yaxlit';
import type { RahbarObyekt, RahbarPanel } from '../../api/t2-rahbar-panel';

export type Yosh = { k0_30: number; k30_60: number; k60: number };
export type QabulObyekt = { obyekt_id: number; qabul: number | null; qabul_qilinmagan: number | null; akt_soni: number; qabul_soni: number };
export type Qabul = {
  jami: { tasdiqlangan: number | null; qabul: number | null; qabul_qilinmagan: number | null; yuborilgan: number | null; akt_soni: number; qabul_soni: number; yosh: Yosh | null };
  obyektlar: QabulObyekt[];
};
/** 'belgisiz' — qamrovda qabul belgisi yo'q; 'tasdiqlangan' — eski server (qabul hisoblanmaydi). */
export type QarzAsosi = 'qabul' | 'belgisiz' | 'tasdiqlangan';
export type Qarz = {
  /** Ishorali: manfiy — yopilmagan avans. */
  qiymat: number | null; asos: QarzAsosi; hujjat: number | null; tolangan: number | null;
  /** Qabul qilinmagan F-2 (qarzga kirmaydi); server hisoblamasa — null. */
  qabulQilinmagan: number | null; yosh: Yosh | null;
};

const son = (x: unknown): number | null => (typeof x === 'number' && Number.isFinite(x) ? x : null);
const obyektmi = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);

/** Server `qabul` blokini chegarada tekshiradi; buzuq yoki yo'q bo'lsa — null (eski asosga qaytiladi). */
export function qabulOqi(p: RahbarPanel): Qabul | null {
  const x = (p as unknown as { qabul?: unknown }).qabul;
  if (!obyektmi(x) || !obyektmi(x.jami) || !Array.isArray(x.obyektlar)) return null;
  const j = x.jami, y = j.yosh;
  return {
    jami: {
      tasdiqlangan: son(j.tasdiqlangan), qabul: son(j.qabul), qabul_qilinmagan: son(j.qabul_qilinmagan), yuborilgan: son(j.yuborilgan),
      akt_soni: son(j.akt_soni) ?? 0, qabul_soni: son(j.qabul_soni) ?? 0,
      yosh: obyektmi(y) ? { k0_30: son(y.k0_30) ?? 0, k30_60: son(y.k30_60) ?? 0, k60: son(y.k60) ?? 0 } : null,
    },
    obyektlar: x.obyektlar.filter(obyektmi).map((o) => ({
      obyekt_id: Number(o.obyekt_id), qabul: son(o.qabul), qabul_qilinmagan: son(o.qabul_qilinmagan), akt_soni: son(o.akt_soni) ?? 0, qabul_soni: son(o.qabul_soni) ?? 0,
    })),
  };
}

const ayir = (hujjat: number | null, tolangan: number | null) => ayirma2(yaxlit2N(hujjat), yaxlit2N(tolangan));

/** Kompaniya (yoki paket qamrovi) bo'yicha buyurtmachi qarzi. */
export function qarz(p: RahbarPanel): Qarz {
  const q = qabulOqi(p), d = p.kartalar?.debitor;
  const tolangan = son(d?.tolangan) ?? son(p.kartalar?.tolandi?.jami);
  const belgisiz = !!q && q.jami.akt_soni > 0 && q.jami.qabul_soni === 0;
  if (q && !belgisiz) return { qiymat: ayir(q.jami.qabul, tolangan), asos: 'qabul', hujjat: q.jami.qabul, tolangan, qabulQilinmagan: q.jami.qabul_qilinmagan, yosh: q.jami.yosh };
  return { qiymat: son(d?.qiymat), asos: belgisiz ? 'belgisiz' : 'tasdiqlangan', hujjat: son(d?.hujjatlangan), tolangan: son(d?.tolangan), qabulQilinmagan: null, yosh: d?.yosh ?? null };
}

/** Musbat qarz qismi (qarz yo'q — 0, noma'lum — null). */
export const qarzQismi = (v: number | null): number | null => (v == null ? null : Math.max(0, v));
/** Yopilmagan avans: to'lovlarning hujjatdan oshgan qismi (yo'q — 0, noma'lum — null). */
export const avansQismi = (v: number | null): number | null => (v == null ? null : v < 0 ? -v : 0);
export const avans = (p: RahbarPanel): number | null => avansQismi(qarz(p).qiymat);

/** Qamrov obyektlarida tasdiqlangan akt bor, lekin birortasida ham qabul belgisi yo'q. */
function qamrovBelgisiz(q: Qabul, obyektlar: readonly number[]): boolean {
  const xs = q.obyektlar.filter((x) => obyektlar.includes(x.obyekt_id));
  return xs.some((x) => x.akt_soni > 0) && xs.every((x) => x.qabul_soni === 0);
}
export function obyektBelgisiz(p: RahbarPanel, obyektId: number): boolean {
  const q = qabulOqi(p);
  return !!q && qamrovBelgisiz(q, [obyektId]);
}
export function shartnomaBelgisiz(p: RahbarPanel, shartnomaId: number): boolean {
  const q = qabulOqi(p), s = p.shartnomalar.find((x) => x.id === shartnomaId);
  return !!q && !!s && qamrovBelgisiz(q, s.obyektlar);
}

export function obyektQarzi(p: RahbarPanel, o: RahbarObyekt): number | null {
  const q = qabulOqi(p);
  if (!q || qamrovBelgisiz(q, [o.obyekt_id])) return o.qarz ?? null;
  const qo = q.obyektlar.find((x) => x.obyekt_id === o.obyekt_id);
  return qo ? ayir(qo.qabul, o.tolangan) : null;
}

/** Shartnoma bo'yicha qarz (ishorali). Paketda shartnoma yo'q yoki biror summa noma'lum — null. */
export function shartnomaQarzi(p: RahbarPanel, shartnomaId: number): number | null {
  const s = p.shartnomalar.find((x) => x.id === shartnomaId);
  if (!s) return null;
  const q = qabulOqi(p);
  const hujjat = q && !qamrovBelgisiz(q, s.obyektlar)
    ? yigindi2Qatiy(s.obyektlar.map((id) => q.obyektlar.find((x) => x.obyekt_id === id)?.qabul ?? null))
    : s.f2_qqs_bilan;
  return ayir(hujjat, s.tolangan);
}

/** Obyektning qabul kutayotgan F-2 si (qarzga kirmaydi); server hisoblamasa — null. */
export const obyektKutilmoqda = (p: RahbarPanel, obyektId: number): number | null =>
  (obyektBelgisiz(p, obyektId) ? null : qabulOqi(p)?.obyektlar.find((x) => x.obyekt_id === obyektId)?.qabul_qilinmagan ?? null);

/** Obyekt shartnomalariga yozilgan, lekin birorta obyektga bog'lanmagan to'lov: obyektlarga TAQSIMLANMAYDI, «shartnoma bo'yicha» ko'rsatiladi. */
export function shartnomaDarajasidagiTolov(p: RahbarPanel, obyektId: number): number | null {
  const qoldiqlar = p.shartnomalar.flatMap((s) => {
    if (s.tolangan == null || !s.obyektlar?.includes(obyektId)) return [];
    const obyektlarda = yigindi2(s.obyektlar.map((id) => p.obyektlar.find((o) => o.obyekt_id === id)?.tolangan ?? 0));
    const q = ayirma2(yaxlit2N(s.tolangan), yaxlit2N(obyektlarda));
    return q != null && q > 0 ? [q] : [];
  });
  return qoldiqlar.length ? yigindi2(qoldiqlar) : null;
}

/** Daromad: davrdagi tasdiqlangan F-2, ustamali, QQS siz (buxgalteriya Forma 2 — boshqa manba: provodkalar). */
export const daromad = (p: RahbarPanel): number | null => son(p.kartalar?.rentabellik?.daromad);

/** Rentabellik tannarxi nima sabab to'liq emas (bo'sh - to'liq yoki eski server aytmagan). Tannarx oshsa marja faqat kamayadi: ko'rsatilgan foiz - yuqori chegara. */
export function tannarxKamchiligi(p: RahbarPanel, pul: (v: number) => string): string[] {
  const r = p.kartalar?.rentabellik, q = r?.toliqlik;
  if (!q || q.toliq || r?.tannarx == null) return [];
  const turlar = q.yetishmaydi.flatMap((k) => (TUR[k] ? [TUR[k]()] : []));
  return [
    ...((q.material_yozilmagan ?? 0) > 0 ? [t('olingan material {pul} xarajatga yozilmagan', { pul: pul(q.material_yozilmagan as number) })] : []),
    ...(q.narxsiz_kirim_soni > 0 ? [t('{n} ta kirimning narxi yo‘q', { n: q.narxsiz_kirim_soni })] : []),
    ...(turlar.length ? [t('xarajati yozilmagan: {turlar}', { turlar: turlar.join(', ') })] : []),
  ];
}
const TUR: Record<string, () => string> = { ЧЕЛ: () => t('ish haqi'), МАШ: () => t('mashina'), МАТ: () => t('material'), ОБ: () => t('uskuna') };

/** Bajarilish %: tasdiqlangan summa (ustamali, QQS siz) / shartnoma summasi (QQS siz). */
export function shartnomaFoizi(ustamaliQqssiz: number | null | undefined, shartnomaQqssiz: number | null | undefined): number | null {
  return ustamaliQqssiz == null || !shartnomaQqssiz ? null : kopBol2(ustamaliQqssiz, 100, shartnomaQqssiz);
}
/** Kompaniya bo'yicha — server paketidagi nisbat (ikkalasi QQS bilan — QQS siz nisbatga teng). */
export const bajarilishFoizi = (p: RahbarPanel): number | null => son(p.kartalar?.bajarildi?.foiz_shartnoma);

/** Fakt − F-2: ekranda ko'rinadigan (yaxlitlangan) sonlardan. */
export const topshirilmagan = (fakt: number | null | undefined, f2: number | null | undefined): number | null =>
  ayirma2(yaxlit2N(fakt), yaxlit2N(f2));

/** Smeta qiymati shartnomadan katta bo'lgan shartnomalar; smetasi to'liq ma'lum bo'lmaganlari sanalmaydi. */
export function smetaShartnomadanKatta(p: RahbarPanel): { soni: number; farq: number } {
  const farqlar = p.shartnomalar.flatMap((s) => {
    if (s.qqs_bilan == null || !s.obyektlar?.length) return [];
    const smeta = yigindi2Qatiy(s.obyektlar.map((id) => {
      const o = p.obyektlar.find((x) => x.obyekt_id === id);
      return (o?.smeta_joriy ?? o?.smeta)?.qqs_bilan ?? null;
    }));
    const f = topshirilmagan(smeta, s.qqs_bilan);
    return f != null && f > 1 ? [f] : [];
  });
  return { soni: farqlar.length, farq: yigindi2(farqlar) };
}

/** Panelning qarzga bog'liq hamma joyi (karta, matritsa, prognoz, diqqat, Excel) bitta tanlovchidan. Takror chaqirish xavfsiz. */
export function raqamliPanel(p: RahbarPanel): RahbarPanel {
  const q = qabulOqi(p);
  const diqqat = (p.diqqat ?? []).flatMap((d) => {
    if (d.kod === 'fakt_topshirilmagan' || d.kod === 'f2_faktdan_oshgan') {
      const o = p.obyektlar.find((x) => x.obyekt_id === d.obyekt_id);
      if (!o?.fakt && !o?.f2) return [d];
      const fakt = o.fakt?.qqs_bilan ?? (d.kod === 'f2_faktdan_oshgan' ? 0 : null);
      const f2 = o.f2?.qqs_bilan ?? (d.kod === 'fakt_topshirilmagan' ? 0 : null);
      const summa = d.kod === 'fakt_topshirilmagan' ? topshirilmagan(fakt, f2) : topshirilmagan(f2, fakt);
      return [summa == null ? d : { ...d, summa_tasir: summa }];
    }
    if (q && d.kod === 'tolov_kechikkan' && !(q.jami.akt_soni > 0 && q.jami.qabul_soni === 0)) {
      const k60 = q.jami.yosh?.k60;
      return k60 != null && k60 > 0 ? [{ ...d, summa_tasir: k60 }] : [];
    }
    return [d];
  });
  const j = qarz(p);
  // Kompaniyada qabul belgisi yo'q — karta, matritsa, prognoz va diqqat serverdagi (tasdiqlangan F-2) sonida qoladi.
  if (!q || j.asos === 'belgisiz') return { ...p, diqqat };
  const d = p.kartalar.debitor;
  const pr = p.pul_oqimi?.prognoz;
  return {
    ...p,
    diqqat,
    kartalar: { ...p.kartalar, debitor: { ...d, qiymat: j.qiymat, hujjatlangan: j.hujjat, tolangan: j.tolangan, yosh: j.yosh, asos: 'f2_qabul' } },
    obyektlar: p.obyektlar.map((o) => ({ ...o, qarz: obyektQarzi(p, o) })),
    pul_oqimi: pr ? { ...p.pul_oqimi, prognoz: { ...pr, tolanmagan_f2: j.qiymat, kutilayotgan: j.qiymat == null ? null : yigindi2([pr.qoralama_f2 ?? 0, Math.max(0, j.qiymat)]) } } : p.pul_oqimi,
  };
}

/** «Qanday hisoblangan» matnlari. */
export const TARIF = {
  qarz: (asos: QarzAsosi, tr: typeof t = t) => (asos === 'belgisiz'
    ? tr('Hech bir aktda qabul belgisi yo‘q (platformada qabul yoki imzolangan F-3), shuning uchun: tasdiqlangan F-2 (QQS bilan) − hamma to‘lovlar (avans ham). Birinchi belgidan keyin faqat qabul qilingan F-2 sanaladi. F-3 F-2 ga bog‘langan bo‘lishi kerak.')
    : asos === 'qabul'
    ? tr('Qabul qilingan F-2 (platformada qabul yoki imzolangan F-3), QQS bilan − hamma to‘lovlar (avans ham). Qabul kutayotgan F-2 alohida qator, qarzga kirmaydi.')
    : tr('Tasdiqlangan F-2 (QQS bilan) − hamma to‘lovlar (avans ham). Buyurtmachi qabuli hali alohida hisoblanmaydi, shuning uchun yuborilmagan aktlar ham kirgan.')),
  avans: () => t('To‘lovlarning F-2 summasidan oshgan, hali ish bilan yopilmagan qismi.'),
  daromad: () => t('Davrdagi tasdiqlangan F-2, ustamali, QQS siz. Buxgalteriya Forma 2 faqat provodkalardan hisoblanadi, shuning uchun farq qilishi mumkin.'),
  foiz: () => t('Tasdiqlangan F-2 (ustamali, QQS siz) / shartnoma summasi (QQS siz).'),
};

const MANBA: Record<string, () => string> = {
  tolov: () => t('To‘lov yozuvlari'),
  xarajat: () => t('Xarajat yozuvlari'),
  tolov_majburiyatlari: () => t('To‘lov majburiyatlari'),
  yetkazuvchi_hujjatlari: () => t('Yetkazib beruvchi hujjatlari'),
  sklad_kirim: () => t('Ombor kirimi'),
  sklad_kirim_narxi: () => t('Ombor kirim narxi'),
  '1c_prixod': () => t('Buxgalteriya kirim hujjatlari'),
  subpudrat_aktlari: () => t('Subpudrat aktlari'),
  ish_haqi: () => t('Ish haqi'),
};
/** Yetishmayotgan manba kodi → odam tili (xom kalit ko'rsatilmaydi). */
export const manbaNomi = (kod: string): string => MANBA[kod]?.() ?? t('boshqa manba');
