"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { todayIn } from "@/lib/public/release";

// Cached pages carry the day they were built. When the visitor's calendar moves past it (midnight, or a tab left open),
// fetch the page again. The first fetch can still be the old copy while the cache rebuilds, so retry a few times.
export function DayWatch({today, zone}: {today: string; zone: string}) {
  const router = useRouter();
  const tries = useRef(0);
  useEffect(() => {
    tries.current = 0;
    const check = () => {
      if (document.hidden || todayIn(zone) <= today || tries.current >= 6) return;
      tries.current += 1;
      router.refresh();
    };
    check();
    const timer = window.setInterval(check, 20_000);
    document.addEventListener("visibilitychange", check);
    return () => { window.clearInterval(timer); document.removeEventListener("visibilitychange", check); };
  }, [today, zone, router]);
  return null;
}
