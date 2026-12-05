"use client";

import { useActionState } from "react";

import { loggaPublicering, type PubliceringStatus } from "../actions";

const START: PubliceringStatus = { status: "vantar" };

const falt =
  "mt-1 block w-full rounded-lg border border-neutral-300 px-3 py-2.5 text-base text-bp-svart focus:border-bp-plommon focus:outline-none focus:ring-2 focus:ring-bp-mauve-ljus";
const etikett = "block text-sm font-medium text-bp-svart";

export function PubliceringFormular({ slug, redanKlar }: { slug: string; redanKlar: boolean }) {
  const [status, formAction, pending] = useActionState(loggaPublicering, START);

  if (status.status === "klar") {
    return (
      <div className="space-y-3" aria-live="polite">
        <p className="rounded-lg border border-emerald-300 bg-emerald-50 p-3 text-emerald-900">
          Publiceringen är loggad. Modulen är klar.
        </p>
        {status.nyttKorkort && (
          <p className="rounded-xl border-2 border-bp-plommon bg-bp-dis/60 p-4 font-semibold text-bp-plommon">
            Grattis! Du har klarat alla moduler och fått BP-körkortet.
          </p>
        )}
      </div>
    );
  }

  return (
    <form action={formAction} className="space-y-4">
      <input type="hidden" name="modul" value={slug} />
      {redanKlar && (
        <p className="text-sm text-neutral-600">Modulen är redan klar. Du kan logga fler publiceringar.</p>
      )}

      <div>
        <label htmlFor="typ" className={etikett}>Vad har du publicerat?</label>
        <select id="typ" name="typ" required defaultValue="" className={falt}>
          <option value="" disabled>Välj</option>
          <option value="inlagg">Inlägg i sociala medier</option>
          <option value="insandare">Insändare</option>
          <option value="debattartikel">Debattartikel</option>
          <option value="intervju">Intervju</option>
          <option value="annat">Annat</option>
        </select>
      </div>

      <div>
        <label htmlFor="kanal" className={etikett}>Var?</label>
        <input id="kanal" name="kanal" required maxLength={100} placeholder="Till exempel Facebook eller Ljusnan" className={falt} />
      </div>

      <div>
        <label htmlFor="url" className={etikett}>
          Länk <span className="font-normal text-neutral-600">(om det finns en)</span>
        </label>
        <input id="url" name="url" type="url" inputMode="url" maxLength={2000} placeholder="https://" className={falt} />
      </div>

      {status.status === "fel" && (
        <p className="rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-900" aria-live="polite">
          {status.meddelande}
        </p>
      )}

      <button
        type="submit"
        disabled={pending}
        className="rounded-lg bg-bp-plommon px-4 py-2.5 text-base font-medium text-white transition hover:bg-bp-plommon-mork disabled:opacity-60"
      >
        {pending ? "Sparar…" : "Logga publiceringen"}
      </button>
    </form>
  );
}
