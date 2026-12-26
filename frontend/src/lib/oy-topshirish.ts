/**
 * «Oyni topshirish» - oylik topshirish to'plamining tayyorligi. Sof mantiq: mavjud o'qishlardan tekshiruvlar va hujjatlar reestri.
 * Pul hisobi yo'q. O'qilmagan manba - «noma'lum» (bajarilgan deb sanalmaydi, 0 emas).
 */
import type { AosrQamrov } from '../api/t2-nazorat';
import type { AosrV2, LabProtokol } from '../api/t2-ijro';
import type { AosrSinovHolati } from '../api/t2-lab-sorov';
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
  /** Akt oyi YYYY-MM. */
  oy: string;
};

const bitta = (kod: TekshiruvKodi, nomlar: readonly (string | null | undefined)[] | null): Tekshiruv =>
  nomlar == null ? { kod, holat: 'nomalum', soni: 0, namuna: [] }
    : { kod, holat: nomlar.length ? 'kamchilik' : 'ok', soni: nomlar.length, namuna: nomlar.slice(0, 5).map((n) => n || '—') };

/** Shu aktga bog'langan AOSR id lari. */
export const aktAosrIdlari = (q: AosrQamrov | null): Set<number> => new Set((q?.qatorlar ?? []).flatMap((x) => (x.aosrlar ?? []).map((a) => a.aosr_id)));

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
    bitta('aosr', ishlar && ishlar.filter((x) => x.holat === 'yoq' || x.holat === 'kutmoqda' || x.holat === 'qisman').map((x) => x.nom)),
    bitta('lab', lab),
    bitta('pasport', m.nazorat && m.nazorat.yozuvlar
      .filter((y) => y.holat === 'faol' && y.tekshiruvSana.startsWith(m.oy) && y.natija !== 'rad' && !y.sertifikatRaqam).map((y) => y.nomi)),
  ];
}

export function tayyorlik(t: readonly Tekshiruv[]): { bajarildi: number; jami: number; foiz: number } {
  const bajarildi = t.filter((x) => x.holat === 'ok').length;
  return { bajarildi, jami: t.length, foiz: t.length ? Math.round((bajarildi / t.length) * 100) : 0 };
}

export type IlovaHujjat = { tur: 'АОСР' | 'Исполнительная схема' | 'Геодезический акт' | 'Протокол лаборатории' | 'Входной контроль'; raqam: string | null; sana: string | null; nom: string; holat: string };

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
