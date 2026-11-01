# Alle Bergquell-Belegungen in einem Google-Kalender

Diese Erweiterung veröffentlicht einen nur lesbaren, persönlichen iCalendar-Abolink aus deiner bestehenden Supabase-Datenbank. Beltour, Airbnb, andere Vermietungen und Eigenbelegung erscheinen zusammen unter «Bergquell BQA1MITTE». Die Buchungen werden weiterhin ausschliesslich im Belegungsplan gepflegt. Gastnamen, Reservationsnummern und Bemerkungen werden nicht übertragen.

**Im bestehenden Projekt «bergquell» wurden Datenbank-Erweiterung und Kalenderfunktion am 1. November 2026 eingerichtet. Der Live-Abruf mit 30 Belegungen wurde geprüft. Dort kannst du direkt bei Schritt 3 fortfahren.**

Für eine neue Installation gelten die Schritte 1 und 2 unten. Der Code auf GitHub allein stellt die Funktion nicht in einem anderen Supabase-Projekt bereit.

## 1. SQL-Erweiterung ausführen

1. Dein bisheriges Projekt unter https://supabase.com/dashboard öffnen.
2. Links **SQL Editor → New query** wählen.
3. Die Datei [`supabase/migrations/20261101000000_calendar_subscription.sql`](../supabase/migrations/20261101000000_calendar_subscription.sql) auf GitHub öffnen. Über **Raw** den gesamten Inhalt kopieren.
4. In den SQL Editor einfügen und **Run** klicken.

Das Skript ergänzt eine eigene Tabelle für Abo-Links und eine Funktion für deren Verwaltung. Es verändert und löscht keine Buchungen und ersetzt auch keine früheren Beltour-Migrationen. Bei einer Fehlermeldung zuerst diese beheben.

## 2. Kalenderfunktion bereitstellen

### Im Supabase Dashboard

1. Links **Edge Functions** öffnen und eine neue Funktion über den Editor erstellen.
2. Als Namen genau **bergquell-calendar** verwenden.
3. Den vollständigen Inhalt von [`supabase/functions/bergquell-calendar/index.ts`](../supabase/functions/bergquell-calendar/index.ts) auf GitHub kopieren und den Beispielcode im Editor damit ersetzen. Die Datei ist eigenständig; weitere Imports sind nicht nötig.
4. Funktion bereitstellen (**Deploy**).
5. Bei dieser Funktion die Einstellung **Verify JWT** beziehungsweise **Enforce JWT verification** deaktivieren und speichern. Die Funktion verwendet stattdessen den persönlichen zufälligen Abo-Token; Google besitzt keinen Supabase-Login.

Die Funktion nutzt die von Supabase bereitgestellten Umgebungsvariablen `SUPABASE_URL` und `SUPABASE_SERVICE_ROLE_KEY`. **Den Service-Role-Key niemals in index.html oder im GitHub-Repository speichern.**

### Alternativ mit bereits eingerichteter Supabase CLI

Die Migration zuerst wie oben ausführen. Im Repository, nach Anmeldung und Verknüpfung mit deinem bestehenden Projekt:

```sh
supabase functions deploy bergquell-calendar --no-verify-jwt
```

Die zugehörige Einstellung liegt auch in `supabase/config.toml`. Kein neues Supabase-Projekt anlegen.

## 3. Abo-Link im Belegungsplan erstellen

1. Belegungsplan neu laden und wie gewohnt anmelden.
2. **Import / Export → Bergquell in Google Kalender** öffnen.
3. **Abo-Link erstellen / anzeigen** drücken.
4. Auf **Verbindung funktioniert** warten. Ein Kalender ohne Buchungen ist ebenfalls gültig.
5. **Link kopieren** drücken.

Bei **Status 401** die deaktivierte JWT-Prüfung aus Schritt 2 prüfen. Bei **Status 404** Funktionsname und Deployment prüfen. Bei **Status 503** SQL-Erweiterung, Datenbankzugriff und Funktionskonfiguration prüfen. Keine Schlüssel oder persönlichen Abo-Links öffentlich posten.

## 4. In Google abonnieren

1. Google Kalender am Computer öffnen: https://calendar.google.com/.
2. Links bei **Weitere Kalender → + → Per URL** wählen.
3. Den vollständigen persönlichen Abo-Link einfügen und **Kalender hinzufügen** drücken. Nicht «Importieren» verwenden; das wäre nur eine einmalige Kopie.
4. Der Kalender heisst **Bergquell BQA1MITTE**. In der Google-Kalender-App mit demselben Google-Konto den Kalender bei Bedarf einblenden.

Google bestimmt selbst den Zeitpunkt der erneuten Abrufe. Änderungen sind daher nicht sofort sichtbar; es gibt keine garantierte Aktualisierung im Minutentakt. Ein zusätzlicher Supabase-Zeitplan ist für diesen ausgehenden Feed nicht nötig: Jeder Abruf liest die aktuellen Buchungen aus der Datenbank.

## Verhalten

- Ganztägige Termine: Anreise inklusive, Abreise exklusiv, wie im Belegungsplan.
- Enthalten sind alle gespeicherten Jahre, unabhängig vom Jahres- oder Auswertungsfilter der Oberfläche.
- Gleichbleibende Buchungs-ID bedeutet gleichbleibende Kalender-ID. Geänderte Zeiträume werden beim nächsten Abruf aktualisiert, entfernte Buchungen fehlen im nächsten Feed.
- Ein gemeinsamer Kalender bekommt in Google üblicherweise eine gemeinsame Kalenderfarbe. Die Vermietungsart steht deshalb zusätzlich im Termintitel.
- «Neuen Link erzeugen» macht den alten Link ungültig. Danach den bisherigen Kalender in Google entfernen und mit dem neuen Link erneut hinzufügen.
- «Abo-Link abschalten» sperrt weitere Abrufe sofort im Feed. Google kann bereits zwischengespeicherte Termine trotzdem noch anzeigen. Für das Entfernen dieser Kopie den abonnierten Kalender auch in Google löschen.
- Wer den vollständigen Abo-Link kennt, kann die Belegungszeiträume lesen. Er ist ein persönlicher Zugriffsschlüssel und gehört nicht ins Repository.

## Prüfung

Automatisierte Tests liegen in `tests/calendar-feed.test.mjs` und `tests/calendar-subscription-ui.test.mjs` und laufen mit Node 24:

```sh
node --test tests/*.test.mjs
```

Quellen: [Google Kalender: Kalender per URL abonnieren](https://support.google.com/calendar/answer/37100), [Supabase: Funktionskonfiguration](https://supabase.com/docs/guides/functions/function-configuration), [iCalendar RFC 5545](https://www.rfc-editor.org/rfc/rfc5545.html).
