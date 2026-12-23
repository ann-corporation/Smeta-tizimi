/**
 * Texnika ijarasi: buyurtma (mashina + obyekt + stavka soat/smena/kun) -> kunlik soat jurnali -> prorab imzosi -> oylik ijara akti.
 * Texnika egasi - taklif qilingan tomon (aloqa roli «texnika_ijarachi») yoki o'z kompaniyasi. Ikki tomon ham o'z ko'rinishini ko'radi.
 * Pul bu yerda HISOBLANMAYDI: akt summasi serverdan (stavka x miqdor, yagona yaxlitlash, QQS siz).
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { MoneyInput } from '../../umumiy/ui/MoneyInput';
import { KompaniyaKerak } from '../../umumiy/kontekst/KompaniyaKerak';
import { useKompaniya } from '../../umumiy/kontekst/KompaniyaKontekst';
import { Sahifa } from '../../umumiy/ui/Sahifa';
import { toast } from '../../umumiy/ui/Toast';
import { aloqalarOl, type Aloqa } from '../../api/t2-tomon';
import { useT2ObyektlarRoyxati } from '../../api/t2-obyektlar-kesh';
import { ijaraAktAmal, ijaraAktYoz, ijaraKunImzo, ijaraKunYoz, ijaraOl, ijaraYarat, ijaralarOl, type IjaraQisqa, type IjaraTafsilot, type IjaraTarif } from '../../api/t2-texnika-ijara';
import { AKT_HOLAT_YORLIQ, TARIF_STAVKA_YORLIQ, TARIF_YORLIQ, aktTuzsaBoladi, bugun, imzosizSoni, oyBoshi, oyJamiSoat } from '../../lib/texnika-ijara/yorliq';
import { t } from '../../i18n/til';
import { hajmKorsat, pulKorsat } from '../subpudratchi/sub-ui';
import { HujjatTugma } from '../hujjat-boshqa/HujjatTugma';
import { esm7HujjatTayyorla } from '../../lib/hujjat-boshqa/tayyorlash';
import { ObyektOptionlari } from '../../umumiy/ui/ObyektOptionlari';

export default function TexnikaIjara() {
  const { joriy } = useKompaniya();
  const kid = joriy?.id ?? null;
  const { obyektlar } = useT2ObyektlarRoyxati(kid);
  const [ijaralar, setIjaralar] = useState<IjaraQisqa[] | null>(null);
  const [aloqalar, setAloqalar] = useState<Aloqa[]>([]);
  const [tanlangan, setTanlangan] = useState<number | null>(null);
  const [tafsilot, setTafsilot] = useState<IjaraTafsilot | null>(null);
  const [oy, setOy] = useState(oyBoshi(bugun()));
  const [xato, setXato] = useState<string | null>(null);
  const [band, setBand] = useState(false);
  const [kalit, setKalit] = useState(0);
  const [yangi, setYangi] = useState(false);
  const [f, setF] = useState({ obyektId: '', egasi: 'oz', mashina: '', raqam: '', tarif: 'soat' as IjaraTarif, narx: '', smena: '8', boshlanish: bugun() });
  const [kunSana, setKunSana] = useState(bugun());
  const [kunSoat, setKunSoat] = useState('');
  const [tuzatishIzoh, setTuzatishIzoh] = useState('');

  const yukla = useCallback(async () => {
    if (kid == null) return;
    const [r, a] = await Promise.all([ijaralarOl(kid), aloqalarOl(kid)]);
    if (r.ok) { setIjaralar(r.natija.ijaralar); setXato(null); } else { setIjaralar([]); setXato(r.error); }
    if (a.ok) setAloqalar(a.natija);
    if (tanlangan != null) {
      const d = await ijaraOl(kid, tanlangan);
      if (d.ok) setTafsilot(d.natija);
    }
  }, [kid, tanlangan]);
  useEffect(() => { void yukla(); }, [yukla, kalit]);

  const egalar = useMemo(() => aloqalar.filter((a) => a.holat === 'faol' && a.qarshi_rol.toLowerCase() === 'texnika_ijarachi' && a.qarshi_kompaniya_id != null), [aloqalar]);
  const tanlanganIjara = (ijaralar ?? []).find((i) => i.id === tanlangan) ?? null;

  if (!joriy) return <KompaniyaKerak nima="Texnika ijarasi" />;

  const bajar = async (ish: { (): Promise<{ ok: boolean; error?: string }> }, xabar: string) => {
    setBand(true);
    const r = await ish();
    setBand(false);
    if (!r.ok) { toast(t(r.error ?? 'Xato'), 'danger'); return; }
    toast(t(xabar), 'ok');
    setKalit((k) => k + 1);
  };

  const yaratish = () => {
    const narx = Number(f.narx.replace(',', '.'));
    const egasi = f.egasi === 'oz' ? null : egalar.find((a) => String(a.id) === f.egasi) ?? null;
    if (!(Number(f.obyektId) > 0) || !f.mashina.trim() || !(narx >= 0) || f.narx.trim() === '') { toast(t('Obyekt, mashina nomi va stavkani kiriting'), 'warn'); return; }
    void bajar(() => ijaraYarat(joriy.id, {
      obyektId: Number(f.obyektId), egasiKompaniyaId: egasi?.qarshi_kompaniya_id ?? null, aloqaId: egasi?.id ?? null, mashinaNom: f.mashina, davlatRaqami: f.raqam,
      tarifBirlik: f.tarif, narx, smenaSoat: f.tarif === 'smena' ? Number(f.smena) || 8 : null, boshlanish: f.boshlanish,
    }), 'Buyurtma yaratildi').then(() => setYangi(false));
  };

  const kunlar = tafsilot?.kunlar ?? [];
  const aktOy = tafsilot?.aktlar.find((a) => a.oy.slice(0, 7) === oy.slice(0, 7)) ?? null;
  const tomon = tafsilot?.ijara.tomon ?? tanlanganIjara?.tomon;

  return (
    <Sahifa
      sarlavha="Texnika ijarasi"
      tavsif="Mashina ijarasi: kunlik soat jurnali, prorab imzosi va oylik ijara akti."
      amallar={<button type="button" className="fz-btn fz-btn--ghost" onClick={() => setKalit((k) => k + 1)}><RefreshCw /> {t('Yangilash')}</button>}
    >
      <div className="flex flex-col gap-4 overflow-auto" data-testid="texnika-ijara">
        {xato && <p className="fz-note" role="alert">{t(xato)}</p>}
        <section className="fz-panel flex flex-col gap-2" aria-label={t('Ijara buyurtmalari')}>
          <div className="flex items-center justify-between">
            <h3 className="text-[14px] font-medium">{t('Ijara buyurtmalari')}</h3>
            <button type="button" className="fz-btn fz-btn--primary" onClick={() => setYangi(!yangi)}>{t('Yangi buyurtma')}</button>
          </div>
          {yangi && (
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <label className="flex flex-col gap-1 text-[13px]">{t('Obyekt')}
                <select className="px-2 py-2" value={f.obyektId} onChange={(e) => setF({ ...f, obyektId: e.target.value })}>
                  <option value="">—</option>
                  <ObyektOptionlari yordamchi obyektlar={obyektlar} />
                </select></label>
              <label className="flex flex-col gap-1 text-[13px]">{t('Texnika egasi')}
                <select className="px-2 py-2" value={f.egasi} onChange={(e) => setF({ ...f, egasi: e.target.value })}>
                  <option value="oz">{t('O‘z kompaniyamiz')}</option>
                  {egalar.map((a) => <option key={a.id} value={a.id}>{a.qarshi_nom}</option>)}
                </select></label>
              <input className="px-2 py-2" maxLength={120} placeholder={t('Mashina nomi')} value={f.mashina} onChange={(e) => setF({ ...f, mashina: e.target.value })} />
              <input className="px-2 py-2" maxLength={30} placeholder={t('Davlat raqami')} value={f.raqam} onChange={(e) => setF({ ...f, raqam: e.target.value })} />
              <label className="flex flex-col gap-1 text-[13px]">{t('Stavka birligi')}
                <select className="px-2 py-2" value={f.tarif} onChange={(e) => setF({ ...f, tarif: e.target.value as IjaraTarif })}>
                  {(['soat', 'smena', 'kun'] as const).map((x) => <option key={x} value={x}>{t(TARIF_YORLIQ[x])}</option>)}
                </select></label>
              <label className="flex flex-col gap-1 text-[13px]">{t('Stavka')} ({t(TARIF_STAVKA_YORLIQ[f.tarif])}, {t('QQS siz')})
                <MoneyInput className="px-2 py-2" value={f.narx} onValueChange={(raw) => setF({ ...f, narx: raw })} /></label>
              {f.tarif === 'smena' && <label className="flex flex-col gap-1 text-[13px]">{t('Smena soati')}
                <input inputMode="decimal" className="px-2 py-2" value={f.smena} onChange={(e) => setF({ ...f, smena: e.target.value })} /></label>}
              <label className="flex flex-col gap-1 text-[13px]">{t('Boshlanish')}
                <input type="date" className="px-2 py-2" value={f.boshlanish} onChange={(e) => setF({ ...f, boshlanish: e.target.value })} /></label>
              <button type="button" className="fz-btn fz-btn--primary sm:col-span-2" disabled={band} onClick={yaratish}>{t('Yaratish')}</button>
            </div>
          )}
          {ijaralar && ijaralar.length === 0 && <p className="text-[13px] text-text-mute">{t('Ijara buyurtmasi yo‘q.')}</p>}
          {(ijaralar ?? []).map((i) => (
            <button key={i.id} type="button" className={`fz-btn w-full justify-between text-left ${tanlangan === i.id ? 'fz-btn--primary' : ''}`} onClick={() => setTanlangan(tanlangan === i.id ? null : i.id)}>
              <span>{i.mashina_nom} · {i.obyekt_nom} · {i.tomon === 'ijarachi' ? i.egasi_nom : i.ijarachi_nom}</span>
              <span>{pulKorsat(i.narx)} {t(TARIF_STAVKA_YORLIQ[i.tarif_birlik])} · {i.imzosiz_soni} {t('imzosiz')}</span>
            </button>
          ))}
        </section>

        {tanlangan != null && tafsilot && (
          <section className="fz-panel flex flex-col gap-3" aria-label={t('Kunlik soat jurnali')}>
            <h3 className="text-[14px] font-medium">{t('Kunlik soat jurnali')}</h3>
            <div className="flex flex-wrap items-end gap-2">
              <label className="flex flex-col gap-1 text-[13px]">{t('Sana')}<input type="date" className="px-2 py-2" value={kunSana} max={bugun()} onChange={(e) => setKunSana(e.target.value)} /></label>
              <label className="flex flex-col gap-1 text-[13px]">{t('Soat')}<input inputMode="decimal" className="w-[90px] px-2 py-2" value={kunSoat} onChange={(e) => setKunSoat(e.target.value)} /></label>
              <button type="button" className="fz-btn fz-btn--primary" disabled={band} onClick={() => {
                const s = Number(kunSoat.replace(',', '.'));
                if (!(s > 0 && s <= 24)) { toast(t('Soat 0 dan katta va 24 dan oshmasligi kerak'), 'warn'); return; }
                void bajar(() => ijaraKunYoz(joriy.id, { ijaraId: tanlangan, sana: kunSana, soat: s }), 'Soat yozildi').then(() => setKunSoat(''));
              }}>{t('Yozish')}</button>
              {tomon === 'ijarachi' && <button type="button" className="fz-btn" disabled={band || kunlar.every((k) => !!k.imzolandi)}
                onClick={() => void bajar(() => ijaraKunImzo(joriy.id, tanlangan), 'Prorab imzosi qo‘yildi')}>{t('Prorab sifatida imzolash')}</button>}
            </div>
            <ul className="flex flex-col gap-1 text-[13px]">
              {kunlar.slice(0, 31).map((k) => (
                <li key={k.id} className="flex items-center justify-between gap-2">
                  <span>{k.sana} · {hajmKorsat(k.soat)} {t('soat')}</span>
                  <span className={`fz-stamp ${k.imzolandi ? 'fz-stamp--ok' : 'fz-stamp--warn'}`}>{k.imzolandi ? t('Imzolangan') : t('Imzosiz')}</span>
                  {!k.imzolandi && <button type="button" className="fz-btn" disabled={band} onClick={() => void bajar(() => ijaraKunYoz(joriy.id, { ijaraId: tanlangan, sana: k.sana, ochir: true }), 'Yozuv o‘chirildi')}>{t('O‘chirish')}</button>}
                </li>
              ))}
            </ul>

            <h3 className="text-[14px] font-medium">{t('Oylik ijara akti')}</h3>
            <div className="flex flex-wrap items-center gap-2 text-[13px]">
              <input type="month" className="px-2 py-1" value={oy.slice(0, 7)} onChange={(e) => setOy(`${e.target.value || oy.slice(0, 7)}-01`)} />
              <span>{t('Jami soat')}: {hajmKorsat(oyJamiSoat(kunlar, oy))} · {t('imzosiz')}: {imzosizSoni(kunlar, oy)}</span>
              {kid != null && <HujjatTugma kalit="esm7" kid={kid} obyektId={tafsilot.ijara.obyekt_id} sabab={`ЭСМ-7 ${oy.slice(0, 7)}`} yorliq={t('ESM-7 spravka')} tayyorla={() => esm7HujjatTayyorla(kid, { ijara: tafsilot.ijara, qisqa: tanlanganIjara ?? null, kunlar, akt: aktOy, oy })} />}
            </div>
            {aktOy ? (
              <div className="flex flex-col gap-2 text-[13px]">
                <div>{t(AKT_HOLAT_YORLIQ[aktOy.holat])} · {hajmKorsat(aktOy.soat_jami)} {t('soat')} · <b className="tabular-nums">{pulKorsat(aktOy.summa_qqs_siz)}</b> {t('so‘m (QQS siz)')}</div>
                {aktOy.qaror_izoh && <div className="text-text-mute">{aktOy.qaror_izoh}</div>}
                <div className="flex flex-wrap gap-2">
                  {tomon === 'egasi' && (aktOy.holat === 'qoralama' || aktOy.holat === 'tuzatish') && <>
                    <button type="button" className="fz-btn" disabled={band} onClick={() => void bajar(() => ijaraAktYoz(joriy.id, tanlangan, oy), 'Akt qayta hisoblandi')}>{t('Qayta hisoblash')}</button>
                    <button type="button" className="fz-btn fz-btn--primary" disabled={band} onClick={() => void bajar(() => ijaraAktAmal(joriy.id, aktOy.id, 'yubor'), 'Akt yuborildi')}>{t('Aktni yuborish')}</button>
                  </>}
                  {tomon === 'ijarachi' && aktOy.holat === 'yuborilgan' && <>
                    <button type="button" className="fz-btn fz-btn--primary" disabled={band} onClick={() => void bajar(() => ijaraAktAmal(joriy.id, aktOy.id, 'qabul'), 'Akt qabul qilindi')}>{t('Qabul qilish')}</button>
                    <input className="px-2 py-1" maxLength={1000} placeholder={t('Tuzatish sababi')} value={tuzatishIzoh} onChange={(e) => setTuzatishIzoh(e.target.value)} />
                    <button type="button" className="fz-btn" disabled={band || tuzatishIzoh.trim().length < 3} onClick={() => void bajar(() => ijaraAktAmal(joriy.id, aktOy.id, 'tuzatish', tuzatishIzoh), 'Tuzatishga qaytarildi')}>{t('Tuzatishga qaytarish')}</button>
                  </>}
                </div>
              </div>
            ) : tomon === 'egasi' ? (
              <div className="flex items-center gap-2 text-[13px]">
                <button type="button" className="fz-btn fz-btn--primary" disabled={band || !aktTuzsaBoladi(kunlar, oy)} onClick={() => void bajar(() => ijaraAktYoz(joriy.id, tanlangan, oy), 'Akt tuzildi')}>{t('Oylik aktni tuzish')}</button>
                {!aktTuzsaBoladi(kunlar, oy) && <span className="text-text-mute">{t('Akt uchun oydagi barcha kunlar prorab tomonidan imzolangan bo‘lishi kerak.')}</span>}
              </div>
            ) : <p className="text-[13px] text-text-mute">{t('Akt hali tuzilmagan.')}</p>}
          </section>
        )}
      </div>
    </Sahifa>
  );
}
