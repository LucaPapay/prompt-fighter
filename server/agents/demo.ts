import { setTimeout as delay } from "node:timers/promises";
import type { Task } from "../../shared/game.ts";

// Small interactive fixtures for trying the duel without an API key.
const pages: Record<string, string> = {
  elevator: `
    <h1>Etage <output id="floor">–</output></h1>
    <p>000 führt in den 1.000. Stock.</p>
    <div id="keys" style="display:grid;grid-template-columns:repeat(3,1fr);gap:6px"></div>
    <script>
      let digits = "";
      const enter = digit => {
        if (digits.length === 3) digits = "";
        digits += digit;
        document.querySelector("#floor").value = digits === "000" ? 1000 : digits;
      };
      for (const digit of "1234567890") {
        const button = document.createElement("button");
        button.textContent = digit;
        button.onclick = () => enter(digit);
        document.querySelector("#keys").append(button);
      }
    </script>`,
  "luxury-toaster": `
    <section style="height:180vh">
      <article style="position:sticky;top:15px">
        <h1>Édition 01 · 10.000 €</h1>
        <p>Handpolierter Stahl. Lebenslange Reparatur. Nur 100 Exemplare.</p>
        <div id="toast" style="margin:auto;width:120px;height:95px;border:6px solid #ac723f;border-radius:38% 38% 8% 8%;background:wheat"></div>
        <p>Zum Toasten scrollen ↓</p>
      </article>
    </section>
    <script>
      onscroll = () => {
        const progress = scrollY / (document.documentElement.scrollHeight - innerHeight);
        document.querySelector("#toast").style.background = "hsl(35 85% " + (92 - progress * 48) + "%)";
      }
    </script>`,
  "marble-run": `
    <button id="go">Start</button> <button id="clear">Zurücksetzen</button>
    <p>Klick setzt eine Rampe, ein weiterer dreht sie um.</p>
    <canvas width="300" height="180" style="width:min(100%,300px);display:block;margin:auto;touch-action:none"></canvas>
    <script>
      const canvas = document.querySelector("canvas"), ctx = canvas.getContext("2d");
      let ramps = [], x = 150, y = 8, vx = 0, vy = 0, playing = false;
      canvas.onpointerdown = e => {
        const px = e.offsetX * 300 / canvas.clientWidth, py = e.offsetY * 180 / canvas.clientHeight;
        const old = ramps.find(r => Math.hypot(r.x-px,r.y-py)<18);
        if (old) old.s *= -1; else ramps.push({x:px,y:py,s:1});
      };
      document.querySelector("#go").onclick = () => {x=150;y=8;vx=vy=0;playing=true};
      document.querySelector("#clear").onclick = () => {ramps=[];playing=false;x=150;y=8};
      function tick() {
        ctx.clearRect(0,0,300,180);
        ctx.strokeStyle = ctx.fillStyle = getComputedStyle(document.body).color;
        ctx.lineWidth=4;
        for (const r of ramps) {
          ctx.beginPath();ctx.moveTo(r.x-32,r.y-r.s*10);ctx.lineTo(r.x+32,r.y+r.s*10);ctx.stroke();
          const dy=r.y+r.s*(x-r.x)/3-y;
          if (playing && Math.abs(x-r.x)<32 && dy>0 && dy<9 && vy>0) {vx=r.s*1.6;vy=-0.7}
        }
        if (playing) {vy+=0.08;x+=vx;y+=vy;if(y>185)playing=false}
        ctx.beginPath();ctx.arc(x,y,6,0,Math.PI*2);ctx.fill();
        requestAnimationFrame(tick);
      }
      tick();
    </script>`,
};

export async function demoBuild(task: Task, instructions: string, signal: AbortSignal,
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
  </style><body>${pages[task.id]}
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
