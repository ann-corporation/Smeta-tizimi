package uz.anncorp.qurai.ui.aosr

import kotlinx.serialization.json.JsonObject
import uz.anncorp.qurai.ui.kompaniya.KOut
import uz.anncorp.qurai.ui.kompaniya.arr
import uz.anncorp.qurai.ui.kompaniya.dbl
import uz.anncorp.qurai.ui.kompaniya.lng
import uz.anncorp.qurai.ui.kompaniya.obj
import uz.anncorp.qurai.ui.kompaniya.str

/*
 * PTO document debt of the site (PtoQarzNazorat, GET /api/hujjat-nazorat?amal=pto-qarz): read only. Every number is the server's; null is
 * «unknown», never 0. The «both were done» mark and object synonyms are written on the site.
 */

/** Order and names of the document kinds, as on the site. */
val QARZ_TURLAR: List<Pair<String, String>> = listOf(
    "aosr" to "Yashirin ish akti (AOSR)", "ijro_sxema" to "Ijro sxemasi (aktga ilova)", "laboratoriya" to "Laboratoriya bayonnomasi",
    "sinov" to "Sinov akti", "oraliq_qabul" to "Oraliq qabul akti",
)

data class QarzSon(val kerak: Long?, val bor: Long?, val yoq: Long?, val sanasiz: Long?, val imzosiz: Long?, val skansiz: Long?)
data class QarzObyekt(val id: Long, val nom: String?, val tayyor: Boolean, val hujjatlar: Map<String, QarzSon>)
data class QarzJuft(val obyekt: String?, val aKod: String?, val aNom: String, val bKod: String?, val bNom: String, val birlik: String?, val hajm: Double?)
data class QarzIsh(val obyekt: String?, val nom: String, val birlik: String?, val hajm: Double?)
data class QarzAkt(val obyekt: String?, val raqam: String?, val nom: String)

/** [royxatBor] false = the object has not been calculated yet: the lists are unknown, not empty. */
data class PtoQarzJavob(
    val obyektlar: List<QarzObyekt>, val royxatBor: Boolean, val juftlar: List<QarzJuft>, val faktAktYoq: List<QarzIsh>, val aktFaktYoq: List<QarzAkt>,
    val hisoblanmoqda: Long?,
)

fun parsePtoQarz(body: JsonObject, obyektBilan: Boolean): PtoQarzJavob? {
    val obyektlar = body["obyektlar"].arr()?.mapNotNull { it.obj() }?.mapNotNull { o ->
        val id = o["obyekt_id"].lng() ?: return@mapNotNull null
        QarzObyekt(
            id, o["obyekt_nom"].str(), o["holat"].str() == "tayyor",
            o["hujjatlar"].arr()?.mapNotNull { it.obj() }?.mapNotNull { h ->
                val tur = h["tur"].str() ?: return@mapNotNull null
                tur to QarzSon(h["kerak"].lng(), h["bor"].lng(), h["yoq"].lng(), h["sanasiz"].lng(), h["imzosiz"].lng(), h["skansiz"].lng())
            }?.toMap().orEmpty(),
        )
    } ?: return null
    val r = if (obyektBilan) body["natija"].obj() else body
    fun rows(k: String) = r?.get(k).arr()?.mapNotNull { it.obj() }.orEmpty()
    return PtoQarzJavob(
        obyektlar, r != null,
        rows("juftlar").mapNotNull { x ->
            QarzJuft(x["obyekt_nom"].str(), x["a_kod"].str(), x["a_nom"].str() ?: return@mapNotNull null, x["b_kod"].str(), x["b_nom"].str() ?: return@mapNotNull null, x["birlik"].str(), x["hajm"].dbl())
        },
        rows("fakt_akt_yoq").mapNotNull { x -> QarzIsh(x["obyekt_nom"].str(), x["nom"].str() ?: return@mapNotNull null, x["birlik"].str(), x["fakt_hajm"].dbl()) },
        rows("akt_fakt_yoq").map { x -> QarzAkt(x["obyekt_nom"].str(), x["raqam"].str() ?: x["akt_id"].str(), x["qator_nom"].str() ?: x["ish_nomi"].str() ?: "—") },
        body["hisoblanmoqda_soni"].lng(),
    )
}

/** Sum over objects; if no object knows the number, the sum is unknown. */
fun qarzJamla(obyektlar: List<QarzObyekt>, tur: String, ol: (QarzSon) -> Long?): Long? {
    val v = obyektlar.filter { it.tayyor }.mapNotNull { o -> o.hujjatlar[tur]?.let(ol) }
    return if (v.isEmpty()) null else v.sum()
}

fun ptoQarzPath(kompaniyaId: Long, obyektId: Long?) =
    "/api/hujjat-nazorat?amal=pto-qarz&kompaniya_id=$kompaniyaId" + (obyektId?.let { "&obyekt_id=$it" } ?: "")

suspend fun AosrApi.ptoQarz(obyektId: Long?): KOut<PtoQarzJavob> =
    call(ptoQarzPath(kompaniyaId, obyektId), "GET", null) { parsePtoQarz(it, obyektId != null) }
