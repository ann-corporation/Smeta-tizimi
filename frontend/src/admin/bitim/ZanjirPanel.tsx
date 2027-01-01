/**
 * ZanjirPanel.tsx — subpudrat bitimida zanjir ko'rinishi (20270212011300, docs/SUBPUDRAT_ZANJIR.md). FAQAT O'QISH, PULSIZ (bitim sahifasida summa yo'q).
 * Server faqat aktor tomon bo'lgan bog'inlarni beradi: bir qadam yuqori (kim sizga berdi) va bir qadam past (siz kimga berdingiz).
 * Hisob qatori serverdan: yuqoriga qabul − pastdan qabul = farq. Farq HECH QACHON yashirilmaydi; noma'lum bo'lsa «noma'lum» deb yoziladi.
 * Funksiya hali qo'llanmagan bo'lsa (yoki xato) panel umuman chiqmaydi — sahifa bugungidek ishlaydi.
 */
import { useEffect, useState } from 'react';
import { subZanjirOl } from '../../api/t2-sub';
import { farqHolati, hajmMatn, type Zanjir, type ZanjirBogin, type ZanjirTugun } from '../../lib/subpudratchi/zanjir';
import { t } from '../../i18n/til';

const FARQ_IZOH = {
  teng: 'Pastdan qabul qilingan hajm yuqoriga to‘liq o‘tgan',
  yuqori_kop: 'Yuqoriga ko‘proq o‘tgan: o‘z kuchingiz bilan bajarilgan yoki pastdan akt hali kelmagan',
  past_kop: 'Pastdan qabul qilingan, lekin yuqoriga hali topshirilmagan',
  nomalum: 'Farq noma‘lum: yuqori bo‘g‘in yopiq yoki ma‘lumot yo‘q',
} as const;

function BoginQator({ b, yon, birlik }: { b: ZanjirBogin; yon: 'yuqori' | 'past'; birlik: string }) {
  const kim = yon === 'yuqori' ? t('{nom} → siz', { nom: b.beruvchi_nom ?? '—' }) : t('siz → {nom}', { nom: b.oluvchi_nom ?? '—' });
  return (
    <li data-testid={`zanjir-${yon}`} style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-2)' }}>
      <span aria-hidden="true">{yon === 'yuqori' ? '↑' : '↓'}</span>
      <strong>{kim}</strong>
      <span>{t('berilgan {h} {b}', { h: hajmMatn(b.hajm), b: birlik })}</span>
      <span>· {t('qabul {h}', { h: hajmMatn(b.qabul_hajm) })}</span>
      {Number(b.kutilayotgan_hajm) > 0 && <span>· {t('kutilmoqda {h}', { h: hajmMatn(b.kutilayotgan_hajm) })}</span>}
    </li>
  );
}

export function ZanjirTugunKorinish({ n }: { n: ZanjirTugun }) {
  const birlik = n.birlik ?? '';
  const h = n.hisob;
  const fh = farqHolati(h.farq);
  return (
    <div data-testid="zanjir-tugun" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)', borderTop: '1px solid var(--border)', paddingTop: 'var(--space-2)' }}>
      <div><strong>{[n.kod, n.nom].filter(Boolean).join(' ') || '—'}</strong>{birlik && <> ({birlik})</>}</div>
      <ol style={{ listStyle: 'none', padding: 0, margin: 0, display: 'flex', flexDirection: 'column', gap: 'var(--space-1)' }}>
        {n.yuqori && <BoginQator b={n.yuqori} yon="yuqori" birlik={birlik} />}
        {!n.yuqori && n.ildiz && <li data-testid="zanjir-ildiz">{t('Siz — bosh pudratchi (o‘z smetangiz)')}</li>}
        {!n.yuqori && n.yuqori_yopiq && <li data-testid="zanjir-yopiq" style={{ color: 'var(--warn)' }}>{t('Yuqori bo‘g‘in yopiq: ruxsat bekor qilingan yoki zanjir uzilgan')}</li>}
        <li style={{ fontWeight: 700 }}>{n.men_daraja == null ? t('Siz') : t('Siz: {d}-daraja', { d: n.men_daraja })}</li>
        {n.pastki.map((b) => <BoginQator key={b.topshiriq_id} b={b} yon="past" birlik={birlik} />)}
      </ol>
      {h.berilgan != null && (
        <div data-testid="zanjir-ozimda">{t('Sizga berilgan {a} = pastga {b} + o‘zingizda {c}', { a: hajmMatn(h.berilgan), b: hajmMatn(h.pastga), c: hajmMatn(h.ozimda) })}</div>
      )}
      {h.oz_fakt != null && (
        <div data-testid="zanjir-tayyor" style={{ color: Number(h.yuborishga_tayyor) < 0 ? 'var(--warn)' : undefined }}>
          {t('O‘z faktingiz: {h}', { h: hajmMatn(h.oz_fakt) })}
          {h.yuqoriga_kutilmoqda != null && <>{' · '}{t('Yuqorida ko‘rib chiqilmoqda: {h}', { h: hajmMatn(h.yuqoriga_kutilmoqda) })}</>}
          {' · '}<strong>{h.yuqoriga_manba === 'f2'
            ? t('F-2 ga hali kirmagan: {h}', { h: h.yuborishga_tayyor == null ? t('noma‘lum') : hajmMatn(h.yuborishga_tayyor) })
            : t('Yuqoriga yuborishga tayyor: {h}', { h: h.yuborishga_tayyor == null ? t('noma‘lum') : hajmMatn(h.yuborishga_tayyor) })}</strong>
          {Number(h.yuborishga_tayyor) < 0 && <div style={{ fontSize: 12 }}>{t('Yuqoriga bajarilganidan ko‘p hajm o‘tgan: faktni tekshiring.')}</div>}
        </div>
      )}
      <div data-testid="zanjir-farq" data-holat={fh} style={{ color: fh === 'teng' ? 'var(--text-mute)' : 'var(--warn)' }}>
        {h.yuqoriga_manba === 'f2'
          ? t('Tasdiqlangan F-2 da: {a}', { a: hajmMatn(h.yuqoriga_qabul) })
          : t('Yuqoriga qabul: {a}', { a: hajmMatn(h.yuqoriga_qabul) })}
        {' · '}{t('Pastdan qabul: {b}', { b: hajmMatn(h.pastdan_qabul) })}
        {' · '}<strong>{t('Farq: {f}', { f: h.farq == null ? t('noma‘lum') : hajmMatn(h.farq) })}</strong>
        <div style={{ fontSize: 12 }}>{t(FARQ_IZOH[fh])}</div>
      </div>
    </div>
  );
}

export function ZanjirPanel({ kompaniyaId, aloqaId }: { kompaniyaId: number; aloqaId: number }) {
  const [z, setZ] = useState<Zanjir | null>(null);
  useEffect(() => {
    let tirik = true;
    setZ(null);
    void subZanjirOl(kompaniyaId, aloqaId).then((r) => { if (tirik && r.ok) setZ(r.natija); });
    return () => { tirik = false; };
  }, [kompaniyaId, aloqaId]);
  if (!z || z.tugunlar.length === 0) return null;
  return (
    <section className="fz-card" data-testid="zanjir-panel" aria-label={t('Subpudrat zanjiri')}>
      <div className="fz-card__head">
        <h3 className="fz-card__title">{t('Subpudrat zanjiri')}</h3>
        <span>{t('Faqat siz tomon bo‘lgan bog‘inlar: bir qadam yuqori va bir qadam past')}</span>
      </div>
      <div style={{ padding: 'var(--space-3) var(--space-5)', display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}>
        {z.tugunlar.map((n) => <ZanjirTugunKorinish key={`${n.qator_id}-${n.yuqori?.topshiriq_id ?? 0}`} n={n} />)}
      </div>
    </section>
  );
}
