-- BP Politikerstöd — initial schema
-- Kör i Supabase SQL Editor eller via `supabase db push`.

create extension if not exists vector with schema extensions;
create extension if not exists pg_trgm with schema extensions;

-- ---------------------------------------------------------------
-- Typer
-- ---------------------------------------------------------------

create type user_role as enum ('admin', 'gruppledare', 'ledamot', 'ersattare');
create type sekretessniva as enum ('oppen', 'intern', 'strategi');
create type doc_status as enum ('aktiv', 'upphavd', 'utkast');
create type job_status as enum ('koad', 'pagar', 'klar', 'fel');
create type godkannande_status as enum ('forslag', 'godkand', 'publicerad', 'avvisad');

-- ---------------------------------------------------------------
-- Användare
-- ---------------------------------------------------------------

create table profiles (
  id           uuid primary key references auth.users(id) on delete cascade,
  namn         text not null,
  epost        text not null,
  roll         user_role not null default 'ledamot',
  organ        text[] default '{}',          -- nämnder personen sitter i
  aktiv        boolean not null default true,
  skapad       timestamptz not null default now()
);

-- Hjälpfunktioner. security definer så att policies kan läsa profiles
-- utan att fastna i sin egen RLS.

create or replace function current_roll() returns user_role
language sql stable security definer set search_path = public as $$
  select roll from profiles where id = auth.uid() and aktiv
$$;

create or replace function is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(current_roll() = 'admin', false)
$$;

-- Vilka sekretessnivåer får den inloggade se?
create or replace function tillatna_nivaer() returns sekretessniva[]
language sql stable security definer set search_path = public as $$
  select case current_roll()
    when 'admin'       then array['oppen','intern','strategi']::sekretessniva[]
    when 'gruppledare' then array['oppen','intern','strategi']::sekretessniva[]
    when 'ledamot'     then array['oppen','intern']::sekretessniva[]
    when 'ersattare'   then array['oppen']::sekretessniva[]
    else array[]::sekretessniva[]
  end
$$;

-- ---------------------------------------------------------------
-- Källor och dokument
-- ---------------------------------------------------------------

create table sources (
  id                    uuid primary key default gen_random_uuid(),
  namn                  text not null,
  organ                 text,
  listnings_url         text not null,
  parser                text not null,          -- nyckel i lib/scrapers
  aktiv                 boolean not null default false,  -- av tills kansliet godkänt
  senast_kollad         timestamptz,
  senaste_antal_traffar int,
  nolltraffar_i_rad     int not null default 0,
  skapad                timestamptz not null default now()
);

create table documents (
  id             uuid primary key default gen_random_uuid(),
  source_id      uuid references sources(id) on delete set null,
  titel          text not null,
  organ          text,
  dokumenttyp    text not null,        -- protokoll | kallelse | styrdokument | lagtext | partidokument | transkript
  motesdatum     date,
  url            text,
  storage_path   text,                 -- bucket "dokument"
  innehalls_hash text,                 -- sha256 av filen, för dedup
  sekretessniva  sekretessniva not null default 'oppen',
  giltig_fran    date,
  giltig_till    date,                 -- null = gäller tills vidare
  status         doc_status not null default 'aktiv',
  version        int not null default 1,
  ersatter_id    uuid references documents(id) on delete set null,
  sidantal       int,
  uppladdad_av   uuid references profiles(id),
  skapad         timestamptz not null default now()
);

create unique index documents_hash_uniq on documents(innehalls_hash) where innehalls_hash is not null;
create index documents_organ_idx  on documents(organ);
create index documents_datum_idx  on documents(motesdatum desc);
create index documents_status_idx on documents(status);

-- ---------------------------------------------------------------
-- Chunks + index för hybridsökning
-- ---------------------------------------------------------------

create table chunks (
  id          bigserial primary key,
  document_id uuid not null references documents(id) on delete cascade,
  sidnummer   int,
  ordning     int not null,
  text        text not null,
  embedding   extensions.vector(1536),
  tsv         tsvector generated always as (to_tsvector('swedish', text)) stored
);

create index chunks_doc_idx on chunks(document_id);
create index chunks_tsv_idx on chunks using gin(tsv);
create index chunks_vec_idx on chunks using hnsw (embedding extensions.vector_cosine_ops);

-- ---------------------------------------------------------------
-- Ingest-kö
-- ---------------------------------------------------------------

create table ingest_jobs (
  id          uuid primary key default gen_random_uuid(),
  document_id uuid not null references documents(id) on delete cascade,
  status      job_status not null default 'koad',
  forsok      int not null default 0,
  fel         text,
  skapad      timestamptz not null default now(),
  uppdaterad  timestamptz not null default now()
);

create index ingest_jobs_status_idx on ingest_jobs(status, skapad);

-- ---------------------------------------------------------------
-- Möten, briefer, argument, SoMe
-- ---------------------------------------------------------------

create table meetings (
  id                  uuid primary key default gen_random_uuid(),
  organ               text not null,
  datum               date not null,
  kallelse_document_id uuid references documents(id) on delete set null,
  skapad              timestamptz not null default now()
);

create table briefs (
  id         uuid primary key default gen_random_uuid(),
  meeting_id uuid not null references meetings(id) on delete cascade,
  skapad_av  uuid not null references profiles(id),
  innehall   jsonb not null,       -- [{arende, sammanfattning, bp_historik, styrdokument, fragor, yrkande, kallor[]}]
  delad      boolean not null default false,
  skapad     timestamptz not null default now()
);

create table arguments (
  id          uuid primary key default gen_random_uuid(),
  amne        text not null,
  standpunkt  text not null,
  text        text not null,
  kallor      jsonb not null default '[]',
  status      godkannande_status not null default 'forslag',
  skapad_av   uuid references profiles(id),
  godkand_av  uuid references profiles(id),
  godkand_vid timestamptz,
  skapad      timestamptz not null default now()
);

create table some_drafts (
  id         uuid primary key default gen_random_uuid(),
  meeting_id uuid references meetings(id) on delete set null,
  tema       text not null,
  plattform  text not null,
  text       text not null,
  status     godkannande_status not null default 'forslag',
  skapad     timestamptz not null default now()
);

-- ---------------------------------------------------------------
-- Konversationer
-- ---------------------------------------------------------------

create table conversations (
  id        uuid primary key default gen_random_uuid(),
  user_id   uuid not null references profiles(id) on delete cascade,
  titel     text,
  skapad    timestamptz not null default now()
);

create table messages (
  id              bigserial primary key,
  conversation_id uuid not null references conversations(id) on delete cascade,
  roll            text not null check (roll in ('user','assistant')),
  text            text not null,
  kallor          jsonb not null default '[]',
  skapad          timestamptz not null default now()
);

create index messages_conv_idx on messages(conversation_id, skapad);

-- ---------------------------------------------------------------
-- Revisionslogg
-- ---------------------------------------------------------------

create table audit_log (
  id          bigserial primary key,
  user_id     uuid references profiles(id),
  handelse    text not null,
  document_id uuid references documents(id) on delete set null,
  detaljer    jsonb,
  tidpunkt    timestamptz not null default now()
);

create index audit_log_tid_idx on audit_log(tidpunkt desc);

-- ---------------------------------------------------------------
-- Hybridsökning (RRF)
-- ---------------------------------------------------------------
-- Vektorsökning ensam missar exakta träffar som "5 kap. 3 § KL" och
-- diarienummer. Fulltext ensam missar omskrivningar. Väg samman båda.

create or replace function sok_chunks(
  fraga        text,
  fraga_vektor extensions.vector(1536),
  antal        int default 12,
  organ_filter text default null,
  fran_datum   date default null
)
returns table (
  chunk_id    bigint,
  document_id uuid,
  titel       text,
  organ       text,
  motesdatum  date,
  sidnummer   int,
  text        text,
  poang       float
)
language sql stable security invoker as $$
with nivaer as (select tillatna_nivaer() as n),
tillatna as (
  select d.id from documents d, nivaer
  where d.sekretessniva = any(nivaer.n)
    and d.status = 'aktiv'
    and (d.giltig_till is null or d.giltig_till >= current_date)
    and (organ_filter is null or d.organ = organ_filter)
    and (fran_datum is null or d.motesdatum >= fran_datum)
),
vektor as (
  select c.id, row_number() over (order by c.embedding <=> fraga_vektor) as rank
  from chunks c where c.document_id in (select id from tillatna)
  order by c.embedding <=> fraga_vektor limit antal * 4
),
fulltext as (
  select c.id, row_number() over (
    order by ts_rank_cd(c.tsv, websearch_to_tsquery('swedish', fraga)) desc) as rank
  from chunks c
  where c.document_id in (select id from tillatna)
    and c.tsv @@ websearch_to_tsquery('swedish', fraga)
  limit antal * 4
)
select c.id, d.id, d.titel, d.organ, d.motesdatum, c.sidnummer, c.text,
       (coalesce(1.0/(60 + v.rank), 0) + coalesce(1.0/(60 + f.rank), 0))::float
from chunks c
join documents d on d.id = c.document_id
left join vektor v   on v.id = c.id
left join fulltext f on f.id = c.id
where v.id is not null or f.id is not null
order by 8 desc
limit antal;
$$;

-- ---------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------

alter table profiles      enable row level security;
alter table sources       enable row level security;
alter table documents     enable row level security;
alter table chunks        enable row level security;
alter table ingest_jobs   enable row level security;
alter table meetings      enable row level security;
alter table briefs        enable row level security;
alter table arguments     enable row level security;
alter table some_drafts   enable row level security;
alter table conversations enable row level security;
alter table messages      enable row level security;
alter table audit_log     enable row level security;

-- profiles: se sig själv, admin ser alla
create policy profiles_select on profiles for select
  using (id = auth.uid() or is_admin());
create policy profiles_update_self on profiles for update
  using (id = auth.uid()) with check (id = auth.uid() and roll = current_roll());
create policy profiles_admin_all on profiles for all
  using (is_admin()) with check (is_admin());

-- sources: alla får läsa, bara admin ändrar
create policy sources_select on sources for select using (auth.uid() is not null);
create policy sources_admin  on sources for all using (is_admin()) with check (is_admin());

-- documents: filtrerat på sekretessnivå
create policy documents_select on documents for select
  using (sekretessniva = any(tillatna_nivaer()));
create policy documents_admin on documents for all
  using (is_admin()) with check (is_admin());

-- chunks: ärver dokumentets nivå
create policy chunks_select on chunks for select
  using (exists (
    select 1 from documents d
    where d.id = chunks.document_id
      and d.sekretessniva = any(tillatna_nivaer())
  ));

-- ingest_jobs: bara admin. Workern kör med service role och går förbi RLS.
create policy ingest_admin on ingest_jobs for all using (is_admin()) with check (is_admin());

-- möten och briefer
create policy meetings_select on meetings for select using (auth.uid() is not null);
create policy meetings_write  on meetings for all
  using (auth.uid() is not null) with check (auth.uid() is not null);

create policy briefs_select on briefs for select
  using (skapad_av = auth.uid() or delad or is_admin());
create policy briefs_write on briefs for all
  using (skapad_av = auth.uid() or is_admin())
  with check (skapad_av = auth.uid() or is_admin());

-- argument: godkända syns för alla, förslag bara för upphovsperson och gruppledare
create policy arguments_select on arguments for select
  using (status = 'godkand' or skapad_av = auth.uid()
         or current_roll() in ('admin','gruppledare'));
create policy arguments_insert on arguments for insert
  with check (skapad_av = auth.uid());
create policy arguments_approve on arguments for update
  using (current_roll() in ('admin','gruppledare'))
  with check (current_roll() in ('admin','gruppledare'));

-- SoMe: bara gruppledare och admin
create policy some_all on some_drafts for all
  using (current_roll() in ('admin','gruppledare'))
  with check (current_roll() in ('admin','gruppledare'));

-- konversationer: privata
create policy conv_own on conversations for all
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy msg_own on messages for all
  using (exists (select 1 from conversations c
                 where c.id = messages.conversation_id and c.user_id = auth.uid()))
  with check (exists (select 1 from conversations c
                 where c.id = messages.conversation_id and c.user_id = auth.uid()));

-- logg: bara admin läser. Skrivning sker med service role.
create policy audit_admin on audit_log for select using (is_admin());

-- ---------------------------------------------------------------
-- Storage
-- ---------------------------------------------------------------

insert into storage.buckets (id, name, public)
values ('dokument', 'dokument', false)
on conflict (id) do nothing;

create policy "dokument las" on storage.objects for select
  using (bucket_id = 'dokument' and auth.uid() is not null);
create policy "dokument skriv" on storage.objects for insert
  with check (bucket_id = 'dokument' and is_admin());
