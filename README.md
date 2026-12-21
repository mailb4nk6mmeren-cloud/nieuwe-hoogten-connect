# Nieuwe Hoogten Connect

Een tabletvriendelijke PWA in de huisstijl van Nieuwe Hoogten, bedoeld voor de Vakantiebeurs en latere evenementen. De originele foto's en het logo blijven ongewijzigd.

## Wat de app doet

- Registratie op de iPad: voornaam, contactgegevens en drie afzonderlijke, niet vooraf geselecteerde contactkeuzes.
- Afzonderlijk beheeraccount: contactlijst, zoeken, filters, status, gespreksnotitie, opvolgdatum, bel-/mailkoppeling en CSV-export.
- Nieuwsbrief: uitsluitend actief gekozen abonnees, dubbele e-mailadressen samengevoegd, uitschrijven.
- Toestemming: gekozen doelen, serverdatum, bron en versie van de getoonde toestemmingswoorden.
- Beveiliging: Supabase Auth met twee verschillende rollen. Kiosk kan uitsluitend registreren; alleen beheerder kan contacten lezen, wijzigen, verwijderen en exporteren.
- PWA-manifest en cache voor statische bestanden; geen offline opslag van persoonsgegevens. Bij netwerkproblemen is opslaan niet gegarandeerd en blijft het formulier staan.

## Nog niet live

De app vereist een gekoppeld Supabase-project en twee aangemaakte accounts. De automatische e-mailverzending staat pas aan zodra de afzender en maildienst zijn geverifieerd; e-mailaanvragen krijgen tot die tijd de status `pending`. De nieuwsbrief wordt niet automatisch verzonden. Een echte afmeldmogelijkheid in uitgaande e-mails en de definitieve privacyverklaring/bewaartermijnen moeten vóór de beurs worden afgerond.

## Installatie

1. De repository staat op verzoek van de eigenaar openbaar op GitHub. Maak nooit geheimen of persoonsgegevens onderdeel van de repo.
2. Kies een Supabase-project in de EU. Gebruik bij voorkeur een apart project voor Nieuwe Hoogten. De tabellen zijn specifiek benoemd, zodat ook een bewust gekozen bestaand project mogelijk is.
3. Voer `database/setup.sql` eenmalig uit in de SQL Editor van dat project. Het script wijzigt geen bestaande tabellen; bij een naamconflict stopt de hele transactie. Voer daarna `database/verify.sql` uit.
4. Maak in **Authentication → Users** twee verschillende gebruikers aan: één voor de beheerder en één voor de iPad. Gebruik sterke, unieke wachtwoorden. Voer wachtwoorden nooit in de repository in. Zet publieke registratie uit als het een nieuw, uitsluitend voor deze app bedoeld Supabase-project is. (Bij een gedeeld project: verander die instelling niet zonder controle van de andere apps.)
5. Voeg via de SQL Editor de twee echte user-ID's toe in `nh_connect_members` volgens `database/assign-roles.example.sql`. Het lidmaatschap is vereist, ook voor bestaande Supabase-gebruikers. Registreer nooit de eigenaar als kiosk en gebruik nooit diens beheerlogin op de beurs-iPad.
6. Kopieer de project-URL en **publieke publishable key** uit Supabase naar `public/config.js`. De service-role/secret key hoort absoluut niet in de browser, GitHub of dat bestand.
7. Bouw en test:
   ```bash
   npm ci
   npm test
   npm run build
   npm run serve
   ```
   De productiebuild staat in `dist/`. De lokale server luistert op localhost:4174.
8. Voor een statische test zonder echte contactgegevens: GitHub Pages via Settings → Pages, Deploy from a branch, main en /docs, Save. GitHub Pages is bedoeld voor projectpresentaties en kent beperkingen op commercieel gebruik; kies voor de zakelijke live-app een geschikte commerciële host (bijvoorbeeld Cloudflare Pages), gekoppeld aan GitHub, en publiceer de map `dist/` met het buildcommando `npm run build`. Zie https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits. Een nieuwe statische testbuild moet handmatig van dist/ naar docs/ worden gekopieerd (behoud .nojekyll).
9. Open de URL op de iPad in Safari, voeg de app toe aan het beginscherm en log in met het registratieaccount. Gebruik Apple's Begeleide toegang om ongewenst wisselen van apps te voorkomen. Log op je eigen laptop of telefoon apart in met het beheeraccount. Test ook een hotspot-back-up.

## E-mailverzending aansluiten

De database registreert of een e-mailadres bij een gekozen contactdoel is opgegeven en maakt een server-side status `pending` aan. Er wordt nog geen bericht verzonden. Sluit dit aan op een betrouwbare serverfunctie/queue en een zakelijke e-maildienst die de eigenaar kiest. Bewaar de API-sleutel uitsluitend in server-secrets; controleer bij iedere verzending of de juiste toestemming nog actief is. Gebruik idempotency om dubbele verzending te voorkomen. Zet de status pas op `sent` wanneer de dienst de verzending accepteert; verwerk bounces en mislukkingen. Voeg een werkende, eenvoudige afmeldmogelijkheid toe aan commerciële e-mails en de nieuwsbrief. Gebruik maximaal twee nieuwsbriefcampagnes per jaar en dedupliceer ontvangers.

## Privacy en acceptatietest vóór ingebruikname

- Controleer de privacyverklaring op bewaartermijnen, verwerkers en contactmogelijkheden. Beperk notities tot relevante reisafspraken; geen medische of andere gevoelige gegevens.
- Log als kiosk in, maak één fictief contact en herlaad de pagina. Controleer dat eerdere contacten niet zichtbaar zijn, ook niet via het Data API.
- Log afzonderlijk als beheerder in. Controleer of dat ene contact zichtbaar is en of notities, opvolging, uitschrijving en verwijdering werken.
- Controleer dat een niet-toegelaten Supabase-gebruiker, en een anonieme browser, geen toegang hebben.
- Controleer dat e-mails niet zonder de juiste toestemming worden verstuurd. Test mails met een eigen testadres; geen echte bezoekers totdat de verzenddienst werkt.
- Controleer iPad-weergave in portret en landschap, toestemming die niet vooraf is aangevinkt, en de tijdelijke bevestiging die terugkeert naar het lege formulier.
- Beperk beheerexports tot veilige apparaten en verwijder tijdelijke exports zodra ze niet meer nodig zijn.
- Verwijder alle fictieve registraties voor de livegang. De code bevat geen demo-contacten in de productieapp.

## Tests

`npm test` voert unit-tests op validatie, nieuwsbriefexport en CSV-beveiliging uit en test het daadwerkelijke SQL-beleid in een lokale Postgres-runtime met gesimuleerde Supabase-rollen. Daaruit blijkt of anoniem verkeer en de kiosk de contactgegevens kunnen lezen en of alleen de beheerder ze kan wijzigen. Dit vervangt geen end-to-end verificatie tegen het echte Supabase-project met de daadwerkelijke accounts.

## Bestandsindeling

- `public/` — goedgekeurde vormgeving, foto's, logo en publieke configuratie.
- `src/` — app-logica, contactvalidatie en export.
- `database/` — SQL-schema, roltoewijzing en verificatie.
- `scripts/` — lokale build en preview.
- `tests/` — geautomatiseerde tests.
- `dist/` — uitvoer na build (niet vastleggen in GitHub).
- `docs/` — actuele statische build voor GitHub Pages.
