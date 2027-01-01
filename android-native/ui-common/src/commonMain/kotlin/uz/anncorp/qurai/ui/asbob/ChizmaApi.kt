package uz.anncorp.qurai.ui.asbob

import kotlinx.serialization.json.JsonObject
import uz.anncorp.qurai.ui.kompaniya.KOut
import uz.anncorp.qurai.ui.kompaniya.KTransport
import uz.anncorp.qurai.ui.kompaniya.arr
import uz.anncorp.qurai.ui.kompaniya.bool
import uz.anncorp.qurai.ui.kompaniya.dbl
import uz.anncorp.qurai.ui.kompaniya.lng
import uz.anncorp.qurai.ui.kompaniya.obj
import uz.anncorp.qurai.ui.kompaniya.out
import uz.anncorp.qurai.ui.kompaniya.str

/*
 * Drawing register, read only (site: admin/loyihachi/ChizmaReestri.tsx, api/t2-loyihachi.ts). Only calls the device BFF allows:
 *   GET /api/loyihachi  bolim=royxat | taasir | takliflar
 * The designer cabinet's `BitimKabinetApi.toplamlar` reads only a part of the same answer (no permission, file, sender), so the full shape is read here.
 */

/** `t2_chizma_royxat_v1` returns at most this many sheets. */
const val CH_CHEGARA = 400

/** The customer's «allowed for work» stamp that the recipient sees. */
data class ChRuxsat(val kompaniya: String?, val vaqt: String?)
/** The owner's side: the revision went to the customer first; [pudratchilar] get it after the approval (name, delivery state). */
data class ChZanjir(val buyurtmachi: String?, val holat: String, val vaqt: String?, val kim: String?, val izoh: String?, val pudratchilar: List<Pair<String?, String?>>)

data class ChRevizya(
    val id: Long, val raqam: Long, val holat: String, val ozgarish: String?, val taasir: String?, val documentId: Long?, val fayl: String?, val ruxsatVaqti: String?,
    val taqdimHolat: String?, val qarorIzoh: String?, val ruxsatKerak: Boolean, val ruxsat: ChRuxsat?, val zanjir: ChZanjir?, val taklifSoni: Long, val taklifYangi: Long,
)

data class ChVaraq(
    val id: Long, val bosqich: String, val marka: String, val varaq: String, val nom: String?, val obyektId: Long?, val obyektNom: String?,
    val egasi: Boolean, val egasiNom: String?, val revizyalar: List<ChRevizya>,
) {
    val belgi: String get() = "$marka-$varaq"
}

/** A smeta row or an act that relies on the sheet; outdated when [ishlatilgan] is below [joriy]. */
data class ChBog(val varaqId: Long, val ishlatilgan: Long, val joriy: Long?, val qatorKod: String?, val qatorNom: String?, val aosrRaqam: String?) {
    val eskirgan: Boolean get() = joriy != null && ishlatilgan < joriy
}

data class ChTaklif(val id: Long, val tur: String, val nom: String, val birlik: String?, val hajm: Double?, val izoh: String?, val holat: String, val ptoIzoh: String?)

enum class ChKorinish { JORIY, ESKIRGAN, RUXSATSIZ, BEKOR }

/** Allowed for work? A revision whose approval was asked for but not given yet is not in force (site `amaldami`). */
fun chAmaldami(r: ChRevizya, egasi: Boolean): Boolean = when {
    r.holat != "ruxsat" -> false
    egasi -> r.zanjir == null || r.zanjir.holat == "qabul"
    else -> !r.ruxsatKerak || r.taqdimHolat == "qabul"
}

/** The revision in force: the highest one allowed for work; null = nothing issued yet. */
fun chJoriy(v: ChVaraq): ChRevizya? = v.revizyalar.filter { chAmaldami(it, v.egasi) }.maxByOrNull { it.raqam }

/** Site `revizyaHolatlari`, counted inside one sheet. */
fun chKorinish(v: ChVaraq, r: ChRevizya): ChKorinish = when {
    r.holat == "bekor" -> ChKorinish.BEKOR
    !chAmaldami(r, v.egasi) -> ChKorinish.RUXSATSIZ
    r.raqam == chJoriy(v)?.raqam -> ChKorinish.JORIY
    else -> ChKorinish.ESKIRGAN
}

/** This company's answer is awaited on a sheet that was sent for approval. */
fun chSizdan(v: ChVaraq): Boolean = !v.egasi && v.revizyalar.any { it.ruxsatKerak && (it.taqdimHolat == "yuborilgan" || it.taqdimHolat == "ko_rilmoqda") }

/** The site's filter bar (`FILTRLAR`), same conditions. */
enum class ChFiltr(val nom: String) { HAMMASI("Hammasi"), QORALAMA("Qoralama"), KELGAN("Yangi kelgan"), ESKIRGAN("Eskirgan chizmaga tayangan"), TAKLIF("Smeta takliflari") }

fun chFiltrla(varaqlar: List<ChVaraq>, filtr: ChFiltr, boglar: List<ChBog>): List<ChVaraq> = when (filtr) {
    ChFiltr.HAMMASI -> varaqlar
    ChFiltr.QORALAMA -> varaqlar.filter { v -> v.revizyalar.any { it.holat == "qoralama" } }
    ChFiltr.KELGAN -> varaqlar.filter { v -> !v.egasi && v.revizyalar.any { it.taqdimHolat == "yuborilgan" || (it.ruxsatKerak && it.taqdimHolat == "ko_rilmoqda") } }
    ChFiltr.ESKIRGAN -> {
        val idlar = boglar.filter { it.eskirgan }.map { it.varaqId }.toSet()
        varaqlar.filter { it.id in idlar }
    }
    ChFiltr.TAKLIF -> varaqlar.filter { v -> v.revizyalar.any { it.taklifYangi > 0 } }
}

/** [boglar] = null: links could not be read (the register itself still shows). */
class ChReestr(val varaqlar: List<ChVaraq>, val boglar: List<ChBog>?)

class ChizmaApi(private val tr: KTransport, val kompaniyaId: Long) {
    fun yol(bolim: String, obyektId: Long? = null, revizyaId: Long? = null): String =
        "/api/loyihachi?bolim=$bolim&kompaniya_id=$kompaniyaId" + (obyektId?.let { "&obyekt_id=$it" } ?: "") + (revizyaId?.let { "&revizya_id=$it" } ?: "")

    suspend fun varaqlar(obyektId: Long?): KOut<List<ChVaraq>> = tr.call(yol("royxat", obyektId), "GET", null).out { o ->
        (o["toplamlar"].arr() ?: return@out null).mapNotNull { e -> varaq(e.obj()) }
    }

    suspend fun boglar(obyektId: Long?): KOut<List<ChBog>> = tr.call(yol("taasir", obyektId), "GET", null).out { o ->
        (o["boglanishlar"].arr() ?: return@out null).mapNotNull { e ->
            val r = e.obj() ?: return@mapNotNull null
            ChBog(
                r["toplam_id"].lng() ?: return@mapNotNull null, r["ishlatilgan"].lng() ?: return@mapNotNull null, r["joriy"].lng(),
                r["qator_kod"].str(), r["qator_nom"].str(), r["aosr_raqam"].str() ?: r["aosr_id"].str(),
            )
        }
    }

    suspend fun reestr(obyektId: Long?): KOut<ChReestr> = when (val v = varaqlar(obyektId)) {
        is KOut.Fail -> v
        is KOut.Ok -> KOut.Ok(ChReestr(v.v, (boglar(obyektId) as? KOut.Ok)?.v))
    }

    suspend fun takliflar(revizyaId: Long): KOut<List<ChTaklif>> = tr.call(yol("takliflar", revizyaId = revizyaId), "GET", null).out { o ->
        (o["takliflar"].arr() ?: return@out null).mapNotNull { e ->
            val r = e.obj() ?: return@mapNotNull null
            ChTaklif(
                r["id"].lng() ?: return@mapNotNull null, r["tur"].str().orEmpty(), r["nom"].str().orEmpty(), r["birlik"].str(), r["hajm"].dbl(), r["izoh"].str(),
                r["holat"].str().orEmpty(), r["pto_izoh"].str(),
            )
        }
    }

    private fun varaq(e: JsonObject?): ChVaraq? {
        if (e == null) return null
        return ChVaraq(
            e["id"].lng() ?: return null, e["bosqich"].str().orEmpty(), e["marka"].str().orEmpty(), e["varaq"].str().orEmpty(), e["nom"].str(), e["obyekt_id"].lng(), e["obyekt_nom"].str(),
            e["egasi"].bool() == true, e["egasi_nom"].str(), e["revizyalar"].arr().orEmpty().mapNotNull { revizya(it.obj()) },
        )
    }

    private fun revizya(r: JsonObject?): ChRevizya? {
        if (r == null) return null
        val ruxsat = r["ishga_ruxsat"].obj()
        val z = r["zanjir"].obj()
        return ChRevizya(
            r["id"].lng() ?: return null, r["revizya"].lng() ?: return null, r["holat"].str().orEmpty(), r["ozgarish_izohi"].str(), r["taasir_izoh"].str(), r["document_id"].lng(),
            r["fayl"].str(), r["ruxsat_vaqti"].str(), r["taqdim_holat"].str(), r["qaror_izoh"].str(), r["ruxsat_kerak"].bool() == true,
            ruxsat?.let { ChRuxsat(it["kompaniya_nom"].str(), it["vaqt"].str()) },
            z?.let { x ->
                ChZanjir(
                    x["buyurtmachi_nom"].str(), x["holat"].str().orEmpty(), x["vaqt"].str(), x["kim"].str(), x["izoh"].str(),
                    x["pudratchilar"].arr().orEmpty().mapNotNull { p -> p.obj()?.let { it["nom"].str() to it["holat"].str() } },
                )
            },
            r["taklif_soni"].lng() ?: 0L, r["taklif_yangi"].lng() ?: 0L,
        )
    }
}
