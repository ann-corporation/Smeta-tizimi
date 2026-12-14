import { F2_VOSITALAR, YOZISH_NOMLARI, vositaSorov, type YozishNomi } from './f2-vositalar';
import type { F2Javob } from './f2-javob';
import { QORALAMA_VOSITALAR, qoralamaSorov, qoralamaTop, type QoralamaNomi } from './qoralama-vositalar';
import { qidiruvKaliti } from '../../i18n/lotin-kirill';

/** Route F2/fact edits past the legacy client intent rewriter to the shared server. */
export function jarvisF2WriteIntent(question: string): boolean {
  const text = question.toLowerCase() + ' ' + qidiruvKaliti(question);
  if (jarvisTransportWriteIntent(text)) return true;
  if (/excel|xlsx|eksport|export|скача|выгруз|экспорт|ko.rsat|покаж|просмотр|(?:^|\s)och(?:ib|ish)?(?:\s|$)|откро/.test(text) &&
      !/o.zgartir|ozgartir|tuzat|kamaytir|oshir|almashtir|измени|исправ|уменьш|увелич|замени/.test(text)) return false;
  return /f-?2|ф-?2|кс-?2|fakt|факт/.test(text) &&
    /qil|ozgartir|o.zgartir|tuzat|yoz|kirit|qosh|qo.sh|kamaytir|oshir|almashtir|bekor|bajarilmadi|измени|установи|исправ|добав|запиши|уменьш|увелич|замени|отмени/.test(text);
}

/** Transport: usulni o'zgartir (foiz | t·km | narx ichida) yoki hisob aktidan taqsimla — yozuv; «tekshir» o'qish yo'lida qoladi. */
function jarvisTransportWriteIntent(text: string): boolean {
  return /transport|трансп|t.?km|т.?км|tonna.?km/.test(text) &&
    /taqsimla|yoy|belgila|o.zgartir|qil\b|qo.y|tkm ga|narx ichida|narxda|taqsim|распредел|отметь|измени|установи|разнес/.test(text);
}

export type JarvisPreview = F2Javob & { token: string; holat: 'tasdiq_kerak' };
export type JarvisWriteName = YozishNomi | QoralamaNomi;
export type JarvisWriteCall = { name: JarvisWriteName; args: Record<string, unknown> };
export type JarvisPreviewCall = (name: JarvisWriteName, args: Record<string, unknown>) => Promise<F2Javob>;
const id = { type: 'integer', minimum: 1 };
const number = { type: 'number' };
const string = { type: 'string' };
const rows = (properties: Record<string, unknown>, required: string[], maxItems: number) => ({ type: 'array', minItems: 1, maxItems,
  items: { type: 'object', additionalProperties: false, required, properties } });
const resource = { nom: string, birlik: string, kat: string, norma: number, hajm: number, narx: number, narx_manba: string, kod: string };
const aosrAkt = { type: 'object', additionalProperties: false, properties: { tur: string, seriya: string, raqam: string, qator_id: id, ish_nomi: string, ish_tavsifi: string, sana: string,
  boshlanish_sana: string, tugash_sana: string, hajm_natural: number, birlik: string, jami_natural: number, subpudratchi_nom: string, izoh: string } };
const parameters: Record<JarvisWriteName, Record<string, unknown>> = {
  f3_qoralama_yarat: { obyekt_id: id, davr_boshi: string, davr_oxiri: string, akt_ids: { type: 'array', minItems: 1, maxItems: 50, items: id }, raqam: string },
  aosr_qoralama_yarat: { obyekt_id: id, aktlar: { type: 'array', minItems: 1, maxItems: 20, items: aosrAkt } },
  topshiriq_yarat: { sarlavha: string, matn: string, obyekt_id: id, muddat: string, tur: { type: 'string', enum: ['ish', 'reys', 'tamir', 'tekshiruv', 'tuzatish', 'boshqa'] }, ijrochi_foydalanuvchi_id: id },
  fakt_yoz: { obyekt_id: id, sana: string, qatorlar: rows({ qator_id: id, hajm: number }, ['qator_id', 'hajm'], 200), izoh: string, raqam: string },
  f2_qoralama_tahrir: { akt_id: id, ozgartir: rows({ qator_id: id, hajm: number, narx: number, narxsiz: { type: 'boolean' } }, ['qator_id'], 100),
    olib_tashla: { type: 'array', items: id, maxItems: 200 }, kutilgan_versiya: { type: 'integer', minimum: 0 } },
  zamena_qosh: { obyekt_id: id, almashtirilayotgan_qator_id: id, rejim: { type: 'string', enum: ['ish', 'resurs'] },
    ish: { type: 'object', properties: { nom: string, birlik: string, hajm: number, kod: string } },
    resurslar: rows(resource, ['nom', 'birlik'], 60), fakt_hajm: number, sana: string, sabab: string },
  bajarilmadi: { obyekt_id: id, amal: { type: 'string', enum: ['belgila', 'bekor'] }, qatorlar: rows({ qator_id: id, hajm: number }, ['qator_id'], 200),
    qator_idlar: { type: 'array', items: id }, sabab_kod: string, sabab_izoh: string, sana: string, bekor_idlar: { type: 'array', items: id } },
  narx_tuzat: { obyekt_id: id, narxlar: rows({ qator_id: id, narx: number }, ['qator_id', 'narx'], 100), sabab: string },
  transport_taqsimla: { obyekt_id: id, rz_id: id, tkm_narx: number, majburiy: { type: 'boolean' },
    qatorlar: rows({ material: string, birlik: string, miqdor: number, zichlik: number, km: number, hisob_tkm: number, kodlar: { type: 'array', items: string, maxItems: 100 }, nom_pattern: string },
      ['material', 'zichlik', 'km'], 40) },
  transport_belgila: { obyekt_id: id, qator_idlar: { type: 'array', minItems: 1, maxItems: 200, items: id }, usul: { type: 'string', enum: ['foiz', 'tkm', 'narx_ichida', 'ish'] }, ish_qator_id: id },
};
export const jarvisWriteTools: ReadonlyArray<{ nom: JarvisWriteName; ruxsat: readonly string[]; tavsif: string }> =
  [...F2_VOSITALAR.filter(tool => YOZISH_NOMLARI.includes(tool.nom as YozishNomi)) as Array<{ nom: YozishNomi; ruxsat: readonly string[]; tavsif: string }>, ...QORALAMA_VOSITALAR];
export const jarvisWriteSchemas = jarvisWriteTools.map(tool => ({ type: 'object', additionalProperties: false, required: ['name', 'arguments'],
  properties: { name: { const: tool.nom }, arguments: { type: 'object', additionalProperties: false, properties: parameters[tool.nom] } } }));

/** Confirmation is never a model tool. Validate through the existing F2 contract. */
export function parseJarvisWriteCall(value: unknown): JarvisWriteCall | null {
  if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).length !== 2) return null;
  const call = value as { name?: unknown; arguments?: unknown };
  if (!jarvisWriteTools.some(tool => tool.nom === call.name) || !call.arguments || typeof call.arguments !== 'object' || Array.isArray(call.arguments)) return null;
  const args = call.arguments as Record<string, unknown>;
  if (Object.keys(args).some(key => !Object.hasOwn(parameters[call.name as JarvisWriteName], key))) return null;
  if (qoralamaTop(call.name)) { const q = qoralamaSorov(call.name, args); return !q || 'xato' in q ? null : { name: q.vosita.nom, args: q.a }; }
  const parsed = vositaSorov(call.name, args);
  return 'xato' in parsed || parsed.amal !== 'taklif' ? null : { name: parsed.vosita.nom as YozishNomi, args: parsed.a };
}

export { toolSummary } from './tool-evidence';
