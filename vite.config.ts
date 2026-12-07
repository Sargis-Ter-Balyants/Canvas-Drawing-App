import { defineConfig, loadEnv } from "vite";

export default defineConfig(({ mode }) => {
  const { VITE_PUBLIC_URL: publicUrl } = loadEnv(mode, ".", "VITE_PUBLIC_URL");
  return {
    base: "./",
    plugins: [
      {
        name: "canvas-studio-public-metadata",
        transformIndexHtml() {
          if (!publicUrl) return;
          const site = new URL(
            publicUrl.endsWith("/") ? publicUrl : publicUrl + "/",
          );
          if (!["https:", "http:"].includes(site.protocol))
            throw new Error("VITE_PUBLIC_URL must use HTTP or HTTPS.");
          const properties = {
            "og:url": site.href,
            "og:image": new URL("brand/social-preview.jpg", site).href,
            "og:image:width": "1200",
            "og:image:height": "630",
            "og:image:alt":
              "Canvas Studio with the Quiet Orbit illustration open in the editor",
          };
          return Object.entries(properties).map(([property, content]) => ({
            tag: "meta",
            attrs: { property, content },
            injectTo: "head",
          }));
        },
      },
    ],
  };
});
