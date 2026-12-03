/* ---------- Clio AI: the student's study tracker ----------
   Opens from the side menu as its own full-screen page (Home, Notebook, Study, Plan).
   Home reads the student's CBT results from Supabase (cbt_scores). Study and Plan keep flashcards, quizzes,
   planned sessions, the exam date and the daily goal in the Clio AI tables (sql/clio.sql), so they follow the student to any device.
   The Notebook tab opens the existing Study Notebook (js/app/notebook.js), which hands finished flashcards and quizzes back here. */
(function () {
  "use strict";
  let root = document.getElementById("clio");
  if (!root) { root = document.createElement("div"); root.id = "clio"; root.setAttribute("role", "dialog"); root.setAttribute("aria-label", "Clio AI"); document.body.appendChild(root); }
  const h = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const DAY = 864e5, TARGET = 60, CIRC = 2 * Math.PI * 50;
  const K = { tab: "home", loading: false, missing: false, scores: [], act: [], sess: [], set: null, cards: [], decks: [], sel: "", mode: "cards", queue: [], done: 0, total: 0, pend: 0, tick: 0, qd: null, qi: 0, qs: 0, qa: false, qT: 0, form: false };
  const I = {
    home: '<path d="M4 11l8-7 8 7v8a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1z"/>',
    book: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h4"/>',
    cards: '<rect x="3" y="7" width="14" height="11" rx="2.5"/><path d="M7 4h12a2 2 0 0 1 2 2v9"/>',
    cal: '<rect x="4" y="5" width="16" height="15" rx="3"/><path d="M8 3v4M16 3v4M4 10h16"/>',
    x: '<path d="M6 6l12 12M18 6L6 18"/>',
    arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
    flame: '<path d="M12 3c1 3.5 5 5 5 9.5a5 5 0 0 1-10 0c0-2 1-3 2-4 .3 1.2 1 2 2 2-.6-3 .2-5.3 1-7.5z"/>',
    clock: '<circle cx="12" cy="13" r="7.5"/><path d="M12 9v4l2.5 2M9.5 3h5"/>',
    trash: '<path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13"/>',
  };
  const ic = (n, c) => '<svg class="ic' + (c ? " " + c : "") + '" viewBox="0 0 24 24">' + I[n] + "</svg>";
  const STAR = '<svg viewBox="0 0 24 24"><path d="M12 2.5l2.2 6.3 6.3 2.2-6.3 2.2L12 19.5l-2.2-6.3-6.3-2.2 6.3-2.2z"/></svg>';

  /* ---------- small helpers ---------- */
  const pad = n => (n < 10 ? "0" : "") + n;
  const dk = d => { d = new Date(d); return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); };
  const sod = d => { d = new Date(d); return new Date(d.getFullYear(), d.getMonth(), d.getDate()); };
  const WD = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const missing = e => e && (e.code === "42P01" || e.code === "PGRST205" || /does not exist|schema cache/i.test(e.message || ""));
  const cinfo = code => { const c = (typeof C !== "undefined" ? C : []).find(x => x[0] === code); return { title: c ? c[1] : code, id: c ? c[4] : undefined }; };
  const uuid = () => (crypto.randomUUID ? crypto.randomUUID() : "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, c => { const r = Math.random() * 16 | 0; return (c === "x" ? r : (r & 3) | 8).toString(16); }));
  const uid = () => S.user && S.user.id;
  const mins = s => Math.round(s / 60);
  const dur = m => m >= 60 ? Math.floor(m / 60) + " h" + (m % 60 ? " " + (m % 60) + " min" : "") : m + " min";
  function dayLabel(d) { const t = sod(new Date()), x = sod(d), diff = Math.round((x - t) / DAY); return diff === 0 ? "Today" : diff === 1 ? "Tomorrow" : diff === -1 ? "Yesterday" : WD[x.getDay()]; }
  function chipLabel(d) { const t = sod(new Date()), x = sod(d), diff = Math.round((t - x) / DAY); return diff === 0 ? "Today" : diff === 1 ? "Yest" : diff < 7 ? WD[x.getDay()] : x.getDate() + " " + x.toLocaleString("en-GB", { month: "short" }); }
  function tparts(d) { const s = new Date(d).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }).split(" "); return [s[0], s[1] || ""]; }
  const colour = avg => avg >= 75 ? "#16a34a" : avg >= TARGET ? "#0d9488" : "#e9a23b";

  /* ---------- data ---------- */
  async function load() {
    K.loading = true; K.missing = false; paint();
    const u = uid(), since = new Date(Date.now() - 60 * DAY).toISOString(), now = new Date().toISOString();
    const q = async (p, clio) => { try { const r = await p; if (r.error) { if (clio && missing(r.error)) K.missing = true; return []; } return r.data || []; } catch (e) { return []; } };
    const [sc, act, se, st, ca, de] = await Promise.all([
      q(sb.from("cbt_scores").select("course_code,pct,total,seconds,created_at").eq("user_id", u).gte("created_at", since).order("created_at", { ascending: true }).limit(500)),
      q(sb.from("clio_activity").select("kind,seconds,created_at").eq("user_id", u).gte("created_at", since).limit(500), 1),
      q(sb.from("clio_sessions").select("*").eq("user_id", u).gte("starts_at", new Date(Date.now() - 14 * DAY).toISOString()).order("starts_at", { ascending: true }).limit(200), 1),
      q(sb.from("clio_settings").select("*").eq("user_id", u).limit(1), 1),
      q(sb.from("clio_cards").select("id,deck_id,front,back,interval_days,reps,due_at").eq("user_id", u).lte("due_at", now).order("due_at", { ascending: true }).limit(200), 1),
      q(sb.from("clio_decks").select("id,kind,title,course_label,data,best_pct,created_at").eq("user_id", u).order("created_at", { ascending: false }).limit(30), 1),
    ]);
    K.scores = sc; K.act = act; K.sess = se; K.set = st[0] || null; K.cards = ca; K.decks = de;
    K.queue = ca.slice(); K.done = 0; K.total = ca.length; K.pend = 0; K.tick = Date.now();
    K.loading = false; paint();
  }

  /* ---------- numbers from the data ---------- */
  function courses() {
    const m = {}; K.scores.forEach(r => { (m[r.course_code] = m[r.course_code] || []).push(r); });
    return Object.keys(m).map(code => { const a = m[code], l3 = a.slice(-3), avg = Math.round(l3.reduce((s, x) => s + x.pct, 0) / l3.length); return { code, a, l3, avg, last: a[a.length - 1], info: cinfo(code) }; })
      .sort((x, y) => new Date(y.last.created_at) - new Date(x.last.created_at)).slice(0, 8);
  }
  function chosen(cs) { if (!cs.length) return null; let c = cs.find(x => x.code === K.sel); if (!c) { c = cs.slice().sort((a, b) => a.avg - b.avg)[0]; K.sel = c.code; } return c; }
  function daily() {
    const sec = {}, on = {}; const add = (d, s) => { const k = dk(d); on[k] = 1; sec[k] = (sec[k] || 0) + (s || 0); };
    K.scores.forEach(r => add(r.created_at, r.seconds)); K.act.forEach(r => add(r.created_at, r.seconds));
    K.sess.forEach(r => { if (r.done) add(r.starts_at, (r.minutes || 0) * 60); });
    return { sec, on };
  }
  function streak(on) { let n = 0, d = sod(new Date()); if (!on[dk(d)]) d = new Date(d.getTime() - DAY); while (on[dk(d)]) { n++; d = new Date(d.getFullYear(), d.getMonth(), d.getDate() - 1); } return n; }
  function weekDays() { const t = sod(new Date()), dow = (t.getDay() + 6) % 7, s = new Date(t.getFullYear(), t.getMonth(), t.getDate() - dow); return [0, 1, 2, 3, 4, 5, 6].map(i => new Date(s.getFullYear(), s.getMonth(), s.getDate() + i)); }
  const goal = () => (K.set && K.set.daily_goal_min) || 60;
  function examDays() { if (!K.set || !K.set.exam_date) return null; const p = String(K.set.exam_date).split("-"), d = new Date(+p[0], +p[1] - 1, +p[2]); return Math.round((d - sod(new Date())) / DAY); }
  function message(c) {
    const n = c.l3.length, first = c.l3[0].pct, last = c.l3[n - 1].pct, t = c.info.title;
    if (n >= 3 && c.l3[0].pct > c.l3[1].pct && c.l3[1].pct > c.l3[2].pct && c.avg < TARGET) return "Third lower score in a row on " + t + ". A 20-minute revision with your notebook would help.";
    if (c.avg < TARGET) return "Your recent average on " + t + " is " + c.avg + "%. Revise it with your notebook, then try another CBT.";
    if (n >= 2 && last - first >= 5) return "Up " + (last - first) + " points over your last " + n + " attempts on " + t + ". A timed set would lock it in.";
    if (n >= 2 && first - last >= 5) return "Your " + t + " scores are slipping. A quick flashcard round would bring them back up.";
    return "Steady at " + c.avg + "% on " + t + ". Keep the streak going with a short revision today.";
  }

  /* ---------- screens ---------- */
  function shell(body) {
    const T = [["home", "Home", "home"], ["nb", "Notebook", "book"], ["study", "Study", "cards"], ["plan", "Plan", "cal"]];
    const nav = T.map(t => '<button data-a="tab" data-v="' + t[0] + '" class="' + (K.tab === t[0] ? "on" : "") + '">' + ic(t[2]) + t[1] + "</button>").join("");
    const bar = T.map(t => '<button data-a="tab" data-v="' + t[0] + '" class="' + (K.tab === t[0] ? "on" : "") + '">' + ic(t[2]) + t[1] + "</button>").join("");
    return '<div class="clWrap"><div class="clTop"><div class="clLogo"><i>' + STAR + "</i>Clio AI</div><nav class=\"clNav\">" + nav + '</nav><button class="clX" data-a="close" aria-label="Close">' + ic("x") + "</button></div>"
      + (K.missing && K.tab !== "home" ? '<div class="clWarn">Clio AI\'s study tables are not set up yet. In Supabase, open <b>SQL Editor</b>, paste the contents of <code>sql/clio.sql</code> and press Run. Until then, flashcards, quizzes and plans cannot be saved.</div>' : "")
      + body + '</div><nav class="clTabbar">' + bar + "</nav>";
  }
  function home() {
    const cs = courses(), c = chosen(cs), { on } = daily(), p = S.profile || {}, nm = String(p.full_name || (S.user.email || "").split("@")[0] || "there").trim().split(/\s+/)[0];
    const hr = new Date().getHours(), hi = hr < 12 ? "Good morning" : hr < 17 ? "Good afternoon" : "Good evening";
    const now = Date.now(), up = K.sess.filter(s => !s.done && new Date(s.starts_at) >= now - 36e5).slice(0, 3), due = K.cards.length, ed = examDays();
    const ok = cs.filter(x => x.avg >= TARGET).length;
    let hero, ai;
    if (!c) {
      hero = '<div class="clHero" data-s="none"><span class="clChip"><span class="av" style="background:#16a34a">C</span>Your CBT scores</span><div class="clBig t">No scores yet</div><div class="clSub">Take a CBT with <b>10 or more questions</b> while signed in, and your scores will show up here.</div></div>';
      ai = '<div class="clAi"><div class="top"><span class="star">' + STAR + '</span>CLIO AI</div><p>Once you have a few scores, I will point out the courses that need attention and suggest what to revise.</p><div class="clCta"><button class="clBtn" data-a="cbt"><i>' + ic("book") + '</i>Take a CBT ' + ic("arrow") + "</button></div></div>";
    } else {
      const warn = c.avg < TARGET, st = warn ? "Needs attention" : c.avg >= 75 ? "Doing well" : "On track";
      hero = '<div class="clHero" data-s="' + (warn ? "warn" : "ok") + '"><span class="clChip"><span class="av" style="background:' + colour(c.avg) + '">' + h(c.info.title.charAt(0)) + "</span>" + h(c.info.title) + ' · CBT average</span><div class="clBig">' + c.avg + "<small>%</small></div><div class=\"clSub\"><b>" + st + "</b> · average of last " + c.l3.length + " attempt" + (c.l3.length > 1 ? "s" : "") + " · target above " + TARGET + "%</div></div>";
      const trend = c.l3.map((r, i) => "<span" + (i === c.l3.length - 1 ? ' class="now"' : "") + ">" + chipLabel(r.created_at) + "<b>" + r.pct + "</b></span>").join("");
      const primary = !warn && due > 0 ? '<button class="clBtn" data-a="tab" data-v="study"><i>' + ic("cards") + "</i>Review flashcards " + ic("arrow") + "</button>" : '<button class="clBtn" data-a="nb" data-id="' + h(c.info.id == null ? "" : c.info.id) + '"><i>' + ic("book") + "</i>Open study notebook " + ic("arrow") + "</button>";
      ai = '<div class="clAi"><div class="top"><span class="star">' + STAR + "</span>CLIO AI</div><p>" + h(message(c)) + '</p><div class="clTrend" data-s="' + (warn ? "warn" : "ok") + '">' + trend + '</div><div class="clCta">' + primary + '<button class="clLater" data-a="cbt">Take a CBT</button></div></div>';
    }
    const cg = cs.length ? cs.map(x => { const r = 22, L = 2 * Math.PI * r, w = x.avg < TARGET; return '<button class="clCourse' + (c && x.code === c.code ? " on" : "") + '" data-a="sel" data-v="' + h(x.code) + '"><span class="clRg"><svg viewBox="0 0 54 54"><circle cx="27" cy="27" r="22" fill="none" stroke="#d9eadf" stroke-width="4"/><circle cx="27" cy="27" r="22" fill="none" stroke="' + colour(x.avg) + '" stroke-width="4" stroke-linecap="round" stroke-dasharray="' + (L * x.avg / 100) + " " + L + '"/></svg><span class="in"><span style="width:100%;height:100%;border-radius:50%;display:grid;place-items:center;background:' + colour(x.avg) + '">' + h(x.code.split(" ")[0].slice(0, 4)) + '</span></span></span><span class="tx"><b>' + h(x.info.title) + '</b><small class="' + (w ? "clW" : "") + '">' + (w ? "Behind · " : "") + x.avg + "% average</small></span></button>"; }).join("") : '<div class="clPanel clEmpty" style="grid-column:1/-1"><b>No courses yet</b>Your courses appear here after your first CBT.</div>';
    const ups = up.length ? up.map(s => { const d = new Date(s.starts_at), tp = tparts(d), ci = s.course_code ? cinfo(s.course_code).title : ""; return '<div class="clItem"><i class="clBar"></i><div><div class="d">' + dayLabel(d) + "</div><h4>" + h(s.title) + (ci ? "<small>" + h(ci) + "</small>" : "") + '</h4></div><div><div class="t">' + tp[0] + "<small>" + tp[1] + '</small></div><div class="m">' + dur(s.minutes || 30) + "</div></div></div>"; }).join("") : '<div class="clPanel clEmpty"><b>Nothing planned yet</b>Plan a study session and it will show up here.<br><button class="clPill g" data-a="tab" data-v="plan">Plan a session</button></div>';
    const exam = ed == null ? '<b>Set date</b><small>Exam countdown</small>' : ed >= 0 ? "<b>" + ed + " day" + (ed === 1 ? "" : "s") + "</b><small>To " + h((K.set && K.set.exam_label) || "your exam") + "</small>" : "<b>Done</b><small>Exam date passed</small>";
    return '<div class="clGrid"><div class="clCol"><div class="clHd"><div class="clDate">' + new Date().toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" }) + '</div><div class="clHello">' + hi + ", " + h(nm) + "</div></div>" + hero + ai + '</div><div class="clCol"><div class="clCb"><div class="clRh"><span>YOUR COURSES</span><em>' + (cs.length ? ok + " of " + cs.length + " on track" : "") + '</em></div><div class="clCg">' + cg + '</div></div><div class="clUb"><div class="clRh" style="margin-top:22px"><span>UP NEXT</span><button data-a="tab" data-v="plan">See all</button></div><div class="clUp">' + ups + '</div></div><div class="clStats clSb">'
      + '<div class="clSt"><span class="o" style="background:#fde8c4;color:#b9740a">' + ic("flame") + "</span><div><b>" + streak(on) + " day" + (streak(on) === 1 ? "" : "s") + "</b><small>Study streak</small></div></div>"
      + '<button class="clSt" data-a="tab" data-v="study"><span class="o" style="background:#d6f3df;color:#12803f">' + ic("cards") + "</span><div><b>" + due + (due >= 200 ? "+" : "") + " card" + (due === 1 ? "" : "s") + "</b><small>Due for review</small></div></button>"
      + '<button class="clSt" data-a="tab" data-v="plan"><span class="o" style="background:#d9edf8;color:#1d6f9c">' + ic("clock") + "</span><div>" + exam + "</div></button></div></div></div>";
  }
  function study() {
    const seg = '<div class="clSeg"><button data-a="mode" data-v="cards" class="' + (K.mode === "cards" ? "on" : "") + '">Flashcards</button><button data-a="mode" data-v="quiz" class="' + (K.mode === "quiz" ? "on" : "") + '">Quiz</button></div>';
    const q = K.queue[0], decks = K.decks;
    let main;
    if (K.mode === "cards") {
      if (q) main = '<div class="clPanel clDeck"><div class="clFcw" data-a="flip"><div class="clFc" id="clFc"><div class="f"><small>Card · tap to flip</small><h3>' + h(q.front) + '</h3></div><div class="bk"><small>Answer</small><p>' + h(q.back) + '</p></div></div></div><div class="clPbar"><i style="width:' + (K.total ? Math.round(K.done / K.total * 100) : 0) + '%"></i></div><div class="clGrade"><button class="clW" data-a="grade" data-v="0">Again</button><button data-a="grade" data-v="1">Good</button><button class="g" data-a="grade" data-v="2">Easy</button></div></div>';
      else main = '<div class="clPanel clDeck"><div class="clEmpty"><b>' + (K.done ? "All caught up" : "No cards due") + "</b>" + (K.done ? "You reviewed " + K.done + " card" + (K.done === 1 ? "" : "s") + ". They will come back when they are due." : "Make flashcards in the notebook and they are saved here automatically.") + '<br><button class="clPill g" data-a="nb" data-id="">Open notebook</button></div></div>';
    } else if (K.qd) {
      const d = decks.find(x => x.id === K.qd), qs = (d && d.data && d.data.questions) || [];
      if (!d || !qs.length) main = '<div class="clPanel clQq"><div class="clEmpty">That quiz has no questions.</div></div>';
      else if (K.qi >= qs.length) main = '<div class="clPanel clQq"><small class="k">RESULT</small><h3>You got ' + K.qs + " of " + qs.length + "</h3><p style=\"color:var(--cm)\">" + (K.qs === qs.length ? "Perfect score." : "Review the notebook, then try again.") + '</p><button class="clNx" data-a="qagain">Try again</button> <button class="clNx" style="background:#fff;box-shadow:inset 0 0 0 1px #dbe8de" data-a="qexit">All quizzes</button></div>';
      else { const x = qs[K.qi]; main = '<div class="clPanel clQq"><small class="k">QUESTION ' + (K.qi + 1) + " OF " + qs.length + "</small><h3>" + h(x.q) + "</h3>" + x.options.map((o, i) => '<button class="clOpt" data-a="opt" data-v="' + i + '"><b>' + "ABCD"[i] + "</b>" + h(o) + "</button>").join("") + '<div id="clWhy"></div></div>'; }
    } else {
      const qd = decks.filter(x => x.kind === "quiz");
      main = '<div class="clPanel clQq">' + (qd.length ? '<small class="k">CHOOSE A QUIZ</small>' + qd.map(x => '<button class="clDk" data-a="deck" data-v="' + h(x.id) + '"><div><b>' + h(x.title) + "</b><small>" + ((x.data && x.data.questions) || []).length + " questions" + (x.best_pct != null ? " · best " + x.best_pct + "%" : "") + "</small></div></button>").join("") : '<div class="clEmpty"><b>No quizzes yet</b>Make a quiz in the notebook and it appears here automatically.<br><button class="clPill g" data-a="nb" data-id="">Open notebook</button></div>') + "</div>";
    }
    const pct = K.total ? K.done / K.total : 0;
    const side = '<div class="clSide"><div class="clPanel clPc"><h4>Today\'s review</h4><div class="clGl"><div class="clGr" style="width:92px;height:92px"><svg viewBox="0 0 120 120"><circle cx="60" cy="60" r="50" fill="none" stroke="#d9eadf" stroke-width="10"/><circle cx="60" cy="60" r="50" fill="none" stroke="#22c55e" stroke-width="10" stroke-linecap="round" stroke-dasharray="' + (CIRC * pct) + " " + CIRC + '"/></svg><div style="font-size:22px">' + K.done + "/" + K.total + '</div></div><div style="font-size:14px;color:var(--cm);line-height:1.45">Cards you mark <b style="color:var(--ink)">Again</b> come back sooner. <b style="color:var(--ink)">Easy</b> ones wait longer.</div></div></div>'
      + '<div class="clPanel clPc"><h4>Your sets</h4>' + (decks.length ? decks.slice(0, 8).map(x => '<button class="clDk" data-a="' + (x.kind === "quiz" ? "deck" : "mode") + '" data-v="' + (x.kind === "quiz" ? h(x.id) : "cards") + '"><div><b>' + h(x.title) + "</b><small>" + (x.kind === "quiz" ? ((x.data && x.data.questions) || []).length + " questions" + (x.best_pct != null ? " · best " + x.best_pct + "%" : "") : ((x.data && x.data.n) || 0) + " cards") + "</small></div></button>").join("") : '<div style="font-size:14px;color:var(--cm);line-height:1.5">Flashcards and quizzes you make in the notebook are saved here.</div>') + "</div></div>";
    return '<div class="clVt"><div><h2>Study</h2><small>' + (K.mode === "cards" ? (K.cards.length ? K.cards.length + (K.cards.length >= 200 ? "+" : "") + " cards due today" : "No cards due") : "Test yourself on your notebook quizzes") + "</small></div>" + seg + '</div><div class="clSt2">' + main + side + "</div>";
  }
  function plan() {
    const { sec, on } = daily(), days = weekDays(), today = dk(new Date()), g = goal(), tm = mins(sec[today] || 0), pct = Math.min(1, tm / g);
    const wk = days.map(d => '<div class="clDy' + (dk(d) === today ? " t" : "") + '"><small>' + WD[d.getDay()] + "</small><b>" + d.getDate() + '</b><i class="' + (on[dk(d)] ? "f" : "") + '"></i></div>').join("");
    const vals = days.map(d => mins(sec[dk(d)] || 0)), mx = Math.max(g, ...vals), tot = vals.reduce((a, b) => a + b, 0);
    const bars = days.map((d, i) => '<span class="' + (dk(d) === today ? "t" : "") + '"><i style="height:' + Math.max(4, Math.round(vals[i] / mx * 100)) + '%"></i>' + WD[d.getDay()].charAt(0) + "</span>").join("");
    const list = K.sess.filter(s => new Date(s.starts_at) >= sod(new Date()) || !s.done).filter(s => new Date(s.starts_at) >= sod(new Date()).getTime() - 7 * DAY).slice(0, 30);
    const rows = list.length ? list.map(s => { const d = new Date(s.starts_at), tp = tparts(d); return '<div class="clSess' + (s.done ? " done" : "") + '"><button class="clCk" data-a="done" data-v="' + h(s.id) + '" data-d="' + (s.done ? 1 : 0) + '" aria-label="Mark done"></button><div class="tx"><b>' + h(s.title) + "</b><small>" + dayLabel(d) + " · " + tp[0] + " " + tp[1] + " · " + dur(s.minutes || 30) + (s.course_code ? " · " + h(s.course_code) : "") + '</small></div><button class="rm" data-a="del" data-v="' + h(s.id) + '" aria-label="Delete">' + ic("trash") + "</button></div>"; }).join("") : '<div style="font-size:14.5px;color:var(--cm);line-height:1.5">No sessions yet. Add one so Clio AI can remind you what is next.</div>';
    const cOpt = '<option value="">No course</option>' + (typeof C !== "undefined" ? C : []).map(c => '<option value="' + h(c[0]) + '">' + h(c[0] + " · " + c[1]) + "</option>").join("");
    const dflt = new Date(Date.now() + 36e5); dflt.setMinutes(0, 0, 0); const dv = dflt.getFullYear() + "-" + pad(dflt.getMonth() + 1) + "-" + pad(dflt.getDate()) + "T" + pad(dflt.getHours()) + ":00";
    const form = K.form ? '<div class="clForm"><input id="clT" maxlength="80" placeholder="What will you study? e.g. Depreciation revision"><select id="clC">' + cOpt + '</select><div class="r"><input id="clW" type="datetime-local" value="' + dv + '"><select id="clM"><option value="20">20 min</option><option value="30" selected>30 min</option><option value="45">45 min</option><option value="60">1 hour</option><option value="90">1.5 hours</option><option value="120">2 hours</option></select></div><button class="clBtn" style="justify-content:center;padding:0 20px" data-a="saveS">Save session</button></div>' : "";
    const ed = examDays(), es = K.set || {};
    const exam = (ed != null && ed >= 0 ? '<div style="font:300 64px/1 var(--d);letter-spacing:-.05em">' + ed + '<small style="font:400 18px var(--b);letter-spacing:0;color:#788379;margin-left:8px">day' + (ed === 1 ? "" : "s") + " to " + h(es.exam_label || "your exam") + "</small></div>" : '<div style="font-size:14.5px;color:var(--cm);line-height:1.5">' + (ed != null ? "That date has passed. Set your next one." : "Set your exam date to see a countdown on your home screen.") + "</div>")
      + '<div class="clForm"><input id="clEL" maxlength="40" placeholder="Exam name, e.g. First paper" value="' + h(es.exam_label || "") + '"><input id="clED" type="date" value="' + h(es.exam_date || "") + '"><button class="clPill" style="justify-content:center" data-a="saveE">Save exam date</button></div>';
    const gOpt = [30, 45, 60, 90, 120].map(m => '<option value="' + m + '"' + (m === g ? " selected" : "") + ">" + dur(m) + "</option>").join("");
    return '<div class="clVt"><div><h2>Study plan</h2><small>' + streak(on) + " day streak</small></div><button class=\"clPill g\" data-a=\"addS\">+ Add session</button></div><div class=\"clWk\">" + wk + '</div><div class="clPl"><div class="clPanel clPc"><h4>Today\'s goal</h4><div class="clGl"><div class="clGr"><svg viewBox="0 0 120 120"><circle cx="60" cy="60" r="50" fill="none" stroke="#d9eadf" stroke-width="10"/><circle cx="60" cy="60" r="50" fill="none" stroke="#22c55e" stroke-width="10" stroke-linecap="round" stroke-dasharray="' + (CIRC * pct) + " " + CIRC + '"/></svg><div><span>' + tm + "<small>of " + g + ' min</small></span></div></div><div style="font-size:15px;line-height:1.5;color:#4a554d">' + (tm >= g ? "Goal reached. Nice work." : (g - tm) + " minutes to go.") + '<div class="clForm" style="margin-top:8px"><select id="clG" data-a="goal">' + gOpt + "</select></div></div></div></div>"
      + '<div class="clPanel clPc"><h4>Study time this week</h4><div class="clBars">' + bars + '</div><div class="clFine">Total ' + dur(tot) + " · from CBT practice, flashcards, quizzes and finished sessions</div></div>"
      + '<div class="clPanel clPc"><h4>Coming up</h4>' + rows + form + '</div><div class="clPanel clPc"><h4>Exam countdown</h4>' + exam + "</div></div>";
  }
  function paint() {
    if (!root.classList.contains("show")) return;
    const y = root.scrollTop;
    root.innerHTML = shell(K.loading ? '<div class="clLoad">Loading your study space…</div>' : K.tab === "study" ? study() : K.tab === "plan" ? plan() : home());
    root.scrollTop = y;
  }

  /* ---------- actions ---------- */
  async function flush() { if (K.pend > 0 && uid()) { const s = K.pend; K.pend = 0; try { await sb.from("clio_activity").insert({ user_id: uid(), kind: "flashcards", seconds: s }); } catch (e) {} } }
  async function run(p) { try { const r = await p; if (r && r.error) { if (missing(r.error)) K.missing = true; else toast("Could not save. Check your connection and try again."); return false; } return true; } catch (e) { toast("Could not save. Check your connection and try again."); return false; } }
  function grade(g) {
    const c = K.queue.shift(); if (!c) return; const now = Date.now(); K.pend += Math.min(120, Math.round((now - K.tick) / 1000)); K.tick = now;
    let iv = c.interval_days || 0, due;
    if (g === 0) { iv = 0; due = new Date(now + 10 * 6e4); K.queue.push(Object.assign({}, c)); }
    else { iv = g === 1 ? Math.max(1, Math.round(iv * 2)) : Math.max(3, Math.round(Math.max(1, iv) * 3)); due = new Date(now + iv * DAY); K.done++; }
    run(sb.from("clio_cards").update({ interval_days: iv, reps: (c.reps || 0) + (g ? 1 : 0), due_at: due.toISOString() }).eq("id", c.id).eq("user_id", uid()));
    if (!K.queue.length) flush(); paint();
  }
  async function pickAnswer(i) {
    if (K.qa) return; K.qa = true; const d = K.decks.find(x => x.id === K.qd), x = d.data.questions[K.qi], ok = i === x.answer; if (ok) K.qs++;
    root.querySelectorAll(".clOpt").forEach((b, j) => { if (j === x.answer) b.classList.add("ok"); else if (j === i) b.classList.add("bad"); });
    const last = K.qi === d.data.questions.length - 1;
    root.querySelector("#clWhy").innerHTML = (x.why ? '<div class="clWhy">' + h(x.why) + "</div>" : "") + '<button class="clNx" data-a="qnext">' + (last ? "See result" : "Next question") + "</button>";
  }
  async function qnext() {
    const d = K.decks.find(x => x.id === K.qd), n = d.data.questions.length; K.qi++; K.qa = false;
    if (K.qi >= n) { const pct = Math.round(K.qs / n * 100); if (d.best_pct == null || pct > d.best_pct) { d.best_pct = pct; run(sb.from("clio_decks").update({ best_pct: pct }).eq("id", d.id).eq("user_id", uid())); } run(sb.from("clio_activity").insert({ user_id: uid(), kind: "quiz", seconds: Math.min(1800, Math.round((Date.now() - K.qT) / 1000)) })); }
    paint();
  }
  async function saveSession() {
    const t = (root.querySelector("#clT").value || "").trim(), w = root.querySelector("#clW").value; if (!t) return toast("Write what you will study."); if (!w) return toast("Pick a date and time.");
    const ok = await run(sb.from("clio_sessions").insert({ id: uuid(), user_id: uid(), title: t.slice(0, 80), course_code: root.querySelector("#clC").value || null, starts_at: new Date(w).toISOString(), minutes: +root.querySelector("#clM").value || 30 }));
    if (ok) { K.form = false; toast("Session added."); load(); }
  }
  async function saveSettings(patch) {
    const row = Object.assign({ user_id: uid(), exam_date: null, exam_label: null, daily_goal_min: goal() }, K.set || {}, patch, { updated_at: new Date().toISOString() });
    const ok = await run(sb.from("clio_settings").upsert(row, { onConflict: "user_id" })); if (ok) { K.set = row; paint(); }
    return ok;
  }
  function goHome(sec) { close(); setTimeout(() => { const el = document.getElementById(sec); if (el) el.scrollIntoView({ behavior: "smooth" }); }, 60); }
  async function onClick(e) {
    const b = e.target.closest("[data-a]"); if (!b || !root.contains(b)) return; const a = b.dataset.a, v = b.dataset.v;
    if (a === "close") return close();
    if (a === "tab") { await flush(); if (v === "nb") return openNb(); K.tab = v; root.scrollTop = 0; return paint(); }
    if (a === "nb") return openNb(b.dataset.id);
    if (a === "cbt") return goHome("cbt");
    if (a === "sel") { K.sel = v; return paint(); }
    if (a === "flip") { const f = root.querySelector("#clFc"); if (f) f.classList.toggle("clFl"); return; }
    if (a === "grade") return grade(+v);
    if (a === "mode") { K.mode = v; if (v === "cards") K.qd = null; return paint(); }
    if (a === "deck") { K.mode = "quiz"; K.qd = v; K.qi = 0; K.qs = 0; K.qa = false; K.qT = Date.now(); return paint(); }
    if (a === "opt") return pickAnswer(+v);
    if (a === "qnext") return qnext();
    if (a === "qagain") { K.qi = 0; K.qs = 0; K.qa = false; K.qT = Date.now(); return paint(); }
    if (a === "qexit") { K.qd = null; return paint(); }
    if (a === "addS") { K.form = !K.form; return paint(); }
    if (a === "saveS") return saveSession();
    if (a === "done") { const ok = await run(sb.from("clio_sessions").update({ done: b.dataset.d !== "1" }).eq("id", v).eq("user_id", uid())); if (ok) load(); return; }
    if (a === "del") { if (!confirm("Delete this session?")) return; const ok = await run(sb.from("clio_sessions").delete().eq("id", v).eq("user_id", uid())); if (ok) load(); return; }
    if (a === "saveE") { const d = root.querySelector("#clED").value, l = root.querySelector("#clEL").value.trim().slice(0, 40); if (!d) return toast("Pick your exam date."); if (await saveSettings({ exam_date: d, exam_label: l || null })) toast("Exam date saved."); return; }
  }
  function openNb(id) { if (typeof nbkOpen === "function") nbkOpen(id === "" || id == null ? undefined : id); }

  /* ---------- open / close ---------- */
  function open(tab) {
    if (typeof sb === "undefined" || !sb) return toast("Library service is not reachable.");
    if (!S.user) { toast("Sign in to use Clio AI."); return openAuth("in"); }
    K.tab = tab || "home"; K.qd = null; K.form = false; root.classList.add("show"); document.body.style.overflow = "hidden"; root.scrollTop = 0; load();
  }
  function close() { flush(); root.classList.remove("show"); const o = ["#nbk", "#erp", "#adm", "#pjp"].some(s => document.querySelector(s) && document.querySelector(s).classList.contains("show")); if (!o) document.body.style.overflow = ""; }
  root.addEventListener("click", onClick);
  root.addEventListener("change", e => { const t = e.target; if (t && t.id === "clG") saveSettings({ daily_goal_min: +t.value }); });
  document.addEventListener("keydown", e => { if (e.key === "Escape" && root.classList.contains("show") && !(document.getElementById("nbk") && document.getElementById("nbk").classList.contains("show"))) close(); });
  document.addEventListener("click", e => { const b = e.target.closest("[data-clio]"); if (!b) return; e.preventDefault(); if (typeof od === "function") try { od(false); } catch (x) {} open("home"); });
  window.clioOpen = open;

  /* ---------- the notebook hands finished flashcards and quizzes to Clio AI ---------- */
  window.clioSave = async function (kind, data, courseId, focus) {
    try {
      if (typeof sb === "undefined" || !sb || !S.user || !data) return;
      const c = (typeof C !== "undefined" ? C : []).find(x => String(x[4]) === String(courseId)), label = c ? c[0] : "General", id = uuid();
      const title = (label + " · " + (kind === "cards" ? "Flashcards" : "Quiz") + (focus ? " · " + String(focus).slice(0, 40) : "")).slice(0, 100);
      if (kind === "cards") {
        const items = (data.cards || []).filter(x => x && x.front && x.back); if (!items.length) return;
        const r = await sb.from("clio_decks").insert({ id, user_id: uid(), kind: "cards", title, course_label: label, data: { n: items.length } }); if (r.error) return;
        const r2 = await sb.from("clio_cards").insert(items.map(x => ({ user_id: uid(), deck_id: id, front: String(x.front).slice(0, 300), back: String(x.back).slice(0, 600) }))); if (r2.error) return;
      } else if (kind === "quiz") {
        const qs = (data.questions || []).filter(x => x && x.q && Array.isArray(x.options) && x.options.length === 4); if (!qs.length) return;
        const r = await sb.from("clio_decks").insert({ id, user_id: uid(), kind: "quiz", title, course_label: label, data: { questions: qs } }); if (r.error) return;
      } else return;
      toast("Saved to Clio AI · Study");
    } catch (e) {}
  };
})();
