package uz.anncorp.smeta.core.data

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

/** Demo notification fixture: same paging contract as the real BFF (limit cap, id cursor `keyin_id`, unread-only), object ids of the demo objects. */
class DemoNotificationsTest {
    private val json = Json { ignoreUnknownKeys = true }
    private fun path(limit: Int? = null, unread: Boolean = false, before: Long? = null) =
        "/api/hujjat-aylanish?bolim=bildirishnomalar" + (limit?.let { "&limit=$it" } ?: "") + (if (unread) "&oqilmagan=1" else "") + (before?.let { "&keyin_id=$it" } ?: "")
    /** `parametrlar.obyekt_id` of every row (the parser of this base does not read it yet; the notification-centre PR does). */
    private fun objectIds(p: String) = json.parseToJsonElement(DemoNotifications.page(p)).jsonObject["qatorlar"]!!.jsonArray.map { it.jsonObject["parametrlar"]!!.jsonObject["obyekt_id"]?.jsonPrimitive?.content?.toLongOrNull() }
    private fun list(p: String) = parseNotifications(json.parseToJsonElement(DemoNotifications.page(p)))!!

    @Test fun hasMoreThanSixtyMixedNotificationsAndPagesAtFifty() {
        val first = list(path(50))
        assertEquals(50, first.items.size)
        assertEquals(DemoNotifications.COUNT.toLong(), first.items.first().id)
        assertTrue(DemoNotifications.COUNT > 60)
        val second = list(path(50, before = first.items.last().id))
        assertEquals(DemoNotifications.COUNT - 50, second.items.size)            // «Yana yuklash» fetches the rest, then ends
        assertTrue(second.items.all { it.id < first.items.last().id })
        assertEquals((1L..DemoNotifications.COUNT).toSet(), (first.items + second.items).map { it.id }.toSet())
        assertEquals(0, list(path(50, before = second.items.last().id)).items.size)
    }

    @Test fun defaultLimitIsFiftyAndCapIs200() {
        assertEquals(50, list(path()).items.size)
        assertEquals(DemoNotifications.COUNT, list(path(999)).items.size)
        assertEquals(1, list(path(0)).items.size)
        assertEquals(1, list(path(1)).items.size)
    }

    @Test fun unreadFilterAndTotalUnreadCounter() {
        val all = list(path(200))
        val unread = list(path(200, unread = true))
        assertTrue(unread.items.isNotEmpty() && unread.items.all { !it.oqildi })
        assertEquals(all.items.count { !it.oqildi }, unread.items.size)
        assertTrue(all.items.any { it.oqildi } && all.items.any { !it.oqildi })      // read/unread mix
        // `oqilmagan` is the TOTAL unread count even for a small page (the hub badge asks with limit=1)
        assertEquals(unread.items.size, list(path(1)).unread)
        assertEquals(unread.items.size, list(path(5, before = 30)).unread)
        // paging through unread only keeps the cursor semantics
        val u1 = list(path(10, unread = true)); val u2 = list(path(10, unread = true, before = u1.items.last().id))
        assertTrue(u2.items.all { !it.oqildi && it.id < u1.items.last().id })
    }

    @Test fun everyTopicGroupAndEveryDemoObjectOccurs() {
        val items = list(path(200)).items
        val kinds = items.map { notifKind(it.mavzu) }.toSet()
        assertTrue(kinds.containsAll(listOf(NotifKind.APPROVAL_WAITING, NotifKind.APPROVED, NotifKind.REJECTED, NotifKind.RETURNED, NotifKind.LETTER, NotifKind.DEADLINE_NEAR, NotifKind.DEADLINE_PASSED, NotifKind.DRAWING, NotifKind.DRAWING_DECISION, NotifKind.OTHER)))
        val objs = objectIds(path(200))
        assertEquals(DemoNotifications.objectIds.toSet(), objs.filterNotNull().toSet())
        assertTrue(objs.any { it == null })
    }

    @Test fun rawBodyCarriesObjectIdInParametrlar() {
        val rows = json.parseToJsonElement(DemoNotifications.page(path(200))).jsonObject["qatorlar"]!!.jsonArray
        assertTrue(rows.any { it.jsonObject["parametrlar"]!!.jsonObject["obyekt_id"]?.jsonPrimitive?.content?.toLongOrNull() in 101L..113L })
    }

    @Test fun objectIdsExistInTheDemoObjectsFixture() {
        val body = checkNotNull(javaClass.classLoader!!.getResourceAsStream("demo/objects.json")).bufferedReader().readText()
        val ids = json.parseToJsonElement(body).jsonObject["qatorlar"]!!.jsonArray.map { it.jsonObject["id"]!!.jsonPrimitive.content.toLong() }
        assertTrue(ids.containsAll(DemoNotifications.objectIds))
    }

    @Test fun todayWidgetPathStillWorks() {
        assertEquals(5, list("/api/hujjat-aylanish?bolim=bildirishnomalar&limit=5").items.size)
    }
}
