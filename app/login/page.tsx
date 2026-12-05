import type { Metadata } from "next";
import Image from "next/image";
import { redirect } from "next/navigation";

import { hamtaAnvandare } from "@/lib/auth";
import { sakerNasta } from "@/lib/url";

import { LoginFormular } from "./login-formular";

export const metadata: Metadata = {
  title: "Logga in — BP Politikerstöd",
};

export default async function LoginSida({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const anvandare = await hamtaAnvandare();
  if (anvandare) redirect("/");

  const params = await searchParams;
  const nastaParam = params.nasta;
  const nasta = sakerNasta(
    Array.isArray(nastaParam) ? nastaParam[0] : nastaParam,
  );

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center px-5 py-10">
      <div className="mb-8">
        <Image
          src="/bp-logga.png"
          alt="Bollnäspartiet"
          width={192}
          height={192}
          priority
          className="mb-5 h-24 w-auto"
        />
        <h1 className="text-2xl font-semibold tracking-tight text-bp-svart">
          BP Politikerstöd
        </h1>
        <p className="mt-1 text-neutral-600">
          Bollnäspartiets interna kunskapsverktyg
        </p>
      </div>

      <LoginFormular nasta={nasta} />
    </main>
  );
}
