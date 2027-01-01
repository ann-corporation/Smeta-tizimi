/**
 * «Oyni topshirish» - oylik topshirish to'plamining tayyorligi. Sof mantiq: mavjud o'qishlardan tekshiruvlar va hujjatlar reestri.
 * Pul hisobi yo'q. O'qilmagan manba - «noma'lum» (bajarilgan deb sanalmaydi, 0 emas).
 */
import type { AosrQamrov } from '../api/t2-nazorat';
import type { AosrV2, LabProtokol } from '../api/t2-ijro';
import type { AosrSinovHolati } from '../api/t2-lab-sorov';
import type { SubAktQisqa } from '../api/t2-sub';
import type { IjroRoyxat, NazoratRoyxat } from './quruvchi/sifat';
import { BOSH_CHIZIQ, blankVaraq, sanaRu, type BlankQator } from './ekran-blank';
import type { KorinishVaraq } from './hujjat-yozuvchi/korinish';

export type TekshiruvKodi = 'tasdiq' | 'fakt' | 'ortiqcha' | 'aosr' | 'lab' | 'pasport';
export type Tekshiruv = { kod: TekshiruvKodi; holat: 'ok' | 'kamchilik' | 'nomalum'; soni: number; namuna: string[] };

export type TopshirishManba = {
  tasdiqlangan: boolean;
  qamrov: AosrQamrov | null;
  aosrlar: readonly AosrV2[] | null;
  sinov: readonly AosrSinovHolati[] | null;
  protokollar: readonly LabProtokol[] | null;
  nazorat: NazoratRoyxat | null;
  ijro: IjroRoyxat | null;
  /** Subpudratchidan kelgan aktlar (shu kompaniya - bosh pudratchi); o'qilmagan - null. */
  subAktlar?: readonly SubAktQisqa[] | null;
  obyektId?: number;
  /** Akt oyi YYYY-MM. */
  oy: string;
};

const bitta = (kod: TekshiruvKodi, nomlar: readonly (string | null | undefined)[] | null): Tekshiruv =>
  nomlar == null ? { kod, holat: 'nomalum', soni: 0, namuna: [] }
    : { kod, holat: nomlar.length ? 'kamchilik' : 'ok', soni: nomlar.length, namuna: nomlar.slice(0, 5).map((n) => n || '—') };

/** Shu aktga bog'langan AOSR id lari. */
export const aktAosrIdlari = (q: AosrQamrov | null): Set<number> => new Set((q?.qatorlar ?? []).flatMap((x) => (x.aosrlar ?? []).map((a) => a.aosr_id)));

/** Akti bor, lekin akt hajmi yozilmagan ish «tayyor» emas: boshqa kamchilik bo'lmasa — noma'lum (sababi va soni bilan). */
function aosrTekshiruv(ishlar: AosrQamrov['qatorlar'] | null): Tekshiruv {
  const kam = bitta('aosr', ishlar && ishlar.filter((x) => x.holat === 'yoq' || x.holat === 'kutmoqda' || x.holat === 'qisman').map((x) => x.nom));
  const nomalum = (ishlar ?? []).filter((x) => x.holat === 'hajm_nomalum');
  return kam.holat === 'ok' && nomalum.length ? { kod: 'aosr', holat: 'nomalum', soni: nomalum.length, namuna: nomalum.slice(0, 5).map((x) => x.nom || '—') } : kam;
}

export function tekshiruvlar(m: TopshirishManba): Tekshiruv[] {
  const ishlar = m.qamrov && Array.isArray(m.qamrov.qatorlar) ? m.qamrov.qatorlar.filter((x) => x.holat !== 'resurs_qatori') : null;
  const fakt = ishlar && m.qamrov!.xulosa.fakt_korinadi ? ishlar : null;
  const ids = aktAosrIdlari(m.qamrov);
  const lab = m.sinov == null || m.qamrov == null ? null : m.sinov.filter((s) => ids.has(s.aosr_id))
    .flatMap((s) => [...(s.holat?.nomos ?? []).map((x) => x.nom), ...(s.holat?.kutilmoqda ?? []).map((x) => x.nom)]);
  return [
    { kod: 'tasdiq', holat: m.tasdiqlangan ? 'ok' : 'kamchilik', soni: m.tasdiqlangan ? 0 : 1, namuna: [] },
    bitta('fakt', fakt && fakt.filter((x) => Number(x.f2_hajm) > 0 && !(Number(x.fakt_hajm) > 0)).map((x) => x.nom)),
    bitta('ortiqcha', fakt && fakt.filter((x) => x.f2_hajm != null && Number(x.fakt_hajm) > 0 && Number(x.f2_hajm) > Number(x.fakt_hajm) + 1e-9).map((x) => x.nom)),
    aosrTekshiruv(ishlar),
    bitta('lab', lab),
    bitta('pasport', m.nazorat && m.nazorat.yozuvlar
      .filter((y) => y.holat === 'faol' && y.tekshiruvSana.startsWith(m.oy) && y.natija !== 'rad' && !y.sertifikatRaqam).map((y) => y.nomi)),
  ];
}

export function tayyorlik(t: readonly Tekshiruv[]): { bajarildi: number; jami: number; foiz: number } {
  const bajarildi = t.filter((x) => x.holat === 'ok').length;
  return { bajarildi, jami: t.length, foiz: t.length ? Math.round((bajarildi / t.length) * 100) : 0 };
}

export type IlovaHujjat = { tur: 'АОСР' | 'Исполнительная схема' | 'Геодезический акт' | 'Протокол лаборатории' | 'Входной контроль' | 'Акт субподрядчика'; raqam: string | null; sana: string | null; nom: string; holat: string };

const NATIJA_RU: Record<string, string> = { mos: 'соответствует', mos_emas: 'не соответствует', kutilmoqda: 'ожидается', qabul: 'принято', izohli: 'принято с замечаниями', rad: 'отклонено' };

export function ilovaHujjatlar(m: TopshirishManba): IlovaHujjat[] {
  const ids = aktAosrIdlari(m.qamrov);
  const shuOy = (s: string | null | undefined) => !!s && s.startsWith(m.oy);
  return [
    ...(m.aosrlar ?? []).filter((a) => ids.has(a.id)).map((a): IlovaHujjat => ({ tur: 'АОСР', raqam: a.raqam, sana: a.sana, nom: a.ish_nomi ?? '', holat: a.holat === 'yangi' ? 'проект' : '' })),
    ...(m.ijro?.sxemalar ?? []).filter((s) => (s.aosrId != null && ids.has(s.aosrId)) || shuOy(s.sana)).map((s): IlovaHujjat => ({ tur: 'Исполнительная схема', raqam: s.raqam, sana: s.sana, nom: s.nom, holat: '' })),
    ...(m.ijro?.geodez ?? []).filter((g) => (g.aosrId != null && ids.has(g.aosrId)) || shuOy(g.sana)).map((g): IlovaHujjat => ({ tur: 'Геодезический акт', raqam: g.raqam, sana: g.sana, nom: g.joy ?? '', holat: '' })),
    ...(m.protokollar ?? []).filter((p) => shuOy(p.sana)).map((p): IlovaHujjat => ({ tur: 'Протокол лаборатории', raqam: p.raqam, sana: p.sana, nom: [p.konstruksiya, p.marka].filter(Boolean).join(', '), holat: NATIJA_RU[p.natija] ?? '' })),
    ...(m.nazorat?.yozuvlar ?? []).filter((y) => y.holat === 'faol' && shuOy(y.tekshiruvSana)).map((y): IlovaHujjat => ({ tur: 'Входной контроль', raqam: y.sertifikatRaqam, sana: y.tekshiruvSana, nom: y.nomi, holat: NATIJA_RU[y.natija] ?? '' })),
    ...shuOySubAktlar(m.subAktlar, m.obyektId, m.oy).filter((a) => a.holat === 'qabul').map((a): IlovaHujjat => ({ tur: 'Акт субподрядчика', raqam: a.raqam, sana: a.qaror_vaqti?.slice(0, 10) ?? null, nom: a.sub_nom, holat: 'принято' })),
  ];
}

export function reestrVaraq(h: readonly IlovaHujjat[], bosh: { obyekt: string; oy: string; raqam: string | null }): KorinishVaraq {
  const oy = `${bosh.oy.slice(5, 7)}.${bosh.oy.slice(0, 4)}`;
  const q: BlankQator[] = [
    { turi: 'bolim', kataklar: [{ matn: 'РЕЕСТР ИСПОЛНИТЕЛЬНОЙ ДОКУМЕНТАЦИИ', span: 6, qalin: true, tekis: 'center' }] },
    { kataklar: [{ matn: `Объект: ${bosh.obyekt || BOSH_CHIZIQ}. Период: ${oy}. К акту Ф-2 № ${bosh.raqam || BOSH_CHIZIQ}`, span: 6 }] },
    { turi: 'sarlavha', kataklar: ['№', 'Вид документа', 'Номер', 'Дата', 'Наименование', 'Отметка'].map((matn) => ({ matn, qalin: true, tekis: 'center' as const })) },
    ...h.map((x, i): BlankQator => ({ kataklar: [{ matn: String(i + 1), tekis: 'center' }, { matn: x.tur }, { matn: x.raqam ?? '—' }, { matn: x.sana ? sanaRu(x.sana) : '—' }, { matn: x.nom }, { matn: x.holat }] })),
    { turi: 'bosh', kataklar: [{ matn: '', span: 6 }] },
    { kataklar: [{ matn: `Передал: ${BOSH_CHIZIQ}`, span: 3 }, { matn: `Принял: ${BOSH_CHIZIQ}`, span: 3 }] },
  ];
  return blankVaraq('Реестр', [5, 22, 12, 12, 40, 14], q);
}

/** Shu obyekt va oyning subpudrat aktlari (qoralama va bekor hisobga olinmaydi). */
export function shuOySubAktlar(a: readonly SubAktQisqa[] | null | undefined, obyektId: number | undefined, oy: string): SubAktQisqa[] {
  return (a ?? []).filter((x) => x.obyekt_id === obyektId && x.oy.startsWith(oy) && x.holat !== 'qoralama' && x.holat !== 'bekor');
}

export type KamchilikQatori = { nom: string; yol: string };

/** Har kamchilik qatori AYNAN tuzatiladigan joyga olib boradi: obyekt + oy + qator (yoki akt). */
export function kamchilikQatorlari(m: TopshirishManba, obyektId: number): Partial<Record<TekshiruvKodi, KamchilikQatori[]>> {
  const q = m.qamrov && Array.isArray(m.qamrov.qatorlar) ? m.qamrov.qatorlar.filter((x) => x.holat !== 'resurs_qatori') : [];
  const fakt = q.length && m.qamrov!.xulosa.fakt_korinadi ? q : [];
  const ob = `obyekt=${obyektId}`;
  const faktYol = (nom: string | null) => `/admin/fakt?${ob}&q=${encodeURIComponent(nom ?? '')}`;
  const ids = aktAosrIdlari(m.qamrov);
  return {
    fakt: fakt.filter((x) => Number(x.f2_hajm) > 0 && !(Number(x.fakt_hajm) > 0)).map((x) => ({ nom: x.nom || '—', yol: faktYol(x.nom) })),
    ortiqcha: fakt.filter((x) => x.f2_hajm != null && Number(x.fakt_hajm) > 0 && Number(x.f2_hajm) > Number(x.fakt_hajm) + 1e-9).map((x) => ({ nom: x.nom || '—', yol: faktYol(x.nom) })),
    aosr: q.filter((x) => x.holat === 'yoq' || x.holat === 'kutmoqda' || x.holat === 'qisman' || x.holat === 'hajm_nomalum').map((x) => ({
      nom: x.nom || '—',
      yol: x.holat === 'hajm_nomalum' || x.holat === 'qisman' ? `/admin/maydon?tab=ijro&${ob}` : x.holat === 'kutmoqda' && x.aosrlar?.[0] ? `/admin/aosr?${ob}&oy=${m.oy}&akt=${x.aosrlar[0].aosr_id}` : `/admin/aosr?${ob}&oy=${m.oy}&qator=${x.qator_id}&taklif=1`,
    })),
    lab: (m.sinov ?? []).filter((s) => ids.has(s.aosr_id)).flatMap((s) => [...(s.holat?.nomos ?? []), ...(s.holat?.kutilmoqda ?? [])]
      .map((x) => ({ nom: x.nom || '—', yol: `/admin/aosr?${ob}&oy=${m.oy}&akt=${s.aosr_id}` }))),
    pasport: (m.nazorat?.yozuvlar ?? []).filter((y) => y.holat === 'faol' && y.tekshiruvSana.startsWith(m.oy) && y.natija !== 'rad' && !y.sertifikatRaqam)
      .map((y) => ({ nom: y.nomi, yol: `/admin/maydon?tab=kirish&${ob}` })),
  };
}

/** Soprovod xat (shablon). Imzo, raqam va sana o'ylab topilmaydi; yurist tasdiqlaguncha «НАМУНА» belgisi turadi. */
export function soprovodVaraq(h: readonly IlovaHujjat[], bosh: { obyekt: string; oy: string; raqam: string | null }): KorinishVaraq {
  const oy = `${bosh.oy.slice(5, 7)}.${bosh.oy.slice(0, 4)}`;
  const son = new Map<string, number>();
  for (const x of h) son.set(x.tur, (son.get(x.tur) ?? 0) + 1);
  const qator = (matn: string, tekis?: 'center' | 'right', qalin?: boolean): BlankQator => ({ kataklar: [{ matn, span: 3, tekis, qalin }] });
  const q: BlankQator[] = [
    qator('НАМУНА (образец письма; текст не согласован юристом)', 'right', true),
    qator(`Исх. № ${BOSH_CHIZIQ} от ${BOSH_CHIZIQ}`),
    qator(`Заказчику: ${BOSH_CHIZIQ}`, 'right'),
    qator('СОПРОВОДИТЕЛЬНОЕ ПИСЬМО', 'center', true),
    qator(`Направляем на рассмотрение акт выполненных работ Ф-2 № ${bosh.raqam || BOSH_CHIZIQ} за ${oy} по объекту: ${bosh.obyekt || BOSH_CHIZIQ}.`),
    qator('Приложения:'),
    { turi: 'sarlavha', kataklar: ['№', 'Документ', 'Кол-во'].map((matn) => ({ matn, qalin: true, tekis: 'center' as const })) },
    ...[['Акт Ф-2', 1] as const, ...son].map(([tur, n], i): BlankQator => ({ kataklar: [{ matn: String(i + 1), tekis: 'center' }, { matn: tur }, { matn: String(n), tekis: 'center' }] })),
    qator(`Подрядчик: ${BOSH_CHIZIQ}`),
  ];
  return blankVaraq('Письмо', [8, 70, 16], q);
}
