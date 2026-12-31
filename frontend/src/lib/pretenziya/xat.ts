/**
 * Pretenziya qaydi → mavjud xat shabloni maydonlari (lib/shartnoma-shablon, rasmiy hujjat — rus tilida). Sof funksiya.
 * Xat hech qayerga yuborilmaydi: matn loyiha, uni odam tekshiradi, imzolaydi va o'zi topshiradi. Bo'sh maydon shablonda chiziq bo'lib qoladi.
 */
import { JAVOBGAR_RU, PROSTOY_RU } from '../quruvchi/maydon-ru';
import type { MProstoy } from '../quruvchi/maydon';
import { toxtashJami } from '../grafik/kechikish-sabab';
import { pulMatn } from '../shartnoma-shablon/matn';
import type { RolKalit, Sxema, TomonBog } from '../shartnoma-shablon';
import type { Dalil, PretenziyaTafsil } from './model';

const ru = (iso: string | null): string => (iso ? iso.split('-').reverse().join('.') : '—');
const oyRu = (iso: string | null): string => (iso ? iso.slice(0, 7).split('-').reverse().join('.') : '—');
const sonRu = (x: number): string => String(x).replace('.', ',');
const nuqtasiz = (s: string): string => s.trim().replace(/[.\s]+$/, '');

export type PretenziyaXat = { id: number; tomonNom: string; maydon: Record<string, string> };

/** To'xtalishlar matni: soatlar manbadagi yozuvlardan, sabab va javobgar bo'yicha. Bu soatlar kechikishning to'liq sababi deb aytilmaydi. */
export function toxtashMatni(q: readonly Pick<MProstoy, 'sana' | 'soat' | 'sabab' | 'javobgar'>[], obyekt: string | null): string {
  if (!q.length) return '';
  const j = toxtashJami(q as MProstoy[]);
  const sanalar = q.map((x) => x.sana).sort();
  return `${obyekt ? `На объекте «${obyekt}» з` : 'З'}афиксированы простои за период ${ru(sanalar[0])} — ${ru(sanalar[sanalar.length - 1])}: ${sonRu(j.soat)} ч, дней с простоем: ${j.kun} (${j.guruhlar.map((g) => `${PROSTOY_RU[g.sabab].toLocaleLowerCase('ru')}, ${JAVOBGAR_RU[g.javobgar]} — ${sonRu(g.soat)} ч`).join('; ')})`;
}

/** Ilovalar ro'yxati: bekor qilingan yoki topilmagan manba xatga kirmaydi. Boshqa (yopiq) obyekt dalili jim tushib qolmaydi: soni yoziladi. */
export function ilovalarMatni(dalillar: readonly Dalil[]): string {
  const bor = (t: Dalil['tur']) => dalillar.filter((d) => d.tur === t && d.malumot?.amalda && !d.malumot.yopiq).map((d) => d.malumot!);
  const q: string[] = [];
  const pr = bor('prostoy').flatMap((m) => (m.sana && m.soat != null && m.sabab && m.javobgar ? [{ sana: m.sana, soat: m.soat, sabab: m.sabab, javobgar: m.javobgar }] : []));
  if (pr.length) q.push(`Сведения о простоях по записям на объекте: ${pr.length} зап., ${sonRu(toxtashJami(pr as unknown as MProstoy[]).soat)} ч`);
  for (const m of bor('akt')) q.push(`Акт по форме № 2 № ${m.raqam ?? '—'} за ${oyRu(m.oy)}`);
  for (const m of bor('sub_akt')) q.push(`Акт субподрядчика № ${m.raqam ?? '—'} за ${oyRu(m.oy)}`);
  for (const m of bor('murojaat')) q.push(`${m.turiRu ?? 'Обращение'}: ${m.sarlavha ?? '—'} (${ru(m.sana)})`);
  const foto = bor('foto').length; if (foto) q.push(`Фотофиксация: ${foto} шт.`);
  for (const m of bor('hujjat')) if (m.fayl) q.push(m.fayl);
  const yopiq = dalillar.filter((d) => d.malumot?.yopiq).length; if (yopiq) q.push(`Материалы по другим объектам: ${yopiq} шт. (содержание уточнить)`);
  return q.join('\n');
}

export function xatMaydonlari(t: PretenziyaTafsil): PretenziyaXat {
  const p = t.p; const m: Record<string, string> = {};
  if (p.raqam) m.prRaqam = p.raqam;
  if (p.sana) m.prSana = p.sana;
  m.buzilish = nuqtasiz(p.matn);
  // Summa faqat ko'rishga ruxsat bor va ma'lum bo'lsa; hisoblanmaydi — kiritilgan qiymat, QQS belgisi va asosi ko'chadi.
  const pul = t.summaKorinadi && p.talabSumma != null ? `Заявленная сумма: ${pulMatn(p.talabSumma)} сум${p.talabQqs ? (p.talabQqs === 'bilan' ? ' с НДС' : ' без НДС') : ''}${p.talabAsos ? ` (основание: ${nuqtasiz(p.talabAsos)})` : ''}` : '';
  const talab = [p.talab ? nuqtasiz(p.talab) : '', pul].filter(Boolean).join('. ');
  if (talab) m.talab = talab;
  if (p.javobMuddati) m.javobSana = p.javobMuddati;
  const il = ilovalarMatni(t.dalillar); if (il) m.ilovalar = il;
  return { id: p.id, tomonNom: p.tomonNom, maydon: m };
}

/** Xatda kimdan/kimga: qarshi tomon shartnoma tomonlaridan, biz — ikkinchi rol. Rolga bog'lanmagan tomon bo'sh rolga qo'yiladi; topilmasa null (foydalanuvchi tanlaydi). */
export function xatRollari(p: { sxema: Sxema; bog: (r: RolKalit) => TomonBog; tomonlar: ReadonlyArray<{ nom: string; tomon_kompaniya_id?: number | null }>; tomonNom: string; kompaniyaId: number | null }):
  { kimdan: RolKalit | null; kimga: RolKalit | null; bog: Partial<Record<RolKalit, TomonBog>> } {
  const i = p.tomonlar.findIndex((x) => x.nom === p.tomonNom);
  if (i < 0) return { kimdan: null, kimga: null, bog: {} };
  const ozi = (b: TomonBog) => b.tur === 'oz' || (b.tur === 'tomon' && p.kompaniyaId != null && p.tomonlar[b.index]?.tomon_kompaniya_id === p.kompaniyaId);
  const bog: Partial<Record<RolKalit, TomonBog>> = {};
  let kimga = p.sxema.rollar.find((r) => { const b = p.bog(r); return b.tur === 'tomon' && b.index === i; }) ?? null;
  if (!kimga) { kimga = p.sxema.rollar.find((r) => p.bog(r).tur === 'yoq') ?? null; if (kimga) bog[kimga] = { tur: 'tomon', index: i }; }
  const boshqa = p.sxema.rollar.filter((r) => r !== kimga);
  const kimdan = kimga == null ? null : boshqa.find((r) => ozi(p.bog(r))) ?? boshqa[0] ?? null;
  if (kimdan && p.bog(kimdan).tur === 'yoq') bog[kimdan] = { tur: 'oz' };
  return { kimdan, kimga, bog };
}
