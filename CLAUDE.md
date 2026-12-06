@AGENTS.md

# BP Politikerstöd

Internt verktyg för Bollnäspartiets förtroendevalda (ca 30 personer) under mandatperioden 2027–2030. Läs alltid:

- `docs/kravspec.md` (v0.3): AI-stöd, dokument, säkerhet, GDPR
- `docs/kravspec-portal.md` (v1.1): portaldelen (organ och uppdrag, utbildning, nämndsidor, kommunicera, filbank) och **gällande etappordning**

Beställare är Markus Wengelin. Han kodar inte själv. Förklara beslut kort och på svenska. Fråga när specen är oklar i stället för att gissa.

## Stack

Next.js 16 (App Router, `proxy.ts` i stället för middleware), React 19, TypeScript, Tailwind 4, Supabase (Postgres + pgvector, Auth, Storage), Anthropic API, OpenAI embeddings, Vercel `arn1`. Pakethanterare: **npm**.

```bash
npm run dev
npm run lint
npx tsc --noEmit
npm run build
npm run test:rls                          # RLS-tester
supabase migration new <namn>
node scripts/inloggningslank.mjs <epost>   # bara lokalt
```

Kör `npm run lint && npx tsc --noEmit` innan du säger att något är klart. Rör ändringen RLS eller policyer: kör även `npm run test:rls` (mot projektet i `.env.local`, städar efter sig, rester tas bort med `node scripts/rensa-testdata.mjs`).

## Befintliga mönster: följ dem

- `kravInloggad()` och `kravRoll()` i `lib/auth.ts` i varje skyddad sida, server action och route handler. `proxy.ts` är bara grovsortering.
- `skapaServerklient()` för allt som ska gå genom RLS. `skapaAdminklient()` bara för ingest, revisionslogg, signerade URL:er och utbildningens framsteg och körkort (rättas på servern, användaren får inte skriva dem själv).
- Behörighet avgörs i databasen (RLS, `tillatna_nivaer()`, `is_admin()`). `nivaerForRoll()` i TypeScript är bara visning och ska spegla SQL:en.
- Inloggning: magic link med knappbekräftelse på `/auth/confirm` (skydd mot Safe Links). Ändra inte till GET-inlösen.
- Neutrala felsvar vid inloggning. Svara 404, inte 403, för dokument användaren inte får se.
- Spärrade organ (individärenden under sekretess) får inte ta emot uppladdningar.
- Svenska namn på domänbegrepp i kod och databas (`organ`, `uppdrag`, `sekretessniva`, `korkort`).

## Säkerhetsregler

1. RLS på varje ny tabell, i samma migration som skapar den.
2. Läsrätt kräver aktiv profil (`current_roll() is not null`), inte bara `auth.uid() is not null`.
3. Service role-nyckeln aldrig i klientkod.
4. Inga riktiga personuppgifter i seed, tester, loggar eller commits. `.env.local` committas aldrig.
5. Sekretessbelagda handlingar får aldrig laddas upp.
6. Migrationer mot produktionsdatabasen körs bara efter ok från Markus.

## Gränssnitt och innehåll

- All text i gränssnittet på svenska, vanlig talad svenska, inget myndighetsspråk.
- **Inga tankstreck (– eller —) i löptext.** Använd punkt eller kommatecken. Tankstreck bara i intervall (2027–2030).
- Datum: `5 december 2026`. Tidszon Europe/Stockholm.
- Mobil först (testa i 390 px), minst 16 px i inmatningsfält, WCAG 2.1 AA.
- Använd befintliga färgtoken i `app/globals.css` (`bp-plommon`, `bp-svart`, `bp-dis` osv.).
- Politiska formuleringar beslutas av Markus. Skriv utkast och märk dem som utkast. Hitta aldrig på ståndpunkter, siffror eller citat. Varje siffra ska ha källa och datum.
- BP styr med S och C. Inget innehåll får angripa samarbetspartierna. Ingen organiserad samverkan med V eller SD.
- Utgå från att allt innehåll kan bli offentligt.

## Arbetssätt

1. Börja större uppgifter med en kort plan (filer, migrationer, tester) och vänta på ok.
2. Små steg som går att köra. Commit efter varje fungerande steg, meddelande på svenska.
3. Säg till direkt om något krockar med säkerhetsreglerna.
4. Nya beroenden bara med en motivering.
5. Uppdatera statuslistan nedan när ett steg är klart.

## Status

- [ ] Etapp 1: rest (vad som återstår utöver säkerhetsfixarna är inte specificerat)
- [x] Säkerhetsfixar och B1 (kravspec-portal avsnitt 8): migration 0002, 34 RLS-tester gröna 5 december 2026
- [ ] M7 Organ och uppdrag, M10 Filbank, ny startsida
- [ ] M8 Grundutbildning: motor, quiz, körkort och översikt klara och live (migration 0003). Modul 1–4, 6 och fördjupningarna har utkast för granskning (6 december 2026). Modul 5 väntar på slutligt samverkansavtal. Befolkningssiffran finns bara i `lib/fakta.ts`. Källmaterial i `docs/kallmaterial/` committas aldrig
- [ ] M9a Nämnd- och bolagssidor
- [ ] M9b Kommunicera
- [ ] Etapp 2–5 enligt kravspec v0.3
