/* Clio AI voice (Vercel serverless function).
   POST /api/tts  { text, who }   (needs the student's Supabase sign-in: Authorization: Bearer <access token>)
   Reads one part of an audio lecture or discussion aloud in the Chinedu voice (ElevenLabs) and returns an MP3.
   The browser asks for one part at a time (about 40 to 80 words), so each call finishes well inside Vercel's time limit.

   Environment variables (Vercel > Settings > Environment Variables):
     ELEVENLABS_API_KEY        required. Your ElevenLabs API key.
     ELEVENLABS_VOICE_ID       required. The voice ID of "Chinedu - Clear Nigerian Explainer"
                               (ElevenLabs > Voices > My Voices > the voice > ID).
     ELEVENLABS_VOICE_ID_B     optional. A second voice for Host B in audio discussions. If empty, Chinedu reads both hosts.
     ELEVENLABS_MODEL          optional. Default eleven_multilingual_v2.
     TTS_STABILITY             optional. Default 0.5   (the "s50" in the voice file name)
     TTS_SIMILARITY            optional. Default 0.75  (the "sim75" in the voice file name)
     TTS_USER_CHARS            optional. Characters per student per 24h. Default 30000 (about 4 lectures).
     TTS_GLOBAL_CHARS          optional. Characters for everyone per 24h. Default 300000. Protects your ElevenLabs credits.
   Run sql/tts-usage.sql once in Supabase (usage table). */
const { SB_URL, SB_SERVICE, SRV, fail, getUser } = require("../lib/sb.js");

const KEY = process.env.ELEVENLABS_API_KEY;
const VOICE_A = process.env.ELEVENLABS_VOICE_ID;
const VOICE_B = process.env.ELEVENLABS_VOICE_ID_B || VOICE_A;
const MODEL = process.env.ELEVENLABS_MODEL || "eleven_multilingual_v2";
const num = (v, d) => { const n = parseFloat(v); return n >= 0 && n <= 1 ? n : d; };
const STABILITY = num(process.env.TTS_STABILITY, 0.5);
const SIMILARITY = num(process.env.TTS_SIMILARITY, 0.75);
const USER_CHARS = parseInt(process.env.TTS_USER_CHARS || "30000", 10);
const GLOBAL_CHARS = parseInt(process.env.TTS_GLOBAL_CHARS || "300000", 10);
const MAX_TEXT = 900;

const clean = (v, n) => String(v == null ? "" : v).replace(/[\u0000-\u001f]+/g, " ").replace(/[*#_`~]/g, "").replace(/\s+/g, " ").trim().slice(0, n);
const readBody = req => new Promise(ok => { if (req.body && typeof req.body === "object") return ok(req.body); let s = ""; req.on("data", c => { s += c; if (s.length > 20000) req.destroy(); }); req.on("end", () => { try { ok(JSON.parse(s || "{}")); } catch (e) { ok({}); } }); req.on("error", () => ok({})); });
const since24 = () => encodeURIComponent(new Date(Date.now() - 864e5).toISOString());

/* ---------- usage limits (table public.tts_usage, see sql/tts-usage.sql) ---------- */
async function checkUsage(res, user, chars) {
  try {
    const [mine, all] = await Promise.all([
      fetch(`${SB_URL}/rest/v1/tts_usage?user_id=eq.${user.id}&created_at=gte.${since24()}&select=chars&limit=3000`, { headers: SRV(SB_SERVICE) }),
      fetch(`${SB_URL}/rest/v1/tts_usage?created_at=gte.${since24()}&select=chars&limit=20000`, { headers: SRV(SB_SERVICE) }),
    ]);
    if (!mine.ok || !all.ok) throw new Error("table");
    const sum = a => a.reduce((t, x) => t + (x.chars || 0), 0);
    if (sum(await mine.json()) + chars > USER_CHARS) { fail(res, 429, "You have used today's Clio AI voice time. Read the transcript, or come back tomorrow."); return false; }
    if (sum(await all.json()) + chars > GLOBAL_CHARS) { fail(res, 429, "The Clio AI voice is full for today. Read the transcript, or try again tomorrow."); return false; }
    return true;
  } catch (e) { fail(res, 500, "The Clio AI voice is not fully set up yet (usage table missing). Please tell the NUASA admin."); return false; }
}
const logUsage = (user, chars) => fetch(SB_URL + "/rest/v1/tts_usage", { method: "POST", headers: { ...SRV(SB_SERVICE), "Content-Type": "application/json", Prefer: "return=minimal" }, body: JSON.stringify({ user_id: user.id, chars }) }).catch(() => {});

module.exports = async (req, res) => {
  res.setHeader("Access-Control-Allow-Origin", "https://localhost"); // same as api/notebook.js (the Android app)
  res.setHeader("Access-Control-Allow-Headers", "content-type, authorization");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Vary", "Origin");
  res.setHeader("Cache-Control", "no-store");
  if (req.method === "OPTIONS") { res.statusCode = 204; return res.end(); }
  if (req.method !== "POST") return fail(res, 405, "Method not allowed.");
  /* 503 tells the page to fall back to the device's own voice */
  if (!KEY || !VOICE_A || !SB_SERVICE) return fail(res, 503, "The Clio AI voice is not set up yet. Please tell the NUASA admin.");

  let user;
  try { user = await getUser(req); } catch (e) { return fail(res, 502, "Sign-in check failed. Try again."); }
  if (!user) return fail(res, 401, "Please sign in to use Clio AI.");

  const body = await readBody(req);
  const text = clean(body.text, MAX_TEXT);
  if (text.length < 3) return fail(res, 400, "There is no text to read.");
  const voice = String(body.who || "A").toUpperCase().charAt(0) === "B" ? VOICE_B : VOICE_A;
  if (!(await checkUsage(res, user, text.length))) return;

  const payload = { text, model_id: MODEL, voice_settings: { stability: STABILITY, similarity_boost: SIMILARITY } };
  const prev = clean(body.prev, 300), next = clean(body.next, 300);   // neighbouring lines keep the tone steady between parts
  if (prev) payload.previous_text = prev;
  if (next) payload.next_text = next;

  let up;
  try {
    up = await fetch("https://api.elevenlabs.io/v1/text-to-speech/" + encodeURIComponent(voice) + "?output_format=mp3_44100_128", {
      method: "POST", headers: { "xi-api-key": KEY, "content-type": "application/json", accept: "audio/mpeg" }, body: JSON.stringify(payload),
    });
  } catch (e) { return fail(res, 502, "The voice service could not be reached. Try again."); }

  if (!up.ok) {
    console.error("tts", up.status, (await up.text().catch(() => "")).slice(0, 300));
    return fail(res, up.status === 429 ? 429 : 502,
      up.status === 429 ? "The voice service is busy. Try again in a moment."
        : (up.status === 401 || up.status === 403) ? "The voice key was rejected. Please tell the NUASA admin."
        : up.status === 404 || up.status === 422 ? "The Clio AI voice could not be found. Please tell the NUASA admin."
        : "The voice service failed (code " + up.status + "). Try again.");
  }
  const buf = Buffer.from(await up.arrayBuffer());
  if (buf.length < 500) return fail(res, 502, "The voice service sent an empty clip. Try again.");
  await logUsage(user, text.length);
  res.statusCode = 200; res.setHeader("Content-Type", "audio/mpeg"); res.setHeader("Content-Length", String(buf.length)); res.setHeader("Cache-Control", "no-store");
  res.end(buf);
};
