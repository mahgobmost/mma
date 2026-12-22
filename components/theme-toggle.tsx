"use client";
import { useEffect, useState } from "react";

export function ThemeToggle() {
  const [dark, setDark] = useState(false);
  useEffect(() => setDark(document.documentElement.classList.contains("dark")), []);
  function toggle() {
    const next = !dark;
    setDark(next);
    document.documentElement.classList.toggle("dark", next);
    localStorage.setItem("theme", next ? "dark" : "light");
  }
  return (
    <button
      onClick={toggle}
      aria-label="تبديل الوضع الليلي"
      title={dark ? "الوضع النهاري" : "الوضع الليلي"}
      className="fixed bottom-4 left-4 z-50 grid h-9 w-9 place-items-center rounded-full border border-line bg-white/90 text-sm text-muted shadow-sm backdrop-blur transition hover:border-accent hover:text-accent dark:bg-surface/90"
    >
      {dark ? "☀︎" : "☾"}
    </button>
  );
}
