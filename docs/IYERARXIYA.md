# Loyiha › Shartnoma › Obyekt › Razdel

Egasi (23.12.2026): hamma joyda hamma narsa shu to'rt qavat bo'yicha ajralib ko'rinsin; bosh menyu va suhbat oynasida obyektlar bitta chalkash qatorda yotmasin.

## 1. Bugungi ma'lumot

| Bog'lanish | Qayerda | Turi | Izoh |
|---|---|---|---|
| Loyiha → kompaniya | `t2_loyiha.kompaniya_id` (`t2_loyiha_royxat`) | 1:N | |
| Shartnoma → loyiha | `t2_shartnoma.loyiha_id` | N:1, bo'sh bo'lishi mumkin | bo'sh — loyihasiz shartnoma |
| Obyekt → loyiha | `t2_obyekt.loyiha_id` | N:1, bo'sh bo'lishi mumkin | loyiha o'chsa bo'sh qoladi |
| Obyekt → asosiy shartnoma | `t2_shartnoma_bog` (`obyekt_id` yagona) | N:1 | trigger obyekt loyihasini shartnomadan to'ldiradi, boshqa loyihani rad etadi |
| Obyekt → qo'shimcha shartnomalar | `t2_shartnoma_qoshimcha_bog` | **N:M** | daraxtda obyekt bir marta, asosiy shartnomasi ostida; qolganlari `qoshimcha` da |
| Razdel → obyekt | `t2_qator` (`tur='rz'`, faol versiya), `ota_id` | 1:N, ichma-ich | `t2_tuzilma` — jismoniy tuzilma, razdel emas |
| F-2 akti | `t2_akt.obyekt_id`, `shartnoma_id` | N:1 | |
| F-3 | `t2_forma3.loyiha_id / obyekt_id / shartnoma_id` | N:1 | |

### Yetishmayotgan bog'lanishlar

- **Suhbat → obyekt/shartnoma: yo'q.** Suhbat yozuvida obyekt ustuni yo'q. Nomga qarab taxmin qilinmaydi; hozir ro'yxat «Kompaniya guruhlari» va «Shaxsiy yozishmalar»ga ajraladi. Bog'lanish qo'shilsa, `src/qobiq/suhbat-guruh.ts` ga obyekt guruhi qo'shiladi.
- **AOSR → shartnoma: yo'q** (`t2_aosr` faqat `obyekt_id`) — obyekt orqali topiladi.
- **Ombor → obyekt:** ombor kompaniyaniki, harakatdagi obyekt ixtiyoriy; bo'shi «Obyektsiz» bo'lib ko'rinadi.

## 2. Bitta qurilish bloki

**O'qish** — `t2_kesh_iyerarxiya_v1(kompaniya, foydalanuvchi)` (`20270219100000`, hali qo'llanmagan), `/api/kesh` orqali:

- ruxsat keshdan oldin: `object.read` — kirish; `project.read`, `document.read`, `smeta.read` — loyiha, shartnoma va razdel qavati. Yopiq qavat `korinadi` da aytiladi, «yo'q» deb ko'rsatilmaydi;
- brigadaga biriktirilgan xodim faqat o'z obyektlarini ko'radi;
- pul yo'q;
- razdellar obyekt bo'yicha bir marta hisoblanadi va smeta jurnali o'zgarmaguncha keshdan o'qiladi. Yangi jadval, trigger, indeks yo'q.

Funksiya bazada bo'lmasa, sayt va ilovalar eski o'qishlarda ishlayveradi (razdel qavatisiz).

**Model** — `frontend/src/lib/obyekt-ierarxiya.ts`: `daraxtQur`, `daraxtFiltr` (to'rt qavat, lotin/kirill farqsiz), `obyektYoli`. Loyihasi yoki shartnomasi yo'q obyekt «Loyihasiz» / «Shartnomasiz» guruhida, oxirida turadi, yashirilmaydi.

**Ko'rinish**

| Komponent | Qachon |
|---|---|
| `IyerarxiyaRoyxat` | ro'yxat, kartochkalar; ochiq/yopiq holat eslab qolinadi |
| `useJadvalGuruhlari` + `GuruhQatori` | jadval; ustun saralashi guruh ichida qoladi |
| `IyerarxiyaTanlagich` | tanlash: qidiruv, yo'l matni, «Oxirgi tanlangan» (qurilmada, kompaniya bo'yicha) |
| `ObyektOptionlari` | oddiy `<select>`; `yordamchi` — sahifaning asosiy obyekti bo'lmasa |

**Ilovalar** — `ObjectTree.kt`: `fetchIyerarxiya` / `parseIyerarxiya`, razdellar `HierarchySource.razdellar` da (hozircha faqat ma'lumot).

## 3. Ekranlar

### Shu ishda o'zgardi

| Ekran | Oldin | Endi |
|---|---|---|
| Bosh (`/q`) | obyekt va suhbat bitta aralash ro'yxatda | Qadalganlar; Obyektlar daraxti (razdel fakt sahifasini ochadi); Suhbatlar |
| Suhbatlar ro'yxati | bitta qator | kompaniya guruhlari / shaxsiy |
| Umumiy obyekt tanlagichi (`/admin`, asbob oynasi) | `<select>` | `IyerarxiyaTanlagich` |
| F-2 reestri, portfel filtrlari | tekis jadval, tekis `<select>` | guruh qatorlari, guruhli tanlov |
| AOSR | tugmalar devori, tekis svod | daraxt, guruhli svod |
| Ombor: filtr, hujjatdan to'ldirish, markaziy berdi | tekis ro'yxat | guruhli tanlov |

### Allaqachon guruhli (`ObyektOptionlari`)

Chizma reestri, zamena, AI agentlar, boshqaruv paneli, F-2 import/tarix/tayyorlash, fakt, foto lenta, grafik, holat, M-29, nakopitelniy, nakrutka, narx dalili/nazorati/narxlar, resurs vedomosti, smeta narxlash, murojaatlar. `/admin/obyektlar` — to'liq daraxt.

### Keyingi qadam (hali tekis)

| Bo'lim | Ekranlar | Nima kerak |
|---|---|---|
| Rahbar | BossDashboard, PulTahlil, XarajatKiritish, FoydaZarar, RealFoydaPanel, ObyektZarar, MaterialFarqi | jadval guruhlari |
| Moliya | Qarzdorlik, TolovZanjirPaneli, KompaniyaFoyda, ObyektFoyda, IshHaqi, F-3 | jadval guruhlari, tanlagich |
| F-2 | F2Takrorlar, F2DavomRoyxat, F2Portfel jadvali, TestF2 | jadval guruhlari |
| Fakt | FaktTiklash, LoyihaSmetaFakt, UstaBugun, TestFakt | tanlagich; razdel qavati |
| Nazorat | NazoratUy, PtoQarzNazorat, RaqamNazorat, TekshiruvForma, HujjatNazoratPage | jadval guruhlari |
| Ta'minot | TaminotNazorat, Xarid, TestZayavka, TestFaktura, TestNarxNazorati | tanlagich |
| Zakazchik | BugunBolimi, DavalcheskiyAkt, DefektAkt, IshJurnali, NazoratTayinlash, TexnikaHujjat, ZakazchikKabinet | tanlagich |
| Bitim, subpudrat, tender | Bitimlar, YangiBitim, SubpudratBoshqaruv, TenderOchiqBoshqaruv, TenderTahrir | shartnomadan boshlanadigan tanlov |
| Kadr, laboratoriya, texnika | HrMehnat, HrPul, HrXodimlar, laboratoriya, TexnikaIjara | tanlagich |
| Jarvis | `functions/_shared/jarvis` | javobda obyekt yo'li |
| Android / Windows | obyektlar ro'yxati 3 qavatli; razdel qavati va suhbatlar ro'yxati ko'rsatilmagan | ekranda razdel |

Qoida: yangi ekran obyekt ro'yxatini o'zi chizmaydi — yuqoridagi to'rt komponentdan birini oladi. Obyekt shartnomasi yoki loyihasi bor bo'lsa, forma uni qayta so'ramaydi.
