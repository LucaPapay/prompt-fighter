import { setTimeout as delay } from "node:timers/promises";

export async function demoBuild(instructions: string, signal: AbortSignal,
  update: (reply: string, html?: string) => void) {
  const dark = /dark|dunkel|schwarz/i.test(instructions);
  const color = /rot|\bred\b/i.test(instructions) ? "#c24132"
    : /grün|green/i.test(instructions) ? "#08795a" : "#3457c8";
  const large = /groß|gross|large|big/i.test(instructions);
  const animated = /anim|beweg|motion/i.test(instructions);
  const reset = /reset|neustart|neu starten/i.test(instructions);
  const html = `<!doctype html><html lang="de"><meta charset="utf-8">
  <style>
    body{font: ${large ? 19 : 15}px system-ui;text-align:center;max-width:390px;margin:12px auto;padding:0 12px;
      background:${dark ? "#151820" : "#fafafa"};color:${dark ? "white" : "#172035"}}
    h1{font-size:1.55em}button{font:inherit;border:0;border-radius:9px;padding:.55em .85em;background:${color};color:white;cursor:pointer}
    ${animated ? "@keyframes appear{from{transform:translateY(12px);opacity:0}}body{animation:appear .5s}" : ""}
  </style><body><h1>Demo</h1>
    <button id="count">0</button>
    <script>
      const counter = document.getElementById("count");
      counter.onclick = () => { counter.textContent = Number(counter.textContent) + 1 };
    </script>
  ${reset ? '<button id="restart">Neustart</button><script>document.getElementById("restart").onclick=()=>location.reload()</script>' : ""}</body></html>`;
  const layout = html.replace(/<script>[\s\S]*?<\/script>/g, "");
  update("Ich erstelle die Vorschau.", layout.replace(/<style>[\s\S]*?<\/style>/, ""));
  await delay(550, undefined, { signal });
  update("Ich passe das Design an.", layout);
  await delay(550, undefined, { signal });
  const features = [dark && "Dunkelmodus", large && "große Schrift", animated && "Animation", reset && "Neustart",
    color === "#08795a" && "Grün", color === "#c24132" && "Rot"].filter(Boolean);
  return { html, reply: features.length ? `Aktiviert wurden ${features.join(", ")}.` : "Die Grundversion ist bereit." };
}
