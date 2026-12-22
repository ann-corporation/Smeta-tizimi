/**
 * Logistika o'qish vositasi (`yuk_holat`, AI-SAHIFA-ULASH-20261222): yuk birjasi yuklari va reys qadamlari.
 * Faqat MAVJUD o'qish RPC lari (yangi server funksiyasi yo'q): ro'yxat — `t2_yb_ol_v1` (bolim=yuklarim), bitta yuk — `t2_yb_p2_ega_kuzat_v1`.
 * Ikkalasi ham bazada a'zolik + procurement.read ni tekshiradi va faqat shu kompaniya yukini qaytaradi.
 * Javobda narx, telefon, qabul kodi va koordinata YO'Q — faqat holat va soni (sanash; pul hisobi yo'q). Javob shakli chegarada tekshiriladi:
 * kutilgan maydon bo'lmasa — «manba javob bermadi», hech qachon 0 emas.
 */
import type { RpcNatija } from '../agent-rpc';
import { jarvisHasPermission } from './authority';
import type { JarvisObjectScope, JarvisReadRpc } from './object-scope';
import { jarvisText } from './reply-language';

const norm = (q: string) => q.toLowerCase().replace(/[‘’ʻʼ'`]/g, '');
const WRITE = /yarat|qo.sh\b|qosh\b|e.lon qil|bekor|tasdiqla\b|o.zgartir|chaqir|bron qil|созда|добав|отмен|утверд|вызов|закаж|ярат|бекор/u;
const YUK = /(?:^|[^\p{L}])(?:yuk(?:lar|ni|ning|im|imiz)?|reys\p{L}*|рейс\p{L}*|груз\p{L}*|юк(?:лар|ни)?|перевозк\p{L}*)(?![\p{L}])/u;
const SAVOL = /holat|ҳолат|status|статус|qayerda|қаерда|где|qaysi|қайси|nechta|қанча|qancha|сколько|qadam|этап|ro.yxat|рўйхат|список|yo.lda|в пути|keldi|taklif|таклиф|предложен/u;

/** «Yuklar holati» -> { yukId: null }; «Yuk #12 holati» -> { yukId: 12 }. Yozuv yoki yuk bilan bog'liq bo'lmagan savol -> null. */
export function yukHolatIntent(question: string): { yukId: number | null } | null {
  const q = norm(question);
  if (WRITE.test(q) || !YUK.test(q) || !SAVOL.test(q) || /ombor|склад|qoldi|остат|fayl|файл/u.test(q)) return null;
  const m = q.match(/(?:#|№|yuk\s+|груз\s+)(\d{1,12})(?!\d)/u);
  const id = m ? Number(m[1]) : null;
  return { yukId: id != null && Number.isSafeInteger(id) && id > 0 ? id : null };
}

const HOLAT: Record<string, [string, string]> = {
  qoralama: ['qoralama', 'черновик'], elon: ['e’lon qilingan', 'опубликован'], takliflar: ['takliflar bor', 'есть предложения'], bron: ['bron qilingan', 'забронирован'],
  yolda: ['yo‘lda', 'в пути'], yetkazildi: ['yetkazildi', 'доставлен'], yopildi: ['yopildi', 'закрыт'], bekor: ['bekor qilingan', 'отменён'],
  muddat_tugadi: ['muddati tugadi', 'срок истёк'], nizo: ['nizo', 'спор'],
};
const QADAM: Record<string, [string, string]> = {
  bron: ['bron', 'бронь'], keldi: ['haydovchi keldi', 'водитель прибыл'], yuklandi: ['yuklandi', 'загружен'], yolda: ['yo‘lda', 'в пути'], yetkazdi: ['yetkazdi', 'доставил'],
};
const rec = (v: unknown): Record<string, unknown> | null => (v && typeof v === 'object' && !Array.isArray(v) ? v as Record<string, unknown> : null);

export async function yukHolatAnswer(rpc: JarvisReadRpc, scope: JarvisObjectScope, query: { yukId: number | null }, men: RpcNatija | null) {
  const text = scope.text ?? jarvisText();
  const unavailable = { javob: text('Yuk ma’lumotini hozir tekshirib bo‘lmadi — noma’lum.', 'Данные о грузах сейчас недоступны — неизвестно.') };
  if (!jarvisHasPermission(men, scope.company, 'procurement.read')) return { rad: true as const, javob: text('Yuk va reyslarni ko‘rish uchun ta’minot ruxsati kerak.', 'Для просмотра грузов и рейсов нужен доступ к снабжению.') };
  const nom = (m: Record<string, [string, string]>, k: unknown) => { const v = typeof k === 'string' ? m[k] : undefined; return v ? text(v[0], v[1]) : text('noma’lum', 'неизвестно'); };
  const havola = { yol: '/admin/yuk-birjasi', nom: text('Yuk birjasi', 'Биржа грузов') };
  if (query.yukId != null) {
    const r = await rpc('t2_yb_p2_ega_kuzat_v1', { p_kompaniya_id: scope.company, p_actor_id: scope.actor, p_yuk_id: query.yukId }).catch(() => null);
    if (r?.status === 403) return { rad: true as const, javob: text('Bu yukni ko‘rishga ruxsat yo‘q.', 'Нет доступа к этому грузу.') };
    if (r && r.data?.ok === false && r.data.code === 'YUK_TOPILMADI') return { javob: text('Bu kompaniyada #{id} yuk topilmadi.', 'Груз #{id} в этой компании не найден.', { id: query.yukId }) };
    if (!r?.ok || r.data.ok !== true || typeof r.data.yuk_holat !== 'string') return unavailable;
    const bron = rec(r.data.bron);
    const joy = rec(r.data.joy);
    const qator = [
      `- ${text('Yuk holati', 'Статус груза')}: ${nom(HOLAT, r.data.yuk_holat)}`,
      bron ? `- ${text('Reys qadami', 'Этап рейса')}: ${nom(QADAM, bron.qadam)}` : `- ${text('Reys: haydovchi hali qabul qilmagan', 'Рейс: водитель ещё не принял')}`,
      ...(joy && typeof joy.soniya_oldin === 'number' && Number.isFinite(joy.soniya_oldin) ? [`- ${text('Oxirgi joy signali: {n} daqiqa oldin', 'Последний сигнал: {n} мин назад', { n: Math.floor(joy.soniya_oldin / 60) })}`] : []),
      ...(r.data.qabul_so_rov === true ? [`- ${text('Yetkazildi — omborga qabul kutilmoqda', 'Доставлен — ожидает приёмки на склад')}`] : []),
    ];
    return { javob: text('**Yuk #{id}**\n\n', '**Груз #{id}**\n\n', { id: query.yukId }) + qator.join('\n') + `\n\n[${havola.nom}](${havola.yol}?id=${query.yukId})`,
      dalil: { tur: 'yuk-holat', id: query.yukId, rpc: 't2_yb_p2_ega_kuzat_v1' }, sahifalar: [{ yol: `${havola.yol}?id=${query.yukId}`, nom: havola.nom }] };
  }
  const r = await rpc('t2_yb_ol_v1', { p_kompaniya_id: scope.company, p_actor_id: scope.actor, p_bolim: 'yuklarim', p_filtr: { limit: 100 } }).catch(() => null);
  if (r?.status === 403) return { rad: true as const, javob: text('Yuklarni ko‘rishga ruxsat yo‘q.', 'Нет доступа к грузам.') };
  if (!r?.ok || r.data.ok !== true || !Array.isArray(r.data.yuklar)) return unavailable;
  const yuklar = r.data.yuklar.map(rec).filter((x): x is Record<string, unknown> => x !== null);
  const soni = new Map<string, number>();
  for (const y of yuklar) { const h = typeof y.holat === 'string' && HOLAT[y.holat] ? y.holat : '?'; soni.set(h, (soni.get(h) ?? 0) + 1); }
  const tartib = [...Object.keys(HOLAT), '?'];
  const qator = [...soni].sort((a, b) => tartib.indexOf(a[0]) - tartib.indexOf(b[0])).map(([h, n]) => `- ${h === '?' ? text('noma’lum holat', 'неизвестный статус') : nom(HOLAT, h)}: ${n}`);
  const chegara = yuklar.length >= 100 ? '\n' + text('Faqat oxirgi 100 ta yuk hisobga olindi.', 'Учтены только последние 100 грузов.') : '';
  return { javob: text('**Yuklar** ({n} ta, holat bo‘yicha)\n\n', '**Грузы** ({n}, по статусам)\n\n', { n: yuklar.length }) + (qator.join('\n') || text('Yuk yo‘q.', 'Грузов нет.')) + chegara + `\n\n[${havola.nom}](${havola.yol})`,
    dalil: { tur: 'yuk-holat', rpc: 't2_yb_ol_v1', soni: yuklar.length }, sahifalar: [havola] };
}
