/* ---------- Clio AI voice input (shared by the Study Notebook and Nuasa Listen) ----------
   window.NuasaVoice = {
     consent()            -> Promise<boolean>   the "ask your lecturer first" permission box (must be ticked to continue)
     record(opts)         -> Promise<{stop(), cancel(), seconds()}>   records the microphone (speech or a voice note)
     decode(file)         -> Promise<Float32Array>   any audio file the browser can read, as 16 kHz mono
     transcribe(pcm, o)   -> Promise<string>   speech-to-text through /api/listen (same limits as Nuasa Listen)
   }
   Nothing is stored here: the audio stays in memory, only short cleaned WAV parts (under 45 s) go to /api/listen. */
(function () {
  "use strict";
  const SR = 16000, wait = ms => new Promise(r => setTimeout(r, ms));
  const T = m => { try { if (typeof toast === "function") toast(m); } catch (e) {} };

  /* ===================== permission box ===================== */
  let css = false;
  function addCss() {
    if (css) return; css = true; const s = document.createElement("style");
    s.textContent = ".nvOv{position:fixed;inset:0;z-index:100000;display:grid;place-items:center;padding:18px;background:rgba(0,0,0,.55);-webkit-backdrop-filter:blur(3px);backdrop-filter:blur(3px)}"
      + ".nvBox{width:min(460px,100%);max-height:92vh;overflow:auto;background:var(--card,#fff);color:var(--fg,#111);border:1px solid var(--line,#ddd);border-radius:20px;padding:22px 20px 18px;box-shadow:0 24px 70px rgba(0,0,0,.35);font-family:inherit}"
      + ".nvBox h3{margin:0 0 10px;font-size:20px;line-height:1.25}.nvBox p{margin:0 0 10px;font-size:14.5px;line-height:1.55;color:var(--fg,#111)}"
      + ".nvBox ul{margin:0 0 12px;padding-left:20px;font-size:14px;line-height:1.55}.nvBox li{margin-bottom:5px}"
      + ".nvCk{display:flex;gap:11px;align-items:flex-start;padding:12px 13px;border:1px solid var(--line,#ddd);border-radius:14px;margin:12px 0;cursor:pointer;font-size:14.5px;line-height:1.45;font-weight:600}"
      + ".nvCk input{width:20px;height:20px;margin:1px 0 0;flex:none;accent-color:var(--g,#22c55e)}"
      + ".nvAct{display:flex;gap:10px;justify-content:flex-end;flex-wrap:wrap}.nvAct button{height:44px;padding:0 20px;border-radius:99px;border:1px solid var(--line,#ddd);background:transparent;color:var(--fg,#111);font:inherit;font-weight:700;font-size:14.5px;cursor:pointer}"
      + ".nvAct .go{background:var(--g,#22c55e);border-color:var(--g,#22c55e);color:#04130a}.nvAct .go:disabled{opacity:.4;cursor:not-allowed}";
    document.head.appendChild(s);
  }
  function consent() {
    addCss();
    return new Promise(res => {
      const ov = document.createElement("div"); ov.className = "nvOv"; ov.setAttribute("role", "dialog"); ov.setAttribute("aria-modal", "true"); ov.setAttribute("aria-label", "Ask your lecturer first");
      ov.innerHTML = '<div class="nvBox"><h3>Ask your lecturer first</h3>'
        + "<p>Take your lecturer's permission before you record a class. Some lecturers do not allow recording, and recording without permission can break university rules and privacy law.</p>"
        + "<ul><li>Use the recording and notes only for your own study.</li><li>Do not share, post or forward a lecturer's voice or a class discussion without their consent.</li><li>Classmates' voices may be picked up too. Be considerate of them.</li><li>Stop recording if your lecturer asks you to.</li></ul>"
        + '<label class="nvCk"><input type="checkbox" id="nvOk"><span>I have my lecturer\'s permission to record this lecture.</span></label>'
        + '<div class="nvAct"><button type="button" data-n="0">Cancel</button><button type="button" class="go" data-n="1" disabled>Continue</button></div></div>';
      const done = v => { document.removeEventListener("keydown", key, true); ov.remove(); res(v); };
      const key = e => { if (e.key === "Escape") { e.stopPropagation(); done(false); } };
      ov.addEventListener("change", e => { if (e.target.id === "nvOk") ov.querySelector(".go").disabled = !e.target.checked; });
      ov.addEventListener("click", e => { const b = e.target.closest("[data-n]"); if (b) { if (b.dataset.n === "1" && !ov.querySelector("#nvOk").checked) return; done(b.dataset.n === "1"); } else if (e.target === ov) done(false); });
      document.addEventListener("keydown", key, true); document.body.appendChild(ov);
      const c = ov.querySelector("#nvOk"); if (c) c.focus();
    });
  }

  /* ===================== audio helpers ===================== */
  function down(f32, sr) {                                 /* any rate -> 16 kHz, box averaged */
    if (sr === SR) return f32;
    const ratio = sr / SR, n = Math.floor(f32.length / ratio), out = new Float32Array(n);
    for (let i = 0; i < n; i++) { const a = Math.floor(i * ratio), b = Math.min(f32.length, Math.floor((i + 1) * ratio)); let s = 0; for (let j = a; j < b; j++) s += f32[j]; out[i] = s / Math.max(1, b - a); }
    return out;
  }
  function toWav(f32) {
    let peak = 0; for (let i = 0; i < f32.length; i++) { const v = Math.abs(f32[i]); if (v > peak) peak = v; }
    const g = peak > .002 ? Math.min(14, .9 / peak) : 1, n = f32.length, buf = new ArrayBuffer(44 + n * 2), dv = new DataView(buf);
    const w = (o, t) => { for (let k = 0; k < t.length; k++) dv.setUint8(o + k, t.charCodeAt(k)); };
    w(0, "RIFF"); dv.setUint32(4, 36 + n * 2, true); w(8, "WAVEfmt "); dv.setUint32(16, 16, true); dv.setUint16(20, 1, true); dv.setUint16(22, 1, true);
    dv.setUint32(24, SR, true); dv.setUint32(28, SR * 2, true); dv.setUint16(32, 2, true); dv.setUint16(34, 16, true); w(36, "data"); dv.setUint32(40, n * 2, true);
    for (let i = 0; i < n; i++) dv.setInt16(44 + i * 2, Math.max(-32768, Math.min(32767, Math.round(f32[i] * g * 32767))), true);
    return new Blob([buf], { type: "audio/wav" });
  }
  const b64 = b => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(",")[1]); r.onerror = rej; r.readAsDataURL(b); });
  const rmsOf = (a, s, e) => { let t = 0; for (let i = s; i < e; i++) t += a[i] * a[i]; return Math.sqrt(t / Math.max(1, e - s)); };

  /* cut at the quietest moment near the end of each part so no word is split */
  function cutParts(pcm) {
    const parts = [], MAX = 40 * SR, MIN = 24 * SR, WIN = Math.round(.1 * SR); let p = 0;
    while (p < pcm.length) {
      let end = Math.min(pcm.length, p + MAX);
      if (end < pcm.length) { let best = end, bv = 1e9; for (let c = p + MIN; c + WIN <= end; c += WIN) { const v = rmsOf(pcm, c, c + WIN); if (v < bv) { bv = v; best = c + WIN; } } end = best; }
      parts.push(pcm.subarray(p, end)); p = end;
    }
    return parts;
  }
  function hasSpeech(a) {                                  /* skip silence so it never costs transcription time */
    const F = Math.round(.03 * SR), v = []; for (let i = 0; i + F <= a.length; i += F) v.push(rmsOf(a, i, i + F));
    if (v.length < 5) return false; const s = v.slice().sort((x, y) => x - y), floor = s[Math.floor(s.length * .15)] || 0, peak = s[s.length - 1];
    return peak > .004 && v.filter(x => x > Math.max(floor * 2.5, .003)).length >= Math.max(3, v.length * .04);
  }

  /* ===================== microphone ===================== */
  async function record(opts) {
    opts = opts || {};
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || !(window.AudioContext || window.webkitAudioContext)) throw new Error("This browser cannot record. Try the latest Chrome, Edge or Safari.");
    let stream;
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 } }); }
    catch (e) { throw new Error(e && e.name === "NotAllowedError" ? "Allow microphone access to record." : "No microphone was found."); }
    const AC = window.AudioContext || window.webkitAudioContext, ctx = new AC(); try { if (ctx.state === "suspended") await ctx.resume(); } catch (e) {}
    const src = ctx.createMediaStreamSource(stream), node = ctx.createScriptProcessor(4096, 1, 1), mute = ctx.createGain(), bufs = []; mute.gain.value = 0;
    let n = 0, wl = null, closed = false;
    node.onaudioprocess = e => { if (closed) return; const d = e.inputBuffer.getChannelData(0); bufs.push(new Float32Array(d)); n += d.length; if (opts.onLevel) { let s = 0; for (let i = 0; i < d.length; i += 8) s += d[i] * d[i]; opts.onLevel(Math.sqrt(s / (d.length / 8))); } if (opts.maxSeconds && n / ctx.sampleRate >= opts.maxSeconds && opts.onLimit) { const f = opts.onLimit; opts.onLimit = null; f(); } };
    src.connect(node); node.connect(mute); mute.connect(ctx.destination);
    try { if (navigator.wakeLock) wl = await navigator.wakeLock.request("screen"); } catch (e) {}
    const shut = () => { if (closed) return; closed = true; try { node.disconnect(); src.disconnect(); } catch (e) {} try { stream.getTracks().forEach(t => t.stop()); } catch (e) {} try { ctx.close(); } catch (e) {} try { wl && wl.release(); } catch (e) {} };
    return {
      seconds: () => n / ctx.sampleRate,
      cancel: shut,
      stop: () => { const sr = ctx.sampleRate; shut(); const all = new Float32Array(n); let o = 0; bufs.forEach(b => { all.set(b, o); o += b.length; }); return down(all, sr); },
    };
  }

  /* ===================== file -> 16 kHz mono ===================== */
  async function decode(file) {
    const AC = window.OfflineAudioContext || window.webkitOfflineAudioContext; if (!AC) throw new Error("This browser cannot read audio files.");
    const raw = await file.arrayBuffer(), oc = new AC(1, SR, SR);
    const ab = await new Promise((res, rej) => { const p = oc.decodeAudioData(raw, res, rej); if (p && p.catch) p.catch(rej); }).catch(() => { throw new Error("Could not read that file. Try an MP3, M4A, WAV or voice note."); });
    const n = ab.length, mono = new Float32Array(n); for (let c = 0; c < ab.numberOfChannels; c++) { const d = ab.getChannelData(c); for (let k = 0; k < n; k++) mono[k] += d[k] / ab.numberOfChannels; }
    return mono;
  }

  /* ===================== speech to text ===================== */
  async function sb_token() { const r = await sb.auth.getSession(); return r && r.data && r.data.session ? r.data.session.access_token : null; }
  async function sendPart(wav, o) {
    for (let attempt = 0; attempt < 5; attempt++) {
      if (o.signal && o.signal.aborted) throw new Error("Stopped.");
      const t = await sb_token(); if (!t) throw new Error("Please sign in again.");
      let r, d = {};
      try { r = await fetch("/api/listen", { method: "POST", signal: o.signal, headers: { "content-type": "application/json", authorization: "Bearer " + t }, body: JSON.stringify({ mode: "transcribe", audio: wav, lang: o.lang || "", prompt: o.prompt || "", far: !!o.far }) }); }
      catch (e) { if (e && e.name === "AbortError") throw new Error("Stopped."); await wait(3500); continue; }
      try { d = await r.json(); } catch (e) {}
      if (r.ok) return d.segs || [];
      const m = d.error || "Transcription failed.";
      if (r.status === 401) throw new Error(m);
      if (r.status === 400) return [];
      if (r.status === 429) { if (/today|tomorrow|full for|not set up|usage/i.test(m)) throw new Error(m); await wait(Math.max(10, Math.min(60, parseInt(r.headers.get("retry-after") || "15", 10) || 15)) * 1000); continue; }
      if (r.status === 500 && /set up|key|admin/i.test(m)) throw new Error(m);
      await wait(4000);
    }
    throw new Error("The transcription service is busy. Try again in a few minutes.");
  }
  async function transcribe(pcm, o) {
    o = o || {}; const parts = cutParts(pcm).filter(hasSpeech);
    if (!parts.length) throw new Error("No speech was picked up. Speak closer to the phone and try again.");
    const out = [];
    for (let i = 0; i < parts.length; i++) {
      if (o.onProgress) o.onProgress(i, parts.length);
      const segs = await sendPart(await b64(toWav(parts[i])), o); segs.forEach(s => s && s.t && out.push(s.t));
    }
    if (o.onProgress) o.onProgress(parts.length, parts.length);
    const text = out.join(" ").replace(/\s+/g, " ").trim();
    if (!text) throw new Error("No clear speech was picked up. Speak closer to the phone and try again.");
    return text;
  }

  window.NuasaVoice = { consent, record, decode, transcribe, _t: { cutParts, hasSpeech, toWav, down } };
})();
