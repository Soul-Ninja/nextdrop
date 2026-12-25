"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { todayIn } from "@/lib/public/release";

// Cached pages carry the day they were built. When the visitor's calendar moves past it (midnight, or a tab left open),
// fetch the page again. The cached copy can stay up to 30 minutes old (the homepage's revalidate), so retry each minute for 35.
export function DayWatch({today, zone}: {today: string; zone: string}) {
  const router = useRouter();
  const tries = useRef(0);
  useEffect(() => {
    tries.current = 0;
    const check = () => {
      if (document.hidden || todayIn(zone) <= today || tries.current >= 35) return;
      tries.current += 1;
      router.refresh();
    };
    check();
    const timer = window.setInterval(check, 60_000);
    document.addEventListener("visibilitychange", check);
    return () => { window.clearInterval(timer); document.removeEventListener("visibilitychange", check); };
  }, [today, zone, router]);
  return null;
}
