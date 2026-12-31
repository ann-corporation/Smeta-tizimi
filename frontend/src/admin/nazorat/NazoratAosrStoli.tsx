/**
 * NazoratAosrStoli.tsx — /admin/nazorat/aosr. Texnadzor stoli: menga kelgan АОСР lar (qaror kutayotgan / ochiq remarkli / tuzatishda).
 * Yangi ilova emas: ro'yxat shu yerda, hujjat va qaror — mavjud TaqdimlarInbox hujjat ko'rinishi (Tafsilot) qayta ishlatiladi.
 * Buyurtmachi tayinlagan texnadzor (vakil): akt aloqasi pudratchi ↔ buyurtmachi (meniki emas), «X nomidan» deb ko'rsatiladi.
 * Davlat inspeksiyasi yoki faqat ko'rish vakolati: qaror tugmasiz ko'rinish — akt, dalillar va predpisaniya berish.
 */
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { KompaniyaKerak } from '../../umumiy/kontekst/KompaniyaKerak';
import { useKompaniya } from '../../umumiy/kontekst/KompaniyaKontekst';
import { Sahifa } from '../../umumiy/ui/Sahifa';
import { aosrStolOl, type AosrStol, type AosrStolFiltr } from '../../api/t2-nazorat';
import { aloqalarOl, nazoratTayinlarOl, taqdimTafsilotOl, type Aloqa, type NazoratTayinlar, type TaqdimTafsilot } from '../../api/t2-tomon';
import { t } from '../../i18n/til';
import { AosrLabPaneli } from '../zakazchik/AosrLabPaneli';
import { AosrRemarklar } from '../zakazchik/AosrRemarklar';
import { AosrTaqdimKorinish } from '../zakazchik/AosrTaqdimKorinish';
import { YuklashXatosi } from '../zakazchik/YuklashXatosi';
import { AosrDalillari } from './KorikPanellari';
import { aktgaQarorMumkin } from './nazorat-rol';
import { Bolim, HolatBelgi } from '../zakazchik/tomon-ui';
import { Tafsilot } from '../zakazchik/TaqdimlarInbox';
import { sana } from '../zakazchik/tomon-yordam';

const FILTRLAR: Array<[AosrStolFiltr, string]> = [['kutayotgan', 'Qaror kutayotgan'], ['remarkli', 'Ochiq remarkli'], ['hammasi', 'Tuzatishda va kutayotgan'], ['lab', 'Sinov to‘sib turgan']];

type Akt = AosrStol['qatorlar'][number];

/** Qaror chiqarmaydigan tekshiruvchi uchun akt: mazmuni va dalillari, yozish faqat predpisaniya orqali. */
function AktKorish({ kompaniyaId, akt, aloqaId, yangila }: { kompaniyaId: number; akt: Akt; aloqaId: number; yangila: () => void }) {
  const [d, setD] = useState<TaqdimTafsilot | null>(null);
  const [xato, setXato] = useState('');
  const [urinish, setUrinish] = useState(0);
  useEffect(() => {
    let bekor = false;
    setD(null); setXato('');
    void taqdimTafsilotOl(kompaniyaId, akt.taqdim_id).then((r) => { if (bekor) return; if (r.ok) setD(r.natija); else setXato(r.error); });
    return () => { bekor = true; };
  }, [kompaniyaId, akt.taqdim_id, urinish]);
  if (xato) return <YuklashXatosi xato={xato} qayta={() => setUrinish((n) => n + 1)} />;
  if (!d) return <div className="skel h-40 rounded-xl" aria-label={t('Yuklanmoqda…')} />;
  return (
    <div className="space-y-3" data-testid="akt-korish">
      <h3 className="fz-doc__title">{d.taqdim.nom} <HolatBelgi holat={d.taqdim.holat} turi="taqdim" /></h3>
      <p className="fz-note">{t('Siz bu aktni ko‘rasiz, lekin qabul qilmaysiz yoki rad etmaysiz: bu buyurtmachi va texnik nazorat qarori. Kamchilik bo‘lsa predpisaniya bering.')}</p>
      {d.butunlik_ok === false && <p role="alert" className="fz-note fz-note--danger">{t('DIQQAT: yuborilgandan keyin hujjat qatorlari o‘zgargan (butunlik xeshi mos kelmaydi). Qaror chiqarishdan oldin yuboruvchidan aniqlang.')}</p>}
      <AosrTaqdimKorinish snapshot={d.taqdim.snapshot} />
      <AosrDalillari kompaniyaId={kompaniyaId} taqdimId={akt.taqdim_id} />
      <AosrLabPaneli kompaniyaId={kompaniyaId} aosrId={akt.aosr_id} />
      {/* Akt bevosita menga yuborilgan bo'lsa remark shu aktga bog'lanadi; vakilda esa faqat ko'rish vakolati. */}
      {akt.aloqa_id === aloqaId && <AosrRemarklar kompaniyaId={kompaniyaId} aosrId={akt.aosr_id} taqdimId={akt.taqdim_id} taqdimHolat={d.taqdim.holat} kelgan yangila={yangila} />}
      {akt.obyekt_id != null && <Link className="fz-btn fz-btn--sm fz-btn--primary" to={`/admin/murojaatlar?yangi=predpisaniya&aloqa=${aloqaId}&obyekt=${akt.obyekt_id}`}>{t('Predpisaniya berish')}</Link>}
    </div>
  );
}

export default function NazoratAosrStoli() {
  const { joriy } = useKompaniya();
  const kompaniyaId = joriy?.id ?? null;
  const [filtr, setFiltr] = useState<AosrStolFiltr>('kutayotgan');
  const [d, setD] = useState<AosrStol | null>(null);
  const [tanlangan, setTanlangan] = useState<number | null>(null);
  const [xato, setXato] = useState('');
  /** Rolim va vakolatlarim; null — hali kelmagan (akt ochilsa qaror tugmalari shungacha chizilmaydi). O'qib bo'lmasa bo'sh: server hal qiladi. */
  const [rol, setRol] = useState<{ aloqalar: Aloqa[]; olgan: NazoratTayinlar['olgan'] } | null>(null);
  useEffect(() => {
    setRol(null);
    if (!kompaniyaId) return;
    let bekor = false;
    void Promise.all([aloqalarOl(kompaniyaId), nazoratTayinlarOl(kompaniyaId)]).then(([a, n]) => { if (!bekor) setRol({ aloqalar: a.ok ? a.natija : [], olgan: n.ok ? n.natija.olgan : [] }); });
    return () => { bekor = true; };
  }, [kompaniyaId]);
  const yukla = useCallback(async () => {
    if (!kompaniyaId) return;
    const r = await aosrStolOl(kompaniyaId, { filtr });
    if (!r.ok) { setXato(r.error); return; }
    setXato(''); setD(r.natija);
  }, [kompaniyaId, filtr]);
  useEffect(() => { setD(null); void yukla(); }, [yukla]);
  if (!kompaniyaId) return <KompaniyaKerak nima="Texnadzor stoli" />;
  const akt = d?.qatorlar.find((x) => x.taqdim_id === tanlangan) ?? null;
  /** Akt aloqasi meniki bo'lmasa — buyurtmachiga yuborilgan, men uning nomidan ko'ryapman. */
  const vakolat = (x: Akt) => (rol && !rol.aloqalar.some((a) => a.id === x.aloqa_id) ? rol.olgan.find((v) => v.obyekt_id === x.obyekt_id) ?? null : null);
  /** Predpisaniya menga tegishli aloqa orqali beriladi: vakilda bu buyurtmachi bilan aloqa (akt aloqasi emas). */
  const menAloqam = (x: Akt): number => { const v = vakolat(x); return (v && rol?.aloqalar.find((a) => a.holat === 'faol' && a.qarshi_kompaniya_id === v.nomidan_kompaniya_id)?.id) || x.aloqa_id; };
  const qarorsizAkt = akt && rol && !aktgaQarorMumkin(akt, rol.aloqalar, rol.olgan) ? akt : null;
  return (
    <Sahifa sarlavha="Texnadzor stoli: АОСР" tavsif="Sizga yuborilgan АОСР lar: qaror kutayotganlar, ochiq remarklar va tuzatishga qaytarilganlar">
      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-2" role="group" aria-label={t('Filtr')}>
          {FILTRLAR.map(([k, nom]) => <button key={k} type="button" aria-pressed={filtr === k} onClick={() => { setFiltr(k); setTanlangan(null); }} className={`fz-btn fz-btn--sm ${filtr === k ? 'fz-btn--primary' : ''}`}>{t(nom)}</button>)}
          {d?.jami && <span className="fz-chip fz-chip--warn" data-testid="stol-jami">{t('Kutayotgan')}: {d.jami.kutayotgan} · {t('Ochiq remark')}: {d.jami.ochiq_remark} · {t('Sinov to‘sig‘i')}: {d.jami.lab_muammo ?? '—'}</span>}
        </div>
        {xato && <div role="alert" className="fz-note fz-note--danger">{xato}</div>}
        <div className="grid gap-3 lg:grid-cols-[minmax(320px,1fr)_minmax(0,2fr)]">
          <Bolim sarlavha="Ro‘yxat">
            {!d ? <div className="skel h-24 rounded-xl" aria-label={t('Yuklanmoqda…')} /> : d.qatorlar.length === 0 ? <p className="text-[13px] text-text-mute">{t('Akt yo‘q')}</p> : (
              <ul className="fz-list max-h-[70vh] overflow-auto p-0">{d.qatorlar.map((x) => (
                <li key={x.taqdim_id}><button type="button" onClick={() => setTanlangan(x.taqdim_id)} aria-current={tanlangan === x.taqdim_id} className="fz-list__q">
                  <span className="min-w-0"><span className="fz-list__nom block truncate">{x.nom}</span>
                    <span className="fz-list__sub">{x.obyekt_nom ?? '—'} · {sana(x.taqdim_vaqti)}{x.qayta ? ` · ${t('qayta yuborilgan')}` : ''}{vakolat(x) ? ` · ${t('{nom} nomidan', { nom: vakolat(x)!.nomidan_nom })}` : ''}</span></span>
                  <span className="flex flex-col items-end gap-1"><HolatBelgi holat={x.holat} turi="taqdim" />
                    {((x.lab_nomos ?? 0) + (x.lab_kutilmoqda ?? 0)) > 0 && <span className="fz-chip fz-chip--warn" data-testid="lab-chip">{t('Sinov')}: {x.lab_nomos ?? 0}/{x.lab_kutilmoqda ?? 0}</span>}
                    {(x.ochiq_remark > 0 || x.tekshirishda > 0) && <span className="fz-chip fz-chip--warn">{t('Remark')}: {x.ochiq_remark}/{x.tekshirishda}</span>}</span></button></li>))}</ul>)}
          </Bolim>
          <Bolim sarlavha="Hujjat">
            {tanlangan == null && <p className="text-sm text-text-dim">{t('Ro‘yxatdan aktni tanlang')}</p>}
            {tanlangan != null && !rol && <div className="skel h-40 rounded-xl" aria-label={t('Yuklanmoqda…')} />}
            {qarorsizAkt && <AktKorish kompaniyaId={kompaniyaId} akt={qarorsizAkt} aloqaId={menAloqam(qarorsizAkt)} yangila={() => void yukla()} />}
            {tanlangan != null && rol && !qarorsizAkt && <Tafsilot kompaniyaId={kompaniyaId} id={tanlangan} yangila={() => void yukla()} />}
          </Bolim>
        </div>
      </div>
    </Sahifa>
  );
}
