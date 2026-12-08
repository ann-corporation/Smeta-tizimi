/**
 * KompaniyaFaoliyat — kompaniya sozlamalarida «Faoliyat» muharriri (t2_kompaniya_faoliyat_saqla_v1, /api/tomon).
 * Kompaniya nima bilan shug'ullanishi (yo'nalish + hudud) Tomonlar katalogida topilish uchun. Ruxsat bermaydi.
 * «Katalogda ko'rinsin» — mavjud t2_kompaniya.ochiq_profil (rozilik); default yopiq. Shaxsiy ish joyi — «Mening xizmatlarim» profilidagi rozilik.
 */
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Plus, Trash2 } from 'lucide-react';
import { HUDUDLAR, faoliyatOl, faoliyatSaqla, type FaoliyatHolat, type FaoliyatQator } from '../../api/t2-katalog';
import { ochiqProfil, mutaxassisXato } from '../../api/t2-mutaxassis';
import { toast } from '../../umumiy/ui/Toast';
import { t } from '../../i18n/til';

const MAKS = 15;

export function KompaniyaFaoliyat({ kompaniyaId, isDirector }: { kompaniyaId: number; isDirector: boolean }) {
  const [h, setH] = useState<FaoliyatHolat | null>(null);
  const [qatorlar, setQatorlar] = useState<FaoliyatQator[]>([]);
  const [ochiq, setOchiq] = useState(false);
  const [band, setBand] = useState(false);
  const [xato, setXato] = useState('');

  useEffect(() => {
    let tirik = true;
    void faoliyatOl(kompaniyaId).then((r) => {
      if (!tirik) return;
      if (!r.ok) { setXato(r.error); return; }
      setH(r.natija); setQatorlar(r.natija.faoliyat); setOchiq(r.natija.ochiq_profil);
    });
    return () => { tirik = false; };
  }, [kompaniyaId]);

  if (xato) return <p role="alert" className="text-[12px] text-danger">{xato}</p>;
  if (!h) return null;
  if (h.turi === 'shaxsiy') {
    return <section className="fz-card max-w-3xl" aria-label={t('Faoliyat')}><div className="fz-card__body text-[13px]">
      {t('Shaxsiy ish joyi katalogda faqat o‘zingiz «Mening xizmatlarim» profilida ruxsat bersangiz ko‘rinadi.')} <Link className="underline" to="/admin/mutaxassis">{t('Mening xizmatlarim')}</Link>
    </div></section>;
  }
  const variantlar = h.yonalishlar.filter((y) => y.qollanish.includes('tashkilot'));
  const ozgardi = (i: number, p: Partial<FaoliyatQator>) => setQatorlar((q) => q.map((x, j) => (j === i ? { ...x, ...p } : x)));
  const bandlar = new Set(qatorlar.map((q) => q.yonalish));

  const saqla = async () => {
    setBand(true);
    const r = await faoliyatSaqla(kompaniyaId, qatorlar.filter((q) => q.yonalish));
    setBand(false);
    if (!r.ok) { toast(r.error, 'danger'); return; }
    toast(t('Faoliyat saqlandi'), 'ok');
  };
  const ochiqAlmash = async (v: boolean) => {
    const r = await ochiqProfil(kompaniyaId, v);
    if (!r.ok) { toast(mutaxassisXato(r), 'danger'); return; }
    setOchiq(v);
  };

  return (
    <section className="fz-card max-w-3xl" aria-label={t('Faoliyat')}>
      <div className="fz-card__head"><div>
        <h3 className="fz-card__title">{t('Faoliyat (katalog uchun)')}</h3>
        <p className="fz-card__sub">{t('Kompaniya nima bilan shug‘ullanishi — boshqa tomonlar sizni Tomonlar katalogida shu bo‘yicha topadi. Bu ruxsat bermaydi.')}</p>
      </div></div>
      <div className="fz-card__body flex flex-col gap-3">
        <label className="flex items-center gap-2 text-[13px]">
          <input type="checkbox" disabled={!isDirector} checked={ochiq} onChange={(e) => void ochiqAlmash(e.target.checked)} />
          {t('Kompaniyam Tomonlar katalogida ko‘rinsin')}
        </label>
        {qatorlar.map((q, i) => (
          <div key={i} className="grid gap-2 sm:grid-cols-[1fr_1fr_1.5fr_auto]" data-testid="faoliyat-qator">
            <select className="input" disabled={!isDirector} value={q.yonalish} aria-label={t('Faoliyat')} onChange={(e) => ozgardi(i, { yonalish: e.target.value })}>
              <option value="">—</option>
              {variantlar.map((y) => <option key={y.kalit} value={y.kalit} disabled={bandlar.has(y.kalit) && y.kalit !== q.yonalish}>{y.nom}</option>)}
            </select>
            <select className="input" disabled={!isDirector} value={q.hudud ?? ''} aria-label={t('Hudud')} onChange={(e) => ozgardi(i, { hudud: e.target.value || null })}>
              <option value="">{t('Hudud')}</option>
              {HUDUDLAR.map((x) => <option key={x} value={x}>{x}</option>)}
            </select>
            <input className="input" disabled={!isDirector} value={q.izoh ?? ''} maxLength={500} placeholder={t('Izoh')} aria-label={t('Izoh')} onChange={(e) => ozgardi(i, { izoh: e.target.value || null })} />
            {isDirector && <button type="button" className="fz-btn fz-btn--sm" aria-label={t('Olib tashlash')} onClick={() => setQatorlar((x) => x.filter((_, j) => j !== i))}><Trash2 size={13} /></button>}
          </div>
        ))}
        {isDirector && (
          <div className="flex gap-2">
            <button type="button" className="fz-btn fz-btn--sm" disabled={qatorlar.length >= MAKS} onClick={() => setQatorlar((x) => [...x, { yonalish: '', hudud: null, izoh: null }])}><Plus size={13} /> {t('Faoliyat qo‘shish')}</button>
            <button type="button" className="fz-btn fz-btn--sm fz-btn--primary" disabled={band} onClick={() => void saqla()}>{t('Saqlash')}</button>
          </div>
        )}
        {!isDirector && <p className="text-[12px] text-text-dim">{t('Faoliyatni faqat direktor tahrirlaydi.')}</p>}
      </div>
    </section>
  );
}
