# Dizayn tili (haydovchi, buyurtmachi, logist — va butun QURAI)

Suratlar: `D:\Dev\qurai-dizayn-skrin\` (`<ekran>-oldin-*` / `<ekran>-keyin-*`). Token: `design/tokens.json`. Komponent: `docs/dizayn/KOMPONENTLAR.md`.

## 1. Tashxis: nega eski ko'rinardi

1. **Quti ichida quti, hammasi ramkali.** Taklif 2 px jigarrang ramkada, ichidagi tugma va maydon ham ramkada; uch qadam — uchta alohida quti (`yuk-topish-oldin-390-yorug.png`, `haydovchi-bolish-oldin-390-yorug.png`, `reys-oldin-1280-tungi.png`; nativ `qurai-native-logistika-skrin/haydovchi-taklif-uz-kun.png`).
2. **Brauzer standartidagi maydon va tugmalar.** To'q ramkali kulrang input, tizim `select`i, 6 px burchak 12–16 px burchak yonida, o'chiq asosiy tugma xira yashil; yuqori panelda qutili ikonkalar va monoshriftli bosh harfli «◆ SINOV REJIMI» (`buyurtma-oldin-1280-yorug.png`).
3. **Asosiy narsa ajralmaydi.** Narx, manzil va izoh bir xil 13–16 px; ko'z narxni matn ichidan qidiradi. Fon iliq bej, hamma sath bir tekis — chuqurlik yo'q.
4. **Xarita bezak edi.** O'rtadagi kichik ramkali quti; tungi mavzuda oq plitka ko'zni oladi; telefonda belgilar ovalga cho'zilgan. Kompyuterda 448 px ustun, qolgani bo'sh (`yuk-topish-oldin-1280-yorug.png`).
5. **Mayda belgilar:** emoji 📷, tagiga chizilgan havola-tugmalar, logistikada begona ko'k rang, «Yuklanmoqda» yozuvi, asosiy tugma sahifa oxirida yo'qoladi.

## 2. Til

Bir jumlada: **xarita ostda, ustida varaq; ramka o'rniga sath; ekranda bitta katta raqam va pastda bitta asosiy tugma.**

- **Yozuv.** Narx 36/40, kichik narx 22/26, sarlavha 17/23, matn 15/21, izoh 13/18. Jadval zich qoladi (13/18). Pul — tabular raqam, tiyin och rangda.
- **Oraliq.** 4 · 8 · 12 · 16 · 20 · 24 · 32. Karta ichi 16, kartalar orasi 16.
- **Rang.** Bitta brend rangi (firuza) — faqat asosiy amal va joriy holat uchun. Neytral kulrang (bej emas). Yashil/sariq/qizil — faqat ma'no uchun. Tun — alohida palitra; xarita plitkasi ham qorayadi.
- **Balandlik.** Ramka o'rniga soya: `raise` (karta), `suzuvchi` (panel), `varaq` (pastdan chiqadigan varaq). Tunda sath fon farqi bilan ajraladi. ERP jadvallarida ingichka chiziq qoladi.
- **Burchak.** 8 · 10 · 14 · 20 (karta) · 28 (varaq) · to'liq yumaloq (chip, belgi).
- **Tartib.** Telefon: xarita qobiq sarlavhasi ostidan boshlanadi (sahifa nomi takrorlanmaydi) → varaq → varaqning o'z osti (tugma; suzuvchi ikkinchi karta emas). ≥820 px: chapda 380–440 px ustun, o'ngda butun bo'yli xarita.
- **Tugma.** Asosiy (to'ldirilgan, ekranda bitta) → yumshoq (firuza tusli) → sokin (kulrang) → havola. Hali bosilmaydigan asosiy tugma — firuzaning och tusi, matni o'qiladi va ostida bir qator: nima yetishmayapti. Balandlik 52–56, eng kami 44 (sayt) / 48 (ilova).
- **Holat.** Bosqichlar — to'ladigan chiziqlar; yo'l — nuqta, chiziq, to'rtburchak. Mashina turi rasm bilan.
- **Bo'sh va yuklanish.** Rasm + bitta gap + bitta yo'l; yuklanishda karta shaklidagi skelet.
- **Harakat.** 120 ms (bosish), 240 ms (varaq, holat). `prefers-reduced-motion` da o'chadi.

Taqiq: karta ichida ramkali karta; ekranda ikkita asosiy tugma; emoji-ikonka; bosh harfli mono yorliq; tokensiz rang; bir ma'noni yozuv va raqam bilan takrorlash.

## 3. Qayerda

| Qatlam | Sayt | Compose |
|---|---|---|
| Token | `design/tokens.json` → `tokens.generated.css` | → `DesignTokens.kt` |
| Umumiy ko'rinish | `dizayn/firuza.css` (tugma, maydon, karta, chip) | `components/Controls.kt`, `States.kt` |
| Yo'l ekranlari | `dizayn/yuza.css`, `umumiy/ui/Yuza.tsx` | `components/Yuza.kt` |

## 4. Nativ haydovchi ekranlari nimani almashtiradi (PR #1229 merge bo'lgach)

`HaydovchiKarta.kt`:
- `QadamYoli` → `QQadamlar(nomlar, joriy = tugagan + 1)`.
- `KattaTugma` → `QAmal(matn, onClick, yoqilgan = …)`; bir ekranda bitta, `QVaraq(pastki = …)` ichida.
- `NavigatorTugma` → `QAmal(…, tur = QAmalTur.Yumshoq, ikon = QIcons.MapPin)`.
- `LiniyaKarta` → `QLiniya(nom, izoh, yoniq, onAlmash)`; yashil ramka va nuqta olinadi.
- `TaklifKarta` → `QYuzaKarta { QNarx; QYolChizigi; yuk matni; QAmal; QAmal(tur = Sokin) }`: narx birinchi, 2 dp ramka olinadi; masofalar `QYolChizigi` izohiga o'tadi.
- `ManzilBlok` → ramkasiz: `labelLarge` + `QYuza.narxKichik`; `BekatRoyxati`, `YuborilmadiBlok`, `RuxsatKarta` → `QYuzaKarta`.
- `DaromadBlok` → ikki `QYuzaKarta(Modifier.weight(1f))`, summa `QNarx(kichik = true)`.

`HaydovchiRoyxatForma.kt`: `Katak` → `QPlitka(nom, tanlangan, onClick, modifier, izoh, rasm)`; bo'lim sarlavhasi `QYuza.sarlavha`; ism/telefon qatori `QYuzaKarta` + `QBoshHarf`; asosiy tugma pastga yopishgan `QAmal`. Mashina turi rasmlari Compose'da hali yo'q — saytdagi `MashinaRasm.tsx` yo'llaridan ko'chiriladi.

`HaydovchiScreen.kt`: ustun `QVaraq` ichiga, tepasiga xarita. Nativda xarita komponenti yo'q — xarita qarori alohida; ungacha varaqsiz `QYuzaKarta` ustuni.

`RoundedCornerShape(12/14.dp)`, `border(…)` va qo'lda yozilgan `heightIn(min = 56/72.dp)` olib tashlanadi: o'lcham tokendan keladi.

## 5. Hali yetmaydi

- Reys xaritasida A–B orasida uzuq to'g'ri chiziq va «Taxminiy yo'nalish» yozuvi turadi. Haqiqiy yo'l PR #1237 dan keladi: `TileMap` ning o'sha `iz` propiga beriladi, `taxminiy` olinadi.
- Xarita plitkasi (OSM) o'z uslubimizda emas: och/tun filtri bor, lekin vektor xaritadek toza emas.
- Yuqori panel (`/admin`) hali zich: ko'p kichik tugma. Uni soddalashtirish — menyu ishi.
- Jadval ekranlari (F-2, smeta) faqat token va tugmalarni oldi, tartibi qayta chizilmagan.
