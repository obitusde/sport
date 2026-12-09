/*
 * Pruefung.kt – Was der Hintergrund-Job bei jedem Lauf prüft
 * Version: 0.17.1 (2026-12-09)
 *
 * Der Job läuft etwa stündlich (Android kann ihn verzögern). Bei jedem Lauf:
 * - Erinnerung / Wochenrückblick: Ist der eingestellte Zeitpunkt dieser Woche erreicht
 *   (höchstens 6 Stunden her) und noch nicht gemeldet, holt die App den Text von der
 *   Web-App (Aktion „meldung“) und zeigt ihn an. Die Web-App liefert keinen Text,
 *   wenn es nichts zu melden gibt (z. B. beide Ziele schon erreicht).
 * - Erfolge: höchstens alle 3 Stunden; die Web-App meldet Bestzeiten, Bestmarken und
 *   Jahres-Abzeichen von Aktivitäten, die seit der letzten Prüfung importiert wurden.
 * - Update: höchstens einmal pro Tag.
 * - Schritte (ab 0.8.0): Zähler lesen und verbuchen, höchstens alle 2 Stunden an die
 *   Web-App übertragen.
 * - Bewegungs-Erinnerung (ab 0.17.0): zur eingestellten Uhrzeit (Standard 15 Uhr), wenn heute noch
 *   zu wenige Schritte gezählt sind und noch keine Aktivität aufgezeichnet ist. Ausgelöst vom
 *   Wecker (Wecker.kt) oder, falls der verpasst wurde, vom Job; pro Tag höchstens einmal.
 *   Ab 0.17.1 nur mit frisch gelesenem Zählerstand (sonst stand „0 Schritte“ in der Meldung).
 * Die Texte rechnet die Web-App, damit die Logik nur an einer Stelle steht.
 */
package de.obitus.sport

import android.content.Context
import android.util.Log
import java.time.DayOfWeek
import java.time.Duration
import java.time.ZoneId
import java.time.ZonedDateTime
import java.time.temporal.ChronoUnit
import java.time.temporal.TemporalAdjusters

object Pruefung {
    private const val TAG = "SportPruefung"
    private val ZONE: ZoneId = ZoneId.of("Europe/Zurich")
    private const val STUNDE = 3_600_000L

    fun laufen(c: Context) {
        val p = Speicher.prefs(c)
        val jetzt = ZonedDateTime.now(ZONE)
        val jetztMs = System.currentTimeMillis()

        if (Schritte.erlaubt(c)) {
            try {
                Schritte.aktualisieren(c, "job")
                if (Speicher.hatVerbindung(c) && jetztMs - p.getLong("schritte_gesendet", 0) > 2 * STUNDE) Schritte.senden(c)
            } catch (ex: Exception) {
                Log.w(TAG, "Schritte fehlgeschlagen: ${ex.message}")
            }
        }

        bewegung(c)

        if (Speicher.hatVerbindung(c)) {
            val k = Speicher.benachrichtigungen(c)
            listOf("erinnerung" to Melder.ID_ERINNERUNG, "rueckblick" to Melder.ID_RUECKBLICK).forEach { (art, id) ->
                val e = k.optJSONObject(art) ?: return@forEach
                if (!e.optBoolean("an")) return@forEach
                val termin = jetzt.with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY))
                    .plusDays((e.optInt("tag", 1) - 1).toLong())
                    .withHour(e.optInt("stunde", 18)).truncatedTo(ChronoUnit.HOURS)
                val faellig = !jetzt.isBefore(termin) && Duration.between(termin, jetzt).toHours() < 6
                val schonGemeldet = p.getLong("gemeldet_$art", 0) >= termin.toInstant().toEpochMilli()
                if (faellig && !schonGemeldet) {
                    try {
                        meldung(c, art)?.let { (titel, text) -> Melder.zeigen(c, Melder.KANAL_ZIELE, id, titel, text) }
                        p.edit().putLong("gemeldet_$art", jetztMs).apply()
                    } catch (ex: Exception) {
                        Log.w(TAG, "$art fehlgeschlagen: ${ex.message}")
                    }
                }
            }

            if (k.optJSONObject("erfolge")?.optBoolean("an") == true) {
                val seit = p.getLong("erfolge_seit", 0)
                if (seit == 0L) {
                    // Erster Lauf: nur Startpunkt merken, keine alten Erfolge melden
                    p.edit().putLong("erfolge_seit", jetztMs).apply()
                } else if (jetztMs - p.getLong("erfolge_geprueft", 0) > 3 * STUNDE) {
                    try {
                        meldung(c, "erfolge", mapOf("seit" to seit.toString()))?.let { (titel, text) ->
                            Melder.zeigen(c, Melder.KANAL_ERFOLGE, Melder.ID_ERFOLGE, titel, text)
                        }
                        p.edit().putLong("erfolge_seit", jetztMs).putLong("erfolge_geprueft", jetztMs).apply()
                    } catch (ex: Exception) {
                        Log.w(TAG, "Erfolge fehlgeschlagen: ${ex.message}")
                    }
                }
            }
        }

        if (jetztMs - p.getLong("update_geprueft", 0) > 20 * STUNDE) {
            try {
                Update.pruefen(c)
                p.edit().putLong("update_geprueft", jetztMs).apply()
            } catch (ex: Exception) {
                Log.w(TAG, "Update-Prüfung fehlgeschlagen: ${ex.message}")
            }
        }
    }

    /** Weckruf (Wecker.kt): Schritte lesen und sofort übertragen, dann die Bewegungs-Erinnerung prüfen. */
    fun weckruf(c: Context) {
        if (Schritte.erlaubt(c)) {
            try {
                Schritte.aktualisieren(c, "wecker")
                if (Speicher.hatVerbindung(c)) Schritte.senden(c)
            } catch (ex: Exception) {
                Log.w(TAG, "Schritte beim Weckruf fehlgeschlagen: ${ex.message}")
            }
        }
        bewegung(c)
    }

    /**
     * Bewegungs-Erinnerung: Ab der eingestellten Uhrzeit (höchstens 3 Stunden danach), einmal pro Tag.
     * Liegen heute schon genug Schritte vor, ist nichts zu tun; sonst entscheidet die Web-App
     * (Aktivität heute vorhanden?) und liefert den Text.
     */
    @Synchronized
    fun bewegung(c: Context) {
        val e = Speicher.benachrichtigungen(c).optJSONObject("bewegung") ?: return
        if (!e.optBoolean("an") || !Speicher.hatVerbindung(c) || !Schritte.erlaubt(c)) return
        val jetzt = ZonedDateTime.now(ZONE)
        val termin = jetzt.withHour(e.optInt("stunde", 15).coerceIn(0, 23)).truncatedTo(ChronoUnit.HOURS)
        if (jetzt.isBefore(termin) || Duration.between(termin, jetzt).toHours() >= 3) return
        val tag = jetzt.toLocalDate().toString()
        val p = Speicher.prefs(c)
        if (p.getString("gemeldet_bewegung", "") == tag) return
        try {
            // Nur mit frischem Wert melden: Ohne gelungene Messung wäre „heute“ unbekannt, nicht 0
            val frisch = System.currentTimeMillis() - Schritte.letzteMessung(c) < 3 * 60_000L
            if (!frisch && Schritte.aktualisieren(c, "wecker") == null) return
            val heute = Schritte.heute(c)
            val schwelle = e.optInt("schritte", 4000)
            if (heute < schwelle) {
                meldung(c, "bewegung", mapOf("heute" to heute.toString(), "schwelle" to schwelle.toString()))
                    ?.let { (titel, text) -> Melder.zeigen(c, Melder.KANAL_BEWEGUNG, Melder.ID_BEWEGUNG, titel, text) }
            }
            p.edit().putString("gemeldet_bewegung", tag).apply()
        } catch (ex: Exception) {
            Log.w(TAG, "Bewegung fehlgeschlagen: ${ex.message}")
        }
    }

    /** Holt Titel und Text einer Meldung von der Web-App, oder null, wenn es nichts zu melden gibt. */
    fun meldung(c: Context, art: String, extra: Map<String, String> = emptyMap()): Pair<String, String>? {
        val j = Netz.webApp(c, "meldung", mapOf("art" to art) + extra)
        val m = j.optJSONObject("meldung") ?: return null
        return m.optString("titel") to m.optString("text")
    }
}
