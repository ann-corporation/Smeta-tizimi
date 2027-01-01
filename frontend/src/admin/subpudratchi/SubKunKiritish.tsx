/**
 * Subpudratchi: kunlik bajarilgan hajm (telefon uchun sodda ekran). Bitta katta karta = bitta topshirilgan ish;
 * hajm + sana -> «Yuborish». Bosh pudratchi PTO'si har bir yozuvni qabul/rad qiladi; qabul qilinganlar aktga tushadi
 * (akt va fakt mavjud oqim: «Menga taklif qilingan ishlar»). Pul hisoblanmaydi.
 * Kelishuvdan ochilgan (ko'zgu obyektli) ishlar bu yerda YOZILMAYDI: ular uchun mavjud «Bugun» ekrani (/admin/maydon) ochiladi — fakt bitta joyda.
 */
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, RefreshCw } from 'lucide-react';
import { KompaniyaKerak } from '../../umumiy/kontekst/KompaniyaKerak';
import { useKompaniya } from '../../umumiy/kontekst/KompaniyaKontekst';
import { Sahifa } from '../../umumiy/ui/Sahifa';
import { toast } from '../../umumiy/ui/Toast';
import { subAktQabulli, subIshlarimOl, subKunAktOl, subKunHisobot, subKunNavbatOl, type SubIsh, type SubKunAktQisqa, type SubKunQator, type SubKunQaror } from '../../api/t2-sub';
import { yangiOperationId } from '../../api/supabase';
import { bugun } from '../../lib/texnika-ijara/yorliq';
import { t } from '../../i18n/til';
import { oynaGuruhlari, oynaIshimi } from '../../lib/subpudratchi/hisob';
import { hajmKorsat } from './sub-ui';
import { FotoYuklash } from '../nazorat/FotoYuklash';

const QAROR_YORLIQ: Record<SubKunQaror, string> = { kutilmoqda: 'Kutilmoqda', qabul: 'Qabul qilindi', rad: 'Rad etildi', dalil: 'Dalil' };
const QAROR_RANG: Record<SubKunQaror, string> = { kutilmoqda: 'fz-stamp--warn', qabul: 'fz-stamp--ok', rad: 'fz-stamp--draft', dalil: 'fz-stamp--draft' };

export default function SubKunKiritish() {
  const { joriy } = useKompaniya();
  const kid = joriy?.id ?? null;
  const [ishlar, setIshlar] = useState<SubIsh[] | null>(null);
  const [aktlar, setAktlar] = useState<SubKunAktQisqa[]>([]);
  const [qatorlar, setQatorlar] = useState<Record<number, SubKunQator[]>>({});
  const [xato, setXato] = useState<string | null>(null);
  const [yuk, setYuk] = useState(false);
  const [kalit, setKalit] = useState(0);
  const [tanlangan, setTanlangan] = useState<number | null>(null);
  const [sana, setSana] = useState(bugun());
  const [hajm, setHajm] = useState('');
  const [izoh, setIzoh] = useState('');
  const [foto, setFoto] = useState<number[]>([]);
  const [band, setBand] = useState(false);
  const [opId, setOpId] = useState(() => yangiOperationId());

  const yukla = useCallback(async () => {
    if (kid == null) return;
    setYuk(true);
    const [i, n] = await Promise.all([subIshlarimOl(kid), subKunNavbatOl(kid)]);
    const x: string[] = [];
    if (i.ok) setIshlar(i.natija.ishlar); else { setIshlar([]); x.push(i.error); }
    let royxat: SubKunAktQisqa[] = [];
    if (n.ok) royxat = n.natija.aktlar.filter((a) => a.tomon === 'sub'); else x.push(n.error);
    setAktlar(royxat);
    const tafs = await Promise.all(royxat.map((a) => subKunAktOl(kid, a.sub_akt_id)));
    const m: Record<number, SubKunQator[]> = {};
    tafs.forEach((r, ix) => { if (r.ok) m[royxat[ix].sub_akt_id] = r.natija.qatorlar; });
    setQatorlar(m);
    setXato(x[0] ?? null);
    setYuk(false);
  }, [kid]);
  useEffect(() => { void yukla(); }, [yukla, kalit]);

  if (!joriy) return <KompaniyaKerak nima="Kunlik hajm kiritish" />;

  const yozuvlar = (topshiriqId: number) => Object.values(qatorlar).flat().filter((q) => q.topshiriq_id === topshiriqId).flatMap((q) => q.kunlar);

  const yubor = async (ish: SubIsh) => {
    const h = Number(hajm.replace(',', '.'));
    if (!(h > 0) || !Number.isFinite(h)) { toast(t('Hajm musbat son bo‘lishi kerak'), 'warn'); return; }
    setBand(true);
    const r = await subKunHisobot(joriy.id, { topshiriqId: ish.id, sana, hajm: h, izoh, fotoIdlar: foto, operationId: opId });
    setBand(false);
    if (!r.ok) { toast(t(r.error), 'danger'); return; }
    toast(t('Yozuv yuborildi — bosh pudratchi PTO qarorini kuting'), 'ok');
    setHajm(''); setIzoh(''); setFoto([]); setTanlangan(null); setOpId(yangiOperationId()); setKalit((k) => k + 1);
  };

  const aktgaYig = async (aktId: number) => {
    setBand(true);
    const r = await subAktQabulli(joriy.id, aktId, false);
    setBand(false);
    if (!r.ok) { toast(t(r.error), 'danger'); return; }
    toast(t('Akt hajmi qabul qilingan yozuvlardan to‘ldirildi'), 'ok');
    setKalit((k) => k + 1);
  };

  return (
    <Sahifa
      sarlavha="Kunlik hajm kiritish"
      tavsif="Bugun bajargan hajmingizni kiriting. Bosh pudratchi PTO'si qabul qilgach, u aktingizga tushadi."
      amallar={<button type="button" className="fz-btn fz-btn--ghost" onClick={() => setKalit((k) => k + 1)} disabled={yuk}><RefreshCw className={yuk ? 'animate-spin' : ''} /> {t('Yangilash')}</button>}
    >
      <div className="flex flex-col gap-3 overflow-auto" data-testid="sub-kun">
        {xato && <p className="fz-note" role="alert">{t(xato)}</p>}
        {ishlar && ishlar.length === 0 && <p className="fz-note">{t('Sizga hali ish topshirilmagan.')}</p>}
        {oynaGuruhlari(ishlar ?? []).map((g) => (
          <section key={g.oynaId} className="fz-panel flex flex-col gap-2" data-testid={`sub-oyna-${g.oynaId}`} aria-label={g.obyektNom}>
            <div className="text-[12px] text-text-mute">{g.gcNom}</div>
            <h3 className="m-0 text-[15px] font-semibold">{g.obyektNom}</h3>
            <ul className="m-0 flex list-none flex-col gap-2 p-0">
              {g.ishlar.map((i) => (
                <li key={i.id} className="flex flex-col">
                  <span className="text-[14px] font-medium">{i.kod} {i.nom}</span>
                  <span className="text-[12.5px] text-text-mute tabular-nums">
                    {t('Kelishilgan')}: {hajmKorsat(i.hajm)} {i.birlik} · {t('Bajarilgan')}: {hajmKorsat(i.fakt_hajm)} · {t('Bugun')}: {hajmKorsat(i.bugun_hajm)}
                    {Number(i.pastga_hajm) > 0 && <> · {t('Pastdagi subpudratchiga berilgan')}: {hajmKorsat(i.pastga_hajm)}</>}
                  </span>
                </li>
              ))}
            </ul>
            <Link to={`/admin/maydon?tab=bugun&obyekt=${g.oynaId}`} className="fz-btn fz-btn--primary w-full py-3 text-center text-[16px]">{t('Bugungi ishni yozish')}</Link>
          </section>
        ))}
        {(ishlar ?? []).filter((i) => !oynaIshimi(i)).map((ish) => {
          const ochiq = tanlangan === ish.id;
          const yoz = yozuvlar(ish.id);
          /* Oxirgi kiritilgan hajm - taklif; yuborishni odam bosadi. */
          const oxirgi = [...yoz].sort((a, b) => a.sana.localeCompare(b.sana)).reverse().find((y) => y.hajm != null && y.qaror !== 'rad');
          return (
            <section key={ish.id} className="fz-panel flex flex-col gap-2" aria-label={ish.nom ?? ''}>
              <button type="button" className="text-left" onClick={() => { setTanlangan(ochiq ? null : ish.id); setFoto([]); }} aria-expanded={ochiq}>
                <div className="text-[12px] text-text-mute">{ish.gc_nom} · {ish.obyekt_nom}</div>
                <div className="text-[15px] font-medium">{ish.kod} {ish.nom}</div>
                <div className="text-[12.5px] text-text-mute">{t('Topshirilgan')}: {hajmKorsat(ish.hajm)} {ish.birlik} · {t('Qabul qilingan')}: {hajmKorsat(ish.qabul_hajm)}</div>
              </button>
              {ochiq && (
                <div className="flex flex-col gap-2">
                  <label className="flex flex-col gap-1 text-[13px]">{t('Sana')}
                    <input type="date" className="px-3 py-2 text-[16px]" value={sana} max={bugun()} onChange={(e) => setSana(e.target.value)} />
                  </label>
                  <label className="flex flex-col gap-1 text-[13px]">{t('Bajarilgan hajm')} ({ish.birlik})
                    <input inputMode="decimal" className="px-3 py-3 text-[20px]" value={hajm} onChange={(e) => setHajm(e.target.value)} placeholder="0" />
                  </label>
                  {oxirgi && (
                    <button type="button" className="fz-btn self-start" onClick={() => setHajm(String(oxirgi.hajm))}>{t('Oxirgidek: {h} ({s})', { h: hajmKorsat(oxirgi.hajm), s: oxirgi.sana })}</button>
                  )}
                  <FotoYuklash kompaniyaId={joriy.id} idlar={foto} onOzgardi={setFoto} hujjatTuri="foto_dalil" max={6} />
                  <input className="px-3 py-2 text-[15px]" maxLength={500} placeholder={t('Izoh (ixtiyoriy)')} value={izoh} onChange={(e) => setIzoh(e.target.value)} />
                  <button type="button" className="fz-btn fz-btn--primary w-full py-3 text-[16px]" disabled={band} onClick={() => void yubor(ish)}>{t('Yuborish')}</button>
                </div>
              )}
              {yoz.length > 0 && (
                <ul className="flex flex-col gap-1 text-[13px]">
                  {yoz.slice(-5).map((y) => (
                    <li key={y.operation_id} className="flex items-center justify-between gap-2">
                      <span>{y.sana} · {hajmKorsat(y.hajm)}</span>
                      <span className={`fz-stamp ${QAROR_RANG[y.qaror]}`} title={y.sabab ?? ''}>{t(QAROR_YORLIQ[y.qaror])}</span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          );
        })}
        {aktlar.length > 0 && (
          <section className="fz-panel flex flex-col gap-2" aria-label={t('Oylik aktlar')}>
            <h3 className="text-[14px] font-medium">{t('Oylik aktlar')}</h3>
            {aktlar.map((a) => (
              <div key={a.sub_akt_id} className="flex flex-wrap items-center justify-between gap-2 text-[13px]">
                <span>{a.oy.slice(0, 7)} · {a.obyekt_nom}: {a.kutilmoqda} {t('kutilmoqda')} · {a.qabul} {t('qabul')} · {a.rad} {t('rad')}</span>
                <button type="button" className="fz-btn" disabled={band || a.qabul === 0 || a.kutilmoqda > 0} onClick={() => void aktgaYig(a.sub_akt_id)}>
                  <CheckCircle2 size={14} /> {t('Qabul qilinganlardan aktga to‘ldirish')}
                </button>
              </div>
            ))}
            <Link to="/admin/subpudratchi" className="text-[13px] underline">{t('Aktni yuborish — «Menga taklif qilingan ishlar»')}</Link>
          </section>
        )}
      </div>
    </Sahifa>
  );
}
