CLIO UPDATE: what to do (3 steps)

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
