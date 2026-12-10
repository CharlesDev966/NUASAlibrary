/* NUASA Library service worker. Bump VERSION to force clients to refresh cached files. */
const VERSION = "v38";
const SHELL = "nuasa-shell-" + VERSION;
const ASSETS = "nuasa-assets-" + VERSION;
const FILES = "nuasa-files"; // files students saved for offline. Never deleted by updates.
const PRECACHE = ["/", "/offline.html", "/manifest.webmanifest", "/icons/icon-192.png", "/icons/icon-512.png", "/icons/apple-touch-icon.png"];
// Public, read-only library data that may be shown offline (never user, profile, pending-review or CBT question data: CBT is a paid feature, so it always goes to the network).
const DATA = /^\/rest\/v1\/(courses|notebooks|prep_classes|opportunities|resources)(\?|$)/;

const EXTRA = [
  "/accountancy-challenge.html",
  "/css/app.min.css",
  "/css/admin.css",
  "/css/ats.css",
  "/css/base.css",
  "/css/community.css",
  "/css/components.css",
  "/css/drawer.css",
  "/css/listen.css",
  "/css/mcq.css",
  "/css/motion.css",
  "/css/notebook.css",
  "/css/notifications.css",
  "/css/pj-home.css",
  "/css/pj-kin.css",
  "/css/polish.css",
  "/css/project-ai.css",
  "/css/responsive.css",
  "/css/rich-layer.css",
  "/css/subscription.css",
  "/css/vlib.css",
  "/js/pj-consent.js",
  "/js/pj-doc.js",
  "/js/pj-feedback.js",
  "/js/pj-kin.js",
  "/js/pj-study.js",
  "/js/vlib.js",
  "/js/app/access.js",
  "/js/app/admin-console.js",
  "/js/app/admin.js",
  "/js/app/ats-panel.js",
  "/js/app/auth.js",
  "/js/app/calculator.js",
  "/js/app/cbt.js",
  "/js/app/certifications.js",
  "/js/app/community.js",
  "/js/app/config.js",
  "/js/app/files.js",
  "/js/app/library.js",
  "/js/app/listen.js",
  "/js/app/voice.js",
  "/js/app/masterclass.js",
  "/js/app/menu.js",
  "/js/app/notebook.js",
  "/js/app/opportunities.js",
  "/js/app/preview.js",
  "/js/app/project-ai.js",
  "/js/app/project-referrals.js",
  "/js/app/pwa.js",
  "/js/app/qbank-import.js",
  "/js/app/supabase.js",
  "/js/app/upload.js",
  "/js/app/visit-tracker.js",
  "/js/config/tailwind-config.js",
  "/js/data/ats-courses.js",
  "/js/data/certificate-images.js",
  "/js/data/course-details.js",
  "/js/data/masterclass-modules.js",
  "/js/data/masterclasses.js",
  "/js/data/mcq.js",
  "/js/data/question-bank.js",
  "/js/ui/dialogs.js",
  "/js/ui/motion.js",
  "/js/ui/scroll-progress.js"
]; // app CSS and scripts, cached one by one so a missing upload can never block an update
self.addEventListener("install", e => {
  e.waitUntil(caches.open(SHELL).then(c => c.addAll(PRECACHE).then(() => Promise.all(EXTRA.map(u => c.add(u).catch(() => {}))))).then(() => self.skipWaiting()));
});

self.addEventListener("activate", e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k.startsWith("nuasa-") && ![SHELL, ASSETS, FILES].includes(k)).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// Library data: use the network, but fall back to the last copy when offline or when the connection is very slow.
async function dataFirst(req) {
  const cache = await caches.open(ASSETS);
  const net = fetch(req).then(res => { if (res.ok) cache.put(req, res.clone()); return res; });
  net.catch(() => {});
  try {
    return await Promise.race([net, new Promise((_, no) => setTimeout(no, 6000))]);
  } catch (e) {
    const hit = await cache.match(req, { ignoreVary: true });
    if (hit) return hit;
    try { return await net; } catch (_) { return Response.error(); }
  }
}

self.addEventListener("fetch", e => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== "GET") return;

  // Pages: network first so students always get the latest site, cached copy when offline.
  if (req.mode === "navigate") {
    e.respondWith(
      fetch(req).then(res => {
        const copy = res.clone();
        caches.open(SHELL).then(c => c.put(url.pathname === "/" ? "/" : req, copy));
        return res;
      }).catch(() => caches.match(req).then(r => r || (url.pathname.endsWith(".html") && url.pathname !== "/index.html" ? null : caches.match("/"))).then(r => r || caches.match("/offline.html")))
    );
    return;
  }

  // Course, file and class lists (approved items only).
  if (url.hostname.endsWith(".supabase.co") && DATA.test(url.pathname) && (!url.pathname.includes("/resources") || url.search.includes("status=eq.approved"))) {
    e.respondWith(dataFirst(req));
    return;
  }

  // Fonts, app scripts from the CDN, and same-origin static files: serve the saved copy fast, refresh in the background.
  const isCdn = ["fonts.googleapis.com", "fonts.gstatic.com", "cdn.jsdelivr.net"].includes(url.hostname);
  const isStatic = url.origin === location.origin && /\.(png|jpe?g|svg|webp|ico|css|js|woff2?|webmanifest)$/i.test(url.pathname);
  if (isCdn || isStatic) {
    e.respondWith(
      caches.open(ASSETS).then(cache =>
        cache.match(req).then(hit => {
          const net = fetch(req).then(res => { if (res.ok || res.type === "opaque") cache.put(req, res.clone()); return res; }).catch(() => hit);
          return hit || net;
        })
      )
    );
  }
  // Everything else (sign-in, uploads, payments, embeds, file downloads) always goes straight to the network.
});
