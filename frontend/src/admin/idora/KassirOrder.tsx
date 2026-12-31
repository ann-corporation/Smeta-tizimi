/** Kassir orderi: summa, nima uchun, kimdan/kimga. Tekshiruv va raqam serverda; takror bo'lsa mavjud tasdiq oynasi (yozTasdiqBilan) so'raydi. */
import { useRef, useState } from 'react';
import { ModalOyna } from '../../components/pto-workspace/ModalOyna';
import { MoneyInput } from '../../umumiy/ui/MoneyInput';
import { toast } from '../../umumiy/ui/Toast';
import { yangiOperationId } from '../../api/supabase';
import { buxKassaYoz, buxXato, type KassaRoyxat } from '../../api/t2-bux-hisob';
import { sonOl } from '../../lib/qarzdorlik/parse';
import { kassaYetmaydiMatni, pulSon } from '../../lib/buxgalteriya/pul';
import { aynanKontragent, kassaMaqsadlari, kimTakliflari, orderAsosi, type KassaTur } from '../../lib/buxgalteriya/kassa-bugun';
import { yozTasdiqBilan } from '../buxgalteriya/yozTasdiqBilan';
import { bugun, yorliq } from '../buxgalteriya/yordamchi';
import { Katta } from '../darvoza/qismlar';
import { t, tilLocale } from '../../i18n/til';

/** Server ham shu chegarani qo'yadi (SANA_CHEGARA): eski sanani buxgalter yozadi. */
const kunOldin = (n: number) => { const d = new Date(`${bugun()}T00:00:00Z`); d.setUTCDate(d.getUTCDate() - n); return d.toISOString().slice(0, 10); };
const maydon = 'input min-h-12 w-full px-3 text-[16px]';

export function KassirOrder({ kid, tur, qoldiq, royxat, royxatXato, qayta, yop, yozildi }: {
  kid: number; tur: KassaTur; qoldiq: number | null; royxat: KassaRoyxat | null; royxatXato: string | null; qayta: () => void; yop: () => void; yozildi: (id: number) => unknown;
}) {
  const kirim = tur === 'kirim';
  const ru = tilLocale().startsWith('ru');
  const [summa, setSumma] = useState('');
  const [hisob, setHisob] = useState('');
  const [boshqa, setBoshqa] = useState(false);
  const [kim, setKim] = useState('');
  const [tanlangan, setTanlangan] = useState<number | null>(null);
  const [taklif, setTaklif] = useState(false);
  const [asos, setAsos] = useState('');
  const [sana, setSana] = useState(bugun());
  const [xato, setXato] = useState<string | null>(null);
  const [band, setBand] = useState(false);
  /* Bir xil order uchun bitta operation_id: tarmoq uzilib qayta bosilsa ikkinchi order yozilmaydi. Maydon o'zgarsa — yangi order. */
  const op = useRef(yangiOperationId());
  const ozgar = () => { op.current = yangiOperationId(); setXato(null); };

  const son = sonOl(summa);
  const kontragentId = tanlangan ?? (royxat ? aynanKontragent(royxat, kim) : null);
  const maqsadlar = royxat ? kassaMaqsadlari(royxat.hisoblar, tur) : [];
  const h = royxat?.hisoblar.find((x) => x.kod === hisob);
  const takliflar = royxat && taklif && tanlangan == null ? kimTakliflari(royxat, kim) : [];
  const kam = !kirim && qoldiq != null && sana === bugun() && (son ?? 0) > qoldiq;

  const yoz = async () => {
    if (band || !son || !hisob) return;
    setBand(true); setXato(null);
    try {
      const r = await yozTasdiqBilan((tasdiq) => buxKassaYoz({ kompaniyaId: kid, tur, sana, summa: son, qarshi: hisob, kontragentId, asos: orderAsosi(kim, kontragentId, asos), operationId: op.current, tasdiq }));
      if (!r) return;
      if (!r.ok || r.id == null) { setXato(kassaYetmaydiMatni(r) ?? t(buxXato(r))); return; }
      toast(t('Order №{n} yozildi', { n: r.raqam ?? 0 }), 'ok');
      await yozildi(r.id);
    } catch { setXato(t('Saqlanmadi: aloqa xatosi.')); } finally { setBand(false); }
  };

  return (
    <ModalOyna sarlavha={kirim ? 'Kassaga kirim' : 'Kassadan chiqim'} yop={yop} kenglik={480}>
      {!royxat ? (royxatXato
        ? <div role="alert" className="flex flex-col gap-2 text-[15px] text-text">{t(royxatXato)}<Katta onClick={qayta}>{t('Qayta urinish')}</Katta></div>
        : <div role="status" aria-busy="true" aria-label={t('Yuklanmoqda…')} className="skel h-48 rounded-[var(--radius-md)]" />)
        : royxat.hisoblar.length === 0 ? <p className="m-0 text-[15px] text-text">{t('Buxgalter hali hisoblar rejasini yaratmagan. Unga ayting: reja yaratilgach order yozish mumkin.')}</p>
          : <form className="flex flex-col gap-4" data-testid="kassir-order" onSubmit={(e) => { e.preventDefault(); void yoz(); }}>
            <label className="block"><span className={yorliq}>{t('Summa')}</span><MoneyInput autoFocus aria-label={t('Summa')} inputMode="decimal" className={`${maydon} text-[22px] font-semibold tabular-nums`} value={summa} onValueChange={(v) => { setSumma(v); ozgar(); }} /></label>
            {kam && <p role="alert" className="m-0 text-[14px] text-warn">{t('Chiqim kassadagi qoldiqdan ko‘p: {q}', { q: pulSon(qoldiq) })}</p>}
            <div><span className={yorliq}>{t('Nima uchun')}</span>
              <div className="flex flex-wrap gap-2" role="radiogroup" aria-label={t('Nima uchun')}>
                {maqsadlar.map((m) => <button key={m.kod} type="button" role="radio" aria-checked={!boshqa && hisob === m.kod} onClick={() => { setBoshqa(false); setHisob(m.kod); ozgar(); }}
                  className={`min-h-11 rounded-full border px-4 text-[15px] ${!boshqa && hisob === m.kod ? 'border-accent bg-[var(--accent-soft)] font-semibold text-[var(--accent-text)]' : 'border-border bg-surface text-text'}`}>{t(m.nom)}</button>)}
                <button type="button" role="radio" aria-checked={boshqa} onClick={() => { setBoshqa(true); setHisob(''); ozgar(); }} className={`min-h-11 rounded-full border px-4 text-[15px] ${boshqa ? 'border-accent bg-[var(--accent-soft)] font-semibold text-[var(--accent-text)]' : 'border-border bg-surface text-text'}`}>{t('Boshqa')}</button>
              </div>
              {boshqa && <select aria-label={t('Qarshi hisob')} className={`${maydon} mt-2`} value={hisob} onChange={(e) => { setHisob(e.target.value); ozgar(); }}><option value="">{t('Hisobni tanlang')}</option>{royxat.hisoblar.map((x) => <option key={x.kod} value={x.kod}>{x.kod} · {ru ? x.nom_ru : x.nom_uz}</option>)}</select>}
            </div>
            <div><label className="block"><span className={yorliq}>{kirim ? t('Kimdan') : t('Kimga')}</span>
              <input className={maydon} aria-label={kirim ? t('Kimdan') : t('Kimga')} autoComplete="off" maxLength={150} value={kim} onChange={(e) => { setKim(e.target.value); setTanlangan(null); setTaklif(true); ozgar(); }} /></label>
              {takliflar.length > 0 && <ul className="m-0 mt-1 flex list-none flex-col gap-1 p-0" data-testid="kim-taklif">{takliflar.map((x) => <li key={`${x.kontragentId ?? 'x'}:${x.nom}`}><button type="button" onClick={() => { setKim(x.nom); setTanlangan(x.kontragentId); setTaklif(false); ozgar(); }} className="flex min-h-11 w-full items-center justify-between gap-2 rounded-[var(--radius-md)] bg-surface-2 px-3 text-left text-[15px] text-text"><span className="min-w-0 break-words">{x.nom}</span><span className="shrink-0 text-[12px] text-text-dim">{x.kontragentId == null ? t('xodim') : t('kontragent')}</span></button></li>)}</ul>}
              {h?.kontragent_analitika && kontragentId == null && <p className="m-0 mt-1 text-[13px] text-warn">{t('Ro‘yxatdan kontragentni tanlang: aks holda bu to‘lov uning qarzidan ayirilmaydi.')}</p>}
              {royxat.kesildi && <p className="m-0 mt-1 text-[13px] text-text-dim">{t('Ro‘yxat to‘liq emas. Topilmasa, nomini to‘liq yozing.')}</p>}
            </div>
            <label className="block"><span className={yorliq}>{t('Asos')}</span><input className={maydon} aria-label={t('Asos')} maxLength={200} value={asos} onChange={(e) => { setAsos(e.target.value); ozgar(); }} /></label>
            <label className="block"><span className={yorliq}>{t('Sana')}</span><input type="date" className={maydon} aria-label={t('Sana')} min={kunOldin(3)} max={bugun()} value={sana} onChange={(e) => { setSana(e.target.value); ozgar(); }} /></label>
            {xato && <p role="alert" className="m-0 text-[15px] text-danger">{xato}</p>}
            <Katta asosiy type="submit" disabled={band || !son || !hisob || !sana}>{band ? t('Saqlanmoqda…') : kirim ? t('Kirimni yozish') : t('Chiqimni yozish')}</Katta>
          </form>}
    </ModalOyna>
  );
}
