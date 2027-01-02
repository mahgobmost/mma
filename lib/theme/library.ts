// مكتبة ثيمات Brandmind — تصاميمنا إحنا، مبنية على نفس عقد الثيمات اللي المحرر
// والمتجر بيقروا منه (نفس الحقول بالحرف). ملف مستقل: مفيش أي تعديل على الثيمات
// الموجودة، والـid بادئ بـbm- عشان ميتعارضش مع حاجة.
//
// التركيب (سطرين في موديول الثيمات):
//   import { BM_LIBRARY } from "./library";
//   const n = { ...m, ...Object.fromEntries(BM_LIBRARY.map((t) => [t.id, t])) };
//   const S = [...الترتيب الحالي, ...BM_LIBRARY.map((t) => t.id)];

export type BmTheme = {
  id: string;
  name: string;
  note: string;
  ink: string;
  muted: string;
  line: string;
  paper: string;
  card: string;
  soft: string;
  accent: string;
  accentInk: string;
  radius: number;
  gutter: number;
  maxWidth: number;
  font: string;
  fontDisplay: string;
  h1: { size: number; line: number; weight: number; letter: string };
  h2: { size: number; line: number; weight: number; letter?: string };
  h3?: { size: number; line: number; weight: number; letter?: string; transform?: string };
  h4?: { size: number; line: number; weight: number; letter?: string; transform?: string };
  h5?: { size: number; line: number; weight: number; letter?: string; transform?: string };
  h6?: { size: number; line: number; weight: number; letter?: string; transform?: string };
  label: { size: number; weight: number; letter: string; transform: string };
  body: { size: number; line: number };
  header: 'thin' | 'centered' | 'band';
  hero: 'theme' | 'collage' | 'stacked' | 'split' | 'band' | 'mosaic' | 'reverse';
  button: { radius: number; weight: number; transform: string };
  grid: { ratio: string; min: number };
  mode: 'light' | 'dark';
  space: { xs: number; sm: number; md: number; lg: number; xl: number; section: number };
  shadow: { card: string; hover: string; header: string };
  footer: { style: 'columns' | 'minimal' | 'statement'; tone: 'soft' | 'ink' | 'paper' };
  responsive: { h1Mobile: number };
  /** optional: render card/product prices in the accent colour (Vontx-style) */
  priceAccent?: boolean;
};

export const BM_LIBRARY: BmTheme[] = [
{
  "id": "bm-fajr",
  "name": "Fajr",
  "note": "بطريقة Dawn: أبيض دافي، عنوان كبير مضبوط، مساحات واسعة، منتجات هي البطل — أنضف ثيم في المكتبة.",
  "ink": "#14140F",
  "muted": "#6E6A5F",
  "line": "#E7E3D9",
  "paper": "#FDFCF9",
  "card": "#FFFEFB",
  "soft": "#F4F1EA",
  "accent": "#1B1A16",
  "accentInk": "#FDFCF9",
  "radius": 2,
  "gutter": 40,
  "maxWidth": 1600,
  "font": "\"Inter\", \"IBM Plex Sans Arabic\", system-ui, -apple-system, sans-serif",
  "fontDisplay": "\"Inter\", \"IBM Plex Sans Arabic\", system-ui, -apple-system, sans-serif",
  "h1": {
    "size": 72,
    "line": 1.02,
    "weight": 500,
    "letter": "-0.03em"
  },
  "h2": {
    "size": 34,
    "line": 1.15,
    "weight": 600,
    "letter": "-0.01em"
  },
  "h3": {
    "size": 26,
    "line": 1.2,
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
    "size": 11,
    "weight": 600,
    "letter": "0.12em",
    "transform": "uppercase"
  },
  "body": {
    "size": 16,
    "line": 1.65
  },
  "header": "thin",
  "hero": "split",
  "button": {
    "radius": 2,
    "weight": 600,
    "transform": "none"
  },
  "grid": {
    "ratio": "3 / 4",
    "min": 280
  },
  "mode": "light",
  "space": {
    "xs": 4,
    "sm": 8,
    "md": 16,
    "lg": 28,
    "xl": 48,
    "section": 88
  },
  "shadow": {
    "card": "none",
    "hover": "0 10px 30px rgba(20,20,15,.08)",
    "header": "0 1px 0 #E7E3D9"
  },
  "footer": {
    "style": "columns",
    "tone": "soft"
  },
  "responsive": {
    "h1Mobile": 40
  }
},
{
  "id": "bm-hass",
  "name": "Hass",
  "note": "بطريقة Sense: طبيعي وهادي — أخضر مريمي، زوايا مدورة، إحساس عضوي مريح للعين.",
  "ink": "#1F2A24",
  "muted": "#5B6B62",
  "line": "#DDE7DE",
  "paper": "#F7FAF6",
  "card": "#FCFDFC",
  "soft": "#EAF2E8",
  "accent": "#2F6B4F",
  "accentInk": "#FFFFFF",
  "radius": 12,
  "gutter": 28,
  "maxWidth": 1360,
  "font": "\"Readex Pro\", \"IBM Plex Sans Arabic\", system-ui, sans-serif",
  "fontDisplay": "\"Readex Pro\", \"IBM Plex Sans Arabic\", system-ui, sans-serif",
  "h1": {
    "size": 60,
    "line": 1.06,
    "weight": 500,
    "letter": "-0.02em"
  },
  "h2": {
    "size": 34,
    "line": 1.15,
    "weight": 600,
    "letter": "-0.01em"
  },
  "h3": {
    "size": 24,
    "line": 1.2,
    "weight": 600,
    "letter": "0",
    "transform": "none"
  },
  "h4": {
    "size": 20,
    "line": 1.28,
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
    "size": 11,
    "weight": 600,
    "letter": "0.08em",
    "transform": "none"
  },
  "body": {
    "size": 16,
    "line": 1.75
  },
  "header": "thin",
  "hero": "mosaic",
  "button": {
    "radius": 999,
    "weight": 600,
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
    "lg": 30,
    "xl": 50,
    "section": 80
  },
  "shadow": {
    "card": "0 2px 8px rgba(31,42,36,.06)",
    "hover": "0 12px 28px rgba(31,42,36,.12)",
    "header": "0 1px 0 #DDE7DE"
  },
  "footer": {
    "style": "columns",
    "tone": "soft"
  },
  "responsive": {
    "h1Mobile": 44
  }
},
{
  "id": "bm-sanaa",
  "name": "Sanaa",
  "note": "بطريقة Craft: صنعة يدوية — ورق كريمي، بنّي محروق، سيرِف للعناوين ولمسة دافية.",
  "ink": "#2A211A",
  "muted": "#6B5B4C",
  "line": "#E4D9C8",
  "paper": "#FBF6EC",
  "card": "#FFFDF7",
  "soft": "#F1E7D6",
  "accent": "#8A4B24",
  "accentInk": "#FFFDF7",
  "radius": 4,
  "gutter": 32,
  "maxWidth": 1300,
  "font": "\"IBM Plex Sans Arabic\", system-ui, -apple-system, sans-serif",
  "fontDisplay": "\"Playfair Display\", \"Alexandria\", serif",
  "h1": {
    "size": 64,
    "line": 1.04,
    "weight": 500,
    "letter": "-0.02em"
  },
  "h2": {
    "size": 34,
    "line": 1.16,
    "weight": 500,
    "letter": "-0.01em"
  },
  "h3": {
    "size": 24,
    "line": 1.2,
    "weight": 500,
    "letter": "0",
    "transform": "none"
  },
  "h4": {
    "size": 20,
    "line": 1.28,
    "weight": 500,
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
    "letter": "2px",
    "transform": "uppercase"
  },
  "body": {
    "size": 16,
    "line": 1.75
  },
  "header": "centered",
  "hero": "reverse",
  "button": {
    "radius": 3,
    "weight": 600,
    "transform": "uppercase"
  },
  "grid": {
    "ratio": "4 / 5",
    "min": 260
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
    "card": "none",
    "hover": "0 12px 28px rgba(42,33,26,.12)",
    "header": "0 1px 0 #E4D9C8"
  },
  "footer": {
    "style": "columns",
    "tone": "soft"
  },
  "responsive": {
    "h1Mobile": 44
  }
},
{
  "id": "bm-nada",
  "name": "Nada",
  "note": "بطريقة Refresh: هوا وضوء — أبيض واسع، أزرق بارد، صور كبيرة وكتابة هادية.",
  "ink": "#16202A",
  "muted": "#5A6B78",
  "line": "#E3EAF0",
  "paper": "#FDFDFD",
  "card": "#FBFDFE",
  "soft": "#F2F7FA",
  "accent": "#0F6D8C",
  "accentInk": "#FFFFFF",
  "radius": 6,
  "gutter": 24,
  "maxWidth": 1440,
  "font": "\"Manrope\", \"IBM Plex Sans Arabic\", system-ui, sans-serif",
  "fontDisplay": "\"Manrope\", \"IBM Plex Sans Arabic\", system-ui, sans-serif",
  "h1": {
    "size": 56,
    "line": 1.08,
    "weight": 600,
    "letter": "-0.02em"
  },
  "h2": {
    "size": 32,
    "line": 1.18,
    "weight": 600,
    "letter": "-0.01em"
  },
  "h3": {
    "size": 23,
    "line": 1.2,
    "weight": 600,
    "letter": "0",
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
    "weight": 600,
    "letter": "0.1em",
    "transform": "uppercase"
  },
  "body": {
    "size": 16,
    "line": 1.7
  },
  "header": "thin",
  "hero": "band",
  "button": {
    "radius": 999,
    "weight": 600,
    "transform": "none"
  },
  "grid": {
    "ratio": "4 / 5",
    "min": 240
  },
  "mode": "light",
  "space": {
    "xs": 4,
    "sm": 8,
    "md": 16,
    "lg": 28,
    "xl": 44,
    "section": 72
  },
  "shadow": {
    "card": "none",
    "hover": "0 12px 28px rgba(22,32,42,.12)",
    "header": "0 1px 0 #E3EAF0"
  },
  "footer": {
    "style": "minimal",
    "tone": "soft"
  },
  "responsive": {
    "h1Mobile": 40
  }
},
{
  "id": "bm-rakb",
  "name": "Rakb",
  "note": "بطريقة Ride: طاقة وحركة — فحمي داكن وبرتقالي حي، عنوان عريض وأحرف كابيتال.",
  "ink": "#F4F6F8",
  "muted": "#A7B0BA",
  "line": "#2A3038",
  "paper": "#0E1116",
  "card": "#161A21",
  "soft": "#1D232B",
  "accent": "#FF6A1A",
  "accentInk": "#0E1116",
  "radius": 12,
  "gutter": 20,
  "maxWidth": 1440,
  "font": "\"Montserrat\", \"IBM Plex Sans Arabic\", system-ui, sans-serif",
  "fontDisplay": "\"Bricolage Grotesque\", \"IBM Plex Sans Arabic\", system-ui, -apple-system, sans-serif",
  "h1": {
    "size": 78,
    "line": 0.96,
    "weight": 800,
    "letter": "-0.03em"
  },
  "h2": {
    "size": 40,
    "line": 1.04,
    "weight": 800,
    "letter": "-0.01em"
  },
  "h3": {
    "size": 29,
    "line": 1.2,
    "weight": 800,
    "letter": "0",
    "transform": "none"
  },
  "h4": {
    "size": 23,
    "line": 1.28,
    "weight": 800,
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
    "size": 11,
    "weight": 800,
    "letter": "1.8px",
    "transform": "uppercase"
  },
  "body": {
    "size": 16,
    "line": 1.6
  },
  "header": "band",
  "hero": "band",
  "button": {
    "radius": 999,
    "weight": 700,
    "transform": "none"
  },
  "grid": {
    "ratio": "1 / 1",
    "min": 230
  },
  "mode": "dark",
  "space": {
    "xs": 4,
    "sm": 8,
    "md": 16,
    "lg": 26,
    "xl": 44,
    "section": 76
  },
  "shadow": {
    "card": "0 2px 8px rgba(244,246,248,.06)",
    "hover": "0 12px 28px rgba(244,246,248,.12)",
    "header": "0 1px 0 #2A3038"
  },
  "footer": {
    "style": "minimal",
    "tone": "ink"
  },
  "responsive": {
    "h1Mobile": 56
  }
},
{
  "id": "bm-nashr",
  "name": "Nashr",
  "note": "بطريقة Publisher: صحافة — ورق صحيفة، سيرِف، خطوط رفيعة، كروت كتير وقراءة مريحة.",
  "ink": "#14120E",
  "muted": "#5F5A50",
  "line": "#DCD6C8",
  "paper": "#FAF8F2",
  "card": "#FDFDFA",
  "soft": "#F2EEE4",
  "accent": "#1F3A93",
  "accentInk": "#FFFFFF",
  "radius": 0,
  "gutter": 36,
  "maxWidth": 1240,
  "font": "\"IBM Plex Sans Arabic\", system-ui, -apple-system, sans-serif",
  "fontDisplay": "\"Playfair Display\", \"Alexandria\", serif",
  "h1": {
    "size": 68,
    "line": 1.0,
    "weight": 400,
    "letter": "-0.03em"
  },
  "h2": {
    "size": 36,
    "line": 1.1,
    "weight": 400,
    "letter": "-0.01em"
  },
  "h3": {
    "size": 26,
    "line": 1.2,
    "weight": 400,
    "letter": "0",
    "transform": "none"
  },
  "h4": {
    "size": 21,
    "line": 1.28,
    "weight": 400,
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
    "letter": "2.4px",
    "transform": "uppercase"
  },
  "body": {
    "size": 17,
    "line": 1.75
  },
  "header": "band",
  "hero": "stacked",
  "button": {
    "radius": 0,
    "weight": 600,
    "transform": "uppercase"
  },
  "grid": {
    "ratio": "4 / 3",
    "min": 220
  },
  "mode": "light",
  "space": {
    "xs": 4,
    "sm": 8,
    "md": 14,
    "lg": 24,
    "xl": 40,
    "section": 84
  },
  "shadow": {
    "card": "none",
    "hover": "0 12px 28px rgba(20,18,14,.12)",
    "header": "0 1px 0 #DCD6C8"
  },
  "footer": {
    "style": "statement",
    "tone": "paper"
  },
  "responsive": {
    "h1Mobile": 48
  }
},
{
  "id": "bm-zawqa",
  "name": "Zawqa",
  "note": "بطريقة Taste: أكل وشهية — كريمي دافي، طماطم وأكسنت دافي، كروت مدورة وودودة.",
  "ink": "#241A14",
  "muted": "#6A574A",
  "line": "#EFE2D3",
  "paper": "#FFFCF6",
  "card": "#FFFEFC",
  "soft": "#FCEFE0",
  "accent": "#C2410C",
  "accentInk": "#FFFFFF",
  "radius": 12,
  "gutter": 18,
  "maxWidth": 1280,
  "font": "\"Baloo Bhaijaan 2\", \"IBM Plex Sans Arabic\", system-ui, sans-serif",
  "fontDisplay": "\"Bricolage Grotesque\", \"IBM Plex Sans Arabic\", system-ui, -apple-system, sans-serif",
  "h1": {
    "size": 64,
    "line": 1.0,
    "weight": 800,
    "letter": "-0.02em"
  },
  "h2": {
    "size": 36,
    "line": 1.08,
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
    "weight": 800,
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
    "size": 11,
    "weight": 800,
    "letter": "0.06em",
    "transform": "none"
  },
  "body": {
    "size": 16,
    "line": 1.7
  },
  "header": "centered",
  "hero": "mosaic",
  "button": {
    "radius": 999,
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
    "lg": 26,
    "xl": 42,
    "section": 68
  },
  "shadow": {
    "card": "0 2px 8px rgba(36,26,20,.06)",
    "hover": "0 12px 28px rgba(36,26,20,.12)",
    "header": "0 1px 0 #EFE2D3"
  },
  "footer": {
    "style": "columns",
    "tone": "soft"
  },
  "responsive": {
    "h1Mobile": 46
  }
},
{
  "id": "bm-marsam",
  "name": "Marsam",
  "note": "بطريقة Studio: معرض/بورتفوليو — كانفس فاتح، عنوان ضخم، خطوط رفيعة وشبكة صور واسعة.",
  "ink": "#101010",
  "muted": "#6A6A6A",
  "line": "#E6E6E6",
  "paper": "#F7F6F3",
  "card": "#FCFCFB",
  "soft": "#ECEBE6",
  "accent": "#3B2BE0",
  "accentInk": "#FFFFFF",
  "radius": 0,
  "gutter": 40,
  "maxWidth": 1600,
  "font": "\"Inter\", \"IBM Plex Sans Arabic\", system-ui, -apple-system, sans-serif",
  "fontDisplay": "\"Bricolage Grotesque\", \"IBM Plex Sans Arabic\", system-ui, -apple-system, sans-serif",
  "h1": {
    "size": 84,
    "line": 0.94,
    "weight": 500,
    "letter": "-0.04em"
  },
  "h2": {
    "size": 38,
    "line": 1.1,
    "weight": 500,
    "letter": "-0.01em"
  },
  "h3": {
    "size": 27,
    "line": 1.2,
    "weight": 500,
    "letter": "0",
    "transform": "none"
  },
  "h4": {
    "size": 22,
    "line": 1.28,
    "weight": 500,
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
    "weight": 600,
    "letter": "0.22em",
    "transform": "uppercase"
  },
  "body": {
    "size": 16,
    "line": 1.7
  },
  "header": "thin",
  "hero": "collage",
  "button": {
    "radius": 0,
    "weight": 500,
    "transform": "none"
  },
  "grid": {
    "ratio": "4 / 5",
    "min": 300
  },
  "mode": "light",
  "space": {
    "xs": 6,
    "sm": 12,
    "md": 22,
    "lg": 36,
    "xl": 60,
    "section": 96
  },
  "shadow": {
    "card": "none",
    "hover": "0 12px 28px rgba(16,16,16,.12)",
    "header": "0 1px 0 #E6E6E6"
  },
  "footer": {
    "style": "minimal",
    "tone": "paper"
  },
  "responsive": {
    "h1Mobile": 48
  }
},
{
  "id": "bm-lon",
  "name": "Lon",
  "note": "بطريقة Colorblock: بلوكات لون — جريد تقيل، أزرق قوي، استدارة صفر وتباين عالي.",
  "ink": "#101418",
  "muted": "#58616B",
  "line": "#D8DDE3",
  "paper": "#FDFDFD",
  "card": "#F7F8FA",
  "soft": "#EDF0F4",
  "accent": "#1D4ED8",
  "accentInk": "#FFFFFF",
  "radius": 0,
  "gutter": 16,
  "maxWidth": 1440,
  "font": "\"Montserrat\", \"IBM Plex Sans Arabic\", system-ui, sans-serif",
  "fontDisplay": "\"Bricolage Grotesque\", \"IBM Plex Sans Arabic\", system-ui, -apple-system, sans-serif",
  "h1": {
    "size": 80,
    "line": 0.92,
    "weight": 800,
    "letter": "-0.04em"
  },
  "h2": {
    "size": 42,
    "line": 1.0,
    "weight": 800,
    "letter": "-0.01em"
  },
  "h3": {
    "size": 30,
    "line": 1.2,
    "weight": 800,
    "letter": "0",
    "transform": "none"
  },
  "h4": {
    "size": 24,
    "line": 1.28,
    "weight": 800,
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
    "radius": 0,
    "weight": 800,
    "transform": "uppercase"
  },
  "grid": {
    "ratio": "4 / 5",
    "min": 200
  },
  "mode": "light",
  "space": {
    "xs": 4,
    "sm": 8,
    "md": 12,
    "lg": 20,
    "xl": 34,
    "section": 64
  },
  "shadow": {
    "card": "none",
    "hover": "0 12px 28px rgba(16,20,24,.12)",
    "header": "0 1px 0 #D8DDE3"
  },
  "footer": {
    "style": "minimal",
    "tone": "ink"
  },
  "responsive": {
    "h1Mobile": 52
  }
},
{
  "id": "bm-asl",
  "name": "Asl",
  "note": "بطريقة Origin: أصل وخام — ورق طبيعي، أسود صريح، خطوط ١px حادة وصفر زخرفة.",
  "ink": "#0A0A0A",
  "muted": "#525252",
  "line": "#C9C5BB",
  "paper": "#F2F0EA",
  "card": "#FBFAF7",
  "soft": "#E7E4DB",
  "accent": "#0A0A0A",
  "accentInk": "#F2F0EA",
  "radius": 0,
  "gutter": 20,
  "maxWidth": 1280,
  "font": "\"Inter\", \"IBM Plex Sans Arabic\", system-ui, -apple-system, sans-serif",
  "fontDisplay": "\"Inter\", \"IBM Plex Sans Arabic\", system-ui, -apple-system, sans-serif",
  "h1": {
    "size": 76,
    "line": 0.95,
    "weight": 700,
    "letter": "-0.03em"
  },
  "h2": {
    "size": 34,
    "line": 1.1,
    "weight": 700,
    "letter": "-0.01em"
  },
  "h3": {
    "size": 24,
    "line": 1.2,
    "weight": 700,
    "letter": "0",
    "transform": "none"
  },
  "h4": {
    "size": 20,
    "line": 1.28,
    "weight": 700,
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
    "letter": "1.6px",
    "transform": "uppercase"
  },
  "body": {
    "size": 15,
    "line": 1.65
  },
  "header": "thin",
  "hero": "stacked",
  "button": {
    "radius": 0,
    "weight": 700,
    "transform": "uppercase"
  },
  "grid": {
    "ratio": "4 / 5",
    "min": 240
  },
  "mode": "light",
  "space": {
    "xs": 4,
    "sm": 8,
    "md": 14,
    "lg": 22,
    "xl": 36,
    "section": 72
  },
  "shadow": {
    "card": "none",
    "hover": "0 12px 28px rgba(10,10,10,.12)",
    "header": "0 1px 0 #C9C5BB"
  },
  "footer": {
    "style": "minimal",
    "tone": "paper"
  },
  "responsive": {
    "h1Mobile": 46
  }
},
{
  "id": "bm-taqs",
  "name": "Taqs",
  "note": "بطريقة Ritual: روتين وعناية — عاجي دافي، سيرِف، استدارة كبيرة وهدوء تام.",
  "ink": "#1E1A17",
  "muted": "#7A6E64",
  "line": "#E8DED4",
  "paper": "#FBF8F4",
  "card": "#FFFDFA",
  "soft": "#F4EDE4",
  "accent": "#7C5C43",
  "accentInk": "#FFFDFA",
  "radius": 16,
  "gutter": 28,
  "maxWidth": 1360,
  "font": "\"IBM Plex Sans Arabic\", system-ui, -apple-system, sans-serif",
  "fontDisplay": "\"Playfair Display\", \"Alexandria\", serif",
  "h1": {
    "size": 60,
    "line": 1.08,
    "weight": 400,
    "letter": "-0.01em"
  },
  "h2": {
    "size": 34,
    "line": 1.16,
    "weight": 500,
    "letter": "-0.01em"
  },
  "h3": {
    "size": 24,
    "line": 1.2,
    "weight": 500,
    "letter": "0",
    "transform": "none"
  },
  "h4": {
    "size": 20,
    "line": 1.28,
    "weight": 500,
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
    "size": 11,
    "weight": 600,
    "letter": "0.16em",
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
    "weight": 500,
    "transform": "none"
  },
  "grid": {
    "ratio": "3 / 4",
    "min": 260
  },
  "mode": "light",
  "space": {
    "xs": 4,
    "sm": 10,
    "md": 18,
    "lg": 30,
    "xl": 50,
    "section": 88
  },
  "shadow": {
    "card": "0 2px 8px rgba(30,26,23,.06)",
    "hover": "0 12px 28px rgba(30,26,23,.12)",
    "header": "0 1px 0 #E8DED4"
  },
  "footer": {
    "style": "columns",
    "tone": "soft"
  },
  "responsive": {
    "h1Mobile": 40
  }
},
{
  "id": "bm-mazaq",
  "name": "Mazaq",
  "note": "بطريقة Savor: مطاعم وأكل — أخضر غامق وكريمي، صور كبيرة وعنوان ثقيل بيفتح النفس.",
  "ink": "#12211B",
  "muted": "#5E6E64",
  "line": "#DCE6DE",
  "paper": "#FBF9F3",
  "card": "#FEFDFB",
  "soft": "#EDF3EC",
  "accent": "#123B2E",
  "accentInk": "#FFFFFF",
  "radius": 14,
  "gutter": 26,
  "maxWidth": 1360,
  "font": "\"Baloo Bhaijaan 2\", \"IBM Plex Sans Arabic\", system-ui, sans-serif",
  "fontDisplay": "\"Bricolage Grotesque\", \"IBM Plex Sans Arabic\", system-ui, -apple-system, sans-serif",
  "h1": {
    "size": 66,
    "line": 1.0,
    "weight": 800,
    "letter": "-0.02em"
  },
  "h2": {
    "size": 36,
    "line": 1.08,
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
    "weight": 800,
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
    "size": 11,
    "weight": 800,
    "letter": "0.06em",
    "transform": "none"
  },
  "body": {
    "size": 16,
    "line": 1.7
  },
  "header": "band",
  "hero": "band",
  "button": {
    "radius": 999,
    "weight": 700,
    "transform": "none"
  },
  "grid": {
    "ratio": "1 / 1",
    "min": 240
  },
  "mode": "light",
  "space": {
    "xs": 6,
    "sm": 12,
    "md": 20,
    "lg": 32,
    "xl": 52,
    "section": 80
  },
  "shadow": {
    "card": "0 2px 8px rgba(18,33,27,.06)",
    "hover": "0 12px 28px rgba(18,33,27,.12)",
    "header": "0 1px 0 #DCE6DE"
  },
  "footer": {
    "style": "columns",
    "tone": "ink"
  },
  "responsive": {
    "h1Mobile": 46
  }
},
{
  "id": "bm-warasha",
  "name": "Warasha",
  "note": "بطريقة Tinker: أدوات وهوايات — رمادي بارد وبرتقالي أمان، كروت كثيرة ومعلومات قبل الزينة.",
  "ink": "#14171A",
  "muted": "#55606B",
  "line": "#D8DDE2",
  "paper": "#F5F6F7",
  "card": "#FCFCFC",
  "soft": "#E9ECEF",
  "accent": "#BF4A0B",
  "accentInk": "#FFFFFF",
  "radius": 4,
  "gutter": 18,
  "maxWidth": 1520,
  "font": "\"Inter\", \"IBM Plex Sans Arabic\", system-ui, -apple-system, sans-serif",
  "fontDisplay": "\"Inter\", \"IBM Plex Sans Arabic\", system-ui, -apple-system, sans-serif",
  "h1": {
    "size": 56,
    "line": 1.05,
    "weight": 700,
    "letter": "-0.02em"
  },
  "h2": {
    "size": 30,
    "line": 1.12,
    "weight": 700,
    "letter": "-0.01em"
  },
  "h3": {
    "size": 22,
    "line": 1.2,
    "weight": 700,
    "letter": "0",
    "transform": "none"
  },
  "h4": {
    "size": 18,
    "line": 1.28,
    "weight": 700,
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
    "size": 11,
    "weight": 700,
    "letter": "0.08em",
    "transform": "uppercase"
  },
  "body": {
    "size": 15,
    "line": 1.6
  },
  "header": "thin",
  "hero": "stacked",
  "button": {
    "radius": 4,
    "weight": 700,
    "transform": "uppercase"
  },
  "grid": {
    "ratio": "4 / 3",
    "min": 200
  },
  "mode": "light",
  "space": {
    "xs": 4,
    "sm": 8,
    "md": 12,
    "lg": 20,
    "xl": 32,
    "section": 56
  },
  "shadow": {
    "card": "none",
    "hover": "0 12px 28px rgba(20,23,26,.12)",
    "header": "0 1px 0 #D8DDE2"
  },
  "footer": {
    "style": "columns",
    "tone": "soft"
  },
  "responsive": {
    "h1Mobile": 36
  }
},
{
  "id": "bm-kheet",
  "name": "Kheet",
  "note": "بطريقة Fabric: أقمشة وملابس — ورق دافي، سيرِف، برقوق هادي وصور طويلة بتحكي الخامة.",
  "ink": "#221E1B",
  "muted": "#6F655C",
  "line": "#E5DDD3",
  "paper": "#FCFAF7",
  "card": "#FEFDFC",
  "soft": "#F1EAE2",
  "accent": "#8C4A5B",
  "accentInk": "#FFFFFF",
  "radius": 2,
  "gutter": 32,
  "maxWidth": 1320,
  "font": "\"Lora\", \"IBM Plex Sans Arabic\", system-ui, sans-serif",
  "fontDisplay": "\"Playfair Display\", \"Alexandria\", serif",
  "h1": {
    "size": 64,
    "line": 1.06,
    "weight": 400,
    "letter": "-0.02em"
  },
  "h2": {
    "size": 32,
    "line": 1.18,
    "weight": 400,
    "letter": "-0.01em"
  },
  "h3": {
    "size": 23,
    "line": 1.2,
    "weight": 400,
    "letter": "0",
    "transform": "none"
  },
  "h4": {
    "size": 19,
    "line": 1.28,
    "weight": 400,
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
    "weight": 600,
    "letter": "0.18em",
    "transform": "uppercase"
  },
  "body": {
    "size": 16,
    "line": 1.75
  },
  "header": "centered",
  "hero": "collage",
  "button": {
    "radius": 0,
    "weight": 500,
    "transform": "uppercase"
  },
  "grid": {
    "ratio": "4 / 5",
    "min": 260
  },
  "mode": "light",
  "space": {
    "xs": 6,
    "sm": 12,
    "md": 20,
    "lg": 32,
    "xl": 52,
    "section": 84
  },
  "shadow": {
    "card": "none",
    "hover": "0 12px 28px rgba(34,30,27,.12)",
    "header": "0 1px 0 #E5DDD3"
  },
  "footer": {
    "style": "statement",
    "tone": "paper"
  },
  "responsive": {
    "h1Mobile": 42
  }
},
{
  "id": "bm-souq",
  "name": "Souq",
  "note": "بطريقة Trade: جملة وB2B — أزرق صلب، هيدر غامق، جداول وكثافة وأسعار واضحة.",
  "ink": "#12171F",
  "muted": "#5A6472",
  "line": "#DCE1E8",
  "paper": "#F7F8FA",
  "card": "#FCFDFD",
  "soft": "#EDF0F4",
  "accent": "#1F4E79",
  "accentInk": "#FFFFFF",
  "radius": 4,
  "gutter": 20,
  "maxWidth": 1600,
  "font": "\"Inter\", \"IBM Plex Sans Arabic\", system-ui, -apple-system, sans-serif",
  "fontDisplay": "\"Inter\", \"IBM Plex Sans Arabic\", system-ui, -apple-system, sans-serif",
  "h1": {
    "size": 44,
    "line": 1.12,
    "weight": 700,
    "letter": "-0.01em"
  },
  "h2": {
    "size": 26,
    "line": 1.2,
    "weight": 700,
    "letter": "-0.01em"
  },
  "h3": {
    "size": 20,
    "line": 1.2,
    "weight": 700,
    "letter": "0",
    "transform": "none"
  },
  "h4": {
    "size": 18,
    "line": 1.28,
    "weight": 700,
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
    "size": 11,
    "weight": 600,
    "letter": "0.04em",
    "transform": "none"
  },
  "body": {
    "size": 14,
    "line": 1.6
  },
  "header": "band",
  "hero": "split",
  "button": {
    "radius": 4,
    "weight": 600,
    "transform": "none"
  },
  "grid": {
    "ratio": "4 / 3",
    "min": 190
  },
  "mode": "light",
  "space": {
    "xs": 4,
    "sm": 6,
    "md": 10,
    "lg": 16,
    "xl": 28,
    "section": 48
  },
  "shadow": {
    "card": "none",
    "hover": "0 12px 28px rgba(18,23,31,.12)",
    "header": "0 1px 0 #DCE1E8"
  },
  "footer": {
    "style": "columns",
    "tone": "soft"
  },
  "responsive": {
    "h1Mobile": 32
  }
},
{
  "id": "bm-sakan",
  "name": "Sakan",
  "note": "بطريقة Dwell: أثاث ومنزل — ورق دافي، أخضر عميق، صور أفقية واسعة ومساحات تتنفس.",
  "ink": "#1F1B16",
  "muted": "#6B6157",
  "line": "#E6DED2",
  "paper": "#FAF7F2",
  "card": "#FFFDF9",
  "soft": "#F2EBE0",
  "accent": "#3E5C4B",
  "accentInk": "#FFFFFF",
  "radius": 6,
  "gutter": 32,
  "maxWidth": 1440,
  "font": "\"IBM Plex Sans Arabic\", system-ui, -apple-system, sans-serif",
  "fontDisplay": "\"Bricolage Grotesque\", \"IBM Plex Sans Arabic\", system-ui, -apple-system, sans-serif",
  "h1": {
    "size": 62,
    "line": 1.04,
    "weight": 600,
    "letter": "-0.02em"
  },
  "h2": {
    "size": 34,
    "line": 1.14,
    "weight": 600,
    "letter": "-0.01em"
  },
  "h3": {
    "size": 24,
    "line": 1.2,
    "weight": 600,
    "letter": "0",
    "transform": "none"
  },
  "h4": {
    "size": 20,
    "line": 1.28,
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
    "size": 11,
    "weight": 600,
    "letter": "0.12em",
    "transform": "uppercase"
  },
  "body": {
    "size": 16,
    "line": 1.75
  },
  "header": "thin",
  "hero": "band",
  "button": {
    "radius": 6,
    "weight": 600,
    "transform": "none"
  },
  "grid": {
    "ratio": "4 / 3",
    "min": 300
  },
  "mode": "light",
  "space": {
    "xs": 6,
    "sm": 12,
    "md": 20,
    "lg": 32,
    "xl": 54,
    "section": 92
  },
  "shadow": {
    "card": "none",
    "hover": "0 12px 28px rgba(31,27,22,.12)",
    "header": "0 1px 0 #E6DED2"
  },
  "footer": {
    "style": "columns",
    "tone": "soft"
  },
  "responsive": {
    "h1Mobile": 42
  }
},
{
  "id": "bm-ufuq",
  "name": "Ufuq",
  "note": "بطريقة Horizon: عرض أفقي واسع — عنوان ضخم، خطوط رفيعة، جريد أفقي وصفر زخرفة.",
  "ink": "#0E0E0C",
  "muted": "#62625C",
  "line": "#E4E4DE",
  "paper": "#FCFCFA",
  "card": "#FEFEFD",
  "soft": "#F3F3EE",
  "accent": "#0E0E0C",
  "accentInk": "#FCFCFA",
  "radius": 0,
  "gutter": 40,
  "maxWidth": 1920,
  "font": "\"Inter\", \"IBM Plex Sans Arabic\", system-ui, -apple-system, sans-serif",
  "fontDisplay": "\"Bricolage Grotesque\", \"IBM Plex Sans Arabic\", system-ui, -apple-system, sans-serif",
  "h1": {
    "size": 96,
    "line": 0.92,
    "weight": 500,
    "letter": "-0.04em"
  },
  "h2": {
    "size": 44,
    "line": 1.05,
    "weight": 600,
    "letter": "-0.01em"
  },
  "h3": {
    "size": 32,
    "line": 1.2,
    "weight": 600,
    "letter": "0",
    "transform": "none"
  },
  "h4": {
    "size": 26,
    "line": 1.28,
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
    "weight": 600,
    "letter": "0.2em",
    "transform": "uppercase"
  },
  "body": {
    "size": 17,
    "line": 1.7
  },
  "header": "thin",
  "hero": "band",
  "button": {
    "radius": 0,
    "weight": 600,
    "transform": "uppercase"
  },
  "grid": {
    "ratio": "3 / 2",
    "min": 320
  },
  "mode": "light",
  "space": {
    "xs": 6,
    "sm": 12,
    "md": 22,
    "lg": 36,
    "xl": 62,
    "section": 100
  },
  "shadow": {
    "card": "none",
    "hover": "0 12px 28px rgba(14,14,12,.12)",
    "header": "0 1px 0 #E4E4DE"
  },
  "footer": {
    "style": "minimal",
    "tone": "paper"
  },
  "responsive": {
    "h1Mobile": 56
  }
},
{
  "id": "bm-aniqa",
  "name": "Aniqa",
  "note": "بطريقة Atelier: بوتيك فاخر — أبيض عاجي وأسود، سيرِف، حواف حادة ومساحات فاضية.",
  "ink": "#14120F",
  "muted": "#6A635A",
  "line": "#E6E0D5",
  "paper": "#FBF9F5",
  "card": "#FEFDFC",
  "soft": "#F2EDE4",
  "accent": "#14120F",
  "accentInk": "#FBF9F5",
  "radius": 0,
  "gutter": 30,
  "maxWidth": 1260,
  "font": "\"IBM Plex Sans Arabic\", system-ui, -apple-system, sans-serif",
  "fontDisplay": "\"Playfair Display\", \"Alexandria\", serif",
  "h1": {
    "size": 70,
    "line": 1.02,
    "weight": 400,
    "letter": "-0.02em"
  },
  "h2": {
    "size": 34,
    "line": 1.16,
    "weight": 400,
    "letter": "-0.01em"
  },
  "h3": {
    "size": 24,
    "line": 1.2,
    "weight": 400,
    "letter": "0",
    "transform": "none"
  },
  "h4": {
    "size": 20,
    "line": 1.28,
    "weight": 400,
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
    "weight": 600,
    "letter": "0.24em",
    "transform": "uppercase"
  },
  "body": {
    "size": 16,
    "line": 1.8
  },
  "header": "thin",
  "hero": "reverse",
  "button": {
    "radius": 0,
    "weight": 500,
    "transform": "uppercase"
  },
  "grid": {
    "ratio": "1 / 1",
    "min": 300
  },
  "mode": "light",
  "space": {
    "xs": 6,
    "sm": 12,
    "md": 22,
    "lg": 36,
    "xl": 60,
    "section": 104
  },
  "shadow": {
    "card": "none",
    "hover": "0 12px 28px rgba(20,18,15,.12)",
    "header": "0 1px 0 #E6E0D5"
  },
  "footer": {
    "style": "statement",
    "tone": "paper"
  },
  "responsive": {
    "h1Mobile": 46
  }
},
{
  "id": "bm-wiaa",
  "name": "Wiaa",
  "note": "بطريقة Vessel: فخار وأواني — طيني وساند، استدارة كبيرة وصور مربعة للقطعة.",
  "ink": "#2A211B",
  "muted": "#6E5F53",
  "line": "#E3D8CB",
  "paper": "#F6F1EA",
  "card": "#FDFAF5",
  "soft": "#EFE6DA",
  "accent": "#A34A2A",
  "accentInk": "#FFFDF9",
  "radius": 18,
  "gutter": 20,
  "maxWidth": 1320,
  "font": "\"IBM Plex Sans Arabic\", system-ui, -apple-system, sans-serif",
  "fontDisplay": "\"Bricolage Grotesque\", \"IBM Plex Sans Arabic\", system-ui, -apple-system, sans-serif",
  "h1": {
    "size": 58,
    "line": 1.06,
    "weight": 600,
    "letter": "-0.015em"
  },
  "h2": {
    "size": 32,
    "line": 1.14,
    "weight": 600,
    "letter": "-0.01em"
  },
  "h3": {
    "size": 23,
    "line": 1.2,
    "weight": 600,
    "letter": "0",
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
    "weight": 600,
    "letter": "0.08em",
    "transform": "none"
  },
  "body": {
    "size": 16,
    "line": 1.7
  },
  "header": "centered",
  "hero": "mosaic",
  "button": {
    "radius": 999,
    "weight": 600,
    "transform": "none"
  },
  "grid": {
    "ratio": "1 / 1",
    "min": 300
  },
  "mode": "light",
  "space": {
    "xs": 4,
    "sm": 8,
    "md": 14,
    "lg": 24,
    "xl": 38,
    "section": 64
  },
  "shadow": {
    "card": "0 2px 8px rgba(42,33,27,.06)",
    "hover": "0 12px 28px rgba(42,33,27,.12)",
    "header": "0 1px 0 #E3D8CB"
  },
  "footer": {
    "style": "columns",
    "tone": "soft"
  },
  "responsive": {
    "h1Mobile": 40
  }
},
{
  "id": "bm-turath",
  "name": "Turath",
  "note": "بطريقة Heritage: تراث وحرف — كحلي عميق على ورق كريمي، سيرِف ولمسة نحاسية.",
  "ink": "#1B2233",
  "muted": "#5E6273",
  "line": "#E3DACB",
  "paper": "#FBF7EF",
  "card": "#FFFDF7",
  "soft": "#F1E9DA",
  "accent": "#24365E",
  "accentInk": "#FFFFFF",
  "radius": 4,
  "gutter": 30,
  "maxWidth": 1340,
  "font": "\"IBM Plex Sans Arabic\", system-ui, -apple-system, sans-serif",
  "fontDisplay": "\"Playfair Display\", \"Alexandria\", serif",
  "h1": {
    "size": 62,
    "line": 1.05,
    "weight": 500,
    "letter": "-0.02em"
  },
  "h2": {
    "size": 34,
    "line": 1.14,
    "weight": 500,
    "letter": "-0.01em"
  },
  "h3": {
    "size": 24,
    "line": 1.2,
    "weight": 500,
    "letter": "0",
    "transform": "none"
  },
  "h4": {
    "size": 20,
    "line": 1.28,
    "weight": 500,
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
    "letter": "0.18em",
    "transform": "uppercase"
  },
  "body": {
    "size": 16,
    "line": 1.75
  },
  "header": "centered",
  "hero": "split",
  "button": {
    "radius": 4,
    "weight": 600,
    "transform": "uppercase"
  },
  "grid": {
    "ratio": "4 / 5",
    "min": 270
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
    "card": "none",
    "hover": "0 12px 28px rgba(27,34,51,.12)",
    "header": "0 1px 0 #E3DACB"
  },
  "footer": {
    "style": "columns",
    "tone": "soft"
  },
  "responsive": {
    "h1Mobile": 42
  }
},
{
  "id": "bm-shahia",
  "name": "Shahia",
  "note": "بطريقة Crave: حلويات وسناكس — وردي حاد على كريمي، استدارة ٢٤ وعنوان ودود ثقيل.",
  "ink": "#241318",
  "muted": "#6E4A55",
  "line": "#F6DDE4",
  "paper": "#FFF9F6",
  "card": "#FFFDFC",
  "soft": "#FFEDF2",
  "accent": "#D6336C",
  "accentInk": "#FFFFFF",
  "radius": 22,
  "gutter": 22,
  "maxWidth": 1400,
  "font": "\"Baloo Bhaijaan 2\", \"IBM Plex Sans Arabic\", system-ui, sans-serif",
  "fontDisplay": "\"Bricolage Grotesque\", \"IBM Plex Sans Arabic\", system-ui, -apple-system, sans-serif",
  "h1": {
    "size": 66,
    "line": 1.0,
    "weight": 800,
    "letter": "-0.02em"
  },
  "h2": {
    "size": 36,
    "line": 1.08,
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
    "weight": 800,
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
    "size": 11,
    "weight": 800,
    "letter": "0.06em",
    "transform": "none"
  },
  "body": {
    "size": 16,
    "line": 1.7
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
    "min": 220
  },
  "mode": "light",
  "space": {
    "xs": 4,
    "sm": 10,
    "md": 18,
    "lg": 28,
    "xl": 46,
    "section": 72
  },
  "shadow": {
    "card": "0 2px 8px rgba(36,19,24,.06)",
    "hover": "0 12px 28px rgba(36,19,24,.12)",
    "header": "0 1px 0 #F6DDE4"
  },
  "footer": {
    "style": "columns",
    "tone": "soft"
  },
  "responsive": {
    "h1Mobile": 46
  }
},
{
  "id": "bm-nabra",
  "name": "Nabra",
  "note": "بطريقة Pitch: منتجات رقمية وSaaS — رمادي فاتح، أزرق ملكي، كروت مرتّبة وصفر ضجيج.",
  "ink": "#0B1220",
  "muted": "#58627A",
  "line": "#DEE4EE",
  "paper": "#F7F9FC",
  "card": "#FCFDFE",
  "soft": "#EDF1F8",
  "accent": "#1E40AF",
  "accentInk": "#FFFFFF",
  "radius": 10,
  "gutter": 24,
  "maxWidth": 1280,
  "font": "\"Manrope\", \"IBM Plex Sans Arabic\", system-ui, sans-serif",
  "fontDisplay": "\"Manrope\", \"IBM Plex Sans Arabic\", system-ui, sans-serif",
  "h1": {
    "size": 58,
    "line": 1.06,
    "weight": 700,
    "letter": "-0.025em"
  },
  "h2": {
    "size": 30,
    "line": 1.16,
    "weight": 700,
    "letter": "-0.01em"
  },
  "h3": {
    "size": 22,
    "line": 1.2,
    "weight": 700,
    "letter": "0",
    "transform": "none"
  },
  "h4": {
    "size": 18,
    "line": 1.28,
    "weight": 700,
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
    "size": 11,
    "weight": 700,
    "letter": "0.06em",
    "transform": "uppercase"
  },
  "body": {
    "size": 15,
    "line": 1.65
  },
  "header": "thin",
  "hero": "split",
  "button": {
    "radius": 8,
    "weight": 600,
    "transform": "none"
  },
  "grid": {
    "ratio": "4 / 3",
    "min": 250
  },
  "mode": "light",
  "space": {
    "xs": 4,
    "sm": 8,
    "md": 16,
    "lg": 26,
    "xl": 42,
    "section": 68
  },
  "shadow": {
    "card": "0 2px 8px rgba(11,18,32,.06)",
    "hover": "0 12px 28px rgba(11,18,32,.12)",
    "header": "0 1px 0 #DEE4EE"
  },
  "footer": {
    "style": "minimal",
    "tone": "soft"
  },
  "responsive": {
    "h1Mobile": 38
  }
},
{
  "id": "bm-daw",
  "name": "Daw",
  "note": "بطريقة Spotlight: معرض داكن — أسود عميق، وسائط ضخمة، زرار أبيض وهدوء مسرحي.",
  "ink": "#F2F2F0",
  "muted": "#A8A8A4",
  "line": "#2A2A2A",
  "paper": "#0B0B0B",
  "card": "#141414",
  "soft": "#1C1C1C",
  "accent": "#F5F5F0",
  "accentInk": "#0B0B0B",
  "radius": 2,
  "gutter": 32,
  "maxWidth": 1600,
  "font": "\"Inter\", \"IBM Plex Sans Arabic\", system-ui, -apple-system, sans-serif",
  "fontDisplay": "\"Bricolage Grotesque\", \"IBM Plex Sans Arabic\", system-ui, -apple-system, sans-serif",
  "h1": {
    "size": 88,
    "line": 0.94,
    "weight": 600,
    "letter": "-0.035em"
  },
  "h2": {
    "size": 40,
    "line": 1.06,
    "weight": 600,
    "letter": "-0.01em"
  },
  "h3": {
    "size": 29,
    "line": 1.2,
    "weight": 600,
    "letter": "0",
    "transform": "none"
  },
  "h4": {
    "size": 23,
    "line": 1.28,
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
    "size": 11,
    "weight": 600,
    "letter": "0.2em",
    "transform": "uppercase"
  },
  "body": {
    "size": 16,
    "line": 1.7
  },
  "header": "band",
  "hero": "band",
  "button": {
    "radius": 2,
    "weight": 600,
    "transform": "uppercase"
  },
  "grid": {
    "ratio": "1 / 1",
    "min": 400
  },
  "mode": "dark",
  "space": {
    "xs": 6,
    "sm": 12,
    "md": 22,
    "lg": 36,
    "xl": 60,
    "section": 96
  },
  "shadow": {
    "card": "none",
    "hover": "0 12px 28px rgba(242,242,240,.12)",
    "header": "0 1px 0 #2A2A2A"
  },
  "footer": {
    "style": "statement",
    "tone": "ink"
  },
  "responsive": {
    "h1Mobile": 52
  }
},
{
  "id": "bm-numuw",
  "name": "Numuw",
  "note": "بطريقة Rise: اشتراكات ونمو — أبيض نظيف وأخضر زمردي، كروت مرتّبة وثقة.",
  "ink": "#0F1F1A",
  "muted": "#5B6F68",
  "line": "#DDE7E2",
  "paper": "#FBFDFC",
  "card": "#FEFEFE",
  "soft": "#EFF6F3",
  "accent": "#047857",
  "accentInk": "#FFFFFF",
  "radius": 12,
  "gutter": 24,
  "maxWidth": 1320,
  "font": "\"Manrope\", \"IBM Plex Sans Arabic\", system-ui, sans-serif",
  "fontDisplay": "\"Manrope\", \"IBM Plex Sans Arabic\", system-ui, sans-serif",
  "h1": {
    "size": 60,
    "line": 1.05,
    "weight": 700,
    "letter": "-0.025em"
  },
  "h2": {
    "size": 32,
    "line": 1.14,
    "weight": 700,
    "letter": "-0.01em"
  },
  "h3": {
    "size": 23,
    "line": 1.2,
    "weight": 700,
    "letter": "0",
    "transform": "none"
  },
  "h4": {
    "size": 19,
    "line": 1.28,
    "weight": 700,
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
    "size": 11,
    "weight": 700,
    "letter": "0.06em",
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
    "ratio": "4 / 3",
    "min": 260
  },
  "mode": "light",
  "space": {
    "xs": 4,
    "sm": 10,
    "md": 18,
    "lg": 28,
    "xl": 44,
    "section": 72
  },
  "shadow": {
    "card": "0 2px 8px rgba(15,31,26,.06)",
    "hover": "0 12px 28px rgba(15,31,26,.12)",
    "header": "0 1px 0 #DDE7E2"
  },
  "footer": {
    "style": "columns",
    "tone": "soft"
  },
  "responsive": {
    "h1Mobile": 40
  }
},
{
  "id": "bm-nabda",
  "name": "Nabda",
  "note": "بطريقة Impulse: عرض وضغط وقت — أحمر وردي حاد على أبيض، عنوان ثقيل وزرار مدوّر.",
  "ink": "#1A0E0C",
  "muted": "#6B4A45",
  "line": "#F3D9D5",
  "paper": "#FFFCFB",
  "card": "#FFFEFE",
  "soft": "#FFEDEA",
  "accent": "#E11D48",
  "accentInk": "#FFFFFF",
  "radius": 8,
  "gutter": 20,
  "maxWidth": 1320,
  "font": "\"Bricolage Grotesque\", \"IBM Plex Sans Arabic\", system-ui, -apple-system, sans-serif",
  "fontDisplay": "\"Bricolage Grotesque\", \"IBM Plex Sans Arabic\", system-ui, -apple-system, sans-serif",
  "h1": {
    "size": 68,
    "line": 0.98,
    "weight": 800,
    "letter": "-0.03em"
  },
  "h2": {
    "size": 38,
    "line": 1.06,
    "weight": 800,
    "letter": "-0.01em"
  },
  "h3": {
    "size": 27,
    "line": 1.2,
    "weight": 800,
    "letter": "0",
    "transform": "none"
  },
  "h4": {
    "size": 22,
    "line": 1.28,
    "weight": 800,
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
    "size": 11,
    "weight": 800,
    "letter": "1.4px",
    "transform": "uppercase"
  },
  "body": {
    "size": 16,
    "line": 1.6
  },
  "header": "band",
  "hero": "mosaic",
  "button": {
    "radius": 999,
    "weight": 800,
    "transform": "uppercase"
  },
  "grid": {
    "ratio": "1 / 1",
    "min": 230
  },
  "mode": "light",
  "space": {
    "xs": 4,
    "sm": 8,
    "md": 14,
    "lg": 24,
    "xl": 40,
    "section": 64
  },
  "shadow": {
    "card": "0 2px 8px rgba(26,14,12,.06)",
    "hover": "0 12px 28px rgba(26,14,12,.12)",
    "header": "0 1px 0 #F3D9D5"
  },
  "footer": {
    "style": "columns",
    "tone": "soft"
  },
  "responsive": {
    "h1Mobile": 46
  }
},
{
  "id": "bm-waqar",
  "name": "Waqar",
  "note": "بطريقة Prestige: فخم ورصين — أخضر ليلي غامق، نحاسي هادي، سيرِف ومساحات واسعة.",
  "ink": "#F3EFE4",
  "muted": "#A9AE9F",
  "line": "#2A3A31",
  "paper": "#0F1A15",
  "card": "#16241D",
  "soft": "#1D2E26",
  "accent": "#C8A15A",
  "accentInk": "#0F1A15",
  "radius": 2,
  "gutter": 38,
  "maxWidth": 1440,
  "font": "\"IBM Plex Sans Arabic\", system-ui, -apple-system, sans-serif",
  "fontDisplay": "\"Playfair Display\", \"Alexandria\", serif",
  "h1": {
    "size": 74,
    "line": 1.0,
    "weight": 400,
    "letter": "-0.02em"
  },
  "h2": {
    "size": 36,
    "line": 1.14,
    "weight": 400,
    "letter": "-0.01em"
  },
  "h3": {
    "size": 26,
    "line": 1.2,
    "weight": 400,
    "letter": "0",
    "transform": "none"
  },
  "h4": {
    "size": 21,
    "line": 1.28,
    "weight": 400,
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
    "letter": "2.6px",
    "transform": "uppercase"
  },
  "body": {
    "size": 15,
    "line": 1.8
  },
  "header": "centered",
  "hero": "split",
  "button": {
    "radius": 2,
    "weight": 600,
    "transform": "uppercase"
  },
  "grid": {
    "ratio": "3 / 4",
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
    "card": "none",
    "hover": "0 12px 28px rgba(243,239,228,.12)",
    "header": "0 1px 0 #2A3A31"
  },
  "footer": {
    "style": "statement",
    "tone": "ink"
  },
  "responsive": {
    "h1Mobile": 50
  }
},
{
  "id": "bm-makhzan",
  "name": "Makhzan",
  "note": "بطريقة Warehouse: كتالوج كبير — كروت صغيرة، صفوف كتير، كفاءة قبل أي زينة.",
  "ink": "#1B2430",
  "muted": "#5C6A7A",
  "line": "#DCE3EA",
  "paper": "#F7F9FB",
  "card": "#FCFDFE",
  "soft": "#EEF2F6",
  "accent": "#0B5FFF",
  "accentInk": "#FFFFFF",
  "radius": 4,
  "gutter": 16,
  "maxWidth": 1680,
  "font": "\"Inter\", \"IBM Plex Sans Arabic\", system-ui, -apple-system, sans-serif",
  "fontDisplay": "\"Inter\", \"IBM Plex Sans Arabic\", system-ui, -apple-system, sans-serif",
  "h1": {
    "size": 48,
    "line": 1.1,
    "weight": 700,
    "letter": "-0.02em"
  },
  "h2": {
    "size": 28,
    "line": 1.2,
    "weight": 700,
    "letter": "-0.01em"
  },
  "h3": {
    "size": 20,
    "line": 1.2,
    "weight": 700,
    "letter": "0",
    "transform": "none"
  },
  "h4": {
    "size": 18,
    "line": 1.28,
    "weight": 700,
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
    "size": 11,
    "weight": 600,
    "letter": "0.06em",
    "transform": "none"
  },
  "body": {
    "size": 15,
    "line": 1.6
  },
  "header": "thin",
  "hero": "band",
  "button": {
    "radius": 4,
    "weight": 600,
    "transform": "none"
  },
  "grid": {
    "ratio": "1 / 1",
    "min": 180
  },
  "mode": "light",
  "space": {
    "xs": 4,
    "sm": 6,
    "md": 12,
    "lg": 18,
    "xl": 28,
    "section": 52
  },
  "shadow": {
    "card": "none",
    "hover": "0 12px 28px rgba(27,36,48,.12)",
    "header": "0 1px 0 #DCE3EA"
  },
  "footer": {
    "style": "columns",
    "tone": "soft"
  },
  "responsive": {
    "h1Mobile": 34
  }
},
{
  "id": "bm-harka",
  "name": "Harka",
  "note": "بطريقة Motion: حركة وبنفسج — استدارة كبيرة، عنوان ثقيل وتباين عالي مع إحساس ديناميكي.",
  "ink": "#0B0B0F",
  "muted": "#6B6B78",
  "line": "#E4E4EA",
  "paper": "#FDFDFD",
  "card": "#F8F8FC",
  "soft": "#EFEFF7",
  "accent": "#7C3AED",
  "accentInk": "#FFFFFF",
  "radius": 20,
  "gutter": 24,
  "maxWidth": 1400,
  "font": "\"Poppins\", \"IBM Plex Sans Arabic\", system-ui, sans-serif",
  "fontDisplay": "\"Bricolage Grotesque\", \"IBM Plex Sans Arabic\", system-ui, -apple-system, sans-serif",
  "h1": {
    "size": 76,
    "line": 0.96,
    "weight": 800,
    "letter": "-0.03em"
  },
  "h2": {
    "size": 40,
    "line": 1.04,
    "weight": 800,
    "letter": "-0.01em"
  },
  "h3": {
    "size": 29,
    "line": 1.2,
    "weight": 800,
    "letter": "0",
    "transform": "none"
  },
  "h4": {
    "size": 23,
    "line": 1.28,
    "weight": 800,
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
    "size": 11,
    "weight": 700,
    "letter": "1.2px",
    "transform": "uppercase"
  },
  "body": {
    "size": 16,
    "line": 1.7
  },
  "header": "band",
  "hero": "split",
  "button": {
    "radius": 999,
    "weight": 700,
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
    "lg": 30,
    "xl": 48,
    "section": 80
  },
  "shadow": {
    "card": "0 2px 8px rgba(11,11,15,.06)",
    "hover": "0 12px 28px rgba(11,11,15,.12)",
    "header": "0 1px 0 #E4E4EA"
  },
  "footer": {
    "style": "minimal",
    "tone": "ink"
  },
  "responsive": {
    "h1Mobile": 50
  }
},
{
  "id": "bm-sadma",
  "name": "Sadma",
  "note": "بطريقة Impact: صوت عالي — كهرماني حاد على أبيض وأسود، عنوان ضخم وبلوكات حادة وصفر استدارة.",
  "ink": "#0A0A0A",
  "muted": "#4A4A4A",
  "line": "#E2E2E2",
  "paper": "#FDFDFD",
  "card": "#FAFAFA",
  "soft": "#FFF7D6",
  "accent": "#B45309",
  "accentInk": "#FFFFFF",
  "radius": 0,
  "gutter": 18,
  "maxWidth": 1500,
  "font": "\"Montserrat\", \"IBM Plex Sans Arabic\", system-ui, sans-serif",
  "fontDisplay": "\"Bricolage Grotesque\", \"IBM Plex Sans Arabic\", system-ui, -apple-system, sans-serif",
  "h1": {
    "size": 96,
    "line": 0.9,
    "weight": 900,
    "letter": "-0.045em"
  },
  "h2": {
    "size": 44,
    "line": 1.0,
    "weight": 900,
    "letter": "-0.01em"
  },
  "h3": {
    "size": 32,
    "line": 1.2,
    "weight": 900,
    "letter": "0",
    "transform": "none"
  },
  "h4": {
    "size": 26,
    "line": 1.28,
    "weight": 900,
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
    "size": 11,
    "weight": 900,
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
    "radius": 0,
    "weight": 900,
    "transform": "uppercase"
  },
  "grid": {
    "ratio": "3 / 4",
    "min": 220
  },
  "mode": "light",
  "space": {
    "xs": 4,
    "sm": 8,
    "md": 12,
    "lg": 20,
    "xl": 34,
    "section": 60
  },
  "shadow": {
    "card": "none",
    "hover": "0 12px 28px rgba(10,10,10,.12)",
    "header": "0 1px 0 #E2E2E2"
  },
  "footer": {
    "style": "minimal",
    "tone": "ink"
  },
  "responsive": {
    "h1Mobile": 58
  }
},
{
  "id": "bm-bath",
  "name": "Bath",
  "note": "بطريقة Broadcast: بث وميديا — سليت داكن، سماوي كهربي، عرض واسع وكروت 16:9.",
  "ink": "#EDF2F7",
  "muted": "#9AA7B4",
  "line": "#26313D",
  "paper": "#0C1319",
  "card": "#131C24",
  "soft": "#18232C",
  "accent": "#22D3EE",
  "accentInk": "#06232A",
  "radius": 4,
  "gutter": 24,
  "maxWidth": 1600,
  "font": "\"Inter\", \"IBM Plex Sans Arabic\", system-ui, -apple-system, sans-serif",
  "fontDisplay": "\"Bricolage Grotesque\", \"IBM Plex Sans Arabic\", system-ui, -apple-system, sans-serif",
  "h1": {
    "size": 70,
    "line": 1.0,
    "weight": 700,
    "letter": "-0.03em"
  },
  "h2": {
    "size": 36,
    "line": 1.1,
    "weight": 700,
    "letter": "-0.01em"
  },
  "h3": {
    "size": 26,
    "line": 1.2,
    "weight": 700,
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
    "letter": "1.4px",
    "transform": "uppercase"
  },
  "body": {
    "size": 16,
    "line": 1.65
  },
  "header": "band",
  "hero": "band",
  "button": {
    "radius": 4,
    "weight": 700,
    "transform": "uppercase"
  },
  "grid": {
    "ratio": "16 / 9",
    "min": 280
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
    "card": "none",
    "hover": "0 12px 28px rgba(237,242,247,.12)",
    "header": "0 1px 0 #26313D"
  },
  "footer": {
    "style": "columns",
    "tone": "ink"
  },
  "responsive": {
    "h1Mobile": 46
  }
},
{
  "id": "bm-saltana",
  "name": "Saltana",
  "note": "بطريقة Empire: سلطنة — بنفسجي ملكي وذهبي، سيرِف كبير وهيدر في النص.",
  "ink": "#F5EFE2",
  "muted": "#B9AF98",
  "line": "#2E2A3A",
  "paper": "#14101F",
  "card": "#1C1730",
  "soft": "#241E3A",
  "accent": "#D4AF37",
  "accentInk": "#14101F",
  "radius": 2,
  "gutter": 32,
  "maxWidth": 1360,
  "font": "\"IBM Plex Sans Arabic\", system-ui, -apple-system, sans-serif",
  "fontDisplay": "\"Playfair Display\", \"Alexandria\", serif",
  "h1": {
    "size": 76,
    "line": 1.0,
    "weight": 400,
    "letter": "-0.02em"
  },
  "h2": {
    "size": 38,
    "line": 1.12,
    "weight": 400,
    "letter": "-0.01em"
  },
  "h3": {
    "size": 27,
    "line": 1.2,
    "weight": 400,
    "letter": "0",
    "transform": "none"
  },
  "h4": {
    "size": 22,
    "line": 1.28,
    "weight": 400,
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
    "letter": "2.8px",
    "transform": "uppercase"
  },
  "body": {
    "size": 16,
    "line": 1.8
  },
  "header": "centered",
  "hero": "reverse",
  "button": {
    "radius": 2,
    "weight": 600,
    "transform": "uppercase"
  },
  "grid": {
    "ratio": "4 / 5",
    "min": 280
  },
  "mode": "dark",
  "space": {
    "xs": 6,
    "sm": 12,
    "md": 22,
    "lg": 36,
    "xl": 58,
    "section": 96
  },
  "shadow": {
    "card": "none",
    "hover": "0 12px 28px rgba(245,239,226,.12)",
    "header": "0 1px 0 #2E2A3A"
  },
  "footer": {
    "style": "statement",
    "tone": "ink"
  },
  "responsive": {
    "h1Mobile": 50
  }
},
{
  "id": "bm-salsala",
  "name": "Salsala",
  "note": "بطريقة Streamline: تقني سلس — رمادي فاتح، أزرق واحد، خطوط نظيفة وصفر ضجيج.",
  "ink": "#101828",
  "muted": "#5B667A",
  "line": "#E4E7EC",
  "paper": "#FAFBFC",
  "card": "#FDFEFE",
  "soft": "#F2F4F7",
  "accent": "#1E3A8A",
  "accentInk": "#FFFFFF",
  "radius": 10,
  "gutter": 24,
  "maxWidth": 1280,
  "font": "\"Manrope\", \"IBM Plex Sans Arabic\", system-ui, sans-serif",
  "fontDisplay": "\"Manrope\", \"IBM Plex Sans Arabic\", system-ui, sans-serif",
  "h1": {
    "size": 58,
    "line": 1.06,
    "weight": 600,
    "letter": "-0.025em"
  },
  "h2": {
    "size": 32,
    "line": 1.16,
    "weight": 600,
    "letter": "-0.01em"
  },
  "h3": {
    "size": 23,
    "line": 1.2,
    "weight": 600,
    "letter": "0",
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
    "weight": 600,
    "letter": "0.08em",
    "transform": "uppercase"
  },
  "body": {
    "size": 16,
    "line": 1.7
  },
  "header": "thin",
  "hero": "split",
  "button": {
    "radius": 8,
    "weight": 600,
    "transform": "none"
  },
  "grid": {
    "ratio": "4 / 5",
    "min": 240
  },
  "mode": "light",
  "space": {
    "xs": 4,
    "sm": 8,
    "md": 16,
    "lg": 28,
    "xl": 44,
    "section": 72
  },
  "shadow": {
    "card": "0 2px 8px rgba(16,24,40,.06)",
    "hover": "0 12px 28px rgba(16,24,40,.12)",
    "header": "0 1px 0 #E4E7EC"
  },
  "footer": {
    "style": "columns",
    "tone": "soft"
  },
  "responsive": {
    "h1Mobile": 40
  }
},
{
  "id": "bm-kahrba",
  "name": "Kahrba",
  "note": "بطريقة Hyper: ستريت وطاقة — أحمر كهربي على رمادي فاتح، أحرف كابيتال وصفر استدارة.",
  "ink": "#111111",
  "muted": "#5A5A5A",
  "line": "#DEDEDE",
  "paper": "#F4F4F2",
  "card": "#FBFBFA",
  "soft": "#EAEAE7",
  "accent": "#D92D00",
  "accentInk": "#FFFFFF",
  "radius": 0,
  "gutter": 20,
  "maxWidth": 1500,
  "font": "\"Bricolage Grotesque\", \"IBM Plex Sans Arabic\", system-ui, -apple-system, sans-serif",
  "fontDisplay": "\"Bricolage Grotesque\", \"IBM Plex Sans Arabic\", system-ui, -apple-system, sans-serif",
  "h1": {
    "size": 84,
    "line": 0.92,
    "weight": 800,
    "letter": "-0.04em"
  },
  "h2": {
    "size": 42,
    "line": 1.0,
    "weight": 800,
    "letter": "-0.01em"
  },
  "h3": {
    "size": 30,
    "line": 1.2,
    "weight": 800,
    "letter": "0",
    "transform": "none"
  },
  "h4": {
    "size": 24,
    "line": 1.28,
    "weight": 800,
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
    "radius": 0,
    "weight": 800,
    "transform": "uppercase"
  },
  "grid": {
    "ratio": "4 / 3",
    "min": 260
  },
  "mode": "light",
  "space": {
    "xs": 4,
    "sm": 8,
    "md": 14,
    "lg": 22,
    "xl": 38,
    "section": 64
  },
  "shadow": {
    "card": "none",
    "hover": "0 12px 28px rgba(17,17,17,.12)",
    "header": "0 1px 0 #DEDEDE"
  },
  "footer": {
    "style": "minimal",
    "tone": "ink"
  },
  "responsive": {
    "h1Mobile": 54
  }
},
{
  "id": "bm-mafhoom",
  "name": "Mafhoom",
  "note": "بطريقة Concept: كونسبت ستور — رملي هادي، تيل غامق، سيرِف وصفر استدارة.",
  "ink": "#14161A",
  "muted": "#63666C",
  "line": "#DED9CF",
  "paper": "#F6F3EC",
  "card": "#FFFDF8",
  "soft": "#EDE8DE",
  "accent": "#115E59",
  "accentInk": "#FFFFFF",
  "radius": 0,
  "gutter": 32,
  "maxWidth": 1360,
  "font": "\"IBM Plex Sans Arabic\", system-ui, -apple-system, sans-serif",
  "fontDisplay": "\"Playfair Display\", \"Alexandria\", serif",
  "h1": {
    "size": 66,
    "line": 1.04,
    "weight": 500,
    "letter": "-0.025em"
  },
  "h2": {
    "size": 34,
    "line": 1.14,
    "weight": 500,
    "letter": "-0.01em"
  },
  "h3": {
    "size": 24,
    "line": 1.2,
    "weight": 500,
    "letter": "0",
    "transform": "none"
  },
  "h4": {
    "size": 20,
    "line": 1.28,
    "weight": 500,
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
    "weight": 600,
    "letter": "0.2em",
    "transform": "uppercase"
  },
  "body": {
    "size": 16,
    "line": 1.75
  },
  "header": "thin",
  "hero": "stacked",
  "button": {
    "radius": 0,
    "weight": 600,
    "transform": "uppercase"
  },
  "grid": {
    "ratio": "1 / 1",
    "min": 300
  },
  "mode": "light",
  "space": {
    "xs": 6,
    "sm": 12,
    "md": 20,
    "lg": 32,
    "xl": 52,
    "section": 92
  },
  "shadow": {
    "card": "none",
    "hover": "0 12px 28px rgba(20,22,26,.12)",
    "header": "0 1px 0 #DED9CF"
  },
  "footer": {
    "style": "statement",
    "tone": "paper"
  },
  "responsive": {
    "h1Mobile": 44
  }
},
{
  "id": "bm-tawazun",
  "name": "Tawazun",
  "note": "بطريقة Symmetry: توازن وتقني — أبيض، سماوي واحد، هيدر في النص وجريد متساوي.",
  "ink": "#0F172A",
  "muted": "#5A6B84",
  "line": "#DEE6F0",
  "paper": "#FDFDFD",
  "card": "#FBFDFF",
  "soft": "#F1F6FB",
  "accent": "#0369A1",
  "accentInk": "#FFFFFF",
  "radius": 4,
  "gutter": 24,
  "maxWidth": 1280,
  "font": "\"Manrope\", \"IBM Plex Sans Arabic\", system-ui, sans-serif",
  "fontDisplay": "\"Manrope\", \"IBM Plex Sans Arabic\", system-ui, sans-serif",
  "h1": {
    "size": 54,
    "line": 1.08,
    "weight": 600,
    "letter": "-0.02em"
  },
  "h2": {
    "size": 30,
    "line": 1.16,
    "weight": 600,
    "letter": "-0.01em"
  },
  "h3": {
    "size": 22,
    "line": 1.2,
    "weight": 600,
    "letter": "0",
    "transform": "none"
  },
  "h4": {
    "size": 18,
    "line": 1.28,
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
    "size": 11,
    "weight": 600,
    "letter": "0.1em",
    "transform": "uppercase"
  },
  "body": {
    "size": 16,
    "line": 1.7
  },
  "header": "centered",
  "hero": "split",
  "button": {
    "radius": 4,
    "weight": 600,
    "transform": "none"
  },
  "grid": {
    "ratio": "1 / 1",
    "min": 240
  },
  "mode": "light",
  "space": {
    "xs": 4,
    "sm": 8,
    "md": 16,
    "lg": 26,
    "xl": 42,
    "section": 68
  },
  "shadow": {
    "card": "none",
    "hover": "0 12px 28px rgba(15,23,42,.12)",
    "header": "0 1px 0 #DEE6F0"
  },
  "footer": {
    "style": "columns",
    "tone": "soft"
  },
  "responsive": {
    "h1Mobile": 36
  }
},
{
  "id": "bm-rih",
  "name": "Rih",
  "note": "بطريقة Eurus: رياضي خفيف — كحلي عميق وزيتوني، جريد أفقي وحركة بصرية.",
  "ink": "#0A1A2F",
  "muted": "#55677F",
  "line": "#DCE4EE",
  "paper": "#FCFDFE",
  "card": "#FEFEFF",
  "soft": "#EEF3F8",
  "accent": "#3F6212",
  "accentInk": "#FFFFFF",
  "radius": 8,
  "gutter": 22,
  "maxWidth": 1460,
  "font": "\"Inter\", \"IBM Plex Sans Arabic\", system-ui, -apple-system, sans-serif",
  "fontDisplay": "\"Bricolage Grotesque\", \"IBM Plex Sans Arabic\", system-ui, -apple-system, sans-serif",
  "h1": {
    "size": 64,
    "line": 1.02,
    "weight": 700,
    "letter": "-0.03em"
  },
  "h2": {
    "size": 34,
    "line": 1.1,
    "weight": 700,
    "letter": "-0.01em"
  },
  "h3": {
    "size": 24,
    "line": 1.2,
    "weight": 700,
    "letter": "0",
    "transform": "none"
  },
  "h4": {
    "size": 20,
    "line": 1.28,
    "weight": 700,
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
    "size": 11,
    "weight": 700,
    "letter": "0.12em",
    "transform": "uppercase"
  },
  "body": {
    "size": 16,
    "line": 1.65
  },
  "header": "thin",
  "hero": "reverse",
  "button": {
    "radius": 8,
    "weight": 700,
    "transform": "uppercase"
  },
  "grid": {
    "ratio": "4 / 3",
    "min": 240
  },
  "mode": "light",
  "space": {
    "xs": 4,
    "sm": 10,
    "md": 16,
    "lg": 26,
    "xl": 44,
    "section": 72
  },
  "shadow": {
    "card": "0 2px 8px rgba(10,26,47,.06)",
    "hover": "0 12px 28px rgba(10,26,47,.12)",
    "header": "0 1px 0 #DCE4EE"
  },
  "footer": {
    "style": "minimal",
    "tone": "soft"
  },
  "responsive": {
    "h1Mobile": 42
  }
},
{
  "id": "bm-naim",
  "name": "Naim",
  "note": "بطريقة Sleek: ناعم وهادئ — أبيض دافي وسليت، خطوط رفيعة ومساحات واسعة.",
  "ink": "#15181C",
  "muted": "#5E6670",
  "line": "#E2E6EA",
  "paper": "#FDFDFC",
  "card": "#FEFEFE",
  "soft": "#F2F4F6",
  "accent": "#334155",
  "accentInk": "#FFFFFF",
  "radius": 4,
  "gutter": 28,
  "maxWidth": 1400,
  "font": "\"Inter\", \"IBM Plex Sans Arabic\", system-ui, -apple-system, sans-serif",
  "fontDisplay": "\"Inter\", \"IBM Plex Sans Arabic\", system-ui, -apple-system, sans-serif",
  "h1": {
    "size": 62,
    "line": 1.06,
    "weight": 500,
    "letter": "-0.025em"
  },
  "h2": {
    "size": 32,
    "line": 1.14,
    "weight": 500,
    "letter": "-0.01em"
  },
  "h3": {
    "size": 23,
    "line": 1.2,
    "weight": 500,
    "letter": "0",
    "transform": "none"
  },
  "h4": {
    "size": 19,
    "line": 1.28,
    "weight": 500,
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
    "size": 11,
    "weight": 500,
    "letter": "0.12em",
    "transform": "uppercase"
  },
  "body": {
    "size": 15,
    "line": 1.75
  },
  "header": "thin",
  "hero": "split",
  "button": {
    "radius": 2,
    "weight": 500,
    "transform": "none"
  },
  "grid": {
    "ratio": "4 / 5",
    "min": 250
  },
  "mode": "light",
  "space": {
    "xs": 4,
    "sm": 10,
    "md": 18,
    "lg": 30,
    "xl": 48,
    "section": 80
  },
  "shadow": {
    "card": "none",
    "hover": "0 12px 28px rgba(21,24,28,.12)",
    "header": "0 1px 0 #E2E6EA"
  },
  "footer": {
    "style": "minimal",
    "tone": "soft"
  },
  "responsive": {
    "h1Mobile": 40
  }
},
{
  "id": "bm-leek",
  "name": "Leek",
  "note": "بطريقة Be Yours: هدايا وشخصي — كريمي دافي ونبيتي غامق، استدارة ١٤ ودود.",
  "ink": "#241A18",
  "muted": "#6E5A55",
  "line": "#EADDD6",
  "paper": "#FDF9F4",
  "card": "#FEFDFB",
  "soft": "#F7EDE6",
  "accent": "#7F1D1D",
  "accentInk": "#FFFFFF",
  "radius": 14,
  "gutter": 24,
  "maxWidth": 1360,
  "font": "\"IBM Plex Sans Arabic\", system-ui, -apple-system, sans-serif",
  "fontDisplay": "\"Bricolage Grotesque\", \"IBM Plex Sans Arabic\", system-ui, -apple-system, sans-serif",
  "h1": {
    "size": 60,
    "line": 1.06,
    "weight": 700,
    "letter": "-0.02em"
  },
  "h2": {
    "size": 34,
    "line": 1.12,
    "weight": 700,
    "letter": "-0.01em"
  },
  "h3": {
    "size": 24,
    "line": 1.2,
    "weight": 700,
    "letter": "0",
    "transform": "none"
  },
  "h4": {
    "size": 20,
    "line": 1.28,
    "weight": 700,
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
    "size": 11,
    "weight": 700,
    "letter": "0.06em",
    "transform": "none"
  },
  "body": {
    "size": 16,
    "line": 1.7
  },
  "header": "centered",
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
    "md": 18,
    "lg": 28,
    "xl": 46,
    "section": 76
  },
  "shadow": {
    "card": "0 2px 8px rgba(36,26,24,.06)",
    "hover": "0 12px 28px rgba(36,26,24,.12)",
    "header": "0 1px 0 #EADDD6"
  },
  "footer": {
    "style": "columns",
    "tone": "soft"
  },
  "responsive": {
    "h1Mobile": 42
  }
},
{
  "id": "bm-markaz",
  "name": "Markaz",
  "note": "بطريقة Focal: منتج واحد بطل — أبيض، عنوان ١١٠px، كارت ضخم وصفر تشتيت.",
  "ink": "#0A0A0A",
  "muted": "#5C5C5C",
  "line": "#E5E5E5",
  "paper": "#FDFDFD",
  "card": "#FAFAFA",
  "soft": "#F4F4F4",
  "accent": "#0F2E4D",
  "accentInk": "#FFFFFF",
  "radius": 0,
  "gutter": 32,
  "maxWidth": 1500,
  "font": "\"Bricolage Grotesque\", \"IBM Plex Sans Arabic\", system-ui, -apple-system, sans-serif",
  "fontDisplay": "\"Bricolage Grotesque\", \"IBM Plex Sans Arabic\", system-ui, -apple-system, sans-serif",
  "h1": {
    "size": 110,
    "line": 0.9,
    "weight": 600,
    "letter": "-0.045em"
  },
  "h2": {
    "size": 40,
    "line": 1.05,
    "weight": 600,
    "letter": "-0.01em"
  },
  "h3": {
    "size": 29,
    "line": 1.2,
    "weight": 600,
    "letter": "0",
    "transform": "none"
  },
  "h4": {
    "size": 23,
    "line": 1.28,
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
    "size": 11,
    "weight": 600,
    "letter": "0.18em",
    "transform": "uppercase"
  },
  "body": {
    "size": 17,
    "line": 1.7
  },
  "header": "centered",
  "hero": "stacked",
  "button": {
    "radius": 0,
    "weight": 600,
    "transform": "none"
  },
  "grid": {
    "ratio": "1 / 1",
    "min": 420
  },
  "mode": "light",
  "space": {
    "xs": 8,
    "sm": 14,
    "md": 24,
    "lg": 40,
    "xl": 68,
    "section": 120
  },
  "shadow": {
    "card": "none",
    "hover": "0 12px 28px rgba(10,10,10,.12)",
    "header": "0 1px 0 #E5E5E5"
  },
  "footer": {
    "style": "minimal",
    "tone": "paper"
  },
  "responsive": {
    "h1Mobile": 56
  }
},
{
  "id": "bm-dahsha",
  "name": "Dahsha",
  "note": "بطريقة Wonder: أطفال ومرح — سماوي وياسمين، استدارة ٢٨ وألوان مبهجة.",
  "ink": "#12232A",
  "muted": "#4F6B75",
  "line": "#D6E8EE",
  "paper": "#FFFDF7",
  "card": "#FFFEFC",
  "soft": "#FFF7D6",
  "accent": "#155E75",
  "accentInk": "#FFFFFF",
  "radius": 24,
  "gutter": 20,
  "maxWidth": 1360,
  "font": "\"Baloo Bhaijaan 2\", \"IBM Plex Sans Arabic\", system-ui, sans-serif",
  "fontDisplay": "\"Bricolage Grotesque\", \"IBM Plex Sans Arabic\", system-ui, -apple-system, sans-serif",
  "h1": {
    "size": 64,
    "line": 1.02,
    "weight": 800,
    "letter": "-0.02em"
  },
  "h2": {
    "size": 36,
    "line": 1.08,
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
    "weight": 800,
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
    "size": 12,
    "weight": 800,
    "letter": "0.04em",
    "transform": "none"
  },
  "body": {
    "size": 17,
    "line": 1.7
  },
  "header": "centered",
  "hero": "mosaic",
  "button": {
    "radius": 999,
    "weight": 800,
    "transform": "none"
  },
  "grid": {
    "ratio": "4 / 3",
    "min": 200
  },
  "mode": "light",
  "space": {
    "xs": 6,
    "sm": 12,
    "md": 20,
    "lg": 30,
    "xl": 48,
    "section": 76
  },
  "shadow": {
    "card": "0 2px 8px rgba(18,35,42,.06)",
    "hover": "0 12px 28px rgba(18,35,42,.12)",
    "header": "0 1px 0 #D6E8EE"
  },
  "footer": {
    "style": "columns",
    "tone": "soft"
  },
  "responsive": {
    "h1Mobile": 46
  }
},
{
  "id": "bm-sharara",
  "name": "Sharara",
  "note": "بطريقة Ignite: عروض وحرق أسعار — قرمزي غامق، كروت كثيفة وصفر استدارة.",
  "ink": "#1A0F12",
  "muted": "#6B4B50",
  "line": "#F0D9DD",
  "paper": "#FFFBFA",
  "card": "#FFFEFD",
  "soft": "#FDEBEE",
  "accent": "#9F1239",
  "accentInk": "#FFFFFF",
  "radius": 6,
  "gutter": 20,
  "maxWidth": 1440,
  "font": "\"Bricolage Grotesque\", \"IBM Plex Sans Arabic\", system-ui, -apple-system, sans-serif",
  "fontDisplay": "\"Bricolage Grotesque\", \"IBM Plex Sans Arabic\", system-ui, -apple-system, sans-serif",
  "h1": {
    "size": 72,
    "line": 0.98,
    "weight": 800,
    "letter": "-0.03em"
  },
  "h2": {
    "size": 38,
    "line": 1.04,
    "weight": 800,
    "letter": "-0.01em"
  },
  "h3": {
    "size": 27,
    "line": 1.2,
    "weight": 800,
    "letter": "0",
    "transform": "none"
  },
  "h4": {
    "size": 22,
    "line": 1.28,
    "weight": 800,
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
    "size": 11,
    "weight": 800,
    "letter": "1.2px",
    "transform": "uppercase"
  },
  "body": {
    "size": 16,
    "line": 1.6
  },
  "header": "band",
  "hero": "band",
  "button": {
    "radius": 6,
    "weight": 800,
    "transform": "uppercase"
  },
  "grid": {
    "ratio": "1 / 1",
    "min": 210
  },
  "mode": "light",
  "space": {
    "xs": 4,
    "sm": 8,
    "md": 14,
    "lg": 22,
    "xl": 38,
    "section": 64
  },
  "shadow": {
    "card": "none",
    "hover": "0 12px 28px rgba(26,15,18,.12)",
    "header": "0 1px 0 #F0D9DD"
  },
  "footer": {
    "style": "columns",
    "tone": "soft"
  },
  "responsive": {
    "h1Mobile": 48
  }
},
{
  "id": "bm-kaab",
  "name": "Kaab",
  "note": "بطريقة Stiletto: أزياء نسائية — وردي داكن على أبيض وردي، سيرِف وحواف حادة.",
  "ink": "#1C1216",
  "muted": "#6E5560",
  "line": "#EFDCE2",
  "paper": "#FDF8F7",
  "card": "#FEFDFC",
  "soft": "#F9EDF0",
  "accent": "#9D174D",
  "accentInk": "#FFFFFF",
  "radius": 0,
  "gutter": 22,
  "maxWidth": 1240,
  "font": "\"IBM Plex Sans Arabic\", system-ui, -apple-system, sans-serif",
  "fontDisplay": "\"Playfair Display\", \"Alexandria\", serif",
  "h1": {
    "size": 66,
    "line": 1.04,
    "weight": 400,
    "letter": "-0.025em"
  },
  "h2": {
    "size": 34,
    "line": 1.14,
    "weight": 400,
    "letter": "-0.01em"
  },
  "h3": {
    "size": 24,
    "line": 1.2,
    "weight": 400,
    "letter": "0",
    "transform": "none"
  },
  "h4": {
    "size": 20,
    "line": 1.28,
    "weight": 400,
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
    "weight": 600,
    "letter": "0.22em",
    "transform": "uppercase"
  },
  "body": {
    "size": 16,
    "line": 1.75
  },
  "header": "centered",
  "hero": "reverse",
  "button": {
    "radius": 0,
    "weight": 500,
    "transform": "uppercase"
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
    "lg": 28,
    "xl": 46,
    "section": 74
  },
  "shadow": {
    "card": "none",
    "hover": "0 12px 28px rgba(28,18,22,.12)",
    "header": "0 1px 0 #EFDCE2"
  },
  "footer": {
    "style": "statement",
    "tone": "paper"
  },
  "responsive": {
    "h1Mobile": 44
  }
},
{
  "id": "bm-haswa",
  "name": "Haswa",
  "note": "بطريقة Pebble: ناعم ودافي — ورق دافي، استدارة ١٨ وأسود هادي، صفر زخرفة.",
  "ink": "#211E1A",
  "muted": "#6B655C",
  "line": "#E7E1D7",
  "paper": "#FAF8F4",
  "card": "#FDFDFB",
  "soft": "#F2EDE5",
  "accent": "#2F2A26",
  "accentInk": "#FAF8F4",
  "radius": 18,
  "gutter": 28,
  "maxWidth": 1380,
  "font": "\"Manrope\", \"IBM Plex Sans Arabic\", system-ui, sans-serif",
  "fontDisplay": "\"Manrope\", \"IBM Plex Sans Arabic\", system-ui, sans-serif",
  "h1": {
    "size": 64,
    "line": 1.05,
    "weight": 600,
    "letter": "-0.02em"
  },
  "h2": {
    "size": 32,
    "line": 1.14,
    "weight": 600,
    "letter": "-0.01em"
  },
  "h3": {
    "size": 23,
    "line": 1.2,
    "weight": 600,
    "letter": "0",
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
    "weight": 600,
    "letter": "0.1em",
    "transform": "uppercase"
  },
  "body": {
    "size": 16,
    "line": 1.75
  },
  "header": "thin",
  "hero": "split",
  "button": {
    "radius": 999,
    "weight": 600,
    "transform": "none"
  },
  "grid": {
    "ratio": "4 / 5",
    "min": 270
  },
  "mode": "light",
  "space": {
    "xs": 4,
    "sm": 10,
    "md": 18,
    "lg": 30,
    "xl": 48,
    "section": 84
  },
  "shadow": {
    "card": "0 2px 8px rgba(33,30,26,.06)",
    "hover": "0 12px 28px rgba(33,30,26,.12)",
    "header": "0 1px 0 #E7E1D7"
  },
  "footer": {
    "style": "minimal",
    "tone": "soft"
  },
  "responsive": {
    "h1Mobile": 42
  }
},
{
  "id": "bm-aqsa",
  "name": "Aqsa",
  "note": "بطريقة Maximize: أكبر عدد منتجات — سليت هادي، كروت صغيرة وأسعار واضحة.",
  "ink": "#1E293B",
  "muted": "#5D6B7D",
  "line": "#DDE3EA",
  "paper": "#F6F7F9",
  "card": "#FCFCFD",
  "soft": "#EDF1F5",
  "accent": "#1E293B",
  "accentInk": "#FFFFFF",
  "radius": 6,
  "gutter": 18,
  "maxWidth": 1680,
  "font": "\"Inter\", \"IBM Plex Sans Arabic\", system-ui, -apple-system, sans-serif",
  "fontDisplay": "\"Inter\", \"IBM Plex Sans Arabic\", system-ui, -apple-system, sans-serif",
  "h1": {
    "size": 44,
    "line": 1.1,
    "weight": 700,
    "letter": "-0.01em"
  },
  "h2": {
    "size": 26,
    "line": 1.2,
    "weight": 700,
    "letter": "-0.01em"
  },
  "h3": {
    "size": 20,
    "line": 1.2,
    "weight": 700,
    "letter": "0",
    "transform": "none"
  },
  "h4": {
    "size": 18,
    "line": 1.28,
    "weight": 700,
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
    "size": 11,
    "weight": 700,
    "letter": "0.04em",
    "transform": "none"
  },
  "body": {
    "size": 14,
    "line": 1.6
  },
  "header": "thin",
  "hero": "band",
  "button": {
    "radius": 6,
    "weight": 700,
    "transform": "none"
  },
  "grid": {
    "ratio": "1 / 1",
    "min": 180
  },
  "mode": "light",
  "space": {
    "xs": 4,
    "sm": 6,
    "md": 12,
    "lg": 18,
    "xl": 30,
    "section": 52
  },
  "shadow": {
    "card": "none",
    "hover": "0 12px 28px rgba(30,41,59,.12)",
    "header": "0 1px 0 #DDE3EA"
  },
  "footer": {
    "style": "columns",
    "tone": "soft"
  },
  "responsive": {
    "h1Mobile": 32
  }
},
{
  "id": "bm-makan",
  "name": "Makan",
  "note": "بطريقة Venue: فعاليات وأماكن — كريمي وبنفسجي غامق، جريد أفقي واسع واستدارة ١٦.",
  "ink": "#1B1410",
  "muted": "#6A5A4E",
  "line": "#EADFD3",
  "paper": "#FBF7F2",
  "card": "#FFFDFA",
  "soft": "#F4EAE0",
  "accent": "#4C1D95",
  "accentInk": "#FFFFFF",
  "radius": 16,
  "gutter": 26,
  "maxWidth": 1400,
  "font": "\"Bricolage Grotesque\", \"IBM Plex Sans Arabic\", system-ui, -apple-system, sans-serif",
  "fontDisplay": "\"Bricolage Grotesque\", \"IBM Plex Sans Arabic\", system-ui, -apple-system, sans-serif",
  "h1": {
    "size": 62,
    "line": 1.04,
    "weight": 700,
    "letter": "-0.02em"
  },
  "h2": {
    "size": 34,
    "line": 1.1,
    "weight": 700,
    "letter": "-0.01em"
  },
  "h3": {
    "size": 24,
    "line": 1.2,
    "weight": 700,
    "letter": "0",
    "transform": "none"
  },
  "h4": {
    "size": 20,
    "line": 1.28,
    "weight": 700,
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
    "size": 11,
    "weight": 700,
    "letter": "0.06em",
    "transform": "uppercase"
  },
  "body": {
    "size": 16,
    "line": 1.7
  },
  "header": "centered",
  "hero": "band",
  "button": {
    "radius": 12,
    "weight": 700,
    "transform": "none"
  },
  "grid": {
    "ratio": "3 / 2",
    "min": 300
  },
  "mode": "light",
  "space": {
    "xs": 4,
    "sm": 10,
    "md": 18,
    "lg": 30,
    "xl": 48,
    "section": 80
  },
  "shadow": {
    "card": "0 2px 8px rgba(27,20,16,.06)",
    "hover": "0 12px 28px rgba(27,20,16,.12)",
    "header": "0 1px 0 #EADFD3"
  },
  "footer": {
    "style": "columns",
    "tone": "soft"
  },
  "responsive": {
    "h1Mobile": 42
  }
},
{
  "id": "bm-tali",
  "name": "Tali",
  "note": "بطريقة Avante: أفانت جارد — خرسانة رمادية وصدأ، عنوان ١٠٠px وصفر استدارة.",
  "ink": "#101010",
  "muted": "#5E5B55",
  "line": "#DCD8D0",
  "paper": "#F2F0EB",
  "card": "#FAFAF8",
  "soft": "#E8E5DE",
  "accent": "#7C2D12",
  "accentInk": "#FFFFFF",
  "radius": 0,
  "gutter": 34,
  "maxWidth": 1500,
  "font": "\"Bricolage Grotesque\", \"IBM Plex Sans Arabic\", system-ui, -apple-system, sans-serif",
  "fontDisplay": "\"Bricolage Grotesque\", \"IBM Plex Sans Arabic\", system-ui, -apple-system, sans-serif",
  "h1": {
    "size": 100,
    "line": 0.92,
    "weight": 600,
    "letter": "-0.04em"
  },
  "h2": {
    "size": 42,
    "line": 1.05,
    "weight": 600,
    "letter": "-0.01em"
  },
  "h3": {
    "size": 30,
    "line": 1.2,
    "weight": 600,
    "letter": "0",
    "transform": "none"
  },
  "h4": {
    "size": 24,
    "line": 1.28,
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
    "weight": 600,
    "letter": "0.24em",
    "transform": "uppercase"
  },
  "body": {
    "size": 16,
    "line": 1.7
  },
  "header": "thin",
  "hero": "stacked",
  "button": {
    "radius": 0,
    "weight": 600,
    "transform": "uppercase"
  },
  "grid": {
    "ratio": "3 / 4",
    "min": 340
  },
  "mode": "light",
  "space": {
    "xs": 8,
    "sm": 14,
    "md": 24,
    "lg": 40,
    "xl": 68,
    "section": 100
  },
  "shadow": {
    "card": "none",
    "hover": "0 12px 28px rgba(16,16,16,.12)",
    "header": "0 1px 0 #DCD8D0"
  },
  "footer": {
    "style": "statement",
    "tone": "paper"
  },
  "responsive": {
    "h1Mobile": 54
  }
},
{
  "id": "bm-wadi",
  "name": "Wadi",
  "note": "بطريقة Palo Alto: إلكترونيات هادية — أبيض، رمادي فاتح وأسود، تفاصيل صغيرة دقيقة.",
  "ink": "#0B0F14",
  "muted": "#5B6570",
  "line": "#E4E8EC",
  "paper": "#FDFDFD",
  "card": "#FAFBFC",
  "soft": "#F3F5F7",
  "accent": "#111827",
  "accentInk": "#FFFFFF",
  "radius": 2,
  "gutter": 26,
  "maxWidth": 1320,
  "font": "\"Inter\", \"IBM Plex Sans Arabic\", system-ui, -apple-system, sans-serif",
  "fontDisplay": "\"Inter\", \"IBM Plex Sans Arabic\", system-ui, -apple-system, sans-serif",
  "h1": {
    "size": 56,
    "line": 1.08,
    "weight": 500,
    "letter": "-0.02em"
  },
  "h2": {
    "size": 30,
    "line": 1.16,
    "weight": 500,
    "letter": "-0.01em"
  },
  "h3": {
    "size": 22,
    "line": 1.2,
    "weight": 500,
    "letter": "0",
    "transform": "none"
  },
  "h4": {
    "size": 18,
    "line": 1.28,
    "weight": 500,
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
    "size": 11,
    "weight": 500,
    "letter": "0.14em",
    "transform": "uppercase"
  },
  "body": {
    "size": 16,
    "line": 1.7
  },
  "header": "thin",
  "hero": "split",
  "button": {
    "radius": 2,
    "weight": 500,
    "transform": "none"
  },
  "grid": {
    "ratio": "4 / 3",
    "min": 260
  },
  "mode": "light",
  "space": {
    "xs": 4,
    "sm": 10,
    "md": 16,
    "lg": 28,
    "xl": 46,
    "section": 76
  },
  "shadow": {
    "card": "none",
    "hover": "0 12px 28px rgba(11,15,20,.12)",
    "header": "0 1px 0 #E4E8EC"
  },
  "footer": {
    "style": "minimal",
    "tone": "paper"
  },
  "responsive": {
    "h1Mobile": 38
  }
},
{
  "id": "bm-mahali",
  "name": "Mahali",
  "note": "بطريقة Local: متجر الحي — كريمي وأخضر، استدارة ٢٠ وودّ واضح.",
  "ink": "#1D2118",
  "muted": "#5F6757",
  "line": "#E4E6D9",
  "paper": "#FFFBF4",
  "card": "#FFFEFB",
  "soft": "#F1F3E4",
  "accent": "#166534",
  "accentInk": "#FFFFFF",
  "radius": 20,
  "gutter": 22,
  "maxWidth": 1360,
  "font": "\"Baloo Bhaijaan 2\", \"IBM Plex Sans Arabic\", system-ui, sans-serif",
  "fontDisplay": "\"Bricolage Grotesque\", \"IBM Plex Sans Arabic\", system-ui, -apple-system, sans-serif",
  "h1": {
    "size": 60,
    "line": 1.04,
    "weight": 800,
    "letter": "-0.02em"
  },
  "h2": {
    "size": 34,
    "line": 1.1,
    "weight": 800,
    "letter": "-0.01em"
  },
  "h3": {
    "size": 24,
    "line": 1.2,
    "weight": 800,
    "letter": "0",
    "transform": "none"
  },
  "h4": {
    "size": 20,
    "line": 1.28,
    "weight": 800,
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
    "size": 11,
    "weight": 800,
    "letter": "0.04em",
    "transform": "none"
  },
  "body": {
    "size": 16,
    "line": 1.7
  },
  "header": "band",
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
    "xs": 4,
    "sm": 10,
    "md": 18,
    "lg": 28,
    "xl": 44,
    "section": 70
  },
  "shadow": {
    "card": "0 2px 8px rgba(29,33,24,.06)",
    "hover": "0 12px 28px rgba(29,33,24,.12)",
    "header": "0 1px 0 #E4E6D9"
  },
  "footer": {
    "style": "columns",
    "tone": "soft"
  },
  "responsive": {
    "h1Mobile": 42
  }
},
{
  "id": "bm-muassasa",
  "name": "Muassasa",
  "note": "بطريقة Enterprise: شركات وB2B — كحلي داكن، سماوي هادي، كروت معلومات وصفر زخرفة.",
  "ink": "#E8EEF6",
  "muted": "#9BAEC2",
  "line": "#1E3247",
  "paper": "#0B1622",
  "card": "#12202F",
  "soft": "#16283A",
  "accent": "#7DD3FC",
  "accentInk": "#0B1622",
  "radius": 6,
  "gutter": 24,
  "maxWidth": 1440,
  "font": "\"Inter\", \"IBM Plex Sans Arabic\", system-ui, -apple-system, sans-serif",
  "fontDisplay": "\"Inter\", \"IBM Plex Sans Arabic\", system-ui, -apple-system, sans-serif",
  "h1": {
    "size": 52,
    "line": 1.08,
    "weight": 700,
    "letter": "-0.02em"
  },
  "h2": {
    "size": 28,
    "line": 1.18,
    "weight": 700,
    "letter": "-0.01em"
  },
  "h3": {
    "size": 20,
    "line": 1.2,
    "weight": 700,
    "letter": "0",
    "transform": "none"
  },
  "h4": {
    "size": 18,
    "line": 1.28,
    "weight": 700,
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
    "size": 11,
    "weight": 700,
    "letter": "0.06em",
    "transform": "uppercase"
  },
  "body": {
    "size": 15,
    "line": 1.65
  },
  "header": "band",
  "hero": "split",
  "button": {
    "radius": 4,
    "weight": 700,
    "transform": "none"
  },
  "grid": {
    "ratio": "4 / 3",
    "min": 220
  },
  "mode": "dark",
  "space": {
    "xs": 4,
    "sm": 8,
    "md": 14,
    "lg": 22,
    "xl": 36,
    "section": 60
  },
  "shadow": {
    "card": "none",
    "hover": "0 12px 28px rgba(232,238,246,.12)",
    "header": "0 1px 0 #1E3247"
  },
  "footer": {
    "style": "columns",
    "tone": "ink"
  },
  "responsive": {
    "h1Mobile": 34
  }
},
{
  "id": "bm-itlaq",
  "name": "Itlaq",
  "note": "بطريقة Release: إصدارات ودروب — رمادي فاتح وسليت بنفسجي، عنوان ٩٠px وصفر استدارة.",
  "ink": "#0A0A0A",
  "muted": "#5A5A5A",
  "line": "#DDDDDA",
  "paper": "#F4F4F2",
  "card": "#FBFBFA",
  "soft": "#EAEAE7",
  "accent": "#3F3D56",
  "accentInk": "#FFFFFF",
  "radius": 0,
  "gutter": 24,
  "maxWidth": 1520,
  "font": "\"Bricolage Grotesque\", \"IBM Plex Sans Arabic\", system-ui, -apple-system, sans-serif",
  "fontDisplay": "\"Bricolage Grotesque\", \"IBM Plex Sans Arabic\", system-ui, -apple-system, sans-serif",
  "h1": {
    "size": 90,
    "line": 0.92,
    "weight": 700,
    "letter": "-0.04em"
  },
  "h2": {
    "size": 40,
    "line": 1.02,
    "weight": 700,
    "letter": "-0.01em"
  },
  "h3": {
    "size": 29,
    "line": 1.2,
    "weight": 700,
    "letter": "0",
    "transform": "none"
  },
  "h4": {
    "size": 23,
    "line": 1.28,
    "weight": 700,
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
    "size": 11,
    "weight": 700,
    "letter": "0.18em",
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
    "weight": 700,
    "transform": "uppercase"
  },
  "grid": {
    "ratio": "5 / 4",
    "min": 300
  },
  "mode": "light",
  "space": {
    "xs": 6,
    "sm": 12,
    "md": 20,
    "lg": 32,
    "xl": 54,
    "section": 76
  },
  "shadow": {
    "card": "none",
    "hover": "0 12px 28px rgba(10,10,10,.12)",
    "header": "0 1px 0 #DDDDDA"
  },
  "footer": {
    "style": "minimal",
    "tone": "ink"
  },
  "responsive": {
    "h1Mobile": 50
  }
},
{
  "id": "bm-ziyada",
  "name": "Ziyada",
  "note": "بطريقة Xtra: إضافات وأكسسوارات — كريمي وبنفسجي، كروت كثيفة واستدارة ٨.",
  "ink": "#1A1712",
  "muted": "#6B6154",
  "line": "#EDE3D3",
  "paper": "#FFFCF5",
  "card": "#FFFEFC",
  "soft": "#FBF1E1",
  "accent": "#9333EA",
  "accentInk": "#FFFFFF",
  "radius": 8,
  "gutter": 20,
  "maxWidth": 1400,
  "font": "\"Manrope\", \"IBM Plex Sans Arabic\", system-ui, sans-serif",
  "fontDisplay": "\"Bricolage Grotesque\", \"IBM Plex Sans Arabic\", system-ui, -apple-system, sans-serif",
  "h1": {
    "size": 58,
    "line": 1.04,
    "weight": 800,
    "letter": "-0.02em"
  },
  "h2": {
    "size": 32,
    "line": 1.1,
    "weight": 800,
    "letter": "-0.01em"
  },
  "h3": {
    "size": 23,
    "line": 1.2,
    "weight": 800,
    "letter": "0",
    "transform": "none"
  },
  "h4": {
    "size": 19,
    "line": 1.28,
    "weight": 800,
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
    "size": 11,
    "weight": 800,
    "letter": "0.04em",
    "transform": "none"
  },
  "body": {
    "size": 16,
    "line": 1.65
  },
  "header": "thin",
  "hero": "mosaic",
  "button": {
    "radius": 8,
    "weight": 800,
    "transform": "none"
  },
  "grid": {
    "ratio": "1 / 1",
    "min": 200
  },
  "mode": "light",
  "space": {
    "xs": 4,
    "sm": 8,
    "md": 14,
    "lg": 24,
    "xl": 40,
    "section": 64
  },
  "shadow": {
    "card": "0 2px 8px rgba(26,23,18,.06)",
    "hover": "0 12px 28px rgba(26,23,18,.12)",
    "header": "0 1px 0 #EDE3D3"
  },
  "footer": {
    "style": "columns",
    "tone": "soft"
  },
  "responsive": {
    "h1Mobile": 40
  }
},
{
  "id": "bm-khatt",
  "name": "Khatt",
  "note": "بطريقة Pipeline: منتجات تقنية — مخططات رمادية، خطوط رفيعة وكثافة معلومات.",
  "ink": "#0E1B2A",
  "muted": "#586B7E",
  "line": "#D5DEE7",
  "paper": "#F2F5F8",
  "card": "#FAFCFD",
  "soft": "#E8EEF4",
  "accent": "#0E1B2A",
  "accentInk": "#FFFFFF",
  "radius": 0,
  "gutter": 18,
  "maxWidth": 1560,
  "font": "\"Inter\", \"IBM Plex Sans Arabic\", system-ui, -apple-system, sans-serif",
  "fontDisplay": "\"Inter\", \"IBM Plex Sans Arabic\", system-ui, -apple-system, sans-serif",
  "h1": {
    "size": 46,
    "line": 1.1,
    "weight": 700,
    "letter": "-0.015em"
  },
  "h2": {
    "size": 26,
    "line": 1.2,
    "weight": 700,
    "letter": "-0.01em"
  },
  "h3": {
    "size": 20,
    "line": 1.2,
    "weight": 700,
    "letter": "0",
    "transform": "none"
  },
  "h4": {
    "size": 18,
    "line": 1.28,
    "weight": 700,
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
    "letter": "0.1em",
    "transform": "uppercase"
  },
  "body": {
    "size": 14,
    "line": 1.6
  },
  "header": "thin",
  "hero": "band",
  "button": {
    "radius": 0,
    "weight": 600,
    "transform": "uppercase"
  },
  "grid": {
    "ratio": "4 / 3",
    "min": 190
  },
  "mode": "light",
  "space": {
    "xs": 4,
    "sm": 6,
    "md": 12,
    "lg": 18,
    "xl": 30,
    "section": 52
  },
  "shadow": {
    "card": "none",
    "hover": "0 12px 28px rgba(14,27,42,.12)",
    "header": "0 1px 0 #D5DEE7"
  },
  "footer": {
    "style": "columns",
    "tone": "soft"
  },
  "responsive": {
    "h1Mobile": 32
  }
},
{
  "id": "bm-rasif",
  "name": "Rasif",
  "note": "بطريقة Athens: أزياء مينيمال — أبيض هادي، سيرِف صغير وحواف حادة.",
  "ink": "#17161A",
  "muted": "#5F5C63",
  "line": "#E3E1DD",
  "paper": "#FBFBF9",
  "card": "#FEFEFD",
  "soft": "#F1F0EC",
  "accent": "#2E2A2F",
  "accentInk": "#FBFBF9",
  "radius": 0,
  "gutter": 34,
  "maxWidth": 1300,
  "font": "\"IBM Plex Sans Arabic\", system-ui, -apple-system, sans-serif",
  "fontDisplay": "\"Playfair Display\", \"Alexandria\", serif",
  "h1": {
    "size": 68,
    "line": 1.04,
    "weight": 400,
    "letter": "-0.02em"
  },
  "h2": {
    "size": 32,
    "line": 1.16,
    "weight": 400,
    "letter": "-0.01em"
  },
  "h3": {
    "size": 23,
    "line": 1.2,
    "weight": 400,
    "letter": "0",
    "transform": "none"
  },
  "h4": {
    "size": 19,
    "line": 1.28,
    "weight": 400,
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
    "weight": 600,
    "letter": "0.22em",
    "transform": "uppercase"
  },
  "body": {
    "size": 16,
    "line": 1.75
  },
  "header": "centered",
  "hero": "reverse",
  "button": {
    "radius": 0,
    "weight": 500,
    "transform": "uppercase"
  },
  "grid": {
    "ratio": "3 / 4",
    "min": 290
  },
  "mode": "light",
  "space": {
    "xs": 6,
    "sm": 12,
    "md": 22,
    "lg": 36,
    "xl": 58,
    "section": 92
  },
  "shadow": {
    "card": "none",
    "hover": "0 12px 28px rgba(23,22,26,.12)",
    "header": "0 1px 0 #E3E1DD"
  },
  "footer": {
    "style": "minimal",
    "tone": "paper"
  },
  "responsive": {
    "h1Mobile": 44
  }
},
{
  "id": "bm-ghabet",
  "name": "Ghabet",
  "note": "بطريقة Taiga: أوت دور وطبيعة — أخضر غابة على ورق حجري، صور أفقية واسعة.",
  "ink": "#16211A",
  "muted": "#5A675E",
  "line": "#DCE0D6",
  "paper": "#F4F2EC",
  "card": "#FBFAF8",
  "soft": "#E9EDE4",
  "accent": "#1F4D3D",
  "accentInk": "#FFFFFF",
  "radius": 6,
  "gutter": 28,
  "maxWidth": 1460,
  "font": "\"IBM Plex Sans Arabic\", system-ui, -apple-system, sans-serif",
  "fontDisplay": "\"Bricolage Grotesque\", \"IBM Plex Sans Arabic\", system-ui, -apple-system, sans-serif",
  "h1": {
    "size": 64,
    "line": 1.04,
    "weight": 600,
    "letter": "-0.02em"
  },
  "h2": {
    "size": 34,
    "line": 1.12,
    "weight": 600,
    "letter": "-0.01em"
  },
  "h3": {
    "size": 24,
    "line": 1.2,
    "weight": 600,
    "letter": "0",
    "transform": "none"
  },
  "h4": {
    "size": 20,
    "line": 1.28,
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
    "size": 11,
    "weight": 600,
    "letter": "0.1em",
    "transform": "uppercase"
  },
  "body": {
    "size": 16,
    "line": 1.7
  },
  "header": "band",
  "hero": "band",
  "button": {
    "radius": 6,
    "weight": 600,
    "transform": "none"
  },
  "grid": {
    "ratio": "3 / 2",
    "min": 320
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
    "card": "none",
    "hover": "0 12px 28px rgba(22,33,26,.12)",
    "header": "0 1px 0 #DCE0D6"
  },
  "footer": {
    "style": "columns",
    "tone": "ink"
  },
  "responsive": {
    "h1Mobile": 42
  }
},
{
  "id": "bm-rehab",
  "name": "Rehab",
  "note": "بطريقة Expanse: مساحات واسعة — ورق فاتح، عنوان كبير، سكاشن ١٢٠px وجريد أفقي ضخم.",
  "ink": "#131313",
  "muted": "#5C5C5C",
  "line": "#E0E0DC",
  "paper": "#FAFAF8",
  "card": "#FDFDFD",
  "soft": "#F0F0EC",
  "accent": "#131313",
  "accentInk": "#FAFAF8",
  "radius": 4,
  "gutter": 36,
  "maxWidth": 1600,
  "font": "\"Inter\", \"IBM Plex Sans Arabic\", system-ui, -apple-system, sans-serif",
  "fontDisplay": "\"Bricolage Grotesque\", \"IBM Plex Sans Arabic\", system-ui, -apple-system, sans-serif",
  "h1": {
    "size": 80,
    "line": 0.96,
    "weight": 600,
    "letter": "-0.035em"
  },
  "h2": {
    "size": 38,
    "line": 1.06,
    "weight": 600,
    "letter": "-0.01em"
  },
  "h3": {
    "size": 27,
    "line": 1.2,
    "weight": 600,
    "letter": "0",
    "transform": "none"
  },
  "h4": {
    "size": 22,
    "line": 1.28,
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
    "size": 11,
    "weight": 600,
    "letter": "0.16em",
    "transform": "uppercase"
  },
  "body": {
    "size": 17,
    "line": 1.7
  },
  "header": "centered",
  "hero": "band",
  "button": {
    "radius": 4,
    "weight": 600,
    "transform": "none"
  },
  "grid": {
    "ratio": "3 / 2",
    "min": 360
  },
  "mode": "light",
  "space": {
    "xs": 8,
    "sm": 14,
    "md": 24,
    "lg": 40,
    "xl": 68,
    "section": 120
  },
  "shadow": {
    "card": "none",
    "hover": "0 12px 28px rgba(19,19,19,.12)",
    "header": "0 1px 0 #E0E0DC"
  },
  "footer": {
    "style": "minimal",
    "tone": "paper"
  },
  "responsive": {
    "h1Mobile": 48
  }
},
{
  "id": "bm-ashkal",
  "name": "Ashkal",
  "note": "بطريقة Shapes: أشكال وجرافيك — أبيض وفوشيا، أزرار مدوّرة وبلوكات واضحة.",
  "ink": "#111111",
  "muted": "#5A5A5A",
  "line": "#E2E2E2",
  "paper": "#FDFDFD",
  "card": "#FAFAFA",
  "soft": "#F3F3F3",
  "accent": "#A21CAF",
  "accentInk": "#FFFFFF",
  "radius": 16,
  "gutter": 20,
  "maxWidth": 1440,
  "font": "\"Bricolage Grotesque\", \"IBM Plex Sans Arabic\", system-ui, -apple-system, sans-serif",
  "fontDisplay": "\"Bricolage Grotesque\", \"IBM Plex Sans Arabic\", system-ui, -apple-system, sans-serif",
  "h1": {
    "size": 74,
    "line": 0.96,
    "weight": 800,
    "letter": "-0.035em"
  },
  "h2": {
    "size": 38,
    "line": 1.04,
    "weight": 800,
    "letter": "-0.01em"
  },
  "h3": {
    "size": 27,
    "line": 1.2,
    "weight": 800,
    "letter": "0",
    "transform": "none"
  },
  "h4": {
    "size": 22,
    "line": 1.28,
    "weight": 800,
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
    "size": 11,
    "weight": 800,
    "letter": "0.08em",
    "transform": "uppercase"
  },
  "body": {
    "size": 16,
    "line": 1.65
  },
  "header": "band",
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
    "md": 16,
    "lg": 26,
    "xl": 44,
    "section": 68
  },
  "shadow": {
    "card": "0 2px 8px rgba(17,17,17,.06)",
    "hover": "0 12px 28px rgba(17,17,17,.12)",
    "header": "0 1px 0 #E2E2E2"
  },
  "footer": {
    "style": "minimal",
    "tone": "ink"
  },
  "responsive": {
    "h1Mobile": 50
  }
},
{
  "id": "bm-jazb",
  "name": "Jazb",
  "note": "بطريقة Allure: عطور وجاذبية — أسود وردي هادي، صورة كبيرة وإحساس فخم.",
  "ink": "#F2E9E4",
  "muted": "#B9A49C",
  "line": "#332A27",
  "paper": "#121011",
  "card": "#1A1617",
  "soft": "#221C1D",
  "accent": "#E8B4B8",
  "accentInk": "#121011",
  "radius": 8,
  "gutter": 30,
  "maxWidth": 1340,
  "font": "\"IBM Plex Sans Arabic\", system-ui, -apple-system, sans-serif",
  "fontDisplay": "\"Playfair Display\", \"Alexandria\", serif",
  "h1": {
    "size": 74,
    "line": 1.0,
    "weight": 400,
    "letter": "-0.02em"
  },
  "h2": {
    "size": 36,
    "line": 1.12,
    "weight": 400,
    "letter": "-0.01em"
  },
  "h3": {
    "size": 26,
    "line": 1.2,
    "weight": 400,
    "letter": "0",
    "transform": "none"
  },
  "h4": {
    "size": 21,
    "line": 1.28,
    "weight": 400,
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
    "weight": 600,
    "letter": "0.24em",
    "transform": "uppercase"
  },
  "body": {
    "size": 16,
    "line": 1.8
  },
  "header": "centered",
  "hero": "band",
  "button": {
    "radius": 8,
    "weight": 500,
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
    "xl": 58,
    "section": 96
  },
  "shadow": {
    "card": "0 2px 8px rgba(242,233,228,.06)",
    "hover": "0 12px 28px rgba(242,233,228,.12)",
    "header": "0 1px 0 #332A27"
  },
  "footer": {
    "style": "statement",
    "tone": "ink"
  },
  "responsive": {
    "h1Mobile": 48
  }
},
{
  "id": "bm-iman",
  "name": "Iman",
  "note": "بطريقة Faith: هدوء وقيم — ورق كريمي، أخضر عميق وسيرِف، قراءة مريحة.",
  "ink": "#1C2A24",
  "muted": "#5F6E66",
  "line": "#E2E4DA",
  "paper": "#FBF8F1",
  "card": "#FFFDF8",
  "soft": "#F2EFE4",
  "accent": "#14532D",
  "accentInk": "#FFFFFF",
  "radius": 4,
  "gutter": 30,
  "maxWidth": 1300,
  "font": "\"IBM Plex Sans Arabic\", system-ui, -apple-system, sans-serif",
  "fontDisplay": "\"Playfair Display\", \"Alexandria\", serif",
  "h1": {
    "size": 64,
    "line": 1.06,
    "weight": 400,
    "letter": "-0.02em"
  },
  "h2": {
    "size": 32,
    "line": 1.18,
    "weight": 400,
    "letter": "-0.01em"
  },
  "h3": {
    "size": 23,
    "line": 1.2,
    "weight": 400,
    "letter": "0",
    "transform": "none"
  },
  "h4": {
    "size": 19,
    "line": 1.28,
    "weight": 400,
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
    "weight": 600,
    "letter": "0.18em",
    "transform": "uppercase"
  },
  "body": {
    "size": 17,
    "line": 1.8
  },
  "header": "centered",
  "hero": "split",
  "button": {
    "radius": 2,
    "weight": 500,
    "transform": "uppercase"
  },
  "grid": {
    "ratio": "3 / 4",
    "min": 280
  },
  "mode": "light",
  "space": {
    "xs": 6,
    "sm": 12,
    "md": 20,
    "lg": 32,
    "xl": 52,
    "section": 92
  },
  "shadow": {
    "card": "none",
    "hover": "0 12px 28px rgba(28,42,36,.12)",
    "header": "0 1px 0 #E2E4DA"
  },
  "footer": {
    "style": "columns",
    "tone": "soft"
  },
  "responsive": {
    "h1Mobile": 42
  }
},
{
  "id": "bm-ibda",
  "name": "Ibda",
  "note": "بطريقة Creative: وكالة وإبداع — ورق فاتح، عنوان ضخم ووردي حاد، صفر استدارة.",
  "ink": "#0A0A0A",
  "muted": "#585858",
  "line": "#E0E0DE",
  "paper": "#F5F5F3",
  "card": "#FCFCFB",
  "soft": "#EBEBE8",
  "accent": "#6D28D9",
  "accentInk": "#FFFFFF",
  "radius": 0,
  "gutter": 24,
  "maxWidth": 1440,
  "font": "\"Bricolage Grotesque\", \"IBM Plex Sans Arabic\", system-ui, -apple-system, sans-serif",
  "fontDisplay": "\"Bricolage Grotesque\", \"IBM Plex Sans Arabic\", system-ui, -apple-system, sans-serif",
  "h1": {
    "size": 96,
    "line": 0.9,
    "weight": 700,
    "letter": "-0.045em"
  },
  "h2": {
    "size": 44,
    "line": 1.0,
    "weight": 700,
    "letter": "-0.01em"
  },
  "h3": {
    "size": 32,
    "line": 1.2,
    "weight": 700,
    "letter": "0",
    "transform": "none"
  },
  "h4": {
    "size": 26,
    "line": 1.28,
    "weight": 700,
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
    "size": 11,
    "weight": 700,
    "letter": "0.2em",
    "transform": "uppercase"
  },
  "body": {
    "size": 16,
    "line": 1.7
  },
  "header": "thin",
  "hero": "stacked",
  "button": {
    "radius": 0,
    "weight": 700,
    "transform": "uppercase"
  },
  "grid": {
    "ratio": "4 / 3",
    "min": 400
  },
  "mode": "light",
  "space": {
    "xs": 8,
    "sm": 14,
    "md": 24,
    "lg": 40,
    "xl": 66,
    "section": 104
  },
  "shadow": {
    "card": "none",
    "hover": "0 12px 28px rgba(10,10,10,.12)",
    "header": "0 1px 0 #E0E0DE"
  },
  "footer": {
    "style": "statement",
    "tone": "paper"
  },
  "responsive": {
    "h1Mobile": 54
  }
},
{
  "id": "bm-rafah",
  "name": "Rafah",
  "note": "بطريقة Luxe: لكشري فاتح — عاجي ونحاسي، سيرِف وحواف حادة ومساحات فخمة.",
  "ink": "#1A1713",
  "muted": "#6B6153",
  "line": "#E6DFD1",
  "paper": "#FBF9F4",
  "card": "#FEFDFB",
  "soft": "#F3EEE4",
  "accent": "#8A6A3B",
  "accentInk": "#FFFFFF",
  "radius": 0,
  "gutter": 34,
  "maxWidth": 1340,
  "font": "\"IBM Plex Sans Arabic\", system-ui, -apple-system, sans-serif",
  "fontDisplay": "\"Playfair Display\", \"Alexandria\", serif",
  "h1": {
    "size": 72,
    "line": 1.02,
    "weight": 400,
    "letter": "-0.025em"
  },
  "h2": {
    "size": 34,
    "line": 1.14,
    "weight": 400,
    "letter": "-0.01em"
  },
  "h3": {
    "size": 24,
    "line": 1.2,
    "weight": 400,
    "letter": "0",
    "transform": "none"
  },
  "h4": {
    "size": 20,
    "line": 1.28,
    "weight": 400,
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
    "weight": 600,
    "letter": "0.24em",
    "transform": "uppercase"
  },
  "body": {
    "size": 16,
    "line": 1.8
  },
  "header": "centered",
  "hero": "split",
  "button": {
    "radius": 0,
    "weight": 500,
    "transform": "uppercase"
  },
  "grid": {
    "ratio": "3 / 4",
    "min": 300
  },
  "mode": "light",
  "space": {
    "xs": 6,
    "sm": 12,
    "md": 22,
    "lg": 36,
    "xl": 60,
    "section": 100
  },
  "shadow": {
    "card": "none",
    "hover": "0 12px 28px rgba(26,23,19,.12)",
    "header": "0 1px 0 #E6DFD1"
  },
  "footer": {
    "style": "statement",
    "tone": "paper"
  },
  "responsive": {
    "h1Mobile": 46
  }
},
{
  "id": "bm-qimma",
  "name": "Qimma",
  "note": "بطريقة Ultra: بريميوم داكن — أسود عميق وكهرماني، سيرِف/سنس هجين ومساحات فخمة.",
  "ink": "#F4F4F5",
  "muted": "#A1A1AA",
  "line": "#27272A",
  "paper": "#0C0C0E",
  "card": "#141417",
  "soft": "#1A1A1E",
  "accent": "#F59E0B",
  "accentInk": "#0C0C0E",
  "radius": 2,
  "gutter": 30,
  "maxWidth": 1400,
  "font": "\"Manrope\", \"IBM Plex Sans Arabic\", system-ui, sans-serif",
  "fontDisplay": "\"Bricolage Grotesque\", \"IBM Plex Sans Arabic\", system-ui, -apple-system, sans-serif",
  "h1": {
    "size": 78,
    "line": 0.96,
    "weight": 700,
    "letter": "-0.03em"
  },
  "h2": {
    "size": 36,
    "line": 1.08,
    "weight": 700,
    "letter": "-0.01em"
  },
  "h3": {
    "size": 26,
    "line": 1.2,
    "weight": 700,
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
    "letter": "0.16em",
    "transform": "uppercase"
  },
  "body": {
    "size": 16,
    "line": 1.7
  },
  "header": "band",
  "hero": "reverse",
  "button": {
    "radius": 2,
    "weight": 700,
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
    "section": 92
  },
  "shadow": {
    "card": "none",
    "hover": "0 12px 28px rgba(244,244,245,.12)",
    "header": "0 1px 0 #27272A"
  },
  "footer": {
    "style": "statement",
    "tone": "ink"
  },
  "responsive": {
    "h1Mobile": 48
  }
},
{
  "id": "bm-hajm",
  "name": "Hajm",
  "note": "بطريقة Volume: كتالوج ضخم — ورق فاتح، كروت ١٧٠px، أصغر عنوان وأكثف شبكة.",
  "ink": "#14140F",
  "muted": "#5C5C55",
  "line": "#E0E0DA",
  "paper": "#F7F7F5",
  "card": "#FCFCFC",
  "soft": "#EFEFEA",
  "accent": "#1F2937",
  "accentInk": "#FFFFFF",
  "radius": 2,
  "gutter": 16,
  "maxWidth": 1680,
  "font": "\"Inter\", \"IBM Plex Sans Arabic\", system-ui, -apple-system, sans-serif",
  "fontDisplay": "\"Inter\", \"IBM Plex Sans Arabic\", system-ui, -apple-system, sans-serif",
  "h1": {
    "size": 40,
    "line": 1.12,
    "weight": 700,
    "letter": "-0.01em"
  },
  "h2": {
    "size": 24,
    "line": 1.2,
    "weight": 700,
    "letter": "-0.01em"
  },
  "h3": {
    "size": 20,
    "line": 1.2,
    "weight": 700,
    "letter": "0",
    "transform": "none"
  },
  "h4": {
    "size": 18,
    "line": 1.28,
    "weight": 700,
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
    "letter": "0.04em",
    "transform": "none"
  },
  "body": {
    "size": 14,
    "line": 1.55
  },
  "header": "thin",
  "hero": "band",
  "button": {
    "radius": 2,
    "weight": 600,
    "transform": "none"
  },
  "grid": {
    "ratio": "4 / 3",
    "min": 170
  },
  "mode": "light",
  "space": {
    "xs": 4,
    "sm": 6,
    "md": 10,
    "lg": 16,
    "xl": 26,
    "section": 44
  },
  "shadow": {
    "card": "none",
    "hover": "0 12px 28px rgba(20,20,15,.12)",
    "header": "0 1px 0 #E0E0DA"
  },
  "footer": {
    "style": "minimal",
    "tone": "soft"
  },
  "responsive": {
    "h1Mobile": 30
  }
},
{
  "id": "bm-tayar",
  "name": "Tayar",
  "note": "بطريقة Vontx: إلكترونيات كاملة العرض — أسود وأحمر، جريد كثيف، صور مربعة بدون حدود ولا ظل، أسعار حمرا.",
  "ink": "#111214",
  "muted": "#6A6E75",
  "line": "#DDDDDD",
  "paper": "#FDFDFD",
  "card": "#FEFEFE",
  "soft": "#F7F7F8",
  "accent": "#C8102E",
  "accentInk": "#FFFFFF",
  "radius": 10,
  "gutter": 24,
  "maxWidth": 1920,
  "font": "\"IBM Plex Sans Arabic\", system-ui, -apple-system, sans-serif",
  "fontDisplay": "\"IBM Plex Sans Arabic\", system-ui, -apple-system, sans-serif",
  "h1": {
    "size": 37,
    "line": 1.4,
    "weight": 600,
    "letter": "-0.01em"
  },
  "h2": {
    "size": 34,
    "line": 1.15,
    "weight": 900,
    "letter": "-0.01em"
  },
  "h3": {
    "size": 24,
    "line": 1.2,
    "weight": 900,
    "letter": "0",
    "transform": "none"
  },
  "h4": {
    "size": 20,
    "line": 1.28,
    "weight": 900,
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
    "size": 12,
    "weight": 700,
    "letter": "0.02em",
    "transform": "none"
  },
  "body": {
    "size": 13,
    "line": 1.7
  },
  "header": "band",
  "hero": "band",
  "button": {
    "radius": 5,
    "weight": 400,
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
    "section": 56
  },
  "shadow": {
    "card": "0 2px 8px rgba(17,18,20,.06)",
    "hover": "0 12px 28px rgba(17,18,20,.12)",
    "header": "0 1px 0 #DDDDDD"
  },
  "footer": {
    "style": "columns",
    "tone": "ink"
  },
  "responsive": {
    "h1Mobile": 26
  },
  "priceAccent": true
}
];

export const BM_LIBRARY_IDS = BM_LIBRARY.map((t) => t.id);
