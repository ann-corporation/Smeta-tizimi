package uz.anncorp.smeta.core.suhbat

import uz.anncorp.smeta.feature.ombor.searchKey
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId
import java.util.Locale

/*
 * Suhbatlar ro'yxatining sof holati (Compose / Android yo'q): saytdagi `frontend/src/suhbat/holat.ts` (tartibla, elementQosh, jamiOqilmagan,
 * suhbatNomi, royxatFiltr) va qobiq «Bosh» ro'yxati `frontend/src/qobiq/bosh.ts` (aralashRoyxat: obyektlar + suhbatlar bitta ro'yxatda,
 * oxirgi faollik bo'yicha) mantiqining Kotlin nusxasi. Android va Windows shu bitta joydan foydalanadi; qidiruv kaliti — mavjud `searchKey`
 * (lotin/kirill farqisiz, ombor qidiruvi bilan bir xil), ikkinchi transliteratsiya jadvali yozilmadi.
 */

/** Ekranga tayyor qator (Compose'siz): Android va Windows uni ui-common `QSuhbatQator` ga bir-birga ko'chiradi. */
data class BoshKorinish(
    val kalit: String,
    val nom: String,
    val korinish: String?,
    val vaqt: String?,
    val oqilmagan: Int,
    val guruh: Boolean,
    val obyekt: Boolean,
)

/** Platforma tarjimalari (strings_suhbat_royxat.xml): «kecha», «Siz:», obyekt holati matnlari. */
class BoshMatn(
    val kecha: String,
    val siz: String,
    val narxsiz: (Int) -> String,
    val qator: (Int) -> String,
    val smetaYoq: String,
)

/** Ekrandagi ro'yxat holati: serverdan kelgan elementlar va profillar. */
data class SuhbatRoyxatHolat(
    val men: Long? = null,
    val royxat: List<RoyxatElement> = emptyList(),
    val profillar: Map<String, SuhbatProfil> = emptyMap(),
    val sozlama: Map<String, SuhbatSozlama> = emptyMap(),
)

/** Vaqt yorlig'i: bugun — soat ("14:05"), kecha — chaqiruvchi tarjima qiladi, undan oldin — sana ("12.12" yoki boshqa yil "12.12.25"). */
sealed interface VaqtBelgi {
    data class Soat(val matn: String) : VaqtBelgi
    data object Kecha : VaqtBelgi
    data class Sana(val matn: String) : VaqtBelgi
}

/** Ro'yxatdagi bitta suhbat qatori, chizishga tayyor (matnlar tarjimasi chaqiruvchida). */
data class SuhbatQator(
    val id: String,
    val nom: String,
    val korinish: String?,
    /** Oxirgi xabar meniki ("Siz: " prefiksi). */
    val meniki: Boolean,
    val vaqtMs: Long,
    val vaqt: VaqtBelgi?,
    val oqilmagan: Int,
    val guruh: Boolean,
)

/** Bosh ro'yxatidagi obyekt (mavjud obyekt ro'yxatidan; vaqt noma'lum bo'lsa 0 — ro'yxat oxirida, saytdagidek). */
data class BoshObyekt(val id: Long, val nom: String, val vaqtMs: Long = 0, val narxsiz: Int? = null, val qatorSoni: Int? = null) {
    /** Saytdagi `boshObyekti` holati: narxsiz qatorlar > smeta qatorlari > smeta yo'q. */
    val holat: ObyektHolat get() = when {
        (narxsiz ?: 0) > 0 -> ObyektHolat.Narxsiz(narxsiz!!)
        (qatorSoni ?: 0) > 0 -> ObyektHolat.Qator(qatorSoni!!)
        else -> ObyektHolat.Bosh
    }
}

sealed interface ObyektHolat {
    data class Narxsiz(val son: Int) : ObyektHolat
    data class Qator(val son: Int) : ObyektHolat
    data object Bosh : ObyektHolat
}

/** «Bosh» ro'yxatining qatori: suhbat yoki obyekt. [kalit] saytdagidek (`c:<id>`, `o:<id>`). */
sealed interface BoshQator {
    val kalit: String
    val vaqtMs: Long
    data class Chat(val q: SuhbatQator) : BoshQator { override val kalit get() = "c:${q.id}"; override val vaqtMs get() = q.vaqtMs }
    data class Obyekt(val o: BoshObyekt) : BoshQator { override val kalit get() = "o:${o.id}"; override val vaqtMs get() = o.vaqtMs }
}

object SuhbatRoyxat {
    /** Saytdagi `tartibla`: oxirgi faollik bo'yicha (yangi tepada), teng bo'lsa suhbat id bo'yicha. */
    fun tartibla(r: List<RoyxatElement>): List<RoyxatElement> = r.sortedWith(compareByDescending<RoyxatElement> { it.oxirgiVaqt }.thenBy { it.suhbat })

    /** HTTP ro'yxati keldi: id naqshiga mos kelmagan element tashlanadi (manzilga begona matn tushmasin), profillar qo'shib boriladi. */
    fun keldi(h: SuhbatRoyxatHolat, j: RoyxatJavob): SuhbatRoyxatHolat =
        h.copy(men = j.men ?: h.men, royxat = tartibla(j.royxat.filter { suhbatIdYaroqli(it.suhbat) }.distinctBy { it.suhbat }), profillar = h.profillar + j.profillar, sozlama = j.sozlamalar ?: h.sozlama)

    /**
     * WS `royxat` freymi (yoki `oqildi` javobi): saytdagi `elementQosh`. Eski freym yangisini bosib ketmaydi — seq va o'qish kursori faqat oldinga.
     */
    fun elementQosh(h: SuhbatRoyxatHolat, e: RoyxatElement): SuhbatRoyxatHolat {
        if (!suhbatIdYaroqli(e.suhbat)) return h
        val bor = h.royxat.firstOrNull { it.suhbat == e.suhbat }
        if (bor != null && (bor.oxirgiSeq > e.oxirgiSeq || (bor.oxirgiSeq == e.oxirgiSeq && bor.oqilgan > e.oqilgan))) return h
        return h.copy(royxat = tartibla(h.royxat.filter { it.suhbat != e.suhbat } + e))
    }

    /** Jami o'qilmaganlar (rail / sarlavha nishoni). */
    fun jamiOqilmagan(h: SuhbatRoyxatHolat): Int = h.royxat.sumOf { if (h.sozlama[it.suhbat]?.ovozsiz == true) 0 else it.oqilmagan.coerceAtLeast(0) }

    /** Sarlavha: guruh — nomi; 1:1 — hamroh ismi; topilmasa [nomalum]. */
    fun nomi(h: SuhbatRoyxatHolat, e: RoyxatElement, nomalum: String): String =
        if (e.guruh) e.nom?.takeIf { it.isNotBlank() } ?: nomalum
        else e.hamroh?.let { h.profillar[it.toString()]?.ism }?.takeIf { it.isNotBlank() } ?: nomalum

    /** Saytdagi `royxatFiltr`: sarlavha + oxirgi ko'rinish ichida, lotin/kirill farqisiz. Bo'sh so'z — hammasi. */
    fun filtr(h: SuhbatRoyxatHolat, soz: String, nomalum: String): List<RoyxatElement> {
        val q = searchKey(soz)
        if (q.isEmpty()) return h.royxat
        return h.royxat.filter { searchKey(nomi(h, it, nomalum) + " " + (it.oxirgiKorinish ?: "")).contains(q) }
    }

    /** Chizishga tayyor qatorlar (filtrlangan, tartiblangan). */
    fun qatorlar(h: SuhbatRoyxatHolat, soz: String, nomalum: String, hozirMs: Long, zona: ZoneId = ZoneId.systemDefault()): List<SuhbatQator> =
        filtr(h, soz, nomalum).map { e ->
            SuhbatQator(
                id = e.suhbat, nom = nomi(h, e, nomalum), korinish = e.oxirgiKorinish?.takeIf { it.isNotBlank() },
                meniki = h.men != null && e.oxirgiMuallif == h.men && !e.oxirgiKorinish.isNullOrBlank(),
                vaqtMs = e.oxirgiVaqt, vaqt = vaqtBelgi(e.oxirgiVaqt, hozirMs, zona), oqilmagan = e.oqilmagan.coerceAtLeast(0), guruh = e.guruh,
            )
        }

    /** Vaqt yorlig'i (mahalliy sana bo'yicha). 0 — yorliq yo'q. */
    fun vaqtBelgi(ms: Long, hozirMs: Long, zona: ZoneId = ZoneId.systemDefault()): VaqtBelgi? {
        if (ms <= 0) return null
        val t = Instant.ofEpochMilli(ms).atZone(zona)
        val bugun = Instant.ofEpochMilli(hozirMs).atZone(zona).toLocalDate()
        val kun = t.toLocalDate()
        return when {
            !kun.isBefore(bugun) -> VaqtBelgi.Soat(String.format(Locale.ROOT, "%02d:%02d", t.hour, t.minute))
            kun == bugun.minusDays(1) -> VaqtBelgi.Kecha
            kun.year == bugun.year -> VaqtBelgi.Sana(String.format(Locale.ROOT, "%02d.%02d", kun.dayOfMonth, kun.monthValue))
            else -> VaqtBelgi.Sana(String.format(Locale.ROOT, "%02d.%02d.%02d", kun.dayOfMonth, kun.monthValue, kun.year % 100))
        }
    }

    /**
     * Saytdagi `aralashRoyxat`: obyektlar + suhbatlar bitta ro'yxat. Tartib: oxirgi faollik (yangi tepada), teng bo'lsa nom bo'yicha.
     * Sinov/test nomli obyektlar yashirin (saytdagi `sinovNomiMi`). Obyekt nomi bo'yicha qidiruv shu yerda; suhbatlar [chatlar] da allaqachon filtrlangan.
     */
    fun aralash(chatlar: List<SuhbatQator>, obyektlar: List<BoshObyekt>, soz: String = ""): List<BoshQator> {
        val q = searchKey(soz)
        val o = obyektlar.filter { !sinovNomiMi(it.nom) && (q.isEmpty() || searchKey(it.nom).contains(q)) }.map { BoshQator.Obyekt(it) }
        val nomi = { x: BoshQator -> if (x is BoshQator.Chat) x.q.nom else (x as BoshQator.Obyekt).o.nom }
        return (chatlar.map { BoshQator.Chat(it) } + o).sortedWith(compareByDescending<BoshQator> { it.vaqtMs }.thenBy { nomi(it) })
    }

    /** Bosh qatorini ekran matniga aylantiradi (vaqt yorlig'i, «Siz:» prefiksi, obyekt holati). */
    fun korinish(x: BoshQator, m: BoshMatn): BoshKorinish = when (x) {
        is BoshQator.Chat -> BoshKorinish(
            kalit = x.kalit, nom = x.q.nom,
            korinish = x.q.korinish?.let { if (x.q.meniki) "${m.siz} $it" else it },
            vaqt = when (val v = x.q.vaqt) { is VaqtBelgi.Soat -> v.matn; VaqtBelgi.Kecha -> m.kecha; is VaqtBelgi.Sana -> v.matn; null -> null },
            oqilmagan = x.q.oqilmagan, guruh = x.q.guruh, obyekt = false,
        )
        is BoshQator.Obyekt -> BoshKorinish(
            kalit = x.kalit, nom = x.o.nom,
            korinish = when (val h = x.o.holat) { is ObyektHolat.Narxsiz -> m.narxsiz(h.son); is ObyektHolat.Qator -> m.qator(h.son); ObyektHolat.Bosh -> m.smetaYoq },
            vaqt = null, oqilmagan = 0, guruh = false, obyekt = true,
        )
    }

    private val SINOV_SOZ = Regex("(^|[^\\p{L}\\p{N}])(sinov|test|синов|тест)([^\\p{L}\\p{N}]|$)", RegexOption.IGNORE_CASE)

    /** Saytdagi `sinovNomiMi` (frontend/src/umumiy/kontekst/sinovFiltr.ts): nomida alohida «sinov» / «test» so'zi bor obyekt. */
    fun sinovNomiMi(nom: String?): Boolean = SINOV_SOZ.containsMatchIn(nom ?: "")

    /** Obyektning ISO vaqti (`yangilandi`) -> ms; yo'q yoki yaroqsiz — 0. */
    fun isoMs(iso: String?): Long {
        if (iso.isNullOrBlank()) return 0
        return runCatching { java.time.OffsetDateTime.parse(iso).toInstant().toEpochMilli() }.getOrNull()
            ?: runCatching { Instant.parse(iso).toEpochMilli() }.getOrNull()
            ?: runCatching { LocalDate.parse(iso.take(10)).atStartOfDay(ZoneId.systemDefault()).toInstant().toEpochMilli() }.getOrDefault(0)
    }
}
