"use client";

import { useCallback, useEffect, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { AuthGuard } from "@/components/AuthGuard";
import { KettleLoader } from "@/components/KettleLoader";
import { Button } from "@/components/ui/button";
import { useApp } from "@/lib/store-supabase";
import { matchesSavedStyle } from "@/lib/rpg/capsule";

const Wardrobe = dynamic(
  () => import("@/components/character/Wardrobe").then((mod) => mod.Wardrobe),
  { ssr: false, loading: () => <KettleLoader message="Loading your wardrobe…" /> }
);

function CharacterProfile() {
  const enabled = useApp(s => s.preferences?.gameModeEnabled);
  const profile = useApp(s => s.character);
  const loaded = useApp(s => s.characterLoaded);
  const load = useApp(s => s.loadCharacter);
  const update = useApp(s => s.updateCharacterCustomization);
  const [failed, setFailed] = useState(false);
  const retry = useCallback(async () => {
    setFailed(false);
    setFailed(!(await load()));
  }, [load]);

  useEffect(() => {
    if (enabled && !loaded) void retry();
  }, [enabled, loaded, retry]);

  if (!enabled) return <div className="flex flex-col items-start gap-4">
    <p>Turn on Game Mode under Display in Settings to open your wardrobe.</p>
    <Button asChild><Link href="/settings?tab=display">Display settings</Link></Button>
  </div>;
  if (!loaded || !profile) return failed ? <div className="flex flex-col items-start gap-4">
    <p>We couldn’t load your character. Check your connection and try again.</p>
    <Button onClick={retry}>Try again</Button>
    {process.env.NODE_ENV === "development" && <Link href="/character/preview">Open local preview</Link>}
  </div> : <KettleLoader message="Loading your character…"/>;
  return <Wardrobe profile={profile} save={async look => {
    const saved = await update(look);
    return !!saved && matchesSavedStyle(look, saved);
  }}/>;
}

export default function CharacterPage() {
  return <AuthGuard><CharacterProfile/></AuthGuard>;
}
