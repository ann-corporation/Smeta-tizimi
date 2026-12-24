import { useCallback, useEffect, useState } from 'react';
import { boshqaruvOqi, boshqaruvYoz } from '../../../api/t2-boshqaruv';
import { yangiOperationId } from '../../../api/supabase';
import type { KamchilikNavbatQator, KamchilikSozlamaQator } from '../../../api/t2-kamchilik';
import { matnSora } from '../../../umumiy/ui/Tasdiq';
import { toast } from '../../../umumiy/ui/Toast';
import { t } from '../../../i18n/til';

const HOLATLAR = ['yangi', 'korildi', 'tasdiqlandi', 'takror', 'rad', 'tuzatildi'] as const;
const OGIRLIKLAR = ['past', 'orta', 'yuqori', 'kritik'] as const;
const HOLAT_NOMI: Record<string, string> = { yangi: 'Yangi', korildi: 'Ko‘rildi', tasdiqlandi: 'Tasdiqlandi', takror: 'Takror', rad: 'Rad', tuzatildi: 'Tuzatildi' };
const SOZLAMA_NOMI: Record<string, string> = { kunlik_limit: 'Kunlik mukofot limiti (token/foydalanuvchi)', soatlik_yuborish: 'Soatiga yuborish limiti', kunlik_yuborish: 'Kuniga yuborish limiti' };
type Soni = Record<string, number>;
type Royxat = { qatorlar: KamchilikNavbatQator[]; soni: Soni };

/** Superadmin navbati: filtr, holat o'tishlari (yangi → ko'rildi → tasdiqlandi/takror/rad → tuzatildi), dasturchiga JSON paket, mukofot sozlamasi. */
export function KamchilikNavbat() {
  const [holat, setHolat] = useState(''); const [ogirlik, setOgirlik] = useState(''); const [modul, setModul] = useState('');
  const [d, setD] = useState<Royxat | null>(null); const [sozlama, setSozlama] = useState<KamchilikSozlamaQator[]>([]);
  const [paketJson, setPaketJson] = useState<{ id: number; json: string } | null>(null);
  const [xato, setXato] = useState<string | null>(null); const [ochiq, setOchiq] = useState<number | null>(null);

  const yukla = useCallback(async () => {
    const r = await boshqaruvOqi<Royxat>('kamchilik', { holat, ogirlik, modul: modul.trim().toLowerCase() });
    // Chegarada tekshiruv: javob shakli kutilgandek bo'lmasa sahifa yiqilmaydi, xato ko'rsatiladi.
    if (r.ok && r.natija && Array.isArray(r.natija.qatorlar)) { setD({ qatorlar: r.natija.qatorlar, soni: r.natija.soni ?? {} }); setXato(null); }
    else setXato(r.ok ? t('Noto‘g‘ri javob') : r.error);
    const s = await boshqaruvOqi<KamchilikSozlamaQator[]>('kamchilik_sozlama');
    if (s.ok && Array.isArray(s.natija)) setSozlama(s.natija);
  }, [holat, ogirlik, modul]);
  useEffect(() => { void yukla(); }, [yukla]);

  const holatYoz = async (q: KamchilikNavbatQator, yangi: string) => {
    let izoh: string | undefined; let mukofot: number | undefined;
    if (yangi === 'rad' || yangi === 'takror') { const s = await matnSora({ matn: t('Foydalanuvchiga ko‘rinadigan sabab'), yorliq: t('Sabab'), majburiy: true, tasdiqMatni: t('Saqlash') }); if (!s?.trim()) return; izoh = s.trim(); }
    if (yangi === 'tasdiqlandi') {
      const s = await matnSora({ matn: t('Mukofot (token). AI taklifi:') + ' ' + (q.ai_mukofot ?? 0) + '. ' + t('Bo‘sh qoldirsangiz — AI taklifi; kunlik limit avtomatik qo‘llanadi.'), yorliq: t('Mukofot'), majburiy: false, tasdiqMatni: t('Tasdiqlash') });
      if (s === null) return; if (s.trim() && Number.isFinite(Number(s))) mukofot = Number(s);
    }
    const r = await boshqaruvYoz('kamchilik_holat', { id: q.id, holat: yangi, izoh, mukofot, takror_id: yangi === 'takror' ? q.takror_id : undefined, operation_id: yangiOperationId() });
    toast(r.xabar, r.ok ? 'ok' : 'danger'); if (r.ok) void yukla();
  };

  const paket = async (q: KamchilikNavbatQator) => {
    const r = await boshqaruvOqi<unknown>('kamchilik_paket', { id: q.id });
    if (!r.ok) { toast(r.error, 'danger'); return; }
    const json = JSON.stringify(r.natija, null, 2);
    setPaketJson({ id: q.id, json });
    try { await navigator.clipboard.writeText(json); toast(t('Vazifa paketi nusxalandi (JSON)'), 'ok'); } catch { /* ruxsat yo'q — matn maydonidan nusxalang */ }
  };

  const sozlamaYoz = async (s: KamchilikSozlamaQator) => {
    const v = await matnSora({ matn: `${t(SOZLAMA_NOMI[s.kalit] ?? s.izoh)}`, yorliq: t('Qiymat'), boshlangich: String(s.qiymat), majburiy: true, tasdiqMatni: t('Saqlash') });
    if (!v?.trim() || !Number.isFinite(Number(v))) return;
    const r = await boshqaruvYoz('kamchilik_sozlama_saqla', { kalit: s.kalit, qiymat: Number(v), operation_id: yangiOperationId() });
    toast(r.xabar, r.ok ? 'ok' : 'danger'); if (r.ok) void yukla();
  };

  const tugma = 'fz-btn fz-btn--sm fz-btn--ghost';
  return (
    <div className="space-y-4" data-testid="kamchilik-navbat">
      <div className="flex flex-wrap items-center gap-2">
        <select value={holat} onChange={(e) => setHolat(e.target.value)} aria-label={t('Holat')} className="rounded-lg border border-border bg-surface px-2 py-1 text-sm">
          <option value="">{t('Barcha holatlar')}</option>
          {HOLATLAR.map((h) => <option key={h} value={h}>{t(HOLAT_NOMI[h])}{d?.soni[h] ? ` (${d.soni[h]})` : ''}</option>)}
        </select>
        <select value={ogirlik} onChange={(e) => setOgirlik(e.target.value)} aria-label={t('Og‘irlik')} className="rounded-lg border border-border bg-surface px-2 py-1 text-sm">
          <option value="">{t('Barcha og‘irliklar')}</option>
          {OGIRLIKLAR.map((o) => <option key={o} value={o}>{o}</option>)}
        </select>
        <input value={modul} onChange={(e) => setModul(e.target.value)} placeholder={t('Modul (f2, ombor…)')} aria-label={t('Modul')} className="w-40 rounded-lg border border-border bg-surface px-2 py-1 text-sm" />
      </div>
      {xato && <p className="text-sm text-danger">{xato}</p>}
      {d && d.qatorlar.length === 0 && <p className="text-sm text-text-dim">{t('Kamchiliklar yo‘q')}</p>}
      <ul className="space-y-2">
        {d?.qatorlar.map((q) => (
          <li key={q.id} className="rounded-xl border border-border p-3 text-sm" data-testid={`kamchilik-${q.id}`}>
            <button type="button" className="flex w-full items-start justify-between gap-2 text-left" onClick={() => setOchiq(ochiq === q.id ? null : q.id)} aria-expanded={ochiq === q.id}>
              <span className="min-w-0"><b>#{q.id}</b> · {q.modul ?? '—'} · {q.tur ?? '—'} · <b>{q.ogirlik ?? '—'}</b>{q.takror_id ? ` · ${t('takror')} #${q.takror_id}` : ''}<br /><span className="text-text-dim">{q.matn.slice(0, 160)}</span></span>
              <span className="shrink-0 font-semibold">{t(HOLAT_NOMI[q.holat])}</span>
            </button>
            {ochiq === q.id && (
              <div className="mt-2 space-y-1.5 text-xs text-text-dim">
                <p className="whitespace-pre-wrap text-text">{q.matn}</p>
                <p>{t('Sahifa')}: {q.sahifa ?? '—'} · {t('Rol')}: {q.rol ?? '—'} · {t('Versiya')}: {q.versiya ?? '—'} · {t('Xatolar')}: {q.xato_soni}/{q.api_xato_soni}</p>
                {q.qadamlar && <p className="whitespace-pre-wrap">{q.qadamlar}</p>}
                {q.ai_javob && <p>{t('AI javob qoralamasi')}: {q.ai_javob}</p>}
                <p>{t('AI mukofot taklifi')}: {q.ai_mukofot ?? '—'} · {t('Berilgan')}: {q.mukofot_miqdor ?? '—'}</p>
              </div>
            )}
            {paketJson?.id === q.id && <textarea readOnly rows={8} value={paketJson.json} aria-label={t('Vazifa paketi (JSON)')} className="mt-2 w-full rounded-lg border border-border bg-surface p-2 font-mono text-[11px]" onFocus={(e) => e.currentTarget.select()} />}
            <div className="mt-2 flex flex-wrap gap-1.5">
              {q.holat === 'yangi' && <button type="button" className={tugma} onClick={() => void holatYoz(q, 'korildi')}>{t('Ko‘rildi')}</button>}
              {(q.holat === 'yangi' || q.holat === 'korildi') && <>
                <button type="button" className="fz-btn fz-btn--sm fz-btn--primary" onClick={() => void holatYoz(q, 'tasdiqlandi')}>{t('Tasdiqlash + mukofot')}</button>
                {q.takror_id && <button type="button" className={tugma} onClick={() => void holatYoz(q, 'takror')}>{t('Takror')}</button>}
                <button data-sorovli="" type="button" className={tugma} onClick={() => void holatYoz(q, 'rad')}>{t('Rad')}</button>
              </>}
              {q.holat === 'tasdiqlandi' && <button type="button" className="fz-btn fz-btn--sm fz-btn--primary" onClick={() => void holatYoz(q, 'tuzatildi')}>{t('Tuzatildi (foydalanuvchiga xabar)')}</button>}
              <button type="button" className={tugma} onClick={() => void paket(q)}>{t('Dasturchiga yuborish (JSON)')}</button>
            </div>
          </li>
        ))}
      </ul>
      <div className="rounded-xl border border-border p-3" data-testid="kamchilik-sozlama">
        <h4 className="mb-2 text-sm font-semibold">{t('Mukofot sozlamasi (token)')}</h4>
        <ul className="space-y-1 text-sm">
          {sozlama.map((s) => (
            <li key={s.kalit} className="flex items-center justify-between gap-2">
              <span>{t(SOZLAMA_NOMI[s.kalit] ?? s.izoh)}{s.placeholder && <em className="ml-1 text-warn">({t('placeholder — belgilang')})</em>}</span>
              <button type="button" className={tugma} onClick={() => void sozlamaYoz(s)}>{s.qiymat}</button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
