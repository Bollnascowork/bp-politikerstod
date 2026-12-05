# Kravspecifikation — BP Politikerstöd

**Version:** 0.4 (2026-12-05, rollbeslut uppdaterat. Etappordning och portaldelen: se `docs/kravspec-portal.md`)
**Datum:** 2026-08-15
**Beställare:** Markus Wengelin, Bollnäspartiet

---

## 1. Syfte

Ett internt digitalt kunskapsverktyg för Bollnäspartiets förtroendevalda under mandatperioden 2026–2030. Appen ska ge källbelagd tillgång till partiets egna dokument, kommunens styrdokument och protokoll samt relevant lagstiftning — så att ledamöter kan förbereda sig bättre inför sammanträden, fatta mer underbyggda beslut och argumentera säkrare i debatten.

Medlemsregister och föreningsadministration ligger **utanför scope** och blir kvar hos Föreningssupport. Analysen finns bevarad i bilaga A.

### Framgångskriterier

| Mål | Mätpunkt |
|---|---|
| Verktyget används inför möten | Minst 60 % av ledamöterna öppnar en mötesbrief inför sitt nämndsammanträde |
| Källbelagda svar | 100 % av AI-svar innehåller klickbar källhänvisning |
| Levande arkiv | Handlingar arkiveras innan kommunen avpublicerar dem |
| Låg tröskel | Ny ledamot är igång utan utbildning |

### Driftkostnad

Vercel Pro (~200 kr) + Supabase Pro (~250 kr) + Claude API och embeddings (100–400 kr) = **550–850 kr/månad**.

---

## 2. Användare och roller

Cirka 15–20 användare vid start, skalbart till ~35.

| Roll | Behörighet |
|---|---|
| **Admin** | Full åtkomst. Hanterar användare, källor, dokument, systemprompt. |
| **Gruppledare** | Ser allt inkl. strategidokument. Godkänner argument och SoMe-utkast. |
| **Ledamot** | Alla dokument inklusive strategidokument, argumentbank, egna briefer. |
| **Ersättare** | Samma som ledamot. |

Dokument märks med sekretessnivå (`oppen` / `intern` / `strategi`) och filtreras **i sökningen**, inte bara i gränssnittet.

*Ändrat 2026-12-05 (Markus): alla roller ser alla sekretessnivåer. Nivåerna behålls i datamodellen så att de kan stramas åt igen, och åtkomst till strategidokument loggas fortfarande. Se `docs/kravspec-portal.md` beslut B1. Antal användare är nu ca 30.*

---

## 3. Teknisk arkitektur

Samma stack som Bollnäs Cowork-appen, för att återanvända kunskap och mönster.

- **Frontend/backend:** Next.js 15 (App Router), Vercel, region arn1 (Stockholm)
- **Databas:** Supabase Postgres med `pgvector` och svensk fulltextsökning
- **Fillagring:** Supabase Storage (privat bucket `dokument`)
- **Autentisering:** Supabase Auth, magic link — inkl. knappbekräftelse på `/auth/confirm` för Microsoft 365 Safe Links
- **AI:** Anthropic Claude API
- **Embeddings:** OpenAI `text-embedding-3-small` (1536 dim). Byts enkelt mot Voyage eller Cohere — dimensionen ligger i en migration.
- **Schemalagda jobb:** Vercel Cron
- **Push:** Web Push (PWA)
- **E-post:** Brevo SMTP

**Domän:** Egen domän eller subdomän. *Obs:* bollnaspartiet.se hade sommaren 2026 en misstänkt kompromettering med vidarebefordran till spamdomän. Appen ska inte placeras där förrän det är utrett.

---

## 4. Datamodell

Allt ligger i schemat `politik`. Se `supabase/migrations/0001_init.sql` för fullständig definition.

```
profiles       användare, roll
sources        organ, listnings-URL, parser-typ, senast_kollad, senaste_antal_traffar
documents      kalla, url, innehalls_hash, titel, organ, motesdatum, dokumenttyp,
               sekretessniva, giltig_fran, giltig_till, version, ersatter_id, status
chunks         document_id, sidnummer, text, embedding vector(1536), tsv tsvector
ingest_jobs    document_id, status, forsok, fel
meetings       organ, datum, kallelse_document_id
briefs         meeting_id, skapad_av, innehall jsonb, delad
arguments      amne, standpunkt, text, kallor[], status, godkand_av
some_drafts    meeting_id, tema, plattform, text, status
conversations  anvandare, titel  /  messages: roll, text, kallor jsonb
audit_log      anvandare, handelse, dokument, tidpunkt
```

**Nyckelbeslut:**

- **`giltig_fran` / `giltig_till` på styrdokument.** När kommunen antar en ny policy måste den gamla markeras upphävd. Utan detta citerar AI:n policyer som slutat gälla — den vanligaste tysta felkällan i sådana här system.
- **Versionering, inte överskrivning.** Ändras innehålls-hashen på samma URL skapas ny version med `ersatter_id`. Gör det synligt att en handling ändrats efter utskick.
- **Hybridsökning.** Vektorsökning kombinerad med `to_tsvector('swedish')`, sammanvägt med Reciprocal Rank Fusion. Ren vektorsökning är svag på exakta träffar som "5 kap. 3 § KL" eller diarienummer — precis vad politiker söker på.

---

## 5. Dokumentkällor

### 5.1 Interna dokument (manuell uppladdning)

Partiprogram, valstrategi, valmanifest, gruppmötesanteckningar, tidigare motioner och interpellationer från BP.

### 5.2 Kommunens handlingar (automatisk bevakning)

| Källa | Frekvens | Anmärkning |
|---|---|---|
| protokoll.bollnas.se | Dagligen | Justerade protokoll, permanent |
| bollnas.se — möteshandlingar och kallelser | Var 6:e timme | **Tidskritiskt** — avpubliceras när protokollet justerats |
| Efterutsändning av kommunfullmäktige | Efter varje KF | Autotextat transkript — vad som faktiskt sades i talarstolen |

**Kritiskt:** Kallelser publiceras en vecka före mötet och tas bort efter justering. Underlaget till besluten finns bara tillgängligt i ett par veckor. Appen bygger över tid ett arkiv som kommunen själv inte gör lättillgängligt — en stor del av verktygets värde.

**Förutsättning:** Båda sajterna har robots.txt som blockerar automatiserad hämtning. Handlingarna är offentliga, men innan bevakaren aktiveras ska skriftligt godkännande begäras från kommunens kansli — helst API-åtkomst eller export. Manuell uppladdning måste fungera oavsett.

**Notera:** Kommunen anger att publicerade handlingar är GDPR-anpassade och inte alltid återger originalets ordagranna lydelse, samt att begränsningar kan förekomma enligt OSL. Appen visar denna notis vid citat ur kommunens handlingar.

### 5.3 Rättskällor (manuell, sällan uppdaterad)

Kommunallagen (2017:725), förvaltningslagen (2017:900), offentlighets- och sekretesslagen (2009:400), samt kommunens reglementen, arbetsordning för fullmäktige och delegationsordning. De sistnämnda är ofta viktigare i praktiken än lagtexten.

---

## 6. Funktionella krav

### M1 — Fråga dokumenten

- Chattgränssnitt med strömmande svar
- Varje svar innehåller klickbara källhänvisningar: dokument, sida, datum, organ
- Klick på källa öppnar PDF på rätt sida
- Filtrering på organ, tidsperiod och dokumenttyp
- Sparade konversationer per användare
- **Systemprompten ska tvinga fram "jag hittar inget stöd för detta i underlaget" framför gissning.** En ledamot som citerar en påhittad paragraf i talarstolen gör större skada än vad hela appen gör nytta.
- Saknas relevant källa: svara inte från allmän kunskap utan att tydligt märka det som sådant

### M2 — Mötesförberedelse

- Skapa möte: organ + datum. Kallelse hämtas automatiskt om den finns, annars uppladdning
- Kallelsen bryts ner per ärende, och för varje ärende genereras:
  - Kort sammanfattning av vad ärendet gäller
  - Vad BP tidigare sagt eller beslutat i frågan
  - Vad kommunens egna styrdokument säger
  - Förslag på frågor att ställa
  - Utkast till yrkande där det är relevant
- Briefen sparas och delas inom partigruppen
- Kommentarer på briefen (gruppmöte i appen)
- Export till PDF för utskrift

### M3 — Argumentbank

- Kuraterade argument per sakområde, med ståndpunkt och underliggande källor
- **Godkännandeflöde:** ledamot eller AI föreslår → gruppledare godkänner → argumentet blir sökbart. Utan detta riskerar två ledamöter att stå i samma sal med olika versioner av partiets linje.
- AI-stöd för att anpassa ett godkänt argument till sammanhang och längd — inte för att hitta på nya ståndpunkter
- Sökning i KF-transkript för att hitta vad andra partier tidigare sagt i frågan

### M4 — Bevakare och notiser

- Cron var 6:e timme mot varje registrerad källa
- Dedup på innehålls-hash, inte URL
- Kö för tung bearbetning — nedladdning, textextraktion, chunkning, embedding sker i separat worker, inte i cron-anropet (en KS-kallelse kan vara 300 sidor)
- Push-notis till de ledamöter som sitter i det aktuella organet när nya handlingar kommer
- **Tyst-fel-larm:** noll träffar från en källa tre körningar i rad → mejl till admin. Antal hittade länkar loggas per körning. Den vanligaste dödsorsaken för sådana bevakare är att kommunen byter webbplattform utan att någon märker det.
- Parsning per källa isolerad i egen modul, så en plattformsändring blir en fil att laga

### M5 — SoMe-förslag efter fullmäktige

- Efter varje KF genereras förslag ur transkript och protokoll: teman att lyfta, samt textutkast per plattform
- Förslag på vinkel utifrån BP:s beslutade linje, med hänvisning till protokollpunkt
- **Aldrig automatisk publicering.** Utkast → människa redigerar → publicering manuellt utanför appen.
- **AI:n ska inte skriva om namngivna politiska motståndare.** Håll texterna på sak och på egna förslag.
- Utkast sparas med status (forslag / godkand / publicerad)

### M6 — Administration

- Användarhantering, roller, inbjudningar
- Dokumenthantering: uppladdning, metadata, sekretessnivå, markera upphävd
- Källhantering: lägg till/redigera listningssidor
- Statistik: användning, vanliga frågor, vilka dokument som citeras

---

## 7. Icke-funktionella krav

### Säkerhet

- Row Level Security på samtliga tabeller, testad från icke-adminkonto
- Sekretessnivå filtreras i sökfunktionen på databasnivå
- Ingen öppen registrering — endast inbjudan
- Loggning av åtkomst till strategidokument
- Rutin för att omedelbart stänga av konto när någon lämnar uppdraget
- Backup med testad återläsning

### Juridik och GDPR

- Bollnäspartiet är personuppgiftsansvarig. Protokoll innehåller personuppgifter.
- Registerförteckning ska upprättas
- Personuppgiftsbiträdesavtal med Supabase, Vercel, Anthropic och OpenAI. Datalagring inom EU där möjligt.
- Gallringsrutiner för konversationer och loggar
- **Sekretessbelagda handlingar får aldrig laddas upp.** Ledamöter i socialnämnden och delvis barn- och utbildningsnämnden hanterar individärenden under sekretess. Varning vid uppladdning, och hård spärr för de organen bör övervägas.

### Prestanda och drift

- Svarstid till första token under 3 sekunder
- Mobilanpassad PWA — merparten av användningen sker på telefon före eller under möte
- 16 px minsta inputstorlek (iOS-zoom)
- Tidszon Europe/Stockholm serverside

### Förvaltning

- Automatiken sköter kommunens handlingar
- Kvarvarande manuellt: partiets egna dokument, markera upphävda styrdokument, godkänna argument
- Uppskattat till någon timme i månaden — men det ska vara en namngiven persons uppgift, inte "någons"

---

## 8. Avgränsningar (ej i scope)

- Medlemsregister och föreningsadministration — kvar hos Föreningssupport (se bilaga A)
- Ingen publik del — verktyget är enbart internt
- Ingen automatisk publicering till sociala medier
- Ingen integration mot kommunens ärendehanteringssystem
- Ingen röstinmatning
- Ingen generering av färdiga insändare eller debattartiklar

---

## 9. Risker

| Risk | Konsekvens | Åtgärd |
|---|---|---|
| AI hittar på lagrum eller citat | Politisk skada, förtroendetapp | Obligatoriska källhänvisningar, restriktiv systemprompt, stickprov |
| Läckage av strategidokument | Allvarligt | Sekretessnivå i sökning, RLS-test, åtkomstlogg |
| Sekretessbelagt material laddas upp | Rättsligt | Varning vid uppladdning, spärr för känsliga organ, utbildning |
| Kommunen byter webbplattform | Bevakaren tystnar | Larm vid noll träffar, isolerade parsers |
| Kritik för skrapning av kommunens sajt | Mediebild | Skriftligt godkännande från kansliet före aktivering |
| SoMe-utkast publiceras oredigerat | Politisk skada | Ingen automatisk publicering, statusflöde |
| Appen används inte | Bortkastad investering | Push vid nya handlingar, mötesbrief som rutin i gruppmötet |
| Upphävda styrdokument citeras som gällande | Felaktiga beslut | Giltighetsdatum obligatoriskt |

---

## 10. Etappindelning

**Etapp 1 — Grund.** Next.js + Supabase-skelett, auth, roller, manuell dokumentuppladdning, chunkning och embedding, hybridsökning, chatt med källhänvisning. *Leverabelt: M1 fungerar med manuellt inlagda dokument.*

**Etapp 2 — Innehåll.** Lagtexter, kommunens reglementen och delegationsordning, partiets egna dokument, historiska protokoll. *Leverabelt: verktyget är faktiskt användbart.*

**Etapp 3 — Bevakare.** M4. Förutsätter godkännande från kansliet. *Leverabelt: systemet håller sig självt aktuellt.*

**Etapp 4 — Mötesförberedelse.** M2 inklusive delning och PDF-export.

**Etapp 5 — Argumentbank och SoMe.** M3 och M5.

---

## 11. Öppna frågor

1. Vilket system driver protokoll.bollnas.se, och finns API eller exportmöjlighet?
2. Hur långt bakåt ska historiska protokoll hämtas?
3. Vem är namngiven innehållsansvarig respektive driftansvarig?
4. Domän — egen eller subdomän, efter att bollnaspartiet.se är utrett?

---
---

# Bilaga A — Föreningsplattform (utanför scope)

*Analyserad 2026-08-15, beslut: avvakta. Medlemsregistret blir kvar hos Föreningssupport. Bevaras här ifall frågan tas upp igen.*

## A.1 Bakgrund

Dagens lösning: Föreningssupport, 379 kr/mån plus SMS á 1 kr (ca 60/mån) = **439 kr/mån**. Ca 60 medlemmar.

Att bygga själv skulle innebära 600–900 kr/mån i drift — alltså **dyrare**, inte billigare. Motiveringen skulle vara kvalitet och kontroll, inte kostnad.

## A.2 Avgörande hinder

**Medlemskap i ett politiskt parti är känsliga personuppgifter enligt art. 9 GDPR** — samma skyddsnivå som hälsouppgifter, eftersom uppgiften avslöjar politisk åskådning. Det kräver konsekvensbedömning (DPIA), kryptering i vila, åtkomstlogg på varje uppslag, och personuppgiftsbiträdesavtal med samtliga leverantörer.

**Risken försvinner inte av att registret ligger kvar hos Föreningssupport.** Bollnäspartiet är fortfarande personuppgiftsansvarig. Kontrollera därför oavsett: finns personuppgiftsbiträdesavtal, och lagras data inom EU?

## A.3 Om det byggs senare — teknisk grundprincip

Medlemsregistret ska ligga i **eget Postgres-schema med egen databasroll**:

```sql
create schema medlem;
revoke all on schema medlem from authenticated, anon;
-- nås enbart via server-side route handlers med dedikerad roll
-- som saknar rättigheter i schemat politik
```

AI-delen får aldrig ha någon väg till medlemsdata.

## A.4 Tänkt funktionalitet

- **Medlemsregister:** medlemspost, status, självbetjäning för kontaktuppgifter, ansökan med godkännande, anonymisering vid utträde
- **Utskick:** e-post (Brevo), SMS (46elks, ca 0,20 kr/st mot dagens 1 kr), push. Kallelser, nyhetsbrev, påminnelser. **Alltid individuella utskick — aldrig cc.**
- **Dokumentarkiv:** stadgar, årsmöteshandlingar, verksamhetsberättelser
- **Årsavgift:** Swish via **QR-kod med unik betalreferens**, inte Swish Handel-integration. 60 betalningar per år motiverar inte bankavtal och certifikathantering. Automatiskt påminnelseflöde vid förfall, +14 och +30 dagar.

## A.5 Frågor att besvara innan beslut

1. Kan medlemsregistret exporteras ur Föreningssupport, och i vilket format?
2. Bindningstid eller uppsägningstid?
3. Har ni personuppgiftsbiträdesavtal med dem idag?
4. Vem i partiet ansvarar för DPIA och registerförteckning?
