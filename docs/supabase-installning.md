# Supabase-inställningar som måste göras i dashboarden

Koden räcker inte — magic link med knappbekräftelse kräver att e-postmallen
byts ut. Standardmallen pekar på Supabases egen verifieringsendpoint, som
förbrukar inloggningstoken redan vid ett GET-anrop. Microsoft 365 Safe Links,
virusskannrar och länkförhandsvisningar gör exakt sådana anrop på alla länkar i
inkommande mejl. Resultatet blir att länken är förbrukad innan mottagaren hunnit
klicka, och inloggningen misslyckas med "länken har redan använts".

## 1. E-postmall — Magic Link

**Authentication → Emails → Magic Link**

Ersätt mallens innehåll med (notera `{{ .TokenHash }}` och `{{ .RedirectTo }}`):

```html
<h2>Logga in i BP Politikerstöd</h2>

<p>Klicka på länken nedan för att komma till inloggningen. Du får bekräfta med
en knapp innan du loggas in.</p>

<p>
  <a href="{{ .RedirectTo }}?token_hash={{ .TokenHash }}&type=email">
    Fortsätt till inloggningen
  </a>
</p>

<p>Länken gäller i en timme. Har du inte begärt någon inloggning kan du bortse
från det här mejlet.</p>
```

Det som gör skillnad:

- `{{ .TokenHash }}` — en token som bara vår egen `/auth/confirm` kan lösa in,
  via `verifyOtp()`. Standardmallens `{{ .ConfirmationURL }}` pekar i stället på
  `/auth/v1/verify` hos Supabase, som löser in vid GET.
- `{{ .RedirectTo }}` — värdet appen skickar som `emailRedirectTo`, alltså
  `<appens URL>/auth/confirm`. Gör att samma mall fungerar för både lokal
  utveckling och produktion. Är URL:en inte allowlistad (punkt 2) faller
  Supabase tillbaka på Site URL.

## 2. URL-konfiguration

**Authentication → URL Configuration**

- **Site URL:** appens produktions-URL, t.ex. `https://politikerstod.exempel.se`
- **Redirect URLs:** lägg till
  - `http://localhost:3000/**` (utveckling)
  - `https://<produktionsdomän>/**`
  - `https://<projekt>-*.vercel.app/**` om preview-deploys ska kunna logga in

## 3. Stäng registrering

**Authentication → Sign In / Providers → Email**

- **Enable email provider:** på
- **Confirm email:** på
- **Allow new users to sign up:** **av**

Kravspecen är tydlig: ingen öppen registrering, bara inbjudan. Koden skickar
dessutom `shouldCreateUser: false`, men serverinställningen är den som faktiskt
håller.

Lämna **Enable email OTP** (sifferkod) avstängd om den inte behövs — magic link
räcker.

## 4. Länkens giltighetstid

**Authentication → Sign In / Providers → Email → Email OTP Expiration**

3600 sekunder (en timme) är rimligt. Kortare tid blir irriterande när mejl
fastnar i karantän; längre tid ökar fönstret om ett mejlkonto komprometteras.

## 5. Lägg upp användare

Det finns ingen självregistrering. För varje förtroendevald:

1. **Authentication → Users → Add user → Send invitation** med personens
   e-postadress.
2. Lägg till en rad i `profiles` med samma `id` som auth-användaren:

```sql
insert into profiles (id, namn, epost, roll, organ)
values (
  '<uuid från auth.users>',
  'Förnamn Efternamn',
  'fornamn.efternamn@example.se',
  'ledamot',                       -- admin | gruppledare | ledamot | ersattare
  array['Kommunfullmäktige']       -- nämnder personen sitter i
);
```

Utan profilrad kan personen logga in men möts av "Kontot är inte aktiverat", och
`tillatna_nivaer()` returnerar en tom array — alltså noll sökträffar. Det är
avsiktligt: en användare utan profil ska inte se några dokument.

När någon lämnar sitt uppdrag: sätt `aktiv = false` på profilraden och stäng av
kontot i **Authentication → Users**. Kravspecen kräver att det går att göra
omedelbart.

## 6. Migrationer

Kör filerna i `supabase/migrations/` i nummerordning i **SQL Editor**.

- `0001_init.sql`: schema, RLS och bucket.
- `0002_sakerhetsfixar.sql`: säkerhetsfixarna i `kravspec-portal.md` §8 och
  beslut B1 (alla roller ser alla sekretessnivåer). Körs i en transaktion.

Kör RLS-testerna efter varje migration som rör policyer.

## 7. RLS-tester

```bash
npm run test:rls
```

Testerna körs mot projektet i `.env.local`. De skapar egna användare
(`rls-test-<roll>@example.com`), dokument och filer märkta `RLS-TEST` (filerna
under mappen `rls-test/` i bucketen) och tar bort allt efteråt. Inga mejl
skickas, eftersom användarna skapas med lösenord via service role.

Avbryts en körning kan rester bli kvar. Städa då med:

```bash
node scripts/rensa-testdata.mjs
```

**Före lansering:** kör städskriptet en sista gång och kontrollera under
Authentication → Users att inga `rls-test-`-användare finns kvar. Dokument du
själv laddat upp för att prova appen städas inte av skriptet; ta bort dem
under Admin → Dokument eller i SQL Editor.

## 8. Miljövariabler

`NEXT_PUBLIC_APP_URL` bör sättas i produktion till appens publika URL. Utan den
härleds URL:en från `Host`-headern, vilket fungerar men går att förfalska —
Supabases allowlist av redirect-URL:er är då det som skyddar.
