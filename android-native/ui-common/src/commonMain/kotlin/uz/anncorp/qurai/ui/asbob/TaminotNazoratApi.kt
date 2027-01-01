package uz.anncorp.qurai.ui.asbob

import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import uz.anncorp.qurai.ui.kabinet.kbHajm
import uz.anncorp.qurai.ui.kabinet.kbPul
import uz.anncorp.qurai.ui.kompaniya.KOut
import uz.anncorp.qurai.ui.kompaniya.KTransport
import uz.anncorp.qurai.ui.kompaniya.arr
import uz.anncorp.qurai.ui.kompaniya.bool
import uz.anncorp.qurai.ui.kompaniya.dbl
import uz.anncorp.qurai.ui.kompaniya.lng
import uz.anncorp.qurai.ui.kompaniya.obj
import uz.anncorp.qurai.ui.kompaniya.out
import uz.anncorp.qurai.ui.kompaniya.str
import kotlin.math.abs

/*
 * «Ta'minot nazorati» — read only. Every figure is computed on the server once and the site shows the same answers
 * (frontend/src/api/t2-taminot-xulosa.ts), all through POST /api/kesh:
 *   t2_kesh_pul_taminot_v1, t2_kesh_pul_taminot_material_v1, t2_kesh_pul_yopilgan_narx_v1.
 * Nothing is calculated here; the sentences mirror frontend/src/components/taminot-nazorat/{matn.ts,TortNarx.tsx}. Prices are QQS siz, null = unknown.
 */

data class TnSabab(val kod: String, val foiz: Double?, val narx: Double?, val soni: Long?, val nom: String?)
data class TnNarx(val narx: Double, val sana: String?, val taminotchi: String?)

/** [daraja]: shubhali | kuzatuv | normal | kam. */
data class TnMaterial(
    val kalit: String, val nomi: String, val birligi: String?, val kirimSoni: Long, val narxliSoni: Long, val taminotchiSoni: Long, val oxirgi: TnNarx?, val min: Double?, val mediana: Double?,
    val max: Double?, val smeta: Double?, val smetaFarq: Double?, val xavf: Double?, val daraja: String, val sabablar: List<TnSabab>,
)
data class TnTaminotchi(
    val kalit: String, val nom: String, val kirimSoni: Long, val summa: Double?, val ulush: Double?, val solishtirilgan: Long, val qimmatSoni: Long, val ortachaFarq: Double?, val ortiqcha: Double?,
    val trend: Double?, val yagona: List<String>, val daraja: String, val kod: String,
)
/** [narxRuxsat] false = the server hides prices from this person (no narx.read). */
data class TnXulosa(
    val narxRuxsat: Boolean, val kirimSoni: Long, val narxliSoni: Long, val chetda: Long, val nomalum: Long, val taxminiy: Long, val tashlangan: Long, val ortiqcha: Double?, val solishtirilgan: Long,
    val kerak: Long, val darajalar: Map<String, Long>, val sabab: List<Pair<String, Long>>, val materiallar: List<TnMaterial>, val taminotchilar: List<TnTaminotchi>,
)

data class TnOy(val oy: String, val min: Double, val max: Double, val mediana: Double, val soni: Long, val taminotchi: List<Pair<String, Double>>)
data class TnTarqoq(val oy: String, val obyektmi: Boolean, val arzon: String, val arzonNarx: Double, val qimmat: String, val qimmatNarx: Double, val foiz: Double?)
data class TnKirim(
    val id: Long, val sana: String?, val narx: Double?, val miqdor: Double?, val birligi: String?, val taminotchi: String?, val obyektId: Long?, val hujjat: String?, val taxminiy: Boolean, val ortiqcha: Double?,
)
/** The same material's four prices: [katalogChorak] looks like `2026-Q2`. */
data class TnTort(val smeta: Double?, val katalog: Double?, val katalogChorak: String?, val faktura: TnNarx?, val kirim: TnNarx?)
data class TnToliq(val material: TnMaterial, val oylik: List<TnOy>, val tarqoqlik: List<TnTarqoq>, val kirimlar: List<TnKirim>, val tort: TnTort, val tortXulosa: List<Pair<String, Double?>>)

/** [zarar] > 0 = closed cheaper than the real price; [asos] says where the real price came from. */
data class TnYopilgan(
    val kalit: String, val nomi: String, val birligi: String?, val hajm: Double?, val narx: Double?, val foiz: Double, val zarar: Double, val obyektId: Long?, val akt: String?, val realNarx: Double?,
    val realSana: String?, val realTaminotchi: String?, val realHujjat: String?, val kirimdan: Boolean, val qqsNomalum: Boolean, val taxminiy: Boolean,
)
data class TnYopilganlar(val narxBor: Boolean, val zarar: Double?, val foyda: Double?, val tekshirildi: Long, val nomalum: Long, val arzon: List<TnYopilgan>, val qimmat: List<TnYopilgan>)

class TaminotNazoratApi(private val tr: KTransport, val kompaniyaId: Long) {
    /** [davr]: 3 | 6 | 12 | hammasi. */
    fun xulosaBody(davr: String, obyektId: Long?): JsonObject = buildJsonObject {
        put("rpc", "t2_kesh_pul_taminot_v1"); put("kompaniya_id", kompaniyaId); put("davr", davr); if (obyektId != null) put("obyekt_id", obyektId)
    }
    fun materialBody(kalit: String, davr: String, obyektId: Long?): JsonObject = buildJsonObject {
        put("rpc", "t2_kesh_pul_taminot_material_v1"); put("kompaniya_id", kompaniyaId); put("kalit", kalit); put("davr", davr); if (obyektId != null) put("obyekt_id", obyektId)
    }
    fun yopilganBody(obyektId: Long?): JsonObject = buildJsonObject {
        put("rpc", "t2_kesh_pul_yopilgan_narx_v1"); put("kompaniya_id", kompaniyaId); if (obyektId != null) put("obyekt_id", obyektId)
    }

    private fun JsonObject.royxat(k: String): List<JsonObject>? = this[k].arr()?.mapNotNull { it.obj() }
    private fun narx(o: JsonObject?): TnNarx? = o?.get("narx").dbl()?.let { TnNarx(it, o?.get("sana").str(), o?.get("taminotchi").str()) }

    private fun material(m: JsonObject): TnMaterial? {
        val x = m["xulosa"].obj() ?: return null
        return TnMaterial(
            m["kalit"].str() ?: return null, m["nomi"].str() ?: return null, m["birligi"].str(), m["kirimSoni"].lng() ?: return null, m["narxliSoni"].lng() ?: return null, m["taminotchiSoni"].lng() ?: return null,
            narx(m["oxirgi"].obj()), m["min"].dbl(), m["mediana"].dbl(), m["max"].dbl(), m["smeta"].dbl(), m["smetaFarq"].dbl(), m["xavf"].dbl(), x["daraja"].str().orEmpty(),
            (x.royxat("sabablar") ?: return null).map { TnSabab(it["kod"].str().orEmpty(), it["foiz"].dbl(), it["narx"].dbl(), it["soni"].lng(), it["nom"].str()) },
        )
    }

    /** A half answer is an error (as on the site), never an empty «all fine» list. */
    suspend fun xulosa(davr: String, obyektId: Long?): KOut<TnXulosa> = tr.call("/api/kesh", "POST", xulosaBody(davr, obyektId)).out { o ->
        val n = o["natija"].obj() ?: return@out null
        val ortiqcha = n["ortiqcha"].obj() ?: return@out null
        val sabab = n["sabab"].obj() ?: return@out null
        val daraja = n["darajalar"].obj() ?: return@out null
        val materiallar = (n.royxat("materiallar") ?: return@out null).map { material(it) ?: return@out null }
        val taminotchilar = (n.royxat("taminotchilar") ?: return@out null).map { s ->
            val x = s["xulosa"].obj() ?: return@out null
            TnTaminotchi(
                s["kalit"].str().orEmpty(), s["nom"].str() ?: "—", s["kirimSoni"].lng() ?: 0L, s["summa"].dbl(), s["ulush"].dbl(), s["solishtirilgan"].lng() ?: 0L, s["qimmatSoni"].lng() ?: 0L,
                s["ortachaFarq"].dbl(), s["ortiqcha"].dbl(), s["trend"].dbl(), s.royxat("yagona").orEmpty().map { it["nomi"].str().orEmpty() + " (" + it["birligi"].str().orEmpty() + ")" },
                x["daraja"].str().orEmpty(), x["kod"].str().orEmpty(),
            )
        }
        TnXulosa(
            n["narxRuxsat"].bool() ?: return@out null, n["kirimSoni"].lng() ?: return@out null, n["narxliSoni"].lng() ?: return@out null, n["chetda"].lng() ?: return@out null, n["nomalum"].lng() ?: return@out null,
            n["taxminiy"].lng() ?: return@out null, n["tashlangan"].lng() ?: return@out null, ortiqcha["summa"].dbl(), ortiqcha["solishtirilgan"].lng() ?: 0L, ortiqcha["kerak"].lng() ?: 0L,
            TN_DARAJA.keys.associateWith { daraja[it].lng() ?: 0L }, TN_NARXSIZ.keys.map { it to (sabab[it].lng() ?: 0L) }.filter { it.second > 0 }, materiallar, taminotchilar,
        )
    }

    suspend fun toliq(kalit: String, davr: String, obyektId: Long?): KOut<TnToliq> = tr.call("/api/kesh", "POST", materialBody(kalit, davr, obyektId)).out { o ->
        val m = o["natija"].obj()?.get("material").obj() ?: return@out null
        val tort = m["tort"].obj() ?: return@out null
        val nomlar = (m.royxat("taminotchilar") ?: return@out null).associate { it["kalit"].str().orEmpty() to it["nom"].str().orEmpty() }
        TnToliq(
            material(m) ?: return@out null,
            (m.royxat("oylik") ?: return@out null).mapNotNull { x ->
                TnOy(
                    x["oy"].str().orEmpty(), x["min"].dbl() ?: return@mapNotNull null, x["max"].dbl() ?: return@mapNotNull null, x["mediana"].dbl() ?: return@mapNotNull null, x["soni"].lng() ?: 0L,
                    x["taminotchi"].obj().orEmpty().entries.mapNotNull { (k, v) -> v.dbl()?.let { (nomlar[k] ?: k) to it } }.sortedBy { it.second },
                )
            },
            (m.royxat("tarqoqlik") ?: return@out null).mapNotNull { x ->
                TnTarqoq(
                    x["oy"].str().orEmpty(), x["tur"].str() == "obyekt", x["arzon"].str().orEmpty(), x["arzonNarx"].dbl() ?: return@mapNotNull null, x["qimmat"].str().orEmpty(),
                    x["qimmatNarx"].dbl() ?: return@mapNotNull null, x["foiz"].dbl(),
                )
            },
            (m.royxat("kirimlar") ?: return@out null).map { x ->
                TnKirim(
                    x["id"].lng() ?: 0L, x["sana"].str(), x["narx"].dbl(), x["miqdor"].dbl(), x["birligi"].str(), x["taminotchi"].str(), x["obyektId"].lng(), x["hujjat"].str(), x["ishonch"].str() == "taxminiy",
                    x["ortiqcha"].dbl(),
                )
            },
            TnTort(tort["smeta"].dbl(), tort["katalog"].obj()?.get("narx").dbl(), tort["katalog"].obj()?.get("chorak").str(), narx(tort["faktura"].obj()), narx(tort["kirim"].obj())),
            (m.royxat("tortXulosa") ?: return@out null).map { it["kod"].str().orEmpty() to it["foiz"].dbl() },
        )
    }

    suspend fun yopilgan(obyektId: Long?): KOut<TnYopilganlar> = tr.call("/api/kesh", "POST", yopilganBody(obyektId)).out { o ->
        val n = o["natija"].obj() ?: return@out null
        fun satrlar(k: String): List<TnYopilgan>? = n.royxat(k)?.map { x ->
            val r = x["real"].obj()
            TnYopilgan(
                x["kalit"].str() ?: x["ref"].str().orEmpty(), x["nomi"].str().orEmpty(), x["birligi"].str(), x["hajm"].dbl(), x["narx"].dbl(), x["foiz"].dbl() ?: return null, x["zarar"].dbl() ?: return null,
                x["obyektId"].lng(), x["akt"].str(), r?.get("narx").dbl(), r?.get("sana").str(), r?.get("taminotchi").str(), r?.get("hujjat").str(), r?.get("manba").str() == "kirim",
                r?.get("nds").str() == "nomalum", r?.get("ishonch").str() == "taxminiy",
            )
        }
        TnYopilganlar(
            n["narxBor"].bool() ?: return@out null, n["zarar"].dbl(), n["foyda"].dbl(), n["tekshirildi"].lng() ?: return@out null, n["nomalum"].lng() ?: return@out null,
            satrlar("arzon") ?: return@out null, satrlar("qimmat") ?: return@out null,
        )
    }
}

// ---------------------------------------------------------------- texts (site matn.ts)

internal val TN_DARAJA = linkedMapOf("shubhali" to "Shubhali", "kuzatuv" to "Kuzatuvda", "normal" to "Joyida", "kam" to "Ma’lumot kam")
internal val TN_NARXSIZ = linkedMapOf(
    "nomTopilmadi" to "shu nom bo‘yicha tizimda narx yo‘q (1C dagi nomi boshqacha bo‘lishi mumkin)", "sanaUzoq" to "narx bor, lekin kirimdan 3 oydan uzoq",
    "yozilmagan" to "3 oy ichida narx bor, lekin kirimga yozilmagan (ta’minotchi boshqa yoki ikki xil narx)", "nomsiz" to "kirimda nom yoki birlik yozilmagan",
)

internal fun tnPul(t: (String) -> String, v: Double?): String = if (v == null) t("noma’lum") else kbPul(v)

/** «23%», «0,4%»: one decimal below ten, like the site. */
internal fun tnFoiz(t: (String) -> String, v: Double?, ishora: Boolean = false): String =
    if (v == null) t("noma’lum") else (if (ishora && v > 0) "+" else "") + kbHajm(v, if (abs(v) < 10) 1 else 0) + "%"

/** null = a code this version does not know: skipped, never guessed. */
internal fun tnSabab(t: (String) -> String, s: TnSabab): String? {
    val f = tnFoiz(t, s.foiz?.let { abs(it) })
    val n = s.soni ?: 0L
    val narx = tnPul(t, s.narx)
    return when (s.kod) {
        "KAM" -> t("Ma’lumot kam: narxli kirim {n} ta. Xulosa uchun kamida {k} ta kerak.").moliyaQoy("n" to n, "k" to 2)
        "OY_BOSHQA" -> if (s.nom != null) t("Oxirgi kirim shu oydagi boshqa ta’minotchilardan {f} qimmat: {nom} {narx} dan bergan.").moliyaQoy("f" to f, "narx" to narx, "nom" to s.nom)
            else t("Oxirgi kirim shu oydagi boshqa ta’minotchilardan {f} qimmat: {narx} dan berilgan.").moliyaQoy("f" to f, "narx" to narx)
        "MEDIANA" -> t("Oxirgi kirim narxi 12 oylik o‘rta narxdan ham {f} yuqori.").moliyaQoy("f" to f)
        "MEDIANA_YOLGIZ" -> t("Oxirgi kirim narxi 12 oylik o‘rta narxdan {f} yuqori, shu oyda solishtirishga boshqa ta’minotchi yo‘q.").moliyaQoy("f" to f)
        "OLDINGI_KIRIM" -> t("Narx oldingi kirimga nisbatan {f} oshgan.").moliyaQoy("f" to f)
        "BOZOR" -> t("Narx bozor bilan birga ko‘tarilgan: {n} ta ta’minotchining hammasida o‘sish, o‘rtacha {f}.").moliyaQoy("n" to n, "f" to f)
        "BOSHQALAR_HAM" -> t("Narx 12 oylik o‘rta narxdan {f} yuqori, lekin shu oyda boshqa ta’minotchilar ham shu atrofda sotgan.").moliyaQoy("f" to f)
        "OLDINGI" -> t("Oldingi {n} ta kirim o‘sha oydagi boshqa ta’minotchilardan {f} va undan ko‘p qimmat olingan.").moliyaQoy("n" to n, "f" to f)
        "SMETA" -> t("Oxirgi kirim narxi smeta narxidan {f} yuqori.").moliyaQoy("f" to f)
        "XATO" -> t("Narx odatdagidan {n} barobar katta — yozishda xato bo‘lishi ham mumkin, hujjatni tekshiring.").moliyaQoy("n" to n)
        // The site says «cheaper» only below its watch threshold (QOIDA.kuzatuvFoiz = 5).
        "ODATDA" -> if ((s.foiz ?: 0.0) < -5) t("Oxirgi narx odatdagidan {f} arzon.").moliyaQoy("f" to f) else t("Oxirgi narx odatdagi chegarada.")
        else -> null
    }
}

internal fun tnTaminotchi(t: (String) -> String, x: TnTaminotchi): String? {
    val f = tnFoiz(t, x.ortachaFarq?.let { abs(it) })
    return when (x.kod) {
        "SOLISHTIRIB_BOLMAYDI" -> t("Solishtirib bo‘lmaydi: shu oyda boshqa ta’minotchi ham bergan kirimlar kam.")
        "MUNTAZAM_QIMMAT" -> t("Muntazam qimmat: {j} ta kirimdan {q} tasi boshqalardan qimmat, o‘rtacha {f}.").moliyaQoy("j" to x.solishtirilgan, "q" to x.qimmatSoni, "f" to f)
        "BIROZ_QIMMAT" -> t("Boshqalardan biroz qimmat: o‘rtacha {f}.").moliyaQoy("f" to f)
        "ARZON" -> t("Boshqalardan arzon: o‘rtacha {f}.").moliyaQoy("f" to f)
        "ODATDA" -> t("Narxlari boshqalar bilan bir xil darajada.")
        else -> null
    }
}

internal fun tnTort(t: (String) -> String, kod: String, foiz: Double?): String? = when (kod) {
    "NARX_YOQ" -> t("Haqiqiy narx yo‘q, solishtirib bo‘lmaydi.")
    "KIRIM_YUQORI" -> t("Kirim narxi fakturadagidan {f} yuqori: hujjatlarni solishtiring.")
    "FAKTURA_YUQORI" -> t("Faktura narxi kirimdagidan {f} yuqori: hujjatlarni solishtiring.")
    "SMETA_PAST" -> t("Smeta narxi haqiqiy narxdan {f} past: shu narxda yopilsa zarar.")
    "SMETA_YUQORI" -> t("Smeta narxi haqiqiy narxdan {f} yuqori.")
    "KATALOG_PAST" -> t("Katalog narxi haqiqiy narxdan {f} past.")
    "KATALOG_YUQORI" -> t("Katalog narxi haqiqiy narxdan {f} yuqori.")
    "MOS" -> t("Narxlar bir-biriga yaqin (farq 5% dan kam).")
    else -> null
}?.moliyaQoy("f" to tnFoiz(t, foiz))
