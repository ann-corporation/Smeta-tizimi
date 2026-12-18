package uz.anncorp.qurai.ui.hujjat

import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put

/*
 * Hujjat TAVSIFI quruvchisi (ui-common `:shared` ni ko'rmaydi, shuning uchun hujjat tuzilmasi JSON bilan beriladi; platforma uni `:shared` dagi
 * `RasmiyTavsif.yoz` ga uzatadi va .xlsx oladi). Shartnoma hujjati: `shared/.../core/xlsx/RasmiyTavsif.kt`. Bu yerda hech narsa hisoblanmaydi:
 * qiymatlar serverdan kelganicha, formulalar saytdagidek (qator raqami `{r}`, ustun harfi `{cN}`).
 */
object HujjatTavsif {
    /** Ustun turi kalitlari: tartib | kod | matn | birlik | hajm | narx | pul | foiz | norma | texnik. */
    fun ustun(sarlavha: String, kenglik: Double, tur: String, guruh: String? = null, yashirin: Boolean = false, belgi: Boolean = false): JsonObject = buildJsonObject {
        put("sarlavha", sarlavha); put("kenglik", kenglik); put("tur", tur)
        if (guruh != null) put("guruh", guruh)
        if (yashirin) put("yashirin", true)
        if (belgi) put("belgi", true)
    }

    /** Katak qiymati: null = bo'sh. */
    fun q(v: Any?): JsonElement = when (v) {
        null -> JsonNull
        is Number -> JsonPrimitive(v)
        is String -> JsonPrimitive(v)
        else -> JsonPrimitive(v.toString())
    }

    /** Formula (`=` siz; `{r}` / `{cN}` almashtiriladi) va keshlangan natija [v] (Excel `fullCalcOnLoad` bilan qayta hisoblaydi). */
    fun formula(f: String, v: Double?, uslub: String? = null): JsonObject = buildJsonObject {
        put("f", f); put("v", v?.let { JsonPrimitive(it) } ?: JsonNull); if (uslub != null) put("uslub", uslub)
    }

    /** Shu ustunning `jamiga=true` qatorlari yig'indisi (`SUM`), keshlangan [v]. */
    fun jamiSum(ustun: Int, v: Double?): JsonObject = buildJsonObject { put("jamiSum", ustun); put("v", v?.let { JsonPrimitive(it) } ?: JsonNull) }

    fun qator(tur: String, q: List<JsonElement>, jamiga: Boolean = false): JsonObject = buildJsonObject {
        put("op", "qator"); put("tur", tur); put("q", JsonArray(q)); if (jamiga) put("jamiga", true)
    }

    fun amal(op: String, matn: String? = null): JsonObject = buildJsonObject { put("op", op); if (matn != null) put("matn", matn) }

    fun juftlar(l: List<Pair<String, String?>>): JsonArray = JsonArray(l.map { JsonArray(listOf(JsonPrimitive(it.first), it.second?.let { s -> JsonPrimitive(s) } ?: JsonNull)) })

    /** Imzo bloki: har tomon (rol, nom?, lavozim?). */
    fun imzo(tomonlar: List<Triple<String, String?, String?>>): JsonObject = buildJsonObject {
        put("op", "imzo")
        put("tomonlar", JsonArray(tomonlar.map { t -> buildJsonObject { put("rol", t.first); t.second?.let { put("nom", it) }; t.third?.let { put("lavozim", it) } } }))
    }

    /** «ПОЗИЦИИ, ТРЕБУЮЩИЕ ВНИМАНИЯ» ro'yxati: (nom, sabab, joy?). Bo'sh ro'yxat — hech narsa yozilmaydi. */
    fun diqqat(bandlar: List<Triple<String, String, String?>>): JsonObject = buildJsonObject {
        put("op", "diqqat")
        put("bandlar", JsonArray(bandlar.map { b -> buildJsonObject { put("nom", b.first); put("sabab", b.second); b.third?.let { put("joy", it) } } }))
    }

    /** Erkin blok katagi (c1..c2 birlashadi). [tur]: yorliq | qiymat | quti | qutiQalin | imzo | izoh | ost | qalin. [matn] — q()/formula(). */
    fun blokKatak(c1: Int, matn: JsonElement, c2: Int? = null, tur: String? = null): JsonObject = buildJsonObject {
        put("c1", c1); if (c2 != null) put("c2", c2); put("matn", matn); if (tur != null) put("tur", tur)
    }

    /** Maxsus sarlavha katagi (Форма № 3): [qator] — sarlavha ichidagi 0-asosli qator, [qatorlar] — vertikal birlashma. */
    fun sarlavhaKatak(c1: Int, qator: Int, matn: String, c2: Int? = null, qatorlar: Int = 1): JsonObject = buildJsonObject {
        put("c1", c1); put("qator", qator); put("matn", matn); if (c2 != null) put("c2", c2); if (qatorlar > 1) put("qatorlar", qatorlar)
    }

    class Varaq(
        val nom: String, val sarlavha: String, val ustunlar: List<JsonObject>, val amallar: List<JsonObject>,
        val ostSarlavha: List<String> = emptyList(), val titul: List<Pair<String, String?>> = emptyList(),
        val kattaHarf: Boolean = true, val yonalish: String? = null, val muzlatUstun: Int = 0,
        /** Titul ostidagi alohida son katagi (yorliq, qiymat, birlik); qiymat null — bo'sh katak. */
        val titulSumma: Triple<String, Double?, String>? = null,
        /** Ikki tomon rekvizitlari yonma-yon: (chapYorliq, chapQiymat, ongYorliq, ongQiymat); ikkala qiymat bo'sh qator tashlanadi. */
        val ikkiTomonRekvizit: List<List<String?>> = emptyList(),
        val oldBloklar: List<List<JsonObject>> = emptyList(),
        /** (qatorSoni, kataklar, balandliklar) — berilsa guruhli avtomatik sarlavha o'rniga. */
        val maxsusSarlavha: Triple<Int, List<JsonObject>, List<Double>>? = null,
        val yuqoriTitul: List<Pair<String, String?>> = emptyList(), val filtr: Boolean = false, val muzlatma: Boolean = true,
    ) {
        fun json(): JsonObject = buildJsonObject {
            put("nom", nom); put("sarlavha", sarlavha); put("kattaHarf", kattaHarf)
            put("ostSarlavha", JsonArray(ostSarlavha.map { JsonPrimitive(it) }))
            put("titul", juftlar(titul))
            if (yuqoriTitul.isNotEmpty()) put("yuqoriTitul", juftlar(yuqoriTitul))
            titulSumma?.let { t -> put("titulSumma", buildJsonObject { put("yorliq", t.first); put("qiymat", t.second?.let { JsonPrimitive(it) } ?: JsonNull); put("birlik", t.third) }) }
            if (ikkiTomonRekvizit.isNotEmpty()) put("ikkiTomonRekvizit", JsonArray(ikkiTomonRekvizit.map { r -> JsonArray(r.map { s -> s?.let { JsonPrimitive(it) } ?: JsonNull }) }))
            if (oldBloklar.isNotEmpty()) put("oldBloklar", JsonArray(oldBloklar.map { JsonArray(it) }))
            maxsusSarlavha?.let { m -> put("maxsusSarlavha", buildJsonObject { put("qatorSoni", m.first); put("kataklar", JsonArray(m.second)); put("balandliklar", JsonArray(m.third.map { JsonPrimitive(it) })) }) }
            put("ustunlar", JsonArray(ustunlar)); put("amallar", JsonArray(amallar))
            if (yonalish != null) put("yonalish", yonalish)
            put("muzlatUstun", muzlatUstun)
            if (filtr) put("filtr", true)
            if (!muzlatma) put("muzlatma", false)
        }
    }

    /** [dizayn] = kompaniya `hujjat.dizayn` ichidagi `_uslub` (null = sukut «kontrastli»; sanitayzer `:shared` da). */
    fun hujjat(varaqlar: List<Varaq>, dizayn: JsonObject? = null, mavzu: String = "kulrang"): JsonObject = buildJsonObject {
        put("versiya", 1); put("mavzu", mavzu)
        put("dizayn", dizayn ?: JsonNull)
        put("varaqlar", JsonArray(varaqlar.map { it.json() }))
    }
}
