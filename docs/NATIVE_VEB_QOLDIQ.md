# Ilovada qolgan veb sahifalar

Android va Windows ilovasi qaysi joyda hali sayt sahifasini ichkarida ochadi, nega va o'rniga nima bor. Tartib: quruvchi (prorab, PTO, rahbar) qanchalik tez-tez ishlatishi bo'yicha.
Ishlatilish chastotasi o'lchanmagan, rollarning kundalik ishiga qarab baholangan. Manba: `AsbobKatalog.NATIV`, `ModuleCatalog`, `QobiqReestr`, `LocalVebOch`, `openWebSigned`.

## Endi o'z ekrani ochiladi

| Joy | Oldin | Hozir |
|---|---|---|
| Asboblar → Qurilish maydoni | Android: veb | `MaydonScreen` (Bugun, Hafta, Brigada, Remark, Jurnal). Ekran bor edi, plitkaga ulanmagan edi |
| Asboblar → Tabel | ikkalasida veb | Xodimlar ekranining «Tabel» bo'limi |
| Asboblar → Ish haqi | ikkalasida veb | Xodimlar ekranining «Ish haqi» bo'limi |
| Asboblar → Foto-dalil | Android: faqat kamera, olingan suratlarni ko'rib bo'lmasdi | `FotoLentaScreen`: obyekt fotolari, sana/razdel/oy bo'yicha; suratga olish bir bosishda |
| `/admin/haydovchi` havolasi | veb | `HaydovchiScreen` |
| QR natijasidagi amal | tashqi brauzer | ilova ichida (o'z ekrani bo'lsa o'sha, bo'lmasa kirilgan sahifa) |
| Suhbatlar (`/admin/suhbatlar`): ro'yxat, suhbat oynasi, yangi suhbat | Android: veb; Windows: faqat matn | ikkalasida o'z ekrani: qadalgan, arxiv, qidiruv, qoralama, javob, rasm/fayl, hujjat kartasi, o'qilgan belgisi, yuborilmaganlar navbati. Saytda qolgani: taklif havolasi, tahrir/o'chirish, reaksiya, uzatish, xabar ichidan qidirish, hujjat biriktirish, ilova yopiqligida bildirishnoma |

## Hali veb

| # | Ekran | Qayerdan ochiladi | Nega veb | O'z ekrani uchun nima kerak |
|---|---|---|---|---|
| 2 | Parametrli havolalar | «Sizdan kutilmoqda», bildirishnoma, Nazorat qatorlari | aniq yozuvni ochadigan havola (`?akt=…`) o'z ekraniga parametr bermaydi | har ekran uchun «shu yozuvni och» parametri |
| 3 | Ish grafigi, remark tafsiloti, kunlik hisobot havolalari | Qurilish maydoni ichidagi tugmalar | tahrir faqat saytda | grafik uchun o'qish ekrani; remark yozuvi shlyuzda bor |
| 4 | Yashirin ishlar: zakazchikka yuborish, chizma, sinov so'rovi | Yashirin ishlar | yuborish (`taqdim_yarat`) qurilmada ataylab yopiq | server qoidasi o'zgarmaguncha saytda qoladi |
| 5 | Taqdimlar: yuborish va qaror | Bitim kabineti | `taqdim_yarat`, `qaror` qurilmada ataylab yopiq | o'sha |
| 6 | Smeta studiyasi, Smeta versiyasi | Asboblar | katta jadval va import; telefonda o'qish ko'rinishi loyihalanmagan | faqat o'qish ko'rinishidan boshlash |
| 7 | Nakopitelniy va F-3 (sayt sahifasi) | Asboblar → F-3 | F-3 yozuvi saytda; ko'rish «Moliya» va «Nakopitelniy» ekranlarida bor | yozuv yo'li uchun step-up |
| 8 | Ta'minot nazorati | Asboblar, Nazorat | narx tarixi hisoboti faqat saytda | shlyuzda yo'l ochish va umumiy Nazorat chizuvchisi |
| 9 | Solishtiruv, Kontragentlar | Asboblar | ro'yxat API bor, ilova ekrani yo'q | umumiy ro'yxat ekrani |
| 10 | Logistika (yuk birjasi) | Logistika bo'limi, Asboblar → Transport | haydovchi reysi (liniyaga chiqish, taklifni qabul/rad, tarix), «Yuk buyurtma» va logist doskasi ilovada; xarita, takliflarni qabul qilish va manzillar daftarini tahrirlash saytda; `/api/logistika` qurilmaga ochilmagan (egasi qarori) | shlyuzga o'qish amallari, keyin xarita |
| 11 | Subpudrat, tender, kabinetlardagi «saytda» tugmalari | Kabinetlar | smeta daraxtidan tanlash, Excel bayonnoma | daraxt tanlagich |
| 12 | Kompaniya sozlamalarining bir qismi | Kompaniya | kam ishlatiladigan bo'limlar (`QobiqKompaniya.Yol.VEB`) | talabga qarab |
| 13 | Maxfiylik, Token bo'limlari | Android → Men | Windows'da o'z ekrani bor, Androidda yo'q | ui-common dagi ekranni ulash |
| 14 | Ish haqi Excel vedomosti | Xodimlar | fayl saytda yasaladi | shlyuz orqali yuklab olish |
| 15 | Token sotib olish | Obuna oynasi | to'lov sahifasi | saytda qoladi |
| 16 | Hisobni o'chirish | Men | tashqi sahifa | saytda qoladi |

AI vositalari (Asboblardagi `ai-*`) veb emas: ular Jarvis oynasini ochadi.

## Ichki veb sahifa qanday ishlaydi

- Kirish: bir martalik bilet (`/api/mobil/web-bilet`) — odam qayta kirmaydi.
- Rasm va fayllar shu sessiya bilan olinadi. Server har so'rovda qurilma tirikligini tekshiradi; endi parallel so'rovlar bitta tekshiruvni bo'lishadi. Baza bir lahza javob bermasa 503 qaytadi (sahifa qayta yuklanmaydi), 401 faqat qurilma haqiqatan uzilganda.
- Foto bosilganda ochiladi (`&korish=1`, faqat jpeg/png/webp/gif), yuklab olish alohida tugma.
- Ikki sahifa ketma-ket ochilsa, birinchisi yopilishi ikkinchisining kirishini o'chirmaydi.
