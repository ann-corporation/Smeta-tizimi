/**
 * quruvchi/kunlik-hisobot.ts — buyurtmachiga KUNLIK HISOBOT (Ежедневный отчёт): bir bosishda yozuvlardan yig'iladi.
 * Server (t2_maydon_kunlik_hisobot_v1) odamlar (obyekt tabeli), to'xtalish va talabnomalarni O'ZI yig'adi va hujjatni raqam + sana
 * bilan muzlatadi; mijoz faqat mavjud o'quvchilardan fakt hajmi, texnika va foto sonini yuboradi (manba belgisi bilan).
 * Pul yo'q (faqat hajm, soat, birlik). Noma'lum — bo'sh katak (0 emas).
 */
import { RasmiyVaraq, hujjatFaylNomi, imzoTomonlari, rasmiyKitob, type ImzoNomlar } from '../hujjat-yozuvchi';
import { r3 } from './umumiy';
import type { FaktKirish } from './brigada-hisobot';
import type { TexnikaKunQator } from './texnika-kunlik';
import { JAVOBGAR_NOMI, KELMASLIK_NOMI, PROSTOY_SABAB_NOMI, type Javobgar, type KelmaslikSabab, type ProstoySabab } from './maydon';

export type HisobotFakt = { kod: string | null; nom: string; birlik: string | null; hajm: number };
export type HisobotTexnika = { nom: string; raqam: string | null; reys: number; soat: number | null; km: number | null };
export type HisobotBolimlar = { fakt: HisobotFakt[]; texnika: HisobotTexnika[]; foto: { soni: number | null }; izoh: string | null };
export type HisobotTarkib = {
  sana: string; obyekt: string;
  odamlar: Array<{ kadr_id: number; ism: string; brigada: string | null; soat: number; sabab: KelmaslikSabab | null }>;
  prostoy: Array<{ id: number; soat: number; sabab: ProstoySabab; javobgar: Javobgar; ish: string | null; brigada: string | null; odam_soni: number | null; izoh: string | null }>;
  material_sorov: Array<{ nomi: string; birlik: string | null; miqdor: number; kerak_sana: string | null }>;
  fakt: HisobotFakt[]; texnika: HisobotTexnika[]; foto_soni: number | null; izoh: string | null;
  manba?: Record<string, string>;
};
export type KunlikHisobot = { id: number; obyekt_id: number; sana: string; raqam: string; versiya: number; tarkib: HisobotTarkib; yaratildi: string; yuborildi?: string | null };

/** Mijoz bo'limlari: shu kun fakti (qator bo'yicha yig'ilgan, 0 tashlanadi), shu kun texnikasi, foto soni. */
export function kunlikBolimlar(p: { sana: string; fakt: readonly FaktKirish[]; texnika: readonly TexnikaKunQator[]; fotoSoni: number | null; izoh?: string | null }): HisobotBolimlar {
  const m = new Map<number, HisobotFakt>();
  for (const f of p.fakt) {
    if (f.sana.slice(0, 10) !== p.sana || !Number.isFinite(f.hajm) || f.hajm === 0) continue;
    const e = m.get(f.qatorId);
    if (e) e.hajm = r3(e.hajm + f.hajm);
    else m.set(f.qatorId, { kod: f.kod, nom: f.nom, birlik: f.birlik, hajm: r3(f.hajm) });
  }
  const fakt = [...m.values()].filter((x) => x.hajm !== 0).sort((a, b) => (a.kod ?? '').localeCompare(b.kod ?? '', 'ru') || a.nom.localeCompare(b.nom, 'ru'));
  const texnika = p.texnika.filter((q) => q.sana === p.sana).map((q) => ({ nom: q.mashina, raqam: q.raqam, reys: q.reysSoni, soat: q.soat, km: q.km }));
  const izoh = p.izoh && p.izoh.trim() ? p.izoh.trim().slice(0, 2000) : null;
  return { fakt, texnika, foto: { soni: p.fotoSoni }, izoh };
}

export type HisobotXulosa = { keldi: number; kelmadi: number; odamSoat: number; prostoySoat: number; ishSoni: number; texnikaSoni: number; talabSoni: number };
export function hisobotXulosa(t: HisobotTarkib): HisobotXulosa {
  return {
    keldi: t.odamlar.filter((o) => o.soat > 0).length,
    kelmadi: t.odamlar.filter((o) => !(o.soat > 0)).length,
    odamSoat: r3(t.odamlar.reduce((s, o) => s + (o.soat > 0 ? Number(o.soat) : 0), 0)),
    prostoySoat: r3(t.prostoy.reduce((s, p) => s + Number(p.soat), 0)),
    ishSoni: t.fakt.length, texnikaSoni: t.texnika.length, talabSoni: t.material_sorov.length,
  };
}

const sanaRu = (iso: string) => iso.split('-').reverse().join('.');

/**
 * kunlikHisobotHujjat — buyurtmachiga kunlik hisobot (rasmiy rus shakli): 1. Выполненные работы, 2. Персонал, 3. Техника,
 * 4. Простои, 5. Заявки на материалы. Raqam va sana — saqlangan yozuvdan (qayta raqamlanmaydi). Manba RPC maydon_ol_v1 (hisobot).
 */
export function kunlikHisobotHujjat(h: KunlikHisobot, o: { pudratchi?: string | null; imzo?: ImzoNomlar } = {}): { bytes: Uint8Array; faylNomi: string } {
  const t = h.tarkib;
  const x = hisobotXulosa(t);
  const v = new RasmiyVaraq({
    nom: 'Отчёт',
    kattaHarf: false,
    sarlavha: 'ЕЖЕДНЕВНЫЙ ОТЧЁТ О ХОДЕ СТРОИТЕЛЬСТВА',
    ostSarlavha: [`№ ${h.raqam}${h.versiya > 1 ? ` (ред. ${h.versiya})` : ''} от ${sanaRu(h.sana)}`],
    titul: [
      ['Объект:', t.obyekt],
      ['Подрядчик:', o.pudratchi ?? null],
      ['Отчётная дата:', sanaRu(t.sana)],
      ['Персонал на объекте:', `${x.keldi} чел., ${x.odamSoat} чел.-ч`],
      ['Простои за день:', x.prostoySoat ? `${x.prostoySoat} ч` : 'нет'],
    ],
    ustunlar: [
      { sarlavha: '№ п/п', kenglik: 6, tur: 'tartib' },
      { sarlavha: 'Шифр / Ф.И.О. / Техника', kenglik: 18, tur: 'kod' },
      { sarlavha: 'Наименование', kenglik: 60, tur: 'matn' },
      { sarlavha: 'Ед. изм.', kenglik: 10, tur: 'birlik' },
      { sarlavha: 'Количество', kenglik: 14, tur: 'hajm' },
      { sarlavha: 'Примечание', kenglik: 40, tur: 'matn' },
    ],
  });
  v.bolim('1. ВЫПОЛНЕННЫЕ РАБОТЫ');
  if (!t.fakt.length) v.qator('oddiy', [null, null, 'Объёмы за день не внесены', null, null, null]);
  t.fakt.forEach((f, i) => v.qator('ish', [i + 1, f.kod, f.nom, f.birlik, f.hajm, null], { daraja: 1 }));
  v.bolim('2. ПЕРСОНАЛ');
  if (!t.odamlar.length) v.qator('oddiy', [null, null, 'Табель по объекту за день не заполнен', null, null, null]);
  t.odamlar.forEach((p, i) => v.qator('oddiy', [i + 1, p.ism, p.brigada ?? 'без бригады', 'ч', p.soat > 0 ? Number(p.soat) : 0,
    p.soat > 0 ? null : (p.sabab ? KELMASLIK_RU[p.sabab] : null)]));
  v.bolim('3. ТЕХНИКА');
  if (!t.texnika.length) v.qator('oddiy', [null, null, 'Рейсы техники по объекту не записаны', null, null, null]);
  t.texnika.forEach((m, i) => v.qator('oddiy', [i + 1, m.raqam, m.nom, 'рейс', m.reys, [m.soat != null ? `${m.soat} моточ.` : null, m.km != null ? `${m.km} км` : null].filter(Boolean).join(', ') || null]));
  v.bolim('4. ПРОСТОИ');
  if (!t.prostoy.length) v.qator('oddiy', [null, null, 'Простоев нет', null, null, null]);
  t.prostoy.forEach((p, i) => v.qator('oddiy', [i + 1, null, `${PROSTOY_RU[p.sabab]}${p.ish ? `: ${p.ish}` : ''}`, 'ч', Number(p.soat),
    [`ответственный: ${JAVOBGAR_RU[p.javobgar]}`, p.brigada, p.odam_soni != null ? `${p.odam_soni} чел.` : null, p.izoh].filter(Boolean).join('; ')]));
  v.bolim('5. ЗАЯВКИ НА МАТЕРИАЛЫ');
  if (!t.material_sorov.length) v.qator('oddiy', [null, null, 'Заявок за день нет', null, null, null]);
  t.material_sorov.forEach((m, i) => v.qator('oddiy', [i + 1, null, m.nomi, m.birlik, Number(m.miqdor), m.kerak_sana ? `к ${sanaRu(m.kerak_sana)}` : null]));
  if (t.foto_soni != null) v.izoh(`Фотофиксация за день: ${t.foto_soni} шт. (хранятся в системе).`);
  if (t.izoh) v.izoh(t.izoh);
  v.imzo(imzoTomonlari(['ПОДРЯДЧИК', 'ЗАКАЗЧИК'], o.imzo));
  const { bytes } = rasmiyKitob([v]);
  return { bytes, faylNomi: hujjatFaylNomi({ obyekt: t.obyekt, hujjat: `Ежедневный отчёт ${h.raqam}`, davr: h.sana }) };
}

/* Hujjat tili — rus (buyurtmachi hujjati); UI nomlari o'zbekcha (maydon.ts). */
const KELMASLIK_RU: Record<KelmaslikSabab, string> = { kasal: 'болезнь', tatil: 'отпуск', otgul: 'отгул', sababsiz: 'прогул', boshqa_obyekt: 'на другом объекте', ob_havo: 'погода', boshqa: 'прочее' };
const PROSTOY_RU: Record<ProstoySabab, string> = { ob_havo: 'Погодные условия', material_yoq: 'Отсутствие материала', front_yoq: 'Нет фронта работ', texnika: 'Техника', buyurtmachi: 'По вине заказчика', boshqa: 'Прочее' };
const JAVOBGAR_RU: Record<Javobgar, string> = { pudratchi: 'подрядчик', buyurtmachi: 'заказчик', yetkazuvchi: 'поставщик', subpudratchi: 'субподрядчик', tabiat: 'форс-мажор', nomalum: 'не определён' };
/** UI uchun o'zbekcha nomlar qayta eksport (bir manba). */
export const NOMLAR = { KELMASLIK_NOMI, PROSTOY_SABAB_NOMI, JAVOBGAR_NOMI };
