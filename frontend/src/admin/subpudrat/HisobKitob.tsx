/** Imzolangan kelishuv: bitta rasm + bitta jumla, aktlar va to'lov muddatlari. Ikkala tomon bir xil raqamni ko'radi. */
import { useEffect, useState } from 'react';
import { DateText, Money, StatusBadge, sanaMatn, type HolatTusi } from '../../umumiy/ui/tizim';
import { KafolatOgohi } from '../../components/shartnoma-liniya/KafolatOgohi';
import { toast } from '../../umumiy/ui/Toast';
import { t } from '../../i18n/til';
import { muddatSaqla, shartnomaBogla, type HisobKitob as Hk } from './api';
import type { Jarayon } from './jarayonHisob';
import JarayonChizigi, { tolovSababMatni } from './JarayonChizigi';
import { useSubBoshqaradi } from './FaqatBoshqaruv';
import FoizTahrir from './FoizTahrir';
import { xatoMatni } from './matn';
import { subShartnomalar, type ShartnomaTanlov } from './shartnomaTanlov';
import { muddatTaklifi } from './tavsiya';
import { AktUshlanma, ShartlarXulosa } from './UshlanmaAvans';

const holat = (h: string): { matn: string; tus: HolatTusi } => (h === 'qabul' ? { matn: t('Qabul qilingan'), tus: 'done' }
  : h === 'tuzatish' ? { matn: t('Tuzatishga qaytarilgan'), tus: 'late' } : h === 'yuborilgan' ? { matn: t('Ko‘rib chiqilmoqda'), tus: 'progress' } : { matn: t('Qoralama'), tus: 'draft' });

export default function HisobKitob({ kid, qamrovId, hk, jarayon, yangila }: { kid: number; qamrovId: number; hk: Hk; jarayon: Jarayon; yangila: () => void }) {
  const bp = hk.tomon === 'bp';
  const boshqaradi = useSubBoshqaradi();
  const [shartnomalar, setShartnomalar] = useState<ShartnomaTanlov[]>([]);
  const [tanlangan, setTanlangan] = useState('');
  const bogKerak = bp && hk.tolov_sabab === 'SHARTNOMA_YOQ';
  useEffect(() => {
    if (!bogKerak) return;
    let bekor = false;
    void subShartnomalar(kid).then((x) => { if (!bekor) { setShartnomalar(x); if (x.length === 1) setTanlangan(String(x[0].id)); } });
    return () => { bekor = true; };
  }, [kid, bogKerak]);

  async function muddat(subAktId: number, v: string) {
    const r = await muddatSaqla(kid, subAktId, v || null);
    if (!r.ok) { toast(xatoMatni(r), 'danger'); return; }
    toast(t('Saqlandi'), 'ok'); yangila();
  }
  async function bogla() {
    const r = await shartnomaBogla(kid, qamrovId, Number(tanlangan));
    if (!r.ok) { toast(xatoMatni(r), 'danger'); return; }
    toast(t('Saqlandi'), 'ok'); yangila();
  }
  const sabab = tolovSababMatni(hk.tolov_sabab, hk.tomon);

  return (
    <section className="fz-panel flex flex-col gap-2" aria-label={t('Hisob-kitob')} data-testid="hisob-kitob">
      <h3 className="m-0 text-[14px] font-semibold">{t('Hisob-kitob')}</h3>
      <JarayonChizigi j={jarayon} tomon={hk.tomon} />
      {sabab && <p className="m-0 text-[12.5px] text-text-mute">{sabab}</p>}
      <ShartlarXulosa s={hk.shartlar} />
      {bp && hk.shartnoma && hk.shartlar?.retention_foiz !== 0 && <KafolatOgohi kompaniyaId={kid} shartnomaId={hk.shartnoma.id} />}
      <FoizTahrir kid={kid} hk={hk} yangila={yangila} />
      {bogKerak && boshqaradi && shartnomalar.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 text-[13px]">
          <select className="px-2 py-1" aria-label={t('Subpudrat shartnomasi')} value={tanlangan} onChange={(e) => setTanlangan(e.target.value)}>
            <option value="">{t('Shartnomani tanlang')}</option>
            {shartnomalar.map((s) => <option key={s.id} value={s.id}>{s.nom}</option>)}
          </select>
          <button type="button" className="fz-btn fz-btn--sm" disabled={!tanlangan} onClick={() => void bogla()}>{t('Bog‘lash')}</button>
        </div>
      )}
      {hk.aktlar.length === 0 ? <p className="m-0 text-[13px] text-text-mute">{t('Hali akt yuborilmagan.')}</p> : (
        <ul className="m-0 flex list-none flex-col gap-2 p-0 text-[13px]">
          {hk.aktlar.map((a) => {
            const h = holat(a.holat);
            const taklif = bp && boshqaradi && a.holat === 'qabul' && !a.muddat ? muddatTaklifi(hk.aktlar, a) : null;
            return (
              <li key={a.id} className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex flex-wrap items-center gap-2">{t('Akt {oy}', { oy: (a.oy ?? '').slice(0, 7) })}<StatusBadge tone={h.tus}>{h.matn}</StatusBadge><Money value={a.jami_qqs_bilan} className="font-semibold" /></span>
                {a.holat === 'qabul' && (bp && boshqaradi
                  ? <label className="flex items-center gap-2">{t('To‘lov muddati')}<input type="date" key={a.muddat ?? ''} className="px-2 py-1" defaultValue={a.muddat ?? ''} onBlur={(e) => { if (e.target.value !== (a.muddat ?? '')) void muddat(a.id, e.target.value); }} /></label>
                  : <span>{t('To‘lov muddati')}: <DateText value={a.muddat} /></span>)}
                {taklif && <button type="button" className="fz-btn fz-btn--sm" onClick={() => void muddat(a.id, taklif)}>{t('Oldingidek qo‘yish: {d}', { d: sanaMatn(taklif) })}</button>}
                <AktUshlanma a={a} s={hk.shartlar} />
                {a.holat === 'tuzatish' && a.qaror_izoh && <span className="w-full whitespace-pre-line text-danger">{a.qaror_izoh}</span>}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
