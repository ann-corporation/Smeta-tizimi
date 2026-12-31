package uz.anncorp.smeta.core.demo

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import uz.anncorp.smeta.core.data.ApiResult
import java.io.File

/**
 * The on-site part of the demo (work-order signatures, hazard reports, incidents with photos) that behaves like the server: it remembers what was written, a repeated
 * operation id writes nothing twice, and with the phone's network off it does not answer. So the offline path can be tried on a real phone in airplane mode, on
 * invented data, without a sign-in and without touching the real server. The memory is a demo file: leaving the demo deletes it (Demo.wipe).
 */
class DemoMaydon(private val fayl: File, private val tarmoqBor: () -> Boolean) {
    private val json = Json { ignoreUnknownKeys = true }
    /** One line per write: operation id, action, order or report id, place. */
    private fun yozuvlar(): List<List<String>> = runCatching { fayl.readLines().filter { it.isNotBlank() }.map { it.split('\t') } }.getOrDefault(emptyList())
    private fun ok(s: String) = ApiResult(200, json.parseToJsonElement(s))
    private fun JsonObject.m(k: String) = (this[k] as? JsonPrimitive)?.content.orEmpty()

    /** null = not an on-site call: the rest of the demo answers. */
    @Synchronized fun javob(path: String, body: JsonElement?): ApiResult? {
        val o = body as? JsonObject ?: return null
        val usta = o.m("kompaniya_id") == USTA_KOMPANIYA || o.m("filtr").contains("kompaniya_id=eq.$USTA_KOMPANIYA")
        val natija = when {
            path.startsWith("/api/sb-yoz") && o.m("amal") in AMALLAR -> yoz(o)
            path.startsWith("/api/sb") && !path.startsWith("/api/sb-yoz") -> when {
                o.m("soro") == "maydon_ol_v1" && o.m("bolim") == "naryad_imzo" -> imzolar(usta, (o["filtr"] as? JsonObject)?.m("obyekt_id").orEmpty())
                o.m("soro") == "hse_xabarlar_v1" -> xabarlar()
                o.m("jadval") == "t2_obyekt_jami" && usta -> """{"ok":true,"soni":1,"jamiServerda":1,"toliq":true,"qatorlar":[{"id":$USTA_OBYEKT,"nom":"Demo turar-joy, 2-blok","tur":"turar-joy","kompaniya_id":$USTA_KOMPANIYA,"qator_soni":3}]}"""
                else -> null
            }
            else -> null
        } ?: return null
        return if (tarmoqBor()) ok(natija) else ApiResult(0, null)
    }

    private fun yoz(o: JsonObject): String {
        if (!tarmoqBor()) return "{}"
        val op = o.m("operation_id")
        val eski = yozuvlar()
        if (eski.none { it[0] == op }) fayl.appendText(listOf(op, o.m("amal"), o.m("naryad_id") + o.m("yozuv_id"), o.m("rol") + o.m("xabar_amal")).joinToString("\t") + "\n")
        return """{"ok":true,"id":${41 + yozuvlar().map { it[0] }.indexOf(op)},"takror":${eski.any { it[0] == op }}}"""
    }

    private fun imzolar(usta: Boolean, obyekt: String): String {
        val qoyilgan = yozuvlar().filter { it.getOrNull(1) == "maydon_naryad_imzo_v1" }.map { it[2] to it[3] }.toMutableList()
        if (obyekt == "101") qoyilgan += "4" to "master"
        val q = qoyilgan.joinToString(",") { (id, r) -> """{"naryad_id":$id,"rol":"$r","imzolandi":"2026-12-31T09:00:00Z","ozgargan":false,"yaroqli":true}""" }
        val n = if (usta && obyekt == USTA_OBYEKT) """
            {"id":71,"raqam":"N-2026-71","usta_nom":"Bobur Aliev","brigada":"Beton brigadasi","holat":"bajarildi","ishlar":"Poydevor betoni M300","versiya":2,"satrlar":[{"nom":"Poydevor betoni M300","birlik":"m3","kat":"ЧЕЛ","hajm":42.5}]},
            {"id":72,"raqam":"N-2026-72","usta_nom":"Bobur Aliev","brigada":"Beton brigadasi","holat":"bajarildi","ishlar":"Armatura o‘rnatish","versiya":3,"satrlar":[{"nom":"Armatura o‘rnatish","birlik":"t","kat":"ЧЕЛ","hajm":2.4},{"nom":"Kran","birlik":"mash-soat","kat":"МАШ","hajm":null}]}"""
        else if (obyekt == "101") """{"id":4,"raqam":"N-2026-4","usta_nom":"Bobur Aliev","holat":"bajarildi","ishlar":"G‘isht terish","versiya":5,"satrlar":[{"nom":"G‘isht terish","birlik":"m3","kat":"ЧЕЛ","hajm":18}]}""" else ""
        return """{"ok":true,"natija":{"ok":true,"kerak":["master","brigadir"],"qatorlar":[$q],"naryadlar":[$n]}}"""
    }

    private fun xabarlar(): String {
        val javoblar = yozuvlar().filter { it.getOrNull(1) == "hse_xabar_yoz_v1" && it[2] == "3" }.map { it[3] }
        val holat = when { "hodisa" in javoblar -> "hodisa"; "bartaraf" in javoblar -> "bartaraf"; "korildi" in javoblar -> "korildi"; else -> "yangi" }
        return """{"ok":true,"natija":{"ok":true,"yopa_oladi":true,"ochiq_soni":1,"fotolar":[],"xabarlar":[{"yozuv_id":3,"obyekt_id":101,"obyekt":"Demo korpus A","vaqt":"2026-12-31T04:10:00Z","matn":"3-qavatda panjara yo‘q","foto":true,"kim":"Demo qorovul","holat":"$holat"}]}}"""
    }

    companion object {
        const val USTA_KOMPANIYA = "2"
        const val USTA_OBYEKT = "201"
        private val AMALLAR = setOf("maydon_naryad_imzo_v1", "hse_xabar_yoz_v1", "hse_hodisa_yoz_v1", "hse_hodisa_foto_v1")
    }
}
