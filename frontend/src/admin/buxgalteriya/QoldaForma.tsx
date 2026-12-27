import { useEffect, useMemo, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { t } from '../../i18n/til';
import { toast } from '../../umumiy/ui/Toast';
import { yangiOperationId } from '../../api/supabase';
import { MoneyInput } from '../../umumiy/ui/MoneyInput';
import { buxQolda, buxTolovMuddatYoz, buxTolovOl, buxXato,type BuxHisob, type BuxShartnoma } from '../../api/t2-bux-hisob';
import { shartnomaLiniyaOl, type Liniya } from '../../api/t2-shartnoma-liniya';
import { shartnomaKontragenti } from '../../lib/buxgalteriya/kontragent';
import { sbKontragentlarOl } from '../../api/t2-kontragent';
import { sonOl } from '../../lib/qarzdorlik/parse';
import { XatoQator } from './umumiy';
import { mavjudYozuvlar, yozTasdiqBilan, type Mavjud } from './yozTasdiqBilan';
import { MavjudYozuvlar } from './MavjudYozuvlar';
import { kassaYetmaydiMatni } from '../../lib/buxgalteriya/pul';
import { bugun, kirit, yorliq, type Davr } from './yordamchi';

const HISOB_KITOB = new Set(['4010', '4310', '6010', '6310']);
type Nomli = { id: number; nom: string };

/** Qo'lda provodka. Kontragent / shartnoma / obyekt tanlanganidan bir-birini to'ldiradi; hujjat № va QQS hozircha izohga yoziladi. */
export function QoldaForma({ kid, kompaniyaNomi = null, davr, hisoblar, onYop, onTayyor }: { kid: number; kompaniyaNomi?: string | null; davr: Davr; hisoblar: BuxHisob[]; onYop: () => void; onTayyor: () => void }) {
  const faol = hisoblar.filter((h) => h.faol);
  const [sana, setSana] = useState(bugun());
  const [dt, setDt] = useState(''); const [kt, setKt] = useState('');
  const [summa, setSumma] = useState('');
  const [izoh, setIzoh] = useState('');
  const [raqam, setRaqam] = useState('');
  const [muddat, setMuddat] = useState('');
  const [qqs, setQqs] = useState('');
  const [kontragent, setKontragent] = useState<number | null>(null);
  const [shartnoma, setShartnoma] = useState<number | null>(null);
  const [obyekt, setObyekt] = useState<number | null>(null);
  const [shartnomalar, setShartnomalar] = useState<BuxShartnoma[]>([]);
  const [liniya, setLiniya] = useState<Liniya | null>(null);
  const [daftar, setDaftar] = useState<Nomli[]>([]);
  const [kontragentYoq, setKontragentYoq] = useState(false);
  const [xato, setXato] = useState<string | null>(null);
  const [band, setBand] = useState(false);
  /* Server DALIL_KERAK desa: hujjat raqami yoki sabab to'ldirilmaguncha yozib bo'lmaydi. */
  const [dalil, setDalil] = useState(false);
  const [pulXato, setPulXato] = useState<string | null>(null);
  const [mavjud, setMavjud] = useState<Mavjud[]>([]);
  const op = useRef(yangiOperationId());
  /* Har o'zgarishda: yangi operatsiya, eski server xabarlari o'chadi. */
  const yangiOp = () => { op.current = yangiOperationId(); setPulXato(null); setMavjud([]); setXato(null); };

  /* Ro'yxatlar o'qilmasa forma ishlayveradi: maydonlar bo'sh qoladi (0 yoki taxmin qo'yilmaydi). */
  useEffect(() => {
    let tirik = true;
    void buxTolovOl(kid, { dan: davr.dan, gacha: davr.gacha }).then((r) => { if (tirik && r.ok && Array.isArray(r.natija.shartnomalar)) setShartnomalar(r.natija.shartnomalar); }).catch(() => undefined);
    void shartnomaLiniyaOl(kid).then((r) => { if (tirik && r.ok && Array.isArray(r.natija?.shartnomalar) && Array.isArray(r.natija.obyektlar)) setLiniya(r.natija); }).catch(() => undefined);
    void sbKontragentlarOl(kid).then((r) => { if (tirik && r.ok && Array.isArray(r.qatorlar)) setDaftar(r.qatorlar as Nomli[]); }).catch(() => undefined);
    return () => { tirik = false; };
  }, [kid, davr.dan, davr.gacha]);

  const kontragentlar = useMemo(() => {
    const m = new Map<number, string>(daftar.map((k) => [k.id, k.nom]));
    for (const s of shartnomalar) if (s.kontragent_id != null && s.kontragent) m.set(s.kontragent_id, s.kontragent);
    for (const x of (liniya?.shartnomalar ?? []).flatMap((sh) => sh.tomonlar ?? [])) if (x.kontragent_id != null && x.tomon_kompaniya_id !== kid && !m.has(x.kontragent_id)) m.set(x.kontragent_id, x.nom);
    return [...m].map(([id, nom]) => ({ id, nom }));
  }, [daftar, shartnomalar, liniya, kid]);
  const obyektlariga = (sh: number | null) => (sh == null ? null : liniya?.shartnomalar.find((x) => x.id === sh)?.obyektlar ?? null);
  const mumkin = obyektlariga(shartnoma);
  const obyektlar = (liniya?.obyektlar ?? []).filter((o) => !mumkin?.length || mumkin.includes(o.id));
  const korinadiganSh = shartnomalar.filter((s) => kontragent == null || s.kontragent_id === kontragent);

  const shartnomaTanla = (id: number | null) => {
    setShartnoma(id); yangiOp();
    const s = shartnomalar.find((x) => x.id === id);
    const k = shartnomaKontragenti(s, liniya?.shartnomalar.find((x) => x.id === id), daftar, kid, kompaniyaNomi);
    if (s) setKontragent(k);
    setKontragentYoq(s != null && k == null);
    const ob = obyektlariga(id);
    if (ob) setObyekt(ob.length === 1 ? ob[0] : ob.includes(obyekt ?? -1) ? obyekt : null);
  };
  const kontragentTanla = (id: number | null) => {
    setKontragent(id); setKontragentYoq(false); yangiOp();
    const s = shartnomalar.filter((x) => x.kontragent_id === id);
    if (id != null && s.length === 1) shartnomaTanla(s[0].id);
    else if (shartnoma != null && !s.some((x) => x.id === shartnoma)) setShartnoma(null);
  };

  const toliqIzoh = () => [izoh.trim(), raqam.trim() ? `Hujjat № ${raqam.trim()}` : '', qqs.trim() ? `QQS: ${qqs.trim()}` : ''].filter(Boolean).join('; ').slice(0, 300);
  const yoz = async () => {
    setBand(true);
    setXato(null); setPulXato(null); setMavjud([]);
    let r;
    try {
      r = await yozTasdiqBilan((tasdiq) => buxQolda({ kompaniyaId: kid, sana, dtKod: dt, ktKod: kt, summa: sonOl(summa) ?? 0, kontragentId: kontragent, shartnomaId: shartnoma, obyektId: obyekt, izoh: toliqIzoh() || null, operationId: op.current, tasdiq }), (o) => setMavjud(mavjudYozuvlar(o)));
    } catch (e) { setXato(e instanceof Error && e.message ? e.message : t('Saqlanmadi: aloqa xatosi.')); return; } finally { setBand(false); }
    if (!r) return;
    if (!r.ok) {
      const kassa = kassaYetmaydiMatni(r);
      if (kassa) setPulXato(kassa); else if (r.code === 'DALIL_KERAK') setDalil(true); else setXato(buxXato(r));
      return;
    }
    const yangiId = (r as { id?: number }).id;
    if (kt === '6010' && muddat && yangiId != null) {
      const m = await buxTolovMuddatYoz({ kompaniyaId: kid, provodkaId: yangiId, muddat, operationId: yangiOperationId() }).catch(() => null);
      if (!m?.ok) toast(t('Provodka yozildi, lekin to‘lov muddati saqlanmadi. Uni «Kontragent bilan hisob-kitob» da kiriting.'), 'danger');
    }
    toast(r.yopiq_davr_ogohlantirish ? t('Yozildi. Diqqat: bu oy yopilgan.') : t('Provodka yozildi'), r.yopiq_davr_ogohlantirish ? 'danger' : 'ok');
    onTayyor();
  };
  const sel = (v: string, set: (x: string) => void, nom: string) => (
    <select aria-label={nom} className={kirit} value={v} onChange={(e) => { set(e.target.value); yangiOp(); }}>
      <option value="">—</option>{faol.map((h) => <option key={h.kod} value={h.kod}>{h.kod} · {h.nom_uz}</option>)}
    </select>
  );
  const bogSel = (nom: string, v: number | null, qiymatlar: ReadonlyArray<Nomli>, tanla: (id: number | null) => void) => (
    <div><span className={yorliq}>{nom}</span>
      <select aria-label={nom} className={kirit} value={v ?? ''} onChange={(e) => tanla(e.target.value ? Number(e.target.value) : null)}>
        <option value="">—</option>{qiymatlar.map((x) => <option key={x.id} value={x.id}>{x.nom}</option>)}
      </select>
    </div>
  );
  const dalilYoq = dalil && toliqIzoh().length < 3;
  const yetishmaydi = [!dt && t('Debet'), !kt && t('Kredit'), !sonOl(summa) && t('Summa')].filter(Boolean).join(', ');
  const kontragentKerak = kontragent == null && (HISOB_KITOB.has(dt) || HISOB_KITOB.has(kt));

  return (
    <div className="fz-panel space-y-2" role="group" aria-label={t('Qo‘lda provodka')}>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <div><span className={yorliq}>{t('Sana')}</span><input type="date" aria-label={t('Sana')} className={kirit} value={sana} onChange={(e) => { setSana(e.target.value); yangiOp(); }} /></div>
        <div><span className={yorliq}>{t('Debet')}</span>{sel(dt, setDt, t('Debet hisobi'))}</div>
        <div><span className={yorliq}>{t('Kredit')}</span>{sel(kt, setKt, t('Kredit hisobi'))}</div>
        <div><span className={yorliq}>{t('Summa (minus mumkin)')}</span><MoneyInput aria-label={t('Summa')} inputMode="decimal" className={`${kirit} tabular-nums`} value={summa} onValueChange={(v) => { setSumma(v); yangiOp(); }} aria-invalid={pulXato ? true : undefined} />{pulXato && <p role="alert" className="mt-1 text-[12px] text-danger">{pulXato}</p>}</div>
        {bogSel(t('Kontragent'), kontragent, kontragentlar, kontragentTanla)}
        {bogSel(t('Shartnoma'), shartnoma, korinadiganSh.map((s) => ({ id: s.id, nom: `№ ${s.raqam}${s.kontragent ? ` · ${s.kontragent}` : ''}` })), shartnomaTanla)}
        {bogSel(t('Obyekt'), obyekt, obyektlar, (id) => { setObyekt(id); yangiOp(); })}
        <div><span className={yorliq}>{t('Hujjat raqami')}</span><input aria-label={t('Hujjat raqami')} className={kirit} value={raqam} maxLength={60} onChange={(e) => { setRaqam(e.target.value); yangiOp(); }} /></div>
        <div><span className={yorliq}>{t('QQS summasi')}</span><MoneyInput aria-label={t('QQS summasi')} inputMode="decimal" className={`${kirit} tabular-nums`} value={qqs} onValueChange={(v) => { setQqs(v); yangiOp(); }} /></div>
        {kt === '6010' && <div><span className={yorliq}>{t('To‘lov muddati (ixtiyoriy)')}</span><input type="date" aria-label={t('To‘lov muddati (ixtiyoriy)')} className={kirit} value={muddat} onChange={(e) => setMuddat(e.target.value)} /></div>}
        <div className="col-span-2 sm:col-span-3"><span className={yorliq}>{t('Izoh')}</span><input aria-label={t('Izoh')} className={kirit} value={izoh} onChange={(e) => { setIzoh(e.target.value); yangiOp(); }} maxLength={300} /></div>
      </div>
      <p className="text-[11.5px] text-text-mute">{t('Hujjat raqami va QQS hozircha faqat izohga yoziladi: QQS reyestriga tushmaydi. QQS ni 4410 hisobga alohida provodka bilan yozing.')}</p>
      {kontragentYoq && kontragent == null && <p className="text-[12px] text-warn">{t('Bu shartnomaga kontragent bog‘lanmagan: ro‘yxatdan tanlang yoki shartnoma tomonlarida kontragentni belgilang.')}</p>}
      {kontragentKerak && <p role="alert" className="text-[12.5px] text-warn">{t('Kontragent tanlanmagan: bu yozuv akt sverkaga tushmaydi.')}</p>}
      {dalil && <p role="alert" className={`text-[12.5px] ${dalilYoq ? 'text-danger' : 'text-text-mute'}`}>{t('Kassa, bank va ombor yozuvi uchun hujjat raqami yoki sababini yozing.')}</p>}
      <MavjudYozuvlar royxat={mavjud} />
      {yetishmaydi && <p className="text-[12px] text-text-mute">{t('Saqlash uchun to‘ldiring: {maydonlar}', { maydonlar: yetishmaydi })}</p>}
      <XatoQator xato={xato} />
      <div className="flex gap-2">
        <button type="button" className="fz-btn" disabled={band || dalilYoq || !dt || !kt || !sonOl(summa)} onClick={() => void yoz()}>{band ? t('Saqlanmoqda…') : t('Yozish')}</button>
        <button type="button" className="fz-btn" onClick={onYop}><X size={13} /> {t('Bekor')}</button>
      </div>
    </div>
  );
}
