const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");

const runtime = fs.readFileSync("legacy-extraction/chat-runtime.js", "utf8");
const styles = fs.readFileSync("legacy-extraction/chat-styles.css", "utf8");

test("more-options menu declares its translator before first use", () => {
  const start = runtime.indexOf('if (chatMoreButton) chatMoreButton.addEventListener("click"');
  const end = runtime.indexOf("async function chatOpenConversation", start);
  assert.ok(start >= 0 && end > start, "Debe existir el controlador del menú");
  const handler = runtime.slice(start, end);
  assert.ok(handler.indexOf("const tr=") < handler.indexOf('menu.setAttribute("aria-label",tr('),
    "Evita ReferenceError por zona temporal muerta al abrir el menú");
  assert.ok(handler.includes('menu.setAttribute("aria-expanded"') || handler.includes('chatMoreButton.setAttribute("aria-expanded","true")'));
});

test("incoming ICE candidates arriving before offer setup are queued by call id", () => {
  assert.ok(runtime.includes("let vanlucEarlyIceSignals = new Map();"));
  const handlerStart = runtime.indexOf("async function vanlucHandleSignal(signal)");
  const handlerEnd = runtime.indexOf("function vanlucStartCallSignalListener", handlerStart);
  const handler = runtime.slice(handlerStart, handlerEnd);
  const queue = handler.indexOf('if(signal.signal_type==="ice" && (!vanlucCall || signal.call_id!==vanlucCall.id))');
  const offer = handler.indexOf('if(signal.signal_type==="offer")');
  assert.ok(queue >= 0 && offer > queue, "Los ICE tempranos se deben guardar antes de procesar la oferta");
  assert.ok(handler.includes("vanlucPendingCandidates=vanlucEarlyIceSignals.get(signal.call_id)||[];"));
  assert.ok(handler.includes("vanlucEarlyIceSignals.delete(signal.call_id);"));
});

test("La Guajira wallpaper is selectable and keeps message text legible", () => {
  assert.ok(runtime.includes('data-wall="guajira"'));
  assert.ok(styles.includes('.chat-messages[data-wallpaper="guajira"]'));
  assert.ok(styles.includes('url("../assets/guajira-wallpaper.svg")'));
  assert.ok(styles.includes("backdrop-filter:blur(5px)"));
  assert.ok(fs.existsSync("assets/guajira-wallpaper.svg"));
});
