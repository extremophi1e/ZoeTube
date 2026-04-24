import { redirect } from "next/navigation";

import { WatchStatsScreen } from "@/features/watch-stats/watch-stats-screen";
import { resolveAuthContext } from "@/server/auth/session";

export default async function WatchStatsPage() {
  const auth = await resolveAuthContext();

  if (auth?.childModeChildId) {
    redirect("/");
  }

  return <WatchStatsScreen />;
}
