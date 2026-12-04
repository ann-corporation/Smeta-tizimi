package uz.anncorp.smeta.feature.jarvis

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

/** The floating Jarvis takes the on-screen object as context only where `{id}` really is an object id. */
class JarvisContextTest {
    @Test fun objectScreensGiveTheirObject() {
        listOf("object/{id}", "fakt/{id}", "smeta/{id}", "f2/{id}", "f2draft/{id}/{akt}", "docs/{id}?f2={f2}", "nakop/{id}", "resurs/{id}")
            .forEach { assertEquals(it, 42L, screenObjectId(it, 42L)) }
    }

    @Test fun nonObjectIdsAndMissingIdsGiveNoContext() {
        assertNull(screenObjectId("draft/{id}", 42L)) // fact row id, not an object
        assertNull(screenObjectId("approval/{id}", 42L))
        assertNull(screenObjectId("photo/{id}?naryad={naryad}", 42L))
        assertNull(screenObjectId("home", null))
        assertNull(screenObjectId("smeta/{id}", 0L)) // Bundle.getLong default
        assertNull(screenObjectId(null, 5L))
    }
}
