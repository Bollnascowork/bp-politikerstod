/**
 * RLS-tester (kravspec §7, kravspec-portal §8 punkt 5).
 *
 *   npm run test:rls
 *
 * Körs mot Supabase-projektet i .env.local, alltså det skarpa projektet.
 * Testerna skapar egna användare, dokument, filer, ett möte och en källa,
 * märkta enligt scripts/rensa-testdata.mjs, och tar bort dem efteråt. Blir
 * något kvar efter en avbruten körning: `node scripts/rensa-testdata.mjs`.
 *
 * Varje roll loggar in med en egen klient och anon-nyckeln, precis som en
 * webbläsare. Allt som kontrolleras här är alltså vad RLS faktiskt släpper
 * igenom, inte vad appen väljer att visa.
 */
import { randomBytes, randomUUID } from "node:crypto";

import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import type { Database, Sekretessniva, UserRole } from "../lib/database.types";
import {
  TEST_EPOST_DOMAN,
  TEST_EPOST_PREFIX,
  TEST_MAPP,
  TEST_MARKERING,
  lasEnvLocal,
  rensaTestdata,
  skapaServiceklient,
} from "../scripts/rensa-testdata.mjs";

lasEnvLocal();

type Klient = SupabaseClient<Database>;
type Testperson = "admin" | "gruppledare" | "ledamot" | "ersattare" | "avaktiverad";

const PERSONER: Record<Testperson, { roll: UserRole; aktiv: boolean }> = {
  admin: { roll: "admin", aktiv: true },
  gruppledare: { roll: "gruppledare", aktiv: true },
  ledamot: { roll: "ledamot", aktiv: true },
  ersattare: { roll: "ersattare", aktiv: true },
  // Var ledamot, har lämnat sitt uppdrag. Kan fortfarande logga in i auth.
  avaktiverad: { roll: "ledamot", aktiv: false },
};
const AKTIVA = ["admin", "gruppledare", "ledamot", "ersattare"] as const;
const NIVAER: Sekretessniva[] = ["oppen", "intern", "strategi"];

/** Ett ord som inte finns i några riktiga dokument, för fulltextsökningen. */
const SOKORD = "rlstestxyzzy";

const service = skapaServiceklient() as Klient;
const klient = {} as Record<Testperson, Klient>;
const anvandarId = {} as Record<Testperson, string>;
const dokument = {} as Record<Sekretessniva, { id: string; sokvag: string }>;
let fillosSokvag = "";
let motesId = "";
let avaktiveradKonversation = "";

function epost(person: Testperson) {
  return `${TEST_EPOST_PREFIX}${person}${TEST_EPOST_DOMAN}`;
}

function vektor(): string {
  return `[${Array(1536).fill(0.01).join(",")}]`;
}

type Svar = { data: unknown; error: { message: string } | null };

/** Kastar vid fel och returnerar datat från det lyckade fallet av svaret. */
function ok<R extends Svar>(steg: string, svar: R): NonNullable<Extract<R, { error: null }>["data"]> {
  if (svar.error) throw new Error(`${steg}: ${svar.error.message}`);
  return svar.data as NonNullable<Extract<R, { error: null }>["data"]>;
}

async function laddaUpp(sokvag: string) {
  const pdf = new TextEncoder().encode("%PDF-1.4\n% RLS-test\n");
  ok(
    `upload ${sokvag}`,
    await service.storage.from("dokument").upload(sokvag, pdf, { contentType: "application/pdf" }),
  );
}

function testdokument(): string[] {
  return Object.values(dokument).map((d) => d.id);
}

beforeAll(async () => {
  // Rester från en tidigare avbruten körning.
  await rensaTestdata(service);

  const losenord = randomBytes(24).toString("base64url");

  for (const [person, { roll, aktiv }] of Object.entries(PERSONER) as [
    Testperson,
    (typeof PERSONER)[Testperson],
  ][]) {
    const { user } = ok(
      `createUser ${person}`,
      await service.auth.admin.createUser({
        email: epost(person),
        password: losenord,
        email_confirm: true,
      }),
    );
    anvandarId[person] = user.id;

    ok(
      `profil ${person}`,
      await service.from("profiles").insert({
        id: user.id,
        namn: `${TEST_MARKERING} ${person}`,
        epost: epost(person),
        roll,
        aktiv,
      }),
    );

    const c = createClient<Database>(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      { auth: { persistSession: false, autoRefreshToken: false } },
    );
    ok(
      `inloggning ${person}`,
      await c.auth.signInWithPassword({ email: epost(person), password: losenord }),
    );
    klient[person] = c;
  }

  for (const niva of NIVAER) {
    const sokvag = `${TEST_MAPP}/${randomUUID()}.pdf`;
    await laddaUpp(sokvag);
    const rad = ok(
      `dokument ${niva}`,
      await service
        .from("documents")
        .insert({
          titel: `${TEST_MARKERING} ${niva}`,
          dokumenttyp: "partidokument",
          sekretessniva: niva,
          storage_path: sokvag,
          status: "aktiv",
        })
        .select("id")
        .single(),
    );
    dokument[niva] = { id: rad.id, sokvag };

    ok(
      `chunk ${niva}`,
      await service.from("chunks").insert({
        document_id: rad.id,
        ordning: 0,
        sidnummer: 1,
        text: `${SOKORD} testtext på nivå ${niva}`,
        embedding: vektor(),
      }),
    );
  }

  // En fil utan dokumentrad: får bara admin se.
  fillosSokvag = `${TEST_MAPP}/${randomUUID()}-fillos.pdf`;
  await laddaUpp(fillosSokvag);

  ok(
    "källa",
    await service.from("sources").insert({
      namn: TEST_MARKERING,
      listnings_url: "https://example.com/rls-test",
      parser: "rls-test",
      aktiv: false,
    }),
  );

  motesId = ok(
    "möte",
    await service
      .from("meetings")
      .insert({ organ: TEST_MARKERING, datum: "2026-12-31" })
      .select("id")
      .single(),
  ).id;

  // Konversation som den avaktiverade hade innan kontot stängdes.
  avaktiveradKonversation = ok(
    "konversation",
    await service
      .from("conversations")
      .insert({ user_id: anvandarId.avaktiverad, titel: `${TEST_MARKERING} gammal chatt` })
      .select("id")
      .single(),
  ).id;
  ok(
    "meddelande",
    await service.from("messages").insert({
      conversation_id: avaktiveradKonversation,
      roll: "assistant",
      text: "Citat ur ett strategidokument",
    }),
  );
}, 120_000);

afterAll(async () => {
  for (const c of Object.values(klient)) await c.auth.signOut().catch(() => {});
  await rensaTestdata(service);
}, 120_000);

// ---------------------------------------------------------------------------

describe("Sekretessnivåer (beslut B1)", () => {
  it.each(AKTIVA)("%s ser dokument på alla tre nivåerna", async (person) => {
    const rader = ok(
      "select",
      await klient[person].from("documents").select("sekretessniva").in("id", testdokument()),
    );
    expect(rader.map((r) => r.sekretessniva).sort()).toEqual([...NIVAER].sort());

    const nivaer = ok("rpc", await klient[person].rpc("tillatna_nivaer"));
    expect([...nivaer].sort()).toEqual([...NIVAER].sort());
  });

  it("avaktiverad ser inga dokument, chunks eller nivåer", async () => {
    const c = klient.avaktiverad;
    const ids = testdokument();
    expect(ok("documents", await c.from("documents").select("id").in("id", ids))).toHaveLength(0);
    expect(ok("chunks", await c.from("chunks").select("id").in("document_id", ids))).toHaveLength(0);
    expect(ok("rpc", await c.rpc("tillatna_nivaer"))).toEqual([]);
  });

  it("sok_chunks hittar strategitext för ersättare men inget för avaktiverad", async () => {
    const args = { fraga: SOKORD, fraga_vektor: vektor(), antal: 50 };
    const ids = testdokument();

    const ersattare = ok("ersättare", await klient.ersattare.rpc("sok_chunks", args));
    expect(ersattare.filter((r) => ids.includes(r.document_id))).toHaveLength(3);

    const avaktiverad = ok("avaktiverad", await klient.avaktiverad.rpc("sok_chunks", args));
    expect(avaktiverad).toHaveLength(0);
  });
});

describe("Fix 1: Storage kräver en synlig dokumentrad", () => {
  it.each(AKTIVA)("%s kan ladda ner strategidokumentets fil direkt", async (person) => {
    const { data, error } = await klient[person].storage
      .from("dokument")
      .download(dokument.strategi.sokvag);
    expect(error).toBeNull();
    expect(data).not.toBeNull();
  });

  it("avaktiverad kan inte ladda ner filen trots känd sökväg", async () => {
    const { data, error } = await klient.avaktiverad.storage
      .from("dokument")
      .download(dokument.strategi.sokvag);
    expect(data).toBeNull();
    expect(error).not.toBeNull();
  });

  it("ledamot kan inte ladda ner en fil som saknar dokumentrad", async () => {
    const { data, error } = await klient.ledamot.storage.from("dokument").download(fillosSokvag);
    expect(data).toBeNull();
    expect(error).not.toBeNull();
  });

  it("admin kan se en fil utan dokumentrad och ladda upp med sin egen session", async () => {
    const nedladdning = await klient.admin.storage.from("dokument").download(fillosSokvag);
    expect(nedladdning.error).toBeNull();

    // Samma väg som laddaUppDokument() i appen: uppladdning före dokumentrad.
    const pdf = new TextEncoder().encode("%PDF-1.4\n% admin\n");
    const { error } = await klient.admin.storage
      .from("dokument")
      .upload(`${TEST_MAPP}/${randomUUID()}-admin.pdf`, pdf, { contentType: "application/pdf" });
    expect(error).toBeNull();
  });

  it("ledamot kan inte ladda upp", async () => {
    const pdf = new TextEncoder().encode("%PDF-1.4\n");
    const { error } = await klient.ledamot.storage
      .from("dokument")
      .upload(`${TEST_MAPP}/${randomUUID()}-ledamot.pdf`, pdf, { contentType: "application/pdf" });
    expect(error).not.toBeNull();
  });
});

describe("Fix 2: sources och meetings kräver aktivt konto", () => {
  it.each(AKTIVA)("%s ser testkällan och testmötet", async (person) => {
    const c = klient[person];
    expect(ok("sources", await c.from("sources").select("id").eq("namn", TEST_MARKERING))).toHaveLength(1);
    expect(ok("meetings", await c.from("meetings").select("id").eq("id", motesId))).toHaveLength(1);
  });

  it("avaktiverad ser varken källor eller möten", async () => {
    const c = klient.avaktiverad;
    expect(ok("sources", await c.from("sources").select("id"))).toHaveLength(0);
    expect(ok("meetings", await c.from("meetings").select("id"))).toHaveLength(0);
  });
});

describe("Fix 3: meetings skrivs av aktiva, raderas av kan_redigera()", () => {
  it("ledamot kan skapa och ändra möten", async () => {
    const rad = ok(
      "insert",
      await klient.ledamot
        .from("meetings")
        .insert({ organ: TEST_MARKERING, datum: "2026-12-30" })
        .select("id")
        .single(),
    );
    const andrad = ok(
      "update",
      await klient.ledamot.from("meetings").update({ datum: "2026-12-29" }).eq("id", rad.id).select("id"),
    );
    expect(andrad).toHaveLength(1);
  });

  it("ledamot och ersättare kan inte radera möten", async () => {
    for (const person of ["ledamot", "ersattare"] as const) {
      const raderade = ok(
        "delete",
        await klient[person].from("meetings").delete().eq("id", motesId).select("id"),
      );
      expect(raderade).toHaveLength(0);
    }
    expect(ok("finns kvar", await service.from("meetings").select("id").eq("id", motesId))).toHaveLength(1);
  });

  it("gruppledare kan radera möten", async () => {
    const rad = ok(
      "insert",
      await service.from("meetings").insert({ organ: TEST_MARKERING, datum: "2026-12-28" }).select("id").single(),
    );
    const raderade = ok(
      "delete",
      await klient.gruppledare.from("meetings").delete().eq("id", rad.id).select("id"),
    );
    expect(raderade).toHaveLength(1);
  });

  it("avaktiverad kan inte skapa möten", async () => {
    const { error } = await klient.avaktiverad
      .from("meetings")
      .insert({ organ: TEST_MARKERING, datum: "2026-12-27" });
    expect(error).not.toBeNull();
  });
});

describe("Fix 4: profiles — användaren får bara ändra sitt namn", () => {
  it("ledamot kan ändra sitt namn", async () => {
    const rader = ok(
      "update",
      await klient.ledamot
        .from("profiles")
        .update({ namn: `${TEST_MARKERING} ledamot omdöpt` })
        .eq("id", anvandarId.ledamot)
        .select("namn"),
    );
    expect(rader).toEqual([{ namn: `${TEST_MARKERING} ledamot omdöpt` }]);
  });

  it.each([
    ["aktiv", { aktiv: false }],
    ["epost", { epost: "annan@example.com" }],
    ["roll", { roll: "admin" as const }],
    ["organ", { organ: ["Kommunstyrelsen"] }],
  ])("ledamot kan inte ändra %s", async (_falt, andring) => {
    const { error } = await klient.ledamot
      .from("profiles")
      .update(andring)
      .eq("id", anvandarId.ledamot);
    expect(error?.code).toBe("42501");

    const profil = ok(
      "kontroll",
      await service.from("profiles").select("aktiv, epost, roll, organ").eq("id", anvandarId.ledamot).single(),
    );
    expect(profil).toMatchObject({ aktiv: true, epost: epost("ledamot"), roll: "ledamot", organ: [] });
  });

  it("ledamot kan inte ändra någon annans profil", async () => {
    const rader = ok(
      "update",
      await klient.ledamot
        .from("profiles")
        .update({ namn: "kapad" })
        .eq("id", anvandarId.ersattare)
        .select("id"),
    );
    expect(rader).toHaveLength(0);
  });

  it("avaktiverad kan inte ändra ens sitt namn, men kan läsa sin profil", async () => {
    const rader = ok(
      "update",
      await klient.avaktiverad
        .from("profiles")
        .update({ namn: "försöker" })
        .eq("id", anvandarId.avaktiverad)
        .select("id"),
    );
    expect(rader).toHaveLength(0);

    // Appen behöver läsa raden för att visa "ingen behörighet".
    const egen = ok(
      "select",
      await klient.avaktiverad.from("profiles").select("aktiv").eq("id", anvandarId.avaktiverad),
    );
    expect(egen).toEqual([{ aktiv: false }]);
  });

  it("admin kan avaktivera och återaktivera en annan användare", async () => {
    const av = ok(
      "avaktivera",
      await klient.admin
        .from("profiles")
        .update({ aktiv: false })
        .eq("id", anvandarId.ersattare)
        .select("aktiv"),
    );
    expect(av).toEqual([{ aktiv: false }]);

    const pa = ok(
      "återaktivera",
      await klient.admin
        .from("profiles")
        .update({ aktiv: true })
        .eq("id", anvandarId.ersattare)
        .select("aktiv"),
    );
    expect(pa).toEqual([{ aktiv: true }]);
  });
});

describe("Avaktiverade stängs ute från konversationer och argument", () => {
  it("avaktiverad kan inte läsa sin gamla chatthistorik", async () => {
    const c = klient.avaktiverad;
    expect(ok("conversations", await c.from("conversations").select("id"))).toHaveLength(0);
    expect(
      ok("messages", await c.from("messages").select("id").eq("conversation_id", avaktiveradKonversation)),
    ).toHaveLength(0);
  });

  it("avaktiverad kan inte skapa konversationer eller argument", async () => {
    const c = klient.avaktiverad;
    const konv = await c.from("conversations").insert({ user_id: anvandarId.avaktiverad, titel: "x" });
    expect(konv.error).not.toBeNull();

    const arg = await c.from("arguments").insert({
      amne: TEST_MARKERING,
      standpunkt: "x",
      text: "x",
      skapad_av: anvandarId.avaktiverad,
    });
    expect(arg.error).not.toBeNull();
  });

  it("ledamot kan skapa och läsa sina egna konversationer och argument", async () => {
    const konv = ok(
      "conversation",
      await klient.ledamot
        .from("conversations")
        .insert({ user_id: anvandarId.ledamot, titel: TEST_MARKERING })
        .select("id")
        .single(),
    );
    ok(
      "message",
      await klient.ledamot.from("messages").insert({ conversation_id: konv.id, roll: "user", text: "hej" }),
    );
    expect(
      ok("läs", await klient.ledamot.from("messages").select("id").eq("conversation_id", konv.id)),
    ).toHaveLength(1);

    // Ingen annan ser den.
    expect(
      ok("annan", await klient.ersattare.from("conversations").select("id").eq("id", konv.id)),
    ).toHaveLength(0);

    ok(
      "argument",
      await klient.ledamot.from("arguments").insert({
        amne: TEST_MARKERING,
        standpunkt: "x",
        text: "x",
        skapad_av: anvandarId.ledamot,
      }),
    );
  });
});

describe("M8: utbildning, körkort och publiceringar", () => {
  beforeAll(async () => {
    // Framsteg och körkort skrivs bara av servern (service role).
    ok(
      "framsteg",
      await service.from("utbildning_framsteg").insert([
        { profile_id: anvandarId.ledamot, modul_slug: "vilka-vi-ar", quiz_poang: 100 },
        { profile_id: anvandarId.ersattare, modul_slug: "vilka-vi-ar", quiz_poang: 60 },
        { profile_id: anvandarId.avaktiverad, modul_slug: "vilka-vi-ar", quiz_poang: 80 },
      ]),
    );
    ok("körkort", await service.from("korkort").insert({ profile_id: anvandarId.ersattare }));
  });

  it("ledamot ser bara sina egna framsteg och körkort", async () => {
    const rader = ok("framsteg", await klient.ledamot.from("utbildning_framsteg").select("profile_id"));
    expect(rader.map((r) => r.profile_id)).toEqual([anvandarId.ledamot]);
    expect(ok("körkort", await klient.ledamot.from("korkort").select("profile_id"))).toHaveLength(0);
  });

  it.each(["gruppledare", "admin"] as const)("%s ser allas framsteg och körkort", async (person) => {
    const rader = ok(
      "framsteg",
      await klient[person].from("utbildning_framsteg").select("profile_id").eq("modul_slug", "vilka-vi-ar"),
    );
    expect(rader.map((r) => r.profile_id)).toEqual(
      expect.arrayContaining([anvandarId.ledamot, anvandarId.ersattare, anvandarId.avaktiverad]),
    );
    expect(
      ok("körkort", await klient[person].from("korkort").select("profile_id").eq("profile_id", anvandarId.ersattare)),
    ).toHaveLength(1);
  });

  it("ledamot kan inte skriva framsteg eller körkort själv", async () => {
    const c = klient.ledamot;
    const ny = await c
      .from("utbildning_framsteg")
      .insert({ profile_id: anvandarId.ledamot, modul_slug: "fusk", quiz_poang: 100 });
    expect(ny.error).not.toBeNull();

    const andrad = ok(
      "update",
      await c
        .from("utbildning_framsteg")
        .update({ klar_at: new Date().toISOString() })
        .eq("profile_id", anvandarId.ledamot)
        .select("profile_id"),
    );
    expect(andrad).toHaveLength(0);

    const korkort = await c.from("korkort").insert({ profile_id: anvandarId.ledamot });
    expect(korkort.error).not.toBeNull();
  });

  it("avaktiverad ser inte ens sina egna framsteg", async () => {
    expect(
      ok("framsteg", await klient.avaktiverad.from("utbildning_framsteg").select("profile_id")),
    ).toHaveLength(0);
  });

  it("gruppledare kan läsa andras profiler, ledamot kan inte", async () => {
    expect(
      ok("gruppledare", await klient.gruppledare.from("profiles").select("namn").eq("id", anvandarId.ledamot)),
    ).toHaveLength(1);
    expect(
      ok("ledamot", await klient.ledamot.from("profiles").select("namn").eq("id", anvandarId.ersattare)),
    ).toHaveLength(0);
  });

  it("publiceringar: egna loggas och syns, andras syns bara för gruppledare", async () => {
    const egen = ok(
      "insert",
      await klient.ledamot
        .from("publiceringar")
        .insert({ profile_id: anvandarId.ledamot, typ: "inlagg", kanal: "Facebook", url: "https://example.com/inlagg" })
        .select("id")
        .single(),
    );

    const forAnnan = await klient.ledamot
      .from("publiceringar")
      .insert({ profile_id: anvandarId.ersattare, typ: "inlagg", kanal: "Facebook" });
    expect(forAnnan.error).not.toBeNull();

    expect(ok("ersättare", await klient.ersattare.from("publiceringar").select("id").eq("id", egen.id))).toHaveLength(0);
    expect(ok("gruppledare", await klient.gruppledare.from("publiceringar").select("id").eq("id", egen.id))).toHaveLength(1);

    const avaktiverad = await klient.avaktiverad
      .from("publiceringar")
      .insert({ profile_id: anvandarId.avaktiverad, typ: "inlagg", kanal: "Facebook" });
    expect(avaktiverad.error).not.toBeNull();

    const ogiltigUrl = await klient.ledamot
      .from("publiceringar")
      .insert({ profile_id: anvandarId.ledamot, typ: "inlagg", kanal: "X", url: "javascript:alert(1)" });
    expect(ogiltigUrl.error).not.toBeNull();
  });
});
