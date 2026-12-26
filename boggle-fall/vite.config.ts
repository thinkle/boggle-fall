import { defineConfig } from "vite";
import { svelte } from "@sveltejs/vite-plugin-svelte";
import { versusServer } from "./versus-server";
//import babel from "vite-plugin-babel";

export default defineConfig({
  plugins: [
    svelte(),
    versusServer(),
    //babel()
    // Currently not so much working :-(
  ],
});
