// The fifteen looks that came from the theme library, kept in their own file so the six that were
// here first stay readable above them. Each one is a full `StoreTheme`: its own palette, its own type
// scale and its own opening screen — not a copy of another look with a different accent.
import type { StoreTheme } from "./themes";

export const NEW_THEMES: Record<string, StoreTheme> = {
  "linen-clean": {
  "id": "linen-clean",
  "name": "Linen",
  "note": "نظيف فاتح: ورق أبيض، هدوء، أخضر واحد غامق للأزرار والأسعار.",
  "ink": "#14171a",
  "muted": "#5b6167",
  "line": "#e4e7ea",
  "paper": "#fdfdfb",
  "card": "#fefefc",
  "soft": "#f6f7f8",
  "accent": "#0f6b4f",
  "accentInk": "#ffffff",
  "radius": 8,
  "gutter": 24,
  "maxWidth": 1320,
  "font": "\"Bricolage Grotesque\", \"IBM Plex Sans Arabic\", system-ui, -apple-system, sans-serif",
  "fontDisplay": "\"Bricolage Grotesque\", \"IBM Plex Sans Arabic\", system-ui, -apple-system, sans-serif",
  "h1": {
    "size": 64,
    "line": 1.02,
    "weight": 700,
    "letter": "-0.03em"
  },
  "h2": {
    "size": 36,
    "line": 1.12,
    "weight": 700,
    "letter": "-0.02em"
  },
  "h3": {
    "size": 26,
    "line": 1.2,
    "weight": 700,
    "letter": "-0.01em",
    "transform": "none"
  },
  "h4": {
    "size": 21,
    "line": 1.28,
    "weight": 600,
    "letter": "-0.01em",
    "transform": "none"
  },
  "h5": {
    "size": 17,
    "line": 1.35,
    "weight": 600,
    "letter": "0",
    "transform": "none"
  },
  "h6": {
    "size": 14,
    "line": 1.4,
    "weight": 700,
    "letter": "0.06em",
    "transform": "uppercase"
  },
  "label": {
    "size": 11,
    "weight": 700,
    "letter": "1.6px",
    "transform": "uppercase"
  },
  "body": {
    "size": 16,
    "line": 1.7
  },
  "header": "thin",
  "hero": "split",
  "button": {
    "radius": 10,
    "weight": 700,
    "transform": "none"
  },
  "grid": {
    "ratio": "4 / 5",
    "min": 260
  },
  "mode": "light",
  "space": {
    "xs": 4,
    "sm": 8,
    "md": 16,
    "lg": 24,
    "xl": 40,
    "section": 80
  },
  "shadow": {
    "card": "0 1px 2px rgba(16,24,40,.05)",
    "hover": "0 8px 20px rgba(16,24,40,.08)",
    "header": "0 1px 0 rgba(16,24,40,.05)"
  },
  "footer": {
    "style": "columns",
    "tone": "soft"
  },
  "responsive": {
    "h1Mobile": 64
  }
} as unknown as StoreTheme,
  "signal-bold": {
  "id": "signal-bold",
  "name": "Signal",
  "note": "جريء عالي التباين: أسود على أبيض، عنوان ضخم، زرار أحمر بلا استدارة.",
  "ink": "#0a0a0a",
  "muted": "#52525b",
  "line": "#d9d9de",
  "paper": "#fdfdfb",
  "card": "#fefefc",
  "soft": "#f2f2f3",
  "accent": "#c81e1e",
  "accentInk": "#ffffff",
  "radius": 0,
  "gutter": 20,
  "maxWidth": 1440,
  "font": "\"Bricolage Grotesque\", \"IBM Plex Sans Arabic\", system-ui, -apple-system, sans-serif",
  "fontDisplay": "\"Bricolage Grotesque\", \"IBM Plex Sans Arabic\", system-ui, -apple-system, sans-serif",
  "h1": {
    "size": 84,
    "line": 0.94,
    "weight": 800,
    "letter": "-0.045em"
  },
  "h2": {
    "size": 44,
    "line": 1.05,
    "weight": 800,
    "letter": "-0.03em"
  },
  "h3": {
    "size": 30,
    "line": 1.15,
    "weight": 800,
    "letter": "-0.02em",
    "transform": "none"
  },
  "h4": {
    "size": 21,
    "line": 1.28,
    "weight": 600,
    "letter": "-0.01em",
    "transform": "none"
  },
  "h5": {
    "size": 17,
    "line": 1.35,
    "weight": 600,
    "letter": "0",
    "transform": "none"
  },
  "h6": {
    "size": 14,
    "line": 1.4,
    "weight": 700,
    "letter": "0.06em",
    "transform": "uppercase"
  },
  "label": {
    "size": 11,
    "weight": 800,
    "letter": "1.8px",
    "transform": "uppercase"
  },
  "body": {
    "size": 16,
    "line": 1.65
  },
  "header": "band",
  "hero": "band",
  "button": {
    "radius": 0,
    "weight": 800,
    "transform": "uppercase"
  },
  "grid": {
    "ratio": "1 / 1",
    "min": 240
  },
  "mode": "light",
  "space": {
    "xs": 4,
    "sm": 8,
    "md": 14,
    "lg": 22,
    "xl": 36,
    "section": 64
  },
  "shadow": {
    "card": "0 0 0 1px #e5e5e8",
    "hover": "0 0 0 2px #0a0a0a",
    "header": "0 0 0 1px #0a0a0a"
  },
  "footer": {
    "style": "minimal",
    "tone": "ink"
  },
  "responsive": {
    "h1Mobile": 64
  }
} as unknown as StoreTheme,
  "cod-direct": {
  "id": "cod-direct",
  "name": "Direct",
  "note": "COD مباشر: دافي وعالي التحويل، زرار كبير مدوّر، سعر وسعر قبل الخصم واضحين.",
  "ink": "#1a1410",
  "muted": "#5c534b",
  "line": "#f0e4d6",
  "paper": "#fffdf8",
  "card": "#fefefc",
  "soft": "#fff3e6",
  "accent": "#b4340c",
  "accentInk": "#ffffff",
  "radius": 12,
  "gutter": 20,
  "maxWidth": 1240,
  "font": "\"Bricolage Grotesque\", \"IBM Plex Sans Arabic\", system-ui, -apple-system, sans-serif",
  "fontDisplay": "\"Bricolage Grotesque\", \"IBM Plex Sans Arabic\", system-ui, -apple-system, sans-serif",
  "h1": {
    "size": 68,
    "line": 0.98,
    "weight": 800,
    "letter": "-0.035em"
  },
  "h2": {
    "size": 38,
    "line": 1.08,
    "weight": 800,
    "letter": "-0.02em"
  },
  "h3": {
    "size": 27,
    "line": 1.18,
    "weight": 700,
    "letter": "-0.01em",
    "transform": "none"
  },
  "h4": {
    "size": 21,
    "line": 1.28,
    "weight": 600,
    "letter": "-0.01em",
    "transform": "none"
  },
  "h5": {
    "size": 17,
    "line": 1.35,
    "weight": 600,
    "letter": "0",
    "transform": "none"
  },
  "h6": {
    "size": 14,
    "line": 1.4,
    "weight": 700,
    "letter": "0.06em",
    "transform": "uppercase"
  },
  "label": {
    "size": 11,
    "weight": 800,
    "letter": "1.2px",
    "transform": "none"
  },
  "body": {
    "size": 17,
    "line": 1.7
  },
  "header": "thin",
  "hero": "band",
  "button": {
    "radius": 999,
    "weight": 800,
    "transform": "none"
  },
  "grid": {
    "ratio": "1 / 1",
    "min": 240
  },
  "mode": "light",
  "space": {
    "xs": 4,
    "sm": 10,
    "md": 18,
    "lg": 26,
    "xl": 44,
    "section": 68
  },
  "shadow": {
    "card": "0 2px 6px rgba(120,60,20,.08)",
    "hover": "0 12px 26px rgba(120,60,20,.14)",
    "header": "0 1px 0 rgba(120,60,20,.08)"
  },
  "footer": {
    "style": "columns",
    "tone": "soft"
  },
  "responsive": {
    "h1Mobile": 64
  }
} as unknown as StoreTheme,
  "gulf-noor": {
  "id": "gulf-noor",
  "name": "Noor",
  "note": "خليجي فاخر: ورق كريمي، أخضر زمردي، خطوط ذهبية رفيعة، عنوان في النص.",
  "ink": "#1d2a24",
  "muted": "#5b6b62",
  "line": "#e6d9c3",
  "paper": "#fbf7ef",
  "card": "#fefefc",
  "soft": "#f5ecdd",
  "accent": "#0e5c46",
  "accentInk": "#ffffff",
  "radius": 4,
  "gutter": 28,
  "maxWidth": 1360,
  "font": "\"Alexandria\", \"IBM Plex Sans Arabic\", system-ui, -apple-system, sans-serif",
  "fontDisplay": "\"Alexandria\", \"IBM Plex Sans Arabic\", system-ui, -apple-system, sans-serif",
  "h1": {
    "size": 72,
    "line": 1.02,
    "weight": 600,
    "letter": "-0.02em"
  },
  "h2": {
    "size": 38,
    "line": 1.14,
    "weight": 600,
    "letter": "-0.01em"
  },
  "h3": {
    "size": 26,
    "line": 1.24,
    "weight": 600,
    "letter": "0",
    "transform": "none"
  },
  "h4": {
    "size": 20,
    "line": 1.3,
    "weight": 600,
    "letter": "0",
    "transform": "none"
  },
  "h5": {
    "size": 17,
    "line": 1.35,
    "weight": 600,
    "letter": "0",
    "transform": "none"
  },
  "h6": {
    "size": 14,
    "line": 1.4,
    "weight": 700,
    "letter": "0.06em",
    "transform": "uppercase"
  },
  "label": {
    "size": 10,
    "weight": 700,
    "letter": "2.2px",
    "transform": "uppercase"
  },
  "body": {
    "size": 16,
    "line": 1.8
  },
  "header": "centered",
  "hero": "mosaic",
  "button": {
    "radius": 2,
    "weight": 700,
    "transform": "uppercase"
  },
  "grid": {
    "ratio": "4 / 5",
    "min": 280
  },
  "mode": "light",
  "space": {
    "xs": 6,
    "sm": 12,
    "md": 20,
    "lg": 32,
    "xl": 52,
    "section": 88
  },
  "shadow": {
    "card": "0 1px 0 #e6d9c3",
    "hover": "0 14px 30px rgba(29,42,36,.10)",
    "header": "0 1px 0 #e6d9c3"
  },
  "footer": {
    "style": "columns",
    "tone": "soft"
  },
  "responsive": {
    "h1Mobile": 64
  }
} as unknown as StoreTheme,
  "bloom-soft": {
  "id": "bloom-soft",
  "name": "Bloom",
  "note": "نسائي ناعم: وردي باهت، خط سيرِف للعناوين، زوايا مدوّرة وكروت خفيفة.",
  "ink": "#2a1f24",
  "muted": "#6b5560",
  "line": "#f4dbe3",
  "paper": "#fffafb",
  "card": "#fefefc",
  "soft": "#fdeef2",
  "accent": "#a81e56",
  "accentInk": "#ffffff",
  "radius": 18,
  "gutter": 24,
  "maxWidth": 1240,
  "font": "\"IBM Plex Sans Arabic\", system-ui, -apple-system, sans-serif",
  "fontDisplay": "\"Playfair Display\", \"Alexandria\", serif",
  "h1": {
    "size": 60,
    "line": 1.06,
    "weight": 400,
    "letter": "-0.01em"
  },
  "h2": {
    "size": 34,
    "line": 1.18,
    "weight": 400,
    "letter": "0"
  },
  "h3": {
    "size": 24,
    "line": 1.26,
    "weight": 500,
    "letter": "0",
    "transform": "none"
  },
  "h4": {
    "size": 19,
    "line": 1.32,
    "weight": 500,
    "letter": "0",
    "transform": "none"
  },
  "h5": {
    "size": 16,
    "line": 1.4,
    "weight": 600,
    "letter": "0",
    "transform": "none"
  },
  "h6": {
    "size": 13,
    "line": 1.45,
    "weight": 700,
    "letter": "0.08em",
    "transform": "uppercase"
  },
  "label": {
    "size": 11,
    "weight": 600,
    "letter": "1.8px",
    "transform": "uppercase"
  },
  "body": {
    "size": 16,
    "line": 1.8
  },
  "header": "centered",
  "hero": "split",
  "button": {
    "radius": 999,
    "weight": 600,
    "transform": "none"
  },
  "grid": {
    "ratio": "3 / 4",
    "min": 240
  },
  "mode": "light",
  "space": {
    "xs": 4,
    "sm": 10,
    "md": 18,
    "lg": 28,
    "xl": 46,
    "section": 80
  },
  "shadow": {
    "card": "0 2px 10px rgba(168,30,86,.06)",
    "hover": "0 12px 28px rgba(168,30,86,.12)",
    "header": "0 1px 0 #f4dbe3"
  },
  "footer": {
    "style": "columns",
    "tone": "soft"
  },
  "responsive": {
    "h1Mobile": 60
  }
} as unknown as StoreTheme,
  "circuit-tech": {
  "id": "circuit-tech",
  "name": "Circuit",
  "note": "تقني: رمادي بارد، Inter، خطوط رفيعة، شبكة كروت مربعة وأرقام واضحة.",
  "ink": "#0f1a24",
  "muted": "#4f6172",
  "line": "#dbe4ec",
  "paper": "#f7f9fb",
  "card": "#fefefc",
  "soft": "#eef3f7",
  "accent": "#0e7490",
  "accentInk": "#ffffff",
  "radius": 6,
  "gutter": 20,
  "maxWidth": 1440,
  "font": "\"Inter\", \"IBM Plex Sans Arabic\", system-ui, -apple-system, sans-serif",
  "fontDisplay": "\"Inter\", \"IBM Plex Sans Arabic\", system-ui, -apple-system, sans-serif",
  "h1": {
    "size": 62,
    "line": 1.0,
    "weight": 700,
    "letter": "-0.03em"
  },
  "h2": {
    "size": 34,
    "line": 1.1,
    "weight": 700,
    "letter": "-0.02em"
  },
  "h3": {
    "size": 24,
    "line": 1.2,
    "weight": 600,
    "letter": "-0.01em",
    "transform": "none"
  },
  "h4": {
    "size": 19,
    "line": 1.28,
    "weight": 600,
    "letter": "0",
    "transform": "none"
  },
  "h5": {
    "size": 16,
    "line": 1.35,
    "weight": 600,
    "letter": "0",
    "transform": "none"
  },
  "h6": {
    "size": 13,
    "line": 1.4,
    "weight": 600,
    "letter": "0.04em",
    "transform": "uppercase"
  },
  "label": {
    "size": 11,
    "weight": 600,
    "letter": "1.4px",
    "transform": "uppercase"
  },
  "body": {
    "size": 15,
    "line": 1.65
  },
  "header": "thin",
  "hero": "reverse",
  "button": {
    "radius": 6,
    "weight": 600,
    "transform": "none"
  },
  "grid": {
    "ratio": "1 / 1",
    "min": 220
  },
  "mode": "light",
  "space": {
    "xs": 4,
    "sm": 8,
    "md": 14,
    "lg": 22,
    "xl": 36,
    "section": 64
  },
  "shadow": {
    "card": "0 1px 2px rgba(15,26,36,.06)",
    "hover": "0 6px 16px rgba(15,26,36,.10)",
    "header": "0 1px 0 #dbe4ec"
  },
  "footer": {
    "style": "columns",
    "tone": "soft"
  },
  "responsive": {
    "h1Mobile": 62
  }
} as unknown as StoreTheme,
  "folio-editorial": {
  "id": "folio-editorial",
  "name": "Folio",
  "note": "محرّر: ورق عاجي، سيرِف كبير، حواف حادة، مساحات واسعة وقراءة مريحة.",
  "ink": "#16140f",
  "muted": "#5a5548",
  "line": "#e2ded3",
  "paper": "#fdfcf9",
  "card": "#fefefc",
  "soft": "#f3f1ec",
  "accent": "#8a1c1c",
  "accentInk": "#ffffff",
  "radius": 0,
  "gutter": 32,
  "maxWidth": 1180,
  "font": "\"IBM Plex Sans Arabic\", system-ui, -apple-system, sans-serif",
  "fontDisplay": "\"Playfair Display\", \"Alexandria\", serif",
  "h1": {
    "size": 78,
    "line": 0.98,
    "weight": 400,
    "letter": "-0.03em"
  },
  "h2": {
    "size": 34,
    "line": 1.15,
    "weight": 400,
    "letter": "-0.01em"
  },
  "h3": {
    "size": 25,
    "line": 1.24,
    "weight": 400,
    "letter": "0",
    "transform": "none"
  },
  "h4": {
    "size": 20,
    "line": 1.3,
    "weight": 600,
    "letter": "0",
    "transform": "none"
  },
  "h5": {
    "size": 17,
    "line": 1.38,
    "weight": 600,
    "letter": "0",
    "transform": "none"
  },
  "h6": {
    "size": 13,
    "line": 1.45,
    "weight": 700,
    "letter": "0.12em",
    "transform": "uppercase"
  },
  "label": {
    "size": 10,
    "weight": 700,
    "letter": "2.4px",
    "transform": "uppercase"
  },
  "body": {
    "size": 17,
    "line": 1.75
  },
  "header": "centered",
  "hero": "reverse",
  "button": {
    "radius": 0,
    "weight": 600,
    "transform": "uppercase"
  },
  "grid": {
    "ratio": "4 / 5",
    "min": 300
  },
  "mode": "light",
  "space": {
    "xs": 4,
    "sm": 10,
    "md": 18,
    "lg": 30,
    "xl": 50,
    "section": 96
  },
  "shadow": {
    "card": "none",
    "hover": "0 10px 26px rgba(22,20,15,.10)",
    "header": "0 1px 0 #e2ded3"
  },
  "footer": {
    "style": "statement",
    "tone": "paper"
  },
  "responsive": {
    "h1Mobile": 64
  }
} as unknown as StoreTheme,
  "clinic-clear": {
  "id": "clinic-clear",
  "name": "Clinic",
  "note": "طبي: أبيض وأزرق مخضر، زوايا ناعمة، ثقة وهدوء ومن غير زخرفة.",
  "ink": "#0d2226",
  "muted": "#4d6a70",
  "line": "#d6e7e9",
  "paper": "#f7fbfc",
  "card": "#fefefc",
  "soft": "#eaf5f6",
  "accent": "#0a6b74",
  "accentInk": "#ffffff",
  "radius": 14,
  "gutter": 24,
  "maxWidth": 1240,
  "font": "\"Bricolage Grotesque\", \"IBM Plex Sans Arabic\", system-ui, -apple-system, sans-serif",
  "fontDisplay": "\"Bricolage Grotesque\", \"IBM Plex Sans Arabic\", system-ui, -apple-system, sans-serif",
  "h1": {
    "size": 58,
    "line": 1.06,
    "weight": 700,
    "letter": "-0.025em"
  },
  "h2": {
    "size": 32,
    "line": 1.14,
    "weight": 700,
    "letter": "-0.015em"
  },
  "h3": {
    "size": 23,
    "line": 1.24,
    "weight": 600,
    "letter": "0",
    "transform": "none"
  },
  "h4": {
    "size": 19,
    "line": 1.3,
    "weight": 600,
    "letter": "0",
    "transform": "none"
  },
  "h5": {
    "size": 16,
    "line": 1.38,
    "weight": 600,
    "letter": "0",
    "transform": "none"
  },
  "h6": {
    "size": 13,
    "line": 1.42,
    "weight": 700,
    "letter": "0.04em",
    "transform": "none"
  },
  "label": {
    "size": 12,
    "weight": 600,
    "letter": "0.6px",
    "transform": "none"
  },
  "body": {
    "size": 16,
    "line": 1.75
  },
  "header": "thin",
  "hero": "split",
  "button": {
    "radius": 12,
    "weight": 700,
    "transform": "none"
  },
  "grid": {
    "ratio": "4 / 5",
    "min": 240
  },
  "mode": "light",
  "space": {
    "xs": 4,
    "sm": 10,
    "md": 18,
    "lg": 28,
    "xl": 44,
    "section": 76
  },
  "shadow": {
    "card": "0 2px 8px rgba(13,34,38,.06)",
    "hover": "0 10px 24px rgba(13,34,38,.10)",
    "header": "0 1px 0 #d6e7e9"
  },
  "footer": {
    "style": "columns",
    "tone": "soft"
  },
  "responsive": {
    "h1Mobile": 58
  }
} as unknown as StoreTheme,
  "playroom": {
  "id": "playroom",
  "name": "Playroom",
  "note": "أطفال: كريمي دافي، برتقالي غامق، استدارة كبيرة وخط عريض وودود.",
  "ink": "#241c0a",
  "muted": "#63543a",
  "line": "#f2e3bd",
  "paper": "#fffdf5",
  "card": "#fefefc",
  "soft": "#fff4d6",
  "accent": "#a83a0a",
  "accentInk": "#ffffff",
  "radius": 24,
  "gutter": 20,
  "maxWidth": 1280,
  "font": "\"Bricolage Grotesque\", \"IBM Plex Sans Arabic\", system-ui, -apple-system, sans-serif",
  "fontDisplay": "\"Bricolage Grotesque\", \"IBM Plex Sans Arabic\", system-ui, -apple-system, sans-serif",
  "h1": {
    "size": 66,
    "line": 1.0,
    "weight": 800,
    "letter": "-0.02em"
  },
  "h2": {
    "size": 36,
    "line": 1.1,
    "weight": 800,
    "letter": "-0.01em"
  },
  "h3": {
    "size": 26,
    "line": 1.2,
    "weight": 800,
    "letter": "0",
    "transform": "none"
  },
  "h4": {
    "size": 21,
    "line": 1.28,
    "weight": 700,
    "letter": "0",
    "transform": "none"
  },
  "h5": {
    "size": 18,
    "line": 1.35,
    "weight": 700,
    "letter": "0",
    "transform": "none"
  },
  "h6": {
    "size": 14,
    "line": 1.4,
    "weight": 800,
    "letter": "0.02em",
    "transform": "none"
  },
  "label": {
    "size": 12,
    "weight": 800,
    "letter": "0.4px",
    "transform": "none"
  },
  "body": {
    "size": 17,
    "line": 1.75
  },
  "header": "centered",
  "hero": "mosaic",
  "button": {
    "radius": 999,
    "weight": 800,
    "transform": "none"
  },
  "grid": {
    "ratio": "1 / 1",
    "min": 200
  },
  "mode": "light",
  "space": {
    "xs": 6,
    "sm": 12,
    "md": 20,
    "lg": 30,
    "xl": 48,
    "section": 80
  },
  "shadow": {
    "card": "0 4px 0 #f2e3bd",
    "hover": "0 8px 0 #f2e3bd",
    "header": "0 2px 0 #f2e3bd"
  },
  "footer": {
    "style": "columns",
    "tone": "soft"
  },
  "responsive": {
    "h1Mobile": 64
  }
} as unknown as StoreTheme,
  "stadium-sport": {
  "id": "stadium-sport",
  "name": "Stadium",
  "note": "رياضي: فحمي داكن، ليموني عالي الطاقة، عنوان ضخم وأحرف كابيتال.",
  "ink": "#f5f7fa",
  "muted": "#a3adba",
  "line": "#2a303a",
  "paper": "#0f1115",
  "card": "#171a20",
  "soft": "#1e222a",
  "accent": "#c6f24e",
  "accentInk": "#0f1115",
  "radius": 2,
  "gutter": 20,
  "maxWidth": 1440,
  "font": "\"Inter\", \"IBM Plex Sans Arabic\", system-ui, -apple-system, sans-serif",
  "fontDisplay": "\"Bricolage Grotesque\", \"IBM Plex Sans Arabic\", system-ui, -apple-system, sans-serif",
  "h1": {
    "size": 88,
    "line": 0.92,
    "weight": 800,
    "letter": "-0.045em"
  },
  "h2": {
    "size": 42,
    "line": 1.02,
    "weight": 800,
    "letter": "-0.03em"
  },
  "h3": {
    "size": 28,
    "line": 1.14,
    "weight": 800,
    "letter": "-0.02em",
    "transform": "uppercase"
  },
  "h4": {
    "size": 22,
    "line": 1.22,
    "weight": 700,
    "letter": "0",
    "transform": "uppercase"
  },
  "h5": {
    "size": 18,
    "line": 1.3,
    "weight": 700,
    "letter": "0.02em",
    "transform": "uppercase"
  },
  "h6": {
    "size": 14,
    "line": 1.38,
    "weight": 700,
    "letter": "0.1em",
    "transform": "uppercase"
  },
  "label": {
    "size": 11,
    "weight": 800,
    "letter": "2px",
    "transform": "uppercase"
  },
  "body": {
    "size": 16,
    "line": 1.6
  },
  "header": "band",
  "hero": "band",
  "button": {
    "radius": 2,
    "weight": 800,
    "transform": "uppercase"
  },
  "grid": {
    "ratio": "3 / 4",
    "min": 240
  },
  "mode": "dark",
  "space": {
    "xs": 4,
    "sm": 8,
    "md": 16,
    "lg": 26,
    "xl": 44,
    "section": 72
  },
  "shadow": {
    "card": "0 0 0 1px #2a303a",
    "hover": "0 0 0 1px #c6f24e",
    "header": "0 1px 0 #2a303a"
  },
  "footer": {
    "style": "minimal",
    "tone": "ink"
  },
  "responsive": {
    "h1Mobile": 64
  }
} as unknown as StoreTheme,
  "hilal-season": {
  "id": "hilal-season",
  "name": "Hilal",
  "note": "رمضان ومواسم: ليل كحلي داكن، ذهبي هادي، سيرِف للعناوين وإحساس فوانيس.",
  "ink": "#f3eee2",
  "muted": "#a9b6c4",
  "line": "#24384c",
  "paper": "#0b1420",
  "card": "#12202f",
  "soft": "#17293a",
  "accent": "#e8c07a",
  "accentInk": "#0b1420",
  "radius": 6,
  "gutter": 28,
  "maxWidth": 1300,
  "font": "\"IBM Plex Sans Arabic\", system-ui, -apple-system, sans-serif",
  "fontDisplay": "\"Playfair Display\", \"Alexandria\", serif",
  "h1": {
    "size": 72,
    "line": 1.0,
    "weight": 400,
    "letter": "-0.01em"
  },
  "h2": {
    "size": 36,
    "line": 1.14,
    "weight": 400,
    "letter": "0"
  },
  "h3": {
    "size": 26,
    "line": 1.24,
    "weight": 500,
    "letter": "0",
    "transform": "none"
  },
  "h4": {
    "size": 21,
    "line": 1.3,
    "weight": 500,
    "letter": "0",
    "transform": "none"
  },
  "h5": {
    "size": 18,
    "line": 1.38,
    "weight": 600,
    "letter": "0",
    "transform": "none"
  },
  "h6": {
    "size": 14,
    "line": 1.45,
    "weight": 700,
    "letter": "0.1em",
    "transform": "uppercase"
  },
  "label": {
    "size": 10,
    "weight": 700,
    "letter": "2.6px",
    "transform": "uppercase"
  },
  "body": {
    "size": 16,
    "line": 1.8
  },
  "header": "centered",
  "hero": "mosaic",
  "button": {
    "radius": 999,
    "weight": 600,
    "transform": "none"
  },
  "grid": {
    "ratio": "4 / 5",
    "min": 260
  },
  "mode": "dark",
  "space": {
    "xs": 6,
    "sm": 12,
    "md": 20,
    "lg": 32,
    "xl": 52,
    "section": 88
  },
  "shadow": {
    "card": "0 0 0 1px #24384c",
    "hover": "0 12px 30px rgba(0,0,0,.45)",
    "header": "0 1px 0 #24384c"
  },
  "footer": {
    "style": "columns",
    "tone": "soft"
  },
  "responsive": {
    "h1Mobile": 64
  }
} as unknown as StoreTheme,
  "ledger-b2b": {
  "id": "ledger-b2b",
  "name": "Ledger",
  "note": "B2B هادي: أزرق رمادي، كروت صغيرة، بلا مبالغة — للمشتري اللي بيقارن.",
  "ink": "#1b2430",
  "muted": "#5a6675",
  "line": "#dde3e9",
  "paper": "#f6f7f9",
  "card": "#fefefc",
  "soft": "#eef1f4",
  "accent": "#1f4b8f",
  "accentInk": "#ffffff",
  "radius": 6,
  "gutter": 24,
  "maxWidth": 1200,
  "font": "\"Inter\", \"IBM Plex Sans Arabic\", system-ui, -apple-system, sans-serif",
  "fontDisplay": "\"Inter\", \"IBM Plex Sans Arabic\", system-ui, -apple-system, sans-serif",
  "h1": {
    "size": 52,
    "line": 1.06,
    "weight": 700,
    "letter": "-0.02em"
  },
  "h2": {
    "size": 30,
    "line": 1.16,
    "weight": 700,
    "letter": "-0.01em"
  },
  "h3": {
    "size": 22,
    "line": 1.26,
    "weight": 600,
    "letter": "0",
    "transform": "none"
  },
  "h4": {
    "size": 18,
    "line": 1.32,
    "weight": 600,
    "letter": "0",
    "transform": "none"
  },
  "h5": {
    "size": 16,
    "line": 1.38,
    "weight": 600,
    "letter": "0",
    "transform": "none"
  },
  "h6": {
    "size": 13,
    "line": 1.42,
    "weight": 600,
    "letter": "0.06em",
    "transform": "uppercase"
  },
  "label": {
    "size": 11,
    "weight": 600,
    "letter": "1.2px",
    "transform": "uppercase"
  },
  "body": {
    "size": 15,
    "line": 1.65
  },
  "header": "thin",
  "hero": "reverse",
  "button": {
    "radius": 6,
    "weight": 600,
    "transform": "none"
  },
  "grid": {
    "ratio": "4 / 3",
    "min": 200
  },
  "mode": "light",
  "space": {
    "xs": 4,
    "sm": 8,
    "md": 14,
    "lg": 22,
    "xl": 34,
    "section": 60
  },
  "shadow": {
    "card": "0 1px 2px rgba(27,36,48,.05)",
    "hover": "0 4px 12px rgba(27,36,48,.08)",
    "header": "0 1px 0 #dde3e9"
  },
  "footer": {
    "style": "columns",
    "tone": "soft"
  },
  "responsive": {
    "h1Mobile": 52
  }
} as unknown as StoreTheme,
  "reel-social": {
  "id": "reel-social",
  "name": "Reel",
  "note": "UGC وسوشيال: أبيض دافي، بنفسجي، كروت مدوّرة — للمحتوى والفيديو والشهادات.",
  "ink": "#191512",
  "muted": "#5f574e",
  "line": "#e6e0d6",
  "paper": "#fdfdfb",
  "card": "#faf9f7",
  "soft": "#f3f0ea",
  "accent": "#7b2d8e",
  "accentInk": "#ffffff",
  "radius": 16,
  "gutter": 20,
  "maxWidth": 1320,
  "font": "\"Bricolage Grotesque\", \"IBM Plex Sans Arabic\", system-ui, -apple-system, sans-serif",
  "fontDisplay": "\"Bricolage Grotesque\", \"IBM Plex Sans Arabic\", system-ui, -apple-system, sans-serif",
  "h1": {
    "size": 60,
    "line": 1.04,
    "weight": 700,
    "letter": "-0.025em"
  },
  "h2": {
    "size": 34,
    "line": 1.14,
    "weight": 700,
    "letter": "-0.015em"
  },
  "h3": {
    "size": 24,
    "line": 1.24,
    "weight": 700,
    "letter": "0",
    "transform": "none"
  },
  "h4": {
    "size": 20,
    "line": 1.3,
    "weight": 600,
    "letter": "0",
    "transform": "none"
  },
  "h5": {
    "size": 17,
    "line": 1.36,
    "weight": 600,
    "letter": "0",
    "transform": "none"
  },
  "h6": {
    "size": 13,
    "line": 1.42,
    "weight": 700,
    "letter": "0.04em",
    "transform": "uppercase"
  },
  "label": {
    "size": 11,
    "weight": 700,
    "letter": "1px",
    "transform": "uppercase"
  },
  "body": {
    "size": 16,
    "line": 1.7
  },
  "header": "thin",
  "hero": "mosaic",
  "button": {
    "radius": 999,
    "weight": 700,
    "transform": "none"
  },
  "grid": {
    "ratio": "1 / 1",
    "min": 230
  },
  "mode": "light",
  "space": {
    "xs": 4,
    "sm": 10,
    "md": 16,
    "lg": 26,
    "xl": 42,
    "section": 72
  },
  "shadow": {
    "card": "0 2px 8px rgba(25,21,18,.06)",
    "hover": "0 10px 26px rgba(25,21,18,.12)",
    "header": "0 1px 0 #e6e0d6"
  },
  "footer": {
    "style": "columns",
    "tone": "soft"
  },
  "responsive": {
    "h1Mobile": 60
  }
} as unknown as StoreTheme,
  "flash-sale": {
  "id": "flash-sale",
  "name": "Flash",
  "note": "عرض وفلاش: أحمر غامق على أبيض دافي، شريط أسود، أرقام كبيرة ووقت محدود.",
  "ink": "#1c0f0e",
  "muted": "#6b4a47",
  "line": "#f7d9d7",
  "paper": "#fffafa",
  "card": "#fefefc",
  "soft": "#ffeceb",
  "accent": "#a5121b",
  "accentInk": "#ffffff",
  "radius": 8,
  "gutter": 20,
  "maxWidth": 1320,
  "font": "\"Bricolage Grotesque\", \"IBM Plex Sans Arabic\", system-ui, -apple-system, sans-serif",
  "fontDisplay": "\"Bricolage Grotesque\", \"IBM Plex Sans Arabic\", system-ui, -apple-system, sans-serif",
  "h1": {
    "size": 80,
    "line": 0.94,
    "weight": 800,
    "letter": "-0.035em"
  },
  "h2": {
    "size": 40,
    "line": 1.04,
    "weight": 800,
    "letter": "-0.025em"
  },
  "h3": {
    "size": 28,
    "line": 1.16,
    "weight": 800,
    "letter": "-0.01em",
    "transform": "none"
  },
  "h4": {
    "size": 22,
    "line": 1.24,
    "weight": 700,
    "letter": "0",
    "transform": "none"
  },
  "h5": {
    "size": 18,
    "line": 1.32,
    "weight": 700,
    "letter": "0",
    "transform": "none"
  },
  "h6": {
    "size": 14,
    "line": 1.4,
    "weight": 800,
    "letter": "0.06em",
    "transform": "uppercase"
  },
  "label": {
    "size": 11,
    "weight": 800,
    "letter": "1.6px",
    "transform": "uppercase"
  },
  "body": {
    "size": 16,
    "line": 1.6
  },
  "header": "band",
  "hero": "band",
  "button": {
    "radius": 4,
    "weight": 800,
    "transform": "uppercase"
  },
  "grid": {
    "ratio": "1 / 1",
    "min": 220
  },
  "mode": "light",
  "space": {
    "xs": 4,
    "sm": 8,
    "md": 14,
    "lg": 22,
    "xl": 36,
    "section": 64
  },
  "shadow": {
    "card": "0 1px 3px rgba(165,18,27,.10)",
    "hover": "0 8px 22px rgba(165,18,27,.18)",
    "header": "0 1px 0 #1c0f0e"
  },
  "footer": {
    "style": "columns",
    "tone": "soft"
  },
  "responsive": {
    "h1Mobile": 64
  }
} as unknown as StoreTheme,
  "noir-atelier": {
  "id": "noir-atelier",
  "name": "Noir",
  "note": "فخم داكن: أسود عميق، ذهبي شامبانيا، سيرِف كبير وحواف حادة — للقطع الغالية.",
  "ink": "#f4f1ea",
  "muted": "#b3aea6",
  "line": "#2b2b32",
  "paper": "#0d0d10",
  "card": "#16161a",
  "soft": "#1d1d22",
  "accent": "#e6c27a",
  "accentInk": "#0d0d10",
  "radius": 0,
  "gutter": 36,
  "maxWidth": 1400,
  "font": "\"IBM Plex Sans Arabic\", system-ui, -apple-system, sans-serif",
  "fontDisplay": "\"Playfair Display\", \"Alexandria\", serif",
  "h1": {
    "size": 82,
    "line": 0.96,
    "weight": 400,
    "letter": "-0.035em"
  },
  "h2": {
    "size": 36,
    "line": 1.14,
    "weight": 400,
    "letter": "-0.01em"
  },
  "h3": {
    "size": 26,
    "line": 1.24,
    "weight": 400,
    "letter": "0",
    "transform": "none"
  },
  "h4": {
    "size": 21,
    "line": 1.3,
    "weight": 500,
    "letter": "0",
    "transform": "none"
  },
  "h5": {
    "size": 18,
    "line": 1.38,
    "weight": 500,
    "letter": "0",
    "transform": "none"
  },
  "h6": {
    "size": 13,
    "line": 1.45,
    "weight": 700,
    "letter": "0.16em",
    "transform": "uppercase"
  },
  "label": {
    "size": 10,
    "weight": 700,
    "letter": "2.8px",
    "transform": "uppercase"
  },
  "body": {
    "size": 15,
    "line": 1.8
  },
  "header": "thin",
  "hero": "reverse",
  "button": {
    "radius": 0,
    "weight": 600,
    "transform": "uppercase"
  },
  "grid": {
    "ratio": "4 / 5",
    "min": 300
  },
  "mode": "dark",
  "space": {
    "xs": 6,
    "sm": 12,
    "md": 22,
    "lg": 36,
    "xl": 60,
    "section": 104
  },
  "shadow": {
    "card": "0 0 0 1px #2b2b32",
    "hover": "0 18px 40px rgba(0,0,0,.55)",
    "header": "0 1px 0 #2b2b32"
  },
  "footer": {
    "style": "statement",
    "tone": "ink"
  },
  "responsive": {
    "h1Mobile": 64
  }
} as unknown as StoreTheme,
};

/** The order the library lists them in: the six originals first, then the fifteen. */
export const NEW_THEME_IDS: string[] = ["linen-clean", "signal-bold", "cod-direct", "gulf-noor", "bloom-soft", "circuit-tech", "folio-editorial", "clinic-clear", "playroom", "stadium-sport", "hilal-season", "ledger-b2b", "reel-social", "flash-sale", "noir-atelier"];
