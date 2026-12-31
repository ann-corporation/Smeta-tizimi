/** Sifat rejasining chop shakli (ruscha, «namuna»): PPR va texnologik kartalar ro'yxati va nazorat nuqtalari. Pul yo'q; bo'sh qiymat bo'sh qoladi. */
import { RasmiyVaraq, imzoTomonlari, rasmiyKitob } from '../hujjat-yozuvchi';
import { ishBoyicha, PPR_TUR_RU, pprIshHolatlari, type Bajarilish, type DalilTur, type NuqtaTur, type PprHolat, type RejaIsh, type RejaRoyxat } from './sifat-reja';

const sana = (s: string | null | undefined) => (s ? s.slice(0, 10).split('-').reverse().join('.') : '');
const NAMUNA = 'Образец (namuna): форма требует проверки юристом/инженером.';
const TUR_RU: Record<NuqtaTur, string> = { kirish: 'Входной контроль', operatsion: 'Операционный контроль', qabul: 'Приёмочный контроль', laboratoriya: 'Лабораторное испытание', geodeziya: 'Геодезический контроль', korik: 'Осмотр' };
const DALIL_RU: Record<DalilTur, string> = { aosr: 'АОСР', oraliq: 'Акт промежуточной приёмки', lab: 'Протокол лаборатории', sxema: 'Исполнительная схема', geodez: 'Геодезический акт', sertifikat: 'Документ о качестве материала', foto: 'Фото' };
const BAJARILISH_RU: Record<Bajarilish, string> = { bajarildi: 'выполнено', kutilmoqda: 'ожидается подпись или результат', muammo: 'есть замечание', ochiq: 'не выполнено' };
const PPR_HOLAT_RU: Record<PprHolat, string> = { qoralama: 'черновик', tasdiqlangan: 'утверждён', almashtirilgan: 'заменён' };

export function sifatRejaVaragi(p: { tashkilot?: string | null; obyekt: string; bugun: string; reja: RejaRoyxat; ishlar: readonly RejaIsh[] }): Uint8Array {
  const titul = [['Организация', p.tashkilot], ['Объект', p.obyekt]] as const;
  const v = new RasmiyVaraq({ nom: 'Точки контроля', kattaHarf: false, sarlavha: 'ПЛАН КОНТРОЛЯ КАЧЕСТВА РАБОТ (namuna)', ostSarlavha: [`по состоянию на ${sana(p.bugun)}`], titul, ustunlar: [
    { sarlavha: '№', kenglik: 5, tur: 'tartib' }, { sarlavha: 'Что контролируется', kenglik: 38, tur: 'matn' }, { sarlavha: 'Вид контроля', kenglik: 20, tur: 'matn' }, { sarlavha: 'Требование', kenglik: 28, tur: 'matn' },
    { sarlavha: 'Периодичность', kenglik: 16, tur: 'matn' }, { sarlavha: 'Ответственный', kenglik: 20, tur: 'matn' }, { sarlavha: 'Подтверждающий документ', kenglik: 24, tur: 'matn' }, { sarlavha: 'Выполнение', kenglik: 24, tur: 'matn' },
  ] });
  let n = 0;
  for (const g of ishBoyicha(p.reja.nuqtalar)) {
    v.bolim([g.kod, g.nom, g.faol ? '' : '(прежняя версия сметы)'].filter(Boolean).join(' '));
    for (const q of g.nuqtalar) v.qator('oddiy', [++n, q.nima, TUR_RU[q.tur], q.talab ?? '', q.davriylik ?? '', q.masul ?? '', [q.dalil ? DALIL_RU[q.dalil] : '', q.dalilRaqamlar ? `№ ${q.dalilRaqamlar}` : ''].filter(Boolean).join(' '),
      [BAJARILISH_RU[q.bajarilish], q.belgiFio ? `${q.belgiFio}, ${sana(q.belgiSana)}` : ''].filter(Boolean).join('; ')]);
  }
  if (!n) v.bolim('Точки контроля не назначены');
  v.izoh(NAMUNA);
  v.imzo(imzoTomonlari(['СОСТАВИЛ', 'ПРОВЕРИЛ']));

  const h = new RasmiyVaraq({ nom: 'ППР и техкарты', kattaHarf: false, sarlavha: 'ПЕРЕЧЕНЬ ППР И ТЕХНОЛОГИЧЕСКИХ КАРТ (namuna)', ostSarlavha: [`по состоянию на ${sana(p.bugun)}`], titul, ustunlar: [
    { sarlavha: '№', kenglik: 5, tur: 'tartib' }, { sarlavha: 'Вид документа', kenglik: 26, tur: 'matn' }, { sarlavha: 'Наименование', kenglik: 40, tur: 'matn' }, { sarlavha: 'Номер', kenglik: 14, tur: 'matn' }, { sarlavha: 'Ревизия', kenglik: 10, tur: 'matn' },
    { sarlavha: 'Статус', kenglik: 14, tur: 'matn' }, { sarlavha: 'Утвердил', kenglik: 24, tur: 'matn' }, { sarlavha: 'Срок действия', kenglik: 22, tur: 'matn' }, { sarlavha: 'Работ', kenglik: 8, tur: 'hajm' },
  ] });
  p.reja.pprlar.forEach((d, i) => h.qator('oddiy', [i + 1, PPR_TUR_RU[d.tur], d.nom, d.raqam, d.reviziya ?? '', PPR_HOLAT_RU[d.holat], [d.tasdiqladi, sana(d.tasdiqSana)].filter(Boolean).join(', '),
    [d.amalBoshi ? `с ${sana(d.amalBoshi)}` : '', d.amalTugash ? `по ${sana(d.amalTugash)}` : ''].filter(Boolean).join(' '), d.ishlar.length]));
  /* Ishlar ro'yxati o'qilmagan bo'lsa «hammasi yopilgan» deb yozilmaydi. */
  const holat = pprIshHolatlari(p.reja.pprlar, p.bugun);
  const yoq = p.ishlar.filter((i) => holat.get(i.id) !== 'amalda');
  if (p.ishlar.length) { h.bolim(yoq.length ? `Работы без действующего утверждённого документа: ${yoq.length} из ${p.ishlar.length}` : 'На все работы есть действующий утверждённый документ'); yoq.forEach((i, k) => h.qator('oddiy', [k + 1, '', i.nom, '', '', '', '', '', null])); }
  h.izoh(NAMUNA);
  h.imzo(imzoTomonlari(['СОСТАВИЛ', 'ПРОВЕРИЛ']));
  return rasmiyKitob([v, h]).bytes;
}
