(() => {
  const feed = document.querySelector("[data-instagram-feed]");
  const status = document.querySelector("[data-instagram-status]");
  const detail = document.querySelector("[data-instagram-updated]");
  const retry = document.querySelector("[data-instagram-retry]");
  const indicator = document.querySelector(".instagram-live");
  if (!feed || !status || !detail) return;
  let state = "idle";
  let attempt = 0;
  let timer;
  let observer;

  function setState(next) {
    state = next;
    feed.dataset.instagramState = next;
    feed.setAttribute("aria-busy", String(next === "loading"));
    indicator?.classList.toggle("is-fallback", next === "fallback");
    indicator?.classList.toggle("is-loading", next === "loading");
    if (retry) retry.hidden = next !== "fallback";
    const labels = {
      idle: ["Klubový Instagram", "Náhled se načte po otevření této sekce."],
      loading: ["Načítám náhled Instagramu", "Profil můžeš kdykoli otevřít přímo na Instagramu."],
      embedded: ["Náhled klubového profilu", "Zobrazení obsahu a přihlášení řídí Instagram."],
      fallback: ["Náhled se nepodařilo zobrazit", "Použij tlačítko Otevřít profil, případně zkus náhled znovu."]
    };
    [status.textContent, detail.textContent] = labels[next];
  }

  function finish(next) {
    window.clearTimeout(timer);
    observer?.disconnect();
    setState(next);
  }

  function load() {
    if (state === "loading" || state === "embedded") return;
    const current = ++attempt;
    setState("loading");
    const detectFrame = () => {
      const frame = feed.querySelector("iframe");
      if (!frame || current !== attempt) return false;
      frame.title = "Instagram profil futsalinvictus2011";
      // Cross-origin content may still show a login wall. The status therefore
      // describes an embedded preview, never a verified live feed.
      finish("embedded");
      return true;
    };
    if (detectFrame()) return;
    observer?.disconnect();
    observer = new MutationObserver(detectFrame);
    observer.observe(feed, { childList: true, subtree: true });
    timer = window.setTimeout(() => {
      if (current === attempt && !detectFrame()) finish("fallback");
    }, 12000);

    const process = () => {
      if (current !== attempt) return;
      try {
        window.instgrm?.Embeds?.process();
        detectFrame();
      } catch {
        finish("fallback");
      }
    };
    if (window.instgrm?.Embeds?.process) {
      process();
      return;
    }
    const existing = document.querySelector("script[data-instagram-embed]");
    if (existing) existing.remove();
    const script = document.createElement("script");
    script.src = "https://www.instagram.com/embed.js";
    script.async = true;
    script.dataset.instagramEmbed = "";
    script.addEventListener("load", process, { once: true });
    script.addEventListener("error", () => {
      if (current === attempt) finish("fallback");
      script.remove();
    }, { once: true });
    document.body.append(script);
  }

  retry?.addEventListener("click", load);
  setState("idle");
  window.InvictusInstagram = { load };
})();
