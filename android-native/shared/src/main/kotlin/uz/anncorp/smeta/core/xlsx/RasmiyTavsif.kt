package uz.anncorp.smeta.core.xlsx

import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.doubleOrNull
import kotlinx.serialization.json.intOrNull

/**
 * Hujjat TAVSIFI (JSON) -> .xlsx. `:ui-common` (Windows + Android umumiy UI) `:shared` ni ko'rmaydi, shuning uchun hujjat tuzilmasi (sarlavha, titul, ustunlar, qatorlar,
 * formulalar) JSON bilan beriladi va shu yerda [RasmiyVaraq] bilan yasaladi. Hamma keyingi hujjatlar (nazorat jurnali, tender bayonnomasi, kompaniya eksporti) shu shartnomani qayta ishlatadi.
 *
 * Tavsif:
 * ```
 * { "versiya": 1, "dizayn": <kompaniya hujjat.dizayn ichidagi _uslub yoki null>, "mavzu": "kulrang",
 *   "varaqlar": [ {
 *     "nom": "...", "sarlavha": "...", "ostSarlavha": ["..."], "titul": [["yorliq","qiymat"]], "yuqoriTitul": [...],
 *     "titulSumma": {"yorliq":"...","qiymat":123.0|null,"birlik":"..."}, "ikkiTomonRekvizit": [["chapYorliq","chapQiymat","ongYorliq","ongQiymat"]],
 *     "oldBloklar": [[{"c1":0,"c2":3,"matn":"...","tur":"quti"}]], "maxsusSarlavha": {"qatorSoni":3,"kataklar":[{"c1":0,"c2":1,"qator":0,"qatorlar":2,"matn":"..."}],"balandliklar":[18.0]},
 *     "ustunlar": [ {"sarlavha":"№","kenglik":5,"tur":"tartib","guruh":null,"yashirin":false,"belgi":false} ],
 *     "yonalish": "landscape"|"portrait"|null, "muzlatUstun": 0, "muzlatma": true, "kattaHarf": false, "filtr": false,
 *     "amallar": [ {"op":"qator","tur":"oddiy|ish|bolim|jami|vsego","q":[ ...qiymatlar... ],"jamiga":true,"daraja":0,"rang":null},
 *                  {"op":"bolim","matn":"..."}, {"op":"izoh","matn":"..."}, {"op":"sarlavhaMatn","matn":"..."}, {"op":"bosh"}, {"op":"filtrOxiri"},
 *                  {"op":"imzo","tomonlar":[{"rol":"ЗАКАЗЧИК","nom":null,"lavozim":null}]},
 *                  {"op":"diqqat","bandlar":[{"nom":"...","sabab":"...","joy":null}]} ] } ] }
 * ```
 * Qiymat: `null` = bo'sh; matn; son; `{"f":"G{r}+H{r}","v":12.5,"uslub":"norma|foiz"}` = formula + keshlangan natija (`v` son, matn yoki null);
 * `{"n":0.5,"uslub":"foiz"}` = formulasiz son boshqa formatda; `{"jamiSum":6,"v":123.4}` = shu ustunning `"jamiga":true` qatorlari yig'indisi formulasi (qator yo'q bo'lsa katak bo'sh).
 * Formulada `{r}` — shu qator raqami, `{cN}` — N-ustun (0-asosli) harfi. Hisob-kitob SERVERdan keladi: bu yerda hech narsa qayta hisoblanmaydi.
 */
object RasmiyTavsif {
    class Natija(val bytes: ByteArray, val yacheykalar: Int, val xesh: String)

    private fun JsonElement?.obj() = this as? JsonObject
    private fun JsonElement?.arr() = this as? JsonArray
    private fun JsonElement?.prim() = (this as? JsonPrimitive)?.takeIf { it !is JsonNull }
    private fun JsonElement?.str() = prim()?.takeIf { it.isString }?.content
    private fun JsonElement?.dbl() = prim()?.takeIf { !it.isString }?.doubleOrNull
    private fun JsonElement?.bool() = prim()?.takeIf { !it.isString }?.booleanOrNull

    private fun xato(m: String): Nothing = throw IllegalArgumentException("TAVSIF_XATO: $m")

    private fun ustunTuri(s: String?): UstunTuri = when (s) {
        "tartib" -> UstunTuri.TARTIB; "kod" -> UstunTuri.KOD; "matn" -> UstunTuri.MATN; "birlik" -> UstunTuri.BIRLIK; "hajm" -> UstunTuri.HAJM
        "narx" -> UstunTuri.NARX; "pul" -> UstunTuri.PUL; "foiz" -> UstunTuri.FOIZ; "norma" -> UstunTuri.NORMA; "texnik" -> UstunTuri.TEXNIK
        else -> xato("noma'lum ustun turi '$s'")
    }

    private fun qatorTuri(s: String?): QatorTuri = when (s) {
        "oddiy" -> QatorTuri.ODDIY; "ish" -> QatorTuri.ISH; "bolim" -> QatorTuri.BOLIM; "jami" -> QatorTuri.JAMI; "vsego" -> QatorTuri.VSEGO
        else -> xato("noma'lum qator turi '$s'")
    }

    private fun format(s: String?): XFormat? = when (s) { "norma" -> XFormat.NORMA; "foiz" -> XFormat.FOIZ; else -> null }

    /** Kataklar yig'indisi formulasi (`=` siz): oraliqlarga siqilgan, 250 dan ortiq bo'lak bo'lsa ichma-ich SUM (Excel 255 argument cheklovi). */
    fun sumRefs(harf: String, qatorlar: List<Int>): String {
        var parts = oraliqlar(harf, qatorlar)
        if (parts.isEmpty()) return "0"
        while (parts.size > 250) parts = parts.chunked(250).map { "SUM(${it.joinToString(",")})" }
        return "SUM(${parts.joinToString(",")})"
    }

    private fun oraliqlar(harf: String, qatorlar: List<Int>): List<String> {
        val r = qatorlar.distinct().sorted()
        val out = mutableListOf<String>()
        var i = 0
        while (i < r.size) {
            var j = i
            while (j + 1 < r.size && r[j + 1] == r[j] + 1) j++
            out.add(if (r[i] == r[j]) "$harf${r[i]}" else "$harf${r[i]}:$harf${r[j]}")
            i = j + 1
        }
        return out
    }

    private val ORIN = Regex("\\{(r|a|z|c(\\d+))\\}")

    /** `{r}` = shu qator, `{cN}` = N-ustun harfi, `{a}`/`{z}` = joriy `jamiga` guruhining birinchi/oxirgi qator raqami (guruh bo'sh bo'lsa xato). */
    private fun formulaMatni(f: String, qator: Int, jamiga: List<Int>): String = ORIN.replace(f) { m ->
        when (m.groupValues[1]) {
            "r" -> qator.toString()
            "a" -> (jamiga.minOrNull() ?: xato("{a}: jamiga qatorlari yo'q")).toString()
            "z" -> (jamiga.maxOrNull() ?: xato("{z}: jamiga qatorlari yo'q")).toString()
            else -> Xlsx.harf(m.groupValues[2].toInt())
        }
    }

    private fun qiymat(e: JsonElement?, qator: Int, jamigaQatorlar: List<Int>): XQiymat {
        if (e == null || e is JsonNull) return XQiymat.Bosh
        val o = e.obj()
        if (o == null) {
            val p = e as? JsonPrimitive ?: xato("qiymat shakli")
            return if (p.isString) XQiymat.Matn(p.content) else p.doubleOrNull?.let { XQiymat.Son(it) } ?: XQiymat.Bosh
        }
        val fm = format(o["uslub"].str())
        o["jamiSum"]?.let { c ->
            val col = c.dbl()?.toInt() ?: xato("jamiSum ustuni")
            if (jamigaQatorlar.isEmpty()) return XQiymat.Bosh
            return XQiymat.Formula(sumRefs(Xlsx.harf(col), jamigaQatorlar), o["v"].dbl(), o["v"].str(), fm)
        }
        o["f"].str()?.let { f -> return XQiymat.Formula(formulaMatni(f, qator, jamigaQatorlar),o["v"].dbl(), o["v"].str(), fm) }
        if ("n" in o) return o["n"].dbl()?.let { XQiymat.Son(it, fm) } ?: XQiymat.Bosh
        xato("noma'lum qiymat obyekti")
    }

    private fun juftlar(e: JsonElement?): List<Pair<String, String?>> =
        e.arr().orEmpty().map { x -> val a = x.arr() ?: xato("titul juftligi"); (a.getOrNull(0).str() ?: "") to a.getOrNull(1).str() }

    private fun JsonArray?.orEmpty(): List<JsonElement> = this ?: emptyList()

    fun yoz(tavsif: JsonObject): Natija {
        val dizayn = HujjatDizayn.tozala(tavsif["dizayn"])
        val mavzu = tavsif["mavzu"].str()?.takeIf { it in RangMavzulari.MAVZULAR } ?: "kulrang"
        val varaqlarJson = tavsif["varaqlar"].arr().orEmpty()
        if (varaqlarJson.isEmpty()) xato("varaq yo'q")
        val varaqlar = varaqlarJson.map { vj ->
            val v = vj.obj() ?: xato("varaq shakli")
            val ustunlar = v["ustunlar"].arr().orEmpty().map { uj ->
                val u = uj.obj() ?: xato("ustun shakli")
                RasmiyUstun(u["sarlavha"].str() ?: "", u["kenglik"].dbl() ?: 12.0, ustunTuri(u["tur"].str()), u["guruh"].str()?.takeIf { it.isNotEmpty() }, u["yashirin"].bool() == true, u["belgi"].bool() == true)
            }
            if (ustunlar.isEmpty()) xato("ustun yo'q")
            val rv = RasmiyVaraq(RasmiyVaraqSozlama(
                nom = v["nom"].str() ?: "Лист", sarlavha = v["sarlavha"].str() ?: "",
                ostSarlavha = v["ostSarlavha"].arr().orEmpty().mapNotNull { it.str() },
                titul = juftlar(v["titul"]), yuqoriTitul = juftlar(v["yuqoriTitul"]), ustunlar = ustunlar,
                titulSumma = v["titulSumma"].obj()?.let { t -> TitulSumma(t["yorliq"].str() ?: "", t["qiymat"].dbl(), t["birlik"].str() ?: "") },
                ikkiTomonRekvizit = v["ikkiTomonRekvizit"].arr().orEmpty().map { a ->
                    val x = a.arr() ?: xato("rekvizit qatori")
                    Rekvizit4(x.getOrNull(0).str() ?: "", x.getOrNull(1).str(), x.getOrNull(2).str() ?: "", x.getOrNull(3).str())
                },
                oldBloklar = v["oldBloklar"].arr().orEmpty().map { b ->
                    (b.arr() ?: xato("blok qatori")).map { kj ->
                        val k = kj.obj() ?: xato("blok katagi")
                        BlokKatak(k["c1"].dbl()?.toInt() ?: xato("blok c1"), k["c2"].dbl()?.toInt(), qiymat(k["matn"], 0, emptyList()), k["tur"].str())
                    }
                },
                maxsusSarlavha = v["maxsusSarlavha"].obj()?.let { m ->
                    MaxsusSarlavha(
                        m["qatorSoni"].dbl()?.toInt() ?: xato("maxsus qatorSoni"),
                        m["kataklar"].arr().orEmpty().map { kj ->
                            val k = kj.obj() ?: xato("sarlavha katagi")
                            SarlavhaKatak(k["c1"].dbl()?.toInt() ?: xato("sarlavha c1"), k["qator"].dbl()?.toInt() ?: 0, k["matn"].str() ?: "", k["c2"].dbl()?.toInt(), k["qatorlar"].dbl()?.toInt() ?: 1)
                        },
                        m["balandliklar"].arr().orEmpty().mapNotNull { it.dbl() },
                    )
                },
                yonalish = v["yonalish"].str()?.takeIf { it == "portrait" || it == "landscape" },
                muzlatUstun = v["muzlatUstun"].dbl()?.toInt() ?: 0, muzlatma = v["muzlatma"].bool() != false,
                kattaHarf = v["kattaHarf"].bool() != false, filtr = v["filtr"].bool() == true, dizayn = dizayn, mavzu = mavzu,
            ))
            var jamiga = mutableListOf<Int>()
            for (aj in v["amallar"].arr().orEmpty()) {
                val a = aj.obj() ?: xato("amal shakli")
                when (val op = a["op"].str()) {
                    "qator" -> {
                        val tur = qatorTuri(a["tur"].str())
                        val q = a["q"].arr().orEmpty()
                        val rangsiz = a["rangsiz"].bool() == true
                        val qq = rv.qator(tur, a["daraja"].dbl()?.toInt() ?: 0, a["rang"].str(), rangsiz, a["uslub"].str()) { r -> q.map { qiymat(it, r, jamiga) } }
                        if (a["jamiga"].bool() == true) jamiga.add(qq)
                        if (tur == QatorTuri.JAMI || tur == QatorTuri.VSEGO) jamiga = mutableListOf()
                    }
                    "bolim" -> rv.bolim(a["matn"].str() ?: "", a["daraja"].dbl()?.toInt() ?: 0)
                    "izoh" -> rv.izoh(a["matn"].str() ?: "")
                    "sarlavhaMatn" -> rv.sarlavhaMatn(a["matn"].str() ?: "")
                    "bosh" -> rv.bosh()
                    "filtrOxiri" -> rv.filtrOxiri(rv.r - 1)
                    "imzo" -> rv.imzo(a["tomonlar"].arr().orEmpty().map { t -> val o = t.obj() ?: xato("imzo tomoni"); ImzoTomon(o["rol"].str() ?: "", o["nom"].str(), o["lavozim"].str()) })
                    "diqqat" -> rv.diqqat(a["bandlar"].arr().orEmpty().map { b -> val o = b.obj() ?: xato("diqqat bandi"); Triple(o["nom"].str() ?: "", o["sabab"].str() ?: "", o["joy"].str()) })
                    else -> xato("noma'lum amal '$op'")
                }
            }
            rv
        }
        val k = RasmiyKitob.yoz(varaqlar)
        return Natija(k.bytes, k.yacheykalar, XlsxHisob.mazmunXeshi(k.bytes))
    }
}
