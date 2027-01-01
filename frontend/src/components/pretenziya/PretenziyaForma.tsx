/**
 * Pretenziya shakli: yangi qayd va tuzatish. Qarshi tomon — faqat shartnoma tomonlaridan. Bu yerda summa yo'q (alohida, moliya huquqi bilan).
 * Javob muddatini foydalanuvchi yozadi: tizim qonuniy muddat o'ylab topmaydi.
 */
import { useState } from 'react';
import { t } from '../../i18n/til';
import { toast } from '../../umumiy/ui/Toast';
import { MAVZULAR, MAVZU_NOMI, YONALISHLAR, YONALISH_NOMI, qarshiTomonlar, sanaliMi, shaklXatosi, type Holat, type ManbaShartnoma, type Mavzu, type PretenziyaManba, type PretenziyaShakl } from '../../lib/pretenziya/model';
import { Maydon, kirish, matnKirish, tugma, xatoMatni } from './umumiy';

export function PretenziyaForma({ shartnoma, manba, bosh, obyektNom = null, joriy, bugun, band, onSaqla, onYop }: {
  shartnoma: ManbaShartnoma; manba: PretenziyaManba; bosh: PretenziyaShakl; /** Tahrirda qayddagi obyekt nomi: u shartnomadan uzilgan bo'lsa ham tanlovda qoladi. */ obyektNom?: string | null;
  /** Tahrirdagi holat; null — yangi qayd. */
  joriy: Holat | null; bugun: string; band: boolean;
  onSaqla: (f: PretenziyaShakl, tomonRol: string | null) => void; onYop: () => void;
}) {
  const [f, setF] = useState<PretenziyaShakl>(bosh);
  const oz = (p: Partial<PretenziyaShakl>) => setF((x) => ({ ...x, ...p }));
  const sanali = sanaliMi(f.yonalish, joriy);
  // Tahrirda qayddagi tomon shartnomadan olib tashlangan bo'lsa ham ro'yxatda qoladi (nusxasi saqlangan).
  const qarshi = qarshiTomonlar(shartnoma);
  const tomonlar = qarshi.some((x) => x.nom === f.tomonNom) || !f.tomonNom ? qarshi : [...qarshi, { nom: f.tomonNom, rol: null, inn: null, biz: false }];
  const obyektlar = f.obyektId == null || shartnoma.obyektlar.some((o) => o.id === f.obyektId) ? shartnoma.obyektlar : [...shartnoma.obyektlar, { id: f.obyektId, nom: obyektNom ?? `#${f.obyektId}` }];
  const hujjatlar = manba.dalillar.hujjat ?? [];
  const saqla = () => {
    const x = shaklXatosi(f, bugun, joriy);
    if (x) { toast(xatoMatni({ code: x }), 'danger'); return; }
    onSaqla(f, tomonlar.find((q) => q.nom === f.tomonNom)?.rol ?? null);
  };
  return (
    <form className="flex flex-col gap-3" data-testid="pretenziya-forma" onSubmit={(e) => { e.preventDefault(); saqla(); }}>
      {joriy == null && (
        <div className="flex flex-wrap gap-2" role="radiogroup" aria-label={t('Yo‘nalish')}>
          {YONALISHLAR.map((y) => (
            <label key={y} className={`${tugma} cursor-pointer ${f.yonalish === y ? 'fz-btn--primary' : ''}`}>
              <input type="radio" name="pretenziya-yonalish" className="sr-only" checked={f.yonalish === y} onChange={() => oz({ yonalish: y, sana: '' })} />{t(YONALISH_NOMI[y])}
            </label>))}
        </div>)}
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        <Maydon nom={t('Mavzu')}><select className={kirish} value={f.mavzu} onChange={(e) => oz({ mavzu: e.target.value as Mavzu | '' })}>
          <option value="">{t('— tanlang —')}</option>{MAVZULAR.map((m) => <option key={m} value={m}>{t(MAVZU_NOMI[m])}</option>)}</select></Maydon>
        <Maydon nom={t('Qarshi tomon')}><select className={kirish} value={f.tomonNom} onChange={(e) => oz({ tomonNom: e.target.value })}>
          <option value="">{t('— tanlang —')}</option>{tomonlar.map((q, i) => <option key={`${i}|${q.nom}`} value={q.nom}>{q.nom}{q.rol ? ` (${q.rol})` : ''}</option>)}</select></Maydon>
        <Maydon nom={t('Obyekt (ixtiyoriy)')}><select className={kirish} value={f.obyektId ?? ''} onChange={(e) => oz({ obyektId: e.target.value ? Number(e.target.value) : null })}>
          <option value="">{t('Butun shartnoma bo‘yicha')}</option>{obyektlar.map((o) => <option key={o.id} value={o.id}>{o.nom}</option>)}</select></Maydon>
        <Maydon nom={t('Xat raqami')}><input className={kirish} maxLength={60} value={f.raqam} onChange={(e) => oz({ raqam: e.target.value })} /></Maydon>
        <Maydon keng nom={t('Nima buzilgan (xatga rus tilida tushadi)')}><textarea className={matnKirish} rows={4} maxLength={4000} value={f.matn} onChange={(e) => oz({ matn: e.target.value })} /></Maydon>
        <Maydon keng nom={t('Talab')}><textarea className={matnKirish} rows={2} maxLength={2000} value={f.talab} onChange={(e) => oz({ talab: e.target.value })} /></Maydon>
        {sanali && <Maydon nom={f.yonalish === 'bizga' ? t('Kelgan sana') : t('Topshirilgan sana')}><input type="date" className={kirish} max={bugun} value={f.sana} onChange={(e) => oz({ sana: e.target.value })} /></Maydon>}
        <Maydon nom={t('Javob muddati')}><input type="date" className={kirish} value={f.javobMuddati} onChange={(e) => oz({ javobMuddati: e.target.value })} /></Maydon>
        <Maydon nom={t('Mas’ul')}><select className={kirish} value={f.masulId ?? ''} onChange={(e) => oz({ masulId: e.target.value ? Number(e.target.value) : null })}>
          <option value="">{t('Belgilanmagan')}</option>{manba.azolar.map((a) => <option key={a.id} value={a.id}>{a.ism}</option>)}</select></Maydon>
        <Maydon nom={t('Xat fayli (shartnoma hujjatlaridan)')}><select className={kirish} value={f.xatDocumentId ?? ''} onChange={(e) => oz({ xatDocumentId: e.target.value ? Number(e.target.value) : null })}>
          <option value="">{t('Biriktirilmagan')}</option>{hujjatlar.map((h) => <option key={h.id} value={h.id}>{h.malumot?.fayl ?? `#${h.id}`}</option>)}</select></Maydon>
        {joriy != null && joriy !== 'qoralama' && <Maydon keng nom={t('Tuzatish sababi')}><input className={kirish} maxLength={500} value={f.sabab} onChange={(e) => oz({ sabab: e.target.value })} /></Maydon>}
      </div>
      <p className="m-0 text-[11.5px] text-text-mute">{t('Javob muddatini shartnoma yoki xatga qarab o‘zingiz yozing: tizim muddatni o‘zi belgilamaydi.')}</p>
      <div className="flex flex-wrap gap-2">
        <button type="submit" className={`${tugma} fz-btn--primary`} disabled={band}>{joriy != null ? t('Tuzatishni saqlash') : f.yonalish === 'bizdan' ? t('Qoralamani saqlash') : t('Kelgan pretenziyani saqlash')}</button>
        <button type="button" className={tugma} disabled={band} onClick={onYop}>{t('Yopish')}</button>
      </div>
    </form>
  );
}
