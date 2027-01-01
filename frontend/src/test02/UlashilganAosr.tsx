/**
 * АОСР sahifasi — o'z obyekti yo'q ish joyi (texnik nazorat va h.k.). Obyekt egasining reestrini bu yerda o'qib ham, tahrirlab ham bo'lmaydi;
 * ko'rinadigani — shu obyekt bo'yicha SIZGA YUBORILGAN aktlar. Ko'rik, qaror va imzo — mavjud hujjat ko'rinishi (Tafsilot), huquqni server tekshiradi.
 */
import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Sahifa } from '../umumiy/ui/Sahifa';
import { aosrStolOl, type AosrStol } from '../api/t2-nazorat';
import type { KorinadiganObyekt } from '../qobiq/korinadiganObyektlar';
import { Bolim, HolatBelgi } from '../admin/zakazchik/tomon-ui';
import { Tafsilot } from '../admin/zakazchik/TaqdimlarInbox';
import { sana } from '../admin/zakazchik/tomon-yordam';
import { davlatAloqami } from '../lib/nazorat/davlat-nazorat';
import { t } from '../i18n/til';

export default function UlashilganAosr({ kompaniyaId, obyektlar }: { kompaniyaId: number; obyektlar: readonly KorinadiganObyekt[] }) {
  const [qs, setQs] = useSearchParams();
  const havola = Number(qs.get('obyekt'));
  const obyektId = obyektlar.some((o) => o.id === havola) ? havola : obyektlar.length === 1 ? obyektlar[0].id : null;
  const [holat, setHolat] = useState<{ kalit: string; d: AosrStol | null; xato: string }>({ kalit: '', d: null, xato: '' });
  const [tanlangan, setTanlangan] = useState<number | null>(null);
  const [versiya, setVersiya] = useState(0);
  const kalit = `${kompaniyaId}:${obyektId}`;
  useEffect(() => {
    setTanlangan(null);
  }, [kalit]);
  useEffect(() => {
    if (obyektId == null) return;
    let faol = true;
    void aosrStolOl(kompaniyaId, { filtr: 'hammasi', obyektId }).then((r) => {
      if (!faol) return;
      if (!r.ok) setHolat({ kalit, d: null, xato: r.error });
      else if (!Array.isArray(r.natija?.qatorlar)) setHolat({ kalit, d: null, xato: t('Server javobi noto‘g‘ri') });
      else setHolat({ kalit, d: r.natija, xato: '' });
    });
    return () => { faol = false; };
  }, [kompaniyaId, obyektId, kalit, versiya]);
  const joriy = holat.kalit === kalit ? holat : null;
  const qatorlar = joriy?.d?.qatorlar ?? null;

  const royxat = () => {
    if (!joriy) return <div className="skel h-24 rounded-xl" aria-label={t('Yuklanmoqda…')} />;
    if (!qatorlar) return <p className="text-[13px] text-text-mute">{t('Ro‘yxat o‘qilmadi')}</p>;
    if (!qatorlar.length) return <p className="text-[13px] text-text-mute">{t('Akt yo‘q')}</p>;
    return (
      <ul className="fz-list max-h-[70vh] overflow-auto p-0">{qatorlar.map((x) => (
        <li key={x.taqdim_id}><button type="button" onClick={() => setTanlangan(x.taqdim_id)} aria-current={tanlangan === x.taqdim_id} className="fz-list__q">
          <span className="min-w-0"><span className="fz-list__nom block truncate">{x.nom}</span><span className="fz-list__sub">{sana(x.taqdim_vaqti)}</span></span>
          <HolatBelgi holat={x.holat} turi="taqdim" /></button></li>))}</ul>
    );
  };

  return (
    <Sahifa sarlavha="Yashirin ishlar akti (АОСР)" tavsif="Sizga ulashilgan obyektlar bo‘yicha yuborilgan aktlar: ko‘rish, qaror va imzo.">
      <div className="flex flex-col gap-3" data-testid="aosr-ulashilgan">
        <label className="max-w-md text-[12px] text-text-dim">{t('Obyekt')}
          <select aria-label={t('Obyekt')} className="mt-1 block min-h-[40px] w-full rounded border border-border bg-transparent px-2 text-[14px]" value={obyektId ?? ''}
            onChange={(e) => setQs((p) => { const x = new URLSearchParams(p); if (e.target.value) x.set('obyekt', e.target.value); else x.delete('obyekt'); return x; }, { replace: true })}>
            <option value="">{t('Obyektni tanlang')}</option>
            {obyektlar.map((o) => <option key={o.id} value={o.id}>{o.egaNom ? `${o.nom} — ${o.egaNom}` : o.nom}</option>)}
          </select>
        </label>
        <p className="fz-note fz-note--info">{davlatAloqami(obyektlar.find((o) => o.id === (obyektId ?? obyektlar[0]?.id))?.rol)
          ? t('Davlat nazorati АОСР va F-2 ni qabul qilmaydi yoki rad etmaydi: bu buyurtmachi va texnik nazorat qarori. Siz tekshirasiz va predpisaniya berasiz.')
          : t('Aktni obyekt egasi tuzadi va tahrirlaydi. Siz sizga yuborilgan aktni ko‘rasiz va huquqingiz doirasida qaror berasiz.')}</p>
        {joriy?.xato && (
          <div role="alert" className="fz-note fz-note--danger flex-wrap items-center gap-2">
            <span>{joriy.xato}</span>
            <button type="button" className="fz-btn fz-btn--sm" onClick={() => setVersiya((v) => v + 1)}>{t('Qayta urinish')}</button>
          </div>
        )}
        {obyektId != null && (
          <div className="grid gap-3 lg:grid-cols-[minmax(320px,1fr)_minmax(0,2fr)]">
            <Bolim sarlavha="Qaror kutayotgan va tuzatishdagi aktlar">
              {royxat()}
              <Link className="mt-2 inline-block text-[13px] underline" to="/admin/taqdimlar?tur=aosr">{t('Barcha kelgan aktlar')}</Link>
            </Bolim>
            <Bolim sarlavha="Hujjat">
              {tanlangan == null ? <p className="text-sm text-text-dim">{t('Ro‘yxatdan aktni tanlang')}</p> : <Tafsilot kompaniyaId={kompaniyaId} id={tanlangan} yangila={() => setVersiya((v) => v + 1)} />}
            </Bolim>
          </div>
        )}
      </div>
    </Sahifa>
  );
}
