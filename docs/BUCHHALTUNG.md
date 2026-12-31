# Buchhaltung ab 2026

Im Belegungsplan unter **Buchhaltung** das Jahr auswählen, dann **+ Einnahme** oder **+ Ausgabe**. Zahlungsdatum, Kategorie und Betrag in CHF eintragen. Eine Bemerkung oder Belegnummer ist optional. Einnahmen aus Airbnb und anderen Vermietungen werden manuell erfasst, ebenso Beltour und Kurtaxen. Kalenderbelegungen und PDF-Importe erzeugen keine Zahlungen.

Vorgegebene Einnahmenkategorien: Beltour, Airbnb, Andere Vermietung, Kurtaxen.
Vorgegebene Ausgabenkategorien: Zins, Steuern, Gemeinde, Strom, Verwaltung.
Unter **Eigene Kategorie hinzufügen** lassen sich weitere Kategorien je Einnahme oder Ausgabe ergänzen. Sie gelten für alle Jahre. Beispielsweise kann «Kurtaxen» auch als Ausgabenkategorie angelegt werden.

**Bearbeiten** öffnet eine gespeicherte Zahlung. Dort sind Änderungen und Löschen möglich. Änderungen auf einem anderen Gerät werden über eine Revision erkannt; in diesem Fall abbrechen, aktualisieren und erneut bearbeiten.

Der Saldo ist die Summe der Einnahmen minus die Summe der Ausgaben im ausgewählten Jahr. Ein negativer Saldo zeigt die ungedeckten Kosten. Die Monatsübersicht lässt sich aufklappen. Die Übersicht enthält nur erfasste Zahlungen, keine berechneten Mieten oder Abschreibungen.

**Excel exportieren** erstellt eine echte XLSX-Datei mit Jahresübersicht, Zahlungen, Kategoriesummen und Monatssummen. Beträge sind Zahlen mit zwei Nachkommastellen; Benutzereingaben werden als Text gespeichert, niemals als Excel-Formeln.

**PDF / Drucken** öffnet die Vorschau mit Rückweg zur Buchhaltung. **PDF herunterladen** erstellt eine Datei ohne Druckdialog. Auf dem iPhone kann **PDF teilen / sichern** verwendet werden, soweit der Browser das Teilen von Dateien unterstützt. **Drucken** verwendet den Druckdialog.

Die Daten liegen in Supabase, nicht nur auf dem Gerät. Zugriff ist auf das bestätigte Eigentümerkonto beschränkt. Die JSON-Sicherung unter Import / Export sichert weiterhin ausschliesslich Kalenderbelegungen; die Buchhaltung wird separat als Excel oder PDF exportiert.

## Entwicklung und Prüfung

`finance.js` und `finance.css` ergänzen die bestehende Anwendung. Die additive Datenbankeinrichtung steht in `supabase/accounting.sql` und wurde auf dem bestehenden Projekt als Migration `accounting_from_2026` angewendet. Vor einer Anwendung auf einem anderen Projekt muss dessen Eigentümerzugriff passend eingerichtet sein.

Bestehende Regressionstests: `node --test tests/*.test.mjs`.

Browserprüfung: `node tests/accounting.browser.cjs` mit installiertem Playwright und Chromium. Optional `CHROMIUM_PATH` setzen. Es werden ausschliesslich lokale Testdaten und ein simuliertes Supabase verwendet. XLSX und PDF werden zusätzlich mit Python `openpyxl` und `PyMuPDF` geöffnet und geprüft. Testausgaben landen in `.test-output/`.
