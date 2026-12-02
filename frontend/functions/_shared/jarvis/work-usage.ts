import type { JarvisReadRpc } from './object-scope';
import type { JarvisText } from './reply-language';
import { normaAmaliyotKalit, type ResursAmaliyoti } from '../../../src/lib/smeta-ai/tajriba';
import { lotinKirill } from '../../../src/i18n/lotin-kirill';
import { uzRuAlias } from '../../../src/lib/smeta-ai/norm-lugat';

const CODE_LIMIT = 8;
const companyWide = /(?:necha\s+marta|неча\s+марта|қ[ўу]лланган|қанча\s+марта|сколько\s+раз|как\s+часто|(?:resurs|ресурс)\s+(?:amaliyoti|амалиёти)|статистика\s+применения)/iu;
const filteredOrMixed = /(?:\b\d+\s*-?\s*(?:lot|лот)|(?:obyekt|объект|shartnoma|шартнома|договор|за период|oyida|ойида|davr|давр)|\b20\d{2}-\d{2}\b|(?:narx|нарх|цен[ауые]|стоимость))/iu;

export function workUsageIntent(q: string): string[] | { phrase: string } | null {
  if (!companyWide.test(q) || filteredOrMixed.test(q)) return null;
  const codes = new Map<string, string>();
  for (const [code] of q.matchAll(/(?<![\p{L}\p{N}–—−-])[A-ZА-Я]+\d+(?:[–—−-]\d+){2,}(?![\p{L}\p{N}–—−-])/giu)) {
    const key = normaAmaliyotKalit(code) ?? code.toUpperCase();
    if (!codes.has(key)) codes.set(key, code);
  }
  if (codes.size) return [...codes.values()];
  const use = /(?:ishlatil\p{L}*|ишлатил\p{L}*|qo[ʻ‘’']?llan\p{L}*|қ[ўу]ллан\p{L}*|использова\p{L}*|применя\p{L}*)/giu;
  if (!use.test(q)) return null;
  const phrase = q.replace(companyWide, ' ').replace(use, ' ')
    .replace(/(?:normasi|нормаси|smetalarda|сметаларда|в\s+сметах)(?!\p{L})/giu, ' ')
    .replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '').replace(/\s+/g, ' ').slice(0, 180);
  return /\p{L}{4}/u.test(phrase) ? { phrase } : null;
}

export async function workUsageAnswer(rpc: JarvisReadRpc, actor: number, company: number, intent: NonNullable<ReturnType<typeof workUsageIntent>>, text: JarvisText) {
  const denied = { rad: true, javob: text('Smeta tajribasini ko‘rish uchun ruxsat kerak.', 'Для просмотра статистики смет нужен доступ.') };
  const unavailable = { javob: text('Smeta tajribasini hozir tekshirib bo‘lmadi.', 'Сейчас не удалось проверить статистику применения.') };
  let codes: string[];
  const names = new Map<string, string>();
  if (Array.isArray(intent)) codes = intent;
  else {
    const phrase = intent.phrase;
    const alias = uzRuAlias(/\p{Script=Cyrillic}/u.test(phrase) ? phrase : lotinKirill(phrase));
    const result = await rpc('t2_studio_ish_amaliyot_qidir_v1', {
      p_actor_id: actor, p_kompaniya_id: company, p_matnlar: [alias ? `${alias} ${phrase}` : phrase],
    });
    if (result.status === 403) return denied;
    if (!result.ok || !Array.isArray(result.data.natijalar)) return unavailable;
    const candidates = result.data.natijalar[0];
    if (Array.isArray(candidates)) for (const item of candidates.slice(0, 3)) {
      if (!item || typeof item.kod !== 'string' || !/^[A-Z]+\d+(?:-\d+){1,4}$/.test(item.kod) || typeof item.nom !== 'string') continue;
      names.set(item.kod, item.nom.replace(/[\r\n<>\[\]*_\x60]/g, ' ').trim().slice(0, 160));
    }
    codes = [...names.keys()];
    if (!codes.length) return { javob: text('Faol smetalardan mos shifr topilmadi. Ish nomini aniqlashtiring yoki norma shifrini yuboring.',
      'В действующих сметах не найден подходящий шифр. Уточните название работы или укажите шифр нормы.') };
  }
  if (codes.length > CODE_LIMIT) {
    return { javob: text('Bir so‘rovda {n} tagacha norma shifrini yuboring.', 'Укажите до {n} шифров норм в одном запросе.', { n: CODE_LIMIT }) };
  }
  const r = await rpc('t2_studio_resurs_tajriba_v1', { p_actor_id: actor, p_kompaniya_id: company, p_kodlar: codes });
  if (r.status === 403) return denied;
  if (!r.ok) return unavailable;
  const rows = (r.data.normalar ?? {}) as Record<string, ResursAmaliyoti>;
  const metric = (local: number, global: number | null) => text('kompaniya: {local}', 'компания: {local}', { local }) +
    (typeof global === 'number' && Number.isSafeInteger(global) ? text(' · tizim: {global}', ' · система: {global}', { global }) : '');
  const evidence: string[] = [];
  const sections = codes.map(code => {
    const row = rows[normaAmaliyotKalit(code) ?? ''];
    if (!row || !Number.isSafeInteger(row.kompaniya_ishlari)) {
      return text('{code} bo‘yicha yetarli qo‘llanish dalili topilmadi.', 'Для {code} недостаточно данных о применении.', { code });
    }
    evidence.push(code);
    const resources = Array.isArray(row.resurslar) ? row.resurslar.slice(0, 8).filter(x =>
      x && /^[\p{L}\p{N}][\p{L}\p{N}._-]{0,47}$/u.test(x.kod) && Number.isSafeInteger(x.kompaniya))
      .map(x => `- ${x.kod}: ${metric(x.kompaniya, x.tizim)}`) : [];
    const name = names.get(code);
    return [`**${code}**${name ? ` · ${name}` : ''} — ${metric(row.kompaniya_ishlari, row.tizim_ishlari)}`, ...resources].join('\n');
  });
  if (names.size) sections.unshift(text('Ish nomi bo‘yicha topilgan norma nomzodlari:', 'Возможные нормы по названию работы:'));
  if (evidence.length) sections.push(text('Kompaniya soni barcha faol smetalardagi ish qatorlaridan olinadi. Tizim soniga ma’lumot ulashishga rozilik bergan kompaniyalar kiradi.',
    'Показатель компании охватывает позиции работ во всех её действующих сметах. Общий показатель учитывает компании, согласившиеся делиться данными.'));
  return { javob: sections.join('\n\n'), ...(evidence.length ? {
    dalil: { tur: 'smeta-resurs-amaliyoti', ...(codes.length === 1 ? { kod: evidence[0] } : { kodlar: evidence }) },
  } : {}) };
}
