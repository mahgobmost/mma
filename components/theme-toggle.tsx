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
      className="fixed bottom-5 left-5 z-50 rounded-full border border-line bg-white px-3 py-2 text-xs shadow-sm dark:bg-surface dark:text-white"
    >
      {dark ? "☀︎ نهاري" : "☾ ليلي"}
    </button>
  );
}
