// المانيفست اللي المتصفح بيقراه عشان يعرض «تثبيت التطبيق».
//
// Next بيولّده من الملف ده ويخدمه على `/manifest.webmanifest` بنوع `application/manifest+json` —
// يعني مفيش ملف ساكن ممكن النوع بتاعه يغلط، وده أول شرط للتثبيت على أندرويد.
import type { MetadataRoute } from "next";
import { APP_TAGLINE_AR, PRODUCT_NAME } from "@/lib/config";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: PRODUCT_NAME,
    short_name: PRODUCT_NAME,
    description: APP_TAGLINE_AR,
    lang: "ar",
    dir: "rtl",
    start_url: "/dashboard",
    scope: "/",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#00674d",
    categories: ["business", "productivity"],
    // كل مسار هنا لازم يكون ملف موجود فعلًا ويرد 200، وإلا كروم بيرفض التثبيت.
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512-maskable.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "الداشبورد", short_name: "الداشبورد", url: "/dashboard" },
      { name: "الأوردرات", short_name: "الأوردرات", url: "/orders" },
      { name: "الإشعارات", short_name: "الإشعارات", url: "/notifications" },
    ],
  };
}
