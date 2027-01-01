import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Plus, Undo2 } from 'lucide-react';
import { t } from '../../i18n/til';
import { toast } from '../../umumiy/ui/Toast';
import { tasdiqSora } from '../../umumiy/ui/Tasdiq';
import { kassaYetmaydiMatni, pulSon } from '../../lib/buxgalteriya/pul';
import { yangiOperationId } from '../../api/supabase';
import { buxJurnalOl, buxStorno, buxXato, type BuxHisob, type BuxJurnal } from '../../api/t2-bux-hisob';
import { MANBA_NOM } from '../../lib/buxgalteriya/hisob';
import { HujjatHavola, hujjatManzil } from './HujjatHavola';
import { QoldaForma } from './QoldaForma';
import { Izoh, Son, XatoQator } from './umumiy';
import { M29Banner } from './M29Banner';
import { havolaBandlari, nusxaBandi, useKontekstMenyu } from '../../umumiy/ui/KontekstMenyu';
import { DT_IZOH, KT_IZOH, ddmmyyyy, kirit, td, th, type Davr } from './yordamchi';

const TUR_NOM: Record<string, () => string> = { avto: () => t('Avtomatik'), qolda: () => t('Qo‘lda'), storno: () => t('Storno') };

/** Jurnal: barcha provodkalar (o'zgarmas). Tuzatish — faqat storno yoki yangi provodka. */
export function Jurnal({ kid, kompaniyaNomi = null, davr, versiya, hisoblar, hisob, onHisob, onOzgardi, yozadi }: {
  kid: number; kompaniyaNomi?: string | null; davr: Davr; versiya: number; hisoblar: BuxHisob[]; hisob: string; onHisob: (k: string) => void; onOzgardi: () => void; yozadi: boolean;
}) {
  const [d, setD] = useState<BuxJurnal | null>(null);
  const [xato, setXato] = useState<string | null>(null);
  const [forma, setForma] = useState(false);
  const navigate = useNavigate();
  const { bog, menyu } = useKontekstMenyu();
  const kop = d != null && d.qatorlar.length < d.jami;
  const yukla = useCallback(async () => {
    const r = await buxJurnalOl(kid, { dan: davr.dan, gacha: davr.gacha, hisob: hisob || null, limit: 500 });
    if (r.ok) { setD(r.natija); setXato(null); } else setXato(r.error);
  }, [kid, davr.dan, davr.gacha, hisob]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { void yukla(); }, [yukla, versiya]);

  const [sp] = useSearchParams();
  const belgilangan = Number(sp.get('yozuv')) || null;
  /* Storno qilingan yozuvlar: ularga qaratilgan storno qatori shu ro'yxatda bor. */
  const stornolangan = new Set((d?.qatorlar ?? []).map((x) => x.storno_id).filter((x) => x != null));

  const notogri = (x: BuxJurnal['qatorlar'][number]) => !(x.summa > 0) || !x.dt || !x.kt || x.dt === x.kt;
  const [faqatNotogri, setFaqatNotogri] = useState(false);
  const notogriSoni = (d?.qatorlar ?? []).filter((x) => x.tur !== 'storno' && notogri(x)).length;

  const storno = async (p: BuxJurnal['qatorlar'][number]) => {
    const id = p.id;
    const nom = [ddmmyyyy(p.sana), `Dt ${p.dt} Kt ${p.kt}`, pulSon(p.summa), p.hujjat ?? p.izoh].filter(Boolean).join(' · ');
    if (!(await tasdiqSora({ sarlavha: t('Storno: {hujjat}', { hujjat: nom }), matn: t('Teskari yozuv (storno) yoziladi. Davom etasizmi?'), tasdiqMatni: t('Storno qilish'), bekorMatni: t('Yopish'), xavfli: true }))) return;
    const r = await buxStorno({ kompaniyaId: kid, provodkaId: id, izoh: [p.hujjat, p.izoh].filter(Boolean).join(' · ') || null, operationId: yangiOperationId() });
    if (!r.ok) { setXato(kassaYetmaydiMatni(r) ?? buxXato(r)); return; }
    toast(t('Storno yozildi'), 'ok'); void yukla(); onOzgardi();
  };

  return (
    <div className="space-y-3">
      <XatoQator xato={xato} qayta={() => void yukla()} />
      {menyu}
      <M29Banner kid={kid} davr={davr} versiya={versiya} />
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-[13px] font-semibold">{t('Provodkalar jurnali (журнал проводок)')}</span>
        <select aria-label={t('Hisob bo‘yicha filtr')} className={`${kirit} w-64`} value={hisob} onChange={(e) => onHisob(e.target.value)}>
          <option value="">{t('Hamma hisoblar')}</option>
          {hisoblar.map((h) => <option key={h.kod} value={h.kod}>{h.kod} · {h.nom_uz}</option>)}
        </select>
        {yozadi && <button type="button" className="fz-btn" onClick={() => setForma((x) => !x)}><Plus size={14} /> {t('Qo‘lda provodka')}</button>}
        <span className="text-[11.5px] text-text-mute">{t('Provodka o‘zgartirilmaydi: xato bo‘lsa «Storno» (teskari yozuv) qiling.')}</span>
      </div>
      {forma && <QoldaForma kid={kid} kompaniyaNomi={kompaniyaNomi} davr={davr} hisoblar={hisoblar} onYop={() => setForma(false)} onTayyor={() => { setForma(false); void yukla(); onOzgardi(); }} />}
      {notogriSoni > 0 && <div className="fz-note fz-note--danger flex-wrap" data-testid="notogri-ogoh"><span>{t('{n} ta noto‘g‘ri yozuv belgilangan (summa 0 yoki manfiy, yoki debet va kredit bir xil).', { n: notogriSoni })}</span><button type="button" className="fz-btn" onClick={() => setFaqatNotogri((v) => !v)}>{faqatNotogri ? t('Hamma yozuvlar') : t('Faqat shularni ko‘rsatish')}</button></div>}
      <div className="max-h-[70vh] overflow-auto">
        <table className="w-full min-w-[960px] text-[12.5px]" aria-label={t('Provodkalar jurnali')}>
          <thead className="sticky top-0 z-10 bg-surface"><tr className="text-left text-[11px] uppercase text-text-mute">
            <th className={th}>{t('Sana')}</th><th className={th}>{t('Debet')}<Izoh matn={DT_IZOH()} /></th><th className={th}>{t('Kredit')}<Izoh matn={KT_IZOH()} /></th>
            <th className={`${th} text-right`}>{t('Summa')}</th><th className={th}>{t('Kontragent')}</th><th className={th}>{t('Hujjat')}</th><th className={th}>{t('Turi')}</th><th className={th} />
          </tr></thead>
          <tbody>
            {d && d.qatorlar.length === 0 && <tr><td colSpan={8} className="px-2 py-6 text-center text-text-mute">{t('Provodka yo‘q.')}</td></tr>}
            {!d && <tr><td colSpan={8} className="px-2 py-6 text-center text-text-mute">{t('Yuklanmoqda…')}</td></tr>}
            {(d?.qatorlar ?? []).filter((p) => !faqatNotogri || (p.tur !== 'storno' && notogri(p))).map((p) => (
              <tr key={p.id} {...bog(() => {
                const yol = hujjatManzil(p)?.yol;
                const hujjat = p.hujjat ?? p.izoh;
                return [
                  ...(yol ? [{ nom: t('Hujjatga o‘tish'), bos: () => navigate(yol) }, ...havolaBandlari(yol)] : []),
                  ...(hujjat ? [nusxaBandi(t('Raqamni nusxalash'), hujjat)] : []),
                  ...(p.kontragent ? [nusxaBandi(t('Nomni nusxalash'), p.kontragent)] : []),
                  ...(yozadi && p.tur === 'qolda' && p.manba_tur !== 'hisobdor' && !stornolangan.has(p.id) ? [{ nom: t('Storno'), belgi: <Undo2 size={16} />, xavfli: true, bos: () => void storno(p) }] : []),
                ];
              }, { nom: `${p.dt} / ${p.kt}` })} aria-current={p.id === belgilangan ? 'true' : undefined} className={`border-t border-border/50 ${p.id === belgilangan ? 'bg-accent/10' : p.tur !== 'storno' && notogri(p) ? 'bg-danger/10' : ''} ${stornolangan.has(p.id) ? 'text-text-mute line-through' : ''}`}>
                <td className={td}>{ddmmyyyy(p.sana)}</td><td className={td}>{p.dt}</td><td className={td}>{p.kt}</td>
                <td className={`${td} text-right`}><Son v={p.summa} /></td>
                <td className={td}>{p.kontragent ?? '—'}</td>
                <td className={td}><HujjatHavola p={p} /> <span className="text-[10.5px] text-text-mute">{MANBA_NOM[p.manba_tur] ? t(MANBA_NOM[p.manba_tur]) : p.manba_tur}</span></td>
                <td className={td}>{stornolangan.has(p.id) ? t('Storno qilingan') : TUR_NOM[p.tur]?.() ?? p.tur}</td>
                <td className={td}>{yozadi && p.tur === 'qolda' && p.manba_tur !== 'hisobdor' && !stornolangan.has(p.id) && <button type="button" className="fz-btn" title={t('Teskari yozuv (storno) yozadi')} onClick={() => void storno(p)}><Undo2 size={12} /> {t('Storno')}</button>}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {kop ? <p className="px-2 py-1 text-[11.5px] text-text-mute">{t('Oxirgi {n} ta ko‘rsatildi (jami {jami}). Davrni toraytiring.', { n: d?.qatorlar.length ?? 0, jami: d?.jami ?? 0 })}</p> : null}
      </div>
    </div>
  );
}
