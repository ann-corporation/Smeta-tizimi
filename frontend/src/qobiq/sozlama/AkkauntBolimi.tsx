/** «Men» qatlamining akkaunt bo'limlari: MAVJUD components/akkaunt komponentlari (qayta yozilmagan). */
import { t } from '../../i18n/til';
import {
  BildirishnomaBolimi, KirishBolimi, KompaniyalarBolimi, KorinishBolimi, ModullarimBolimi, ProfilBolimi, XavfsizlikBolimi,
} from '../../components/akkaunt/Bolimlar';
import { DesktopBolimi } from '../../components/akkaunt/DesktopBolimi';
import { ImzoBolimi } from '../../components/imzo/KalitlarKarta';
import { QulfBolimi } from '../../qulf/QulfBolimi';

export default function AkkauntBolimi({ kod }: { kod: string }) {
  switch (kod) {
    case 'profil': return <ProfilBolimi />;
    case 'kirish': return <KirishBolimi />;
    case 'pin': return <QulfBolimi />;
    case 'seans': return <div className="flex flex-col gap-4"><XavfsizlikBolimi /><DesktopBolimi /></div>;
    case 'bildirish': return <BildirishnomaBolimi />;
    case 'imzo': return <ImzoBolimi />;
    case 'korinish': return <div className="flex flex-col gap-4"><KorinishBolimi /><ModullarimBolimi /></div>;
    case 'kompaniyalarim': return <KompaniyalarBolimi />;
    default: return <p className="text-[15px] text-text-dim">{t('Bu bo‘lim topilmadi.')}</p>;
  }
}