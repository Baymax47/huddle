"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import JoinForm from "@/components/JoinForm";
import Room from "@/components/Room";
import { getMemberId } from "@/lib/session";

export default function HuddlePage() {
  const { id } = useParams<{ id: string }>();
  // undefined = still reading localStorage, null = not joined on this device
  const [memberId, setMember] = useState<string | null | undefined>(undefined);

  useEffect(() => {
    // localStorage only exists in the browser, so read it after hydration.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setMember(getMemberId(id));
  }, [id]);

  if (memberId === undefined) return <main className="loading">Opening huddle…</main>;
  if (!memberId) return <JoinForm huddleId={id} onJoined={setMember} />;
  return <Room huddleId={id} memberId={memberId} onLeft={() => setMember(null)} />;
}
