"use client";

import { useActionState, useEffect, useRef } from "react";

import {
  DOKUMENTTYPER,
  DOKUMENTTYP_ETIKETT,
  ORGAN,
  SEKRETESSNIVAER,
  SEKRETESS_ETIKETT,
} from "@/lib/types";

import { laddaUppDokument, type UppladdningStatus } from "./actions";

const START: UppladdningStatus = { status: "vantar" };

const faltKlass =
  "mt-1 w-full rounded-lg border border-neutral-300 px-3 py-2.5 text-base outline-none focus:border-bp-plommon focus:ring-1 focus:ring-bp-plommon";
const etikettKlass = "block text-sm font-medium text-neutral-700";

export function UppladdningFormular() {
  const [status, formAction, pending] = useActionState(
    laddaUppDokument,
    START,
  );
  const formRef = useRef<HTMLFormElement>(null);

  // Töm formuläret efter lyckad uppladdning, så att nästa dokument inte
  // laddas upp med förra dokumentets metadata kvar i fälten.
  useEffect(() => {
    if (status.status === "klar") formRef.current?.reset();
  }, [status]);

  return (
    <form ref={formRef} action={formAction} className="space-y-5">
      <div>
        <label htmlFor="fil" className={etikettKlass}>
          PDF-fil
        </label>
        <input
          id="fil"
          name="fil"
          type="file"
          accept="application/pdf,.pdf"
          required
          className={`${faltKlass} file:mr-3 file:rounded-md file:border-0 file:bg-bp-plommon file:px-3 file:py-1.5 file:text-sm file:text-white`}
        />
      </div>

      <div>
        <label htmlFor="titel" className={etikettKlass}>
          Titel
        </label>
        <input
          id="titel"
          name="titel"
          type="text"
          required
          placeholder="Kallelse kommunstyrelsen 2026-09-03"
          className={faltKlass}
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="dokumenttyp" className={etikettKlass}>
            Dokumenttyp
          </label>
          <select
            id="dokumenttyp"
            name="dokumenttyp"
            required
            defaultValue=""
            className={faltKlass}
          >
            <option value="" disabled>
              Välj…
            </option>
            {DOKUMENTTYPER.map((typ) => (
              <option key={typ} value={typ}>
                {DOKUMENTTYP_ETIKETT[typ]}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="organ" className={etikettKlass}>
            Organ
          </label>
          <select id="organ" name="organ" defaultValue="" className={faltKlass}>
            <option value="">Inget särskilt</option>
            {ORGAN.map((o) => (
              <option key={o.namn} value={o.namn} disabled={o.sparrad}>
                {o.namn}
                {o.sparrad ? " — spärrad (sekretess)" : ""}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <div>
          <label htmlFor="motesdatum" className={etikettKlass}>
            Mötesdatum
          </label>
          <input
            id="motesdatum"
            name="motesdatum"
            type="date"
            className={faltKlass}
          />
        </div>

        <div>
          <label htmlFor="giltig_fran" className={etikettKlass}>
            Giltig från
          </label>
          <input
            id="giltig_fran"
            name="giltig_fran"
            type="date"
            className={faltKlass}
          />
        </div>

        <div>
          <label htmlFor="giltig_till" className={etikettKlass}>
            Giltig till
          </label>
          <input
            id="giltig_till"
            name="giltig_till"
            type="date"
            className={faltKlass}
          />
        </div>
      </div>

      <p className="-mt-2 text-sm text-neutral-600">
        Lämna <span className="font-medium">Giltig till</span> tom för dokument
        som gäller tills vidare. Sätt datum när ett styrdokument ersätts —
        annars citeras en upphävd policy som gällande.
      </p>

      <div>
        <label htmlFor="sekretessniva" className={etikettKlass}>
          Sekretessnivå
        </label>
        <select
          id="sekretessniva"
          name="sekretessniva"
          required
          defaultValue="oppen"
          className={faltKlass}
        >
          {SEKRETESSNIVAER.map((niva) => (
            <option key={niva} value={niva}>
              {SEKRETESS_ETIKETT[niva]}
            </option>
          ))}
        </select>
        <p className="mt-1 text-sm text-neutral-600">
          Öppen: alla. Intern: ledamöter och uppåt. Strategi: gruppledare och
          admin.
        </p>
      </div>

      <div className="rounded-lg border border-amber-300 bg-amber-50 p-4">
        <label className="flex items-start gap-3 text-sm text-amber-900">
          <input
            type="checkbox"
            name="bekraftat"
            value="ja"
            required
            className="mt-0.5 size-4 shrink-0"
          />
          <span>
            Jag har kontrollerat att dokumentet{" "}
            <span className="font-semibold">
              inte innehåller sekretessbelagda uppgifter
            </span>{" "}
            eller personuppgifter i individärenden.
          </span>
        </label>
      </div>

      {status.status === "fel" ? (
        <p className="rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-900">
          {status.meddelande}
        </p>
      ) : null}

      {status.status === "klar" ? (
        <p className="rounded-lg border border-emerald-300 bg-emerald-50 p-3 text-sm text-emerald-900">
          <span className="font-medium">{status.titel}</span> är uppladdad och
          köad för bearbetning.
        </p>
      ) : null}

      <button
        type="submit"
        disabled={pending}
        className="w-full rounded-lg bg-bp-plommon px-4 py-2.5 text-base font-medium text-white transition hover:bg-bp-plommon-mork disabled:opacity-60 sm:w-auto"
      >
        {pending ? "Laddar upp…" : "Ladda upp"}
      </button>
    </form>
  );
}
