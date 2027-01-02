// مكتبة ثيمات Brandmind — تصاميمنا إحنا، مبنية على نفس عقد الثيمات اللي المحرر
// والمتجر بيقروا منه (نفس الحقول بالحرف). ملف مستقل: مفيش أي تعديل على الثيمات
// الموجودة، والـid بادئ بـbm- عشان ميتعارضش مع حاجة.
//
// الـ٦٣ ثيم في `lib/theme/library.ts`، والملف ده بيضيفهم على اللي قبله: `m` بتفضل زي ما هي
// (صفر تعديل على ثيم موجود)، والجديد بيتضاف بالـid بتاعه. تكرار الـid بيوقف التحميل بدل ما
// يخبّي ثيم ورا ثيم.
import { BM_LIBRARY as LIBRARY_63 } from "@/lib/theme/library";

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
  "card": "#FFFEFB",
  "soft": "#EAF2E8",
  "accent": "#2F6B4F",
  "accentInk": "#FFFEFB",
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
  "paper": "#FFFEFB",
  "card": "#FBFDFE",
  "soft": "#F2F7FA",
  "accent": "#0F6D8C",
  "accentInk": "#FFFEFB",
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
  "card": "#FFFEFB",
  "soft": "#F2EEE4",
  "accent": "#1F3A93",
  "accentInk": "#FFFEFB",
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
  "card": "#FFFEFB",
  "soft": "#FCEFE0",
  "accent": "#C2410C",
  "accentInk": "#FFFEFB",
  "radius": 14,
  "gutter": 22,
  "maxWidth": 1400,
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
  "card": "#FFFEFB",
  "soft": "#ECEBE6",
  "accent": "#3B2BE0",
  "accentInk": "#FFFEFB",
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
  "paper": "#FFFEFB",
  "card": "#F7F8FA",
  "soft": "#EDF0F4",
  "accent": "#1D4ED8",
  "accentInk": "#FFFEFB",
  "radius": 2,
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
    "ratio": "1 / 1",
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
  "id": "bm-nabda",
  "name": "Nabda",
  "note": "بطريقة Impulse: عرض وضغط وقت — أحمر وردي حاد على أبيض، عنوان ثقيل وزرار مدوّر.",
  "ink": "#1A0E0C",
  "muted": "#6B4A45",
  "line": "#F3D9D5",
  "paper": "#FFFCFB",
  "card": "#FFFEFB",
  "soft": "#FFEDEA",
  "accent": "#E11D48",
  "accentInk": "#FFFEFB",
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
  "gutter": 32,
  "maxWidth": 1360,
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
  "card": "#FFFEFB",
  "soft": "#EEF2F6",
  "accent": "#0B5FFF",
  "accentInk": "#FFFEFB",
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
  "paper": "#FFFEFB",
  "card": "#F8F8FC",
  "soft": "#EFEFF7",
  "accent": "#7C3AED",
  "accentInk": "#FFFEFB",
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
  "paper": "#FFFEFB",
  "card": "#FAFAFA",
  "soft": "#FFF7D6",
  "accent": "#B45309",
  "accentInk": "#FFFEFB",
  "radius": 4,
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
    "ratio": "1 / 1",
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
  "card": "#FFFEFB",
  "soft": "#F2F4F7",
  "accent": "#0B3FBF",
  "accentInk": "#FFFEFB",
  "radius": 6,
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
  "id": "bm-tayar",
  "name": "Tayar",
  "note": "بطريقة Vontx: إلكترونيات كاملة العرض — أسود وأحمر، جريد كثيف، صور مربعة بدون حدود ولا ظل، أسعار حمرا.",
  "ink": "#111214",
  "muted": "#6A6E75",
  "line": "#DDDDDD",
  "paper": "#FFFEFB",
  "card": "#FFFEFB",
  "soft": "#F7F7F8",
  "accent": "#C8102E",
  "accentInk": "#FFFEFB",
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

/**
 * الـ٦٣ اللي من المكتبة **بتحل محل** نسخة الـ١٩ اللي كانت هنا (نفس الـid، تصميم أحدث)، والـ٤٤
 * الجداد بيتضافوا في الآخر. الترتيب بيحفظ مكان القديم، فاللي التاجر شايفه مابيتحركش.
 * الـid المتكرر **جوه المكتبة نفسها** بيوقف التحميل بدل ما يخبّي ثيم ورا ثيم.
 */
const BY_ID = new Map(BM_LIBRARY.map((t) => [t.id, t] as const));
for (const t of LIBRARY_63) BY_ID.set(t.id, t);
const MERGED = [...BY_ID.values()];
const DUPLICATE = LIBRARY_63.map((t) => t.id).filter((id, at, all) => all.indexOf(id) !== at);
if (DUPLICATE.length) throw new Error(`مكتبة الثيمات فيها id مكرر: ${DUPLICATE.join(", ")}`);

export const BM_LIBRARY_IDS = MERGED.map((t) => t.id);
export const BM_LIBRARY_ALL = MERGED;
