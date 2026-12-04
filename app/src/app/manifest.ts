import type { MetadataRoute } from "next";

/** Lets trainers "install" the app on their phone (PWA). */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "GCC Skills — Trainer Scheduling",
    short_name: "GCC Skills",
    start_url: "/",
    display: "standalone",
    background_color: "#f6f7f9",
    theme_color: "#1d4ed8",
    icons: [{ src: "/favicon.ico", sizes: "any", type: "image/x-icon" }],
  };
}
