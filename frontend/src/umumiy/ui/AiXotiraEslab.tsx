import { useCallback, useEffect, useMemo, useState } from 'react';
import { Pencil, Trash2 } from 'lucide-react';
import { t } from '../../i18n/til';
import { toast } from './Toast';
import { aiXotiraOchir, aiXotiraYoz, type XotiraRoyxat, type XotiraYuklovchi } from '../../api/ai-xotira';
import { xotiraFiltr, type Havola } from '../../lib/ai-xotira/filtr';
import type { XotiraBand, XotiraDoira, XotiraTur } from '../../lib/ai-xotira/xotira';

const DOIRA_NOMI: Record<XotiraDoira, string> = { foydalanuvchi: 'Faqat men uchun', kompaniya: 'Butun kompaniya uchun', obyekt: 'Obyekt bo‘yicha', tizim: 'Tizim qoidalari (hammaga umumiy)' };
const TUR_NOMI: Record<XotiraTur, string> = { afzallik: 'Afzallik', qaror: 'Qaror', atama: 'Atama', havola: 'Havola', ochiq_masala: 'Ochiq masala' };
const MANBA_NOMI = (m: string) => (m === 'suhbat' ? 'suhbatdan' : m === 'qolda' ? 'qo‘lda kiritilgan' : 'avvalgi yozuv');
const sana = (s: string | null) => (s && /^\d{4}-\d{2}-\d{2}/.test(s) ? s.slice(0, 10) : '—');
const RAD_MATNI: Record<string, string> = {
  XOTIRA_MAXFIY: 'Maxfiy ma’lumot (parol, kod, karta, kalit) xotiraga yozilmaydi.',
  XOTIRA_JONLI: 'Summa, holat va son har safar tizimdan o‘qiladi — xotiraga yozilmaydi.',
  WRITE_ROLE_REQUIRED: 'Buning uchun ruxsat yo‘q.', XOTIRA_TO_LA: 'Xotira to‘lgan — eskisini o‘chiring yoki tuzating.',
};

type Obyekt = { id: number; nom: string };

/**
 * «Nimani eslab qoldim»: AI eslab qolgan har bir narsa — manbasi, muallifi, vaqti va doirasi bilan; tuzatish va o'chirish shu yerda.
 * Summa, holat, son saqlanmaydi; tizimda o'z joyi bor ma'lumot uchun o'sha joyga havola saqlanadi.
 */
export function AiXotiraEslab({ kompaniyaId, royxat, yangila, obyekt = null }: { kompaniyaId: number; royxat: Extract<XotiraRoyxat, { holat: 'ok' }>; yangila: () => void; obyekt?: Obyekt | null }) {
  const [matn, setMatn] = useState('');
  const [doira, setDoira] = useState<Exclude<XotiraDoira, 'tizim'>>('foydalanuvchi');
  const [tur, setTur] = useState<XotiraTur>('afzallik');
  const [band, setBand] = useState(false);
  const [havolaTaklif, setHavolaTaklif] = useState<Havola | null>(null);
  const [tahrir, setTahrir] = useState<{ id: number; matn: string } | null>(null);
  const [ochirSorov, setOchirSorov] = useState<number | null>(null);

  const guruhlar = useMemo(() => (['foydalanuvchi', 'kompaniya', 'obyekt', 'tizim'] as const)
    .map((d) => [d, royxat.yozuvlar.filter((y) => y.doira === d)] as const).filter(([, l]) => l.length > 0), [royxat]);

  const radXabar = (code: string, sabab?: string) => toast(t(RAD_MATNI[code] ?? 'Xotira yozilmadi') + (sabab ? ` (${sabab})` : ''), 'warn');

  async function qosh(havola?: Havola) {
    const mazmun = havola ? `${havola.joy} — tizimda saqlanadi` : matn;
    if (!havola) {
      const f = xotiraFiltr(mazmun);
      if (!f.ok) {
        if ('havola' in f) { setHavolaTaklif(f.havola); return; }
        radXabar(f.rad.tur === 'maxfiy' ? 'XOTIRA_MAXFIY' : f.rad.tur === 'jonli' ? 'XOTIRA_JONLI' : 'XOTIRA_INVALID', f.rad.sabab);
        return;
      }
    }
    setBand(true);
    const r = await aiXotiraYoz(kompaniyaId, { doira, obyekt_id: doira === 'obyekt' ? obyekt?.id ?? null : null, tur: havola ? 'havola' : tur, mazmun,
      havola: havola ? { yol: havola.yol, nom: havola.joy } : null });
    setBand(false);
    if (r.ok) { setMatn(''); setHavolaTaklif(null); toast(t('Eslab qoldim'), 'ok'); yangila(); return; }
    if (r.havola) { setHavolaTaklif(r.havola); return; }
    radXabar(r.code, r.sabab);
  }

  async function saqlaTahrir(y: XotiraBand) {
    if (!tahrir) return;
    const f = xotiraFiltr(tahrir.matn);
    if (!f.ok) { if ('havola' in f) setHavolaTaklif(f.havola); else radXabar(f.rad.tur === 'maxfiy' ? 'XOTIRA_MAXFIY' : 'XOTIRA_JONLI', f.rad.sabab); return; }
    setBand(true);
    const r = await aiXotiraYoz(kompaniyaId, { id: y.id, doira: y.doira === 'tizim' ? 'foydalanuvchi' : y.doira, tur: y.tur, mazmun: f.mazmun, havola: y.havola });
    setBand(false);
    if (r.ok) { setTahrir(null); toast(t('Tuzatildi'), 'ok'); yangila(); } else radXabar(r.code, r.sabab);
  }

  async function ochir(id: number) {
    setBand(true);
    const ok = await aiXotiraOchir(kompaniyaId, id);
    setBand(false); setOchirSorov(null);
    if (ok) { toast(t('O‘chirildi — AI buni endi bilmaydi'), 'ok'); yangila(); } else toast(t('O‘chirib bo‘lmadi (ruxsat)'), 'warn');
  }

  return (
    <section className="rounded-xl border border-border p-3" aria-label={t('Nimani eslab qoldim')} data-testid="ai-xotira-eslab">
      <h3 className="font-semibold text-text">{t('Nimani eslab qoldim')}</h3>
      <p className="mt-0.5 text-[11px] text-text-mute">{t('Faqat afzalliklar, qarorlar, atamalar va havolalar. Summa, holat va son har safar tizimdan o‘qiladi; parol, kod va karta raqami hech qachon saqlanmaydi.')}</p>
      {!royxat.yozuvlar.length && <p className="mt-2 text-xs text-text-dim">{t('Hozircha hech narsa eslab qolinmagan.')}</p>}
      {guruhlar.map(([d, l]) => (
        <div key={d} className="mt-3">
          <div className="text-[11px] font-medium text-text-dim">{t(DOIRA_NOMI[d])}</div>
          <ul className="mt-1 space-y-1.5">{l.map((y) => (
            <li key={y.id} className="rounded bg-surface-2 px-2 py-1.5 text-xs text-text">
              {tahrir?.id === y.id ? (
                <div className="flex flex-wrap gap-1.5">
                  <input value={tahrir.matn} onChange={(e) => setTahrir({ id: y.id, matn: e.target.value })} maxLength={400} aria-label={t('Tuzatilgan matn')}
                    className="min-w-0 flex-1 rounded border border-border bg-surface px-2 py-1 text-xs text-text" />
                  <button type="button" disabled={band} onClick={() => void saqlaTahrir(y)} className="fz-btn fz-btn--primary fz-btn--sm">{t('Saqlash')}</button>
                  <button type="button" onClick={() => setTahrir(null)} className="fz-btn fz-btn--sm">{t('Bekor')}</button>
                </div>
              ) : (
                <div className="flex items-start gap-2">
                  <div className="min-w-0 flex-1">
                    <span className="mr-1 rounded bg-surface px-1 text-[10px] text-text-mute">{t(TUR_NOMI[y.tur])}</span>
                    <span className="break-words">{y.mazmun}</span>
                    {y.havola && <a href={y.havola.yol} className="ml-1 text-accent underline">{y.havola.nom}</a>}
                    <div className="mt-0.5 text-[10px] text-text-mute">
                      {y.obyekt_nom ? `${y.obyekt_nom} · ` : ''}{t(MANBA_NOMI(y.manba))} · {y.doira === 'tizim' ? t('platforma') : y.muallif_ozi ? t('siz yozgansiz') : t('kompaniya a’zosi yozgan')} · {sana(y.yangilandi ?? y.yaratildi)}
                    </div>
                  </div>
                  {y.tahrir_mumkin && ochirSorov !== y.id && <>
                    <button type="button" disabled={band} onClick={() => setTahrir({ id: y.id, matn: y.mazmun })} aria-label={t('Tuzatish')} title={t('Tuzatish')} className="rounded p-1 text-text-dim hover:text-text"><Pencil size={13} /></button>
                    <button type="button" disabled={band} onClick={() => setOchirSorov(y.id)} aria-label={t('O‘chirish')} title={t('O‘chirish')} className="rounded p-1 text-text-dim hover:text-danger"><Trash2 size={13} /></button>
                  </>}
                  {ochirSorov === y.id && <span className="flex shrink-0 gap-1">
                    <button type="button" disabled={band} onClick={() => void ochir(y.id)} className="fz-btn fz-btn--danger fz-btn--sm">{t('O‘chirilsin')}</button>
                    <button type="button" onClick={() => setOchirSorov(null)} className="fz-btn fz-btn--sm">{t('Bekor')}</button>
                  </span>}
                </div>
              )}
            </li>))}</ul>
        </div>))}
      {havolaTaklif && (
        <div className="mt-3 rounded border border-border bg-surface-2 p-2 text-xs text-text" role="status">
          <div>{t('Bu ma’lumot tizimda o‘z joyida saqlanadi — ikki marta kiritilmaydi.')} <a href={havolaTaklif.yol} className="text-accent underline">{t(havolaTaklif.joy)}</a></div>
          <div className="mt-0.5 text-[11px] text-text-mute">{t(havolaTaklif.izoh)}</div>
          <div className="mt-1.5 flex gap-1.5">
            <button type="button" disabled={band} onClick={() => void qosh(havolaTaklif)} className="fz-btn fz-btn--primary fz-btn--sm">{t('Havolani eslab qol')}</button>
            <button type="button" onClick={() => setHavolaTaklif(null)} className="fz-btn fz-btn--sm">{t('Bekor')}</button>
          </div>
        </div>
      )}
      <div className="mt-3 flex flex-wrap gap-1.5">
        <input value={matn} onChange={(e) => { setMatn(e.target.value); setHavolaTaklif(null); }} maxLength={400} placeholder={t('Masalan: javoblarni qisqa va ruscha yoz')} aria-label={t('Yangi xotira')}
          className="min-w-0 flex-1 basis-48 rounded border border-border bg-surface px-2 py-1 text-xs text-text" />
        <select value={tur} onChange={(e) => setTur(e.target.value as XotiraTur)} aria-label={t('Turi')} className="rounded border border-border bg-surface px-1 text-xs text-text">
          {(['afzallik', 'qaror', 'atama', 'ochiq_masala'] as const).map((x) => <option key={x} value={x}>{t(TUR_NOMI[x])}</option>)}
        </select>
        <select value={doira} onChange={(e) => setDoira(e.target.value as Exclude<XotiraDoira, 'tizim'>)} aria-label={t('Kim uchun')} className="rounded border border-border bg-surface px-1 text-xs text-text">
          <option value="foydalanuvchi">{t('Faqat men uchun')}</option>
          <option value="kompaniya">{t('Butun kompaniya uchun')}</option>
          {obyekt && <option value="obyekt">{obyekt.nom}</option>}
        </select>
        <button type="button" disabled={band || !matn.trim()} onClick={() => void qosh()} className="fz-btn fz-btn--primary fz-btn--sm">{t('Eslab qol')}</button>
      </div>
    </section>
  );
}

/** Ro'yxatni yuklaydi; funksiya bazada yo'q bo'lsa `null` render qilinadi (chaqiruvchi eski ekranni ko'rsatadi). */
export function useAiXotiraRoyxat(kompaniyaId: number | null, yukla: XotiraYuklovchi) {
  const [r, setR] = useState<XotiraRoyxat | null>(null);
  const yangila = useCallback(() => { if (kompaniyaId) void yukla(kompaniyaId).then(setR); else setR({ holat: 'yoq' }); }, [kompaniyaId, yukla]);
  useEffect(() => { yangila(); }, [yangila]);
  return { royxat: r, yangila };
}
