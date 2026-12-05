-- BP Politikerstöd — säkerhetsfixar (kravspec-portal.md avsnitt 8) och beslut B1
--
-- Kör i Supabase SQL Editor efter 0001_init.sql. Hela filen körs i en
-- transaktion: går något fel ändras ingenting.
--
-- Genomgående princip: ett avaktiverat konto (profiles.aktiv = false) ska
-- inte komma åt något utom sin egen profilrad. Avaktivering loggar inte ut
-- användaren — åtkomsttoken gäller tills den löper ut och kan förnyas —
-- så det är RLS, inte appen, som måste stänga dörren. `current_roll()`
-- returnerar null för avaktiverade och för användare utan profil, och
-- `current_roll() is not null` är därför villkoret för "aktiv användare".

begin;

-- ---------------------------------------------------------------
-- Hjälpfunktioner
-- ---------------------------------------------------------------

-- Får den inloggade redigera portalens innehåll? Används i skrivpolicys
-- här och i M7–M10.
create or replace function kan_redigera() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(current_roll() in ('admin', 'gruppledare'), false)
$$;

-- Beslut B1 (2026-12-05): alla aktiva roller ser alla sekretessnivåer.
-- Nivåerna finns kvar i datamodellen så att det går att strama åt igen,
-- och åtkomst till strategidokument loggas fortfarande.
-- `else` fångar avaktiverade och profillösa: de ser ingenting.
create or replace function tillatna_nivaer() returns sekretessniva[]
language sql stable security definer set search_path = public as $$
  select case current_roll()
    when 'admin'       then array['oppen','intern','strategi']::sekretessniva[]
    when 'gruppledare' then array['oppen','intern','strategi']::sekretessniva[]
    when 'ledamot'     then array['oppen','intern','strategi']::sekretessniva[]
    when 'ersattare'   then array['oppen','intern','strategi']::sekretessniva[]
    else array[]::sekretessniva[]
  end
$$;

-- ---------------------------------------------------------------
-- Fix 1: Storage — filer kräver en synlig dokumentrad
-- ---------------------------------------------------------------
-- Tidigare fick varje inloggad läsa varje fil i bucketen om sökvägen var
-- känd. Nu krävs en documents-rad med samma storage_path och en
-- sekretessnivå användaren får se.
--
-- `or is_admin()`: vid uppladdning finns filen innan dokumentraden har
-- skapats, och Storage läser tillbaka objektet efter insert. Admin måste
-- därför kunna se filer som ännu saknar rad.

drop policy if exists "dokument las" on storage.objects;
create policy "dokument las" on storage.objects for select
  using (
    bucket_id = 'dokument'
    and (
      public.is_admin()
      or exists (
        select 1 from public.documents d
        where d.storage_path = storage.objects.name
          and d.sekretessniva = any(public.tillatna_nivaer())
      )
    )
  );

create index if not exists documents_storage_path_idx on documents(storage_path);

-- ---------------------------------------------------------------
-- Fix 2: sources och meetings — bara aktiva får läsa
-- ---------------------------------------------------------------

drop policy if exists sources_select on sources;
create policy sources_select on sources for select
  using (current_roll() is not null);

drop policy if exists meetings_select on meetings;
create policy meetings_select on meetings for select
  using (current_roll() is not null);

-- ---------------------------------------------------------------
-- Fix 3: meetings — aktiva skapar och ändrar, kan_redigera() raderar
-- ---------------------------------------------------------------

drop policy if exists meetings_write on meetings;
create policy meetings_insert on meetings for insert
  with check (current_roll() is not null);
create policy meetings_update on meetings for update
  using (current_roll() is not null)
  with check (current_roll() is not null);
create policy meetings_delete on meetings for delete
  using (kan_redigera());

-- ---------------------------------------------------------------
-- Fix 4: profiles — användaren får bara ändra sitt namn
-- ---------------------------------------------------------------
-- Policyn avgör VILKA rader en användare får uppdatera (sin egen, och
-- bara som aktiv). Triggern avgör VILKA FÄLT. Kolumnrättigheter
-- (grant update (namn)) skulle även stänga ute admin, som skriver via
-- samma databasroll och behöver ändra roll och aktiv.
--
-- Triggern jämför hela raden utom de tillåtna fälten. Nya kolumner blir
-- därmed skyddade automatiskt. Ska användaren få ändra ett nytt fält,
-- t.ex. telefon: lägg till `- 'telefon'` på båda sidor.

drop policy if exists profiles_update_self on profiles;
create policy profiles_update_self on profiles for update
  using (id = auth.uid() and current_roll() is not null)
  with check (id = auth.uid());

create or replace function skydda_profilfalt() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  -- auth.uid() är null för service role och för SQL Editor. Anonyma
  -- anrop når aldrig hit: ingen policy släpper fram dem till update.
  if auth.uid() is null or is_admin() then
    return new;
  end if;

  if (to_jsonb(new) - 'namn') is distinct from (to_jsonb(old) - 'namn') then
    raise exception 'Du får bara ändra ditt namn'
      using errcode = '42501';  -- insufficient_privilege
  end if;

  return new;
end
$$;

drop trigger if exists profiles_skydda_falt on profiles;
create trigger profiles_skydda_falt
  before update on profiles
  for each row execute function skydda_profilfalt();

-- ---------------------------------------------------------------
-- Övriga tabeller: stäng ute avaktiverade
-- ---------------------------------------------------------------
-- Chatthistoriken innehåller citat ur partiets dokument, även
-- strategidokument. Den som lämnat sitt uppdrag ska inte kunna läsa den.
--
-- profiles_select lämnas orörd med flit: appen måste kunna läsa en
-- avaktiverad användares egen profilrad för att visa "ingen behörighet".

drop policy if exists briefs_select on briefs;
create policy briefs_select on briefs for select
  using (current_roll() is not null
         and (skapad_av = auth.uid() or delad or is_admin()));

drop policy if exists briefs_write on briefs;
create policy briefs_write on briefs for all
  using (current_roll() is not null and (skapad_av = auth.uid() or is_admin()))
  with check (current_roll() is not null and (skapad_av = auth.uid() or is_admin()));

drop policy if exists arguments_select on arguments;
create policy arguments_select on arguments for select
  using (current_roll() is not null
         and (status = 'godkand' or skapad_av = auth.uid()
              or current_roll() in ('admin','gruppledare')));

drop policy if exists arguments_insert on arguments;
create policy arguments_insert on arguments for insert
  with check (current_roll() is not null and skapad_av = auth.uid());

drop policy if exists conv_own on conversations;
create policy conv_own on conversations for all
  using (current_roll() is not null and user_id = auth.uid())
  with check (current_roll() is not null and user_id = auth.uid());

drop policy if exists msg_own on messages;
create policy msg_own on messages for all
  using (current_roll() is not null and exists (
    select 1 from conversations c
    where c.id = messages.conversation_id and c.user_id = auth.uid()))
  with check (current_roll() is not null and exists (
    select 1 from conversations c
    where c.id = messages.conversation_id and c.user_id = auth.uid()));

commit;
