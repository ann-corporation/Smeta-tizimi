/** Manzillar daftari: kompaniyaning nomli joylari. Obyekt, ombor va yetkazuvchi o'zi keladi; faqat joyi bir marta belgilanadi. Koordinata ko'rsatilmaydi. */
import { useState } from 'react';
import { MapPin, Plus, Trash2 } from 'lucide-react';
import { t } from '../../i18n/til';
import { toast } from '../../umumiy/ui/Toast';
import { Sahifa } from '../../umumiy/ui/Sahifa';
import JoyOyna from '../../components/logistika/JoyOyna';
import { OpsOyna } from '../../components/kompaniya-ops/OpsUi';
import { lgJoySaqla, lgXato } from '../../api/t2-logistika';
import { JOY_TUR_NOM, type Joy } from '../../lib/logistika/joylar';
import { useJoylar } from '../../lib/logistika/useJoylar';

export default function JoylarDaftari({ kompaniyaId }: { kompaniyaId: number }) {
  const d = useJoylar(kompaniyaId);
  const [oyna, setOyna] = useState<Joy | 'yangi' | null>(null);
  const [ochir, setOchir] = useState<Joy | null>(null);
  const [band, setBand] = useState(false);
  const yoq = d.joylar.filter((j) => !j.p).length;
  const arxivla = async () => {
    if (!ochir || ochir.id == null || ochir.versiya == null) return;
    setBand(true); const r = await lgJoySaqla(kompaniyaId, { id: ochir.id, versiya: ochir.versiya, arxiv: true }); setBand(false);
    setOchir(null);
    if (!r.ok) toast(t(lgXato(r.code)), 'danger'); else toast(t('Joy daftardan olindi.'), 'ok');
    void d.yangila();
  };
  return (
    <Sahifa sarlavha="Joylar" tavsif="Joy bir marta belgilanadi, keyin nomi bilan tanlanadi." amallar={d.yozaOladi ? <button type="button" className="fz-btn fz-btn--primary min-h-[44px]" onClick={() => setOyna('yangi')}><Plus /> {t('Joy qo‘shish')}</button> : undefined}>
      <div className="flex flex-col gap-3 overflow-auto">
        {d.yukl && <p className="m-0 text-[14px] text-text-mute">{t('Yuklanmoqda…')}</p>}
        {d.xato && <p role="alert" className="m-0 text-[14px]">{t(lgXato(d.xato))}</p>}
        {!d.yukl && !d.server && !d.xato && <p className="m-0 text-[13px] text-text-mute">{t('Joy qo‘shish server yangilangach ochiladi. Hozir obyektlar ko‘rsatilgan.')}</p>}
        {!d.yukl && yoq > 0 && <p className="dz-sarlavha flex items-center gap-3"><span className="dz-avatar dz-avatar--warn" aria-hidden="true"><MapPin /></span>{t('{n} ta joy xaritada belgilanmagan', { n: yoq })}</p>}
        {!d.yukl && d.guruhlar.length === 0 && !d.xato && <div className="fz-card"><p className="m-0 p-4 text-[14px] text-text-mute">{t('Hali joy yo‘q.')}</p></div>}
        {d.guruhlar.map((g) => {
          const nom = g.tur === 'obyekt' ? g.nom : t(g.nom);
          return (
            <section key={g.kalit} aria-label={nom} className="fz-card">
              <h2 className="dz-izoh px-4 pb-1 pt-4 font-medium">{nom}</h2>
              <ul className="m-0 list-none p-0">{g.joylar.map((j) => (
                <li key={j.kalit} className="flex items-center gap-2 px-4 py-1 [&+li]:border-t [&+li]:border-border">
                  <MapPin className={`h-4 w-4 shrink-0 ${j.p ? 'text-ok' : 'text-text-mute'}`} aria-hidden />
                  <span className="min-w-0 flex-1 text-[14px]"><span className="block break-words">{j.nom}</span><span className="block break-words text-[12px] text-text-mute">{[g.tur === 'obyekt' || g.tur === 'boshqa' ? t(JOY_TUR_NOM[j.tur]) : null, j.manzil, j.p ? t('belgilangan') : t('belgilanmagan')].filter(Boolean).join(' · ')}</span></span>
                  {d.yozaOladi && <button type="button" className="fz-btn fz-btn--ghost min-h-[44px]" onClick={() => setOyna(j)} aria-label={`${j.p ? t('Tuzatish') : t('Belgilash')}: ${j.nom}`}>{j.p ? t('Tuzatish') : t('Belgilash')}</button>}
                  {d.yozaOladi && j.id != null && <button data-sorovli="" type="button" className="fz-btn fz-btn--ghost fz-btn--icon min-h-[44px] min-w-[44px]" onClick={() => setOchir(j)} aria-label={t('Olib tashlash: {n}', { n: j.nom })}><Trash2 /></button>}
                </li>))}</ul>
            </section>);
        })}
      </div>
      {oyna && <JoyOyna kompaniyaId={kompaniyaId} sarlavha={oyna === 'yangi' ? t('Joy qo‘shish') : oyna.nom} belgila={oyna} onYop={() => setOyna(null)} onSaqlandi={() => void d.yangila()} />}
      <OpsOyna ochiq={ochir != null} onYop={() => setOchir(null)} band={band} sarlavha={t('Joyni olib tashlaysizmi?')} amallar={<><button type="button" className="fz-btn min-h-[44px]" onClick={() => setOchir(null)}>{t('Yo‘q')}</button><button type="button" className="fz-btn fz-btn--primary min-h-[44px]" disabled={band} onClick={() => void arxivla()}>{t('Olib tashlash')}</button></>}>
        <p className="m-0 text-[14px]">{t('«{n}» ro‘yxatdan chiqadi. Eski reyslar o‘zgarmaydi.', { n: ochir?.nom ?? '' })}</p>
      </OpsOyna>
    </Sahifa>
  );
}
