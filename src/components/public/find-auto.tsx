"use client";

import { useEffect } from "react";

// Find's chips apply as soon as they change; its Show button stays for keyboards and browsers without scripts.
export function FindAuto() {
  useEffect(() => {
    const form = document.querySelector<HTMLFormElement>(".find-form");
    const onChange = (event: Event) => { if ((event.target as HTMLElement).classList?.contains("find-auto")) form?.requestSubmit(); };
    // Empty choices ("Any …") are left out of the address so shared links stay short.
    const onSubmit = () => {
      const empty = [...(form?.elements ?? [])].filter((el): el is HTMLInputElement =>
        el instanceof HTMLInputElement && !!el.name && el.value === "" && !el.disabled);
      empty.forEach(el => { el.disabled = true; });
      setTimeout(() => empty.forEach(el => { el.disabled = false; }), 0);
    };
    form?.addEventListener("change", onChange);
    form?.addEventListener("submit", onSubmit);
    return () => { form?.removeEventListener("change", onChange); form?.removeEventListener("submit", onSubmit); };
  }, []);
  return null;
}
