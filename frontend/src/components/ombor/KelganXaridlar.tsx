/**
 * «Kelgan xaridlar»: qabul qiluvchi oxirgi kirimlarni ko'radi va xatosini qaytaradi. Ro'yxat faqat ochilganda o'qiladi (oxirgi 30 tasi, eskisi qidiruv bilan, narxsiz).
 * Server hali yangilanmagan bo'lsa — sababi aytiladi, sahifaning qolgani ishlaydi.
 */
import { useCallback, useEffect, useState } from 'react';
import { ChevronDown, ChevronRight, RotateCcw } from 'lucide-react';
import { t, raqamFormatla, sanaFormatla } from '../../i18n/til';
import { kelganXaridlarOl, type KelganXarid } from '../../api/t2-xarid-storno';
import { oqishRadMatni, stornoTayyorGaplari } from '../../lib/xarid-storno';
import { nusxaBandi, useKontekstMenyu, type Band } from '../../umumiy/ui/KontekstMenyu';
import { XaridKirimStorno } from './XaridKirimStorno';
import { XaridQidir } from './XaridQidir';
import { XaridZanjir } from './XaridZanjir';

const n = (v: number | null) => (v == null ? '—' : raqamFormatla(v, { maximumFractionDigits: 3 }));

export function KelganXaridlar({ kompaniyaId, boglash, yangilash, onOzgardi }: { kompaniyaId: number; boglash: boolean; yangilash: unknown; onOzgardi: () => void }) {
  const [ochiq, setOchiq] = useState(false);
  const [data, setData] = useState<{ kirimlar: KelganXarid[]; jami: number } | null>(null);
  const [xato, setXato] = useState<string | null>(null);
  const [izla, setIzla] = useState('');
  const [storno, setStorno] = useState<KelganXarid | null>(null);
  const [tamom, setTamom] = useState<string[]>([]);
  const yukla = useCallback(async () => {
    const r = await kelganXaridlarOl(kompaniyaId, null, izla);
    if (r.ok) { setData(r); setXato(null); } else { setData(null); setXato(oqishRadMatni(r)); }
  }, [kompaniyaId, izla]);
  useEffect(() => { if (ochiq) void yukla(); }, [ochiq, yukla, yangilash]);
  return (
    <section className="space-y-2" aria-label={t('Kelgan xaridlar')} data-testid="kelgan-xaridlar">
      <button type="button" className="fz-btn fz-btn--ghost" aria-expanded={ochiq} onClick={() => setOchiq((v) => !v)}>{ochiq ? <ChevronDown /> : <ChevronRight />}{t('Kelgan xaridlar')}</button>
      {tamom.length > 0 && <ul role="status" className="m-0 list-none space-y-1 p-0 text-[13px] text-warn">{tamom.map((b) => <li key={b}>{b}</li>)}</ul>}
      {ochiq && xato && <p className="fz-note fz-note--info m-0">{xato}</p>}
      {ochiq && !xato && !data && <p className="m-0 text-text-dim">{t('Yuklanmoqda…')}</p>}
      {ochiq && data && (izla !== '' || data.jami > data.kirimlar.length) && <XaridQidir onQidir={setIzla} />}
      {ochiq && data && data.kirimlar.length === 0 && <p className="m-0 text-text-dim">{izla ? t('Topilmadi.') : t('Hali kelgan xarid yo‘q.')}</p>}
      {ochiq && data?.kirimlar.map((x) => <KelganKarta key={x.id} x={x} kompaniyaId={kompaniyaId} boglash={boglash} onStorno={() => { setTamom([]); setStorno(x); }} />)}
      {ochiq && data && data.jami > data.kirimlar.length && <p className="m-0 text-[12px] text-text-mute">{t('Oxirgi {n} tasi ko‘rsatildi (jami {j}).', { n: data.kirimlar.length, j: data.jami })}</p>}
      {storno && <XaridKirimStorno kompaniyaId={kompaniyaId} xarid={{ id: storno.id, nomi: storno.nomi, birligi: storno.birligi, miqdor: storno.keldi_miqdor, obyekt: storno.obyekt }}
        onYop={() => setStorno(null)} onTayyor={(r) => { setTamom(stornoTayyorGaplari(r, storno.nomi)); setStorno(null); void yukla(); onOzgardi(); }} />}
    </section>
  );
}

function KelganKarta({ x, kompaniyaId, boglash, onStorno }: { x: KelganXarid; kompaniyaId: number; boglash: boolean; onStorno: () => void }) {
  const { bog, menyu } = useKontekstMenyu();
  const bandlar = (): Band[] => [
    nusxaBandi(t('Nomni nusxalash'), x.nomi), nusxaBandi(t('Yetkazuvchini nusxalash'), x.yetkazuvchi),
    { nom: t('Kirimni bekor qilish'), belgi: <RotateCcw size={16} />, xavfli: true, bos: onStorno },
  ];
  return (<>
    {menyu}
    <div {...bog(bandlar, { nom: x.nomi })} className="fz-card space-y-2 p-3" data-testid="kelgan-karta">
      <div className="flex items-center gap-2">
        <div className="min-w-0 flex-1">
          <div className="font-medium">{x.nomi} <span className="font-normal">{n(x.keldi_miqdor)} {x.birligi}</span></div>
          <div className="text-[12px] text-text-dim">{x.obyekt ?? '—'} · {t('kimdan: {k}', { k: x.yetkazuvchi })}{x.keldi_vaqt ? ' · ' + sanaFormatla(x.keldi_vaqt) : ''}
            {x.miqdor != null && x.keldi_miqdor != null && x.miqdor !== x.keldi_miqdor ? ' · ' + t('hujjatda: {n}', { n: n(x.miqdor) }) : ''}</div>
        </div>
        <button type="button" className="fz-btn text-danger" onClick={onStorno}><RotateCcw />{t('Kirimni bekor qilish')}</button>
      </div>
      <XaridZanjir kompaniyaId={kompaniyaId} zayavkaId={x.zayavka_id} boglash={boglash} />
    </div>
  </>);
}
