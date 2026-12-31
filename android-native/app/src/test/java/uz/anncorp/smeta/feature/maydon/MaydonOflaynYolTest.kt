package uz.anncorp.smeta.feature.maydon

import android.content.Context
import android.content.ContextWrapper
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import androidx.room.DatabaseConfiguration
import androidx.room.InvalidationTracker
import androidx.sqlite.db.SupportSQLiteOpenHelper
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.TimeoutCancellationException
import kotlinx.coroutines.async
import kotlinx.coroutines.awaitAll
import kotlinx.coroutines.cancelAndJoin
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.job
import kotlinx.coroutines.launch
import kotlinx.coroutines.runBlocking
import kotlinx.coroutines.test.resetMain
import kotlinx.coroutines.test.setMain
import kotlinx.coroutines.withTimeout
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import uz.anncorp.smeta.core.data.ApiResult
import uz.anncorp.smeta.core.data.BffApi
import uz.anncorp.smeta.core.data.FakeOutboxDao
import uz.anncorp.smeta.core.data.ObjectsRepository
import uz.anncorp.smeta.core.data.OutboxProcessor
import uz.anncorp.smeta.core.data.OutboxRepository
import uz.anncorp.smeta.core.data.OutboxScheduler
import uz.anncorp.smeta.core.data.SESSIYA_KIM
import uz.anncorp.smeta.core.data.WorkContext
import uz.anncorp.smeta.core.data.Workplace
import uz.anncorp.smeta.core.data.maydonYubor
import uz.anncorp.smeta.core.data.sha256Hex
import uz.anncorp.smeta.core.db.AppDb
import uz.anncorp.smeta.core.db.MetaDao
import uz.anncorp.smeta.core.db.MetaEntity
import uz.anncorp.smeta.core.db.ObyektDao
import uz.anncorp.smeta.core.db.ObyektEntity
import uz.anncorp.smeta.core.db.OutboxState
import uz.anncorp.smeta.core.media.PhotoProcessor
import uz.anncorp.smeta.feature.hse.HodisaForma
import uz.anncorp.smeta.feature.hse.HodisaQoralama
import uz.anncorp.smeta.feature.hse.HodisaViewModel
import uz.anncorp.smeta.feature.hse.yangiSurat
import uz.anncorp.smeta.feature.naryad.ImzoGuruh
import uz.anncorp.smeta.feature.naryad.ImzoKutilgan
import uz.anncorp.smeta.feature.naryad.ImzoRepository
import uz.anncorp.smeta.feature.naryad.ImzoViewModel
import java.io.File
import java.nio.file.Files

/**
 * The on-site path walked end to end on made-up data: the real ViewModels, queue and dispatch against a pretend server that counts what really got written.
 * No network -> write -> close the app -> open it again -> network is back -> written exactly once. Also: a double tap, a lost answer, an expired sign-in,
 * the phone in another person's hands. What this does NOT cover: the screen drawing, the camera and Room's own file (a real phone or an emulator).
 */
@OptIn(ExperimentalCoroutinesApi::class)
class MaydonOflaynYolTest {
    private val json = Json { ignoreUnknownKeys = true }
    private val papka: File = Files.createTempDirectory("maydon").toFile()

    @Before fun boshla() = Dispatchers.setMain(Dispatchers.Unconfined)
    private val ilovalar = mutableListOf<Ilova>()
    @After fun tugat() { runBlocking { ilovalar.forEach { it.yop() } }; Dispatchers.resetMain(); papka.deleteRecursively() }

    /** Behaves like the site: a repeated operation id writes nothing twice. */
    private inner class Server : BffApi {
        var tarmoq = true; var kirgan = true
        /** The write happens but the answer never reaches the phone (this many times). */
        var javobYoqoladi = 0
        var versiya = 7
        /** action -> operation ids written */
        val yozilgan = mutableListOf<Pair<String, String>>()
        val sorovlar = mutableListOf<JsonObject>()
        val fayllar = mutableListOf<Long>()

        override suspend fun bff(path: String, method: String, body: JsonElement?, etag: String?): ApiResult {
            delay(5)
            if (!tarmoq) return ApiResult(0, null)
            if (!kirgan) return ApiResult(401, null, "UNAUTHORIZED")
            val o = body!!.jsonObject
            o["soro"]?.let { s -> return oqi(s.jsonPrimitive.content) }
            val amal = o["amal"]?.jsonPrimitive?.content ?: return oqi("t2_obyekt")
            sorovlar += o
            if (amal == "maydon_naryad_imzo_v1" && o["versiya"]!!.jsonPrimitive.content != versiya.toString()) return ApiResult(200, json.parseToJsonElement("""{"ok":false,"code":"STALE_VERSION"}"""))
            val op = amal to o["operation_id"]!!.jsonPrimitive.content
            if (op !in yozilgan) yozilgan += op
            if (javobYoqoladi > 0) { javobYoqoladi--; return ApiResult(0, null) }
            return ApiResult(200, json.parseToJsonElement("""{"ok":true,"id":41}"""))
        }
        private fun oqi(soro: String): ApiResult = ApiResult(200, json.parseToJsonElement(when (soro) {
            "maydon_ol_v1" -> {
                val imzo = yozilgan.any { it.first == "maydon_naryad_imzo_v1" }
                """{"ok":true,"natija":{"ok":true,"kerak":["master","brigadir"],"qatorlar":[${if (imzo) """{"naryad_id":1,"rol":"master","imzolandi":"2026-12-31T10:00:00Z","ozgargan":false,"yaroqli":true}""" else ""}],
                  "naryadlar":[{"id":1,"raqam":"N-1","usta_nom":"Namuna usta","holat":"bajarildi","ishlar":"Beton","versiya":$versiya,"satrlar":[{"nom":"Beton","birlik":"m3","kat":"ЧЕЛ","hajm":12.5}]}]}}"""
            }
            "hse_xabarlar_v1" -> """{"ok":true,"natija":{"ok":true,"yopa_oladi":true,"ochiq_soni":0,"xabarlar":[]}}"""
            else -> """{"ok":true,"qatorlar":[{"id":5,"kompaniya_id":9,"nom":"Namuna obyekt"}]}"""
        }))
        override suspend fun upload(companyId: Long, obyektId: Long, body: okhttp3.RequestBody): ApiResult {
            if (!tarmoq) return ApiResult(0, null)
            if (!kirgan) return ApiResult(401, null)
            fayllar += obyektId
            return ApiResult(200, json.parseToJsonElement("""{"ok":true,"document_id":77}"""))
        }
        fun soni(amal: String) = yozilgan.count { it.first == amal }
    }

    private class Meta : MetaDao {
        val m = MutableStateFlow<Map<String, String>>(emptyMap())
        override suspend fun put(m: MetaEntity) { this.m.value += m.key to m.value }
        /** As slow as a real database read: a second tap can come in between. */
        override suspend fun get(key: String): String? { delay(2); return m.value[key] }
        override fun observe(key: String): Flow<String?> = m.map { it[key] }
        override fun observePrefix(prefix: String): Flow<List<MetaEntity>> = m.map { x -> x.filterKeys { it.startsWith(prefix) }.map { MetaEntity(it.key, it.value) } }
        override suspend fun clear() { m.value = emptyMap() }
    }

    private class Obyektlar : ObyektDao {
        val l = MutableStateFlow(listOf(ObyektEntity(5, 9, "Namuna obyekt", null, null, null, null, null)))
        override fun observe(companyId: Long) = l.map { x -> x.filter { it.companyId == companyId } }
        override fun observeOne(id: Long) = l.map { x -> x.firstOrNull { it.id == id } }
        override suspend fun get(id: Long) = l.value.firstOrNull { it.id == id }
        override suspend fun insertAll(rows: List<ObyektEntity>) { l.value = l.value.filter { o -> rows.none { it.id == o.id } } + rows }
        override suspend fun clear() { l.value = emptyList() }
        override suspend fun deleteForCompany(companyId: Long) { l.value = l.value.filter { it.companyId != companyId } }
    }

    private class Ombor(val o: ObyektDao, val m: MetaDao, val n: FakeOutboxDao) : AppDb() {
        override fun obyekt() = o
        override fun meta() = m
        override fun outbox() = n
        override fun qator() = throw UnsupportedOperationException()
        override fun draft() = throw UnsupportedOperationException()
        override fun node() = throw UnsupportedOperationException()
        override fun clearAllTables() = Unit
        override fun createInvalidationTracker() = InvalidationTracker(this, HashMap(), HashMap())
        override fun createOpenHelper(config: DatabaseConfiguration): SupportSQLiteOpenHelper = throw UnsupportedOperationException()
    }

    /** What stays when the app is closed: the database and the files. [Ilova] is everything that dies with it. */
    private val meta = Meta(); private val navbat = FakeOutboxDao(); private val db = Ombor(Obyektlar(), meta, navbat); private val server = Server()

    private inner class Ilova(rol: String) {
        val ctx = WorkContext().apply { set(Workplace(companyId = 9, rol = rol)) }
        val outbox = OutboxRepository(navbat, object : OutboxScheduler { override fun schedule() = Unit })
        val processor = OutboxProcessor(navbat, { e -> maydonYubor(e, db, server, json) }, json)
        private val android: Context = object : ContextWrapper(null) { override fun getNoBackupFilesDir() = papka; override fun getFilesDir() = papka }
        val imzo by lazy { ImzoViewModel(ImzoRepository(server, db, outbox), ObjectsRepository(server, db), processor, outbox, ctx).also { ochiq(it, it.state) } }
        val hodisa by lazy { HodisaViewModel(android, server, db, outbox, processor, ctx, PhotoProcessor(android)).also { ochiq(it, it.state) } }
        private val kuzatuv = CoroutineScope(SupervisorJob() + Dispatchers.Default)
        /** A screen that is open collects the state. */
        private fun ochiq(vm: ViewModel, f: Flow<*>) { ekranlar += vm; kuzatuv.launch { f.collect { } } }
        private val ekranlar = mutableListOf<ViewModel>()
        init { ilovalar += this }
        /** The process ends: everything still running stops, nothing outlives the test. */
        suspend fun yop() { (ekranlar.map { it.viewModelScope } + kuzatuv).forEach { it.coroutineContext.job.cancelAndJoin() } }
        /** The background worker: runs when the phone has network. */
        suspend fun fon() = processor.drain()
    }

    private suspend fun kut(nima: String, shart: suspend () -> Boolean) = try { withTimeout(10_000) { while (!shart()) delay(10) } } catch (e: TimeoutCancellationException) { throw AssertionError("kutildi: $nima; navbat: ${navbat.rows.value}") }
    private fun holat() = navbat.rows.value.map { it.state }
    private suspend fun imzoniOch(i: Ilova): Pair<ImzoGuruh, ImzoKutilgan> { kut("imzo ro'yxati") { i.imzo.state.value.guruhlar.isNotEmpty() }; return i.imzo.state.value.guruhlar[0].let { it to it.qatorlar[0] } }

    @Test fun signature_without_network_survives_a_restart_and_is_sent_once() = runBlocking {
        meta.put(MetaEntity(SESSIYA_KIM, "7"))
        val a = Ilova("usta"); imzoniOch(a); kut("yuklandi") { !a.imzo.state.value.yuklanmoqda }
        server.tarmoq = false
        val (g, k) = imzoniOch(a)
        a.imzo.imzola(g, k); a.imzo.imzola(g, k)                                       // double tap
        kut("navbatda") { a.imzo.state.value.natija != null && a.imzo.state.value.guruhlar[0].qatorlar[0].navbat?.kutmoqda == true }
        assertEquals("Internet yo‘q. Saqlab qo‘yildi — ulanganda o‘zi yuboriladi.", a.imzo.state.value.natija)
        assertEquals(1, navbat.rows.value.size); assertEquals(0, a.imzo.state.value.soni)
        a.yop()

        val b = Ilova("usta")                                                          // opened again, still no network
        kut("saqlangan ro'yxat") { b.imzo.state.value.guruhlar.firstOrNull()?.qatorlar?.firstOrNull()?.navbat?.kutmoqda == true && !b.imzo.state.value.yuklanmoqda }
        server.tarmoq = true
        listOf(async(Dispatchers.Default) { b.fon() }, async(Dispatchers.Default) { b.fon() }).awaitAll()   // the worker and an open screen at the same moment
        assertEquals(1, server.sorovlar.size); assertEquals(1, server.soni("maydon_naryad_imzo_v1")); assertEquals(listOf(OutboxState.DONE), holat())
        assertFalse("the owner mark stays on the phone", "_kim" in server.sorovlar[0])
        kut("ro'yxat bo'shadi") { b.imzo.state.value.guruhlar.isEmpty() }
        b.yop()
    }

    @Test fun volumes_changed_meanwhile_the_signature_is_refused_and_the_new_volumes_are_signed() = runBlocking {
        val a = Ilova("usta"); val (g, k) = imzoniOch(a); kut("yuklandi") { !a.imzo.state.value.yuklanmoqda }
        server.tarmoq = false; a.imzo.imzola(g, k); kut("navbatda") { holat() == listOf(OutboxState.PENDING) }
        server.versiya = 8; server.tarmoq = true; a.fon()
        assertEquals(listOf(OutboxState.FAILED), holat()); assertEquals(0, server.soni("maydon_naryad_imzo_v1"))
        a.imzo.load(); kut("yangi versiya") { a.imzo.state.value.guruhlar.firstOrNull()?.qatorlar?.get(0)?.let { it.naryad.versiya == 8 && it.navbat?.kod == "STALE_VERSION" } == true }
        val (g2, k2) = imzoniOch(a); a.imzo.imzola(g2, k2); kut("imzolandi") { server.soni("maydon_naryad_imzo_v1") == 1 }
        kut("eski rad olib tashlandi") { holat() == listOf(OutboxState.DONE) }
        a.yop()
    }

    private suspend fun hodisaQoralama(): File {
        val f = File(File(papka, "hodisa").apply { mkdirs() }, "r.jpg").apply { writeBytes(byteArrayOf(1, 2, 3)) }
        // The state right after the camera: on a weak phone the app was closed behind it and starts again with this saved form.
        val q = HodisaQoralama("hodisa-op-0001", 5, null, HodisaForma(sana = "2026-12-31", joy = "2-qavat", vid = "elektr", tavsif = "Namuna: ochiq sim"), listOf(yangiSurat(f.absolutePath, sha256Hex(f.readBytes()))))
        meta.put(MetaEntity("hse_hodisa_q_9", q.toJson().toString()))
        return f
    }

    @Test fun incident_with_a_photo_without_network_is_one_incident_and_one_photo() = runBlocking {
        meta.put(MetaEntity(SESSIYA_KIM, "7")); val rasm = hodisaQoralama()
        server.tarmoq = false
        val a = Ilova("prorab"); kut("yarim forma ochildi") { a.hodisa.state.value.qoralama != null && a.hodisa.state.value.obyektlar.isNotEmpty() }
        assertEquals("2-qavat", a.hodisa.state.value.qoralama!!.forma.joy)
        a.hodisa.yubor("2026-12-31"); a.hodisa.yubor("2026-12-31")                      // double tap
        kut("navbatda") { a.hodisa.state.value.natija != null }
        assertEquals(1, navbat.rows.value.size); assertTrue(rasm.isFile); a.yop()

        val b = Ilova("prorab"); kut("navbat ko'rinadi") { b.hodisa.state.value.let { it.navbat.size == 1 && it.cid != null && !it.yuklanmoqda } }   // the first load finished without network
        assertNull("the sent form does not come back", b.hodisa.state.value.qoralama); assertTrue("the photo is still needed", rasm.isFile)
        server.tarmoq = true; server.javobYoqoladi = 1
        b.fon()                                                                          // written, but the answer was lost
        assertEquals(1, server.soni("hse_hodisa_yoz_v1")); assertEquals(listOf(OutboxState.PENDING), holat())
        listOf(async(Dispatchers.Default) { b.fon() }, async(Dispatchers.Default) { b.fon() }).awaitAll()
        assertEquals(1, server.soni("hse_hodisa_yoz_v1")); assertEquals(1, server.fayllar.size); assertEquals(1, server.soni("hse_hodisa_foto_v1"))
        assertEquals(listOf(OutboxState.DONE), holat()); assertFalse("delivered photo leaves the phone", rasm.exists())
        b.yop()
    }

    @Test fun expired_sign_in_keeps_the_entry_says_why_and_sends_it_once_after_signing_in() = runBlocking {
        meta.put(MetaEntity(SESSIYA_KIM, "7"))
        val a = Ilova("usta"); val (g, k) = imzoniOch(a); kut("yuklandi") { !a.imzo.state.value.yuklanmoqda }
        server.kirgan = false; a.imzo.imzola(g, k); kut("to'xtadi") { a.imzo.state.value.natija != null }
        assertEquals(listOf(OutboxState.PAUSED), holat()); assertEquals("Kirish muddati tugagan. Saqlab qo‘yildi: qayta kirganingizda o‘zi yuboriladi.", a.imzo.state.value.natija)
        a.fon(); assertEquals(0, server.soni("maydon_naryad_imzo_v1"))
        server.kirgan = true; a.outbox.resumeAfterLogin(); a.fon(); a.fon()
        assertEquals(1, server.soni("maydon_naryad_imzo_v1")); assertEquals(listOf(OutboxState.DONE), holat())
        a.yop()
    }

    @Test fun another_persons_sign_in_does_not_send_my_signature_under_their_name() = runBlocking {
        meta.put(MetaEntity(SESSIYA_KIM, "7"))
        val a = Ilova("usta"); val (g, k) = imzoniOch(a); kut("yuklandi") { !a.imzo.state.value.yuklanmoqda }
        server.tarmoq = false; a.imzo.imzola(g, k); kut("navbatda") { holat() == listOf(OutboxState.PENDING) }; a.yop()
        meta.put(MetaEntity(SESSIYA_KIM, "8")); server.tarmoq = true
        val b = Ilova("usta"); b.outbox.resumeAfterLogin(); b.fon()
        assertTrue(server.sorovlar.isEmpty()); assertEquals(listOf(OutboxState.FAILED), holat()); assertEquals("BOSHQA_ODAM", navbat.rows.value[0].lastError)
        meta.put(MetaEntity(SESSIYA_KIM, "7")); b.outbox.retry(navbat.rows.value[0].id); b.fon()
        assertEquals(1, server.soni("maydon_naryad_imzo_v1"))
        b.yop()
    }
}
