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
      className="fixed bottom-6 left-6 z-50 grid h-9 w-9 place-items-center border text-sm" style={{ borderColor: "var(--border)", borderRadius: "var(--radius-md)", background: "var(--card)", color: "var(--muted-foreground)" }}
    >
      {dark ? "☀︎" : "☾"}
    </button>
  );
}
