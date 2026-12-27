import { defineConfig, type Plugin } from "vite";
import { readFileSync } from "node:fs";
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

function rescue(): Plugin {
  return {
    name: "rescue",
    transformIndexHtml: () => [
      { tag: "script", children: readFileSync("rescue.js", "utf8"), injectTo: "head-prepend" },
    ],
  };
}

export default defineConfig({
  plugins: [
    svelte(),
    versusUrl(),
    rescue(),
    //babel()
    // Currently not so much working :-(
  ],
  build: {
    rollupOptions: { input: ["index.html", "versus.html"] },
  },
});
