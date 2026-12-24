// script.js
// Each part runs on its own, so a problem in one can't stop the others.

const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

function run(part) {
  try { part(); } catch (error) { console.error(error); }
}

// Calls draw() every frame, but only while the element is on screen.
function animateWhileVisible(element, draw) {
  let visible = false;
  let frame = 0;
  const loop = (time) => {
    draw(time);
    frame = visible ? requestAnimationFrame(loop) : 0;
  };
  new IntersectionObserver((entries) => {
    visible = entries[entries.length - 1].isIntersecting;
    if (visible && !frame) frame = requestAnimationFrame(loop);
  }).observe(element);
}

// Matches the canvas to its size on the page, sharp on retina screens.
function fitCanvas(canvas, onResize) {
  const context = canvas.getContext("2d");
  const size = { width: 0, height: 0 };
  const fit = () => {
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (width === size.width && height === size.height) return;
    size.width = width;
    size.height = height;
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    if (onResize) onResize();
  };
  new ResizeObserver(fit).observe(canvas);
  fit();
  return { context, size };
}

// Reveal on scroll
run(() => {
  const items = document.querySelectorAll(".reveal");
  const observer = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (!entry.isIntersecting) return;
      entry.target.classList.add("show");
      observer.unobserve(entry.target);
    });
  }, { rootMargin: "0px 0px -8% 0px" });
  items.forEach((item) => observer.observe(item));
});

// Phone menu
run(() => {
  const button = document.getElementById("menu-button");
  const menu = document.getElementById("menu");
  const setOpen = (open) => {
    menu.classList.toggle("open", open);
    button.setAttribute("aria-expanded", String(open));
  };
  button.addEventListener("click", () => setOpen(!menu.classList.contains("open")));
  menu.addEventListener("click", (event) => { if (event.target.closest("a")) setOpen(false); });
  document.addEventListener("click", (event) => { if (!event.target.closest(".nav")) setOpen(false); });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && menu.classList.contains("open")) { setOpen(false); button.focus(); }
  });
});

// Highlight the current section in the menu
run(() => {
  const links = [...document.querySelectorAll('.menu a[href^="#"]')];
  const sections = links.map((link) => document.querySelector(link.getAttribute("href")));
  const update = () => {
    const atEnd = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4;
    let current = -1;
    sections.forEach((section, index) => {
      if (section.getBoundingClientRect().top <= window.innerHeight * 0.45) current = index;
    });
    if (atEnd) current = sections.length - 1;
    links.forEach((link, index) => link.classList.toggle("current", index === current));
  };
  window.addEventListener("scroll", update, { passive: true });
  window.addEventListener("resize", update);
  update();
});

// Starfield: stars drift towards you and shift with the mouse
run(() => {
  const canvas = document.getElementById("starfield");
  const DEPTH = 1000;
  const stars = Array.from({ length: 900 }, () => ({
    x: Math.random() * 2 - 1,
    y: Math.random() * 2 - 1,
    z: Math.random() * DEPTH + 1,
    r: Math.random() * 1.1 + 0.5
  }));
  const mouse = { x: 0, y: 0 };
  const view = { x: 0, y: 0 };
  let last = 0;

  const draw = (time = 0) => {
    const { context, size } = field;
    const step = last ? Math.min(time - last, 50) : 16;
    last = time;
    view.x += (mouse.x - view.x) * 0.04;
    view.y += (mouse.y - view.y) * 0.04;
    context.clearRect(0, 0, size.width, size.height);
    context.fillStyle = "#00bfff";
    const reach = Math.max(size.width, size.height);
    for (const star of stars) {
      if (!reduceMotion) star.z -= step * 0.022;
      if (star.z < 1) star.z += DEPTH;
      const near = 1 - star.z / DEPTH;
      const scale = 420 / (star.z + 160);
      const x = size.width / 2 + (star.x * reach - view.x * 90 * near) * scale;
      const y = size.height / 2 + (star.y * reach - view.y * 60 * near) * scale;
      if (x < -4 || y < -4 || x > size.width + 4 || y > size.height + 4) continue;
      context.globalAlpha = 0.2 + near * 0.65;
      const side = star.r * (0.8 + near * 1.9);
      context.fillRect(x, y, side, side);
    }
    context.globalAlpha = 1;
  };

  const field = fitCanvas(canvas, () => { if (reduceMotion && field) draw(); });
  if (reduceMotion) { draw(); return; }
  window.addEventListener("pointermove", (event) => {
    mouse.x = (event.clientX / window.innerWidth) * 2 - 1;
    mouse.y = (event.clientY / window.innerHeight) * 2 - 1;
  }, { passive: true });
  animateWhileVisible(canvas, draw);
});

// Footer: falling binary digits
run(() => {
  if (reduceMotion) return;
  const canvas = document.getElementById("binaryCanvas");
  const FONT = 16;
  let drops = [];
  let last = 0;
  const { context, size } = fitCanvas(canvas, () => {
    const count = Math.ceil(canvas.clientWidth / FONT);
    drops = Array.from({ length: count }, () => Math.random() * -20);
  });
  animateWhileVisible(canvas, (time) => {
    if (time - last < 60) return;
    last = time;
    context.fillStyle = "rgba(3, 5, 10, 0.16)";
    context.fillRect(0, 0, size.width, size.height);
    context.fillStyle = "#00bfff";
    context.font = FONT + "px monospace";
    drops.forEach((drop, index) => {
      context.fillText(Math.random() < 0.5 ? "0" : "1", index * FONT, drop * FONT);
      drops[index] = drop * FONT > size.height && Math.random() > 0.95 ? 0 : drop + 1;
    });
  });
});

// Mini "Roll a Monkey" machine
run(() => {
  const monkeys = [
    ["basic_monkey", "Basic Monkey"],
    ["banana_monkey", "Banana Monkey"],
    ["pirate_monkey", "Pirate Monkey"],
    ["shark_suit_monkey", "Shark Suit Monkey"],
    ["gorilla_king", "Gorilla King"],
    ["kraken_monkey", "Kraken Monkey"],
    ["samurai_monkey", "Samurai Monkey"],
    ["jade_dragon", "Jade Dragon Monkey"],
    ["magma_monkey", "Magma Monkey"],
    ["phoenix_monkey", "Phoenix Monkey"],
    ["griffin_monkey", "Griffin Monkey"],
    ["sky_king", "Sky King Monkey"]
  ].map(([file, name]) => ({ name, src: "images/monkeys/" + file + ".webp" }));

  const box = document.getElementById("roller");
  const reel = document.getElementById("reel");
  const strip = document.getElementById("reel-strip");
  const button = document.getElementById("roll-button");
  const result = document.getElementById("roll-result");
  const collection = document.getElementById("collection");
  const found = new Set();
  const STOP = 30; // the reel stops on this position

  const pick = (list) => list[Math.floor(Math.random() * list.length)];
  const picture = (monkey) => {
    const image = new Image(240, 240);
    image.src = monkey.src;
    image.alt = "";
    return image;
  };
  const offsetOf = (index) => {
    const item = strip.children[index];
    return reel.clientWidth / 2 - (item.offsetLeft + item.offsetWidth / 2);
  };
  const place = (index) => {
    strip.style.transition = "none";
    strip.style.transform = "translateX(" + offsetOf(index) + "px)";
  };

  box.hidden = false;
  const slots = monkeys.map((monkey) => {
    const slot = document.createElement("li");
    slot.append(picture(monkey));
    collection.append(slot);
    return slot;
  });

  let resting = 5;
  strip.replaceChildren(...monkeys.map(picture));
  place(resting);
  new ResizeObserver(() => { if (!button.disabled) place(resting); }).observe(reel);

  button.addEventListener("click", () => {
    const missing = monkeys.filter((monkey) => !found.has(monkey));
    const winner = missing.length && Math.random() < 0.6 ? pick(missing) : pick(monkeys);
    const shown = [...strip.children].slice(Math.max(resting - 5, 0), resting + 6);
    const start = shown.indexOf(strip.children[resting]);
    const items = [...shown, ...Array.from({ length: STOP + 6 - shown.length }, () => picture(pick(monkeys)))];
    items[STOP] = picture(winner);
    strip.replaceChildren(...items);

    button.disabled = true;
    reel.classList.remove("won");
    result.textContent = "Rolling…";
    place(start);
    strip.getBoundingClientRect(); // applies the start position before animating

    const time = reduceMotion ? 0 : 3400;
    strip.style.transition = "transform " + time + "ms cubic-bezier(0.12, 0.72, 0.12, 1)";
    strip.style.transform = "translateX(" + offsetOf(STOP) + "px)";

    setTimeout(() => {
      resting = STOP;
      place(resting);
      const isNew = !found.has(winner);
      found.add(winner);
      const slot = slots[monkeys.indexOf(winner)];
      slot.classList.add("found");
      slot.firstChild.alt = winner.name;
      reel.classList.add("won");
      result.textContent = found.size === monkeys.length && isNew
        ? winner.name + "! You found all 12."
        : winner.name + "! " + (isNew ? "New one, " : "Again, ") + found.size + " of 12 found.";
      button.textContent = "Roll again";
      button.disabled = false;
    }, time + 60);
  });
});

// Copy email
run(() => {
  const button = document.getElementById("copy-email");
  if (!navigator.clipboard) return;
  button.hidden = false;
  button.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText("ener.erdogan@gmail.com");
      button.textContent = "Copied";
    } catch {
      button.textContent = "Couldn't copy";
    }
    setTimeout(() => { button.textContent = "Copy email"; }, 1800);
  });
});

run(() => { document.getElementById("year").textContent = new Date().getFullYear(); });
