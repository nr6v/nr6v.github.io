// script.js
// The page works without this file. Each part runs on its own, so a problem in one can't stop the others.

const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
const byId = (id) => document.getElementById(id);

function run(part) {
  try { part(); } catch (error) { console.error(error); }
}

// Phone menu
run(() => {
  const button = byId("menu-button");
  const menu = byId("menu");
  const setOpen = (open) => {
    menu.classList.toggle("open", open);
    button.setAttribute("aria-expanded", String(open));
    button.textContent = open ? "Close" : "Menu";
  };
  button.addEventListener("click", () => setOpen(!menu.classList.contains("open")));
  menu.addEventListener("click", (event) => { if (event.target.closest("a")) setOpen(false); });
  document.addEventListener("click", (event) => { if (!event.target.closest(".nav")) setOpen(false); });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && menu.classList.contains("open")) { setOpen(false); button.focus(); }
  });
});

// Shows in the menu which section you are in
run(() => {
  const links = [...document.querySelectorAll('.menu a[href^="#"]')];
  const sections = links.map((link) => document.querySelector(link.getAttribute("href")));
  const update = () => {
    const atEnd = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4;
    let current = -1;
    sections.forEach((section, index) => {
      if (section.getBoundingClientRect().top <= window.innerHeight * 0.4) current = index;
    });
    if (atEnd) current = sections.length - 1;
    links.forEach((link, index) => link.classList.toggle("current", index === current));
  };
  window.addEventListener("scroll", update, { passive: true });
  window.addEventListener("resize", update);
  update();
});

// Game pictures: a click on a small one shows it large
run(() => {
  const image = byId("viewer-image");
  const text = byId("viewer-text");
  const links = [...byId("viewer-thumbs").querySelectorAll("a")];
  let current = 0;

  const show = (index) => {
    current = (index + links.length) % links.length;
    const link = links[current];
    const title = link.querySelector("img").alt;
    links.forEach((item) => item.removeAttribute("aria-current"));
    link.setAttribute("aria-current", "true");

    const name = document.createElement("strong");
    name.textContent = title;
    text.replaceChildren(name, " " + link.dataset.text);

    // The large picture is swapped once it has loaded, unless another one was chosen meanwhile
    const large = new Image();
    const wanted = current;
    const swap = () => {
      if (wanted !== current) return;
      image.src = link.href;
      image.alt = title;
    };
    large.onload = swap;
    large.onerror = swap;
    large.src = link.href;
  };

  links.forEach((link, index) => link.addEventListener("click", (event) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey) return; // opening it in a new tab still works
    event.preventDefault();
    show(index);
  }));
  byId("viewer-previous").addEventListener("click", () => show(current - 1));
  byId("viewer-next").addEventListener("click", () => show(current + 1));
  byId("viewer-buttons").hidden = false;

  // Swiping on phones
  let start = null;
  image.addEventListener("touchstart", (event) => {
    start = event.touches.length === 1 ? { x: event.touches[0].clientX, y: event.touches[0].clientY } : null;
  }, { passive: true });
  image.addEventListener("touchend", (event) => {
    if (!start) return;
    const x = event.changedTouches[0].clientX - start.x;
    const y = event.changedTouches[0].clientY - start.y;
    start = null;
    if (Math.abs(x) > 40 && Math.abs(x) > Math.abs(y) * 1.5) show(current + (x < 0 ? 1 : -1));
  }, { passive: true });
});

// The small "Roll a Monkey" machine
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

  const reel = byId("reel");
  const strip = byId("reel-strip");
  const button = byId("roll-button");
  const result = byId("roll-result");
  const collection = byId("collection");
  const found = new Set();
  const STOP = 30; // the reel stops on this position

  const pick = (list) => list[Math.floor(Math.random() * list.length)];
  const picture = (monkey, lazy) => {
    const image = new Image(240, 240);
    if (lazy) image.loading = "lazy";
    image.alt = "";
    image.src = monkey.src;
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

  byId("roller").hidden = false;
  const slots = monkeys.map((monkey) => {
    const slot = document.createElement("li");
    slot.append(picture(monkey, true));
    collection.append(slot);
    return slot;
  });

  let resting = 5;
  strip.replaceChildren(...monkeys.map((monkey) => picture(monkey, true)));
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
    strip.getBoundingClientRect(); // applies the start position before the roll

    const time = reduceMotion.matches ? 0 : 3400;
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
        ? winner.name + "! That's all 12."
        : winner.name + "! " + (isNew ? "A new one, " : "Again, ") + found.size + " of 12 found.";
      button.textContent = "Roll again";
      button.disabled = false;
    }, time + 60);
  });
});

// Copy the email address
run(() => {
  const button = byId("copy-email");
  if (!navigator.clipboard) return;
  let timer = 0;
  button.hidden = false;
  button.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText("ener.erdogan@gmail.com");
      button.textContent = "Copied";
    } catch {
      button.textContent = "Couldn't copy it";
    }
    clearTimeout(timer);
    timer = setTimeout(() => { button.textContent = "Copy the address"; }, 1800);
  });
});

run(() => { byId("year").textContent = new Date().getFullYear(); });
