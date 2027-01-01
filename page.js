const menuButton = document.querySelector(".menu-button");
const nav = document.querySelector("#main-nav");

menuButton?.addEventListener("click", () => {
  const open = nav.classList.toggle("open");
  menuButton.setAttribute("aria-expanded", String(open));
});

nav?.querySelectorAll("a").forEach((link) => link.addEventListener("click", () => {
  nav.classList.remove("open");
  menuButton?.setAttribute("aria-expanded", "false");
}));

const year = document.querySelector("#year");
if (year) year.textContent = new Date().getFullYear();

// Shared pages also receive daily league and player-statistics updates.
if (!window.HFL && !document.querySelector('script[data-hfl-loader]')) {
  const source = document.currentScript?.src;
  if (source) {
    const script = document.createElement("script");
    script.src = new URL("hfl-live.js?v=hfl-daily-v1", source).href;
    script.dataset.hflLoader = "";
    script.async = true;
    document.head.append(script);
  }
}

