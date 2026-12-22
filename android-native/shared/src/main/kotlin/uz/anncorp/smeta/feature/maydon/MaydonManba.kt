package uz.anncorp.smeta.feature.maydon

import kotlinx.coroutines.async
import kotlinx.coroutines.coroutineScope
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import uz.anncorp.smeta.core.data.BffApi
import uz.anncorp.smeta.core.data.arr
import uz.anncorp.smeta.core.data.num
import uz.anncorp.smeta.core.data.obj
import uz.anncorp.smeta.core.data.str
import java.net.URLEncoder

/*
 * Readers of «Qurilish maydoni» — the SAME requests the site makes (frontend/src/api/t2-ish-jurnali.ts, t2-quruvchi.ts, t2-hr.ts, t2-naryad.ts,
 * t2-ijro.ts, t2-zayavka.ts, t2-foto-dalil.ts, t2-tomon.ts, t2-nazorat.ts, t2-ombor.ts, t2-grafik-avto.ts), through the mobile gateway
 * (/api/mobil/bff). No new server function. Every answer is checked at the boundary: a list that is not an array -> Manba.Yoq(sabab).
 * Money columns are never requested (fact/journal) or are ignored (grafik, ombor report).
 */

private fun ok(o: JsonObject?): Boolean = (o?.get("ok") as? JsonPrimitive)?.booleanOrNull == true
private fun id(e: JsonElement?): Long? = e.num()?.let { if (it == Math.floor(it) && it > 0 && it < 9.0e15) it.toLong() else null } ?: e.str()?.trim()?.toLongOrNull()?.takeIf { it > 0 }
private fun matn(e: JsonElement?): String? = e.str()?.trim()?.takeIf { it.isNotEmpty() }
private fun enc(s: String) = URLEncoder.encode(s, "UTF-8")

/** `/api/sb` table read body exactly as the site `sbOqi` sends it (keys absent when the site leaves them out). */
fun sbJadval(jadval: String, filtr: String, ustunlar: String? = null, limit: Int, tartib: String? = null, versiya: String? = null): JsonObject = buildJsonObject {
    put("jadval", jadval); put("filtr", filtr); if (ustunlar != null) put("ustunlar", ustunlar); if (tartib != null) put("tartib", tartib)
    put("limit", limit); if (versiya != null) put("versiya", versiya)
}

/** `{ok:true, qatorlar:[...], toliq?}` -> rows; null when not that shape or the server says the page is incomplete (`toliq:false`) and [toliqShart]. */
internal fun sbQatorlar(body: JsonElement?, toliqShart: Boolean = true): List<JsonObject>? {
    val o = body.obj() ?: return null
    if (!ok(o)) return null
    if (toliqShart && (o["toliq"] as? JsonPrimitive)?.booleanOrNull == false) return null
    return o["qatorlar"].arr()?.mapNotNull { it.obj() }
}

class MaydonManba(private val api: BffApi) {
    private suspend fun sb(body: JsonObject) = api.bff("/api/sb", "POST", body)

    // ---------- Fakt (t2_akt -> t2_akt_qator -> t2_qator) ----------
    suspend fun fakt(obyektId: Long, dan: String, gacha: String): Manba<FaktYozuv> {
        val a = sbQatorlar(sb(sbJadval("t2_akt", "obyekt_id=eq.$obyektId&tur=eq.fakt&holat=neq.bekor", "id,sana", 20000)).body) ?: return Manba.Yoq("Fakt hujjatlari o‘qilmadi")
        val sanaOf = LinkedHashMap<Long, String>()
        for (x in a) { val s = matn(x["sana"])?.take(10); val i = id(x["id"]); if (s != null && i != null && s >= dan && s <= gacha) sanaOf[i] = s }
        if (sanaOf.isEmpty()) return Manba.Bor(emptyList())
        data class Aq(val id: Long?, val akt: Long, val qator: Long, val hajm: Double?)
        val aq = ArrayList<Aq>()
        for (b in sanaOf.keys.chunked(100)) {
            val r = sbQatorlar(sb(sbJadval("t2_akt_qator", "obyekt_id=eq.$obyektId&akt_id=in.(${b.joinToString(",")})&hajm=neq.0", "id,akt_id,qator_id,hajm", 200000)).body)
                ?: return Manba.Yoq("Fakt qatorlari o‘qilmadi")
            r.forEach { x -> val ak = id(x["akt_id"]); val q = id(x["qator_id"]); if (ak != null && q != null) aq.add(Aq(id(x["id"]), ak, q, x["hajm"].num())) }
        }
        val ids = aq.map { it.qator }.distinct()
        data class Meta(val kod: String?, val nom: String?, val birlik: String?, val tur: String?)
        val meta = HashMap<Long, Meta>()
        for (b in ids.chunked(100)) {
            val r = sbQatorlar(sb(sbJadval("t2_qator", "obyekt_id=eq.$obyektId&id=in.(${b.joinToString(",")})", "id,kod,nom,birlik,tur", 1000, versiya = "tarix")).body, toliqShart = false)
                ?: return Manba.Yoq("Smeta qator nomlari o‘qilmadi")
            r.forEach { x -> id(x["id"])?.let { meta[it] = Meta(matn(x["kod"]), matn(x["nom"]), matn(x["birlik"]), matn(x["tur"])) } }
        }
        val out = ArrayList<FaktYozuv>()
        for (x in aq) {
            val h = x.hajm ?: continue; val mt = meta[x.qator] ?: continue
            if (h == 0.0 || (mt.tur != null && mt.tur != "bl")) continue // work rows only; resource rows are not part of the journal
            out.add(FaktYozuv(sanaOf.getValue(x.akt), x.qator, mt.kod, mt.nom ?: "#${x.qator}", mt.birlik, h, x.id))
        }
        return Manba.Bor(out)
    }

    // ---------- Tabel (hr_xodimlar_v1 + hr_oy_v1) ----------
    private suspend fun hr(soro: String, kompaniyaId: Long, oy: String? = null): JsonObject? {
        val r = sb(buildJsonObject { put("soro", soro); put("kompaniya_id", kompaniyaId); if (oy != null) put("oy", oy) })
        val o = r.body.obj() ?: return null
        return if (ok(o)) o["natija"].obj() else null
    }

    private data class Xodim(val kadrId: Long, val ism: String, val obyektlar: List<Triple<Long, String?, String?>>)
    private fun xodimlar(n: JsonObject?): List<Xodim>? = n?.get("xodimlar").arr()?.mapNotNull { e ->
        val x = e.obj() ?: return@mapNotNull null
        Xodim(id(x["kadr_id"]) ?: return@mapNotNull null, matn(x["ism"]) ?: return@mapNotNull null,
            x["obyektlar"].arr()?.mapNotNull { b -> val o = b.obj() ?: return@mapNotNull null; Triple(id(o["obyekt_id"]) ?: return@mapNotNull null, kun10(o["dan"].str()), kun10(o["gacha"].str())) }.orEmpty())
    }

    private fun oylar(dan: String, gacha: String): List<String> {
        val o = ArrayList<String>(); var y = dan.take(4).toInt(); var m = dan.substring(5, 7).toInt()
        while (true) { if (m > 12) { m = 1; y++ }; val s = "$y-${m.toString().padStart(2, '0')}"; if (s > gacha.take(7)) break; o.add(s); if (o.size > 4) break; m++ }
        return o
    }

    suspend fun odam(kompaniyaId: Long, obyektId: Long, dan: String, gacha: String): Manba<OdamYozuv> {
        val xs = xodimlar(hr("hr_xodimlar_v1", kompaniyaId)) ?: return Manba.Yoq("Xodimlar ro‘yxati o‘qilmadi (ruxsat yoki tarmoq)")
        val bog = xs.filter { e -> e.obyektlar.any { (oid, d, g) -> oid == obyektId && (d == null || d <= gacha) && (g == null || g >= dan) } }
        val out = ArrayList<OdamYozuv>()
        for (oy in oylar(dan, gacha)) {
            val t = hr("hr_oy_v1", kompaniyaId, oy)?.get("tabel").arr() ?: return Manba.Yoq("Tabel o‘qilmadi (ruxsat yoki tarmoq)")
            for (q in t.mapNotNull { it.obj() }) {
                val e = bog.firstOrNull { it.kadrId == id(q["kadr_id"]) } ?: continue
                val kunlar = q["kunlar"].obj() ?: continue
                for ((kun, b) in kunlar) {
                    val n = kun.toIntOrNull() ?: continue
                    val s = "$oy-${n.toString().padStart(2, '0')}"
                    if (b.str() == "K" && s >= dan && s <= gacha) out.add(OdamYozuv(s, e.ism))
                }
            }
        }
        return Manba.Bor(out)
    }

    /** Today's people on the object with their mark and approved leave (site `bugungiOdamlar`). */
    suspend fun bugungiOdamlar(kompaniyaId: Long, obyektId: Long, bugun: String): Manba<OdamHolat> {
        val xs = xodimlar(hr("hr_xodimlar_v1", kompaniyaId)) ?: return Manba.Yoq("Xodimlar ro‘yxati o‘qilmadi (ruxsat yoki tarmoq)")
        val bog = xs.filter { e -> e.obyektlar.any { (oid, d, g) -> oid == obyektId && (d == null || d <= bugun) && (g == null || g >= bugun) } }
        val oy = hr("hr_oy_v1", kompaniyaId, bugun.take(7)) ?: return Manba.Yoq("Tabel o‘qilmadi (ruxsat yoki tarmoq)")
        val tabel = oy["tabel"].arr()?.mapNotNull { it.obj() } ?: return Manba.Yoq("Tabel o‘qilmadi (ruxsat yoki tarmoq)")
        val tatillar = oy["tatillar"].arr()?.mapNotNull { it.obj() } ?: return Manba.Yoq("Tabel o‘qilmadi (ruxsat yoki tarmoq)")
        val kun = bugun.substring(8, 10).toInt().toString()
        return Manba.Bor(bog.map { e ->
            val q = tabel.firstOrNull { id(it["kadr_id"]) == e.kadrId }
            val v = q?.get("kunlar").obj()?.let { (it[kun] ?: it[bugun.substring(8, 10)]).str() }
            val t = tatillar.firstOrNull { id(it["kadr_id"]) == e.kadrId && it["holat"].str() == "tasdiqlangan" && (it["dan"].str() ?: "9999") <= bugun && (it["gacha"].str() ?: "") >= bugun }
            OdamHolat(e.ism, v?.takeIf { it in TABEL_BELGILAR }, t?.get("tur").str())
        })
    }

    // ---------- Naryad (naryad_ol_v1) ----------
    private suspend fun naryadOl(kompaniyaId: Long, bolim: String, filtr: JsonObject): JsonObject? {
        val r = sb(buildJsonObject { put("soro", "naryad_ol_v1"); put("kompaniya_id", kompaniyaId); put("bolim", bolim); put("filtr", filtr) })
        val o = r.body.obj() ?: return null
        val n = o["natija"].obj() ?: return null
        return if (ok(o) && ok(n)) n else null
    }

    /** Active (not cancelled) work orders of the object; with [tafsilot] the estimate rows of up to [NARYAD_TAFSILOT_CHEGARA] of them in [dan]..[gacha]. */
    suspend fun naryad(kompaniyaId: Long, obyektId: Long, tafsilot: Boolean = false, dan: String? = null, gacha: String? = null): Manba<NaryadYozuv> = coroutineScope {
        val n = naryadOl(kompaniyaId, "royxat", buildJsonObject { put("obyekt_id", obyektId); put("limit", 500) }) ?: return@coroutineScope Manba.Yoq("Naryadlar o‘qilmadi")
        val l = n["naryadlar"].arr()?.mapNotNull { it.obj() } ?: return@coroutineScope Manba.Yoq("Naryadlar o‘qilmadi")
        val faol = l.filter { it["holat"].str() != "bekor" }
        val davrda = if (!tafsilot || dan == null || gacha == null) faol else faol.filter { x ->
            val dn = kun10(x["davr_dan"].str()) ?: kun10(x["yaratildi"].str()); val gc = kun10(x["davr_gacha"].str()) ?: dn
            dn != null && gc != null && dn <= gacha && gc >= dan
        }
        val tafsil = if (tafsilot) davrda.take(NARYAD_TAFSILOT_CHEGARA) else emptyList()
        val bat = tafsil.map { x -> async { id(x["id"])?.let { i -> naryadOl(kompaniyaId, "bitta", buildJsonObject { put("id", i) }) } } }.map { it.await() }
        Manba.Bor(davrda.mapIndexed { i, x ->
            val t = if (i < tafsil.size) bat[i]?.get("naryad").obj() else null
            val ids = t?.get("qatorlar").arr()?.mapNotNull { q -> id(q.obj()?.get("qator_id")) }
            NaryadYozuv(x["raqam"].str().orEmpty(), x["usta_nom"].str().orEmpty(), matn(x["brigada"]), x["davr_dan"].str(), x["davr_gacha"].str(), x["yaratildi"].str(), ids)
        }, toliqEmas = tafsilot && davrda.size > tafsil.size)
    }

    /** Work orders of the object the crew has reported and nobody has accepted yet. */
    suspend fun qabulKutayotgan(kompaniyaId: Long, obyektId: Long): Manba<NaryadKutuvchi> {
        val n = naryadOl(kompaniyaId, "royxat", buildJsonObject { put("obyekt_id", obyektId); put("holat", "bajarildi"); put("limit", 100) }) ?: return Manba.Yoq("Naryadlar o‘qilmadi")
        val l = n["naryadlar"].arr()?.mapNotNull { it.obj() } ?: return Manba.Yoq("Naryadlar o‘qilmadi")
        return Manba.Bor(l.filter { it["holat"].str() == "bajarildi" }.mapNotNull { x ->
            NaryadKutuvchi(id(x["id"]) ?: return@mapNotNull null, x["raqam"].str().orEmpty(), x["usta_nom"].str().orEmpty(), matn(x["brigada"]))
        }, toliqEmas = l.size >= 100)
    }

    /** Waiting minutes (`kutish_daqiqa`) of the day's trips tied to the object, per machine. A trip without the value is not counted. */
    suspend fun texnikaKutishi(kompaniyaId: Long, obyektId: Long, sana: String): Manba<TexnikaKutishi> {
        val r = sb(buildJsonObject {
            put("soro", "transport_ol_v1"); put("kompaniya_id", kompaniyaId); put("bolim", "reyslar")
            put("filtr", buildJsonObject { put("dan", sana); put("gacha", sana); put("limit", 500) })
        })
        val o = r.body.obj(); val n = o?.get("natija").obj()
        val rs = (if (ok(o) && ok(n)) n?.get("reyslar").arr() else null) ?: return Manba.Yoq("Reyslar o‘qilmadi (ruxsat yoki tarmoq)")
        val bor = rs.mapNotNull { it.obj() }.filter { x ->
            x["holat"].str() != "bekor" && x["holat"].str() != "reja" && x["sana"].str()?.take(10) == sana &&
                x["taqsimot"].arr()?.any { id(it.obj()?.get("obyekt_id")) == obyektId } == true && (x["kutish_daqiqa"].num() ?: 0.0) > 0
        }
        val guruh = bor.groupBy { listOfNotNull(matn(it["mashina_nomi"]) ?: "—", matn(it["davlat_raqami"])).joinToString(" ") }
        return Manba.Bor(guruh.map { (m, l) -> TexnikaKutishi(m, l.sumOf { it["kutish_daqiqa"].num() ?: 0.0 }, l.size) }.sortedByDescending { it.daqiqa }, toliqEmas = rs.size >= 500)
    }

    // ---------- Texnika (transport_ol_v1 reyslar) ----------
    suspend fun texnika(kompaniyaId: Long, obyektId: Long, dan: String, gacha: String): Manba<TexnikaYozuv> {
        val r = sb(buildJsonObject {
            put("soro", "transport_ol_v1"); put("kompaniya_id", kompaniyaId); put("bolim", "reyslar")
            put("filtr", buildJsonObject { put("dan", dan); put("gacha", gacha); put("limit", 500) })
        })
        val o = r.body.obj(); val n = o?.get("natija").obj()
        val rs = if (ok(o) && ok(n)) n?.get("reyslar").arr() else null
        rs ?: return Manba.Yoq("Reyslar o‘qilmadi (ruxsat yoki tarmoq)")
        return Manba.Bor(rs.mapNotNull { e ->
            val x = e.obj() ?: return@mapNotNull null
            val holat = x["holat"].str(); val sana = x["sana"].str() ?: return@mapNotNull null
            if (holat == "bekor" || holat == "reja") return@mapNotNull null
            if (x["taqsimot"].arr()?.any { id(it.obj()?.get("obyekt_id")) == obyektId } != true) return@mapNotNull null // trip not tied to the object: not guessed
            TexnikaYozuv(sana.take(10), matn(x["mashina_nomi"]) ?: "—", matn(x["davlat_raqami"]), matn(x["haydovchi_ism"]))
        })
    }

    // ---------- Kelgan materiallar (ombor-buyruq: kontekst + hisobot prixod) ----------
    suspend fun material(kompaniyaId: Long, obyektId: Long, obyektNom: String, dan: String, gacha: String): Manba<MaterialYozuv> {
        val k = api.bff("/api/ombor-buyruq", "POST", buildJsonObject { put("amal", "kontekst") }).body.obj()
        val omborlar = k?.get("omborlar").arr()?.mapNotNull { it.obj() } ?: return Manba.Yoq("Ombor ro‘yxati o‘qilmadi")
        val out = ArrayList<MaterialYozuv>()
        for (o in omborlar.filter { id(it["kompaniya_id"]) == kompaniyaId }) {
            val sid = id(o["id"]) ?: continue
            val h = api.bff("/api/ombor-buyruq", "POST", buildJsonObject {
                put("amal", "hisobot"); put("kompaniya_id", kompaniyaId); put("sklad_id", sid)
                put("filtr", buildJsonObject { put("davr", "ixtiyoriy"); put("dan", dan); put("gacha", gacha); put("operatsiya", "prixod"); put("obyekt", obyektNom) })
                put("limit", 500); put("offset", 0)
            }).body.obj()
            val q = h?.get("qatorlar").arr()?.mapNotNull { it.obj() } ?: return Manba.Yoq("Ombor kirimi o‘qilmadi")
            val jami = h?.get("jami_qator").num()
            if (jami != null && jami > q.size) return Manba.Yoq("Ombor kirimi bir sahifaga sig‘madi — davrni qisqartiring")
            for (x in q) {
                val oid = id(x["obyekt_id"])
                if (oid != obyektId && !(oid == null && x["obyekt"].str() == obyektNom)) continue
                val hajm = x["obyomi"].num() ?: continue; val sana = kun10(x["sana"].str()) ?: continue; val nomi = matn(x["nomi"]) ?: continue
                out.add(MaterialYozuv(id(x["id"]), sana, nomi, matn(x["birligi"]), hajm, matn(x["kontragent"]), matn(x["izoh"]), matn(o["nomi"])))
            }
        }
        return Manba.Bor(out)
    }

    // ---------- AOSR, laboratoriya ----------
    suspend fun aosr(kompaniyaId: Long, obyektId: Long): Manba<JsonObject> {
        val r = sbQatorlar(sb(sbJadval("t2_aosr_reestr_v2", "kompaniya_id=eq.$kompaniyaId&obyekt_id=eq.$obyektId", limit = 2000, tartib = "yaratildi.desc")).body, toliqShart = false)
        return r?.let { Manba.Bor(it) } ?: Manba.Yoq("АОСР reestri o‘qilmadi")
    }

    suspend fun lab(kompaniyaId: Long, obyektId: Long): Manba<LabYozuv> {
        val r = sbQatorlar(sb(sbJadval("t2_lab_protokol_reestr", "kompaniya_id=eq.$kompaniyaId&obyekt_id=eq.$obyektId&holat=eq.faol", limit = 5000, tartib = "yaratildi.desc")).body, toliqShart = false)
            ?: return Manba.Yoq("Laboratoriya protokollari o‘qilmadi")
        return Manba.Bor(r.map { a ->
            val tur = a["sinov_turi"].str().orEmpty(); val nat = a["natija"].str().orEmpty()
            LabYozuv(a["sana"].str(), a["raqam"].str().orEmpty(), SINOV_TURI_NOM[tur] ?: tur, SINOV_NATIJA_NOM[nat] ?: nat, matn(a["konstruksiya"]), nat, a["holat"].str())
        })
    }

    // ---------- Murojaatlar (remark/predpisaniya: menga + mendan) ----------
    private suspend fun tomon(bolim: String, kompaniyaId: Long, params: List<Pair<String, String>>): JsonElement? {
        val q = (listOf("bolim" to bolim, "kompaniya_id" to kompaniyaId.toString()) + params).joinToString("&") { (k, v) -> "$k=${enc(v)}" }
        val r = api.bff("/api/tomon?$q")
        val o = r.body.obj() ?: return null
        if ((o["ok"] as? JsonPrimitive)?.booleanOrNull == false) return null
        return o["natija"] ?: o
    }

    suspend fun murojaat(kompaniyaId: Long, obyektNom: String): Manba<MurojaatYozuv> {
        val a = tomon("murojaatlar", kompaniyaId, listOf("yonalish" to "menga")).arr()
        val b = tomon("murojaatlar", kompaniyaId, listOf("yonalish" to "mendan")).arr()
        if (a == null || b == null) return Manba.Yoq("Remark va predpisaniyalar o‘qilmadi")
        val m = LinkedHashMap<Long, MurojaatYozuv>()
        for (x in (a + b).mapNotNull { it.obj() }) {
            if (x["obyekt_nom"].str() != obyektNom) continue // the list carries the object NAME only (no id)
            val i = id(x["id"]) ?: continue
            m[i] = MurojaatYozuv(i, x["turi"].str().orEmpty(), x["sarlavha"].str().orEmpty(), x["holat"].str().orEmpty(), x["yaratildi"].str().orEmpty(),
                if (x["holat"].str() == "yopildi") x["yangilandi"].str() else null, x["muddat"].str())
        }
        return Manba.Bor(m.values.toList())
    }

    /** Open remarks of the object with deadlines (`/api/tomon?bolim=eslatmalar`, site `eslatmalarOl({obyektId})`). */
    suspend fun eslatmalar(kompaniyaId: Long, obyektId: Long): Manba<Eslatma> {
        val n = tomon("eslatmalar", kompaniyaId, listOf("obyekt_id" to obyektId.toString())).obj()
        val l = n?.get("eslatmalar").arr() ?: return Manba.Yoq("Remarklar o‘qilmadi")
        return Manba.Bor(l.mapNotNull { e ->
            val x = e.obj() ?: return@mapNotNull null
            Eslatma(id(x["id"]) ?: return@mapNotNull null, x["turi"].str().orEmpty(), x["sarlavha"].str().orEmpty(), x["holat"].str().orEmpty(), x["muddat"].str(),
                id(x["obyekt_id"]), matn(x["joy"]), matn(x["qator_kod"]), matn(x["qator_nom"]), x["manba"].str(), (x["menga"] as? JsonPrimitive)?.booleanOrNull, x["yaratildi"].str())
        }, toliqEmas = l.size >= ESLATMA_LIMIT)
    }

    // ---------- Foto (sanalar bo'yicha soni) ----------
    suspend fun foto(kompaniyaId: Long, obyektId: Long, dan: String, gacha: String): Manba<FotoYozuv> {
        val o = api.bff("/api/foto-dalil?kompaniya_id=$kompaniyaId&obyekt_id=$obyektId&dan=$dan&gacha=$gacha&limit=1").body.obj()
        val s = if (ok(o)) o?.get("sanalar").arr() else null
        s ?: return Manba.Yoq("Foto hisobi o‘qilmadi")
        return Manba.Bor(s.mapNotNull { e -> val x = e.obj() ?: return@mapNotNull null; FotoYozuv(x["sana"].str()?.take(10) ?: return@mapNotNull null, x["soni"].num()?.toInt() ?: 0) })
    }

    // ---------- Zayavka ----------
    suspend fun zayavka(kompaniyaId: Long, obyektId: Long): Manba<ZayavkaQator> {
        val r = sbQatorlar(sb(sbJadval("t2_zayavka_royxat", "kompaniya_id=eq.$kompaniyaId&obyekt_id=eq.$obyektId", limit = 1000, tartib = "created_at.desc")).body, toliqShart = false)
            ?: return Manba.Yoq("Material zayavkalari o‘qilmadi")
        return Manba.Bor(r.mapNotNull { x ->
            ZayavkaQator(id(x["id"]) ?: return@mapNotNull null, (x["item_text"] ?: x["maxsulot"]).str().orEmpty(), (x["unit"] ?: x["birlik"]).str(),
                x["remaining_qty"].num(), (x["required_date"] ?: x["sana_kerak"]).str(), zayavkaHolati((x["status"] ?: x["holat"]).str()))
        })
    }

    // ---------- Ish grafigi (GET /api/grafik) ----------
    suspend fun grafik(kompaniyaId: Long, obyektId: Long): Manba<GrafikJadval> {
        val r = api.bff("/api/grafik?kompaniya_id=$kompaniyaId&obyekt_id=$obyektId")
        val m = if (r.ok) parseGrafik(r.body) else null
        if (m == null) return Manba.Yoq(r.body.obj()?.get("error").str() ?: "Grafik o‘qilmadi")
        return Manba.Bor(listOf(grafikJadval(m)))
    }

    /** All journal sources in parallel, once each (site `ishJurnaliManbalari`). A failing source never stops the others. */
    suspend fun jurnal(kompaniyaId: Long, obyektId: Long, obyektNom: String, dan: String, gacha: String): ManbaToplam = coroutineScope {
        suspend fun <T> tut(sabab: String, f: suspend () -> Manba<T>): Manba<T> = try { f() } catch (e: kotlinx.coroutines.CancellationException) { throw e } catch (_: Exception) { Manba.Yoq(sabab) }
        val fakt = async { tut("Fakt o‘qilmadi") { fakt(obyektId, dan, gacha) } }
        val odam = async { tut("Tabel o‘qilmadi") { odam(kompaniyaId, obyektId, dan, gacha) } }
        val naryad = async { tut("Naryad o‘qilmadi") { naryad(kompaniyaId, obyektId) } }
        val tex = async { tut("Reyslar o‘qilmadi") { texnika(kompaniyaId, obyektId, dan, gacha) } }
        val mat = async { tut("Ombor o‘qilmadi") { material(kompaniyaId, obyektId, obyektNom, dan, gacha) } }
        val aosr = async { tut<AosrYozuv>("АОСР o‘qilmadi") { aosrJurnal(aosr(kompaniyaId, obyektId)) } }
        val lab = async { tut("Laboratoriya o‘qilmadi") { lab(kompaniyaId, obyektId) } }
        val mur = async { tut("Murojaatlar o‘qilmadi") { murojaat(kompaniyaId, obyektNom) } }
        val foto = async { tut("Foto o‘qilmadi") { foto(kompaniyaId, obyektId, dan, gacha) } }
        ManbaToplam(fakt.await(), odam.await(), naryad.await(), tex.await(), mat.await(), aosr.await(), lab.await(), mur.await(), foto.await())
    }

    companion object {
        const val NARYAD_TAFSILOT_CHEGARA = 40
        const val ESLATMA_LIMIT = 200
        /** Site `SINOV_TURI_NOM` / `SINOV_NATIJA_NOM` (Russian document wording, shown as on the site). */
        val SINOV_TURI_NOM = mapOf("beton" to "Бетон", "grunt" to "Грунт (уплотнение)", "armatura" to "Арматура", "payvand" to "Сварные соединения",
            "gidravlik" to "Гидравлическое испытание", "elektr" to "Электроизмерения", "material" to "Материал", "boshqa" to "Прочее")
        val SINOV_NATIJA_NOM = mapOf("mos" to "Соответствует", "mos_emas" to "Не соответствует", "kutilmoqda" to "Ожидается")

        fun aosrJurnal(m: Manba<JsonObject>): Manba<AosrYozuv> = when (m) {
            is Manba.Bor -> Manba.Bor(m.qatorlar.filter { it["holat"].str() != "bekor" }.map { a -> AosrYozuv(a["sana"].str() ?: a["tugash_sana"].str(), a["raqam"].str(), a["ish_nomi"].str(), a["holat"].str().orEmpty()) })
            is Manba.Yoq -> m
        }
        fun aosrBugun(m: Manba<JsonObject>): Manba<BugunAosr> = when (m) {
            is Manba.Bor -> Manba.Bor(m.qatorlar.map { a -> BugunAosr(a["raqam"].str(), a["ish_nomi"].str(), a["holat"].str().orEmpty(), a["sana"].str()) })
            is Manba.Yoq -> m
        }

        /** Site `grafikMalumot` (labour/date fields only). Null when not `{ok:true, bugun, obyekt:{id}}`. */
        fun parseGrafik(body: JsonElement?): GrafikMalumot? {
            val o = body.obj() ?: return null
            if (!ok(o)) return null
            val ob = o["obyekt"].obj() ?: return null
            val bugun = o["bugun"].str()?.let(::kun10) ?: return null
            if (ob["id"].num() == null) return null
            val razdellar = o["razdellar"].arr().orEmpty().mapNotNull { e ->
                val r = e.obj() ?: return@mapNotNull null
                val i = id(r["id"]) ?: return@mapNotNull null
                GrafikRazdel(i, id(r["ota_id"]), r["tartib"].num()?.toInt() ?: 0, r["nom"].str().orEmpty(), r["kod"].str(), r["chel_soat"].num() ?: 0.0, kun10(r["fakt_birinchi"].str()), kun10(r["fakt_oxirgi"].str()))
            }
            val soz = o["sozlama"].arr().orEmpty().mapNotNull { e ->
                val s = e.obj() ?: return@mapNotNull null
                GrafikSozlama(s["razdel_id"].num()?.toLong() ?: 0L, s["brigada"].num(), s["smena_soat"].num(), kun10(s["boshlanish_sana"].str()), s["kun"].num()?.toInt())
            }
            return GrafikMalumot(bugun, ob["nom"].str().orEmpty(), razdellar, kun10(o["shartnoma_sana"].str()), soz)
        }
    }
}
