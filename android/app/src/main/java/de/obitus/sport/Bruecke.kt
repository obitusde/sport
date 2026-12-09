/*
 * Bruecke.kt – Schnittstelle zwischen Web-Oberfläche und Android („window.SportApp“)
 * Version: 0.17.1 (2026-12-09)
 *
 * Nur für die eigene Seite obitusde.github.io gedacht (MainActivity lädt nichts anderes).
 * Alle Methoden laufen auf einem Hintergrund-Thread des WebViews; Netzwerk-Aufrufe
 * starten einen eigenen Thread und melden das Ergebnis über window.nativeMeldung.
 */
package de.obitus.sport

import android.content.Intent
import android.net.Uri
import android.provider.Settings
import android.webkit.JavascriptInterface
import org.json.JSONObject

class Bruecke(private val a: MainActivity) {

    @JavascriptInterface
    fun appVersion(): String = BuildConfig.VERSION_NAME

    @JavascriptInterface
    fun verbindungSetzen(url: String, token: String) = Speicher.verbindungSetzen(a, url, token)

    @JavascriptInterface
    fun benachrichtigungenLesen(): String = Speicher.benachrichtigungen(a).toString()

    @JavascriptInterface
    fun benachrichtigungenSetzen(json: String): Boolean = try {
        Speicher.benachrichtigungenSetzen(a, json)
        Wecker.planen(a) // Uhrzeit der Bewegungs-Erinnerung kann sich geändert haben
        true
    } catch (e: Exception) {
        false
    }

    @JavascriptInterface
    fun benachrichtigungenErlaubt(): Boolean = Melder.erlaubt(a)

    @JavascriptInterface
    fun benachrichtigungenAnfragen() = a.runOnUiThread { a.berechtigungenAnfragen() }

    // --- Schrittzähler (ab 0.8.0) ---

    /** {sensor, erlaubt, heute, tage: {datum: schritte}, gesendet: ms} */
    @JavascriptInterface
    fun schritteStatus(): String = Schritte.status(a).toString()

    @JavascriptInterface
    fun schritteAnfragen() = a.runOnUiThread { a.berechtigungenAnfragen() }

    /** Liest sofort und überträgt; die Oberfläche bekommt danach window.nativeSchritte(). */
    @JavascriptInterface
    fun schritteAktualisieren() = a.schritteAktualisieren(senden = true)

    /** Öffnet den Android-Dialog „Immer im Hintergrund laufen lassen?“ (Akku nicht einschränken). */
    @JavascriptInterface
    fun akkuFreigeben() = a.runOnUiThread {
        try {
            a.startActivity(Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, Uri.parse("package:" + a.packageName)))
        } catch (e: Exception) {
            try {
                a.startActivity(Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS))
            } catch (e2: Exception) {
                a.meldungAnWeb("Bitte in den Android-Einstellungen unter Apps → Sport → Akku auf „Nicht eingeschränkt“ stellen.")
            }
        }
    }

    /** Diagnose: Sensor, Berechtigung, Rohwert und gespeicherte Tage als Meldung. */
    @JavascriptInterface
    fun schritteDiagnose() {
        Thread {
            val text = try {
                val sensor = Schritte.sensorVorhanden(a)
                val erlaubt = Schritte.erlaubt(a)
                val roh = if (sensor && erlaubt) Schritte.aktualisieren(a, "app") else null
                "Sensor: " + (if (sensor) "ja" else "nein") +
                    " · Berechtigung: " + (if (erlaubt) "ja" else "nein") +
                    " · Zählerstand seit Neustart: " + (roh?.toLong()?.toString() ?: "–") +
                    " · heute gezählt: " + Schritte.heute(a) +
                    " · Tage gespeichert: " + Schritte.tage(a).length()
            } catch (e: Exception) {
                "Diagnose fehlgeschlagen: ${e.message}"
            }
            a.meldungAnWeb(text)
            a.js("window.nativeSchritte && window.nativeSchritte()")
        }.start()
    }

    /** Diagnose: holt eine Test-Meldung von der Web-App und zeigt sie als Benachrichtigung. */
    @JavascriptInterface
    fun testBenachrichtigung() {
        Thread {
            val text = try {
                if (!Melder.erlaubt(a)) {
                    "Benachrichtigungen sind nicht erlaubt."
                } else {
                    val m = Pruefung.meldung(a, "test")
                    if (m == null) "Die Web-App hat keine Test-Meldung geliefert."
                    else {
                        Melder.zeigen(a, Melder.KANAL_ZIELE, Melder.ID_TEST, m.first, m.second)
                        "Test-Benachrichtigung verschickt."
                    }
                }
            } catch (e: Exception) {
                "Test fehlgeschlagen: ${e.message}"
            }
            a.meldungAnWeb(text)
        }.start()
    }

    /** Zeigt die aktuelle Erinnerung bzw. den Rückblick sofort (zum Ausprobieren). */
    @JavascriptInterface
    fun vorschau(art: String) {
        Thread {
            val text = try {
                val extra = when (art) {
                    "erfolge" -> mapOf("seit" to "1")
                    // Vorschau der Bewegungs-Erinnerung: Text immer liefern, mit den echten Schritten von heute
                    "bewegung" -> mapOf(
                        "heute" to Schritte.heute(a).toString(),
                        "schwelle" to (Speicher.benachrichtigungen(a).optJSONObject("bewegung")?.optInt("schritte", 4000) ?: 4000).toString(),
                        "erzwingen" to "1"
                    )
                    else -> emptyMap()
                }
                val m = Pruefung.meldung(a, art, extra)
                if (m == null) "Im Moment gibt es dazu nichts zu melden."
                else {
                    Melder.zeigen(a, if (art == "bewegung") Melder.KANAL_BEWEGUNG else Melder.KANAL_ZIELE, Melder.ID_TEST, m.first, m.second)
                    "Vorschau als Benachrichtigung verschickt."
                }
            } catch (e: Exception) {
                "Vorschau fehlgeschlagen: ${e.message}"
            }
            a.meldungAnWeb(text)
        }.start()
    }

    @JavascriptInterface
    fun updatePruefen() {
        Thread {
            val text = try { Update.pruefen(a) } catch (e: Exception) { "Update-Prüfung fehlgeschlagen: ${e.message}" }
            a.meldungAnWeb(text)
        }.start()
    }

    @JavascriptInterface
    fun status(): String = JSONObject()
        .put("version", BuildConfig.VERSION_NAME)
        .put("verbindung", Speicher.hatVerbindung(a))
        .put("benachrichtigungenErlaubt", Melder.erlaubt(a))
        .toString()
}
