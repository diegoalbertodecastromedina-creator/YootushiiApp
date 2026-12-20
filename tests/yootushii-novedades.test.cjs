const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const read = file => fs.readFileSync(path.join(__dirname, "..", file), "utf8");

test("Novedades is reachable from the main chat navigation", () => {
  const chat = read("chat.html");
  assert.match(chat, /href="\.\/novedades\.html"[^>]*aria-label="Novedades"/);
  const page = read("novedades.html");
  assert.match(page, /id="storyStage"/);
  assert.match(page, /id="composer"/);
  assert.match(page, /data-mode="video"/);
  assert.match(page, /data-mode="text"/);
  assert.match(page, /data-mode="image"/);
});

test("Novedades enforces 3-minute videos and 24-hour expiration", () => {
  const js = read("novedades.js");
  const sql = read("supabase/migrations/20261220005636_yootushii_statuses_and_media.sql");
  assert.match(js, /MAX_VIDEO_SECONDS = 180/);
  assert.match(sql, /duration_seconds between 1 and 180/);
  assert.match(sql, /interval '24 hours'/);
});

test("Invisible mode suppresses viewer records and reciprocal view lists", () => {
  const js = read("novedades.js");
  const sql = read("supabase/migrations/20261220005636_yootushii_statuses_and_media.sql");
  assert.match(js, /if\(!invisible\)/);
  assert.match(sql, /invisible_mode = true/);
  assert.match(sql, /Authors can see views unless invisible mode is on/);
});

test("Device access is consent-based and shares location only after a tap", () => {
  const js = read("yootushii-device-access.js");
  assert.match(js, /navigator\.contacts\.select/);
  assert.match(js, /navigator\.geolocation\.getCurrentPosition/);
  assert.match(js, /composeForm\.requestSubmit\(\)/);
});

test("Story media is private and audience-scoped by RLS", () => {
  const sql = read("supabase/migrations/20261220005636_yootushii_statuses_and_media.sql");
  assert.match(sql, /'yootushii-status-media'.*false/s);
  assert.match(sql, /Yootushii status media read when status is visible/);
  assert.match(sql, /audience = 'community'/);
  assert.match(sql, /vanluc_contacts/);
  const audio = read("supabase/migrations/20261220005640_yootushii_status_audio.sql");
  assert.match(audio, /yootushii-status-audio/);
  assert.match(audio, /audio_path/);
  assert.match(audio, /audio_url/);
});
