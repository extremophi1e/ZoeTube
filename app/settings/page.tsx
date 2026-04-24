import { redirect } from "next/navigation";

import { SettingsScreen } from "@/features/settings/settings-screen";
import { resolveAuthContext } from "@/server/auth/session";

export default async function SettingsPage() {
  const auth = await resolveAuthContext();

  if (auth?.childModeChildId) {
    redirect("/");
  }

  return <SettingsScreen />;
}
