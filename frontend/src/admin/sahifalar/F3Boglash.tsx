/**
 * «F-3 ↔ F-2» — F-2 ga bog'lanmagan sotuv F-3 lar (shartnoma kesimida) va takror F-3 raqamlari.
 * O'qish — mavjud sverka_moslash_v1; yozish — mavjud forma3_f2_bog_v1 (operation_id). Taklif: F-3 bilan bir oydagi F-2 oldindan
 * belgilanadi, foydalanuvchi tasdiqlamaguncha hech narsa yozilmaydi. Summalar faqat ko'rsatiladi.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { t } from '../../i18n/til';
import { pulMatni } from '../../lib/format-yagona';
import { raqamTozala } from '../../lib/raqam-belgi';
import { somga } from '../../lib/nakopitelniy-svod';
import { f3Boglanmaganlar, f3TakrorRaqamlar, type F3Boglanmagan } from '../../lib/hujjat-toliqlik';
import { kalitlardanIdlar } from '../../lib/sverka-1c/f2-moslash';
import { forma3F2Bog, sverkaImportXato, sverkaMoslashOl } from '../../api/t2-sverka-import';
import type { MoslashShartnoma } from '../../lib/sverka-1c/turlar';

export function F3Boglash({ kompaniyaId, obyektNom }: { kompaniyaId: number; obyektNom: (id: number) => string | null }) {
  const [ochiq, setOchiq] = useState(false);
  return (
    <section className="fz-card p-3 text-[13px]" data-testid="f3-boglash">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="fz-card__title">{t('F-3 ↔ F-2 bog‘lanishi')}</h2>
        <span className="text-text-mute">{t('F-2 ga bog‘lanmagan F-3 lar va takror raqamlar.')}</span>
        <Link to="/admin/shartnoma-liniya" className="text-accent hover:underline">{t('Shartnoma fayllari')}</Link>
        <button type="button" className="fz-btn fz-btn--sm ml-auto" aria-expanded={ochiq} onClick={() => setOchiq(!ochiq)} data-testid="f3-boglash-och">
          {ochiq ? t('Yopish') : t('Tekshirish')}</button>
      </div>
      {ochiq && <Tafsil key={kompaniyaId} kompaniyaId={kompaniyaId} obyektNom={obyektNom} />}
    </section>
  );
}

function Tafsil({ kompaniyaId, obyektNom }: { kompaniyaId: number; obyektNom: (id: number) => string | null }) {
  const [sh, setSh] = useState<MoslashShartnoma[] | null>(null);
  const [xato, setXato] = useState('');
  const yukla = useCallback(async () => {
    const r = await sverkaMoslashOl(kompaniyaId);
    if (r.ok) { setSh(r.shartnomalar); setXato(''); } else setXato(r.error);
  }, [kompaniyaId]);
  useEffect(() => { void yukla(); }, [yukla]);

  if (xato) return <p role="alert" className="fz-note fz-note--danger mt-2">{xato} <button type="button" className="fz-btn fz-btn--sm ml-2" onClick={() => void yukla()}>{t('Qayta urinish')}</button></p>;
  if (!sh) return <p className="mt-2 text-text-mute" role="status">{t('Yuklanmoqda…')}</p>;
  const toza = sh.filter((m) => Array.isArray(m.f2) && Array.isArray(m.f3) && Array.isArray(m.f2_reestr));
  const qatorlar = f3Boglanmaganlar(toza);
  const takror = f3TakrorRaqamlar(toza);
  return (
    <div className="mt-2 flex flex-col gap-2">
      {takror.length > 0 && (
        <div className="fz-note fz-note--warn" role="alert" data-testid="f3-takror"><div>
          <b>{t('Takror F-3 raqamlari')}</b>
          {takror.map((x) => <div key={x.shartnomaRaqam + '|' + x.raqam}>{t('Shartnoma')} № {raqamTozala(x.shartnomaRaqam)}: F-3 № {x.raqam} — {t('{n} marta', { n: x.soni })}</div>)}
          <Link to="/admin/nakopitelniy" className="underline">{t('Raqamni Nakopitelniy sahifasida tuzating')}</Link>
        </div></div>
      )}
      {qatorlar.length === 0 ? <p className="text-text-mute" data-testid="f3-bosh">{t('Bog‘lanmagan F-3 yo‘q.')}</p>
        : <>
          <p className="text-text-mute">{t('Bog‘lanmagan F-3: {n}', { n: qatorlar.length })}</p>
          <ul className="max-h-[60vh] divide-y divide-border overflow-y-auto">
            {qatorlar.map((q) => <F3Qator key={q.f3.id} q={q} kompaniyaId={kompaniyaId} obyektNom={obyektNom} yangila={yukla} />)}
          </ul>
        </>}
    </div>
  );
}

function F3Qator({ q, kompaniyaId, obyektNom, yangila }: { q: F3Boglanmagan; kompaniyaId: number; obyektNom: (id: number) => string | null; yangila: () => Promise<void> }) {
  const [tanlov, setTanlov] = useState<Set<string>>(() => new Set(q.taklif));
  const [band, setBand] = useState(false);
  const [xato, setXato] = useState('');
  const operatsiya = useRef<{ kalit: string; id: string } | null>(null);
  const bogla = async () => {
    if (band || !tanlov.size) return;
    setBand(true); setXato('');
    const kalitlar = [...tanlov].sort();
    if (operatsiya.current?.kalit !== kalitlar.join()) operatsiya.current = { kalit: kalitlar.join(), id: crypto.randomUUID() };
    const { aktIds, reestrIds } = kalitlardanIdlar(kalitlar);
    const r = await forma3F2Bog({ kompaniyaId, forma3Id: q.f3.id, aktIds, reestrIds, operationId: operatsiya.current.id });
    setBand(false);
    if (!r?.ok) { setXato(t(sverkaImportXato(r?.code ?? r?.error))); return; }
    await yangila();
  };
  return (
    <li className="py-2" data-testid={'f3-qator-' + q.f3.id}>
      <div className="flex flex-wrap items-center gap-x-2">
        <b>F-3 № {q.f3.raqam ?? '—'}</b><span>{q.f3.sotuv_sana.slice(0, 10)}</span>
        <span className="tabular-nums">{pulMatni(q.f3.sotuv_summa)}</span><span className="text-text-mute">{t('Shartnoma')} № {raqamTozala(q.shartnomaRaqam)}</span>
      </div>
      {q.nomzodlar.length === 0 ? <p className="text-text-mute">{t('Bu oygacha bo‘sh turgan tasdiqlangan F-2 yo‘q.')}</p> : <>
        <div className="mt-1 flex flex-col gap-1 pl-1">
          {q.nomzodlar.map((b) => (
            <label key={b.kalit} className="flex min-h-7 items-center gap-2">
              <input type="checkbox" className="h-4 w-4" checked={tanlov.has(b.kalit)}
                onChange={() => setTanlov((s) => { const n = new Set(s); if (n.has(b.kalit)) n.delete(b.kalit); else n.add(b.kalit); return n; })} />
              <span className="min-w-0 flex-1 break-words">F-2 № {b.raqam ?? '—'} · {b.oy} · {(b.obyektId != null ? obyektNom(b.obyektId) : b.izoh) ?? '—'}</span>
              <span className="tabular-nums text-text-mute">{b.asosiy == null ? t('noma’lum') : pulMatni(somga(b.asosiy))}</span>
              {q.taklif.includes(b.kalit) && <span className="fz-chip fz-chip--accent">{t('taklif')}</span>}
            </label>
          ))}
        </div>
        <button type="button" className="fz-btn fz-btn--sm mt-1" disabled={band || !tanlov.size} onClick={() => void bogla()} data-testid={'f3-bogla-' + q.f3.id}>
          {band ? t('Bajarilmoqda…') : t('Tasdiqlab bog‘lash ({n})', { n: tanlov.size })}</button>
      </>}
      {xato && <p role="alert" className="text-danger">{xato}</p>}
    </li>
  );
}
