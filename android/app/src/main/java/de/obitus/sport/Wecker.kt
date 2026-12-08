/*
 * Wecker.kt – Zwei feste Zeitpunkte pro Tag (AlarmManager)
 * Version: 0.17.0 (2026-12-08)
 *
 * Der Hintergrund-Job (PruefJob) läuft nur etwa stündlich und kann von Android verschoben
 * werden. Zusätzlich plant die App einen ungenauen Wecker (setAndAllowWhileIdle, braucht
 * keine Sonderberechtigung, verbraucht praktisch keinen Akku) auf den jeweils nächsten von
 * zwei Zeitpunkten:
 * - 23:55: Schritte lesen, damit die Tagesgrenze stimmt,
 * - die eingestellte Uhrzeit der Bewegungs-Erinnerung (Standard 15 Uhr): Schritte lesen und
 *   prüfen, ob eine Erinnerung nötig ist (Pruefung.bewegung).
 * Nach jedem Weckruf plant sich der Wecker neu; nach Neustart des Handys und nach einem
 * App-Update tut das WeckerEmpfaenger.
 */
package de.obitus.sport

import android.app.AlarmManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.util.Log
import java.time.ZoneId
import java.time.ZonedDateTime

object Wecker {
    private val ZONE: ZoneId = ZoneId.of("Europe/Zurich")
    private const val CODE = 17

    private fun naechster(jetzt: ZonedDateTime, stunde: Int, minute: Int): ZonedDateTime {
        val t = jetzt.withHour(stunde).withMinute(minute).withSecond(0).withNano(0)
        return if (t.isAfter(jetzt)) t else t.plusDays(1)
    }

    private fun absicht(c: Context): PendingIntent = PendingIntent.getBroadcast(
        c, CODE, Intent(c, WeckerEmpfaenger::class.java).setAction("de.obitus.sport.WECKER"),
        PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
    )

    /** Plant den nächsten Weckruf (ersetzt den bisherigen). */
    fun planen(c: Context) {
        val jetzt = ZonedDateTime.now(ZONE)
        var ziel = naechster(jetzt, 23, 55)
        val b = Speicher.benachrichtigungen(c).optJSONObject("bewegung")
        if (b != null && b.optBoolean("an")) {
            val t = naechster(jetzt, b.optInt("stunde", 15).coerceIn(0, 23), 0)
            if (t.isBefore(ziel)) ziel = t
        }
        val am = c.getSystemService(AlarmManager::class.java)
        am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, ziel.toInstant().toEpochMilli(), absicht(c))
    }
}

class WeckerEmpfaenger : BroadcastReceiver() {
    override fun onReceive(c: Context, i: Intent) {
        val app = c.applicationContext
        val warten = goAsync()
        Thread {
            try {
                // Zuerst neu planen, damit die Kette auch bei einem Fehler weiterläuft
                Wecker.planen(app)
                PruefJob.planen(app)
                if (i.action == "de.obitus.sport.WECKER") Pruefung.weckruf(app)
            } catch (e: Exception) {
                Log.w("SportWecker", "Fehler: ${e.message}")
            } finally {
                warten.finish()
            }
        }.start()
    }
}
