package uz.anncorp.qurai.ui.asbob

import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import uz.anncorp.qurai.ui.kabinet.yaxlit2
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
import kotlin.math.max

/*
 * «Smeta versiyalari» — read only. The same table reads as the site (frontend/src/api/t2-smeta-versiya.ts), all through /api/sb:
 *   t2_smeta_versiya, t2_smeta_versiya_pozitsiya, t2_smeta_versiya_moslik, t2_smeta_versiya_dava, t2_qator (the gateway itself adds versiya_holat=faol).
 * The site compares in the browser, so the pure functions are ported 1:1 below:
 *   lib/smeta-versiya/{pozitsiya,hisob,faollashtirish-farq}.ts. Money is direct cost (ustamasiz), QQS siz. Unknown stays null.
 */

data class VVersiya(
    val id: Long, val nom: String, val tur: String, val holat: String, val manbaSana: String?, val yaratildi: String?, val pozitsiyaSoni: Long?,
    val izoh: String?, val fayllar: List<String>,
) {
    val tayyor get() = holat == "tayyor"
    /** The old estimate kept when a new version was activated: its rows have their own prices. */
    val dastlabki get() = tur == "dastlabki"
}

data class VRes(val kod: String?, val norma: Double?, val hajm: Double?)

data class VPoz(
    val id: Long, val tartib: Long?, val lsKod: String?, val lsNom: String?, val razdel: String?, val blok: String?, val kod: String?, val nom: String, val birlik: String?,
    val hajm: Double?, val resurslar: List<VRes> = emptyList(),
    /** Activation only: the old estimate row and its saved sum. */
    val eskiQatorId: Long? = null, val eskiSumma: Double? = null,
)

data class VMoslik(
    val id: Long, val pozitsiyaId: Long?, val qatorId: Long?, val holat: String, val ishonch: Long?, val usul: String?, val birlikFarq: Boolean, val eskiHajm: Double?, val joriyHajm: Double?,
    val joriyKod: String?, val joriyNom: String?, val joriyBirlik: String?, val tasdiq: String, val qaror: String, val qurilganHajm: Double?, val izoh: String?,
)

/** One estimate row (`t2_qator`). */
data class VQator(
    val id: Long, val otaId: Long?, val tur: String?, val kod: String?, val nom: String?, val birlik: String?, val hajm: Double?, val narx: Double?, val summa: Double?, val norma: Double?, val kat: String? = null,
)

data class VDava(
    val moslikId: Long, val versiyaNom: String, val holat: String, val bolim: String?, val kod: String?, val nom: String, val birlik: String?, val eskiHajm: Double?, val joriyHajm: Double?,
    val qurilganHajm: Double?, val davaHajm: Double?, val qaror: String, val izoh: String?, val sana: String?,
)

/** A difference row as the screen shows it. [eskiNarx]/[joriyNarx] exist only for an activated version (the site has unit prices only there). */
data class VFarq(
    val moslik: VMoslik, val kod: String?, val nom: String, val birlik: String?, val bolim: String, val yol: String, val eskiHajm: Double?, val joriyHajm: Double?,
    val eskiNarx: Double?, val joriyNarx: Double?, val eskiSumma: Double?, val joriySumma: Double?, val farq: Double?, val narxToliqEmas: Boolean,
    val davaHajm: Double?, val dava: Double?, val kerak: Boolean,
)

/** The same sums cut by category, as on the site (`KatKesim`): the markup is applied to these by [AsbobCtx.ustama], never here. */
data class VKesimlar(
    val eski: AKesim = emptyMap(), val joriy: AKesim = emptyMap(), val farq: AKesim = emptyMap(), val kesilgan: AKesim = emptyMap(), val oshgan: AKesim = emptyMap(), val dava: AKesim = emptyMap(),
)

data class VBolim(
    val nom: String, val eski: Double, val joriy: Double, val kesilgan: Double, val oshgan: Double, val dava: Double, val soni: Int, val noaniq: Int, val qarorKutilmoqda: Int, val narxsiz: Int,
    val kesim: VKesimlar = VKesimlar(),
)

/** [bolimlar] is empty for an activated version (the site has no section table there). [farq] = new minus old. */
data class VNatija(val qatorlar: List<VFarq>, val bolimlar: List<VBolim>, val jami: VBolim, val farq: Double, val eskiChiqarildi: Int)

class VersiyaApi(private val tr: KTransport, val kompaniyaId: Long) {
    fun jadvalBody(jadval: String, filtr: String, ustunlar: String?, tartib: String, limit: Int, tarix: Boolean = false): JsonObject = buildJsonObject {
        put("jadval", jadval); put("filtr", filtr); if (ustunlar != null) put("ustunlar", ustunlar); put("tartib", tartib); put("limit", limit); if (tarix) put("versiya", "tarix")
    }

    private suspend fun oqi(body: JsonObject): KOut<JsonObject> = tr.call("/api/sb", "POST", body).out { o -> if (o["qatorlar"].arr() == null) null else o }

    /** Site `t2ToliqOqi`: continues from the last id while the gateway says `toliq:false`; a gap or a wrong count is an error, never a partial list. */
    private suspend fun toliq(jadval: String, filtr: String, ustunlar: String, limit: Int, tarix: Boolean = false): KOut<List<JsonObject>> {
        val chala = KOut.Fail(KFail.OTHER, "CHALA", "Versiya ma’lumoti to‘liq o‘qilmadi — chala ma’lumot ustida hisoblanmaydi.")
        val rows = ArrayList<JsonObject>()
        var oxirgi = 0L
        var kutilgan: Long? = null
        for (aylanma in 0 until 200) {
            val o = when (val r = oqi(jadvalBody(jadval, filtr + (if (oxirgi > 0) "&id=gt.$oxirgi" else ""), ustunlar, "id.asc", limit, tarix))) {
                is KOut.Fail -> return r
                is KOut.Ok -> r.v
            }
            val bolak = o["qatorlar"].arr().orEmpty()
            if (aylanma == 0) kutilgan = o["jamiServerda"].lng()
            for (e in bolak) {
                val q = e.obj() ?: return chala
                val id = q["id"].lng() ?: return chala
                if (id <= oxirgi) return chala
                oxirgi = id; rows.add(q)
            }
            if (rows.size > limit) return chala
            if (o["toliq"].bool() != false) return if (kutilgan != null && kutilgan != rows.size.toLong()) chala else KOut.Ok(rows)
            if (bolak.isEmpty() || rows.size >= limit) return chala
        }
        return chala
    }

    fun versiyalarBody(obyektId: Long): JsonObject = jadvalBody("t2_smeta_versiya", "obyekt_id=eq.$obyektId&holat=neq.bekor", null, "id.desc", 200)

    suspend fun versiyalar(obyektId: Long): KOut<List<VVersiya>> = tr.call("/api/sb", "POST", versiyalarBody(obyektId)).out { o ->
        (o["qatorlar"].arr() ?: return@out null).mapNotNull { e ->
            val r = e.obj() ?: return@mapNotNull null
            VVersiya(
                r["id"].lng() ?: return@mapNotNull null, r["nom"].str().orEmpty(), r["tur"].str().orEmpty(), r["holat"].str().orEmpty(), r["manba_sana"].str(), r["yaratildi"].str(),
                r["pozitsiya_soni"].lng(), r["izoh"].str(), r["manba_fayllar"].arr()?.mapNotNull { it.obj()?.get("nom").str() }.orEmpty(),
            )
        }
    }

    fun davaBody(obyektId: Long): JsonObject = jadvalBody("t2_smeta_versiya_dava", "obyekt_id=eq.$obyektId", null, "moslik_id.asc", 20000)

    suspend fun dava(obyektId: Long): KOut<List<VDava>> = tr.call("/api/sb", "POST", davaBody(obyektId)).out { o ->
        (o["qatorlar"].arr() ?: return@out null).mapNotNull { e ->
            val r = e.obj() ?: return@mapNotNull null
            VDava(
                r["moslik_id"].lng() ?: return@mapNotNull null, r["versiya_nom"].str().orEmpty(), r["holat"].str().orEmpty(), VersiyaHisob.bolimKalit(r["ls_kod"].str(), r["ls_nom"].str()),
                r["kod"].str(), r["nom"].str().orEmpty(), r["birlik"].str(), r["eski_hajm"].dbl(), r["joriy_hajm"].dbl(), r["qurilgan_hajm"].dbl(), r["dava_hajm"].dbl(),
                r["qaror"].str().orEmpty(), r["qaror_izoh"].str(), r["qaror_vaqt"].str(),
            )
        }
    }

    private suspend fun pozitsiyalar(v: VVersiya): KOut<List<VPoz>> {
        val ustun = "id,versiya_id,tartib,ls_kod,ls_nom,razdel,blok,raqam,kod,nom,birlik,hajm," + if (v.dastlabki) "manba" else "resurslar"
        return when (val r = toliq("t2_smeta_versiya_pozitsiya", "versiya_id=eq.${v.id}", ustun, 50000)) {
            is KOut.Fail -> r
            is KOut.Ok -> KOut.Ok(r.v.map { q ->
                val manba = q["manba"].obj()
                VPoz(
                    q["id"].lng() ?: 0L, q["tartib"].lng(), q["ls_kod"].str(), q["ls_nom"].str(), q["razdel"].str(), q["blok"].str(), q["kod"].str(), q["nom"].str().orEmpty(), q["birlik"].str(), q["hajm"].dbl(),
                    q["resurslar"].arr()?.mapNotNull { it.obj() }?.map { VRes(it["kod"].str(), it["norma"].dbl(), it["hajm"].dbl()) }.orEmpty(),
                    manba?.get("qator_id").lng(), manba?.get("summa").dbl(),
                )
            })
        }
    }

    private suspend fun mosliklar(versiyaId: Long): KOut<List<VMoslik>> {
        val ustun = "id,versiya_id,pozitsiya_id,qator_id,holat,ishonch,usul,birlik_farq,eski_hajm,joriy_hajm,joriy_kod,joriy_nom,joriy_birlik,tasdiq,qaror,qurilgan_hajm,qaror_izoh,qaror_vaqt,versiya"
        return when (val r = toliq("t2_smeta_versiya_moslik", "versiya_id=eq.$versiyaId", ustun, 60000)) {
            is KOut.Fail -> r
            is KOut.Ok -> KOut.Ok(r.v.map { q ->
                VMoslik(
                    q["id"].lng() ?: 0L, q["pozitsiya_id"].lng(), q["qator_id"].lng(), q["holat"].str().orEmpty(), q["ishonch"].lng(), q["usul"].str(), q["birlik_farq"].bool() == true,
                    q["eski_hajm"].dbl(), q["joriy_hajm"].dbl(), q["joriy_kod"].str(), q["joriy_nom"].str(), q["joriy_birlik"].str(), q["tasdiq"].str().orEmpty(), q["qaror"].str().orEmpty(),
                    q["qurilgan_hajm"].dbl(), q["qaror_izoh"].str(),
                )
            })
        }
    }

    private suspend fun qatorlar(filtr: String, tarix: Boolean): KOut<List<VQator>> =
        when (val r = toliq("t2_qator", filtr, "id,ota_id,tur,kat,kod,nom,birlik,hajm,narx,summa,norma", 200000, tarix)) {
            is KOut.Fail -> r
            is KOut.Ok -> KOut.Ok(r.v.map { q ->
                VQator(
                    q["id"].lng() ?: 0L, q["ota_id"].lng(), q["tur"].str(), q["kod"].str(), q["nom"].str(), q["birlik"].str(), q["hajm"].dbl(), q["narx"].dbl(), q["summa"].dbl(), q["norma"].dbl(), q["kat"].str(),
                )
            })
        }

    /** Everything one comparison needs, one read after another; half an answer is never compared. */
    suspend fun farq(obyektId: Long, v: VVersiya): KOut<VNatija> = withContext(Dispatchers.Default) { farqOqi(obyektId, v) } // tens of thousands of rows: not on the UI thread

    private suspend fun farqOqi(obyektId: Long, v: VVersiya): KOut<VNatija> {
        val poz = when (val r = pozitsiyalar(v)) { is KOut.Fail -> return r; is KOut.Ok -> r.v }
        val mos = when (val r = mosliklar(v.id)) { is KOut.Fail -> return r; is KOut.Ok -> r.v }
        val joriy = when (val r = qatorlar("obyekt_id=eq.$obyektId", tarix = false)) { is KOut.Fail -> return r; is KOut.Ok -> r.v }
        if (!v.dastlabki) return KOut.Ok(VersiyaHisob.solishtir(poz, mos, joriy))
        // Replaced rows are history: the site asks for them with `versiya: 'tarix'` too.
        val eski = when (val r = qatorlar("obyekt_id=eq.$obyektId&almashtirgan_versiya_id=eq.${v.id}", tarix = true)) { is KOut.Fail -> return r; is KOut.Ok -> r.v }
        return KOut.Ok(VersiyaHisob.faollashtirish(poz, mos, eski, joriy))
    }
}

/** Port of the site's pure comparison; the tests use the site tests' own numbers. */
object VersiyaHisob {
    /** A position's money: [summa] null = no resource has a price; [narxsiz] = resources without a price or a volume. */
    data class Pul(val summa: Double?, val narxsiz: Int, val kesim: AKesim = emptyMap())
    data class QatorPul(
        val eski: Pul?, val joriy: Pul?, val farq: Double?, val davaHajm: Double?, val dava: Double?, val farqKesim: AKesim = emptyMap(), val davaKesim: AKesim = emptyMap(),
    )

    private fun MutableMap<String?, Double>.qosh(b: AKesim, f: Double = 1.0) { b.forEach { (k, v) -> this[k] = (this[k] ?: 0.0) + v * f } }
    private fun kopaytir(k: AKesim, f: Double): AKesim = k.mapValues { it.value * f }
    private fun ayir(a: AKesim, b: AKesim): AKesim = HashMap(a).apply { qosh(b, -1.0) }
    data class Pozitsiya(val qatorId: Long, val lsKod: String?, val lsNom: String?, val kod: String?, val nom: String, val birlik: String?, val hajm: Double?, val resurslar: List<VRes>)

    private val BOSHLIQ = Regex("[\\s\\u00A0\\u2000-\\u200A\\u202F\\u3000\\uFEFF]+")
    private val GOMOGLIF = mapOf('Е' to 'E', 'С' to 'C', 'А' to 'A', 'О' to 'O', 'Р' to 'P', 'К' to 'K', 'Т' to 'T', 'Х' to 'X', 'М' to 'M', 'Н' to 'H', 'В' to 'B')
    private val LS = Regex("СМЕТА\\s*№\\s*(\\S+)\\s+НА\\s+(.+)$", RegexOption.IGNORE_CASE)
    private val RAZDEL = Regex("^РАЗДЕЛ\\s*№?\\s*[\\d.]*\\s*[:.]?\\s*")
    /** lib/f2-dublikat/tekshiruv.ts ESKI_SMETA: an old estimate kept in the same tree does not take part. */
    private val ESKI_SMETA = Regex("ekspertiza\\s*(gacha|dan\\s*oldin)|до\\s+экспертиз", RegexOption.IGNORE_CASE)
    private val RES_TUR = setOf("rs", "mat", "ob")
    private val POZ_TUR = setOf("bl", "mat", "ob")

    fun norm(s: String?): String = s.orEmpty().replace('Ё', 'Е').replace('ё', 'е').replace(BOSHLIQ, " ").trim().uppercase()
    fun kodNorm(k: String?): String = norm(k).replace(" ", "").map { GOMOGLIF[it] ?: it }.joinToString("")
    fun lsAjrat(matn: String?): Pair<String, String>? = LS.find(norm(matn))?.let { it.groupValues[1] to it.groupValues[2].trim() }
    fun razdelNorm(s: String?): String = norm(s).replace(RAZDEL, "")
    fun bolimKalit(kod: String?, nom: String?): String = listOfNotNull(kod, nom).filter { it.isNotEmpty() }.joinToString(" ").ifEmpty { "—" }

    /** Estimate tree -> positions: works and standalone materials/equipment; second = rows left out as an old estimate. */
    fun pozitsiyalar(rows: List<VQator>): Pair<List<Pozitsiya>, Int> {
        val byId = rows.associateBy { it.id }
        val bolalar = rows.filter { it.otaId != null }.groupBy { it.otaId }
        val yolKesh = HashMap<Long, Pair<List<VQator>, Boolean>>()
        fun yolOl(id: Long?): Pair<List<VQator>, Boolean> {
            if (id == null) return emptyList<VQator>() to false
            return yolKesh.getOrPut(id) {
                val zanjir = ArrayList<VQator>()
                var p: Long? = id
                while (p != null && zanjir.size < 64) { val q = byId[p] ?: break; zanjir.add(q); p = q.otaId }
                zanjir.reverse()
                zanjir.filter { it.tur == "rz" } to zanjir.any { ESKI_SMETA.containsMatchIn(it.nom.orEmpty()) }
            }
        }
        var chiqarildi = 0
        val out = ArrayList<Pozitsiya>()
        for (r in rows) {
            val tur = r.tur.orEmpty()
            if (tur !in POZ_TUR) continue
            val ota = r.otaId?.let { byId[it] }
            if (tur != "bl" && ota != null && ota.tur != "rz") continue // a material inside a work is its resource
            val (yol, eski) = yolOl(r.otaId)
            if (eski || ESKI_SMETA.containsMatchIn(r.nom.orEmpty())) { chiqarildi++; continue }
            val ls = yol.firstNotNullOfOrNull { lsAjrat(it.nom) } ?: yol.firstOrNull()?.let { "" to razdelNorm(it.nom) }
            val res = if (tur == "bl") bolalar[r.id].orEmpty().filter { it.tur in RES_TUR }.map { VRes(it.kod, it.norma, it.hajm) } else emptyList()
            out.add(Pozitsiya(r.id, ls?.first?.ifEmpty { null }, ls?.second, r.kod, r.nom.orEmpty().trim(), r.birlik, r.hajm, res))
        }
        return out to chiqarildi
    }

    /** Price catalogue of the current estimate: code -> the most frequent price. A row without a price is not in it. */
    fun katalog(rows: List<VQator>): Map<String, Double> {
        val sanoq = LinkedHashMap<String, LinkedHashMap<Double, Int>>()
        for (r in rows) {
            if (r.tur !in RES_TUR) continue
            val k = kodNorm(r.kod)
            val n = r.narx ?: continue
            if (k.isEmpty()) continue
            val m = sanoq.getOrPut(k) { LinkedHashMap() }
            m[n] = (m[n] ?: 0) + 1
        }
        // The first one with the highest count, as on the site.
        return sanoq.mapValues { (_, m) -> var eng = 0.0; var soni = -1; m.forEach { (narx, s) -> if (s > soni) { eng = narx; soni = s } }; eng }
    }

    /** Code -> its most frequent category (site `katalogQur`); a code without one is not in it. */
    fun katlar(rows: List<VQator>): Map<String, String> {
        val sanoq = LinkedHashMap<String, LinkedHashMap<String, Int>>()
        for (r in rows) {
            val kat = r.kat?.takeIf { it.isNotEmpty() } ?: continue
            val k = kodNorm(r.kod)
            if (r.tur !in RES_TUR || r.narx == null || k.isEmpty()) continue
            val m = sanoq.getOrPut(k) { LinkedHashMap() }
            m[kat] = (m[kat] ?: 0) + 1
        }
        return sanoq.mapValues { (_, m) -> m.entries.fold("" to -1) { eng, (kat, s) -> if (s > eng.second) kat to s else eng }.first }
    }

    fun pul(kod: String?, hajm: Double?, resurslar: List<VRes>, katalog: Map<String, Double>, katlar: Map<String, String> = emptyMap()): Pul {
        val kesim = HashMap<String?, Double>()
        var summa = 0.0; var narxlandi = 0; var narxsiz = 0
        for (r in resurslar.ifEmpty { listOf(VRes(kod, 1.0, hajm)) }) {
            val q = if (r.norma != null && hajm != null) r.norma * hajm else r.hajm
            if (q == null) { narxsiz++; continue }
            val n = katalog[kodNorm(r.kod)]
            if (n == null) { if (q != 0.0) narxsiz++; continue }
            summa += q * n; narxlandi++
            kesim.qosh(mapOf(katlar[kodNorm(r.kod)] to q * n))
        }
        return Pul(if (narxlandi > 0) summa else if (narxsiz > 0) null else 0.0, narxsiz, kesim)
    }

    /** Same rule as the database function `t2_smeta_versiya_dava_hajm`. */
    fun davaHajm(m: VMoslik): Double? {
        if (m.qaror != "qurilgan" && m.qaror != "qisman") return null
        val q = (if (m.qaror == "qurilgan") m.eskiHajm else m.qurilganHajm) ?: return null
        if (m.holat == "ochirilgan" || m.holat == "almashtirilgan") return q
        if (m.holat == "yangi" || m.joriyHajm == null || m.birlikFarq) return null
        return max(q - m.joriyHajm, 0.0)
    }

    fun qarorKerak(m: VMoslik): Boolean = when (m.holat) {
        "kamaygan", "ochirilgan", "almashtirilgan" -> true
        "noaniq" -> m.birlikFarq || m.eskiHajm == null || m.joriyHajm == null || m.eskiHajm > m.joriyHajm
        else -> false
    }

    fun qatorPul(m: VMoslik, eski: Pul?, joriy: Pul?): QatorPul {
        val bosh = Pul(0.0, 0)
        val e = eski ?: if (m.holat == "yangi") bosh else null
        val j = joriy ?: if (m.holat == "ochirilgan") bosh else null
        val farq = if (e?.summa != null && j?.summa != null) j.summa - e.summa else null
        val dh = davaHajm(m)
        var dava: Double? = null
        var davaKesim: AKesim = emptyMap()
        if (dh != null) {
            val joriydan = joriy?.summa != null && m.joriyHajm != null && m.joriyHajm != 0.0 && !m.birlikFarq && m.holat != "ochirilgan" && m.holat != "almashtirilgan"
            if (joriydan) { val f = dh / (m.joriyHajm ?: 1.0); dava = (joriy?.summa ?: 0.0) * f; davaKesim = kopaytir(joriy?.kesim.orEmpty(), f) }
            else if (eski?.summa != null && m.eskiHajm != null && m.eskiHajm != 0.0) { val f = dh / m.eskiHajm; dava = eski.summa * f; davaKesim = kopaytir(eski.kesim, f) }
            else if (dh == 0.0) dava = 0.0
        }
        return QatorPul(e, j, farq, dh, dava, if (farq == null) emptyMap() else ayir(j?.kesim.orEmpty(), e?.kesim.orEmpty()), davaKesim)
    }

    private class Yigma(val nom: String) {
        var eski = 0.0; var joriy = 0.0; var kesilgan = 0.0; var oshgan = 0.0; var dava = 0.0; var soni = 0; var noaniq = 0; var kutilmoqda = 0; var narxsiz = 0
        private val ek = HashMap<String?, Double>(); private val jk = HashMap<String?, Double>(); private val kk = HashMap<String?, Double>(); private val ok = HashMap<String?, Double>()
        private val dk = HashMap<String?, Double>()
        fun qosh(p: QatorPul, m: VMoslik, kerak: Boolean) {
            soni++
            if (m.holat == "noaniq") noaniq++
            if (kerak && m.qaror == "kutilmoqda") kutilmoqda++
            if ((p.eski?.narxsiz ?: 0) + (p.joriy?.narxsiz ?: 0) > 0) narxsiz++
            eski += p.eski?.summa ?: 0.0; joriy += p.joriy?.summa ?: 0.0
            val f = p.farq
            if (f != null && f < 0) { kesilgan -= f; kk.qosh(p.farqKesim, -1.0) } else if (f != null) { oshgan += f; ok.qosh(p.farqKesim) }
            dava += p.dava ?: 0.0
            if (p.eski?.summa != null) ek.qosh(p.eski.kesim)
            if (p.joriy?.summa != null) jk.qosh(p.joriy.kesim)
            dk.qosh(p.davaKesim)
        }
        fun chiqar() = VBolim(nom, eski, joriy, kesilgan, oshgan, dava, soni, noaniq, kutilmoqda, narxsiz, VKesimlar(ek, jk, ayir(jk, ek), kk, ok, dk))
    }

    /** Uploaded version against the current estimate: both sides priced with the current catalogue, so the difference is volume and content only. */
    fun solishtir(poz: List<VPoz>, mos: List<VMoslik>, rows: List<VQator>): VNatija {
        val (joriy, chiqarildi) = pozitsiyalar(rows)
        val kat = katalog(rows)
        val katlar = katlar(rows)
        val pozMap = poz.associateBy { it.id }
        val joriyMap = joriy.associateBy { it.qatorId }
        val jami = Yigma("")
        val bolimlar = LinkedHashMap<String, Yigma>()
        val qatorlar = mos.map { m ->
            val e = m.pozitsiyaId?.let { pozMap[it] }
            val j = m.qatorId?.let { joriyMap[it] }
            val p = qatorPul(m, e?.let { pul(it.kod, it.hajm, it.resurslar, kat, katlar) }, j?.let { pul(it.kod, it.hajm, it.resurslar, kat, katlar) })
            val kerak = qarorKerak(m) || m.tasdiq == "kutilmoqda"
            val bolim = if (e != null) bolimKalit(e.lsKod, e.lsNom) else bolimKalit(j?.lsKod, j?.lsNom)
            jami.qosh(p, m, kerak); bolimlar.getOrPut(bolim) { Yigma(bolim) }.qosh(p, m, kerak)
            VFarq(
                m, e?.kod ?: m.joriyKod, e?.nom ?: m.joriyNom ?: "—", e?.birlik ?: m.joriyBirlik, bolim, listOfNotNull(bolim, e?.razdel, e?.blok).filter { it.isNotBlank() }.joinToString(" › "),
                m.eskiHajm, if (m.holat == "ochirilgan") null else m.joriyHajm, null, null, p.eski?.summa, p.joriy?.summa, p.farq, (p.eski?.narxsiz ?: 0) + (p.joriy?.narxsiz ?: 0) > 0,
                p.davaHajm, p.dava, kerak,
            )
        }
        val b = jami.chiqar()
        return VNatija(qatorlar.sortedBy { it.farq ?: 0.0 }, bolimlar.values.map { it.chiqar() }.sortedByDescending { it.kesilgan }, b, b.joriy - b.eski, chiqarildi)
    }

    private fun birlikNarx(summa: Double?, hajm: Double?): Double? = if (summa == null || hajm == null || hajm == 0.0) null else yaxlit2(summa / hajm)

    /** Activated version: old rows with their own prices against the active rows (site `faollashtirishFarqi`; its F-2 part stays on the site). */
    fun faollashtirish(poz: List<VPoz>, mos: List<VMoslik>, eskiRows: List<VQator>, yangiRows: List<VQator>): VNatija {
        val pozMap = poz.associateBy { it.id }
        val eskiMap = eskiRows.associateBy { it.id }
        val yangiMap = yangiRows.associateBy { it.id }
        var oshgan = 0.0; var kesilgan = 0.0
        val qatorlar = mos.map { m ->
            val p = m.pozitsiyaId?.let { pozMap[it] }
            val eq = p?.eskiQatorId?.let { eskiMap[it] }
            val yq = m.qatorId?.let { yangiMap[it] }
            val eh = if (p == null) null else p.hajm ?: eq?.hajm
            val es = if (p == null) null else eq?.summa ?: p.eskiSumma
            val yh = if (yq == null) null else yq.hajm ?: m.joriyHajm
            val ys = yq?.summa
            val farq = when {
                es != null && ys != null -> yaxlit2(ys - es)
                p == null && ys != null -> ys
                es != null && yq == null -> -es
                else -> null
            }
            if (farq != null) { if (farq < 0) kesilgan -= farq else oshgan += farq }
            VFarq(
                m, p?.kod ?: m.joriyKod, p?.nom ?: m.joriyNom ?: "—", p?.birlik ?: m.joriyBirlik, p?.lsNom ?: p?.razdel ?: "—", p?.lsNom ?: p?.razdel ?: "", eh, yh,
                birlikNarx(es, eh), birlikNarx(ys, yh), es, ys, farq, (p != null && es == null) || (yq != null && ys == null), davaHajm(m), null, qarorKerak(m) || m.tasdiq == "kutilmoqda",
            )
        }
        fun yig(xs: List<VQator>) = yaxlit2(xs.filter { it.tur in RES_TUR }.sumOf { it.summa ?: 0.0 })
        // Site `katKesimYigish`: a resource without a sum is not in the cut.
        fun kesim(xs: List<VQator>): AKesim = HashMap<String?, Double>().apply { xs.forEach { x -> if (x.tur in RES_TUR && x.summa != null) qosh(mapOf(x.kat to x.summa)) } }
        val eski = yig(eskiRows); val yangi = yig(yangiRows)
        val ek = kesim(eskiRows); val jk = kesim(yangiRows)
        val narxsiz = (eskiRows + yangiRows).count { it.tur in RES_TUR && it.narx == null }
        val jami = VBolim("", eski, yangi, kesilgan, oshgan, 0.0, mos.size, mos.count { it.holat == "noaniq" }, qatorlar.count { it.kerak && it.moslik.qaror == "kutilmoqda" }, narxsiz, VKesimlar(ek, jk, ayir(jk, ek)))
        return VNatija(qatorlar.sortedByDescending { kotlin.math.abs(it.farq ?: 0.0) }, emptyList(), jami, yaxlit2(yangi - eski), 0)
    }
}
