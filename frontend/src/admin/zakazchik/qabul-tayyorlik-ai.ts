/**
 * qabul-tayyorlik-ai.ts — «Qabul tayyorligi» paneli uchun AI tekshiruvi (egasi 2026-12-05: «AI eng kuchli tomon»).
 * Sof yordamchilar (DOM/fetch yo'q): AI ga beriladigan kontekst va brauzerdagi o'qish vositasi — faqat panel allaqachon
 * yuklagan ma'lumot ustida. Oraliq: 'f2' sahifa turi (Platforma 'qabul' turini bergach faqat `sahifa` almashtiriladi, P15).
 * Buyurtmachi ko'rinishida yozuv amali YO'Q.
 */
import type { TaqdimQisqa, MurojaatQisqa } from '../../api/t2-tomon';
import type { LabNatija } from '../../api/t2-lab-sorov';
import type { OqishSorovi, SahifaAmal } from '../../lib/ai-yordamchi/protokol';
import { labYigindisi, murojaatOchiqmi, taqdimYigindisi } from './qabul-tayyorlik-yordam';

/** Panel yuklagan xom ma'lumot. `murojaatlar` / `lab` null — yuklanmadi yoki xato (noma'lum, 0 emas). */
export type QabulAiMalumot = {
  obyektNom: string | null | undefined;
  taqdimlar: readonly TaqdimQisqa[];
  murojaatlar: readonly MurojaatQisqa[] | null;
  lab: readonly LabNatija[] | null;
};

/** `tekshir` vositasi bitta band uchun qaytaradigan elementlar chegarasi. */
export const OQISH_QATOR = 40;

const son = (v: number | null | undefined) => (v == null || !Number.isFinite(v) ? '—' : String(v));
const matn = (v: string | null | undefined) => (v && v.trim() ? v.trim() : '—');

function ochiqMurojaatlar(m: QabulAiMalumot): MurojaatQisqa[] | null {
  if (!m.obyektNom || !m.murojaatlar) return null;
  return m.murojaatlar.filter((x) => x.obyekt_nom === m.obyektNom && murojaatOchiqmi(x));
}

function taqdimXulosa(m: QabulAiMalumot, resurs: 'aosr' | 'f2', nom: string): string {
  const y = taqdimYigindisi(m.taqdimlar as TaqdimQisqa[], resurs);
  if (y.jami === 0) return `${nom}: taqdim qilingan hujjat yo‘q (—)`;
  return `${nom}: jami ${y.jami}, qabul qilingan ${y.qabul}, qaror kutmoqda ${y.kutmoqda}, rad etilgan ${y.rad} → ${y.belgi === 'tayyor' ? 'tayyor' : 'tayyor emas'}`;
}

function murojaatXulosa(m: QabulAiMalumot): string {
  const o = ochiqMurojaatlar(m);
  if (!o) return 'Ochiq murojaat va predpisaniyalar: ma’lumot yo‘q (—)';
  return `Ochiq murojaat va predpisaniyalar: ${o.length}${o.length ? ' → tayyor emas' : ' → tayyor'}`;
}

function labXulosa(m: QabulAiMalumot): string {
  if (!m.lab) return 'Laboratoriya natijalari: ma’lumot yo‘q (—)';
  const y = labYigindisi([...m.lab]);
  if (y.jami === 0) return 'Laboratoriya natijalari: natija yo‘q (—)';
  return `Laboratoriya natijalari: jami ${y.jami}, mos emas ${y.mosEmas} → ${y.belgi === 'tayyor' ? 'tayyor' : 'tayyor emas'}`;
}

function xulosaMatn(m: QabulAiMalumot): string {
  return [taqdimXulosa(m, 'aosr', 'АОСР'), taqdimXulosa(m, 'f2', 'F-2 aktlar'), murojaatXulosa(m), labXulosa(m)].join('\n');
}

const taqdimQator = (x: TaqdimQisqa) =>
  `- [${x.id}] ${x.nom} · ${x.qarshi_nom ?? '—'} · ${x.oy ?? '—'} · holat: ${x.holat}${x.qaror_izoh ? ` · izoh: ${x.qaror_izoh}` : ''}`;
const murojaatQator = (x: MurojaatQisqa) =>
  `- [${x.id}] ${x.turi}: ${x.sarlavha} · ${x.qarshi_nom ?? '—'} · holat: ${x.holat} · muddat: ${x.muddat ?? '—'}${x.kechikkan ? ' · KECHIKKAN' : ''}`;
const labQator = (x: LabNatija) =>
  `- [${x.id}] ${x.sinov_nom}${x.konstruksiya ? ` (${x.konstruksiya})` : ''} · protokol ${matn(x.protokol_raqam)} · ${matn(x.protokol_sana)}${x.qayta_sinov ? ' · qayta sinov' : ''}${x.xulosa ? ` · xulosa: ${x.xulosa}` : ''}`;

function chegara(qatorlar: string[]): string {
  const qoldi = qatorlar.length > OQISH_QATOR ? `\n… yana ${qatorlar.length - OQISH_QATOR} ta` : '';
  return `${qatorlar.slice(0, OQISH_QATOR).join('\n')}${qoldi}`;
}

/** AI ga sahifa xulosasi: rol, vazifa chegarasi va band bo'yicha xulosa (yangi hisob yo'q). */
export function qabulAiKontekst(m: QabulAiMalumot): string {
  const bosh = [
    'KO‘RINISH: BUYURTMACHI. Bu «Qabul tayyorligi» paneli: obyekt yakuniy qabulga tayyormi, nima yetishmaydi.',
    'VAZIFA: yakuniy qabul dalolatnomasidan oldin kim (pudratchi / texnik nazorat / laboratoriya) aynan nima qilishi kerakligini oddiy tilda ayting; eng muhim to‘siqdan boshlang.',
    'Faqat quyidagi xulosa va `tekshir` vositasi natijasiga tayaning; raqam o‘ylab topilmaydi; noma’lum — «—» (0 emas).',
    'AMAL TAKLIF QILMANG: bu ko‘rinishda yozuv yo‘q. Ko‘rsatkich qabulni bloklamaydi, qaror odamniki.',
    'Vositalar: tekshir (arg: aosr | f2 | murojaat | lab) — band bo‘yicha batafsil elementlar; holat — butun ro‘yxat xulosasi.',
  ].join('\n');
  return `${bosh}\n\nObyekt: ${matn(m.obyektNom)}\n${xulosaMatn(m)}`;
}

/** Brauzerdagi o'qish vositasi: faqat panel yuklagan ma'lumot ustida (yangi so'rov yo'q). */
export function qabulAiOqi(m: QabulAiMalumot, s: OqishSorovi): string {
  if (s.vosita === 'holat') return `Obyekt: ${matn(m.obyektNom)}\n${xulosaMatn(m)}`;
  if (s.vosita === 'tekshir') {
    const arg = (s.arg ?? '').trim().toLowerCase();
    if (arg === 'aosr' || arg === 'аоср' || arg === 'f2' || arg === 'f-2') {
      const resurs = arg === 'aosr' || arg === 'аоср' ? 'aosr' : 'f2';
      const nom = resurs === 'aosr' ? 'АОСР' : 'F-2 aktlar';
      const r = m.taqdimlar.filter((x) => x.resurs === resurs && x.holat !== 'qaytarilgan');
      return `${taqdimXulosa(m, resurs, nom)}\n${r.length ? chegara(r.map(taqdimQator)) : 'hujjat yo‘q'}`;
    }
    if (arg === 'murojaat') {
      const o = ochiqMurojaatlar(m);
      if (!o) return 'Ochiq murojaat va predpisaniyalar: ma’lumot yo‘q (—)';
      return `${murojaatXulosa(m)}\n${o.length ? chegara(o.map(murojaatQator)) : 'ochiq murojaat yo‘q'}`;
    }
    if (arg === 'lab') {
      if (!m.lab) return 'Laboratoriya natijalari: ma’lumot yo‘q (—)';
      const bad = m.lab.filter((x) => x.natija === 'mos_emas');
      return `${labXulosa(m)}\n${bad.length ? chegara(bad.map(labQator)) : 'mos emas natija yo‘q'}`;
    }
    return `Band topilmadi: «${s.arg ?? ''}». Mavjud: aosr, f2, murojaat, lab.`;
  }
  return `«${s.vosita}» vositasi buyurtmachi ko‘rinishida yo‘q. Mavjud: tekshir (aosr | f2 | murojaat | lab), holat.`;
}

/** Buyurtmachi ko'rinishida har qanday amal taklifi yaroqsiz (ko'rsatiladi, lekin tanlab bo'lmaydi). */
export const qabulAiAmalTekshir = (_a: SahifaAmal): string => 'Buyurtmachi ko‘rinishida AI yozuv amalini bajarmaydi — faqat izohlaydi.';
