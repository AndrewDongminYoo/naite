/**
 * The script the page carries. It adds tooltips, links a ring to its cell in the core sample,
 * and replays the growth. The page reads the same without it.
 */
export const CLIENT = `
(() => {
  const tip = document.getElementById("tip");
  let current = null;
  let linked = [];

  function unlink() {
    for (const node of linked) node.classList.remove("is-hot");
    linked = [];
  }

  function hide() {
    tip.hidden = true;
    current = null;
    unlink();
  }

  function fill(target) {
    tip.replaceChildren();
    target.getAttribute("data-tip").split("\\n").forEach((line, index) => {
      const row = document.createElement("div");
      if (index === 0) row.className = "tip-head";
      row.textContent = line;
      tip.appendChild(row);
    });
    unlink();
    const week = target.getAttribute("data-w");
    if (week !== null) {
      linked = Array.from(document.querySelectorAll('[data-w="' + week + '"]'));
      for (const node of linked) node.classList.add("is-hot");
    }
  }

  function place(x, y) {
    const box = tip.getBoundingClientRect();
    let left = x + 16;
    let top = y + 18;
    if (left + box.width > window.innerWidth - 8) left = x - box.width - 16;
    if (top + box.height > window.innerHeight - 8) top = y - box.height - 14;
    tip.style.transform = "translate(" + Math.max(8, left) + "px," + Math.max(8, top) + "px)";
  }

  function onPoint(event) {
    const target = event.target instanceof Element ? event.target.closest("[data-tip]") : null;
    if (!target) return hide();
    if (target !== current) {
      current = target;
      fill(target);
      tip.hidden = false;
    }
    place(event.clientX, event.clientY);
  }

  document.addEventListener("pointermove", onPoint);
  document.addEventListener("pointerdown", onPoint);
  document.addEventListener("pointerleave", hide);
  window.addEventListener("scroll", hide, { passive: true });

  const ring = document.getElementById("ring");
  const regrow = document.getElementById("regrow");
  const caption = document.getElementById("grow-caption");
  const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  let ticker = 0;

  // Name each week while its ring appears. The step matches the animation delay in the stylesheet.
  function narrate() {
    if (!ring || !caption) return;
    const span = caption.getAttribute("data-span");
    window.clearInterval(ticker);
    if (still) {
      caption.textContent = span;
      return;
    }
    const weeks = Array.from(ring.querySelectorAll(".ring"))
      .sort((a, b) => Number(a.getAttribute("data-w")) - Number(b.getAttribute("data-w")))
      .map((node) => node.getAttribute("data-tip").split("\\n")[0]);
    let index = 0;
    ticker = window.setInterval(() => {
      if (index >= weeks.length) {
        window.clearInterval(ticker);
        caption.textContent = span;
        return;
      }
      caption.textContent = weeks[index];
      index += 1;
    }, 28);
  }

  narrate();
  if (ring && regrow) {
    regrow.addEventListener("click", () => {
      ring.classList.remove("grow");
      void ring.getBoundingClientRect();
      ring.classList.add("grow");
      narrate();
    });
  }
})();
`;
