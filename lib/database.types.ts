/**
 * Handskrivna typer som speglar supabase/migrations/ (0001–0003).
 *
 * Migrationen är körd och ska inte ändras. Ändras schemat senare måste
 * den här filen följa med — det finns ingen kodgenerering inkopplad.
 */

export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type UserRole = "admin" | "gruppledare" | "ledamot" | "ersattare";
export type Sekretessniva = "oppen" | "intern" | "strategi";
export type DocStatus = "aktiv" | "upphavd" | "utkast";
export type JobStatus = "koad" | "pagar" | "klar" | "fel";
export type GodkannandeStatus = "forslag" | "godkand" | "publicerad" | "avvisad";
export type PubliceringTyp =
  | "inlagg"
  | "insandare"
  | "debattartikel"
  | "intervju"
  | "annat";

export type Database = {
  public: {
    Tables: {
      profiles: {
        Row: {
          id: string;
          namn: string;
          epost: string;
          roll: UserRole;
          organ: string[] | null;
          aktiv: boolean;
          skapad: string;
        };
        Insert: {
          id: string;
          namn: string;
          epost: string;
          roll?: UserRole;
          organ?: string[] | null;
          aktiv?: boolean;
          skapad?: string;
        };
        Update: {
          id?: string;
          namn?: string;
          epost?: string;
          roll?: UserRole;
          organ?: string[] | null;
          aktiv?: boolean;
          skapad?: string;
        };
        Relationships: [];
      };
      sources: {
        Row: {
          id: string;
          namn: string;
          organ: string | null;
          listnings_url: string;
          parser: string;
          aktiv: boolean;
          senast_kollad: string | null;
          senaste_antal_traffar: number | null;
          nolltraffar_i_rad: number;
          skapad: string;
        };
        Insert: {
          id?: string;
          namn: string;
          organ?: string | null;
          listnings_url: string;
          parser: string;
          aktiv?: boolean;
          senast_kollad?: string | null;
          senaste_antal_traffar?: number | null;
          nolltraffar_i_rad?: number;
          skapad?: string;
        };
        Update: {
          id?: string;
          namn?: string;
          organ?: string | null;
          listnings_url?: string;
          parser?: string;
          aktiv?: boolean;
          senast_kollad?: string | null;
          senaste_antal_traffar?: number | null;
          nolltraffar_i_rad?: number;
          skapad?: string;
        };
        Relationships: [];
      };
      documents: {
        Row: {
          id: string;
          source_id: string | null;
          titel: string;
          organ: string | null;
          dokumenttyp: string;
          motesdatum: string | null;
          url: string | null;
          storage_path: string | null;
          innehalls_hash: string | null;
          sekretessniva: Sekretessniva;
          giltig_fran: string | null;
          giltig_till: string | null;
          status: DocStatus;
          version: number;
          ersatter_id: string | null;
          sidantal: number | null;
          uppladdad_av: string | null;
          skapad: string;
        };
        Insert: {
          id?: string;
          source_id?: string | null;
          titel: string;
          organ?: string | null;
          dokumenttyp: string;
          motesdatum?: string | null;
          url?: string | null;
          storage_path?: string | null;
          innehalls_hash?: string | null;
          sekretessniva?: Sekretessniva;
          giltig_fran?: string | null;
          giltig_till?: string | null;
          status?: DocStatus;
          version?: number;
          ersatter_id?: string | null;
          sidantal?: number | null;
          uppladdad_av?: string | null;
          skapad?: string;
        };
        Update: {
          id?: string;
          source_id?: string | null;
          titel?: string;
          organ?: string | null;
          dokumenttyp?: string;
          motesdatum?: string | null;
          url?: string | null;
          storage_path?: string | null;
          innehalls_hash?: string | null;
          sekretessniva?: Sekretessniva;
          giltig_fran?: string | null;
          giltig_till?: string | null;
          status?: DocStatus;
          version?: number;
          ersatter_id?: string | null;
          sidantal?: number | null;
          uppladdad_av?: string | null;
          skapad?: string;
        };
        Relationships: [];
      };
      chunks: {
        Row: {
          id: number;
          document_id: string;
          sidnummer: number | null;
          ordning: number;
          text: string;
          /** pgvector serialiseras som sträng över PostgREST. */
          embedding: string | null;
          /** Genererad kolumn — skrivs aldrig. */
          tsv: string | null;
        };
        Insert: {
          id?: number;
          document_id: string;
          sidnummer?: number | null;
          ordning: number;
          text: string;
          embedding?: number[] | string | null;
        };
        Update: {
          id?: number;
          document_id?: string;
          sidnummer?: number | null;
          ordning?: number;
          text?: string;
          embedding?: number[] | string | null;
        };
        Relationships: [];
      };
      ingest_jobs: {
        Row: {
          id: string;
          document_id: string;
          status: JobStatus;
          forsok: number;
          fel: string | null;
          skapad: string;
          uppdaterad: string;
        };
        Insert: {
          id?: string;
          document_id: string;
          status?: JobStatus;
          forsok?: number;
          fel?: string | null;
          skapad?: string;
          uppdaterad?: string;
        };
        Update: {
          id?: string;
          document_id?: string;
          status?: JobStatus;
          forsok?: number;
          fel?: string | null;
          skapad?: string;
          uppdaterad?: string;
        };
        Relationships: [];
      };
      meetings: {
        Row: {
          id: string;
          organ: string;
          datum: string;
          kallelse_document_id: string | null;
          skapad: string;
        };
        Insert: {
          id?: string;
          organ: string;
          datum: string;
          kallelse_document_id?: string | null;
          skapad?: string;
        };
        Update: {
          id?: string;
          organ?: string;
          datum?: string;
          kallelse_document_id?: string | null;
          skapad?: string;
        };
        Relationships: [];
      };
      briefs: {
        Row: {
          id: string;
          meeting_id: string;
          skapad_av: string;
          innehall: Json;
          delad: boolean;
          skapad: string;
        };
        Insert: {
          id?: string;
          meeting_id: string;
          skapad_av: string;
          innehall: Json;
          delad?: boolean;
          skapad?: string;
        };
        Update: {
          id?: string;
          meeting_id?: string;
          skapad_av?: string;
          innehall?: Json;
          delad?: boolean;
          skapad?: string;
        };
        Relationships: [];
      };
      arguments: {
        Row: {
          id: string;
          amne: string;
          standpunkt: string;
          text: string;
          kallor: Json;
          status: GodkannandeStatus;
          skapad_av: string | null;
          godkand_av: string | null;
          godkand_vid: string | null;
          skapad: string;
        };
        Insert: {
          id?: string;
          amne: string;
          standpunkt: string;
          text: string;
          kallor?: Json;
          status?: GodkannandeStatus;
          skapad_av?: string | null;
          godkand_av?: string | null;
          godkand_vid?: string | null;
          skapad?: string;
        };
        Update: {
          id?: string;
          amne?: string;
          standpunkt?: string;
          text?: string;
          kallor?: Json;
          status?: GodkannandeStatus;
          skapad_av?: string | null;
          godkand_av?: string | null;
          godkand_vid?: string | null;
          skapad?: string;
        };
        Relationships: [];
      };
      some_drafts: {
        Row: {
          id: string;
          meeting_id: string | null;
          tema: string;
          plattform: string;
          text: string;
          status: GodkannandeStatus;
          skapad: string;
        };
        Insert: {
          id?: string;
          meeting_id?: string | null;
          tema: string;
          plattform: string;
          text: string;
          status?: GodkannandeStatus;
          skapad?: string;
        };
        Update: {
          id?: string;
          meeting_id?: string | null;
          tema?: string;
          plattform?: string;
          text?: string;
          status?: GodkannandeStatus;
          skapad?: string;
        };
        Relationships: [];
      };
      conversations: {
        Row: {
          id: string;
          user_id: string;
          titel: string | null;
          skapad: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          titel?: string | null;
          skapad?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          titel?: string | null;
          skapad?: string;
        };
        Relationships: [];
      };
      messages: {
        Row: {
          id: number;
          conversation_id: string;
          roll: "user" | "assistant";
          text: string;
          kallor: Json;
          skapad: string;
        };
        Insert: {
          id?: number;
          conversation_id: string;
          roll: "user" | "assistant";
          text: string;
          kallor?: Json;
          skapad?: string;
        };
        Update: {
          id?: number;
          conversation_id?: string;
          roll?: "user" | "assistant";
          text?: string;
          kallor?: Json;
          skapad?: string;
        };
        Relationships: [];
      };
      audit_log: {
        Row: {
          id: number;
          user_id: string | null;
          handelse: string;
          document_id: string | null;
          detaljer: Json | null;
          tidpunkt: string;
        };
        Insert: {
          id?: number;
          user_id?: string | null;
          handelse: string;
          document_id?: string | null;
          detaljer?: Json | null;
          tidpunkt?: string;
        };
        Update: {
          id?: number;
          user_id?: string | null;
          handelse?: string;
          document_id?: string | null;
          detaljer?: Json | null;
          tidpunkt?: string;
        };
        Relationships: [];
      };
      utbildning_framsteg: {
        Row: {
          profile_id: string;
          modul_slug: string;
          last_at: string | null;
          quiz_poang: number | null;
          klar_at: string | null;
          uppdaterad: string;
        };
        Insert: {
          profile_id: string;
          modul_slug: string;
          last_at?: string | null;
          quiz_poang?: number | null;
          klar_at?: string | null;
          uppdaterad?: string;
        };
        Update: {
          profile_id?: string;
          modul_slug?: string;
          last_at?: string | null;
          quiz_poang?: number | null;
          klar_at?: string | null;
          uppdaterad?: string;
        };
        Relationships: [];
      };
      korkort: {
        Row: {
          profile_id: string;
          klart_at: string;
        };
        Insert: {
          profile_id: string;
          klart_at?: string;
        };
        Update: {
          profile_id?: string;
          klart_at?: string;
        };
        Relationships: [];
      };
      publiceringar: {
        Row: {
          id: string;
          profile_id: string;
          typ: PubliceringTyp;
          kanal: string;
          url: string | null;
          tema_id: string | null;
          datum: string;
          skapad: string;
        };
        Insert: {
          id?: string;
          profile_id: string;
          typ: PubliceringTyp;
          kanal: string;
          url?: string | null;
          tema_id?: string | null;
          datum?: string;
          skapad?: string;
        };
        Update: {
          id?: string;
          profile_id?: string;
          typ?: PubliceringTyp;
          kanal?: string;
          url?: string | null;
          tema_id?: string | null;
          datum?: string;
          skapad?: string;
        };
        Relationships: [];
      };
    };
    Views: Record<string, never>;
    Functions: {
      current_roll: {
        Args: Record<string, never>;
        Returns: UserRole;
      };
      is_admin: {
        Args: Record<string, never>;
        Returns: boolean;
      };
      kan_redigera: {
        Args: Record<string, never>;
        Returns: boolean;
      };
      tillatna_nivaer: {
        Args: Record<string, never>;
        Returns: Sekretessniva[];
      };
      sok_chunks: {
        Args: {
          fraga: string;
          fraga_vektor: string;
          antal?: number;
          organ_filter?: string | null;
          fran_datum?: string | null;
        };
        Returns: {
          chunk_id: number;
          document_id: string;
          titel: string;
          organ: string | null;
          motesdatum: string | null;
          sidnummer: number | null;
          text: string;
          poang: number;
        }[];
      };
    };
  };
};

/** Rad-typ för en tabell i schemat public. */
export type Rad<T extends keyof Database["public"]["Tables"]> =
  Database["public"]["Tables"][T]["Row"];

/** Insert-typ för en tabell i schemat public. */
export type Ny<T extends keyof Database["public"]["Tables"]> =
  Database["public"]["Tables"][T]["Insert"];
