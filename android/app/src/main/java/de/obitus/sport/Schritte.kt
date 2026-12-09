/*
 * Schritte.kt – Schrittzähler des Handys
 * Version: 0.17.1 (2026-12-09)
 *
 * Liest den Hardware-Schrittzähler (Sensor.TYPE_STEP_COUNTER). Er zählt seit dem letzten
 * Neustart des Handys ständig mit und braucht praktisch keinen Akku. Die App liest ihn
 * etwa alle 30 Minuten (Hintergrund-Job) und beim Öffnen, rechnet die Differenz zum
 * letzten Stand und verteilt sie auf die Kalendertage (Europe/Zurich):
 * - gleicher Tag: alles auf diesen Tag,
 * - über Mitternacht (Folgetag): anteilig nach Zeit,
 * - längere Lücke (Handy aus o. Ä.): alles auf den aktuellen Tag.
 * Nach einem Neustart beginnt der Zähler bei 0; dann zählt der neue Stand ganz.
 * Gespeichert werden die letzten 120 Tage im privaten App-Speicher; übertragen werden
 * die letzten 14 Tage an die Web-App (Aktion „schritteSetzen“).
 * Gezählt wird erst ab dem ersten Lesen nach der Installation.
 * Ab 0.9.0 merkt sich die App zusätzlich jede Messung als Zeitabschnitt (von, bis, Schritte)
 * und schickt die Abschnitte der letzten 3 Tage mit. Die Web-App zieht damit die Schritte
 * ab, die während einer aufgezeichneten Garmin-Aktivität gezählt wurden (Alltagsschritte).
 * Übertragung per POST, weil die Abschnitte nicht in eine URL passen.
 * Ab 0.17.0: Liegt zwischen zwei Messungen eine längere Lücke (über 90 Minuten bis 2 Tage), werden
 * die Schritte nur auf die Wachzeit (7 bis 23 Uhr) verteilt, nicht gleichmässig über die Nacht.
 * Das macht Tageswerte und den Abzug für Aktivitäten genauer, wenn der Hintergrund-Job ausfällt.
 * Ab 0.17.1 merkt sich die App jeden Leseversuch (Auslöser job/wecker/app, Erfolg ja/nein) der
 * letzten 24 Stunden; der Status zeigt, wie viele Versuche je Auslöser geklappt haben (Diagnose,
 * ob der Sensor im Hintergrund überhaupt liefert).
 * Der Status meldet zusätzlich die letzte Messung, die Messungen der letzten 24 Stunden und ob
 * die App von der Akku-Optimierung ausgenommen ist.
 */
package de.obitus.sport

import android.Manifest
import android.content.Context
import android.content.pm.PackageManager
import android.hardware.Sensor
import android.hardware.SensorEvent
import android.hardware.SensorEventListener
import android.hardware.SensorManager
import android.os.Handler
import android.os.HandlerThread
import android.os.PowerManager
import org.json.JSONArray
import org.json.JSONObject
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit

object Schritte {
    private val ZONE: ZoneId = ZoneId.of("Europe/Zurich")
    private const val TAGE_BEHALTEN = 120L
    private const val TAGE_SENDEN = 14L
    private const val ABSCHNITTE_TAGE = 4L   // so lange behalten
    private const val ABSCHNITTE_SENDEN = 3L // so viele Tage mitschicken
    private const val WACH_VON = 7
    private const val WACH_BIS = 23
    private const val KURZE_LUECKE_MS = 90 * 60_000L
    private const val LANGE_LUECKE_MS = 2 * 24 * 3_600_000L
    private const val MAX_PRO_LESEN = 80_000f // mehr ist kein Gehen, sondern ein Fehler

    fun erlaubt(c: Context): Boolean =
        c.checkSelfPermission(Manifest.permission.ACTIVITY_RECOGNITION) == PackageManager.PERMISSION_GRANTED

    fun sensorVorhanden(c: Context): Boolean =
        c.getSystemService(SensorManager::class.java).getDefaultSensor(Sensor.TYPE_STEP_COUNTER) != null

    /** Liest den aktuellen Zählerstand (blockiert bis 10 s). Nicht auf dem UI-Thread aufrufen. */
    fun zaehlerLesen(c: Context): Float? {
        if (!erlaubt(c)) return null
        val sm = c.getSystemService(SensorManager::class.java)
        val sensor = sm.getDefaultSensor(Sensor.TYPE_STEP_COUNTER) ?: return null
        val fertig = CountDownLatch(1)
        var wert: Float? = null
        val faden = HandlerThread("schritte").apply { start() }
        val hoerer = object : SensorEventListener {
            override fun onSensorChanged(e: SensorEvent) {
                wert = e.values[0]
                fertig.countDown()
            }
            override fun onAccuracyChanged(s: Sensor?, genauigkeit: Int) {}
        }
        try {
            sm.registerListener(hoerer, sensor, SensorManager.SENSOR_DELAY_NORMAL, Handler(faden.looper))
            fertig.await(10, TimeUnit.SECONDS)
        } finally {
            sm.unregisterListener(hoerer)
            faden.quitSafely()
        }
        return wert
    }

    /** Gespeicherte Tageswerte: {"2026-11-18": 5234, …} */
    fun tage(c: Context): JSONObject = try {
        JSONObject(Speicher.prefs(c).getString("schritte_tage", "{}") ?: "{}")
    } catch (e: Exception) {
        JSONObject()
    }

    fun heute(c: Context): Long = tage(c).optLong(LocalDate.now(ZONE).toString(), 0)

    /** Liest den Zähler und verbucht die neuen Schritte. Liefert den Zählerstand oder null. */
    @Synchronized
    fun aktualisieren(c: Context, quelle: String = "app"): Float? {
        val roh = zaehlerLesen(c)
        versuchMerken(c, quelle, roh != null)
        if (roh == null) return null
        val p = Speicher.prefs(c)
        val jetzt = System.currentTimeMillis()
        val tage = tage(c)
        if (p.contains("schritte_letzt_wert")) {
            val letztWert = p.getFloat("schritte_letzt_wert", roh)
            val letztZeit = p.getLong("schritte_letzt_zeit", jetzt)
            var neu = roh - letztWert
            if (neu < 0) neu = roh // Neustart des Handys: Zähler begann wieder bei 0
            if (neu in 1f..MAX_PRO_LESEN) {
                val anzahl = neu.toLong()
                val stuecke = wachStuecke(letztZeit, jetzt)
                if (stuecke == null) {
                    verbuchen(tage, anzahl, letztZeit, jetzt)
                    abschnittMerken(c, letztZeit, jetzt, anzahl)
                } else {
                    verteilen(c, tage, anzahl, stuecke)
                }
            }
        }
        // Alte Tage entfernen
        val grenze = LocalDate.now(ZONE).minusDays(TAGE_BEHALTEN).toString()
        tage.keys().asSequence().toList().filter { it < grenze }.forEach { tage.remove(it) }
        p.edit()
            .putFloat("schritte_letzt_wert", roh)
            .putLong("schritte_letzt_zeit", jetzt)
            .putString("schritte_tage", tage.toString())
            .apply()
        return roh
    }

    /**
     * Wachzeit-Stücke [von, bis] einer längeren Lücke (7 bis 23 Uhr je Tag) oder null, wenn die
     * Lücke kurz (bis 90 Minuten) oder sehr lang (über 2 Tage, z. B. Handy war aus) ist oder keine
     * Wachzeit berührt; dann gilt die bisherige Verteilung.
     */
    private fun wachStuecke(von: Long, bis: Long): List<Pair<Long, Long>>? {
        val luecke = bis - von
        if (luecke <= KURZE_LUECKE_MS || luecke > LANGE_LUECKE_MS) return null
        val liste = mutableListOf<Pair<Long, Long>>()
        var tag = Instant.ofEpochMilli(von).atZone(ZONE).toLocalDate()
        val letzter = Instant.ofEpochMilli(bis).atZone(ZONE).toLocalDate()
        while (!tag.isAfter(letzter)) {
            val fensterVon = tag.atTime(WACH_VON, 0).atZone(ZONE).toInstant().toEpochMilli()
            val fensterBis = tag.atTime(WACH_BIS, 0).atZone(ZONE).toInstant().toEpochMilli()
            val a = maxOf(von, fensterVon)
            val b = minOf(bis, fensterBis)
            if (b > a) liste.add(a to b)
            tag = tag.plusDays(1)
        }
        return if (liste.isEmpty()) null else liste
    }

    /** Verteilt die Schritte nach Dauer auf die Stücke; das letzte bekommt den Rest. */
    private fun verteilen(c: Context, tage: JSONObject, anzahl: Long, stuecke: List<Pair<Long, Long>>) {
        val gesamt = stuecke.sumOf { it.second - it.first }.toDouble()
        var vergeben = 0L
        stuecke.forEachIndexed { i, (a, b) ->
            val n = if (i == stuecke.lastIndex) anzahl - vergeben else Math.round(anzahl * (b - a) / gesamt)
            vergeben += n
            if (n <= 0) return@forEachIndexed
            val k = Instant.ofEpochMilli(a).atZone(ZONE).toLocalDate().toString()
            tage.put(k, tage.optLong(k, 0) + n)
            abschnittMerken(c, a, b, n)
        }
    }

    /** Merkt einen Leseversuch [zeit, quelle, 1 = geklappt / 0 = nicht] der letzten 24 Stunden. */
    private fun versuchMerken(c: Context, quelle: String, ok: Boolean) {
        val jetzt = System.currentTimeMillis()
        val alt = try { JSONArray(Speicher.prefs(c).getString("schritte_versuche", "[]") ?: "[]") } catch (e: Exception) { JSONArray() }
        val neu = JSONArray()
        for (i in 0 until alt.length()) {
            val a = alt.optJSONArray(i) ?: continue
            if (a.optLong(0) >= jetzt - 24 * 3_600_000L) neu.put(a)
        }
        neu.put(JSONArray().put(jetzt).put(quelle).put(if (ok) 1 else 0))
        // höchstens 200 Einträge behalten
        val gekuerzt = JSONArray()
        for (i in maxOf(0, neu.length() - 200) until neu.length()) gekuerzt.put(neu.get(i))
        Speicher.prefs(c).edit().putString("schritte_versuche", gekuerzt.toString()).apply()
    }

    /** {"job": [geklappt, gesamt], "wecker": [...], "app": [...]} der letzten 24 Stunden. */
    private fun versuche24(c: Context): JSONObject {
        val grenze = System.currentTimeMillis() - 24 * 3_600_000L
        val a = try { JSONArray(Speicher.prefs(c).getString("schritte_versuche", "[]") ?: "[]") } catch (e: Exception) { JSONArray() }
        val z = JSONObject()
        for (i in 0 until a.length()) {
            val v = a.optJSONArray(i) ?: continue
            if (v.optLong(0) < grenze) continue
            val q = v.optString(1)
            val p = z.optJSONArray(q) ?: JSONArray().put(0).put(0).also { z.put(q, it) }
            p.put(0, p.optInt(0) + v.optInt(2))
            p.put(1, p.optInt(1) + 1)
        }
        return z
    }

    /** Zeitpunkt der letzten Messung in ms (0 = noch nie). */
    fun letzteMessung(c: Context): Long = Speicher.prefs(c).getLong("schritte_letzt_zeit", 0)

    private fun verbuchen(tage: JSONObject, anzahl: Long, von: Long, bis: Long) {
        val tagVon = Instant.ofEpochMilli(von).atZone(ZONE).toLocalDate()
        val tagBis = Instant.ofEpochMilli(bis).atZone(ZONE).toLocalDate()
        fun dazu(tag: LocalDate, n: Long) {
            if (n <= 0) return
            val k = tag.toString()
            tage.put(k, tage.optLong(k, 0) + n)
        }
        if (tagVon == tagBis || bis <= von) {
            dazu(tagBis, anzahl)
        } else if (tagBis == tagVon.plusDays(1)) {
            val mitternacht = tagBis.atStartOfDay(ZONE).toInstant().toEpochMilli()
            val anteil = (mitternacht - von).toDouble() / (bis - von).toDouble()
            val vorher = Math.round(anzahl * anteil)
            dazu(tagVon, vorher)
            dazu(tagBis, anzahl - vorher)
        } else {
            dazu(tagBis, anzahl)
        }
    }

    /** Zeitabschnitte [von ms, bis ms, Schritte] der letzten Tage. */
    fun abschnitte(c: Context): JSONArray = try {
        JSONArray(Speicher.prefs(c).getString("schritte_abschnitte", "[]") ?: "[]")
    } catch (e: Exception) {
        JSONArray()
    }

    private fun abschnittMerken(c: Context, von: Long, bis: Long, anzahl: Long) {
        val grenze = System.currentTimeMillis() - ABSCHNITTE_TAGE * 24 * 3_600_000L
        val alt = abschnitte(c)
        val neu = JSONArray()
        for (i in 0 until alt.length()) {
            val a = alt.optJSONArray(i) ?: continue
            if (a.optLong(1) >= grenze) neu.put(a)
        }
        neu.put(JSONArray().put(von).put(bis).put(anzahl))
        Speicher.prefs(c).edit().putString("schritte_abschnitte", neu.toString()).apply()
    }

    /** Die letzten 14 Tage als JSON für die Web-App. */
    fun zumSenden(c: Context): JSONObject {
        val alle = tage(c)
        val grenze = LocalDate.now(ZONE).minusDays(TAGE_SENDEN).toString()
        val auswahl = JSONObject()
        alle.keys().forEach { k -> if (k >= grenze) auswahl.put(k, alle.optLong(k)) }
        return auswahl
    }

    /** Überträgt die letzten Tage und Abschnitte an die Web-App. Liefert die Anzahl Tage. */
    fun senden(c: Context): Int {
        val daten = zumSenden(c)
        if (daten.length() == 0) return 0
        val grenze = System.currentTimeMillis() - ABSCHNITTE_SENDEN * 24 * 3_600_000L
        val alle = abschnitte(c)
        val abschnitte = JSONArray()
        for (i in 0 until alle.length()) {
            val a = alle.optJSONArray(i) ?: continue
            if (a.optLong(1) >= grenze) abschnitte.put(a)
        }
        Netz.webAppPost(c, "schritteSetzen", JSONObject().put("daten", daten).put("abschnitte", abschnitte))
        Speicher.prefs(c).edit().putLong("schritte_gesendet", System.currentTimeMillis()).apply()
        return daten.length()
    }

    /** Status für die Oberfläche. */
    fun status(c: Context): JSONObject = JSONObject()
        .put("sensor", sensorVorhanden(c))
        .put("erlaubt", erlaubt(c))
        .put("heute", heute(c))
        .put("tage", tage(c))
        .put("gesendet", Speicher.prefs(c).getLong("schritte_gesendet", 0))
        .put("gelesen", Speicher.prefs(c).getLong("schritte_letzt_zeit", 0))
        .put("messungen24", messungen24(c))
        .put("versuche", versuche24(c))
        .put("akkuFrei", akkuFrei(c))

    /** Anzahl der Messungen der letzten 24 Stunden (aus den Abschnitten; Wachzeit-Stücke zählen einzeln). */
    private fun messungen24(c: Context): Int {
        val grenze = System.currentTimeMillis() - 24 * 3_600_000L
        val alle = abschnitte(c)
        var n = 0
        for (i in 0 until alle.length()) if ((alle.optJSONArray(i)?.optLong(1) ?: 0) >= grenze) n++
        return n
    }

    /** true, wenn die App von der Akku-Optimierung ausgenommen („Nicht eingeschränkt“) ist. */
    fun akkuFrei(c: Context): Boolean =
        c.getSystemService(PowerManager::class.java).isIgnoringBatteryOptimizations(c.packageName)
}
