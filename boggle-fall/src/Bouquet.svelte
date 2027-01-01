<script lang="ts">
  import { createEventDispatcher } from "svelte";
  import {
    SCENE,
    draw,
    flowerNear,
    frame,
    type Bouquet,
    type Lit,
    type Shades,
    type Stem,
  } from "./bouquet";

  export let bouquet: Bouquet;
  export let lit: Lit[] = [];
  export let litOnly = false;
  export let cut: Shades | null = null; // which flowers to fade
  // Zoom in on the flowers there are, rather than keeping every board to scale
  export let fit = false;

  const dispatch = createEventDispatcher<{ pick: Stem }>();
  const REACH = 28; // how far from a flower a tap can land, on screen

  let canvas: HTMLCanvasElement;
  $: [left, top, size] = fit ? frame(bouquet) : [0, 0, SCENE];
  $: if (canvas) paint(bouquet, lit, cut, left, top, size);

  function paint(b: Bouquet, lit: Lit[], cut: Shades | null, left: number, top: number, size: number) {
    let ctx = canvas.getContext("2d");
    if (!ctx) return;
    let scale = canvas.width / size;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(scale, 0, 0, scale, -left * scale, -top * scale);
    draw(ctx, b, lit, litOnly, cut);
  }

  function pick(e: MouseEvent) {
    let box = canvas.getBoundingClientRect();
    let unit = size / box.width;
    let flower = flowerNear(
      bouquet,
      left + (e.clientX - box.left) * unit,
      top + (e.clientY - box.top) * unit,
      REACH * unit
    );
    if (flower) dispatch("pick", flower);
  }
</script>

<!-- svelte-ignore a11y-click-events-have-key-events a11y-no-noninteractive-element-interactions a11y-no-interactive-element-to-noninteractive-role -->
<canvas
  bind:this={canvas}
  width={SCENE}
  height={SCENE}
  role="img"
  aria-label="A bouquet of {bouquet.words.length} words"
  on:click={pick}
/>

<style>
  canvas {
    display: block;
    width: 100%;
    height: 100%;
    -webkit-tap-highlight-color: transparent;
  }
</style>
