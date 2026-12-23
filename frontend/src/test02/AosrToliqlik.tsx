/**
 * «AOSR to'liqligi» — obyektning har aktida nima yetishmaydi (smeta bog'lanishi, sana, imzochilar, fayl) va shu yerning o'zida
 * yopish: bog'lash taklifi (AosrBogTaklif), ommaviy sana (tugash sanasi — taklif), qog'ozda imzolandi, PDF, skan, yuborish.
 * Yangi server funksiyasi YO'Q: mavjud aosr_yoz_v2 (faqat o'zgargan maydon, versiya bilan) va mavjud tugmalar.
 */
import { useState, type ReactNode } from 'react';
import { sbAosrYozV2, type AosrV2 } from '../api/t2-ijro';
import { t } from '../i18n/til';
import { tasdiqSora } from '../umumiy/ui/Tasdiq';
import { toast } from '../umumiy/ui/Toast';
import { bugunToshkent } from '../lib/aosr-sana';
import { aosrKamchiliklari, type AosrKamchilik } from '../lib/hujjat-toliqlik';
import { AosrBogTaklif } from './AosrBogTaklif';
import { qoralamaSababi } from '../lib/aosr-hayot';
import { ImzoChip } from './AosrHayot';

const NOM: Record<AosrKamchilik, () => string> = {
  boglanish: () => t('smetaga bog‘lanmagan'), sana: () => t('sana yo‘q'), imzo: () => t('imzochi yo‘q'), fayl: () => t('fayl yo‘q'),
};
const TARTIB: AosrKamchilik[] = ['boglanish', 'sana', 'imzo', 'fayl'];

type Props = {
  kompaniyaId: number; obyektId: number; aktlar: AosrV2[];
  onOch: (a: AosrV2) => void; onYangila: () => void;
  /** Akt qatorining hujjat amallari (PDF, skan, yuborish) — sahifadagi mavjud tugmalar. */
  amallar: (a: AosrV2) => ReactNode;
};

export function AosrToliqlik({ kompaniyaId, obyektId, aktlar, onOch, onYangila, amallar }: Props) {
  const [ochiq, setOchiq] = useState(false);
  const [filtr, setFiltr] = useState<AosrKamchilik | null>(null);
  const [tanlov, setTanlov] = useState<Set<number>>(new Set());
  const [umumiy, setUmumiy] = useState('');
  const [band, setBand] = useState(false);

  const bekorEmas = aktlar.filter((a) => a.holat !== 'bekor');
  const faol = bekorEmas.filter((a) => !qoralamaSababi(a));
  const qoralama = bekorEmas.length - faol.length;
  const kam = new Map(faol.map((a) => [a.id, aosrKamchiliklari(a)] as const));
  const soni = (k: AosrKamchilik) => faol.filter((a) => kam.get(a.id)!.includes(k)).length;
  const toliq = faol.filter((a) => !kam.get(a.id)!.length).length;
  const royxat = faol.filter((a) => (filtr ? kam.get(a.id)!.includes(filtr) : kam.get(a.id)!.length > 0));
  /* Sana faqat tahrirlanadigan aktga; taklif — ish tugash sanasi, bo'lmasa foydalanuvchi bergan umumiy sana. */
  const sanasiz = faol.filter((a) => !a.sana && (a.holat === 'yangi' || a.holat === 'qogoz'));
  const sanaOl = (a: AosrV2) => a.tugash_sana?.slice(0, 10) || umumiy;
  const tayyor = sanasiz.filter((a) => tanlov.has(a.id) && sanaOl(a));

  const sanaQoy = async () => {
    if (band || !tayyor.length) return;
    setBand(true);
    let ok = 0; let xato = '';
    for (const a of tayyor) {
      const r = await sbAosrYozV2({ kompaniyaId, obyektId, id: a.id, kutilganVersiya: a.versiya, malumot: { sana: sanaOl(a) } });
      if (r.ok) ok++; else xato = r.error || r.sabab || t('Xato');
    }
    setBand(false); setTanlov(new Set());
    toast(t('Saqlandi: {n} ta akt', { n: ok }), ok ? 'ok' : 'warn');
    if (xato) toast(xato, 'danger');
    onYangila();
  };

  const qogozda = async (a: AosrV2) => {
    if (band) return;
    const ha = await tasdiqSora({ sarlavha: t('Qog‘ozda imzolangan'), matn: t('Akt № {r} qog‘ozda imzolangan deb belgilanadi.', { r: a.raqam ?? a.id }), tasdiqMatni: t('Belgilash') });
    if (!ha) return;
    setBand(true);
    const r = await sbAosrYozV2({ kompaniyaId, obyektId, id: a.id, kutilganVersiya: a.versiya, malumot: { holat: 'qogoz' } });
    setBand(false);
    if (!r.ok) { toast(r.error || t('Xato'), 'danger'); return; }
    onYangila();
  };

  if (!bekorEmas.length) return null;
  return (
    <section className="fz-card p-3 text-[13px]" aria-label={t('AOSR to‘liqligi')} data-testid="aosr-toliqlik">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="fz-card__title">{t('AOSR to‘liqligi')}</h2>
        <span data-testid="aosr-toliq-soni">{t('To‘liq: {a} / {j}', { a: toliq, j: faol.length })}</span>
        {qoralama > 0 && <span className="fz-chip fz-chip--warn" data-testid="aosr-toliq-qoralama">{t('+{n} avtomatik qoralama (hisobda yo‘q)', { n: qoralama })}</span>}
        <button type="button" className="fz-btn fz-btn--sm ml-auto" aria-expanded={ochiq} onClick={() => setOchiq(!ochiq)} data-testid="aosr-toliqlik-och">
          {ochiq ? t('Yopish') : t('Nima yetishmaydi')}</button>
      </div>
      {ochiq && (
        <div className="mt-2 flex flex-col gap-2">
          <div className="flex flex-wrap gap-1.5">
            {TARTIB.map((k) => (
              <button key={k} type="button" aria-pressed={filtr === k} className={`fz-btn fz-btn--sm ${filtr === k ? 'fz-btn--primary' : ''}`} onClick={() => setFiltr(filtr === k ? null : k)} data-testid={'aosr-filtr-' + k}>
                {NOM[k]()}: {soni(k)}</button>
            ))}
          </div>
          {soni('boglanish') > 0 && <AosrBogTaklif kompaniyaId={kompaniyaId} obyektId={obyektId} onTayyor={onYangila} />}
          {sanasiz.length > 0 && (
            <div className="fz-note flex-col items-stretch gap-1.5" data-testid="aosr-sana-ommaviy">
              <div className="flex flex-wrap items-center gap-2">
                <label className="inline-flex min-h-8 items-center gap-1.5"><input type="checkbox" className="h-4 w-4" data-testid="aosr-sana-hammasi" checked={sanasiz.every((a) => tanlov.has(a.id))}
                  onChange={(e) => setTanlov(e.target.checked ? new Set(sanasiz.map((a) => a.id)) : new Set())} />{t('Sanasizlarning hammasi ({n})', { n: sanasiz.length })}</label>
                <label className="inline-flex items-center gap-1.5">{t('Tugash sanasi yo‘qlarga')}
                  <input type="date" className="fz-input" max={bugunToshkent()} value={umumiy} onChange={(e) => setUmumiy(e.target.value)} data-testid="aosr-sana-umumiy" /></label>
                <button type="button" className="fz-btn fz-btn--sm fz-btn--primary" disabled={band || !tayyor.length} onClick={() => void sanaQoy()} data-testid="aosr-sana-qoy">
                  {t('Tasdiqlab sana qo‘yish ({n})', { n: tayyor.length })}</button>
              </div>
              <span className="text-[11px] text-text-mute">{t('Akt sanasi taklifi — ish tugash sanasi; u bo‘lmasa o‘zingiz bergan sana.')}</span>
            </div>
          )}
          <p className="text-[11px] text-text-mute">{t('«Tasdiqlangan» holatini faqat buyurtmachi / texnadzor qo‘yadi («Zakazchikka yuborish»). Ular tizimda bo‘lmasa — «Qog‘ozda imzolandi» yoki imzolangan skan.')}</p>
          <ul className="max-h-[60vh] divide-y divide-border overflow-y-auto">
            {royxat.length === 0 && <li className="py-2 text-text-mute">{t('Bu bo‘yicha yetishmayotgan akt yo‘q.')}</li>}
            {royxat.map((a) => (
              <li key={a.id} className="flex flex-col gap-1 py-2 sm:flex-row sm:items-center sm:gap-3">
                <div className="flex min-w-0 flex-1 items-start gap-2">
                  {!a.sana && (a.holat === 'yangi' || a.holat === 'qogoz') && <input type="checkbox" className="mt-0.5 h-4 w-4" aria-label={t('Sana qo‘yish uchun belgilash')} checked={tanlov.has(a.id)}
                    onChange={() => setTanlov((s) => { const n = new Set(s); if (n.has(a.id)) n.delete(a.id); else n.add(a.id); return n; })} />}
                  <div className="min-w-0">
                    <button type="button" className="break-words text-left font-medium underline-offset-2 hover:underline" onClick={() => onOch(a)}>№ {a.raqam ?? '—'} · {a.ish_nomi ?? '—'}</button>
                    <div className="flex flex-wrap gap-1">
                      {kam.get(a.id)!.map((k) => <span key={k} className="fz-chip fz-chip--warn">{NOM[k]()}</span>)}
                      <ImzoChip akt={a} />
                    </div>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-1">
                  {a.holat === 'yangi' && <button type="button" className="fz-btn fz-btn--sm" disabled={band} onClick={() => void qogozda(a)} data-testid={'aosr-qogozda-' + a.id}>{t('Qog‘ozda imzolandi')}</button>}
                  {amallar(a)}
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
