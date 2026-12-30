package uz.anncorp.qurai.ui.asbob

import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.addJsonObject
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import kotlinx.serialization.json.putJsonArray
import uz.anncorp.qurai.ui.kabinet.KabBody
import uz.anncorp.qurai.ui.kompaniya.KFail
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
import kotlin.math.roundToLong

/*
 * «Ishlarni ajratish»: smeta works handed to a subcontractor at once (site: admin/subpudratchi/SubpudratBoshqaruv.tsx, api/t2-sub.ts `subTopshir`).
 * Only calls the device BFF allows:
 *   /api/tomon   bolim=aloqalar | sub_boshqaruv, amal=sub_topshir
 *   /api/sb      jadval=t2_daraxt (the view holds only rows of the ACTIVE smeta version) | t2_shartnoma
 * The offer flow of the site's Ajratish.tsx (`sub_qamrov_*`: price variants, draft, negotiation) is not open to devices.
 */

/** Kinds of rows that are works or materials of their own (site `ISH_TURLARI`, server `t2_sub_topshir_v1`). */
private val ISH_TURLARI = setOf("bl", "mat", "ob")
/** The server takes at most this many separate rows in one call (tomon.ts `sub_topshir`). */
const val AJ_QATOR_CHEGARA = 300
/** `t2_sub_boshqaruv_v1` returns at most this many assignments of one object. */
const val AJ_BAND_CHEGARA = 500

private const val DARAXT_USTUNLAR = "id,ota_id,tur,kod,nom,birlik,hajm,summa,tartib"
private val TOLIQ_EMAS = KOut.Fail(KFail.OTHER, "TOLIQ_EMAS", "Smeta qatorlari to‘liq olinmadi. Qayta urinib ko‘ring.")

data class AjQator(
    val id: Long, val otaId: Long?, val tur: String?, val kod: String?, val nom: String?, val birlik: String?, val hajm: Double?, val summa: Double?, val tartib: Double?,
) {
    val sarlavha: String get() = listOfNotNull(kod, nom).joinToString(" ").ifBlank { "#$id" }
    val kalit: String by lazy { ajKalit(sarlavha) }
}

/** A section with all works under it. [serverSoni] = rows the server itself would take for `bolim_id` (it also counts works nested in works). */
class AjRazdel(val q: AjQator, val daraja: Int) {
    val ishlar: MutableList<AjQator> = ArrayList()
    var serverSoni: Int = 0
}

/** One visible line of the tree: a section ([razdel] is set) or a work. */
data class AjSatr(val q: AjQator, val razdel: AjRazdel?, val daraja: Int)

/** The smeta tree with the site's rule for what can be handed over (`daraxt.ts` `ajratiladimi`): bl/mat/ob with a volume and no bl/mat/ob above it. */
class AjDaraxt(qatorlar: List<AjQator>) {
    private val bolalar: Map<Long?, List<AjQator>>
    private val razdelId = HashMap<Long, AjRazdel>()
    private val ishBolimi = HashMap<Long, AjRazdel?>()
    val ishlar: List<AjQator>
    val razdellar: List<AjRazdel>

    init {
        val idlar = qatorlar.mapTo(HashSet()) { it.id }
        bolalar = qatorlar.groupBy { q -> q.otaId?.takeIf { it in idlar } }
            .mapValues { (_, v) -> v.sortedWith(compareBy<AjQator> { it.tartib ?: 0.0 }.thenBy { it.id }) }
        val i = ArrayList<AjQator>()
        val r = ArrayList<AjRazdel>()
        yigish(null, emptyList(), false, i, r)
        ishlar = i
        razdellar = r.filter { it.ishlar.isNotEmpty() }
    }

    private fun yigish(ota: Long?, yol: List<AjRazdel>, ishIchida: Boolean, ishChiq: MutableList<AjQator>, rzChiq: MutableList<AjRazdel>) {
        for (q in bolalar[ota].orEmpty()) {
            val ish = q.tur in ISH_TURLARI
            if (ish && (q.hajm ?: 0.0) > 0.0) {
                yol.forEach { it.serverSoni++ }
                if (!ishIchida) {
                    ishChiq.add(q)
                    yol.forEach { it.ishlar.add(q) }
                    ishBolimi[q.id] = yol.lastOrNull()
                }
            }
            var keyingi = yol
            if (q.tur == "rz") {
                val r = AjRazdel(q, yol.size)
                razdelId[q.id] = r
                rzChiq.add(r)
                keyingi = yol + r
            }
            yigish(q.id, keyingi, ishIchida || ish, ishChiq, rzChiq)
        }
    }

    fun bolimNomi(ishId: Long): String? = ishBolimi[ishId]?.q?.sarlavha

    /** Visible lines: sections in [ochiq] are unfolded; [bolim] = only what is inside that section. */
    fun satrlar(ochiq: Set<Long>, bolim: Long?): List<AjSatr> {
        val chiqish = ArrayList<AjSatr>()
        fun yur(ota: Long?, daraja: Int) {
            for (q in bolalar[ota].orEmpty()) {
                val r = razdelId[q.id]
                if (ishBolimi.containsKey(q.id)) chiqish.add(AjSatr(q, null, daraja))
                else if (r == null) yur(q.id, daraja)
                else if (r.ishlar.isNotEmpty()) {
                    chiqish.add(AjSatr(q, r, daraja))
                    if (q.id in ochiq) yur(q.id, daraja + 1)
                }
            }
        }
        yur(bolim, 0)
        return chiqish
    }

    /** Smeta price of one unit without markups, as the site shows it (`smetaNarxiBilan`): leaf sums / volume. A leaf without a price = null, never 0. */
    fun smetaNarxi(q: AjQator): Double? {
        val hajm = q.hajm?.takeIf { it > 0 } ?: return null
        var jami = 0.0
        val navbat = ArrayList<AjQator>()
        navbat.add(q)
        while (navbat.isNotEmpty()) {
            val x = navbat.removeAt(navbat.size - 1)
            val b = bolalar[x.id].orEmpty()
            if (b.isNotEmpty()) { navbat.addAll(b); continue }
            val s = x.summa
            if (s != null) jami += s else if ((x.hajm ?: 0.0) != 0.0) return null
        }
        return jami / hajm
    }
}

data class AjTomon(val aloqaId: Long, val nom: String)
data class AjShartnoma(val id: Long, val nom: String)
/** [shartnomalar] = null: the list could not be read (the contract is optional, so the work goes on without it). */
class AjAsos(val daraxt: AjDaraxt, val tomonlar: List<AjTomon>, val shartnomalar: List<AjShartnoma>?)

/** Smeta row -> who already has it. [kesilgan] = the server's list may be cut, so an unmarked row can still be taken. */
class AjBandlar(val kimda: Map<Long, String>, val kesilgan: Boolean)

/** [hajm] null = the whole smeta volume, [narx] null = not agreed yet (stays unknown on the server, not 0). */
data class AjKirQator(val qatorId: Long, val hajm: Double?, val narx: Double?)
data class AjKirim(
    val aloqaId: Long, val obyektId: Long, val qatorlar: List<AjKirQator>, val bolimId: Long?, val shartnomaId: Long?, val qqsFoiz: Double, val umumiySumma: Double?,
)
data class AjYozildi(val yangi: Long, val yangilandi: Long)
/** [sabablar] = smeta row -> server's reason code; when it is not empty nothing was written. */
class AjJavob(val natija: KOut<AjYozildi>, val sabablar: Map<Long, String>)

class AjratishApi(private val tr: KTransport, val kompaniyaId: Long) {
    /** Keyset page: rows after [keyin] in id order (site `t2ToliqOqi`). */
    fun daraxtBody(obyektId: Long, keyin: Long): JsonObject = buildJsonObject {
        put("jadval", "t2_daraxt"); put("filtr", "obyekt_id=eq.$obyektId" + if (keyin > 0) "&id=gt.$keyin" else "")
        put("ustunlar", DARAXT_USTUNLAR); put("tartib", "id.asc"); put("limit", 200000)
    }

    private class Bet(val qatorlar: List<AjQator>, val toliq: Boolean, val jami: Long?)

    /** All rows or an error: a tree with missing rows would hand over the wrong set of works. */
    suspend fun daraxt(obyektId: Long): KOut<AjDaraxt> {
        val hammasi = ArrayList<AjQator>()
        var keyin = 0L
        var jami: Long? = null
        for (n in 0 until 200) {
            val javob = tr.call("/api/sb", "POST", daraxtBody(obyektId, keyin)).out { o ->
                val q = o["qatorlar"].arr() ?: return@out null
                Bet(q.mapNotNull { qator(it.obj()) }, o["toliq"].bool() != false, o["jamiServerda"].lng())
            }
            val bet = when (javob) { is KOut.Fail -> return javob; is KOut.Ok -> javob.v }
            if (n == 0) jami = bet.jami
            for (q in bet.qatorlar) {
                if (q.id <= keyin) return TOLIQ_EMAS
                keyin = q.id
                hammasi.add(q)
            }
            if (bet.toliq) return if (jami != null && jami != hammasi.size.toLong()) TOLIQ_EMAS else KOut.Ok(AjDaraxt(hammasi))
            if (bet.qatorlar.isEmpty()) return TOLIQ_EMAS
        }
        return TOLIQ_EMAS
    }

    private fun qator(r: JsonObject?): AjQator? {
        val id = r?.get("id").lng() ?: return null
        return AjQator(
            id, r?.get("ota_id").lng(), r?.get("tur").str(), r?.get("kod").str(), r?.get("nom").str(), r?.get("birlik").str(),
            r?.get("hajm").dbl(), r?.get("summa").dbl(), r?.get("tartib").dbl(),
        )
    }

    /** Companies in an active relation where the other side is a subcontractor. */
    suspend fun tomonlar(): KOut<List<AjTomon>> = tr.call("/api/tomon?bolim=aloqalar&kompaniya_id=$kompaniyaId", "GET", null).out { o ->
        (o["natija"].arr() ?: return@out null).mapNotNull { e ->
            val r = e.obj() ?: return@mapNotNull null
            if (r["qarshi_rol"].str()?.lowercase() != "subpudratchi" || r["holat"].str() != "faol") return@mapNotNull null
            val id = r["id"].lng() ?: return@mapNotNull null
            AjTomon(id, r["qarshi_nom"].str() ?: "#$id")
        }
    }

    /** Active contracts without the main one, as on the site. */
    suspend fun shartnomalar(): KOut<List<AjShartnoma>> = tr.call("/api/sb", "POST", KabBody.shartnomalar(kompaniyaId)).out { o ->
        (o["qatorlar"].arr() ?: return@out null).mapNotNull { e ->
            val r = e.obj() ?: return@mapNotNull null
            val id = r["id"].lng() ?: return@mapNotNull null
            if (r["asosiy"].bool() == true) return@mapNotNull null
            AjShartnoma(id, listOfNotNull(r["raqam"].str(), r["nom"].str() ?: r["taraf"].str()).joinToString(" ").ifBlank { "#$id" })
        }
    }

    suspend fun asos(obyektId: Long): KOut<AjAsos> {
        val tomon = when (val r = tomonlar()) { is KOut.Fail -> return r; is KOut.Ok -> r.v }
        val d = when (val r = daraxt(obyektId)) { is KOut.Fail -> return r; is KOut.Ok -> r.v }
        return KOut.Ok(AjAsos(d, tomon, (shartnomalar() as? KOut.Ok)?.v))
    }

    suspend fun bandlar(obyektId: Long): KOut<AjBandlar> =
        tr.call("/api/tomon?bolim=sub_boshqaruv&kompaniya_id=$kompaniyaId&obyekt_id=$obyektId", "GET", null).out { o ->
            val q = o["topshiriqlar"].arr() ?: o["natija"].obj()?.get("topshiriqlar").arr() ?: return@out null
            val kimda = LinkedHashMap<Long, String>()
            q.forEach { e ->
                val r = e.obj() ?: return@forEach
                val id = r["qator_id"].lng() ?: return@forEach
                val nom = r["sub_nom"].str() ?: "—"
                val bor = kimda[id]
                kimda[id] = if (bor == null || bor == nom) nom else "$bor, $nom"
            }
            AjBandlar(kimda, q.size >= AJ_BAND_CHEGARA)
        }

    /**
     * Site `subTopshir`. A blank volume or price is left out: the server then takes the whole volume and keeps the price unknown.
     * The action has no operation_id; a repeated press writes the same rows of the same subcontractor again, it never adds a second assignment.
     */
    fun topshirBody(k: AjKirim): JsonObject = buildJsonObject {
        put("amal", "sub_topshir"); put("kompaniya_id", kompaniyaId); put("aloqa_id", k.aloqaId); put("obyekt_id", k.obyektId)
        putJsonArray("qatorlar") {
            k.qatorlar.forEach { q ->
                addJsonObject {
                    put("qator_id", q.qatorId)
                    if (q.hajm != null) put("hajm", q.hajm)
                    if (q.narx != null) put("narx", q.narx)
                }
            }
        }
        put("bolim_id", k.bolimId); put("shartnoma_id", k.shartnomaId); put("qqs_foiz", k.qqsFoiz); put("umumiy_summa", k.umumiySumma)
    }

    suspend fun topshir(k: AjKirim): AjJavob {
        val r = tr.call("/api/tomon", "POST", topshirBody(k))
        val natija = r.out { o -> AjYozildi(o["yangi"].lng() ?: return@out null, o["yangilandi"].lng() ?: return@out null) }
        val sabablar = LinkedHashMap<Long, String>()
        if (natija is KOut.Fail) r.body.obj()?.get("qatorlar").arr()?.forEach { e ->
            val q = e.obj()
            val id = q?.get("qator_id").lng()
            if (id != null) sabablar[id] = q?.get("sabab").str().orEmpty()
        }
        return AjJavob(natija, sabablar)
    }
}

/** Typed number: spaces and a comma are fine; anything else (minus, letters) is null and never silently corrected. */
fun ajRaqam(s: String): Double? =
    s.filterNot { it.isWhitespace() || it == '\u00A0' }.replace(',', '.').takeIf { Regex("^[0-9]{1,15}(\\.[0-9]+)?$").matches(it) }?.toDouble()

/** Volume with up to 6 decimals; null = «—», never 0. */
fun ajHajm(v: Double?): String {
    if (v == null || v.isNaN() || v.isInfinite()) return "—"
    val c = (abs(v) * 1_000_000).roundToLong()
    val butun = (c / 1_000_000).toString().reversed().chunked(3).joinToString(" ").reversed()
    val kasr = (c % 1_000_000).toString().padStart(6, '0').trimEnd('0')
    return (if (v < 0 && c != 0L) "-" else "") + butun + if (kasr.isEmpty()) "" else ",$kasr"
}

private const val KIRILL = "абвгдежзийклмнопрстуфхыэқҳўғ"
private const val LOTIN = "abvgdejziyklmnoprstufxieqhog"
private val KIRILL_JUFT = mapOf('ё' to "yo", 'ц' to "ts", 'ч' to "ch", 'ш' to "sh", 'щ' to "sh", 'ю' to "yu", 'я' to "ya", 'ъ' to "", 'ь' to "")

/** Search key: «Бетон» and «beton» are the same word; case and apostrophes are ignored (the idea of the site's `qidiruvKaliti`). */
fun ajKalit(s: String): String = buildString {
    for (c in s.trim().lowercase()) {
        val i = KIRILL.indexOf(c)
        when {
            i >= 0 -> append(LOTIN[i])
            c in KIRILL_JUFT -> append(KIRILL_JUFT[c].orEmpty())
            c in "'`‘’ʻʼ´" -> Unit
            else -> append(c)
        }
    }
}
