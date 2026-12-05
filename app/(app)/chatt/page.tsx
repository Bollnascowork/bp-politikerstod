import type { Metadata } from "next";

import { kravInloggad } from "@/lib/auth";

import { Chatt } from "./chatt";
import { Konversationslista } from "./konversationslista";

export const metadata: Metadata = {
  title: "Fråga dokumenten — BP Politikerstöd",
};

export default async function ChattSida() {
  await kravInloggad();

  return (
    <>
      <Chatt />
      <Konversationslista />
    </>
  );
}
