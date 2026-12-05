import type {
  Database,
  Rad,
  Sekretessniva,
  UserRole,
} from "@/lib/database.types";

export type {
  DocStatus,
  GodkannandeStatus,
  JobStatus,
  PubliceringTyp,
  Json,
  Sekretessniva,
  UserRole,
} from "@/lib/database.types";

export type Profil = Rad<"profiles">;
export type Dokument = Rad<"documents">;
export type IngestJobb = Rad<"ingest_jobs">;
export type Konversation = Rad<"conversations">;
export type Meddelande = Rad<"messages">;

/** En rad ur databasfunktionen sok_chunks. */
export type Sokträff =
  Database["public"]["Functions"]["sok_chunks"]["Returns"][number];

/**
 * En källa som visas som källkort under ett chattsvar. Numret motsvarar
 * hänvisningen [1], [2] … i modellens svar.
 */
export type Kalla = {
  nummer: number;
  document_id: string;
  titel: string;
  organ: string | null;
  motesdatum: string | null;
  sidnummer: number | null;
  utdrag: string;
};

/** Händelser i NDJSON-strömmen från /api/chat. */
export type ChattHandelse =
  /** Id:t för konversationen svaret sparas i. Kommer först av allt. */
  | { typ: "konversation"; id: string }
  /** Källorna, så att korten kan renderas medan svaret fortfarande skrivs. */
  | { typ: "kallor"; kallor: Kalla[]; gdprNotis: boolean }
  | { typ: "text"; text: string }
  | { typ: "fel"; meddelande: string };

export const ROLLER: readonly UserRole[] = [
  "admin",
  "gruppledare",
  "ledamot",
  "ersattare",
] as const;

export const ROLL_ETIKETT: Record<UserRole, string> = {
  admin: "Admin",
  gruppledare: "Gruppledare",
  ledamot: "Ledamot",
  ersattare: "Ersättare",
};

export const SEKRETESSNIVAER: readonly Sekretessniva[] = [
  "oppen",
  "intern",
  "strategi",
] as const;

export const SEKRETESS_ETIKETT: Record<Sekretessniva, string> = {
  oppen: "Öppen",
  intern: "Intern",
  strategi: "Strategi",
};

export const DOKUMENTTYPER = [
  "protokoll",
  "kallelse",
  "styrdokument",
  "lagtext",
  "partidokument",
  "transkript",
] as const;

export type Dokumenttyp = (typeof DOKUMENTTYPER)[number];

export const DOKUMENTTYP_ETIKETT: Record<Dokumenttyp, string> = {
  protokoll: "Protokoll",
  kallelse: "Kallelse",
  styrdokument: "Styrdokument",
  lagtext: "Lagtext",
  partidokument: "Partidokument",
  transkript: "Transkript",
};

/**
 * Nämnder och organ i Bollnäs kommun.
 *
 * `sparrad` markerar organ där ledamöter hanterar individärenden under
 * sekretess. Handlingar därifrån får inte laddas upp (kravspec 7, GDPR).
 */
export const ORGAN = [
  { namn: "Kommunfullmäktige", sparrad: false },
  { namn: "Kommunstyrelsen", sparrad: false },
  { namn: "Barn- och utbildningsnämnden", sparrad: false },
  { namn: "Socialnämnden", sparrad: true },
  { namn: "Samhällsbyggnadsnämnden", sparrad: false },
  { namn: "Kultur- och fritidsnämnden", sparrad: false },
  { namn: "Överförmyndarnämnden", sparrad: true },
  { namn: "Valnämnden", sparrad: false },
  { namn: "Bollnäspartiet", sparrad: false },
] as const;

export const SPARRADE_ORGAN: readonly string[] = ORGAN.filter(
  (o) => o.sparrad,
).map((o) => o.namn);

/** Bucket för uppladdade PDF:er. Skapas av migrationen. */
export const DOKUMENT_BUCKET = "dokument";
