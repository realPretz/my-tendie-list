package com.grimoldi.mytendielist

import com.grimoldi.mytendielist.data.backup.BackupCodec
import com.grimoldi.mytendielist.data.db.Category
import com.grimoldi.mytendielist.data.db.Photo
import com.grimoldi.mytendielist.data.db.Spot
import com.grimoldi.mytendielist.data.db.Status
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File
import java.util.zip.ZipEntry
import java.util.zip.ZipInputStream
import java.util.zip.ZipOutputStream

class WebCompatTest {
    @Test fun readsWebZip() {
        // Mirrors BackupManager.importZip
        var json: String? = null
        val files = HashMap<String, ByteArray>()
        ZipInputStream(File("/tmp/tendie-compat/web.zip").inputStream().buffered()).use { zip ->
            while (true) {
                val e = zip.nextEntry ?: break
                when {
                    e.isDirectory -> Unit
                    e.name == "backup.json" -> json = zip.readBytes().toString(Charsets.UTF_8)
                    BackupCodec.isSafeEntry(e.name) -> files[e.name] = zip.readBytes()
                }
                zip.closeEntry()
            }
        }
        val file = BackupCodec.decode(json!!)
        val (spots, photos) = BackupCodec.toEntities(file)
        assertEquals(2, spots.size)
        val c = spots.first { it.id == 7L }
        assertEquals("Raising Cane's", c.name)
        assertEquals(Category.FAST_FOOD, c.category)
        assertEquals(Status.TRIED, c.status)
        assertEquals(5, c.flavor); assertEquals(4, c.texture); assertEquals(null, c.visualAppeal); assertEquals(3, c.value)
        assertEquals(listOf("Juicy", "Sauce, \"Cane's\""), c.pros)
        assertEquals("logo_0123abcd-ef0.png", c.logoFile)
        assertEquals(2000L, c.ratedAt)
        assertEquals(Category.SIT_DOWN, spots.first { it.id == 9L }.category)
        assertEquals(listOf("photo_aaaa1111-222.jpg"), photos.map { it.fileName })
        assertEquals(7L, photos[0].spotId)
        assertTrue(files["photos/photo_aaaa1111-222.jpg"]!!.contentEquals(byteArrayOf(-1, -40, -1, -32)))
        assertTrue(files["logos/logo_0123abcd-ef0.png"]!!.contentEquals(byteArrayOf(-119, 80, 78, 71)))
    }

    @Test fun writesAndroidZip() {
        // Mirrors BackupManager.exportZip
        val spots = listOf(
            Spot(id = 7, name = "Raising Cane's", category = Category.FAST_FOOD, status = Status.TRIED, flavor = 5, texture = 4, value = 3,
                price = "$9.99", pros = listOf("Juicy", "Cane's sauce"), cons = listOf("Long line"), logoAsset = "raising-canes-32.png",
                logoFile = "logo_abc.png", seeded = true, createdAt = 1000, ratedAt = 2000),
            Spot(id = 9, name = "Homemade", category = Category.SIT_DOWN, createdAt = 3000),
        )
        val photos = listOf(Photo(id = 1, spotId = 7, fileName = "photo_1.jpg", createdAt = 5), Photo(id = 2, spotId = 7, fileName = "photo_2.jpg", createdAt = 6))
        val json = BackupCodec.encode(spots, photos, 42)
        ZipOutputStream(File("/tmp/tendie-compat/android.zip").outputStream().buffered()).use { zip ->
            zip.putNextEntry(ZipEntry("backup.json")); zip.write(json.toByteArray(Charsets.UTF_8)); zip.closeEntry()
            zip.putNextEntry(ZipEntry("logos/logo_abc.png")); zip.write(byteArrayOf(9, 9)); zip.closeEntry()
            zip.putNextEntry(ZipEntry("photos/photo_1.jpg")); zip.write(byteArrayOf(1, 1, 1)); zip.closeEntry()
            zip.putNextEntry(ZipEntry("photos/photo_2.jpg")); zip.write(byteArrayOf(2, 2, 2)); zip.closeEntry()
        }
    }
}
