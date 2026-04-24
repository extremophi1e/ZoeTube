import { cookies } from "next/headers";

import { AppShell } from "@/features/app/app-shell";
import { readLoadingShellHintFromCookie } from "@/lib/loading-shell-hint";

export default async function HomePage() {
  const cookieStore = await cookies();
  const initialLoadingHint = readLoadingShellHintFromCookie(
    cookieStore
      .getAll()
      .map((cookie) => `${cookie.name}=${cookie.value}`)
      .join("; ")
  );

  return <AppShell initialLoadingHint={initialLoadingHint} />;
}
