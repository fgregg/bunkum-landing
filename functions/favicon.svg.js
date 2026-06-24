// Cloudflare Pages Function for the /favicon.svg route.
//
// Serves a freshly generated unicursal dead-end labyrinth, using the SAME
// generator as the page's footer mark (../public/labyrinth.js). Favicons render
// standalone (no CSS context), so we pass an explicit stroke colour instead of
// currentColor.
//
// Note: browsers cache favicons aggressively, so in practice the icon varies per
// new visitor / cache-bust rather than literally every request. `no-store` keeps
// the edge from caching one shared maze for everyone.
import { labyrinthSVG } from "../public/labyrinth.js";

export const onRequestGet = () => {
  const svg = labyrinthSVG({ coarse: 3, weight: 6.4, color: "#c1121f" });
  return new Response(svg, {
    headers: {
      "content-type": "image/svg+xml; charset=utf-8",
      "cache-control": "no-store",
    },
  });
};
