(() => {
  const dialog = document.querySelector("#gallery-lightbox");
  const buttons = [...document.querySelectorAll(".gallery-open")];
  if (!dialog || !buttons.length) return;
  const image = dialog.querySelector("#gallery-lightbox-image");
  const caption = dialog.querySelector("#gallery-lightbox-caption");
  const count = dialog.querySelector("#gallery-lightbox-count");
  const closeButton = dialog.querySelector(".gallery-lightbox-close");
  const previous = dialog.querySelector(".gallery-lightbox-prev");
  const next = dialog.querySelector(".gallery-lightbox-next");
  const surface = dialog.querySelector("figure");
  if (!image || !caption || !count || !closeButton || !previous || !next || !surface) return;
  let index = 0;
  let trigger = null;
  let gesture = null;
  const pointers = new Set();

  function show(nextIndex) {
    index = (nextIndex + buttons.length) % buttons.length;
    const button = buttons[index];
    const figure = button.closest(".gallery-item");
    const thumbnail = button.querySelector("img");
    const label = figure?.querySelector("figcaption span")?.textContent.trim();
    const description = figure?.querySelector("figcaption p")?.textContent.trim() || thumbnail.alt;
    image.src = thumbnail.currentSrc || thumbnail.src;
    image.alt = thumbnail.alt;
    caption.textContent = label ? label + " — " + description : description;
    count.textContent = String(index + 1) + " / " + buttons.length;
  }

  function close(restoreFocus = true) {
    if (!dialog.open) return;
    dialog.close();
    document.body.classList.remove("modal-open");
    pointers.clear();
    gesture = null;
    if (restoreFocus) trigger?.focus();
    trigger = null;
  }

  buttons.forEach((button, nextIndex) => {
    button.addEventListener("click", () => {
      trigger = button;
      show(nextIndex);
      dialog.showModal();
      document.body.classList.add("modal-open");
      closeButton.focus();
    });
  });
  image.draggable = false;
  closeButton.addEventListener("click", () => close());
  previous.addEventListener("click", () => show(index - 1));
  next.addEventListener("click", () => show(index + 1));
  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) close();
  });
  dialog.addEventListener("cancel", (event) => {
    event.preventDefault();
    close();
  });
  dialog.addEventListener("close", () => {
    if (!dialog.open) {
      document.body.classList.remove("modal-open");
      pointers.clear();
      gesture = null;
    }
  });
  dialog.addEventListener("keydown", (event) => {
    if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
      event.preventDefault();
      show(index + (event.key === "ArrowLeft" ? -1 : 1));
    }
  });

  // Keep vertical scrolling and pinch zoom native; only a clear one-finger
  // horizontal gesture changes the photograph.
  surface.addEventListener("pointerdown", (event) => {
    if (event.pointerType !== "touch" && event.pointerType !== "pen") return;
    pointers.add(event.pointerId);
    gesture = pointers.size === 1
      ? { id: event.pointerId, x: event.clientX, y: event.clientY, time: performance.now() }
      : null;
  }, { passive: true });
  surface.addEventListener("pointerup", (event) => {
    const start = gesture;
    const single = pointers.size === 1;
    pointers.delete(event.pointerId);
    gesture = null;
    if (!start || !single || start.id !== event.pointerId || performance.now() - start.time > 1000) return;
    const dx = event.clientX - start.x;
    const dy = event.clientY - start.y;
    const threshold = Math.max(45, Math.min(90, surface.clientWidth * 0.15));
    if (Math.abs(dx) >= threshold && Math.abs(dx) > Math.abs(dy) * 1.25) show(index + (dx < 0 ? 1 : -1));
  }, { passive: true });
  surface.addEventListener("pointercancel", (event) => {
    pointers.delete(event.pointerId);
    gesture = null;
  }, { passive: true });

  window.InvictusGallery = { close, isOpen: () => dialog.open };
})();
