/** To'xtalish sabab va javobgarlarining rasmiy hujjatdagi (rus) nomlari — kunlik hisobot va da'vo xulosasi uchun bitta manba. */
import type { Javobgar, ProstoySabab } from './maydon';

export const PROSTOY_RU: Record<ProstoySabab, string> = { ob_havo: 'Погодные условия', material_yoq: 'Отсутствие материала', front_yoq: 'Нет фронта работ', texnika: 'Техника', buyurtmachi: 'По вине заказчика', boshqa: 'Прочее' };
export const JAVOBGAR_RU: Record<Javobgar, string> = { pudratchi: 'подрядчик', buyurtmachi: 'заказчик', yetkazuvchi: 'поставщик', subpudratchi: 'субподрядчик', tabiat: 'форс-мажор', nomalum: 'не определён' };
