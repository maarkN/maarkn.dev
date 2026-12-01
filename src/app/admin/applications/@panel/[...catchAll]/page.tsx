import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";

export const dynamic = "force-dynamic";

/** The board, a new application, an edit: none of them keeps the panel open. */
export default async function ScreenWithoutPanel() {
  const session = await auth();
  if (!session?.user) redirect("/admin/login"); // A1
  return null;
}
