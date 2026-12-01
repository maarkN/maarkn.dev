import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";

export const dynamic = "force-dynamic";

/** Back on the list, the panel closes: a slot keeps its last page until a route of its own matches. */
export default async function ListWithoutPanel() {
  const session = await auth();
  if (!session?.user) redirect("/admin/login"); // A1
  return null;
}
