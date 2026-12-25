import { useCallback, useEffect, useRef, useState } from 'react';
import { kassaYetmaydiMatni } from '../../lib/buxgalteriya/pul';
import { Undo2 } from 'lucide-react';
import { t } from '../../i18n/til';
import { toast } from '../../umumiy/ui/Toast';
import { tasdiqSora } from '../../umumiy/ui/Tasdiq';
import { sbT2ObyektlarOlKomp, yangiOperationId } from '../../api/supabase';
import { MoneyInput } from '../../umumiy/ui/MoneyInput';
import { buxIshHaqiHolatOl, buxIshHaqiHujjatBekor, buxIshHaqiHujjatYoz, buxIshHaqiTaqsimSaqla, ishHaqiXato, type IshHaqiHolat, type IshHaqiTaqsim, type IshHaqiTur, type IshHaqiXodim } from '../../api/t2-bux-ish-haqi';
import { sonOl } from '../../lib/qarzdorlik/parse';
import { Izoh, Son, XatoQator } from './umumiy';
import { bugun, ddmmyyyy, kirit, td, th, yorliq } from './yordamchi';
import { GuruhliBandlar } from '../../umumiy/ui/GuruhliTbody';
import { nusxaBandi, useKontekstMenyu } from '../../umumiy/ui/KontekstMenyu';

const TUR_NOM: Record<IshHaqiTur, () => string> = {
  tolov: () => t('To‘lov'), avans: () => t('Avans'), zachet: () => t('Avans zachet'), ushlanma: () => t('Ushlab qolish'),
};
const STAVKA_NOM: Record<string, () => string> = {
  ndfl_foiz: () => t('NDFL stavkasi'), inps_foiz: () => t('INPS stavkasi'), ish_beruvchi_foiz: () => t('Ish beruvchi badali'),
};

/** Ish haqi (S11): oy holati (hisoblangan → ushlangan → sof → to‘langan → qoldiq), to‘lov / avans / zachet / ushlab qolish hujjatlari va obyektlarga taqsimlash. Mavjud kadr ma’lumoti va jurnal ustiga (parallel daftar yo‘q). */
export function IshHaqi({ kid, versiya, yozadi, tasdiqlaydi, onOzgardi }: { kid: number; versiya: number; yozadi: boolean; tasdiqlaydi: boolean; onOzgardi: () => void }) {
  const [oy, setOy] = useState(bugun().slice(0, 7));
  const [d, setD] = useState<IshHaqiHolat | null>(null);
  const [xato, setXato] = useState<string | null>(null);
  const [tanlangan, setTanlangan] = useState<IshHaqiXodim | null>(null);
  const [tur, setTur] = useState<IshHaqiTur>('tolov');
  const [sana, setSana] = useState(bugun());
  const [summa, setSumma] = useState('');
  const [hisob, setHisob] = useState('');
  const [izoh, setIzoh] = useState('');
  const [taqsimKadr, setTaqsimKadr] = useState<IshHaqiXodim | null>(null);
  const op = useRef(yangiOperationId());
  const oyBoshi = `${oy}-01`;
  const { bog, menyu } = useKontekstMenyu();
  const yukla = useCallback(async () => {
    const r = await buxIshHaqiHolatOl(kid, oyBoshi);
    if (r.ok) { setD(r.natija); setXato(null); } else setXato(r.error);
  }, [kid, oyBoshi]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { void yukla(); }, [yukla, versiya]);

  const yoz = async () => {
    if (!tanlangan) return;
    const r = await buxIshHaqiHujjatYoz({ kompaniyaId: kid, tur, kadrId: tanlangan.kadr_id, oy: oyBoshi, sana, summa: sonOl(summa) ?? 0, hisob: hisob || null, izoh: izoh || null, operationId: op.current });
    if (!r.ok) { setXato(kassaYetmaydiMatni(r) ?? ishHaqiXato(r)); return; }
    toast(t('{tur} yozildi', { tur: TUR_NOM[tur]() }), 'ok');
    op.current = yangiOperationId(); setSumma(''); setIzoh(''); setTanlangan(null); void yukla(); onOzgardi();
  };
  const bekor = async (id: number) => {
    if (!(await tasdiqSora({ matn: t('Hujjat bekor qilinadi: teskari yozuv (storno) yaratiladi. Davom etasizmi?'), tasdiqMatni: t('Bekor qilish'), xavfli: true }))) return;
    const r = await buxIshHaqiHujjatBekor(kid, id, yangiOperationId());
    if (!r.ok) { setXato(ishHaqiXato(r)); return; }
    toast(t('Hujjat bekor qilindi (storno)'), 'ok'); void yukla(); onOzgardi();
  };
  const ism = (id: number) => d?.xodimlar.find((x) => x.kadr_id === id)?.ism ?? `#${id}`;
  return (
    <div className="space-y-3">
      <XatoQator xato={xato} />
      {menyu}
      <div className="flex flex-wrap items-end gap-2">
        <span className="text-[13px] font-semibold">{t('Ish haqi: to‘lov, avans, zachet, ushlab qolish')}</span>
        <Izoh matn={t('Oylik kadrlar bo‘limida hisoblanadi va tasdiqlanadi; bu yerda uni to‘lash, avansni zachet qilish va ushlab qolish hujjatlari yoziladi. Har hujjat provodka hosil qiladi (6710 ↔ kassa/bank). Hisob kodlarini bosh buxgalter hali tasdiqlamagan.')} />
        <div className="ml-auto"><span className={yorliq}>{t('Oy')}</span><input type="month" aria-label={t('Oy')} className={`${kirit} w-36`} value={oy} onChange={(e) => setOy(e.target.value)} /></div>
      </div>
      {d && d.sozlama.yetishmaydi.length > 0 && (
        <p role="status" className="rounded-md border border-warning/40 bg-warning/10 px-3 py-2 text-[12.5px]">
          {t('Kiritilmagan stavkalar (buxgalter kiritadi, taxmin qilinmaydi)')}: {d.sozlama.yetishmaydi.map((k) => (STAVKA_NOM[k] ? STAVKA_NOM[k]() : k)).join(', ')}. {t('Shu sababli sof ish haqi noma‘lum bo‘lishi mumkin — u 0 deb olinmaydi.')}
        </p>
      )}
      {d && (
        <>
          <p className="text-[12px] text-text-mute">
            {t('Xodimlar')}: {d.jami.xodim} · {t('sof (ma‘lumlari)')}: <Son v={d.jami.sof} qalin /> · {t('to‘lanmagan qoldiq')}: <Son v={d.jami.qoldiq} qalin />
            {d.jami.sof_nomalum > 0 && <> · <span className="text-danger">{t('sofi noma‘lum')}: {d.jami.sof_nomalum}</span></>}
            {d.jami.ortiqcha > 0 && <> · <span className="text-danger">{t('ortiqcha to‘langan')}: {d.jami.ortiqcha}</span></>}
          </p>
          <div className="max-h-[60vh] overflow-auto">
            <table className="w-full min-w-[980px] text-[12.5px]" aria-label={t('Xodimlar ish haqi holati')}>
              <thead className="sticky top-0 z-10 bg-surface"><tr className="text-left text-[11px] uppercase text-text-mute">
                <th className={th}>{t('Xodim')}</th><th className={`${th} text-right`}>{t('Hisoblangan')}</th><th className={`${th} text-right`}>{t('NDFL')}</th><th className={`${th} text-right`}>{t('INPS')}</th>
                <th className={`${th} text-right`}>{t('Sof')}</th><th className={`${th} text-right`}>{t('To‘langan')}</th><th className={`${th} text-right`}>{t('Zachet + ushlanma')}</th>
                <th className={`${th} text-right`}>{t('Qoldiq')}</th><th className={`${th} text-right`}>{t('Avans qoldig‘i')}</th><th className={`${th} text-right`}>{t('Taqsimlanmagan, %')}</th><th className={th} />
              </tr></thead>
              <tbody>
                {d.xodimlar.length === 0 && <tr><td colSpan={11} className="px-2 py-4 text-center text-text-mute">{t('Bu oy uchun oylik ham, hujjat ham yo‘q.')}</td></tr>}
                {d.xodimlar.map((x) => {
                  const yopiqOylik = x.holat !== 'tasdiqlangan';
                  const holatBelgi = x.oylik_id == null ? t('oylik yo‘q') : yopiqOylik ? t('qoralama') : null;
                  return (
                    <tr key={x.kadr_id} {...bog(() => [
                      ...(yozadi ? [{ nom: t('Hujjat'), bos: () => { setTanlangan(x); setTur(yopiqOylik ? 'avans' : 'tolov'); op.current = yangiOperationId(); } }] : []),
                      ...(tasdiqlaydi ? [{ nom: t('Taqsimlash'), bos: () => setTaqsimKadr(x) }] : []),
                      ...(x.ism ? [nusxaBandi(t('Nomni nusxalash'), x.ism)] : []),
                    ], { nom: x.ism ?? `#${x.kadr_id}` })} className="border-t border-border/50">
                      <td className={td}>{x.ism ?? `#${x.kadr_id}`}{holatBelgi && <span className="ml-1 text-text-mute">{`(${holatBelgi})`}</span>}</td>
                      <td className={`${td} text-right`}><Son v={x.hisoblangan} /></td><td className={`${td} text-right`}><Son v={x.ndfl} /></td><td className={`${td} text-right`}><Son v={x.inps} /></td>
                      <td className={`${td} text-right`}><Son v={x.sof} qalin /></td>
                      <td className={`${td} text-right`}><Son v={(x.bank ?? 0) + (x.tolov ?? 0) || null} /></td>
                      <td className={`${td} text-right`}><Son v={(x.zachet ?? 0) + (x.ushlanma ?? 0) || null} /></td>
                      <td className={`${td} text-right ${x.qoldiq != null && x.qoldiq < 0 ? 'text-danger' : ''}`}><Son v={x.qoldiq} qalin /></td>
                      <td className={`${td} text-right`}><Son v={x.avans_qoldiq} /></td>
                      <td className={`${td} text-right`}>{x.taqsimlanmagan}</td>
                      <td className={td}>
                        {yozadi && <button type="button" className="fz-btn" onClick={() => { setTanlangan(x); setTur(yopiqOylik ? 'avans' : 'tolov'); op.current = yangiOperationId(); }}>{t('Hujjat')}</button>}
                        {tasdiqlaydi && <button type="button" className="fz-btn ml-1" onClick={() => setTaqsimKadr(x)}>{t('Taqsimlash')}</button>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {tanlangan && yozadi && (
            <div className="fz-panel grid grid-cols-2 gap-2 sm:grid-cols-6" role="group" aria-label={t('Yangi ish haqi hujjati')}>
              <div className="col-span-2 sm:col-span-6 text-[12.5px] font-semibold">{tanlangan.ism ?? `#${tanlangan.kadr_id}`}</div>
              <div><span className={yorliq}>{t('Tur')}</span>
                <select aria-label={t('Hujjat turi')} className={kirit} value={tur} onChange={(e) => { setTur(e.target.value as IshHaqiTur); op.current = yangiOperationId(); }}>
                  {(['tolov', 'avans', 'zachet', 'ushlanma'] as IshHaqiTur[]).map((k) => <option key={k} value={k}>{TUR_NOM[k]()}</option>)}
                </select></div>
              <div><span className={yorliq}>{t('Sana')}</span><input type="date" aria-label={t('Sana')} className={kirit} value={sana} onChange={(e) => setSana(e.target.value)} /></div>
              <div><span className={yorliq}>{t('Summa')}</span><MoneyInput aria-label={t('Summa')} inputMode="decimal" className=" tabular-nums" value={summa} onValueChange={(v) => { setSumma(v); op.current = yangiOperationId(); }} /></div>
              <div><span className={yorliq}>{t('Pul hisobi')}</span>
                <select aria-label={t('Pul hisobi')} className={kirit} value={hisob} disabled={tur !== 'tolov' && tur !== 'avans'} onChange={(e) => { setHisob(e.target.value); op.current = yangiOperationId(); }}>
                  <option value="">{t('Qoidadagi (bank)')}</option><option value="5010">{t('Kassa (5010)')}</option><option value="5110">{t('Bank (5110)')}</option>
                </select></div>
              <div><span className={yorliq}>{t('Izoh')}</span><input aria-label={t('Izoh')} className={kirit} maxLength={300} value={izoh} onChange={(e) => setIzoh(e.target.value)} /></div>
              <div className="flex items-end gap-1"><button type="button" className="fz-btn" disabled={!sonOl(summa)} onClick={() => void yoz()}>{t('Yozish')}</button><button type="button" className="fz-btn" onClick={() => setTanlangan(null)}>{t('Yopish')}</button></div>
            </div>
          )}
          {taqsimKadr && tasdiqlaydi && <TaqsimEditor kid={kid} x={taqsimKadr} onYopish={() => setTaqsimKadr(null)} onSaqlandi={() => { setTaqsimKadr(null); void yukla(); onOzgardi(); }} onXato={setXato} />}
          <div className="max-h-[40vh] overflow-auto">
            <table className="w-full min-w-[640px] text-[12.5px]" aria-label={t('Ish haqi hujjatlari')}>
              <thead className="sticky top-0 z-10 bg-surface"><tr className="text-left text-[11px] uppercase text-text-mute">
                <th className={th}>{t('Sana')}</th><th className={th}>{t('Xodim')}</th><th className={th}>{t('Tur')}</th><th className={th}>{t('Dt / Kt')}</th><th className={`${th} text-right`}>{t('Summa')}</th><th className={th} /></tr></thead>
              <tbody>
                {d.hujjatlar.length === 0 && <tr><td colSpan={6} className="px-2 py-4 text-center text-text-mute">{t('Bu oy uchun hujjat yo‘q.')}</td></tr>}
                {d.hujjatlar.map((h) => (
                  <tr key={h.id} {...bog(() => [
                    nusxaBandi(t('Nomni nusxalash'), ism(h.kadr_id)),
                    ...(yozadi && h.holat === 'faol' ? [{ nom: t('Hujjatni bekor qilish (storno)'), belgi: <Undo2 size={16} />, xavfli: true, bos: () => void bekor(h.id) }] : []),
                  ], { nom: ism(h.kadr_id) })} className={`border-t border-border/50 ${h.holat === 'bekor' ? 'text-text-mute line-through' : ''}`}>
                    <td className={td}>{ddmmyyyy(h.sana)}</td><td className={td}>{ism(h.kadr_id)}</td><td className={td}>{TUR_NOM[h.tur]()}</td><td className={td}>{h.dt} / {h.kt}</td>
                    <td className={`${td} text-right`}><Son v={h.summa} /></td>
                    <td className={td}>{yozadi && h.holat === 'faol' && <button type="button" className="fz-btn" title={t('Teskari yozuv (storno)')} onClick={() => void bekor(h.id)}><Undo2 size={12} /></button>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}

/** Xodim ish haqini obyektlarga taqsimlash (yig‘indi ≤ 100 %; qolgani kompaniya darajasida, obyektsiz). */
function TaqsimEditor({ kid, x, onYopish, onSaqlandi, onXato }: { kid: number; x: IshHaqiXodim; onYopish: () => void; onSaqlandi: () => void; onXato: (m: string | null) => void }) {
  const [obyektlar, setObyektlar] = useState<Array<{ id: number; nom: string }>>([]);
  const [ulush, setUlush] = useState<Record<number, string>>(() => Object.fromEntries(x.taqsim.map((q) => [q.obyekt_id, String(q.ulush)])));
  const op = useRef(yangiOperationId());
  useEffect(() => {
    let tirik = true;
    void sbT2ObyektlarOlKomp(kid).then((r) => { if (tirik && r.ok) setObyektlar((r.qatorlar ?? []).map((o) => ({ id: o.id, nom: o.nom }))); });
    return () => { tirik = false; };
  }, [kid]);
  const qatorlar: IshHaqiTaqsim[] = Object.entries(ulush).map(([id, v]) => ({ obyekt_id: Number(id), ulush: Number(String(v).replace(',', '.')) })).filter((q) => Number.isFinite(q.ulush) && q.ulush > 0);
  const jami = qatorlar.reduce((a, q) => a + q.ulush, 0);
  const saqla = async () => {
    const r = await buxIshHaqiTaqsimSaqla({ kompaniyaId: kid, kadrId: x.kadr_id, qatorlar, operationId: op.current });
    if (!r.ok) { onXato(ishHaqiXato(r)); return; }
    toast(t('Taqsimlash saqlandi'), 'ok'); onSaqlandi();
  };
  return (
    <div className="fz-panel space-y-2" role="group" aria-label={t('Obyektlarga taqsimlash')}>
      <div className="text-[12.5px] font-semibold">{t('Taqsimlash')}: {x.ism ?? `#${x.kadr_id}`}</div>
      <div className="grid grid-cols-1 gap-1 sm:grid-cols-3">
        <GuruhliBandlar bandlar={obyektlar} obyektId={(o) => o.id} band={(o) => (
          <label key={o.id} className="flex items-center gap-2 text-[12.5px]"><span className="min-w-0 flex-1 truncate" title={o.nom}>{o.nom}</span>
            <input aria-label={`${o.nom}, %`} inputMode="decimal" className={`${kirit} w-20 text-right`} value={ulush[o.id] ?? ''} onChange={(e) => { setUlush({ ...ulush, [o.id]: e.target.value }); op.current = yangiOperationId(); }} />
          </label>
        )} />
      </div>
      <p className={`text-[12px] ${jami > 100 ? 'text-danger' : 'text-text-mute'}`}>{t('Taqsimlangan')}: {jami} % · {t('taqsimlanmagan (kompaniya darajasi)')}: {Math.max(0, 100 - jami)} %</p>
      <div className="flex gap-1"><button type="button" className="fz-btn" disabled={jami > 100} onClick={() => void saqla()}>{t('Saqlash')}</button><button type="button" className="fz-btn" onClick={onYopish}>{t('Yopish')}</button></div>
    </div>
  );
}
