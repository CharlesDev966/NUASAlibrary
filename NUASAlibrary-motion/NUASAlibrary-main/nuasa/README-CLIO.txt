CLIO AI UPDATE: what to do (3 steps)

STEP 1. Supabase (one time)
  Open Supabase > SQL Editor > New query.
  Paste everything from sql/clio.sql and press Run.
  (Safe to run twice. Each student only sees their own rows.)

STEP 2. Upload these files to GitHub, keeping the same folders
  NEW   css/clio.css
  NEW   js/app/clio.js
  NEW   sql/clio.sql              (just for your records)
  EDIT  index.html                (menu + footer Clio links, plus 2 lines that load clio.css and clio.js)
  EDIT  js/app/notebook.js        (one added line: sends finished flashcards/quizzes to Clio)
  EDIT  sw.js                     (version v32 -> v33 so phones fetch the new files)
  If you changed index.html, notebook.js or sw.js after the zip you sent me, make the small edits by hand
  instead of replacing the file (they are listed at the bottom).

STEP 3. Deploy, open the site, tap Clio in the side menu.

HAND EDITS (if you do not want to replace the whole file)
  index.html
    a) after   <link rel="stylesheet" href="/css/listen.css">   add   <link rel="stylesheet" href="/css/clio.css">
    b) after   <script src="/js/app/notebook.js"></script>      add   <script src="/js/app/clio.js"></script>
    c) side menu: <a href="#nlm" class="mi big" title="AI study notebooks for your courses">
       becomes    <a href="#" class="mi big" id="dClio" data-clio="" title="Open Clio, your AI study tracker and notebook">
    d) footer:    <a href="#nlm">Clio</a>   becomes   <a href="#" data-clio="">Clio</a>
  js/app/notebook.js
    find   ST.msgs[i] = { role: "studio", kind: j.kind, data: j.data, focus };
    add this line right after it:
      try { if (window.clioSave && (j.kind === "cards" || j.kind === "quiz")) window.clioSave(j.kind, j.data, ST.course, focus); } catch (x) {}
  sw.js
    const VERSION = "v32";   becomes   const VERSION = "v33";


=====================================================================
CLIO AI VOICE + DOWNLOADS (audio lecture and audio discussion)
=====================================================================
The audio lecture and audio discussion now speak in the "Chinedu - Clear Nigerian Explainer" voice (ElevenLabs),
and each one has a "Download audio (MP3)" button. If the voice is not set up, Clio AI quietly falls back to the
device's own voice (no download in that case).

STEP A. Supabase (one time): paste sql/tts-usage.sql in SQL Editor and Run.

STEP B. Vercel > Settings > Environment Variables (then redeploy):
  ELEVENLABS_API_KEY      your ElevenLabs API key
  ELEVENLABS_VOICE_ID     the ID of the Chinedu voice (ElevenLabs > Voices > My Voices > Chinedu > ID)
  optional:
  ELEVENLABS_VOICE_ID_B   a second voice for Host B in discussions (blank = Chinedu reads both hosts)
  TTS_STABILITY=0.5  TTS_SIMILARITY=0.75   (the s50 / sim75 in your voice file name; these are the defaults)
  ELEVENLABS_MODEL        default eleven_multilingual_v2
  TTS_USER_CHARS          characters per student per day, default 30000 (about 4 lectures)
  TTS_GLOBAL_CHARS        characters for everyone per day, default 300000

STEP C. Upload to GitHub (same folders): api/tts.js (new), sql/tts-usage.sql (new), js/app/notebook.js,
  css/notebook.css, sw.js (v34). The Clio AI rename touched index.html, clio.html, css/clio.css, js/app/clio.js,
  js/app/admin.js, js/app/visit-tracker.js, js/app/preview.js, js/app/library.js.


=====================================================================
VOICE INPUT, FAR LECTURER MODE AND RECORDING PERMISSION NOTICE
=====================================================================
NEW  js/app/voice.js   shared voice code. It must load BEFORE listen.js and notebook.js (index.html has the line).
EDIT js/app/listen.js  new "Far lecturer" noise setting, permission box and notice
EDIT js/app/notebook.js  mic button on the question bar, "Record lecture" and "Add lecture recording" sources
EDIT api/listen.js     kinder to low-confidence words when a recording is marked far
EDIT css/listen.css, css/notebook.css, css/clio.css, index.html, sw.js (v35), terms.html, privacy.html
Needs sql/listen.sql already run (usage table) and the speech-to-text key already set (GROQ_API_KEY or STT_API_KEY).

For the best accuracy on far recordings, set STT_MODEL=whisper-large-v3 in Vercel (default is whisper-large-v3-turbo).
It is a little slower and uses more of the free quota.
