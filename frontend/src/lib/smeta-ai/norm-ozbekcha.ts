/**
 * O'zbekcha (lotin yoki kirill) yoki aralash ish yozuvi -> ruscha normativ ibora. Lug'at va transliteratsiya, AI yo'q.
 *
 * Normativ kutubxona nomlari ruscha, smetachi esa «Polga keramogranit yotqizish», «Деворларни суваш» deb yozadi. Oldin bunday qatorning
 * so'zlari umuman qidiruvga tushmasdi («mos topilmadi»). Bu yerda:
 *   1. iboralar («osma shift» -> подвесной потолок), keyin so'zlar (o'zak bo'yicha) ruscha normativ so'zlarga o'giriladi;
 *   2. lug'atda yo'q ruscha o'zlashma («opalubka», «polipropilen») harfma-harf kirillga o'tkaziladi;
 *   3. ish fe'li (o'rnatish, yotqizish, buzish …) norma nomidagidek iboraning boshiga chiqariladi.
 * Norma kodini tanlamaydi: faqat qidiruv iborasini beradi, qolganini umumiy saralash hal qiladi.
 */
import { qidiruvKaliti } from '../../i18n/lotin-kirill';

/** Ko'p so'zli iboralar (qidiruv kaliti ko'rinishida: lotin, kichik harf, apostrofsiz). Tartib: aniqrog'i oldin. */
const IBORA: Array<[RegExp, string]> = [
  [/\b(?:issiqlik trass|teplotrass|issiklik trass)\w*/g, ' прокладка трубопроводов в непроходном канале тепловых сетей '], [/\bparda devor\w*/g, ' перегородок '], [/\byarim gisht\w*/g, ' в 1/2 кирпича из кирпича '], [/\barmatura(?:siz|cis)\w*/g, ' неармированных '],
  [/\b(?:gisht|gishtli) devor\w* (?:orasiga|ichiga) armatur\w*|\bgisht terishda (?:setka|armatura)\w*/g, ' армирование кладки стен '], [/\bqurilish (?:musor|chiqindi)\w*/g, ' строительного мусора '],
  [/\bpustotka\w*/g, ' панелей перекрытий '], [/\b(?:yopma|yepma) plit\w*/g, ' панелей перекрытий '], [/\bikki tomon\w*|\b2 tomon\w*/g, ' с опиранием на две стороны '], [/\b(?:beton |temirbeton )?halqa\w*/g, ' круглых колодцев из сборного железобетона '],
  [/\b(?:suvli|nam|hol|xol) (?:yer|tuproq|grunt|joy)\w*|\bsizot suv\w*/g, ' в грунтах мокрых '], [/\b(?:quruq|kuruk) (?:yer|tuproq|tuprok|grunt)\w*/g, ' в грунтах сухих '], [/\b(?:suv|suvga) (?:singmas|shimilmas|otmas)\w*/g, ' противофильтрационного '],
  [/\b(?:namga chidamli|namlik otmaydigan|germetik)\w*/g, ' уплотненный '], [/\b(?:gaz plit)\w*/g, ' ~ornat газовых плит бытовых '], [/\b4 konf\w*/g, ' четырехкомфорочных '], [/\b2 konf\w*/g, ' двухкомфорочных '], [/\b(?:qora|kora) (?:truba|quvur)\w*/g, ' трубопроводов из стальных водогазопроводных неоцинкованных труб '],
  [/\b(?:juda kuchaytirilgan|vus)\b/g, ' весьма усиленной антикоррозионной '], [/\bnovbatdagi (?:qavat|kavat)\w*|\bkeyingi (?:qavat|kavat)\w*|\bqoshimcha bitta (?:pastki )?(?:qavat|kavat)\w*/g, ' последующий слой на каждый последующий добавлять '], [/\b(?:suv sep|suv quy|suv kuy)\w*/g, ' полив водой '],
  [/\b(?:unumdor|osimlik|usimlik|qora) (?:tuproq|tupro)\w*/g, ' растительного грунта растительной земли '], [/\b(?:suv tushadigan|suv oqadigan)\b/g, ' водосточные водосбросных '], [/\baloqa (?:kabel|kanal)\w*/g, ' связи '],
  [/\b(?:ohak|oxak) bilan (?:oq|ok)\w*/g, ' ~boya известковая водными составами '], [/\b(?:bir|1) xil rang\w*|\bbir rang\w*/g, ' одноцветных '], [/\bchuqur singad\w*/g, ' глубокого проникновения '], [/\bizolyatsiyali truba\w*/g, ' трубопроводов в изоляции '],
  [/\bosma (?:shift|potolok)\w*/g, ' потолок подвесной '],
  [/\bqalinlig\w* qoshimcha\b|\bqoshimcha qalinlig\w*/g, ' на каждые изменения толщины добавлять '], [/\bfasad\w* (?:uteplen|issiq|izol)\w*/g, ' наружной теплоизоляции зданий по утеплителю фасад '],
  [/\bissiqlik izol\w*/g, ' теплоизоляция '], [/\bissiq[ -]sovuq suv\w*/g, ' холодной и горячей воды '], [/\bsovuq suv\w*/g, ' холодное водоснабжение '], [/\bissiq suv\w*/g, ' горячее водоснабжение '],
  [/\b(?:ichki )suv (?:quvur|truba)\w*/g, ' внутренних трубопроводов водоснабжения '], [/\bsuv (?:quvur|truba)\w*/g, ' трубопроводов водоснабжения '],
  [/\bsuv taminot\w*/g, ' водоснабжение '], [/\bhavo (?:quvur|yol)\w*/g, ' воздуховод '], [/\bhavo chiqar\w*/g, ' воздухоспускник '],
  [/\bqayta kom\w*/g, ' ~zasyp '], [/\borqaga kom\w*/g, ' ~zasyp '], [/\bkomib tashla\w*/g, ' ~zasyp '],
  [/\bolib tashla\w*/g, ' ~buz '], [/\b(?:sokib|suqib|kochirib|yechib|echib|sindirib|ajratib) (?:ol|tashla|qoy)\w*/g, ' ~buz '], [/\bolib (?:qoy|kuy|tashla)\w*/g, ' ~buz '], [/\bkochirib ol\w*/g, ' ~buz '], [/\bbuzib tashla\w*/g, ' ~buz '], [/\bchiqarib tashla\w*/g, ' ~tash '], [/\bolib chiq\w*/g, ' ~tash '], [/\bolib ket\w*/g, ' ~tash '],
  [/\b(?:qurilish )?(?:musor|chiqindi|axlat)\w*/g, ' строительного мусора '], [/\bqum[- ]shagal\w*/g, ' песчано-гравийной смеси '], [/\bsement[- ]qum\w*/g, ' цементно-песчаный '], [/\bqum[- ]sement\w*/g, ' цементно-песчаный '],
  [/\btemir[- ]?beton\w*/g, ' железобетонный '], [/\bj\/?b\b/g, ' железобетонный '], [/\bqol bilan\b/g, ' вручную '], [/\bqolda\b/g, ' вручную '], [/\bkulda\b/g, ' вручную '],
  [/\byogoch taxta\w*/g, ' дощатый '], [/\bpol osti\w*/g, ' под полы '], [/\bdevor qogoz\w*/g, ' обои '], [/\bgul qogoz\w*/g, ' обои '], [/\bsuv emulsiya\w*/g, ' водоэмульсионный '], [/\bvodoemuls\w*/g, ' водоэмульсионный '],
  [/\bkozi ojiz\w*/g, ' тактильный '], [/\bsanitariya texnika\w*/g, ' санитарных приборов '],
  [/\b(?:bir|1) qavatli\b/g, ' одноэтажный '], [/\bkop qavatli\b/g, ' многоэтажный '], [/\b(?:ikki|2) qavatli\b/g, ' двухэтажный '],
  [/\b(?:bir|1) (?:qavat|qatlam)\w*/g, ' в один слой '], [/\b(?:ikki|2) (?:qavat|qatlam)\w*/g, ' в два слоя '], [/\b(?:uch|3) (?:qavat|qatlam)\w*/g, ' в три слоя '],
  [/\b(\d+) (?:marta|bor)\b/g, ' за $1 раза '], [/\bikki marta\b/g, ' за 2 раза '], [/\b(\d+)[- ](?:jilali|tolali)\b/g, ' $1-жильный '],
];

/** O'zak (so'z boshi) -> ruscha normativ so'zlar. `~x` — ish fe'li (bosh so'z), FEL jadvalida hal bo'ladi. '' — qidiruvga keraksiz so'z. */
const SOZ: Array<[string, string]> = [
  // fe'llar
  ['nasip', 'насыпей'], ['kotarma', 'насыпей'], ['tosha', '~yotqiz'], ['yuklash', '~yukla'], ['yuklan', '~yukla'], ['ortish', '~yukla'], ['ortiqcha', 'лишнего'], ['ortib', 'лишнего'], ['pustot', 'пустотных'], ['ppu', 'пенополиуретана в изоляции'], ['kanal', 'канале'], ['plyonk', 'полиэтиленовой пленки экрана'], ['plenk', 'полиэтиленовой пленки экрана'], ['fillt', 'фильтров'], ['filtr', 'фильтров'], ['videoreg', 'видеозаписывающее видеорегистратор'],
  ['otliv', 'обделок отливов наружные подоконники'], ['poyasok', 'пояски'], ['suvok', '~suva'], ['kopla', '~qopla'], ['kuyish', '~quy'], ['kuyib', '~quy'], ['quduk', 'колодцев'], ['kudug', 'колодцев'], ['kuduk', 'колодцев'], ['qudug', 'колодцев'], ['kavat', 'слой'], ['kopqavat', 'многоэтажный'], ['teshik', 'отверстий'], ['teshish', 'пробивка отверстий'], ['karkasli', 'каркасных'], ['yuzasi', 'поверхностей'], ['yuza', 'поверхностей'],
  ['yer osti', 'подземных'], ['qovurg', 'ребрами'], ['rebra', 'ребрами'], ['yuqoriga', 'вверх'], ['yukoriga', 'вверх'], ['tepaga', 'вверх'], ['tag', 'днищ'], ['tubi', 'днищ'], ['vigreb', 'выгреба'], ['tonnel', 'тоннелей'], ['yuriladigan', 'проходных'], ['hovuz', 'бассейнов'], ['basseyn', 'бассейнов'], ['qiyalig', 'откосах насыпи'], ['kiyalik', 'откосах насыпи'], ['qiyalik', 'откосах насыпи'], ['lotok', 'лотков'], ['nov', 'лотков'],
  ['kley', 'на клее'], ['yelim', 'на клее'], ['elim', 'на клее'], ['qorishma', 'растворе'], ['korishma', 'растворе'], ['rulon', 'рулонными материалами'], ['naqshsiz', 'без рисунка'], ['naqsh', 'с рисунком'], ['rangsiz', 'неокрашенной'], ['rang', 'цветной'], ['terrats', 'терраццо мозаичных'], ['mozaik', 'мозаичных'], ['bituminol', 'битуминоль мастике'], ['akril', 'акриловыми'], ['yopqich', 'крышек'], ['lyuk', 'люков'], ['qopqoq', 'крышек'], ['toʻr', 'сетки'], ['tur', 'сеток'], ['tor', 'сеток'], ['ora', ''], ['orasiga', 'между'],
  ['rubilnik', 'рубильник'], ['avtomatika', 'автоматики'], ['faza', 'фазный'], ['kanaliz', 'канализации'], ['gaz', 'газоснабжения'], ['schetchik', 'счетчиков'], ['texnika', 'механизированным способом'], ['mexanizm', 'механизированным способом'], ['pog\'on', '1 м'], ['qozi', 'лежни'], ['ustqurma', 'надстройки'], ['parapet', 'парапетов'], ['cho\'ktir', 'осадка'], ['shag', 'шаг'], ['minora', 'мачты'], ['ustunch', 'столбов'], ['devorcha', 'перегородок'], ['toqich', 'ниш'], ['peremichk', 'перемычек'], ['podokonnik', 'подоконников'], ['svay', 'свай'], ['qoziq', 'свай'],
  ['asbest', 'асбестоцементных'], ['bitumli', 'битумной'], ['praymer', 'праймером огрунтовка'], ['zanglamas', 'нержавеющей'], ['zang', 'ржавчины очистка'], ['yuvinish', 'умывальников'], ['hojatxona', 'туалетных'], ['oshxona', 'моек кухонных'], ['moyka', 'моек'], ['ventilyator', 'вентиляторов'], ['difuzor', 'диффузоров'], ['diffuzor', 'диффузоров'], ['gidrant', 'гидрантов'], ['yongʻin', 'пожарных'], ['hovli', 'дворовых'], ['bolalar', 'детских площадок'], ['maydon', 'площадок'], ['skameyka', 'скамеек'], ['urna', 'урн'], ['toʻsin', 'балок'],
  ['ornat', '~ornat'], ['oʻrnat', '~ornat'], ['qoyish', '~ornat'], ['qoyib', '~ornat'], ['qoyil', '~ornat'], ['montaj', '~montaj'], ['osish', '~ornat'], ['osib', '~ornat'], ['demontaj', '~buz'], ['razbork', '~buz'], ['buzish', '~buz'], ['buzib', '~buz'], ['buzil', '~buz'], ['sokish', '~buz'], ['kochir', '~buz'], ['kuchir', '~buz'], ['yechish', '~buz'], ['yechib', '~buz'], ['echish', '~buz'], ['sindir', '~buz'], ['olish', '~buz'], ['ajratib ol', '~buz'], ['sokib', '~buz'], ['sokil', '~buz'],
  ['yotqiz', '~yotqiz'], ['yotkiz', '~yotqiz'], ['tosha', '~qopla'], ['qoplash', '~qopla'], ['qoplam', 'покрытие'], ['qoplan', '~qopla'], ['koplash', '~qopla'], ['yopishtir', '~yotqiz оклеечный'],
  ['quyish', '~quy'], ['quyma', 'литой монолитный'], ['quyil', '~quy'], ['quyib', '~quy'], ['betonlash', '~quy бетонный'], ['terish', '~ter'], ['terib', '~ter'], ['teril', '~ter'],
  ['qazish', '~qaz'], ['qazib', '~qaz'], ['qazil', '~qaz'], ['kovla', '~qaz'], ['komish', '~zasyp'], ['toldir', '~zasyp'], ['zichla', '~zich'], ['shibba', '~zich'], ['trambov', '~zich'],
  ['tekisla', 'выравнивание'], ['suvash', '~suva'], ['suvoq', '~suva'], ['shtukatur', '~suva'], ['boyash', '~boya'], ['boyoq', '~boya'], ['boyal', '~boya'], ['buyash', '~boya'], ['krask', '~boya'], ['bitum', 'битумный'],
  ['shpakl', '~shpat'], ['shpatl', '~shpat'], ['gruntov', '~grunt'], ['astar', '~grunt'], ['surtish', 'обмазочный'], ['surtma', 'обмазочный'], ['surish', '~sur'], ['tashish', '~tash'], ['tashib', '~tash'], ['vivoz', '~tash'],
  ['yuklash', 'погрузка'], ['ortish', 'с погрузкой'], ['kesish', '~kes'], ['kesib', '~kes'], ['tozala', '~toza'], ['yuvish', 'промывка'], ['almashtir', '~smena'], ['tamir', 'ремонт'], ['remont', 'ремонт'], ['tortish', '~tort'], ['otkaz', '~tort'], ['boglash', '~ornat'], ['toqish', '~ornat'],
  ['ulash', 'присоединение'], ['ulab', 'с подводкой'], ['payvand', 'сварка'], ['svark', 'сварка'], ['payka', 'на сварке'], ['burgula', 'бурение'], ['teshik', 'отверстий пробивка'], ['ekish', '~ek'], ['sepish', 'розлив'], ['yigish', '~montaj'], ['yasash', '~yasa'], ['tayyorla', '~yasa'], ['sinov', 'испытание'], ['sinash', 'испытание'], ['qurish', '~qil'], ['barpo', '~qil'],
  ['tashlab', 'в отвал'], ['tashlash', 'в отвал'], ['chetga', ''], ['qilish', '~qil'], ['qilib', ''], ['yopish', '~yop'], ['solish', '~yotqiz'], ['solib', ''], ['ishlar', ''], ['ishi', ''],
  // konstruksiya va joy
  ['fundament', 'фундамент'], ['poydevor', 'фундамент'], ['lentali', 'ленточный'], ['lenta', 'ленточный'], ['stolbchat', 'столбчатый фундаментов-столбов'], ['devor', 'стен'], ['shift', 'потолков'], ['potolok', 'потолков'], ['peregorod', 'перегородок'], ['toʻsiq', 'перегородок'], ['tosiq', 'ограждение'], ['tosig', 'ограждение'], ['ustun', 'колонн'], ['kolonn', 'колонн'], ['tosin', 'балок'], ['balka', 'балок'], ['rigel', 'ригелей'],
  ['yopma', 'перекрытий'], ['perekrit', 'перекрытий'], ['perekryt', 'перекрытий'], ['zinapoya', 'лестниц'], ['pillapoya', 'ступеней'], ['zina', 'лестниц ступеней'], ['narvon', 'лестниц'], ['stupen', 'ступеней'], ['tom', 'кровель'], ['tomga', 'кровель'], ['tomni', 'кровель'], ['krovl', 'кровель'], ['kravl', 'кровель'], ['deraza', 'оконных блоков'], ['oyna', 'стекол остекление'], ['eshik', 'дверных блоков дверей'],
  ['pol', 'полов'], ['polga', 'покрытий полов'], ['polni', 'полов'], ['yer', 'грунта'], ['tuproq', 'грунта'], ['tuprog', 'грунта'], ['grunt', 'грунта'], ['handaq', 'траншей'], ['transhey', 'траншей'], ['kotlovan', 'котлованов'], ['chuqur', 'ям'], ['pazux', 'пазух котлованов'], ['quduq', 'колодцев'], ['kolodets', 'колодцев'], ['fasad', 'фасадов'], ['sokol', 'цоколя'], ['otkos', 'откосов'], ['proyom', 'проемов'], ['otmostk', 'отмостки'], ['yolak', 'дорожек тротуаров'], ['yol', 'дорожных'], ['trotuar', 'тротуаров'], ['bordyur', 'бортовых камней'], ['bardyur', 'бортовых камней'], ['perila', 'ограждение перилами'], ['panjara', 'решеток ограждение'], ['darvoza', 'ворот'], ['ayvon', 'веранды'], ['korkas', 'каркас'], ['karkas', 'каркас'], ['opora', 'опор'], ['stolba', 'опор столбов'],
  // materiallar
  ['gisht', 'кирпич из кирпича'], ['kirpich', 'кирпич из кирпича'], ['gazoblok', 'из газобетонных блоков'], ['gazobeton', 'из газобетонных блоков'], ['penoblok', 'из пенобетонных блоков'], ['shlakoblok', 'из шлакобетонных блоков'], ['blok', 'блоков'], ['podbeton', 'бетонной подготовки'], ['beton', 'бетонный'], ['armatur', 'арматуры'], ['setka', 'сетки'], ['qolip', 'опалубки'], ['opalub', 'опалубке'], ['sement', 'цементный'], ['tsement', 'цементный'], ['qum', 'песок песчаный'], ['shagal', 'гравий гравийный'], ['graviy', 'гравием'], ['shcheben', 'щебень щебеночный'], ['sheben', 'щебень щебеночный'], ['tosh', 'камень каменный'],
  ['keramogranit', 'керамогранитных плиток керамического гранита'], ['kafel', 'керамических глазурованных плиток'], ['plitka', 'плиток'], ['plita', 'плит'], ['granit', 'гранитными плитами'], ['mramor', 'мраморных плит'], ['marmar', 'мраморных плит'], ['travertin', 'травертином'], ['laminat', 'ламинированного покрытия'], ['parket', 'паркетных'], ['linoleum', 'линолеума'], ['nalivn', 'наливных'], ['kovrolin', 'ковровых'], ['taktil', 'тактильный'], ['bruschat', 'брусчатки тротуарной плитки'], ['asfalt', 'асфальтобетонных'],
  ['gipsokarton', 'гипсокартонными листами'], ['gkl', 'гипсокартонными листами'], ['armstrong', 'армстронг подвесных'], ['reech', 'реечных'], ['alyukobond', 'алюпан алюминиевых композитных панелей'], ['alukobond', 'алюпан алюминиевых композитных панелей'], ['alyupan', 'алюпан'], ['alyumin', 'алюминиевых'], ['profnastil', 'профилированного листа профнастила'], ['shifer', 'асбестоцементных листов'], ['cherepits', 'черепицы'], ['tunuka', 'листовой стали'], ['list', 'листов'], ['yogoch', 'деревянный'], ['taxta', 'деревянный досок'], ['brus', 'брусьев'], ['obreshyotk', 'обрешетки'], ['obreshetk', 'обрешетки'], ['stropil', 'стропил'], ['fanera', 'фанеры'],
  ['temir', 'металлических стальных'], ['metall', 'металлических'], ['polat', 'стальных'], ['stal', 'стальных'], ['chugun', 'чугунных'], ['choyan', 'чугунных'], ['otsinkov', 'оцинкованных'], ['mis', 'медных'], ['plastik', 'пластиковых ПВХ'], ['plasmass', 'пластмассовых'], ['pvx', 'поливинилхлоридных ПВХ'], ['pvc', 'поливинилхлоридных ПВХ'], ['ppr', 'полипропиленовых'], ['polietilen', 'полиэтиленовых'], ['polipropilen', 'полипропиленовых'], ['shisha', 'стекла'], ['rezin', 'резиновых'], ['kauchuk', 'вспененного каучука'], ['epoksid', 'эпоксидной'],
  ['uteplen', 'теплоизоляция утепление'], ['uteplit', 'теплоизоляция'], ['minvata', 'минераловатными плитами'], ['mineral', 'минераловатными'], ['penoplast', 'пенополистирола'], ['penopleks', 'пенополистирола'], ['paxta', 'ватными'], ['gidroizol', 'гидроизоляция'], ['paroizol', 'пароизоляция'], ['ruberoid', 'рулонных рубероид'], ['mastik', 'мастика'], ['styajka', 'стяжек'], ['stajka', 'стяжек'], ['plintus', 'плинтусов'], ['karniz', 'карнизов'], ['oboy', 'обоями'], ['emulsiya', 'водоэмульсионными'], ['emal', 'эмалью'], ['lak', 'лаком'], ['maslyan', 'масляными составами'], ['moyli', 'масляными составами'],
  // muhandislik
  ['quvur', 'трубопроводов труб'], ['truba', 'трубопроводов труб'], ['kanalizats', 'канализации'], ['oqava', 'канализации'], ['vodoprovod', 'водоснабжения'], ['isitish', 'отопления'], ['isitgich', 'нагревателей'], ['otoplen', 'отопления'], ['radiator', 'радиаторов'], ['batareya', 'радиаторов'], ['qozon', 'котлов'], ['kotyol', 'котлов'], ['kotel', 'котлов'], ['nasos', 'насосов'], ['boyler', 'водонагревателей'], ['ventil', 'вентилей'], ['kran', 'кранов'], ['zadvijk', 'задвижек'], ['klapan', 'клапанов'], ['unitaz', 'унитазов'], ['umivalnik', 'умывальников'], ['rakovina', 'умывальников'], ['vanna', 'ванн'], ['dush', 'душевых'], ['poddon', 'поддонов'], ['trap', 'трапов'], ['smesitel', 'смесителей'], ['aralashtirgich', 'смесителей'], ['polotensesush', 'полотенцесушителей'], ['schyotchik', 'счетчиков'], ['hisoblagich', 'счетчиков'], ['bak', 'баков'], ['bosim', 'давления'],
  ['ventilyats', 'вентиляции'], ['konditsioner', 'кондиционеров'], ['reshetk', 'решеток'], ['zont', 'зонтов'], ['kabel', 'кабель'], ['sim', 'провод'], ['simlar', 'провод'], ['simni', 'провод'], ['provod', 'провод'], ['lapsha', 'провод двух- и трехжильный с разделительным основанием'], ['gruppav', 'групповых'], ['reshotk', 'решеток'], ['ventshaxt', 'вентиляционных шахт'], ['gofra', 'гофрированная'], ['shitok', 'щитки'], ['shchit', 'щит'], ['shkaf', 'шкаф'], ['rozetk', 'розетка штепсельная'], ['viklyuchatel', 'выключатель'], ['vklyuchatel', 'выключатель'], ['chiroq', 'светильник'], ['svetilnik', 'светильник'], ['lampa', 'светильник'], ['projektor', 'прожектор'], ['zazemlen', 'заземляющий заземлитель'], ['yerga ula', 'заземляющий'], ['datchik', 'датчик извещатель'], ['kamera', 'камера'], ['avtomat', 'автомат выключатель'], ['priyomn', 'приемно'], ['kontroln', 'контрольный'], ['pojar', 'пожарных'], ['yongin', 'пожарных'], ['signaliz', 'сигнальные сигнализации'], ['shleyf', 'лучей'],
  // mashina va sharoit
  ['ekskavator', 'экскаваторами'], ['buldozer', 'бульдозерами'], ['samosval', 'автомобили-самосвалы'], ['mashina', 'автомобили'], ['kovsh', 'с ковшом вместимостью'], ['avtomobil', 'автомобилем'], ['tashqi', 'наружных'], ['tashkari', 'наружных'], ['tashqari', 'наружных'], ['ichki', 'внутренних'], ['ichkari', 'внутренних'], ['ichidan', 'в проложенных'], ['ichida', ''], ['yengil', 'легких'], ['ogir', 'тяжелых'], ['oddiy', 'простая'], ['yaxshilangan', 'улучшенная'], ['sifatli', 'высококачественная'], ['yangi', ''], ['eski', 'старой'], ['tayyor', 'готовых'], ['yassi', 'плоских'], ['yupqa', 'тонкой'], ['qalin', 'толщиной'], ['baland', 'высотой'], ['chuqurlig', 'глубиной'], ['kenglig', 'шириной'], ['diametr', 'диаметром'], ['uzunlig', 'длиной'], ['masofa', 'на расстояние'], ['guruh', 'группа'], ['toifa', 'группа'], ['qoshimcha', 'добавлять на каждые последующие'], ['gacha', 'до'], ['katta', 'более'], ['ortiq', 'более'], ['kam', 'менее'],
  ['daraxt', 'деревьев'], ['kochat', 'саженцев деревьев'], ['buta', 'кустарников'], ['maysa', 'газонов'], ['gazon', 'газонов'], ['gulzor', 'цветников'], ['bino', 'зданий'], ['uy', 'зданий'], ['xona', 'помещений'], ['komponent', 'компонентной'],
  // yordamchi so'zlar
  ['bilan', ''], ['uchun', ''], ['va', ''], ['dan', ''], ['ustidan', 'по'], ['ustiga', 'по'], ['ustki', 'верхний'], ['pastki', 'нижний'], ['pastdan', ''], ['korinish', ''], ['kerak', ''], ['kiradi', ''], ['yaratish', ''], ['uni', ''], ['hamma', ''], ['barcha', ''], ['joyi', ''], ['tagiga', 'под'], ['ostiga', 'под'], ['yon', 'боковая'], ['metri', '1 м'],
];
const SOZ_UZUN = [...SOZ].sort((a, b) => b[0].length - a[0].length);
/** Qisqa o'zaklar faqat butun so'z yoki kelishik qo'shimchasi bilan (aks holda «pol» «polipropilen» ni, «sim» «simmetrik» ni tortadi). */
const QOSHIMCHA = /^(?:lar|ni|ga|da|dan|ning|i|si|imiz|lari|larni|larga|larda|lariga|larini|larning|li|lik|sini|siga|ini|iga|dagi|gi)?$/;

/** Fe'l -> ob'ektga qarab normativ bosh so'z. */
type Fel = (matn: string) => string;
const FEL: Record<string, Fel> = {
  buz: () => 'Разборка', tash: () => 'Перевозка автовозка грузов автомобилем', yukla: () => 'Погрузка', smena: () => 'Смена', zasyp: () => 'Засыпка', zich: () => 'Уплотнение', qaz: () => 'Разработка грунта', sur: () => 'Перемещение',
  suva: t => (/теплоизоляц/.test(t) ? 'Устройство с тонкой штукатуркой' : 'Штукатурка оштукатуривание'), boya: () => 'Окраска', shpat: () => 'Шпатлевка', grunt: () => 'Огрунтовка', ter: t => (/перегород/.test(t) ? 'Кладка' : 'Кладка'), toza: () => 'Очистка', kes: () => 'Резка раскрой', yasa: () => 'Изготовление', ek: () => 'Посадка', tort: () => 'Прокладка',
  quy: t => (/асфальт/.test(t) ? 'Устройство покрытий' : 'Устройство'), montaj: () => 'Монтаж', qil: () => 'Устройство',
  ornat: t => (/арматур|окон|двер|умывальн|унитаз|радиатор|вентил|кран|задвиж|клапан|трап|поддон|бак|регулятор|смесител|счетчик|насос|опор|решет/.test(t) ? 'Установка' : 'Установка монтаж'),
  yotqiz: t => (/труб|кабел|провод/.test(t) ? 'Прокладка укладка' : /ламинат|ламинирован/.test(t) ? 'Укладка' : 'Устройство покрытий'),
  qopla: t => (/полов/.test(t) && !/стен|ступен/.test(t) ? 'Устройство покрытий' : 'Облицовка'), yop: t => (/кровел|профил\p{L}*\s+лист/u.test(t) ? 'Устройство кровель' : 'Облицовка'),
};
/** Bir necha fe'l bo'lsa, ishni belgilaydigani bosh bo'ladi: «sokib olib tashlash», «quyib tekislash». */
const FEL_TARTIB = ['buz', 'smena', 'tash', 'zasyp', 'zich', 'qaz', 'yukla', 'suva', 'shpat', 'boya', 'grunt', 'ter', 'ek', 'kes', 'yasa', 'sur', 'toza', 'tort', 'yotqiz', 'qopla', 'yop', 'ornat', 'montaj', 'quy', 'qil'];

const IKKI: Array<[string, string]> = [['shch', 'щ'], ['sh', 'ш'], ['ch', 'ч'], ['yo', 'е'], ['yu', 'ю'], ['ya', 'я'], ['ye', 'е'], ['ts', 'ц']];
const BIR: Record<string, string> = { a: 'а', b: 'б', c: 'к', d: 'д', e: 'е', f: 'ф', g: 'г', h: 'х', i: 'и', j: 'ж', k: 'к', l: 'л', m: 'м', n: 'н', o: 'о', p: 'п', q: 'к', r: 'р', s: 'с', t: 'т', u: 'у', v: 'в', w: 'в', x: 'х', y: 'й', z: 'з' };
/** Lug'atda yo'q o'zlashma: lotin yozuvi -> ruscha harflar («polistirolbeton» -> полистиролбетон). */
export function ozlashmaKirill(w: string): string {
  let out = '';
  if (w[0] === 'e') { out = 'э'; w = w.slice(1); }
  for (let i = 0; i < w.length;) {
    const ik = IKKI.find(([l]) => w.startsWith(l, i));
    if (ik) { out += ik[1]; i += ik[0].length; continue; }
    out += BIR[w[i]] ?? w[i]; i++;
  }
  return out.replace(/ия?ц/g, 'иц').replace(/(\p{L})йа/gu, '$1я');
}

/** Faqat o'zbekchada uchraydigan belgilar: qo'shimchalar va lug'atdagi o'zbekcha o'zaklar (ruscha o'zlashmalar emas). */
const UZ_BELGI = /\b(?:devor|shift|yotqiz|ornat|quyish|qilish|qurish|terish|suvash|suvoq|boya|buzish|qazish|komish|qoplash|yopish|tashish|tortish|osish|qoyish|eshik|deraza|quvur|gisht|yogoch|temir|uchun|bilan|hamda|tuproq|poydevor|ustun|yopma|ichki|tashqi|qalinlig|balandlig|chuqurlig|tozalash|kesish|almashtir|tamirlash|sokish|zichlash|tekislash|qavat|qatlam)\w*|\w{4,}(?:larni|larga|larini|lariga|ning)\b/;
export function ozbekchami(matn: string): boolean {
  const lotin = (matn.match(/[a-z]/gi) ?? []).length, kir = (matn.match(/[а-яёўқғҳ]/gi) ?? []).length;
  if (/[қўғҳ]/i.test(matn)) return true;
  // Lotin harfli matn: bir-ikki tovar belgisi (KOMATSU) ruscha qatorni o'zbekcha qilmaydi.
  if (lotin > kir * 1.5 && lotin >= 4) return true;
  return UZ_BELGI.test(qidiruvKaliti(matn));
}

/** O'zbekcha qatordagi lug'atda yo'q ish fe'li («…lash», «…tirish»): ish yo'nalishi noma'lum, norma avtomatik tanlanmaydi. */
export function nomalumFel(matn: string): string | null {
  if (!ozbekchami(matn)) return null;
  let k = ` ${qidiruvKaliti(matn).replace(/[`´‘’ʻʼ']/g, '')} `;
  for (const [re] of IBORA) k = k.replace(re, ' ');
  const sozlar = k.split(/[^a-z]+/).filter(Boolean), top = (w: string) => SOZ_UZUN.find(([o]) => w.startsWith(o) && (o.length > 4 || QOSHIMCHA.test(w.slice(o.length))));
  if (normIborasi(matn) && sozlar.some(w => top(w)?.[1].includes('~'))) return null;
  return sozlar.find(w => w.length > 4 && /(?:ish|ash)(?:i|ni|ga)?$/.test(w) && !top(w)) ?? null;
}

/** Ruscha normativ ibora; o'zbekcha bo'lmagan matn uchun null. */
export function normIborasi(matn: string): string | null {
  if (!matn || !ozbekchami(matn)) return null;
  let k = ` ${qidiruvKaliti(matn).replace(/[`´‘’ʻʼ']/g, '')} `;
  k = k.replace(/(\d)\s*(?:sm|cm)\b/g, '$1 см').replace(/(\d)\s*mm\b/g, '$1 мм').replace(/(\d)\s*(?:kv\.?\s*m|m2)\b/g, '$1 м2').replace(/(\d)\s*(?:kub|m3)\w*/g, '$1 м3').replace(/(\d)\s*(?:tn|tonna)\w*/g, '$1 т').replace(/(\d)\s*kg\b/g, '$1 кг').replace(/(\d)\s*(?:km)\w*/g, '$1 км')
    .replace(/(\d)\s*(?:metr\w*|m)\b/g, '$1 м').replace(/(\d+)\s*(?:lik|li|talik)\b/g, 'диаметром $1 мм').replace(/\b(?:d|ø|ф|f)\s*[=-]?\s*(\d{2,4})\b/g, 'диаметром $1');
  for (const [re, ru] of IBORA) k = k.replace(re, ru);
  const fellar = new Set<string>(), qism: string[] = [];
  for (const xom of k.split(/[^\p{L}\p{N}~.,/х×-]+/u)) {
    const w = xom.replace(/^[.,/-]+|[.,/-]+$/g, '');
    if (!w) continue;
    if (w.startsWith('~')) { fellar.add(w.slice(1)); continue; }
    if (/^[\d.,х×/-]+$/.test(w) || /[а-я]/.test(w)) { qism.push(w); continue; }
    const s = SOZ_UZUN.find(([o]) => w.startsWith(o) && (o.length > 4 || QOSHIMCHA.test(w.slice(o.length))));
    if (s) { for (const x of s[1].split(' ')) if (x.startsWith('~')) fellar.add(x.slice(1)); else if (x) qism.push(x); continue; }
    if (w.length > 2) qism.push(ozlashmaKirill(w.length > 7 ? w.replace(/(?:larini|lariga|larni|larga|laridan|lari|lar|ning|dan|ga|da|ni)$/, '') : w));
  }
  const tana = qism.join(' ').replace(/\s+/g, ' ').trim();
  const fel = FEL_TARTIB.find(f => fellar.has(f));
  const bosh = fel ? FEL[fel](tana) : '';
  const out = `${bosh} ${tana}`.trim();
  return out.length >= 3 ? out : null;
}
