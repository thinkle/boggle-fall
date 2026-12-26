import { defineConfig, type Plugin } from "vite";
import { svelte } from "@sveltejs/vite-plugin-svelte";
//import babel from "vite-plugin-babel";

/* Serve /versus locally the way Firebase does with cleanUrls */
function versusUrl(): Plugin {
  return {
    name: "versus-url",
    configureServer(server) {
      server.middlewares.use((req, _res, next) => {
        if (req.url?.replace(/[?#].*/, "") == "/versus") req.url = "/versus.html";
        next();
      });
    },
  };
}

export default defineConfig({
  plugins: [
    svelte(),
    versusUrl(),
    //babel()
    // Currently not so much working :-(
  ],
  build: {
    rollupOptions: { input: ["index.html", "versus.html"] },
  },
});
