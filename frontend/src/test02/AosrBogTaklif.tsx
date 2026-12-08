/**
 * AosrBogTaklif — bog'lanmagan АОСР lar uchun smeta ishi (qator) taklifi: ko'rish -> belgilash -> «Ko'rib chiqish» (dry_run) -> «Tasdiqlash».
 * Hech narsa o'zi bog'lanmaydi: PTO tanlaydi. Mantiq/ball SQL da (t2_aosr_bog_taklif_v1); bu yerda faqat ko'rinish.
 */
import { useCallback, useState } from 'react';
import { Link2 } from 'lucide-react';
import { aosrBogOmmaviy, aosrBogTaklifOl, type BogJuft, type BogTaklif } from '../api/t2-aosr-bog';
import { toast } from '../umumiy/ui/Toast';
import { t } from '../i18n/til';

type Props = { kompaniyaId: number; obyektId: number; onTayyor: () => void };
const kalit = (j: BogJuft) => `${j.aosr_id}:${j.qator_id}`;

export function AosrBogTaklif({ kompaniyaId, obyektId, onTayyor }: Props) {
  const [data, setData] = useState<BogTaklif | null>(null);
  const [tanlangan, setTanlangan] = useState<Map<number, number>>(new Map());   // aosr_id -> qator_id
  const [band, setBand] = useState(false);
  const [korik, setKorik] = useState<string | null>(null);

  const yukla = useCallback(async () => {
    setBand(true); setKorik(null);
    const r = await aosrBogTaklifOl(kompaniyaId, obyektId);
    setBand(false);
    if (!r.ok) { toast(r.error || t('Xato'), 'danger'); return; }
    setData(r);
    // oldindan faqat yuqori ishonchli birinchi taklif belgilanadi; qolganini PTO o'zi tanlaydi
    const m = new Map<number, number>();
    for (const a of r.aktlar ?? []) if (a.taklif[0]?.ishonch === 'yuqori') m.set(a.aosr_id, a.taklif[0].qator_id);
    setTanlangan(m);
  }, [kompaniyaId, obyektId]);

  const juftlar = (): BogJuft[] => [...tanlangan.entries()].map(([aosr_id, qator_id]) => ({ aosr_id, qator_id }));

  const yubor = async (dryRun: boolean) => {
    const j = juftlar();
    if (!j.length || band) return;
    setBand(true);
    const r = await aosrBogOmmaviy(kompaniyaId, obyektId, j, dryRun);
    setBand(false);
    if (!r.ok) { toast(r.error || t('Xato'), 'danger'); return; }
    if (dryRun) {
      setKorik(t('Ko‘rib chiqish: {y} ta bog‘lanadi, {o} ta o‘tkazib yuboriladi — yozilmadi', { y: r.yozildi ?? 0, o: r.otkazildi?.length ?? 0 }));
      return;
    }
    toast(t('✓ {n} ta АОСР smeta ishiga bog‘landi', { n: r.yozildi ?? 0 }), 'ok');
    setKorik(null); onTayyor(); void yukla();
  };

  return (
    <section className="fz-card" aria-label={t('АОСР ni smeta ishiga bog‘lash')} data-testid="aosr-bog-taklif">
      <div className="fz-card__head">
        <div>
          <h2 className="fz-card__title flex items-center gap-1.5"><Link2 size={16} />{t('АОСР ni smeta ishiga bog‘lash')}</h2>
          <p className="fz-card__sub">{data
            ? t('Bog‘lanmagan: {n} ta akt · taklif bor: {b} · ishonchli: {y}', { n: data.boglanmagan_akt ?? 0, b: data.taklif_bor ?? 0, y: data.ishonchli_yuqori ?? 0 })
            : t('Bog‘lanmagan aktlar uchun smeta ishlari taklif qilinadi; tasdiqlashni o‘zingiz qilasiz.')}</p>
        </div>
        <button type="button" className="fz-btn fz-btn--sm" disabled={band} onClick={() => void yukla()}>{data ? t('Yangilash') : t('Takliflarni ko‘rsatish')}</button>
      </div>
      {data && (data.aktlar ?? []).length > 0 && (
        <div className="px-4 pb-3">
          <div className="divide-y divide-border">
            {(data.aktlar ?? []).map((a) => (
              <div key={a.aosr_id} className="py-2 text-[12.5px]">
                <div className="font-medium text-text">№{a.raqam ?? a.aosr_id} · {a.ish_nomi}</div>
                {a.taklif.length === 0 && <div className="text-text-mute">{t('Taklif yo‘q — qo‘lda bog‘lang')}</div>}
                {a.taklif.map((q) => (
                  <label key={q.qator_id} className="flex cursor-pointer items-center gap-2 pl-2">
                    <input type="radio" name={`bog-${a.aosr_id}`} checked={tanlangan.get(a.aosr_id) === q.qator_id}
                      onChange={() => setTanlangan((m) => new Map(m).set(a.aosr_id, q.qator_id))} />
                    <span className="min-w-0 flex-1 truncate" title={q.nom ?? ''}>{q.kod} · {q.nom}</span>
                    <span className="text-[11.5px] text-text-mute">{q.ishonch} · {Math.round(q.ball * 100)}%{q.taklif_hajm != null ? ` · ${q.taklif_hajm} ${q.birlik ?? ''}` : ''}</span>
                  </label>
                ))}
                {tanlangan.has(a.aosr_id) && (
                  <button type="button" className="fz-btn fz-btn--sm pl-2" onClick={() => setTanlangan((m) => { const n = new Map(m); n.delete(a.aosr_id); return n; })}>{t('Belgini olib tashlash')}</button>
                )}
              </div>
            ))}
          </div>
          <div className="mt-3 flex items-center gap-2">
            <button type="button" className="fz-btn fz-btn--sm" disabled={band || tanlangan.size === 0} onClick={() => void yubor(true)}>{t('Ko‘rib chiqish ({n})', { n: tanlangan.size })}</button>
            <button type="button" className="fz-btn fz-btn--sm fz-btn--primary" disabled={band || tanlangan.size === 0 || korik === null} onClick={() => void yubor(false)}>{t('Tasdiqlash')}</button>
            {korik && <span className="text-[12px] text-text-mute">{korik}</span>}
          </div>
        </div>
      )}
    </section>
  );
}
