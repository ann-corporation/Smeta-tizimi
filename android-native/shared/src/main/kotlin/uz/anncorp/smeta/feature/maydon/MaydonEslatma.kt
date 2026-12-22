package uz.anncorp.smeta.feature.maydon

import uz.anncorp.smeta.core.qobiq.KutilmoqdaKarta
import java.time.LocalDate
import java.time.format.DateTimeFormatter

/*
 * Local reminders without new server work: the phone compares the «Sizdan kutilmoqda» list (`/api/kutilmoqda`, last answer cached) and the
 * object's overdue remarks with what it already announced, and posts only what is NEW. The first run only remembers (no flood of old items).
 * Each reminder opens the existing page that decides it (approval chain, submission, letter, remark) — the decision stays there.
 * Also here: photo helpers (EXIF time, warehouse-receipt capability) — pure, unit tested.
 */

enum class EslatmaGuruh { TASDIQ, XAT, MUDDAT, BOSHQA }

data class Eslatish(val kalit: String, val sarlavha: String, val matn: String?, val havola: String, val guruh: EslatmaGuruh)

/** Native route of the remarks tab (deep link target; not a web path). */
const val ESLATMA_ROUTE = "native:maydon?tab=eslatma"

fun kartaGuruhi(k: KutilmoqdaKarta): EslatmaGuruh = when {
    k.manbaJadval == "t2_xat" -> EslatmaGuruh.XAT
    k.manbaJadval == "t2_tomon_murojaat" || k.kechikkan -> EslatmaGuruh.MUDDAT
    k.tur == "imzo" || k.tur == "tasdiq" || k.manbaJadval == "t2_hujjat_zanjir" || k.manbaJadval == "t2_tomon_taqdim" -> EslatmaGuruh.TASDIQ
    else -> EslatmaGuruh.BOSHQA
}

fun kartaKaliti(k: KutilmoqdaKarta): String = "k:${k.manbaJadval}:${k.manbaId}:${k.tur}" + if (k.kechikkan) ":kech" else ""

data class EslatishReja(val yangi: List<Eslatish>, val korilgan: Set<String>)

/**
 * [korilgan] = keys already announced on this phone (null = first run: remember everything, announce nothing).
 * [yoqilgan] says which groups the user left on (the stored notification settings). At most [max] reminders per run.
 */
fun eslatishReja(kartalar: List<KutilmoqdaKarta>, kuzatuv: Kuzatuv?, korilgan: Set<String>?, yoqilgan: (EslatmaGuruh) -> Boolean, max: Int = 5): EslatishReja {
    val hamma = ArrayList<Eslatish>()
    for (k in kartalar) hamma.add(Eslatish(kartaKaliti(k), k.sarlavha, k.kimdan, k.sahifa, kartaGuruhi(k)))
    kuzatuv?.qatorlar?.filter { it.kechikkan && it.manba != "hse" }?.forEach { q ->
        hamma.add(Eslatish("e:${q.kalit}:kech", q.sarlavha, q.muddat, ESLATMA_ROUTE, EslatmaGuruh.MUDDAT))
    }
    val kalitlar = hamma.map { it.kalit }.toSet()
    if (korilgan == null) return EslatishReja(emptyList(), kalitlar)
    val yangi = hamma.filter { it.kalit !in korilgan && yoqilgan(it.guruh) }.distinctBy { it.kalit }.take(max)
    // Muted / over-the-limit items are not marked seen, so they come once the group is switched back on; gone items are forgotten.
    return EslatishReja(yangi, (korilgan.intersect(kalitlar) + yangi.map { it.kalit }).toSet())
}

private val EXIF_VAQT = DateTimeFormatter.ofPattern("yyyy:MM:dd HH:mm:ss")

/** EXIF `DateTimeOriginal` ("yyyy:MM:dd HH:mm:ss") -> the day the photo was taken; null when absent, broken or in the future. */
fun exifSana(raw: String?, bugun: LocalDate): LocalDate? {
    val s = raw?.trim()?.takeIf { it.length >= 19 } ?: return null
    val d = runCatching { java.time.LocalDateTime.parse(s.substring(0, 19), EXIF_VAQT).toLocalDate() }.getOrNull() ?: return null
    return d.takeIf { !it.isAfter(bugun) && it.year >= 2000 }
}

/**
 * Attaching a photo to a warehouse receipt: the server photo link (`_t2_foto_manba_tekshir`) validates 'qator', 'fakt', 'aosr', 'predpisaniya'
 * and 'murojaat' — there is no validated warehouse-receipt source and no writer for it. The button is drawn disabled with this reason and
 * lights up only when this capability becomes true (a server change, then a release).
 */
const val FOTO_OMBOR_KIRIM_YOZUVCHI = false
const val FOTO_OMBOR_KIRIM_SABAB = "Ombor kirimiga foto biriktirish serverda hali yo‘q"
