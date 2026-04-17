import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "ZoeTube",
    short_name: "ZoeTube",
    description: "Parent-controlled YouTube playlists for kids.",
    start_url: "/",
    display: "standalone",
    background_color: "#fff7ec",
    theme_color: "#ff7a18",
    icons: [
      {
        src: "/icon?size=192",
        sizes: "192x192",
        type: "image/png"
      },
      {
        src: "/icon?size=512",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable"
      }
    ]
  };
}
