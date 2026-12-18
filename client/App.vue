<script setup lang="ts">
import { computed, onUnmounted, ref, watch } from "vue";
import { Alert, AlertDescription, AlertTitle } from "./components/ui/alert";
import { Badge } from "./components/ui/badge";
import { Progress } from "./components/ui/progress";
import { Separator } from "./components/ui/separator";
import { Button } from "./components/ui/button";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "./components/ui/card";
import { Input } from "./components/ui/input";
import { Label } from "./components/ui/label";
import { Textarea } from "./components/ui/textarea";
import { useConnection } from "./connection";
import type { Side } from "../shared/game";

const { state, drafts, live, turnSeconds, connected, error, offset, send } = useConnection();
const name = ref("");
const code = ref("");
const prompt = ref("");
const copied = ref(false);
const room = computed(() => state.value?.room);
const game = computed(() => room.value?.game);
const round = computed(() => game.value?.rounds.at(-1));
const turn = computed(() => round.value?.turns.at(-1));
const sides: Side[] = ["A", "B"];
const me = computed(() => state.value?.side ?? "A");
const player = (side: Side) => room.value?.players[side === "A" ? 0 : 1];
const mine = computed(() => turn.value?.entries[me.value]);
const now = ref(Date.now());
const clock = window.setInterval(() => { now.value = Date.now(); }, 200);
onUnmounted(() => clearInterval(clock));
const ms = computed(() => Math.min(state.value?.turnMs ?? 0, Math.max(0, (turn.value?.deadline ?? 0) - offset.value - now.value)));
const locked = computed(() => !!mine.value?.prompt || turn.value?.revealed || ms.value === 0);
const judging = computed(() => turn.value?.number === 3 && Object.values(turn.value.entries)
  .every((entry) => !entry.prompt || entry.html !== undefined));
watch(() => turn.value?.deadline, () => { prompt.value = ""; });
watch(() => room.value?.code, () => { copied.value = false; });

function submit() {
  if (turn.value && !locked.value && prompt.value.trim()) {
    send({ type: "prompt", text: prompt.value.trim(), deadline: turn.value.deadline });
  }
}

async function copyCode() {
  if (!room.value) return;
  try {
    await navigator.clipboard.writeText(room.value.code);
    copied.value = true;
    setTimeout(() => { copied.value = false; }, 1800);
  } catch {
    error.value = "Bitte den Raumcode markieren und manuell kopieren.";
  }
}

function building(side: Side) {
  const entry = turn.value?.entries[side];
  return turn.value?.revealed && entry?.prompt && !entry.html;
}

function draft(side: Side) {
  const current = drafts.value[side];
  return building(side) && current?.deadline === turn.value?.deadline ? current : undefined;
}

function preview(side: Side) {
  const partial = draft(side)?.html;
  const html = partial ?? round.value?.turns.findLast((t) => t.entries[side].html)?.entries[side].html;
  if (!html) return;
  const scripts = partial ? "'none'" : "'unsafe-inline'";
  return `<!doctype html><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src ${scripts}; style-src 'unsafe-inline'; img-src data: blob:; media-src data: blob:; form-action 'none'; base-uri 'none'">${html}`;
}

const previews = computed(() => ({ A: preview("A"), B: preview("B") }));
const chats = ref<HTMLElement[]>([]);
watch([turn, drafts], () => {
  for (const chat of chats.value) chat.scrollTop = chat.scrollHeight;
}, { flush: "post" });
</script>

<template>
  <main class="flex h-dvh flex-col gap-4 p-4">
    <header class="flex items-center gap-3">
      <Label>Prompt Fighter</Label>
      <Badge variant="secondary">{{ !connected ? "Verbinden …" : live ? "Live · KI" : "Lokale Demo" }}</Badge>
      <template v-if="room">
        <Badge variant="outline" class="ml-auto">Raum <span id="room-code">{{ room.code }}</span></Badge>
        <Button variant="outline" @click="copyCode">{{ copied ? "Kopiert" : "Code kopieren" }}</Button>
        <Button variant="ghost" @click="send({ type: 'leave' })">Verlassen</Button>
      </template>
    </header>
    <Separator />
    <Alert v-if="error" variant="destructive"><AlertDescription>{{ error }}</AlertDescription></Alert>

    <Card v-if="!room" class="mx-auto my-auto w-full max-w-md">
      <CardHeader>
        <CardTitle>Lobby</CardTitle>
        <CardDescription>Wer zuerst zwei Runden gewinnt, gewinnt das Duell. Jede Runde hat drei Züge mit je {{ turnSeconds }} Sekunden.</CardDescription>
      </CardHeader>
      <CardContent class="grid gap-4">
        <Label for="name">Spielername</Label>
        <Input id="name" v-model="name" autocomplete="nickname" maxlength="30" />
        <Button :disabled="!connected || !name.trim()" @click="send({ type: 'create', name })">Raum erstellen</Button>
        <Separator />
        <form class="grid gap-4" @submit.prevent="send({ type: 'join', name, code: code.trim().toUpperCase() })">
          <Label for="code">Raumcode</Label>
          <Input id="code" v-model="code" maxlength="6" placeholder="Sechs Zeichen" />
          <Button variant="outline" :disabled="!connected || !name.trim() || code.trim().length !== 6">Raum beitreten</Button>
        </form>
        <CardDescription v-if="!live">Die lokale Demo nutzt feste Beispiele und Schlüsselwörter. Freie Prompts erfordern einen OpenAI-Schlüssel am Server.</CardDescription>
      </CardContent>
    </Card>

    <Card v-else-if="!game" class="m-auto w-full max-w-md">
      <CardHeader>
        <CardTitle>Warteraum · {{ room.code }}</CardTitle>
        <CardDescription>Das Spiel beginnt, sobald beide bereit sind.</CardDescription>
      </CardHeader>
      <CardContent class="grid gap-4">
        <div v-for="side in sides" :key="side" class="flex items-center justify-between gap-2">
          <Label>{{ side }} · {{ player(side)?.name ?? "Platz frei" }} {{ me === side ? "(Sie)" : "" }}</Label>
          <Badge :variant="player(side)?.ready ? 'default' : 'outline'">{{ player(side)?.ready ? "Bereit" : "Warten" }}</Badge>
        </div>
        <Button :disabled="player(me)?.ready" @click="send({ type: 'ready' })">
          {{ player(me)?.ready ? "Bereit · Warten auf Gegenseite" : "Bereit" }}
        </Button>
      </CardContent>
    </Card>

    <section v-else-if="round && turn && state" class="flex min-h-0 flex-1 flex-col gap-4">
      <div class="flex items-center justify-between gap-4">
        <div class="grid gap-2">
          <Label id="task">{{ state.task?.title }}</Label>
          <CardDescription>{{ state.task?.description }}</CardDescription>
        </div>
        <div class="grid gap-2">
          <div class="flex gap-2">
            <Badge>Spielstand {{ game.scoreA }} : {{ game.scoreB }}</Badge>
            <Badge variant="secondary">Runde {{ round.number }} / 3</Badge>
            <Badge variant="secondary">Zug {{ turn.number }} / 3</Badge>
          </div>
          <div v-if="!turn.revealed" class="flex items-center gap-2">
            <Progress :model-value="ms / state.turnMs * 100" aria-label="Verbleibende Zeit" />
            <Badge variant="outline">{{ Math.ceil(ms / 1000) }} s</Badge>
          </div>
        </div>
      </div>

      <div class="grid min-h-0 flex-1 grid-cols-2 gap-4">
        <Card v-for="side in sides" :key="side" class="grid min-h-0 grid-rows-[auto_minmax(0,1fr)_auto] gap-3 py-4">
          <CardHeader>
            <CardTitle>{{ side }} · {{ player(side)?.name }} {{ me === side ? "(Sie)" : "" }}</CardTitle>
            <CardAction>
              <Badge v-if="round.verdict" :variant="round.verdict.winnerSide === side ? 'default' : 'secondary'">{{ round.verdict.winnerSide === side ? "Sieg" : "Niederlage" }}</Badge>
              <Badge v-else-if="building(side)">Live-Entwurf</Badge>
              <Badge v-else variant="outline">{{ previews[side] ? "Interaktive Vorschau" : "Noch keine Vorschau" }}</Badge>
            </CardAction>
          </CardHeader>
          <div class="grid min-h-0 grid-rows-[auto_1fr_auto]">
            <Separator />
            <iframe class="h-full min-h-0 w-full" sandbox="allow-scripts" referrerpolicy="no-referrer"
              :srcdoc="previews[side] ?? ''" :title="'Vorschau ' + side" />
            <Separator />
          </div>
          <CardContent class="flex h-[21vh] flex-col gap-2">
            <div class="flex items-center justify-between">
              <Label>Chat {{ side }}</Label>
              <Badge v-if="!turn.revealed && (me === side ? mine?.prompt : room.opponentSubmitted)" variant="secondary">Abgegeben</Badge>
            </div>
            <div ref="chats" role="log" :aria-label="'Chat ' + side" class="min-h-0 flex-1 space-y-3 overflow-y-auto wrap-anywhere">
              <template v-for="past in round.turns" :key="past.number">
                <div v-if="past.revealed || (side === me && past.entries[side].prompt)" class="grid gap-1">
                  <div class="whitespace-pre-wrap"><Badge variant="outline">Zug {{ past.number }}</Badge> {{ past.entries[side].prompt ?? "Keine Abgabe" }}</div>
                  <CardDescription v-if="past.entries[side].agentReply || (past === turn && building(side))">
                    Agent {{ side }} · {{ past.entries[side].agentReply || draft(side)?.reply || "Agent arbeitet …" }}
                  </CardDescription>
                </div>
              </template>
              <CardDescription v-if="!turn.revealed && turn.number === 1 && (side !== me || !mine?.prompt)">
                {{ side === me ? "Noch keine Nachricht." : "Der Prompt bleibt bis zum Ablauf der Zeit verdeckt." }}
              </CardDescription>
            </div>
          </CardContent>
        </Card>
      </div>

      <div v-if="round.verdict" class="flex items-center gap-4">
        <Alert aria-live="polite">
          <AlertTitle>{{ player(round.verdict.winnerSide)?.name }} gewinnt {{ game.status === "finished" ? "das Duell" : "die Runde" }}</AlertTitle>
          <AlertDescription>{{ round.verdict.reason }}</AlertDescription>
        </Alert>
        <Button :disabled="player(me)?.ready" @click="send({ type: 'ready' })">
          {{ player(me)?.ready ? "Warten auf Gegenseite" : game.status === "finished" ? "Revanche" : "Nächste Runde" }}
        </Button>
      </div>
      <Alert v-else-if="turn.revealed" role="status">
        <AlertTitle>{{ judging ? "Die Jury entscheidet …" : "Die Agenten arbeiten …" }}</AlertTitle>
      </Alert>
      <form v-else class="flex items-center gap-4" @submit.prevent="submit">
        <Label for="prompt" class="shrink-0">Ihr Prompt</Label>
        <Textarea id="prompt" v-model="prompt" class="h-16 field-sizing-fixed" :disabled="locked" maxlength="2000"
          @keydown.ctrl.enter.prevent="submit" @keydown.meta.enter.prevent="submit"
          :placeholder="live ? 'Was soll Ihr Agent erstellen oder verbessern?' : 'Demo: Dunkelmodus, große Schrift, Animation, Neustart, Rot oder Grün'" />
        <div class="grid shrink-0 gap-2">
          <Button :disabled="locked || !prompt.trim()">{{ mine?.prompt ? "Abgegeben" : "Prompt senden" }}</Button>
          <CardDescription>{{ room.opponentSubmitted ? "Gegenseite hat abgegeben" : "Verdeckt bis zum Zeitablauf" }}</CardDescription>
        </div>
      </form>
    </section>
  </main>
</template>
