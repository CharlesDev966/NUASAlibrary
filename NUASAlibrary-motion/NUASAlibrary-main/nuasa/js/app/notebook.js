/* ---------- Study Notebook (NotebookLM-style, built into the library) ----------
   1. The student picks a course and ticks the library files (PDF, TXT, MD) they want to study, or adds their own.
   2. The browser reads each file once (pdf.js), cuts it into passages and keeps them on the device (IndexedDB).
   3. For every question the browser finds the best matching passages (BM25 keyword ranking, no paid search service)
      and sends ONLY those passages to /api/notebook, which asks the AI to answer from them with [1] [2] citations.
   4. Study tools (summary, study guide, FAQ, quiz, flashcards) work the same way. */
(function () {
  "use strict";
  let root = document.getElementById("nbk"); if (!root) { root = document.createElement("div"); root.id = "nbk"; root.setAttribute("role", "dialog"); root.setAttribute("aria-label", "Study Notebook"); document.body.appendChild(root); }
  const MAXSRC = 8, MAXPAGES = 250, MAXMB = 40, LSK = "nuasaNb:";
  const $1 = s => root.querySelector(s);
  const E = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const ST = { course: "", srcs: [], msgs: [], busy: false, ctl: null, built: false, own: 0, pasteOpen: false, srcOpen: false, studioOpen: false };

  /* ---------- tiny IndexedDB cache for extracted text ---------- */
  let dbp = null;
  const idb = () => dbp || (dbp = new Promise(res => { try { const rq = indexedDB.open("nuasa-nb", 1); rq.onupgradeneeded = () => rq.result.createObjectStore("src"); rq.onsuccess = () => res(rq.result); rq.onerror = () => res(null); } catch (e) { res(null); } }));
  const idbGet = async k => { const d = await idb(); if (!d) return null; return new Promise(res => { try { const r = d.transaction("src").objectStore("src").get(k); r.onsuccess = () => res(r.result || null); r.onerror = () => res(null); } catch (e) { res(null); } }); };
  const idbSet = async (k, v) => { const d = await idb(); if (!d) return; try { d.transaction("src", "readwrite").objectStore("src").put(v, k); } catch (e) {} };

  /* ---------- text → passages → BM25 ---------- */
  const STOP = new Set("a an the of and or to in on for with by is are was were be been being it its this that these those as at from which what how why when who whom does do did can could should would not no than then also may might will shall about into their there our your you we they he she them his her i me my if but so such any each per via".split(" "));
  const stem = w => w.length > 5 ? w.replace(/(ations?|ation|ments?|ness|ings?|ies|ed|es|s)$/, m => m === "ies" ? "y" : "") : w.length > 3 ? w.replace(/s$/, "") : w;
  const tok = s => (String(s).toLowerCase().match(/[a-z0-9]+/g) || []).filter(w => w.length > 1 && !STOP.has(w)).map(stem);
  function passages(pages) {
    const out = [];
    for (const pg of pages) {
      const t = String(pg.t || "").replace(/\s+/g, " ").trim(); if (t.length < 40) continue;
      const sents = t.match(/[^.!?]+(?:[.!?]+(?=\s|$)|$)\s*/g) || [t]; let cur = "";
      const flush = () => { const x = cur.trim(); if (x.length >= 40) out.push({ p: pg.p, t: x.slice(0, 1100) }); cur = ""; };
      for (const s of sents) { if (cur.length + s.length > 900 && cur) flush(); cur += s; while (cur.length > 1100) { out.push({ p: pg.p, t: cur.slice(0, 1000) }); cur = cur.slice(1000); } }
      flush();
    }
    return out;
  }
  function prep(src) { /* tokenise once per source */
    src.chunks = passages(src.pages).map(c => { const w = tok(c.t), tf = new Map(); w.forEach(x => tf.set(x, (tf.get(x) || 0) + 1)); return { sid: src.id, title: src.title, p: c.p, t: c.t, tf, len: w.length || 1 }; });
  }
  const live = () => ST.srcs.filter(s => s.on && s.state === "ready" && s.chunks && s.chunks.length);
  function search(query, k, prevQ) {
    const docs = live().flatMap(s => s.chunks); if (!docs.length) return [];
    let q = tok(query); if (q.length < 4 && prevQ) q = q.concat(tok(prevQ)); q = [...new Set(q)]; if (!q.length) return [];
    const N = docs.length, df = new Map(), avg = docs.reduce((a, d) => a + d.len, 0) / N;
    q.forEach(w => { let n = 0; for (const d of docs) if (d.tf.has(w)) n++; df.set(w, n); });
    const sc = docs.map(d => { let s = 0; for (const w of q) { const f = d.tf.get(w); if (!f) continue; const n = df.get(w), idf = Math.log(1 + (N - n + .5) / (n + .5)); s += idf * f * 2.4 / (f + 1.4 * (.25 + .75 * d.len / avg)); } return [s, d]; }).filter(x => x[0] > 0).sort((a, b) => b[0] - a[0]);
    const multi = live().length > 1, cap = multi ? Math.ceil(k * .6) : k, per = {}, out = [];
    for (const [, d] of sc) { if ((per[d.sid] || 0) >= cap) continue; per[d.sid] = (per[d.sid] || 0) + 1; out.push(d); if (out.length >= k) break; }
    return out;
  }
  function sample(maxN, maxChars) { /* spread evenly across every selected source */
    const L = live(); if (!L.length) return []; const per = Math.max(1, Math.floor(maxN / L.length)), out = []; let used = 0;
    for (const s of L) { const good = s.chunks.filter(c => c.t.length > 200), pool = good.length >= per ? good : s.chunks, step = Math.max(1, pool.length / per), seen = new Set(); for (let i = 0; i < per && i * step < pool.length; i++) { const c = pool[Math.floor(i * step)]; if (seen.has(c)) continue; seen.add(c); if (used + c.t.length > maxChars) return out; used += c.t.length; out.push(c); } }
    return out;
  }
  const toEx = L => L.map(c => ({ src: c.title, page: c.p, text: c.t }));

  /* ---------- reading files ---------- */
  const pdfLib = () => typeof pvLoad === "function" ? pvLoad() : new Promise((res, rej) => { if (window.pdfjsLib) return res(window.pdfjsLib); const sc = document.createElement("script"); sc.src = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js"; sc.onload = () => { pdfjsLib.GlobalWorkerOptions.workerSrc = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js"; res(pdfjsLib); }; sc.onerror = rej; document.head.appendChild(sc); });
  async function readPdf(input, onPage) {
    const lib = await pdfLib(), doc = await lib.getDocument(input).promise, n = Math.min(doc.numPages, MAXPAGES), pages = [];
    for (let p = 1; p <= n; p++) {
      const pg = await doc.getPage(p), tc = await pg.getTextContent(); let t = "";
      for (const it of tc.items) { t += it.str + (it.hasEOL ? "\n" : " "); }
      pages.push({ p, t: t.replace(/[ \t]+/g, " ").trim() }); pg.cleanup();
      if (onPage) onPage(p, n); if (p % 4 === 0) await wait(0);
    }
    const total = doc.numPages; try { doc.destroy && doc.destroy(); } catch (e) {}
    return { pages, total };
  }
  const textPages = t => { t = String(t || "").replace(/\r/g, ""); const out = []; for (let i = 0, p = 1; i < t.length; i += 3000, p++) out.push({ p, t: t.slice(i, i + 3000) }); return out; };
  const extOf = s => ((s.res && s.res.file_path) || s.name || "").split(".").pop().toLowerCase();
  const cacheKey = s => s.res ? "r|" + s.res.id + "|" + (s.res.file_size || "") + "|" + (s.res.file_path || "") : "";
  async function loadSrc(s) {
    if (s.state === "loading" || s.state === "ready") return;
    s.state = "loading"; s.msg = "Reading…"; paintSrcs();
    try {
      let pages = null, total = 0; const key = cacheKey(s);
      if (key) { const c = await idbGet(key); if (c && c.pages) { pages = c.pages; total = c.total || pages.length; } }
      if (!pages) {
        const e = extOf(s), tick = (p, n) => { s.msg = "Reading page " + p + " of " + n; if (p % 3 === 0 || p === n) paintSrcs(); };
        if (s.res) {
          const u = url(s.res); if (!u) throw new Error("File link missing");
          if (e === "pdf") { const r = await readPdf({ url: u }, tick); pages = r.pages; total = r.total; }
          else { const r = await fetch(u); if (!r.ok) throw new Error("Could not download"); pages = textPages(await r.text()); total = pages.length; }
        } else if (s.file) {
          if (e === "pdf") { const r = await readPdf({ data: new Uint8Array(await s.file.arrayBuffer()) }, tick); pages = r.pages; total = r.total; }
          else { pages = textPages(await s.file.text()); total = pages.length; }
        } else { pages = s.pages || []; total = pages.length; }
        if (key && pages.reduce((a, p) => a + p.t.length, 0) > 100) idbSet(key, { pages, total });
      }
      s.pages = pages; s.total = total; prep(s);
      const chars = pages.reduce((a, p) => a + p.t.length, 0);
      if (chars < 100 || !s.chunks.length) { s.state = "empty"; s.msg = "No readable text. This looks like a scanned PDF (photos of pages)."; s.on = false; }
      else { s.state = "ready"; s.msg = (total > MAXPAGES ? "First " + MAXPAGES + " of " + total : total) + " page" + (total === 1 ? "" : "s") + " · " + s.chunks.length + " passages"; }
    } catch (err) { console.warn("notebook read", err); s.state = "error"; s.msg = "Could not read this file. Check your connection and tick it again."; s.on = false; }
    paintAll();
  }

  /* ---------- sources ---------- */
  const SUP = ["pdf", "txt", "md"];
  const courseName = id => { const c = C.find(x => String(x[4]) === String(id)); return c ? c[0] + " · " + c[1] : "General"; };
  function libSources() {
    const rows = (S.res || []).filter(r => !r.external_url && r.file_path && (ST.course ? String(r.course_id) === String(ST.course) : !r.course_id));
    return rows.map(r => ST.srcs.find(s => s.id === "r" + r.id) || { id: "r" + r.id, title: r.title || "Untitled", res: r, on: false, state: "idle", msg: "", own: false });
  }
  function syncSrcs() { /* keep own sources + library sources of this course (keeping their state) */
    const keep = ST.srcs.filter(s => s.own), lib = libSources(); ST.srcs = lib.concat(keep);
  }
  const supported = s => SUP.includes(extOf(s));
  function toggle(id) {
    const s = ST.srcs.find(x => x.id === id); if (!s) return;
    if (!supported(s)) return toast("This file type cannot be read yet. Use PDF, TXT or MD.");
    if (!s.on && ST.srcs.filter(x => x.on).length >= MAXSRC) return toast("You can use up to " + MAXSRC + " sources at once. Untick one first.");
    s.on = !s.on; if (s.on && s.state !== "ready") loadSrc(s); paintAll(); save();
  }
  function addOwn(file) {
    const e = (file.name.split(".").pop() || "").toLowerCase();
    if (!SUP.includes(e)) return toast("Add a PDF, TXT or MD file.");
    if (file.size > MAXMB * 1048576) return toast("That file is over " + MAXMB + " MB.");
    if (ST.srcs.filter(x => x.on).length >= MAXSRC) return toast("You can use up to " + MAXSRC + " sources at once. Untick one first.");
    const s = { id: "u" + (++ST.own), title: file.name.replace(/\.[^.]+$/, ""), name: file.name, file, own: true, on: true, state: "idle", msg: "" };
    ST.srcs.push(s); loadSrc(s); paintAll();
  }
  function addPaste(title, text) {
    if (text.trim().length < 80) return toast("Paste a little more text first.");
    if (ST.srcs.filter(x => x.on).length >= MAXSRC) return toast("You can use up to " + MAXSRC + " sources at once. Untick one first.");
    const s = { id: "u" + (++ST.own), title: title.trim() || "Pasted notes", name: "notes.txt", pages: textPages(text.slice(0, 200000)), own: true, on: true, state: "idle", msg: "" };
    ST.srcs.push(s); loadSrc(s); ST.pasteOpen = false; paintAll();
  }

  /* ---------- persistence (chat per course, on this device) ---------- */
  const lsKey = () => LSK + (ST.course || "general");
  function save() { try { localStorage.setItem(lsKey(), JSON.stringify({ msgs: ST.msgs.filter(m => !m.live).slice(-10), on: ST.srcs.filter(s => s.on && s.res).map(s => s.id) })); localStorage.setItem(LSK + "last", ST.course); } catch (e) {} }
  function restore() { ST.msgs = []; let on = []; try { const d = JSON.parse(localStorage.getItem(lsKey()) || "null"); if (d) { ST.msgs = d.msgs || []; on = d.on || []; } } catch (e) {} return on; }

  /* ---------- answer formatting ---------- */
  function fmtAns(text, ex) {
    const n = ex ? ex.length : 0; let h = E(text).replace(/\*\*([^*\n]+)\*\*/g, "<b>$1</b>");
    h = h.replace(/\[(\d{1,2}(?:\s*[,;]\s*\d{1,2})*)\]/g, (m, g) => g.split(/[,;]\s*/).map(x => +x).filter(x => x >= 1 && x <= n).map(x => '<button type="button" class="nbC" data-c="' + x + '" aria-label="Source ' + x + '">' + x + "</button>").join("") || "");
    const out = []; let list = false;
    for (const line of h.split("\n")) { const m = line.match(/^\s*(?:[-•*]|\d+[.)])\s+(.*)$/); if (m) { if (!list) { out.push("<ul>"); list = true; } out.push("<li>" + m[1] + "</li>"); } else { if (list) { out.push("</ul>"); list = false; } if (line.trim()) out.push("<p>" + line + "</p>"); } }
    if (list) out.push("</ul>"); return out.join("");
  }
  const srcBox = (ex, i) => ex && ex.length ? '<details class="nbSrc" id="nbS' + i + '"><summary>Sources used (' + ex.length + ")</summary>" + ex.map((e, k) => '<div class="nbEx" data-e="' + (k + 1) + '"><b>' + (k + 1) + "</b><div><strong>" + E(e.title) + (e.p ? " · page " + e.p : "") + "</strong><span>" + E(e.t.length > 380 ? e.t.slice(0, 380) + "…" : e.t) + "</span></div></div>").join("") + "</details>" : "";

  /* ---------- voice in: ask by speaking, or add a voice note / recording as a source ----------
     Speech is recorded on the device, cut into short parts and transcribed by /api/listen (the same service and daily limits as Nuasa Listen).
     A question you speak is typed into the box so you can check it before sending. A lecture recording becomes a source (text). */
  const VN = { rec: null, kind: "", busy: false, msg: "", tm: 0 };
  const mmss = s => Math.floor(s / 60) + ":" + String(Math.floor(s % 60)).padStart(2, "0");
  function paintVoice() {
    const mic = $1("#nbMic"), vr = $1('[data-nb="vrec"]'), vs = $1("#nbVs"); if (!mic) return;
    const askRec = !!VN.rec && VN.kind === "ask", srcRec = !!VN.rec && VN.kind === "src";
    mic.classList.toggle("rec", askRec); mic.classList.toggle("wk", VN.busy && VN.kind === "ask"); mic.disabled = VN.busy || srcRec;
    mic.setAttribute("aria-label", askRec ? "Stop and write my question" : "Ask by voice"); mic.title = askRec ? "Tap to stop · " + mmss(VN.rec.seconds()) : "Ask by voice";
    vr.textContent = srcRec ? "Stop and add · " + mmss(VN.rec.seconds()) : "Record lecture"; vr.classList.toggle("rec", srcRec); vr.disabled = VN.busy || askRec;
    const label = askRec ? "Listening… tap the mic again when you finish your question. " + mmss(VN.rec.seconds()) : srcRec ? "Recording the lecture… " + mmss(VN.rec.seconds()) : VN.busy ? VN.msg : "";
    vs.hidden = !label; vs.textContent = label;
  }
  function voiceTick(on) { clearInterval(VN.tm); if (on) VN.tm = setInterval(paintVoice, 500); }
  function voiceCancel() { if (VN.rec) { try { VN.rec.cancel(); } catch (e) {} } VN.rec = null; VN.kind = ""; voiceTick(false); paintVoice(); }
  const progress = (i, n) => { VN.msg = "Turning speech into text… part " + Math.min(i + 1, n) + " of " + n; paintVoice(); };
  async function micAsk() {
    if (VN.busy) return; if (!window.NuasaVoice) return toast("Voice input is not available.");
    if (VN.rec && VN.kind === "ask") return finishAsk();
    if (VN.rec) return toast("Stop the lecture recording first.");
    if (!live().length) { toast("Choose at least one source first."); return open_srcs(true); }
    try { VN.rec = await NuasaVoice.record({ maxSeconds: 90, onLimit: finishAsk }); } catch (e) { return toast(e.message); }
    VN.kind = "ask"; voiceTick(true); paintVoice();
  }
  async function finishAsk() {
    const r = VN.rec; if (!r || VN.kind !== "ask") return; VN.rec = null; voiceTick(false); const pcm = r.stop(); VN.busy = true; VN.msg = "Turning speech into text…"; paintVoice();
    try {
      const t = await NuasaVoice.transcribe(pcm, { lang: "en", prompt: "A question from a University of Uyo accounting or business student. Terms: IFRS, IAS, depreciation, ledger, VAT, FIRS.", onProgress: progress });
      const i = $1("#nbIn"); i.value = ((i.value ? i.value.trim() + " " : "") + t).slice(0, 600); i.dispatchEvent(new Event("input")); i.focus();
    } catch (e) { toast(e.message || "Could not turn that into text."); }
    VN.busy = false; VN.kind = ""; VN.msg = ""; paintVoice();
  }
  async function voiceRecord() {
    if (VN.busy) return; if (!window.NuasaVoice) return toast("Voice input is not available.");
    if (VN.rec && VN.kind === "src") return finishSrc("Recorded lecture · " + new Date().toLocaleDateString("en-GB", { day: "numeric", month: "short" }));
    if (VN.rec) return;
    if (!(await NuasaVoice.consent())) return;
    try { VN.rec = await NuasaVoice.record({ maxSeconds: 20 * 60, onLimit: () => finishSrc("Recorded lecture · " + new Date().toLocaleDateString("en-GB", { day: "numeric", month: "short" })) }); } catch (e) { return toast(e.message); }
    VN.kind = "src"; voiceTick(true); paintVoice();
  }
  async function finishSrc(title) {
    const r = VN.rec; if (!r || VN.kind !== "src") return; VN.rec = null; voiceTick(false); const pcm = r.stop(); VN.busy = true; VN.msg = "Turning speech into text…"; paintVoice();
    try { addVoiceSource(title, await NuasaVoice.transcribe(pcm, { lang: "", prompt: "Lecture at the University of Uyo, Nigeria. Terms: IFRS, IAS, debit, credit, ledger, depreciation, VAT, FIRS.", onProgress: progress })); }
    catch (e) { toast(e.message || "Could not turn that into text."); }
    VN.busy = false; VN.kind = ""; VN.msg = ""; paintVoice();
  }
  async function voiceFile(file) {
    if (VN.busy || VN.rec) return toast("Finish the current voice task first."); if (!window.NuasaVoice) return toast("Voice input is not available.");
    if (file.size > 60 * 1048576) return toast("That file is over 60 MB. Choose a shorter recording.");
    if (!(await NuasaVoice.consent())) return toast("Ask your lecturer for permission first, then add the recording.");
    VN.busy = true; VN.kind = "file"; VN.msg = "Reading the recording…"; paintVoice();
    try {
      const pcm = await NuasaVoice.decode(file);
      if (pcm.length / 16000 > 30 * 60) throw new Error("That recording is over 30 minutes. Use Nuasa Listen for long lectures, or split it.");
      addVoiceSource(file.name.replace(/\.[^.]+$/, "") || "Lecture recording", await NuasaVoice.transcribe(pcm, { lang: "", prompt: "Lecture at the University of Uyo, Nigeria. Terms: IFRS, IAS, debit, credit, ledger, depreciation, VAT, FIRS.", onProgress: progress }));
    } catch (e) { toast(e.message || "Could not turn that recording into text."); }
    VN.busy = false; VN.kind = ""; VN.msg = ""; paintVoice();
  }
  function addVoiceSource(title, text) {
    if (String(text).trim().length < 80) return toast("That was too short to use as a source. Record a little longer, or use the mic to ask a question.");
    addPaste(title, text); toast("Added to your sources. You can now ask about it.");
  }

  /* ---------- studio output renderers ---------- */
  const terms = a => a && a.length ? '<h5>Key terms</h5><dl class="nbDl">' + a.map(t => "<dt>" + E(t.term) + "</dt><dd>" + E(t.meaning) + "</dd>").join("") + "</dl>" : "";
  const LBL = { summary: "Summary", guide: "Study guide", faq: "FAQ", quiz: "Quiz", cards: "Flashcards", lecture: "Audio lecture", talk: "Audio discussion" };

  /* ---------- audio notes: the AI writes the script, Clio AI reads it aloud in the Chinedu voice (ElevenLabs, /api/tts) ----------
     Each part is fetched as an MP3 clip, played in order (the next part is fetched while the current one plays) and kept for the
     session, so "Download audio" joins the clips into one MP3 without paying for them twice. If the voice is not set up on the
     server (503) or fails to load, it falls back to the device's own voice (Web Speech). */
  const AU = { i: -1, seg: 0, sent: 0, playing: false, rate: 1, tok: 0, rateI: 1, loading: false, dl: -1, dlPct: 0, mode: "" }, RATES = [0.85, 1, 1.2, 1.5];
  const CLIPS = new WeakMap();                                   /* m.data -> { partIndex: Promise<Blob> } (never saved with the chat) */
  let AUD = null, AUDURL = "";
  const hasTTS = () => "speechSynthesis" in window && "SpeechSynthesisUtterance" in window;
  const canPlay = () => AU.mode !== "browser" || hasTTS();
  let VOX = [];
  const loadVox = () => { try { VOX = speechSynthesis.getVoices() || []; } catch (e) { VOX = []; } };
  if (hasTTS()) { loadVox(); try { speechSynthesis.addEventListener("voiceschanged", loadVox); } catch (e) {} }
  function voiceFor(who) {
    const en = VOX.filter(v => /^en[-_]/i.test(v.lang)); if (!en.length) return null;
    const sc = v => (/en[-_]NG/i.test(v.lang) ? 0 : /en[-_]GB/i.test(v.lang) ? 1 : /en[-_]US/i.test(v.lang) ? 2 : 3) - (/natural|google|premium|enhanced|online/i.test(v.name) ? .5 : 0);
    const sorted = en.slice().sort((a, b) => sc(a) - sc(b)), A = sorted[0];
    if (who !== "B") return A; return sorted.find(v => v.name !== A.name && v.lang === A.lang) || sorted.find(v => v.name !== A.name) || A;
  }
  const sentences = t => (String(t).match(/[^.!?]+[.!?]*\s*/g) || [String(t)]).map(x => x.trim()).filter(Boolean);
  const PLAY = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg>', PAUSE = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 5h4v14H7zM13 5h4v14h-4z"/></svg>';
  const DLI = '<svg viewBox="0 0 24 24" aria-hidden="true" width="15" height="15" fill="currentColor" style="vertical-align:-2px;margin-right:6px"><path d="M12 3v11.2l3.6-3.6L17 12l-5 5-5-5 1.4-1.4 3.6 3.6V3zM5 19h14v2H5z"/></svg>';
  const auSlug = m => String((m.data && m.data.title) || LBL[m.kind] || "audio").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 50) || "audio";

  /* one part of the script -> MP3 Blob (cached) */
  function clip(m, k) {
    let c = CLIPS.get(m.data); if (!c) { c = {}; CLIPS.set(m.data, c); }
    if (!c[k]) {
      const segs = m.data.segments, g = segs[k];
      c[k] = tok_().then(t => { if (!t) { const e = new Error("auth"); e.status = 401; throw e; }
        return fetch("/api/tts", { method: "POST", headers: { "content-type": "application/json", authorization: "Bearer " + t }, body: JSON.stringify({ text: g.text, who: m.kind === "talk" ? g.who : "A", prev: k > 0 ? segs[k - 1].text : "", next: k < segs.length - 1 ? segs[k + 1].text : "" }) }); })
        .then(async r => { if (!r.ok) { const e = new Error(await apiErr(r)); e.status = r.status; throw e; } return r.blob(); });
      c[k].catch(() => { if (c[k] && CLIPS.get(m.data) === c) delete c[k]; });
    }
    return c[k];
  }
  function halt() {                                                /* stop whatever is sounding, drop pending loads */
    AU.tok++; AU.loading = false;
    if (AUD) { try { AUD.pause(); } catch (e) {} AUD.onended = AUD.onerror = null; AUD = null; }
    if (AUDURL) { try { URL.revokeObjectURL(AUDURL); } catch (e) {} AUDURL = ""; }
    if (hasTTS()) try { speechSynthesis.cancel(); } catch (e) {}
  }
  function auStop(keep) {
    if (keep && AU.mode !== "browser" && AUD && !AU.loading) { AU.playing = false; try { AUD.pause(); } catch (e) {} return auPaint(); }   /* pause: resumes mid-part */
    AU.playing = false; halt(); if (!keep) { AU.i = -1; AU.seg = 0; AU.sent = 0; } auPaint();
  }
  function auFallback(why) {                                       /* the device's own voice */
    if (!hasTTS()) { AU.playing = false; auPaint(); return toast(why + " Read the transcript instead."); }
    AU.mode = "browser"; AU.sent = 0; toast("Using this device's voice for now."); auSpeak();
  }
  function auPlayClip() {
    const m = ST.msgs[AU.i]; if (!m || !m.data || !AU.playing) return;
    const segs = m.data.segments;
    if (AU.seg >= segs.length) { AU.playing = false; AU.seg = 0; AU.sent = 0; return auPaint(); }
    const my = ++AU.tok, k = AU.seg; AU.loading = true; auPaint();
    clip(m, k).then(blob => {
      if (my !== AU.tok || !AU.playing) return;
      AU.loading = false;
      if (AUD) { try { AUD.pause(); } catch (e) {} AUD.onended = AUD.onerror = null; }
      if (AUDURL) { try { URL.revokeObjectURL(AUDURL); } catch (e) {} }
      AUDURL = URL.createObjectURL(blob); const a = new Audio(AUDURL); AUD = a; a.playbackRate = AU.rate;
      a.onended = () => { if (my !== AU.tok || !AU.playing) return; AU.seg++; auPlayClip(); };
      a.onerror = () => { if (my !== AU.tok) return; AU.playing = false; auPaint(); toast("That part of the audio could not play. Tap it to try again."); };
      const p = a.play(); if (p && p.catch) p.catch(() => { if (my !== AU.tok) return; AU.playing = false; auPaint(); toast("Tap play to start the audio."); });
      if (k + 1 < segs.length) clip(m, k + 1).catch(() => {});     /* fetch the next part while this one plays */
      auPaint();
    }).catch(e => {
      if (my !== AU.tok) return; AU.loading = false;
      if (e.message === "auth") { AU.playing = false; return auPaint(); }
      if (e.status === 503) return auFallback("The Clio AI voice is not set up yet.");
      AU.playing = false; auPaint(); toast(e.message || "Could not load the voice. Try again.");
    });
  }
  function auSpeak() {                                             /* fallback: Web Speech, sentence by sentence */
    const m = ST.msgs[AU.i]; if (!m || !m.data || !AU.playing) return;
    const segs = m.data.segments;
    if (AU.seg >= segs.length) { AU.playing = false; AU.seg = 0; AU.sent = 0; return auPaint(); }
    const sn = sentences(segs[AU.seg].text); if (AU.sent >= sn.length) { AU.seg++; AU.sent = 0; auPaint(); return auSpeak(); }
    const my = ++AU.tok, u = new SpeechSynthesisUtterance(sn[AU.sent]), v = voiceFor(segs[AU.seg].who);
    if (v) { u.voice = v; u.lang = v.lang; } else u.lang = "en-GB";
    u.rate = AU.rate; if (m.kind === "talk" && segs[AU.seg].who === "B" && (!v || v === voiceFor("A"))) u.pitch = 1.25;
    u.onend = () => { if (my !== AU.tok || !AU.playing) return; AU.sent++; auSpeak(); };
    u.onerror = e => { if (my !== AU.tok) return; if (e.error === "canceled" || e.error === "interrupted") return; AU.playing = false; auPaint(); toast("This device could not play the voice. Try Chrome, or read the transcript."); };
    try { speechSynthesis.speak(u); } catch (e) { AU.playing = false; } auPaint();
  }
  function auPlay(i, seg) {
    if (!canPlay()) return toast("This browser cannot read aloud. Use Chrome or read the transcript.");
    const m = ST.msgs[i]; if (!m || !m.data) return;
    if (AU.i === i && AU.playing && seg === undefined) return auStop(true);                 /* pause: keeps the place */
    if (AU.i === i && !AU.playing && seg === undefined && AU.mode !== "browser" && AUD && !AU.loading) {   /* resume the same part */
      AU.playing = true; const p = AUD.play(); if (p && p.catch) p.catch(() => { AU.playing = false; auPaint(); }); return auPaint();
    }
    if (AU.i !== i) { halt(); AU.i = i; AU.seg = 0; AU.sent = 0; }
    if (seg !== undefined) { AU.seg = seg; AU.sent = 0; }
    halt(); AU.playing = true; auPaint();
    if (AU.mode === "browser") setTimeout(auSpeak, 80); else auPlayClip();
  }
  function auStep(i, d) { const m = ST.msgs[i]; if (!m || !m.data) return; const n = m.data.segments.length, k = Math.max(0, Math.min(n - 1, (AU.i === i ? AU.seg : 0) + d)); if (AU.i === i && AU.playing) auPlay(i, k); else { if (AU.i !== i) halt(); AU.i = i; AU.seg = k; AU.sent = 0; if (AUD) { halt(); } auPaint(); } }
  function auRate() { AU.rateI = (AU.rateI + 1) % RATES.length; AU.rate = RATES[AU.rateI]; if (AU.mode === "browser") { if (AU.playing) auPlay(AU.i, AU.seg); else auPaint(); } else { if (AUD) AUD.playbackRate = AU.rate; auPaint(); } }

  /* join every part into one MP3 and save it */
  async function auDownload(i) {
    const m = ST.msgs[i]; if (!m || !m.data || AU.dl >= 0) return;
    const n = m.data.segments.length; AU.dl = i; AU.dlPct = 0; auPaint();
    try {
      const parts = []; for (let k = 0; k < n; k++) { parts.push(await clip(m, k)); AU.dlPct = Math.round((k + 1) / n * 100); auPaint(); }
      const url = URL.createObjectURL(new Blob(parts, { type: "audio/mpeg" })), a = document.createElement("a");
      a.href = url; a.download = "clio-ai-" + auSlug(m) + ".mp3"; document.body.appendChild(a); a.click();
      setTimeout(() => { a.remove(); URL.revokeObjectURL(url); }, 4000); toast("Audio downloaded.");
    } catch (e) {
      if (e.message === "auth") { /* sign-in prompt already shown */ }
      else if (e.status === 503) toast("The Clio AI voice is not set up yet, so there is no audio file to download.");
      else toast(e.message || "Could not make the audio file. Try again.");
    }
    AU.dl = -1; auPaint();
  }
  function auPaint() {
    root.querySelectorAll(".nbAu").forEach(el => {
      const i = +el.dataset.i, cur = AU.i === i, m = ST.msgs[i], n = m && m.data ? m.data.segments.length : 0, busy = cur && AU.playing && AU.loading;
      el.querySelector(".nbAuPlay").innerHTML = cur && AU.playing ? PAUSE : PLAY;
      el.querySelector(".nbAuPlay").setAttribute("aria-label", cur && AU.playing ? "Pause" : "Play");
      el.querySelector(".nbAuRate").textContent = AU.rate + "x";
      el.querySelector(".nbAuPos").textContent = "Part " + ((cur ? AU.seg : 0) + 1) + " of " + n + (busy ? " · loading voice" : "");
      el.querySelectorAll(".nbAuTx li").forEach((li, k) => li.classList.toggle("cur", cur && k === AU.seg));
      const nt = el.querySelector(".nbAuNote"); if (nt) nt.hidden = canPlay();
      const dl = el.querySelector(".nbAuDl"); if (dl) { const on = AU.dl === i; dl.disabled = AU.dl >= 0; dl.innerHTML = DLI + (on ? "Preparing audio " + AU.dlPct + "%" : "Download audio (MP3)"); }
      const hint = el.querySelector(".nbAuHint"); if (hint) hint.textContent = AU.mode === "browser" ? "Plays in this device's voice, so no audio file can be downloaded. Keep the screen on while listening." : "Clio AI voice. Keep the screen on while listening.";
      if (cur && AU.playing) { const li = el.querySelector(".nbAuTx li.cur"), box = el.querySelector(".nbAuTx"); if (li && box) box.scrollTop = Math.max(0, li.offsetTop - box.offsetTop - 20); }
    });
  }
  function auHtml(m, i) {
    const cur = AU.i === i, talk = m.kind === "talk";
    return (m.data.title ? "<h4>" + E(m.data.title) + "</h4>" : "") + '<div class="nbAu" data-i="' + i + '"><div class="nbAuBar"><button type="button" class="nbAuB" data-au="prev" aria-label="Previous part"><svg viewBox="0 0 24 24"><path d="M6 5h2v14H6zM20 5v14L9 12z"/></svg></button><button type="button" class="nbAuPlay" data-au="play" aria-label="Play">' + (cur && AU.playing ? PAUSE : PLAY) + '</button><button type="button" class="nbAuB" data-au="next" aria-label="Next part"><svg viewBox="0 0 24 24"><path d="M16 5h2v14h-2zM4 5v14l11-7z"/></svg></button><button type="button" class="nbAuRate" data-au="rate" aria-label="Speed">' + AU.rate + 'x</button><span class="nbAuPos">Part ' + ((cur ? AU.seg : 0) + 1) + " of " + m.data.segments.length + "</span></div>"
      + '<p class="nbAuNote"' + (canPlay() ? " hidden" : "") + ">This browser cannot read aloud. Use Chrome to listen, or read the transcript below.</p>"
      + '<ol class="nbAuTx">' + m.data.segments.map((g, k) => '<li data-as="' + i + ":" + k + '" class="' + (cur && k === AU.seg ? "cur" : "") + '">' + (talk ? "<b>" + (g.who === "B" ? "Host B" : "Host A") + "</b>" : "") + E(g.text) + "</li>").join("") + "</ol>"
      + '<div class="nbAuAct"><button type="button" class="nbAuDl" data-au="dl">' + DLI + 'Download audio (MP3)</button><button type="button" data-au="copy">Copy transcript</button><span class="nbAuHint">Clio AI voice. Keep the screen on while listening.</span></div></div>';
  }
  function studioHtml(m, i) {
    const d = m.data; let h = "";
    if (m.kind === "summary") h = "<p>" + E(d.overview) + "</p><h5>Key points</h5><ul>" + d.key_points.map(x => "<li>" + E(x) + "</li>").join("") + "</ul>" + terms(d.terms);
    else if (m.kind === "guide") h = (d.title ? "<h4>" + E(d.title) + "</h4>" : "") + d.sections.map(s => "<h5>" + E(s.heading) + "</h5><ul>" + s.points.map(x => "<li>" + E(x) + "</li>").join("") + "</ul>").join("") + terms(d.key_terms) + (d.review_questions.length ? "<h5>Revision questions</h5><ol>" + d.review_questions.map(x => "<li>" + E(x) + "</li>").join("") + "</ol>" : "");
    else if (m.kind === "faq") h = d.items.map(x => '<details class="nbQa"><summary>' + E(x.q) + "</summary><p>" + E(x.a) + "</p></details>").join("");
    else if (m.kind === "quiz") {
      m.picks = m.picks || {}; const done = Object.keys(m.picks).length === d.questions.length, score = d.questions.filter((q, k) => m.picks[k] === q.answer).length;
      h = d.questions.map((q, k) => { const p = m.picks[k]; return '<div class="nbQz"><p><b>' + (k + 1) + ".</b> " + E(q.q) + "</p>" + q.options.map((o, j) => '<button type="button" class="nbOp' + (p === undefined ? "" : j === q.answer ? " ok" : j === p ? " bad" : " dim") + '" data-q="' + i + ":" + k + ":" + j + '"' + (p === undefined ? "" : " disabled") + "><i>" + "ABCD"[j] + "</i>" + E(o) + "</button>").join("") + (p !== undefined ? '<div class="nbWhy">' + (p === q.answer ? "Correct. " : "Not quite. ") + E(q.why) + "</div>" : "") + "</div>"; }).join("") + (done ? '<div class="nbScore">You scored ' + score + " out of " + d.questions.length + ".</div>" : "");
    } else if (m.kind === "lecture" || m.kind === "talk") h = auHtml(m, i);
    else if (m.kind === "cards") { m.flip = m.flip || {}; h = '<div class="nbCards">' + d.cards.map((c, k) => '<button type="button" class="nbFc' + (m.flip[k] ? " fl" : "") + '" data-f="' + i + ":" + k + '"><small>' + (m.flip[k] ? "Answer" : "Tap to flip") + "</small><span>" + E(m.flip[k] ? c.back : c.front) + "</span></button>").join("") + "</div>"; }
    return '<div class="nbSt"><div class="nbStH"><b>' + LBL[m.kind] + "</b>" + (m.focus ? "<span>Focus: " + E(m.focus) + "</span>" : "") + "</div>" + h + "</div>";
  }

  /* ---------- painting ---------- */
  const STARTERS = ["Summarise the main ideas in these sources", "What are the key definitions I must know?", "Give me likely exam questions on this material"];
  function paintSrcs() {
    const box = $1("#nbList"); if (!box) return; const on = ST.srcs.filter(s => s.on).length;
    $1("#nbCnt").textContent = on; $1("#nbSrcBtn").classList.toggle("has", on > 0);
    box.innerHTML = ST.srcs.length ? ST.srcs.map(s => { const ok = supported(s), cls = s.state === "ready" ? "ok" : s.state === "loading" ? "ld" : s.state === "error" || s.state === "empty" ? "er" : "";
      return '<label class="nbRow' + (s.on ? " on" : "") + (ok ? "" : " no") + '"><input type="checkbox" data-s="' + E(s.id) + '"' + (s.on ? " checked" : "") + (ok ? "" : " disabled") + '><span class="nbBx"></span><span class="nbTx"><b>' + E(s.title) + '</b><small class="' + cls + '">' + (ok ? (s.msg || (s.own ? "Your file" : (TY[s.res && s.res.type] || "Resource") + (s.res && s.res.session ? " · " + E(s.res.session) : ""))) : "Cannot be read yet (" + E(extOf(s).toUpperCase() || "file") + "). Use a PDF.") + "</small></span>" + (s.own ? '<button type="button" class="nbRm" data-rm="' + E(s.id) + '" aria-label="Remove">✕</button>' : "") + "</label>"; }).join("")
      : '<p class="nbEmpty">No readable files in this course yet. Add your own PDF or paste your notes below.</p>';
  }
  function paintFeed(keep) {
    const f = $1("#nbFeed"), sy = f.scrollTop, bottom = f.scrollHeight - f.scrollTop - f.clientHeight < 80, n = live().length;
    if (!ST.msgs.length) {
      f.innerHTML = '<div class="nbHero"><div class="nbSpark"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/></svg></div><h2>' + (n ? "Ask anything about your sources." : "Pick sources to begin.") + "</h2><p>" + (n ? "Answers come only from the " + n + " source" + (n > 1 ? "s" : "") + " you selected, with numbered citations you can open." : "Tick one or more files for the course on the left, or add your own PDF or notes. Then ask questions or make a study guide, quiz or flashcards.") + "</p>" + (n ? '<div class="nbSug">' + STARTERS.map(x => '<button type="button" data-ask="' + E(x) + '">' + E(x) + "</button>").join("") + "</div>" : '<button type="button" class="btn p nbOpenSrc" data-nb="srcs">Choose sources</button>') + "</div>";
    } else {
      f.innerHTML = ST.msgs.map((m, i) => m.role === "user" ? '<div class="nbU"><div>' + E(m.text) + "</div></div>"
        : m.role === "studio" ? '<div class="nbA" data-i="' + i + '">' + studioHtml(m, i) + "</div>"
        : m.role === "note" ? '<div class="nbNote">' + E(m.text) + "</div>"
        : '<div class="nbA" data-i="' + i + '"><div class="nbAt">' + (m.text ? fmtAns(m.text, m.ex) : m.err ? "" : '<span class="nbDots"><i></i><i></i><i></i></span>') + "</div>" + (m.err ? '<div class="nbErr">' + E(m.err) + "</div>" : "") + srcBox(m.ex, i) + "</div>").join("");
    }
    f.scrollTop = keep === "end" || bottom ? f.scrollHeight : sy;
  }
  function paintAll() { paintSrcs(); paintFeed(); paintDock(); }
  function paintDock() {
    const n = live().length, b = ST.busy; $1("#nbSend").innerHTML = b ? '<svg viewBox="0 0 24 24"><rect x="7" y="7" width="10" height="10" rx="2"/></svg>' : '<svg viewBox="0 0 24 24"><path d="M12 19V6M6 11l6-6 6 6"/></svg>';
    $1("#nbSend").setAttribute("aria-label", b ? "Stop" : "Send"); $1("#nbIn").placeholder = n ? "Ask about your sources…" : "Choose a source first…";
    root.querySelectorAll("[data-k]").forEach(x => x.disabled = !n || b); $1("#nbIn").disabled = !n;
    $1("#nbFocusW").hidden = !ST.studioOpen;
  }

  /* ---------- talking to the server ---------- */
  async function tok_() { const { data: { session } } = await sb.auth.getSession(); if (!session) { toast("Please sign in again."); close(); openAuth("in"); return null; } return session.access_token; }
  function post(body, ctl) { return tok_().then(t => t ? fetch("/api/notebook", { method: "POST", signal: ctl && ctl.signal, headers: { "content-type": "application/json", authorization: "Bearer " + t }, body: JSON.stringify(body) }) : null); }
  const apiErr = async r => { let m = "Something went wrong. Please try again."; try { m = (await r.json()).error || m; } catch (e) {} return m; };

  async function ask(question) {
    question = String(question || "").trim(); if (!question || ST.busy) return;
    if (!live().length) { toast("Choose at least one source first."); return open_srcs(true); }
    const prev = [...ST.msgs].reverse().find(m => m.role === "user"), hits = search(question, 8, prev && prev.text);
    const hist = ST.msgs.filter(m => (m.role === "user" || m.role === "ai") && m.text && !m.err).slice(-6).map(m => ({ role: m.role === "ai" ? "assistant" : "user", content: m.text }));
    ST.msgs.push({ role: "user", text: question });
    if (!hits.length) { ST.msgs.push({ role: "note", text: "I could not find anything about that in the selected sources. Try different words, or tick more sources." }); paintAll(); $1("#nbFeed").scrollTop = 1e9; return save(); }
    const a = { role: "ai", text: "", ex: hits.map(h => ({ title: h.title, p: h.p, t: h.t })), live: true }; ST.msgs.push(a);
    ST.busy = true; ST.ctl = new AbortController(); paintAll(); paintFeed("end");
    try {
      const r = await post({ mode: "chat", question, history: hist, excerpts: toEx(hits) }, ST.ctl); if (!r) throw new Error("auth");
      if (!r.ok) throw new Error(await apiErr(r));
      if (!r.body || !r.body.getReader) { a.text = await r.text(); }
      else { const rd = r.body.getReader(), dec = new TextDecoder(); let last = 0; for (;;) { const { done, value } = await rd.read(); if (done) break; a.text += dec.decode(value, { stream: true }); const now = Date.now(); if (now - last > 70) { last = now; livePaint(a); } } }
      if (a.text.includes("[[ERROR]]")) { a.text = a.text.replace("[[ERROR]]", "").trim(); a.err = "The answer was cut short. Tap Send to try again."; }
      if (!a.text.trim() && !a.err) a.err = "The assistant sent an empty answer. Please try again.";
    } catch (e) { if (e.name === "AbortError") { a.err = a.text ? "Stopped." : ""; if (!a.text) ST.msgs.splice(ST.msgs.indexOf(a), 1); } else if (e.message !== "auth") a.err = e.message || "Could not reach the assistant."; }
    delete a.live; ST.busy = false; ST.ctl = null; paintAll(); paintFeed("end"); save();
  }
  function livePaint(a) { const i = ST.msgs.indexOf(a), el = $1('.nbA[data-i="' + i + '"] .nbAt'), f = $1("#nbFeed"); if (!el) return; const stick = f.scrollHeight - f.scrollTop - f.clientHeight < 90; el.innerHTML = fmtAns(a.text.replace("[[ERROR]]", ""), a.ex); if (stick) f.scrollTop = f.scrollHeight; }

  async function studio(kind) {
    if (ST.busy) return; if (!live().length) { toast("Choose at least one source first."); return open_srcs(true); }
    const focus = $1("#nbFocus").value.trim().slice(0, 140), L = focus ? search(focus, 12) : sample(14, 14000);
    if (!L.length) { ST.msgs.push({ role: "note", text: focus ? "Nothing in the selected sources matches that focus. Try other words." : "The selected sources have no readable text." }); return paintAll(); }
    ST.busy = true; ST.ctl = new AbortController(); const ph = { role: "ai", text: "", live: true, ex: null }; ST.msgs.push({ role: "user", text: LBL[kind] + (focus ? ": " + focus : "") }); ST.msgs.push(ph); paintAll(); paintFeed("end");
    try {
      const r = await post({ mode: "studio", kind, focus, excerpts: toEx(L) }, ST.ctl); if (!r) throw new Error("auth");
      if (!r.ok) throw new Error(await apiErr(r));
      const j = await r.json(), i = ST.msgs.indexOf(ph); ST.msgs[i] = { role: "studio", kind: j.kind, data: j.data, focus };
      try { if (window.clioSave && (j.kind === "cards" || j.kind === "quiz")) window.clioSave(j.kind, j.data, ST.course, focus); } catch (x) {}
      if (!focus && live().reduce((a, s) => a + s.chunks.length, 0) > L.length * 3) ST.msgs.splice(i + 1, 0, { role: "note", text: "Made from a spread of passages across your sources. Add a focus topic to target one part." });
    } catch (e) { const i = ST.msgs.indexOf(ph); if (e.name === "AbortError" || e.message === "auth") ST.msgs.splice(i - 1, 2); else { ph.live = false; ph.err = e.message || "Could not reach the assistant."; } }
    ST.busy = false; ST.ctl = null; paintAll(); paintFeed("end"); save();
  }

  /* ---------- open / close ---------- */
  function build() {
    if (ST.built) return; ST.built = true;
    root.innerHTML = '<div class="nbTop"><button type="button" class="ib" data-nb="close" aria-label="Close">✕</button><b>Study Notebook</b><span class="nbBeta">Beta</span><span class="nbGrow"></span><button type="button" class="btn s" id="nbSrcBtn" data-nb="srcs">Sources <i id="nbCnt">0</i></button><button type="button" class="btn s" data-nb="clear">New chat</button></div>'
      + '<div class="nbBody"><aside class="nbSide" id="nbSide"><div class="nbSideIn"><label class="nbLb" for="nbCourse">Course</label><select class="inp" id="nbCourse"></select>'
      + '<div class="nbLb" style="margin-top:18px">Sources <small>(tick up to ' + MAXSRC + ")</small></div><div id=\"nbList\" class=\"nbList\"></div>"
      + '<div class="nbAdd"><label class="btn s nbUp">Add my PDF<input type="file" id="nbFile" accept=".pdf,.txt,.md,application/pdf,text/plain" hidden></label><button type="button" class="btn s" data-nb="paste">Paste notes</button></div>'
      + '<div class="nbAdd nbVoiceRow"><button type="button" class="btn s" data-nb="vrec">Record lecture</button><label class="btn s nbUp">Add lecture recording<input type="file" id="nbAudio" accept="audio/*,.m4a,.mp3,.wav,.aac,.ogg,.opus,.amr,.webm" hidden></label></div><p class="nbVs" id="nbVs" hidden></p><p class="nbFine nbVn"><b>Ask your lecturer first.</b> Take permission before you record a class, and use recordings only for your own study. Recordings are turned into text and added as a source. For long lectures with full notes, use Nuasa Listen.</p>'
      + '<div class="nbPaste" id="nbPaste" hidden><input class="inp" id="nbPT" placeholder="Title (optional)" maxlength="80"><textarea class="inp" id="nbPX" rows="6" placeholder="Paste lecture notes or text here"></textarea><button type="button" class="btn p" data-nb="pasteGo" style="height:42px">Add notes</button></div>'
      + '<p class="nbFine">Your own files stay on this device. Only the few passages that match each question are sent to the AI.</p></div></aside>'
      + '<main class="nbMain"><div class="nbFeed" id="nbFeed" aria-live="polite"></div><div class="nbDock"><div class="nbTools" id="nbTools"><span>Make</span>'
      + ["lecture:Audio lecture", "talk:Audio discussion", "summary:Summary", "guide:Study guide", "faq:FAQ", "quiz:Quiz", "cards:Flashcards"].map(x => { const [k, l] = x.split(":"); return '<button type="button" data-k="' + k + '">' + l + "</button>"; }).join("")
      + '<button type="button" class="nbFx" data-nb="focus">Focus…</button></div><div class="nbFocusW" id="nbFocusW" hidden><input class="inp" id="nbFocus" maxlength="140" placeholder="Optional: only use passages about… (e.g. depreciation methods)"></div>'
      + '<div class="nbBar"><textarea id="nbIn" rows="1" maxlength="600" placeholder="Choose a source first…" aria-label="Ask a question"></textarea><button type="button" id="nbMic" class="nbMic" aria-label="Ask by voice" title="Ask by voice"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg></button><button type="button" id="nbSend" class="nbSend" aria-label="Send"></button></div>'
      + '<p class="nbFine nbC2">Answers come only from your selected sources and can still be wrong. Check important points in the original material.</p></div></main></div>';
    root.addEventListener("click", onClick); root.addEventListener("change", onChange);
    const inp = $1("#nbIn"); inp.addEventListener("keydown", e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); } });
    inp.addEventListener("input", () => { inp.style.height = "auto"; inp.style.height = Math.min(160, inp.scrollHeight) + "px"; });
    $1("#nbFile").addEventListener("change", e => { [...e.target.files].forEach(addOwn); e.target.value = ""; });
    $1("#nbAudio").addEventListener("change", e => { const f = e.target.files && e.target.files[0]; e.target.value = ""; if (f) voiceFile(f); });
    const co = $1("#nbCourse"); co.innerHTML = '<option value="">General (files not in a course)</option>' + C.map(c => '<option value="' + E(c[4]) + '">' + E(c[0] + " · " + c[1]) + "</option>").join("");
    co.addEventListener("change", () => switchCourse(co.value));
    document.addEventListener("keydown", e => { if (e.key === "Escape" && root.classList.contains("show") && !document.querySelector("#bk.show")) close(); });
  }
  function send() { if (ST.busy) { ST.ctl && ST.ctl.abort(); return; } const i = $1("#nbIn"), v = i.value; i.value = ""; i.style.height = "auto"; ask(v); }
  function open_srcs(on) { ST.srcOpen = on === undefined ? !ST.srcOpen : on; $1("#nbSide").classList.toggle("open", ST.srcOpen); }
  function switchCourse(id) {
    if (ST.ctl) ST.ctl.abort(); auStop(); save(); ST.course = id; const keepOwn = ST.srcs.filter(s => s.own); ST.srcs = keepOwn; const on = restore(); syncSrcs();
    ST.srcs.forEach(s => { if (s.res && on.includes(s.id) && supported(s)) { s.on = true; loadSrc(s); } }); $1("#nbCourse").value = id; paintAll(); paintFeed("end");
  }
  function onChange(e) { const t = e.target; if (t.dataset && t.dataset.s) toggle(t.dataset.s); }
  function onClick(e) {
    const t = e.target; let b;
    if ((b = t.closest("[data-nb]"))) { const a = b.dataset.nb;
      if (a === "close") close(); else if (a === "srcs") open_srcs();
      else if (a === "clear") { if (ST.ctl) ST.ctl.abort(); auStop(); ST.msgs = []; save(); paintAll(); }
      else if (a === "paste") { $1("#nbPaste").hidden = !$1("#nbPaste").hidden; }
      else if (a === "pasteGo") { addPaste($1("#nbPT").value, $1("#nbPX").value); $1("#nbPX").value = ""; $1("#nbPT").value = ""; $1("#nbPaste").hidden = true; }
      else if (a === "vrec") voiceRecord();
      else if (a === "focus") { ST.studioOpen = !ST.studioOpen; paintDock(); if (ST.studioOpen) $1("#nbFocus").focus(); }
      return; }
    if ((b = t.closest("[data-rm]"))) { e.preventDefault(); ST.srcs = ST.srcs.filter(s => s.id !== b.dataset.rm); paintAll(); return; }
    if (t.closest("#nbMic")) return micAsk();
    if (t.closest("#nbSend")) return send();
    if ((b = t.closest("[data-k]"))) return studio(b.dataset.k);
    if ((b = t.closest("[data-ask]"))) return ask(b.dataset.ask);
    if ((b = t.closest(".nbC"))) { const box = b.closest(".nbA"), d = box && box.querySelector(".nbSrc"); if (d) { d.open = true; const x = d.querySelector('[data-e="' + b.dataset.c + '"]'); if (x) { d.querySelectorAll(".nbEx").forEach(y => y.classList.remove("hi")); x.classList.add("hi"); x.scrollIntoView({ block: "nearest", behavior: "smooth" }); } } return; }
    if ((b = t.closest("[data-q]"))) { const [i, k, j] = b.dataset.q.split(":").map(Number), m = ST.msgs[i]; if (m && m.kind === "quiz") { m.picks = m.picks || {}; if (m.picks[k] === undefined) { m.picks[k] = j; paintFeed(); save(); } } return; }
    if ((b = t.closest("[data-au]"))) { const box = b.closest(".nbAu"), i = box ? +box.dataset.i : -1, a = b.dataset.au;
      if (a === "play") auPlay(i); else if (a === "prev") auStep(i, -1); else if (a === "next") auStep(i, 1); else if (a === "rate") auRate();
      else if (a === "dl") auDownload(i);
      else if (a === "copy") { const m = ST.msgs[i]; if (m && m.data) { const tx = m.data.segments.map(g => (m.kind === "talk" ? (g.who === "B" ? "Host B: " : "Host A: ") : "") + g.text).join("\n\n"); (navigator.clipboard ? navigator.clipboard.writeText(tx) : Promise.reject()).then(() => toast("Transcript copied."), () => toast("Could not copy.")); } }
      return; }
    if ((b = t.closest("[data-as]"))) { const [i, k] = b.dataset.as.split(":").map(Number); if (canPlay()) auPlay(i, k); return; }
    if ((b = t.closest("[data-f]"))) { const [i, k] = b.dataset.f.split(":").map(Number), m = ST.msgs[i]; if (m) { m.flip = m.flip || {}; m.flip[k] = !m.flip[k]; paintFeed(); } return; }
  }
  function open(courseId, resId) {
    if (!sb) return toast("Library service is not reachable.");
    if (!S.user) { toast("Sign in to use the Study Notebook."); return openAuth("in"); }
    build(); let id = courseId; if (id === undefined) { try { id = localStorage.getItem(LSK + "last") || ""; } catch (e) { id = ""; } }
    if (!C.some(c => String(c[4]) === String(id))) id = "";
    root.classList.add("show"); document.body.style.overflow = "hidden"; ST.srcOpen = false; ST.studioOpen = false; $1("#nbSide").classList.remove("open");
    const co = $1("#nbCourse"); co.innerHTML = '<option value="">General (files not in a course)</option>' + C.map(c => '<option value="' + E(c[4]) + '">' + E(c[0] + " · " + c[1]) + "</option>").join("");
    ST.course = String(id); ST.srcs = ST.srcs.filter(s => s.own); const on = restore(); syncSrcs(); co.value = ST.course;
    ST.srcs.forEach(s => { if (s.res && (on.includes(s.id) || (resId !== undefined && s.id === "r" + resId)) && supported(s)) { s.on = true; loadSrc(s); } });
    paintAll(); paintFeed("end"); if (matchMedia("(max-width:860px)").matches && !ST.srcs.some(s => s.on)) open_srcs(true);
  }
  function close() { voiceCancel(); if (ST.ctl) ST.ctl.abort(); auStop(); save(); root.classList.remove("show"); const o = ["#erp", "#adm", "#pjp"].some(s => document.querySelector(s) && document.querySelector(s).classList.contains("show")); if (!o) document.body.style.overflow = ""; }
  window.nbkOpen = open;
  document.addEventListener("click", e => { const b = e.target.closest("[data-nbk]"); if (b) { e.preventDefault(); if (typeof od === "function") try { od(false); } catch (x) {} open(b.dataset.nbk === "" ? undefined : b.dataset.nbk); } });
})();
