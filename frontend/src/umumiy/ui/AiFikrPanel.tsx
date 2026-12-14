import { useEffect, useMemo, useRef, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import { Mic, Paperclip, Send } from 'lucide-react';
import { fikrYubor } from '../../api/t2-agent-ish';
import { kamchilikYubor, meningKamchiliklarim, type MeningKamchilik } from '../../api/t2-kamchilik';
import { hujjatYukla } from '../../api/t2-hujjat-canonical';
import { sbLoyihaUmumiy } from '../../api/t2-loyiha';
import { kamchilikIzi } from '../../lib/kamchilik/kuzatuv';
import { ovozBoshla, ovozQollanadimi } from '../../lib/ai-yordamchi/ovoz';
import { t } from '../../i18n/til';
import { toast } from './Toast';

const TURLAR: Array<[string, string]> = [['kamchilik', 'Kamchilik ayting'], ['muammo', 'Muammo'], ['fikr', 'Fikr / taklif'], ['etiroz', 'E’tiroz'], ['savol', 'Savol']];
const RASM_TURLARI = ['image/png', 'image/jpeg', 'image/webp'];
const MAX_TAHLIL_BAYT = 1_400_000;
const MATN_NAMUNA = 'Nima bo‘ldi? Nimani kutgan edingiz?';
const HOLAT_MATNI: Record<MeningKamchilik['holat'], string> = { yangi: 'Qabul qilindi', korildi: 'Ko‘rildi', tasdiqlandi: 'Tasdiqlandi', takror: 'Takror', rad: 'Rad etildi', tuzatildi: 'Tuzatildi' };

function base64(file: File): Promise<string> {
  return new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(String(r.result).split(',')[1] || '');
    r.onerror = () => rej(new Error('Fayl o‘qilmadi'));
    r.readAsDataURL(file);
  });
}

/**
 * «Kamchilik ayting»: kamchilik/fikr/e'tiroz/savol + skrinshot. «Kamchilik» turi — texnik izni (sahifa, versiya, qurilma, oxirgi harakatlar,
 * konsol/API xatolari — tozalangan) FAQAT rozilik bilan yuboradi; tahlil fon navbatda, tasdiqlansa mukofot token beriladi.
 * Boshqa turlar mavjud fikr yo'lidan o'tadi (yordamchi agent javobi, tozalangan umumiy xulosa).
 */
export function AiFikrPanel({ kompaniyaId, sahifa, boshlangich, obyektId, kamchilikRejim }: { kompaniyaId: number | undefined; sahifa: string; boshlangich?: string; obyektId?: number | null; kamchilikRejim?: boolean }) {
  const [tur, setTur] = useState(kamchilikRejim ? 'kamchilik' : 'muammo');
  const [matn, setMatn] = useState(boshlangich ?? '');
  const [rasm, setRasm] = useState<File | null>(null);
  const [band, setBand] = useState(false);
  const [javob, setJavob] = useState<string | null>(null);
  const [rozi, setRozi] = useState(false);
  const [yozmoqda, setYozmoqda] = useState(false);
  const [mening, setMening] = useState<MeningKamchilik[]>([]);
  const ovoz = useRef<{ toxtat: () => void } | null>(null);
  const iz = useMemo(() => kamchilikIzi(), [kompaniyaId, tur, matn.length === 0]); // eslint-disable-line react-hooks/exhaustive-deps
  const kamchilikmi = tur === 'kamchilik';
  useEffect(() => { if (kamchilikRejim) setTur('kamchilik'); }, [kamchilikRejim]);

  useEffect(() => { if (boshlangich) setMatn(boshlangich); }, [boshlangich]);
  useEffect(() => { void meningKamchiliklarim().then(setMening); }, [javob]);
  useEffect(() => () => ovoz.current?.toxtat(), []);

  const rasmTanla = (f: File | null | undefined) => {
    if (!f) return;
    if (!RASM_TURLARI.includes(f.type)) { toast(t('Faqat PNG, JPG yoki WebP rasm'), 'warn'); return; }
    setRasm(f);
  };

  const ovozYoq = () => {
    if (yozmoqda) { ovoz.current?.toxtat(); setYozmoqda(false); return; }
    ovoz.current = ovozBoshla('uz-UZ', { natija: (m, yakuniy) => { if (yakuniy) setMatn((x) => (x ? x + ' ' : '') + m); }, xato: () => setYozmoqda(false), tugadi: () => setYozmoqda(false) });
    setYozmoqda(!!ovoz.current);
  };

  const yubor = async () => {
    if (!kompaniyaId || matn.trim().length < 3 || band || (kamchilikmi && !rozi)) return;
    setBand(true); setJavob(null);
    try {
      let skrinIds: number[] | undefined; let skrinTahlil: { mimeType: string; data: string } | undefined;
      if (rasm) {
        const l = await sbLoyihaUmumiy(kompaniyaId);
        if (l.ok && l.id) {
          const y = await hujjatYukla({ file: rasm, kompaniyaId, loyihaId: l.id, documentType: 'fikr_skrin' });
          if (y.ok) skrinIds = [y.data.document_id]; else toast(y.xato || t('Skrinshot saqlanmadi'), 'warn');
        }
        if (!kamchilikmi && rasm.size <= MAX_TAHLIL_BAYT) skrinTahlil = { mimeType: rasm.type, data: await base64(rasm) };
      }
      if (kamchilikmi) {
        const r = await kamchilikYubor({ kompaniyaId, matn: matn.trim(), iz: kamchilikIzi(), skrinHujjatId: skrinIds?.[0] ?? null, obyektId: obyektId ?? null });
        if (!r.ok) { toast(r.error, 'danger'); return; }
        setJavob(t('Kamchilik qayd etildi. Tahlil qilinadi; tasdiqlansa mukofot tokenlari beriladi, tuzatilganda suhbatda xabar olasiz. Rahmat!'));
      } else {
        const r = await fikrYubor(kompaniyaId, { tur, matn: matn.trim(), sahifa, skrinIds, skrinTahlil });
        if (!r.ok) { toast(r.error, 'danger'); return; }
        setJavob(r.natija.javob || t('Fikringiz qabul qilindi. Rahmat!'));
      }
      setMatn(''); setRasm(null);
      toast(t('Yuborildi'), 'ok');
    } finally { setBand(false); }
  };

  if (!kompaniyaId) return <p className="p-4 text-sm text-text-dim">{t('Yuborish uchun kompaniyani tanlang')}</p>;
  return (
    <div className="flex-1 overflow-y-auto p-4 space-y-3 text-sm" data-testid="kamchilik-panel">
      <p className="text-xs text-text-dim">{t('Kamchilikni yozing (yoki ovoz bilan ayting) — skrinshot qo‘shsangiz yaxshi. Tasdiqlangan kamchilik uchun mukofot tokenlari beriladi.')}</p>
      <label className="block">
        <span className="text-xs text-text-dim">{t('Turi')}</span>
        <select value={tur} onChange={(e) => setTur(e.target.value)} className="mt-1 w-full rounded-lg border border-border bg-surface px-2 py-1.5">
          {TURLAR.map(([k, n]) => <option key={k} value={k}>{t(n)}</option>)}
        </select>
      </label>
      <textarea
        value={matn} onChange={(e) => setMatn(e.target.value)} rows={5} maxLength={4000} placeholder={t(MATN_NAMUNA)} aria-label={t('Kamchilik matni')}
        onPaste={(e) => { const f = [...e.clipboardData.files].find((x) => RASM_TURLARI.includes(x.type)); if (f) { e.preventDefault(); rasmTanla(f); } }}
        className="w-full rounded-lg border border-border bg-surface px-3 py-2 focus:outline-none focus:border-accent"
      />
      {kamchilikmi && (
        <div className="rounded-lg border border-border bg-surface-2 p-2.5 text-xs" data-testid="kamchilik-rozilik">
          <label className="flex items-start gap-2">
            <input type="checkbox" checked={rozi} onChange={(e) => setRozi(e.target.checked)} className="mt-0.5" aria-label={t('Ma’lumot yig‘ilishiga roziman')} />
            <span>{t('Yuborilishiga roziman: sahifa, ilova versiyasi, qurilma, oxirgi harakatlar va xatolar (parol, token, summa va shaxsiy ma’lumotsiz).')}</span>
          </label>
          <details className="mt-1.5 text-text-dim">
            <summary className="cursor-pointer">{t('Nima yuboriladi')}</summary>
            <ul className="mt-1 list-disc pl-4">
              <li>{t('Sahifa')}: {iz.sahifa}</li>
              <li>{t('Versiya')}: {iz.versiya} · {String(iz.qurilma.brauzer)} / {String(iz.qurilma.os)}</li>
              <li>{t('Oxirgi harakatlar')}: {iz.harakatlar.length}</li>
              <li>{t('Konsol xatolari')}: {iz.xatolar.length} · {t('API xatolari (faqat holat va yo‘l)')}: {iz.api_xatolar.length}</li>
              <li>{t('Skrinshot')}: {rasm ? t('ha') : t('yo‘q')}</li>
            </ul>
          </details>
        </div>
      )}
      <div className="flex items-center gap-2">
        <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-border px-2.5 py-1.5 text-xs hover:bg-surface-3">
          <Paperclip size={14} /> {t('Skrinshot')}
          <input type="file" accept={RASM_TURLARI.join(',')} className="hidden" aria-label={t('Skrinshot')} onChange={(e) => rasmTanla(e.target.files?.[0])} />
        </label>
        {ovozQollanadimi() && (
          <button type="button" onClick={ovozYoq} aria-pressed={yozmoqda} aria-label={t('Ovoz bilan yozish')} className={`rounded-lg border border-border px-2 py-1.5 ${yozmoqda ? 'text-danger' : 'text-text-dim'}`}><Mic size={14} /></button>
        )}
        {rasm && <span className="truncate text-xs text-text-dim">{rasm.name}</span>}
        <button type="button" disabled={band || matn.trim().length < 3 || (kamchilikmi && !rozi)} onClick={() => void yubor()} data-testid="kamchilik-yubor"
          className="fz-btn fz-btn--primary fz-btn--sm ml-auto">
          <Send size={14} /> {band ? t('Yuborilmoqda…') : t('Yuborish')}
        </button>
      </div>
      {javob && (
        <div className="rounded-xl border border-border bg-surface-2 p-3">
          <div className="mb-1 text-[10px] uppercase tracking-wider text-text-mute">{t('Javob')}</div>
          <div className="prose prose-invert prose-sm max-w-none"><ReactMarkdown>{javob}</ReactMarkdown></div>
        </div>
      )}
      {mening.length > 0 && (
        <div data-testid="kamchilik-mening">
          <div className="mb-1 text-[10px] uppercase tracking-wider text-text-mute">{t('Mening kamchiliklarim')}</div>
          <ul className="space-y-1.5">
            {mening.slice(0, 8).map((m) => (
              <li key={m.id} className="rounded-lg border border-border px-2.5 py-1.5 text-xs">
                <div className="flex items-center justify-between gap-2"><span className="truncate">{m.matn}</span><b className="shrink-0">{t(HOLAT_MATNI[m.holat])}</b></div>
                {(m.mukofot_miqdor ?? 0) > 0 && <div className="text-text-dim">{t('Mukofot')}: {m.mukofot_miqdor} {t('token')}</div>}
                {m.izoh && <div className="text-text-dim">{m.izoh}</div>}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
