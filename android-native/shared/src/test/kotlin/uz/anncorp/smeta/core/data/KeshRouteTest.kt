package uz.anncorp.smeta.core.data

import kotlinx.serialization.json.Json
import org.junit.Assert.assertEquals
import org.junit.Test

class KeshRouteTest {
    private fun route(path: String, method: String, body: String) = keshRoute(path, method, Json.parseToJsonElement(body)).let { it.first to it.second.toString() }

    @Test fun rahbarPanelGoesToKesh() {
        assertEquals("/api/kesh" to """{"rpc":"t2_kesh_rahbar_panel_v1","kompaniya_id":8,"obyekt_id":21}""",
            route("/api/sb", "POST", """{"soro":"rahbar_panel_v1","kompaniya_id":8,"obyekt_id":21}"""))
    }
    @Test fun aktReestriObyektAndAktSummaGoToKesh() {
        assertEquals("/api/kesh" to """{"rpc":"t2_kesh_akt_reestr_v1","obyekt_id":101,"tur":"f2"}""", route("/api/sb", "POST", """{"soro":"akt_reestr_obyekt_v1","obyekt_id":101,"tur":"f2"}"""))
        assertEquals("/api/kesh" to """{"rpc":"t2_kesh_akt_summa_v1","akt_id":503}""", route("/api/sb", "POST", """{"soro":"akt_summa_paket_v1","akt_id":503}"""))
    }
    @Test fun everythingElseIsUntouched() {
        val kompaniya = """{"soro":"akt_reestr_kompaniya_v1","kompaniya_id":8,"tur":"f2"}"""   // no cached wrapper: stays on /api/sb
        assertEquals("/api/sb" to kompaniya, route("/api/sb", "POST", kompaniya))
        val jadval = """{"jadval":"t2_obyekt_jami","limit":1}"""
        assertEquals("/api/sb" to jadval, route("/api/sb", "POST", jadval))
        val other = """{"soro":"rahbar_panel_v1","kompaniya_id":8}"""
        assertEquals("/api/sb-yoz" to other, route("/api/sb-yoz", "POST", other))
        assertEquals("/api/sb" to other, route("/api/sb", "GET", other))
    }
}
