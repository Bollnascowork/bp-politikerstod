-- BP Politikerstöd — M8 Grundutbildning (BP-körkortet)
-- Se docs/kravspec-portal.md avsnitt 5.
--
-- Kör i Supabase SQL Editor efter 0002_sakerhetsfixar.sql. Hela filen
-- körs i en transaktion.
--
-- Skrivregeln är medveten: användare kan INTE skriva sina egna framsteg
-- eller sitt körkort. Quizet rättas på servern, och resultatet sparas av
-- en server action med service role. Annars kan vem som helst ge sig
-- själv godkänt genom att anropa databasen direkt med sin egen token.
-- Publiceringar (modul 7) är däremot självrapporterade och skrivs av
-- användaren själv.

begin;

-- ---------------------------------------------------------------
-- Tabeller
-- ---------------------------------------------------------------

create table utbildning_framsteg (
  profile_id  uuid not null references profiles(id) on delete cascade,
  -- Filnamnet i content/utbildning/ utan siffror och ändelse.
  modul_slug  text not null check (modul_slug ~ '^[a-z0-9-]+$'),
  last_at     timestamptz,                  -- första gången modulen öppnades
  quiz_poang  int check (quiz_poang between 0 and 100),  -- bästa resultat, i procent
  klar_at     timestamptz,                  -- godkänt quiz, eller publicering i modul 7
  uppdaterad  timestamptz not null default now(),
  primary key (profile_id, modul_slug)
);

create table korkort (
  profile_id uuid primary key references profiles(id) on delete cascade,
  klart_at   timestamptz not null default now()
);

-- Enligt M9b. Används redan nu av modul 7 ("Din första publicering").
-- tema_id får sin främmande nyckel när tabellen teman skapas i M9b.
create table publiceringar (
  id          uuid primary key default gen_random_uuid(),
  profile_id  uuid not null references profiles(id) on delete cascade,
  typ         text not null
              check (typ in ('inlagg', 'insandare', 'debattartikel', 'intervju', 'annat')),
  kanal       text not null check (length(kanal) between 1 and 100),
  url         text check (url ~ '^https?://' and length(url) <= 2000),
  tema_id     uuid,
  datum       date not null default current_date,
  skapad      timestamptz not null default now()
);

create index publiceringar_profil_idx on publiceringar(profile_id, datum desc);

-- ---------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------

alter table utbildning_framsteg enable row level security;
alter table korkort             enable row level security;
alter table publiceringar       enable row level security;

-- Framsteg och körkort: egna rader, och kan_redigera() ser alla (för
-- översikten). Inga skrivpolicyer: bara service role skriver.
create policy framsteg_select on utbildning_framsteg for select
  using (current_roll() is not null
         and (profile_id = auth.uid() or kan_redigera()));

create policy korkort_select on korkort for select
  using (current_roll() is not null
         and (profile_id = auth.uid() or kan_redigera()));

-- Publiceringar: var och en loggar och tar bort sina egna.
create policy publiceringar_select on publiceringar for select
  using (current_roll() is not null
         and (profile_id = auth.uid() or kan_redigera()));
create policy publiceringar_insert on publiceringar for insert
  with check (current_roll() is not null and profile_id = auth.uid());
create policy publiceringar_delete on publiceringar for delete
  using (current_roll() is not null and profile_id = auth.uid());

-- Gruppledaren behöver se namnen i framstegsöversikten. Admin har redan
-- full åtkomst via profiles_admin_all.
create policy profiles_select_redigera on profiles for select
  using (kan_redigera());

commit;
