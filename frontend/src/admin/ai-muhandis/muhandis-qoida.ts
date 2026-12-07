/**
 * AI muhandis — qoidaga asoslangan kuzatuvchi (PR1: faqat o'qish va taklif).
 * Mavjud manbalardan «muammo → sabab → taklif → taxminiy foyda» topilmalarini yasaydi. LLM yo'q, taxmin yo'q:
 * har topilma dalil (raqam) bilan. Kod o'zgarishi faqat issue taklifi matni sifatida — hech narsa yozilmaydi.
 * Manbalar: /api/ai-salomatlik (AI telemetriya 7 kun), /api/system-control (hodisalar, fon ishlari), /api/db-hajm,
 * /api/ai-ishchi (tizim_sogligi ishchisi — sekin so'rovlar va boshqa bandlar).
 */
import type { IshchiQatori } from '../../api/ai-ishchi';

export type Daraja = 'xavf' | 'ogoh' | 'info';
export type Topilma = {
  id: string; daraja: Daraja; soha: 'ai' | 'tizim' | 'baza' | 'fon' | 'kuzatuv';
  muammo: string; sabab: string; taklif: string; foyda: string; dalil: string;
};

export type AiYuza = { yuza: string; soni: number; xato: number; xato_foiz: number; p50_ms: number | null; p95_ms: number | null };
export type AiOyna = { kun: number; jami: { soni: number; xato: number; p95_ms: number | null; vosita_xato: number }; yuzalar: AiYuza[]; top_xatolar: { yuza: string; xato_kod: string | null; soni: number }[]; baho: { yuza: string; yoqdi: number; yoqmadi: number }[] };
export type Salomatlik = { d7: AiOyna; d30?: AiOyna; ishchilar?: { yoqilgan: number; xato_7k: number } };
export type Hodisa = { id: string; severity: string; module: string; code: string; message: string; count: number; status: string; lastSeen?: string | null };
export type FonIsh = { id: string; type: string; module: string; status: string; error?: string | null };
export type DbHajm = { foiz: number; db_bytes: number; limit_bytes: number; top: { sxema: string; jadval: string; bytes: number }[]; arxiv?: { hafta_xato: number } | null };

export type Kirish = {
  salomatlik: Salomatlik | null; hodisalar: Hodisa[] | null; ishlar: FonIsh[] | null; db: DbHajm | null; ishchilar: IshchiQatori[] | null;
};

const MB = 1024 * 1024;
const mb = (b: number) => `${Math.round(b / MB)} MB`;
const sek = (ms: number) => `${(ms / 1000).toFixed(1)} s`;

/** Xato kodiga qarab ehtimoliy sabab va taklif (kod bo'lmasa — umumiy). */
export function xatoTalqini(kod: string | null): { sabab: string; taklif: string } {
  const k = (kod ?? '').toLowerCase();
  if (/timeout|vaqt|abort|deadline/.test(k)) return { sabab: 'provayder javobi vaqt chegarasidan oshgan', taklif: 'kontekstni qisqartirish yoki tezroq model; uzun ishni fon ishiga o‘tkazish' };
  if (/limit|budget|byudjet|quota|429|rate/.test(k)) return { sabab: 'limit yoki chastota cheklovi (429/byudjet)', taklif: 'AI markazida limitni tekshirish; qayta urinishga kechikish (backoff) qo‘shish' };
  if (/json|parse|schema|format/.test(k)) return { sabab: 'model javobi kutilgan shaklda emas', taklif: 'strukturali chiqish (JSON schema) va javobni tekshirib qayta so‘rash' };
  if (/tool|vosita/.test(k)) return { sabab: 'vosita (tool) chaqiruvi yiqilgan', taklif: 'vosita kirish parametrlarini tekshirish va xatoni modelga qaytarish' };
  if (/auth|401|403|key|kalit/.test(k)) return { sabab: 'provayder kaliti yoki ruxsat muammosi', taklif: 'kalit holatini egasi tekshiradi (sir pultda ko‘rsatilmaydi)' };
  if (/5\d\d|provider|upstream|openrouter/.test(k)) return { sabab: 'provayder tomonidagi nosozlik', taklif: 'zaxira model (fallback) yoqish' };
  return { sabab: kod ? `xato kodi: ${kod}` : 'xato kodi yozilmagan', taklif: 'xato kodini telemetriyaga yozish va eng ko‘p uchraganini tuzatish' };
}

export function topilmalar(k: Kirish): Topilma[] {
  const r: Topilma[] = [];
  const s = k.salomatlik?.d7;
  if (s) {
    for (const y of s.yuzalar) {
      if (y.soni >= 20 && y.xato_foiz >= 5) {
        const kod = s.top_xatolar.find((x) => x.yuza === y.yuza);
        const tl = xatoTalqini(kod?.xato_kod ?? null);
        r.push({ id: `ai-xato-${y.yuza}`, daraja: y.xato_foiz >= 15 ? 'xavf' : 'ogoh', soha: 'ai',
          muammo: `«${y.yuza}» AI javoblarining ${y.xato_foiz}% xato bilan tugagan`, sabab: kod ? `${tl.sabab} (${kod.soni} marta)` : tl.sabab, taklif: tl.taklif,
          foyda: `haftasiga ~${y.xato} ta muvaffaqiyatsiz javob kamayadi`, dalil: `7 kun: ${y.soni} so‘rov, ${y.xato} xato` });
      }
      if (y.soni >= 20 && y.p95_ms != null && y.p95_ms >= 15000) {
        r.push({ id: `ai-sekin-${y.yuza}`, daraja: y.p95_ms >= 30000 ? 'xavf' : 'ogoh', soha: 'ai',
          muammo: `«${y.yuza}» sekin: har 20 javobdan biri ${sek(y.p95_ms)} dan uzoq`, sabab: 'uzun kontekst, og‘ir model yoki ketma-ket vosita chaqiruvlari',
          taklif: 'kontekstni kesish, tezroq model yoki oqimli (stream) javob; takror savollarga kesh', foyda: `p95 kutish ${sek(y.p95_ms)} → maqsad 10 s`,
          dalil: `p50 ${y.p50_ms != null ? sek(y.p50_ms) : '—'}, p95 ${sek(y.p95_ms)}, ${y.soni} so‘rov` });
      }
    }
    for (const b of s.baho) {
      const jami = b.yoqdi + b.yoqmadi;
      if (jami >= 5 && b.yoqmadi / jami >= 0.3) {
        const f = Math.round((b.yoqmadi / jami) * 100);
        r.push({ id: `ai-baho-${b.yuza}`, daraja: f >= 50 ? 'xavf' : 'ogoh', soha: 'ai',
          muammo: `«${b.yuza}» javoblarining ${f}% foydalanuvchiga yoqmagan`, sabab: 'javob sifati yoki noto‘g‘ri kontekst (izohlarni o‘qish kerak)',
          taklif: 'yoqmagan javoblarni o‘lchov to‘plamiga (eval) qo‘shib, sababini guruhlash', foyda: `${b.yoqmadi} ta norozi javob — sifat o‘lchovi uchun tayyor misollar`,
          dalil: `7 kun: 👍 ${b.yoqdi} · 👎 ${b.yoqmadi}` });
      }
    }
    if (s.jami.vosita_xato >= 10) {
      r.push({ id: 'ai-vosita', daraja: 'ogoh', soha: 'ai', muammo: `AI vositalari (tool) ${s.jami.vosita_xato} marta yiqilgan`, ...xatoTalqini('tool'),
        foyda: 'vosita xatosi kamaysa — javob to‘liqroq va tezroq', dalil: `7 kun, jami ${s.jami.soni} so‘rov` });
    }
  }
  for (const h of k.hodisalar ?? []) {
    if (h.status === 'resolved') continue;
    if (h.severity !== 'error' && h.severity !== 'critical') continue;
    r.push({ id: `hodisa-${h.id}`, daraja: h.severity === 'critical' ? 'xavf' : 'ogoh', soha: 'tizim',
      muammo: `${h.module}: ${h.message}`, sabab: `kod ${h.code}, ${h.count} marta takrorlangan`, taklif: 'issue ochish: qayta ishlab chiqarish qadamlari va log bilan',
      foyda: `${h.count} ta takroriy xato to‘xtaydi`, dalil: h.lastSeen ? `oxirgi: ${new Date(h.lastSeen).toLocaleString('ru-RU')}` : `holat: ${h.status}` });
  }
  const yiq = (k.ishlar ?? []).filter((j) => j.status === 'failed');
  if (yiq.length) {
    const tur = [...new Set(yiq.map((j) => `${j.module}/${j.type}`))].slice(0, 3).join(', ');
    r.push({ id: 'fon-yiqilgan', daraja: 'ogoh', soha: 'fon', muammo: `${yiq.length} ta fon ishi yiqilgan`, sabab: yiq[0].error ? `masalan: ${yiq[0].error}` : `turlar: ${tur}`,
      taklif: 'yiqilgan ishni qayta ishga tushirish va sababini issue qilish', foyda: 'navbat tozalanadi, kutayotgan foydalanuvchilar natija oladi', dalil: tur });
  }
  if (k.db) {
    if (k.db.foiz >= 80) {
      const t = k.db.top[0];
      r.push({ id: 'db-hajm', daraja: k.db.foiz >= 90 ? 'xavf' : 'ogoh', soha: 'baza', muammo: `Baza ${k.db.foiz}% to‘lgan (${mb(k.db.db_bytes)} / ${mb(k.db.limit_bytes)})`,
        sabab: t ? `eng kattasi: ${t.jadval} — ${mb(t.bytes)}` : 'katta jadvallar', taklif: t ? `«${t.jadval}» ni arxivga (R2) sovutish yoki eski versiyalarni tozalash` : 'arxivlash rejasini ishga tushirish',
        foyda: t ? `~${mb(t.bytes)} gacha joy bo‘shashi mumkin; Free tarifda qolish` : 'Free tarifda qolish', dalil: `${k.db.foiz}%` });
    }
    if (k.db.arxiv && k.db.arxiv.hafta_xato > 0) {
      r.push({ id: 'db-arxiv', daraja: 'ogoh', soha: 'baza', muammo: `Tungi arxiv 7 kunda ${k.db.arxiv.hafta_xato} marta xato bergan`, sabab: 'arxiv ishi tugamagan — baza o‘sishda davom etadi',
        taklif: 'arxiv-tick logini tekshirish va issue ochish', foyda: 'baza hajmi nazoratda qoladi', dalil: `xato: ${k.db.arxiv.hafta_xato}` });
    }
  }
  const ts = (k.ishchilar ?? []).find((x) => x.kod === 'tizim_sogligi');
  if (k.ishchilar && (!ts || !ts.yoqilgan)) {
    r.push({ id: 'kuzatuv-ochiq', daraja: 'info', soha: 'kuzatuv', muammo: 'Haftalik «Tizim salomatligi» ishchisi o‘chiq', sabab: 'sukut bo‘yicha o‘chiq turadi',
      taklif: 'AI ishchilar sahifasida yoqish (haftalik; sekin so‘rovlar, baza o‘sishi, signal va AI xatolari)', foyda: 'sekin SQL so‘rovlar va o‘sish har hafta avtomatik topiladi',
      dalil: ts ? 'yoqilgan: yo‘q' : 'ishchi topilmadi' });
  } else if (ts?.oxirgi?.holat === 'xato' || ts?.oxirgi?.holat === 'limit') {
    r.push({ id: 'kuzatuv-xato', daraja: 'ogoh', soha: 'kuzatuv', muammo: '«Tizim salomatligi» ishchisining oxirgi ishi tugamagan', sabab: ts.oxirgi.xato_kod ?? ts.oxirgi.holat,
      taklif: 'AI ishchilar sahifasida qayta ishga tushirish', foyda: 'haftalik kuzatuv uzilmaydi', dalil: new Date(ts.oxirgi.yaratildi).toLocaleString('ru-RU') });
  }
  const tartib: Record<Daraja, number> = { xavf: 0, ogoh: 1, info: 2 };
  return r.sort((a, b) => tartib[a.daraja] - tartib[b.daraja]);
}

/** Issue taklifi matni (egasi ko'rib, o'zi ochadi — tizim GitHub'ga yozmaydi). */
export function issueMatni(t: Topilma): string {
  return [`## ${t.muammo}`, '', `**Sabab:** ${t.sabab}`, `**Taklif:** ${t.taklif}`, `**Taxminiy foyda:** ${t.foyda}`, `**Dalil:** ${t.dalil}`, '', `_Manba: AI muhandis (soha: ${t.soha}, daraja: ${t.daraja})._`].join('\n');
}
