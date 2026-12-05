# Tillägg till kravspec: Portaldelen (M7–M10)

**Version:** 1.1 (2026-12-05), ersätter fristående "BP-portalen v1.0"
**Gäller:** bp-politikerstod, läses tillsammans med `docs/kravspec.md` v0.3
**Ägare:** Markus Wengelin (admin), Liza Bolinder (gruppledare)

---

## 1. Varför ett tillägg

Efter valet sitter BP i majoritet med S och C. Före AI-stödet behöver förtroendevalda (ca 30 personer) först:

1. kunna samma grund: plattform, majoritetsprogram, rollen som förtroendevald
2. veta vad som gäller i det egna uppdraget: majoritetens åtaganden och BP:s fokusfrågor per nämnd och bolag
3. synas mer i det offentliga samtalet: inlägg, insändare, debattartiklar
4. hitta partiets material

Det byggs som nya moduler i samma app. Inloggning, roller, sekretessnivåer, dokumentlagring och RLS-mönster återanvänds som de är.

## 2. Ny etappordning

| Ordning | Innehåll | Mål |
|---|---|---|
| 1 | Etapp 1 (befintlig): stäng det som återstår, säkerhetsfixar enligt avsnitt 7 | Före jul |
| 2 | **M7** Organ och uppdrag, **M10** Filbank, ny startsida | Före jul |
| 3 | **M8** Grundutbildning (BP-körkortet) | Mitten av januari 2027 |
| 4 | **M9a** Nämnd- och bolagssidor | Februari 2027 |
| 5 | **M9b** Kommunicera | Mars 2027 |
| 6 | Etapp 2–5 enligt kravspec v0.3 (innehåll, bevakare, mötesförberedelse, argumentbank, SoMe) | Därefter |

## 3. Roller

Befintliga roller behålls. Tillägg:

| Roll | Portaldelen |
|---|---|
| admin | Allt. Markus, och eventuellt en till. |
| gruppledare | Redigerar nämndsidor, teman, anslag, filbank. Ser framstegsöversikt. Liza. |
| ledamot | Läser allt i portalen inklusive strategidokument (beslut B1), gör utbildningen, loggar publiceringar. |
| ersattare | Samma som ledamot (beslut B1). |

Ny SQL-hjälpfunktion `kan_redigera()` = admin eller gruppledare. Används i skrivpolicys för portalens innehållstabeller.

## 4. M7: Organ och uppdrag

Ersätter `profiles.organ text[]` med riktiga tabeller, så att startsidan och nämndsidorna kan visa rätt innehåll och vem som sitter var.

```
organ     id, slug, namn, typ ('kf'|'ks'|'namnd'|'bolag'|'forbund'),
          bp_roll text (t.ex. 'ordforande'), sparrad bool, sortering
uppdrag   id, profile_id, organ_id,
          roll ('ordinarie'|'ersattare'|'ordforande'|'vice_ordforande'),
          fran date, till date
```

- Migrationen flyttar befintliga värden från `profiles.organ` och tar sedan bort kolumnen. Kodens organlista (`arGiltigtOrgan`, `arSparratOrgan`) läses därefter från tabellen.
- `documents.organ` blir på sikt en `organ_id`. Kan vänta till etapp 3.
- Initiala organ: KF, KS, Barn- och utbildningsnämnden, Teknik- och fritidsnämnden, Socialnämnden, Miljö- och byggnämnden, Bollnäs Stadshus AB, Bollnäs Energi AB, Bollnäs Bostäder AB, Hälsinglands Utbildningsförbund.
- Admin: bjud in användare med namn, e-post, roll och uppdrag i ett flöde. Avaktivera konto. Se senaste inloggning.

## 5. M8: Grundutbildning, BP-körkortet

| # | Modul | Källa |
|---|---|---|
| 1 | Vilka vi är: sakfrågeparti, tillväxt/utveckling/samarbete, ingen organiserad samverkan med V eller SD | Utbildningsmaterial del 5, partiprogram |
| 2 | Kretsloppet och Vision 30 000, med de fyra personaexemplen och deras disclaimer | Utbildningsmaterial del 2, SKR-analysen mars 2026 |
| 3 | Majoritetsprogrammet "Tillsammans för en växande kommun" och BP:s poster | Majoritetsprogrammet |
| 4 | Politikerskolan: organisation, beslut, yrkanden, reservation, interpellationer, jäv, sekretess, gruppmöte före KF | Utbildningsmaterial del 1 |
| 5 | Att styra i majoritet: lojalitet mot överenskommelsen, BP:s profil inifrån, oenighet tas internt, tonen mot S, C och oppositionen | Nytt, skrivs av Markus och Liza |
| 6 | Att kommunicera: sociala medier, insändare, media, "säg aldrig mer än du vill se som rubrik" | Utbildningsmaterial del 1 steg 6 och 8 |
| 7 | Din första publicering: publicera ett inlägg och logga länken, eller skriv ett insändarutkast och be gruppledaren om återkoppling | |

- Modul 1–6 avslutas med 3–5 flervalsfrågor. Godkänt minst 80 %. Obegränsat antal försök. Förklaring visas efter varje svar.
- När 1–7 är klara: körkort med datum, märke på profilen.
- Fördjupning utanför körkortet: argumenten (del 3) och väljargrupperna (del 4). Valstrategins avsnitt om mandatmål och kärnväljare tas inte med.
- Innehållet ligger som MDX i `content/utbildning/` och ändras via kod. Quiz i frontmatter: `fraga`, `alternativ`, `ratt`, `forklaring`.

```
utbildning_framsteg  profile_id, modul_slug, last_at, quiz_poang, klar_at  (PK profile_id+modul_slug)
korkort              profile_id (PK), klart_at
```

Admin och gruppledare ser en tabell med status per person och modul, filter "ej klart".

## 6. M9: Mitt uppdrag och Kommunicera

### M9a Nämnd- och bolagssidor

En sida per organ, fast struktur:

| Sektion | Innehåll |
|---|---|
| Om organet | Beskrivning, BP:s roll, BP:s ledamöter och ersättare (från `uppdrag`) |
| Majoritetens åtaganden | Ur majoritetsprogrammet |
| BP:s fokusfrågor | 3–5 frågor med kort motivering |
| Kärnbudskap | Talepunkter i vanlig talad svenska |
| Var försiktig med | Känsliga frågor, sekretess, jäv |
| Nyckeltal och källor | Siffra, källa, datum |
| Kontaktperson | |

```
organ_innehall  organ_id (PK), om, majoritet, fokus, budskap, forsiktig, nyckeltal,
                kontakt_profile_id, sekretessniva default 'intern',
                uppdaterad_av, uppdaterad
```

- Markdown-redigering med förhandsvisning för `kan_redigera()`.
- "Senast uppdaterad [datum] av [namn]" visas på sidan.
- Ändringar loggas i `audit_log`.
- Startsidan lyfter fram användarens egna organ.

### M9b Kommunicera

- **Veckans tema:** rubrik, bakgrund, 2–3 vinklar, bilder ur filbanken, giltighetsdatum. Arkiv för tidigare teman.
- **Insändareditor:** teckenräknare med varning vid 1 900 och spärrmarkering vid 2 000 tecken. Utkast sparas. "Be om återkoppling" skickar till gruppledaren. Texten skrivs av användaren. Ingen AI-generering i den här modulen (följer kravspec v0.3 §8).
- **Logga publicering:** typ, kanal, länk, koppling till tema, datum. Egen lista och en topplista per månad som admin kan stänga av.
- **Riktlinjer:** statisk sida om ton och ansvar.
- **Anslag:** rubrik och markdown, kan fästas, valfritt e-postutskick via Brevo.

```
teman          id, rubrik, bakgrund, vinklar jsonb, document_ids uuid[], fran, till, skapad_av
utkast         id, profile_id, rubrik, text, status ('utkast'|'aterkoppling_begard'|'klar'),
               kommentar, uppdaterad
publiceringar  id, profile_id, typ, kanal, url, tema_id, datum, skapad
anslag         id, rubrik, text, fast bool, publicerad_at, skapad_av
```

## 7. M10: Filbank

Byggs på befintliga `documents` och bucketen `dokument`, så att partiets filer både kan laddas ner och sökas i chatten.

- Ny kolumn `documents.mapp` (Partiprogram, Majoritetsprogram, Valmaterial 2026, Grafisk profil, Mallar, Presentationer, Övrigt).
- Ny kolumn `documents.indexera bool`. PDF:er indexeras som idag. Logotyper, bilder, pptx och docx lagras men går inte via ingest.
- Filbankssidan listar `documents` där `mapp is not null`, filtrerat av RLS.
- Nedladdning via befintlig `/dokument/[id]/visa`, utökad med `?ladda_ner=1`.
- Ny version ersätter via `ersatter_id` som idag.

## 8. Säkerhetsfixar (görs i etapp 1, före portalmodulerna)

1. **Storage-policyn `dokument las`** släpper fram alla inloggade, även avaktiverade och ersättare, till alla filer om sökvägen är känd. Byt till en policy som kräver att det finns en `documents`-rad med samma `storage_path` och tillåten sekretessnivå. Route-handlern skyddar redan, men direktanrop mot Storage-API:t med användarens token gör det inte.
2. **`sources_select` och `meetings_select`** kräver bara `auth.uid() is not null`. Byt till `current_roll() is not null`, så att avaktiverade konton stängs ute.
3. **`meetings_write`** låter alla inloggade skriva. Begränsa till aktiva, och radering till `kan_redigera()`.
4. **`profiles_update_self`** låter användaren ändra alla egna fält utom roll, inklusive `aktiv` och `epost`. Begränsa till namn (och telefon om den läggs till), via en kolumnlista eller en RPC.
5. Lägg till RLS-tester (Vitest mot lokal Supabase) som loggar in som ledamot, ersättare och avaktiverad och verifierar vad som syns. Kravspec v0.3 §7 kräver det redan.

## 9. Beslutspunkter

| # | Fråga | Förslag |
|---|---|---|
| B1 | Vilka sekretessnivåer ska ledamöter och ersättare se? | **Beslutat 2026-12-05 (Markus): Alla roller ser alla nivåer** (`oppen`, `intern`, `strategi`). Ersätter rolltabellen i kravspec v0.3 §2. Ändra `tillatna_nivaer()` och `nivaerForRoll()` i samma migration som säkerhetsfixarna i avsnitt 8. Sekretessnivåerna behålls i datamodellen så att de kan stramas åt igen, och åtkomstloggningen av strategidokument fortsätter. Rollerna skiljer sig fortfarande i vem som får redigera och godkänna. |
| B2 | Appens namn | **Beslutat 2026-12-05: "BP Politikerstöd" behålls.** |
| B3 | Domän | **Beslutat 2026-12-05: `portal.bollnaspartiet.se`.** Före lansering: kontrollera DNS-posterna för bollnaspartiet.se (inga okända poster eller vidarebefordringar kvar efter sommarens misstänkta kompromettering) och lägg CNAME till Vercel. |
| B4 | Ska AI hjälpa till med utkast till insändare? | **Beslutat 2026-12-05: Inte nu.** Kan bli aktuellt senare. Bygg insändareditorn så att en AI-knapp kan läggas till utan omskrivning. |

## 10. Att verifiera innan innehållet publiceras

- Invånarantal: utbildningsmaterialet säger ca 27 000, SCB Q1 2026 gav 25 997.
- Kommunalskatt 21,86 % i personaexemplen, kontrollera för 2027.
- Wannqvists förnamn (Mattias eller Mate) när uppdragen läggs in.
- Integritetstext beslutad av styrelsen. Om någon förtroendevald inte är medlem behövs samtycke för just den personen.
