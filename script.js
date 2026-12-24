// script.js
// The page works without this file. Each part runs on its own, so a problem in one can't stop the others.

const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const byId = (id) => document.getElementById(id);
const clamp = (value, low = 0, high = 1) => Math.min(Math.max(value, low), high);
const between = (value, from, to) => clamp((value - from) / (to - from)); // 0 before "from", 1 after "to"

function run(part) {
  try { part(); } catch (error) { console.error(error); }
}

// Everything that follows the scroll position is updated once per frame, here
const scrollParts = [];
let scrollFrame = 0;
function updateScroll() {
  scrollFrame = 0;
  scrollParts.forEach((part) => part(window.innerHeight));
}
function requestScroll() {
  if (!scrollFrame) scrollFrame = requestAnimationFrame(updateScroll);
}
window.addEventListener("scroll", requestScroll, { passive: true });
window.addEventListener("resize", requestScroll);
window.addEventListener("load", requestScroll);

// Things rise into place the first time you reach them
run(() => {
  let waiting = [...document.querySelectorAll(".reveal")];
  scrollParts.push((height) => {
    const reached = waiting.filter((item) => item.getBoundingClientRect().top < height * 0.94);
    if (!reached.length) return;
    reached.forEach((item) => item.classList.add("show"));
    waiting = waiting.filter((item) => !reached.includes(item));
  });
  document.documentElement.classList.add("ready");
});

// Phone menu
run(() => {
  const button = byId("menu-button");
  const menu = byId("menu");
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
  window.matchMedia("(max-width: 900px)").addEventListener("change", () => setOpen(false));
});

// Shows in the menu which section you are in
run(() => {
  const links = [...document.querySelectorAll('.menu a[href^="#"]')];
  const sections = links.map((link) => document.querySelector(link.getAttribute("href")));
  scrollParts.push((height) => {
    const atEnd = height + window.scrollY >= document.documentElement.scrollHeight - 4;
    let current = -1;
    sections.forEach((section, index) => {
      if (section.getBoundingClientRect().top <= height * 0.4) current = index;
    });
    if (atEnd) current = sections.length - 1;
    links.forEach((link, index) => link.classList.toggle("current", index === current));
  });
});

// Blue stars. You fly through them, the mouse swings the whole field round, and the ones near the cursor light up.
run(() => {
  const canvas = byId("starfield");
  const gl = canvas.getContext("webgl", { alpha: true, antialias: false, depth: false });
  if (!gl) return;
  const COUNT = 3000;
  const hasMouse = window.matchMedia("(hover: hover)").matches;

  const shader = (type, source) => {
    const item = gl.createShader(type);
    gl.shaderSource(item, source);
    gl.compileShader(item);
    return item;
  };
  const stars = new Float32Array(COUNT * 3);
  for (let i = 0; i < stars.length; i += 3) {
    stars[i] = (Math.random() - 0.5) * 200;
    stars[i + 1] = (Math.random() - 0.5) * 200;
    stars[i + 2] = Math.random() * 400;
  }

  let set = null;
  const prepare = () => {
    const program = gl.createProgram();
    gl.attachShader(program, shader(gl.VERTEX_SHADER, `
      attribute vec3 star;
      uniform float travel, aspect, tall;
      uniform vec2 eye;
      uniform vec3 mouse;
      varying vec4 color;
      void main() {
        float z = mod(star.z + travel, 400.0) - 200.0;
        vec3 from = vec3(eye, 50.0);
        vec3 ahead = normalize(-from);
        vec3 right = normalize(cross(ahead, vec3(0.0, 1.0, 0.0)));
        vec3 up = cross(right, ahead);
        vec3 way = vec3(star.xy, z) - from;
        float far = dot(way, ahead);
        if (far < 1.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 1.0; color = vec4(0.0); return; }
        vec2 place = vec2(dot(way, right) / aspect, dot(way, up)) * 1.3032 / far;
        vec2 gap = (place - mouse.xy) * vec2(aspect, 1.0);
        float glow = mouse.z * exp(-dot(gap, gap) * 16.0);
        float light = smoothstep(1.0, 9.0, far) * (1.0 - smoothstep(175.0, 200.0, abs(z))) * mix(0.8, 0.34, smoothstep(20.0, 190.0, far));
        light = min(1.0, light * (1.0 + glow * 1.6));
        gl_Position = vec4(place, 0.0, 1.0);
        gl_PointSize = clamp(0.25 * tall / far * (1.0 + glow * 0.7), 1.0, tall * 0.022);
        color = vec4(mix(vec3(0.0, 0.749, 1.0), vec3(0.78, 0.95, 1.0), glow * 0.75) * light, light);
      }`));
    gl.attachShader(program, shader(gl.FRAGMENT_SHADER, "precision mediump float; varying vec4 color; void main() { gl_FragColor = color; }"));
    gl.linkProgram(program);
    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, stars, gl.STATIC_DRAW);
    const place = gl.getAttribLocation(program, "star");
    gl.enableVertexAttribArray(place);
    gl.vertexAttribPointer(place, 3, gl.FLOAT, false, 0, 0);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    set = (name, ...values) => gl["uniform" + values.length + "f"](gl.getUniformLocation(program, name), ...values);
  };
  prepare();

  const mouse = { x: 0, y: 0, on: 0 };
  const eye = { x: 0, y: 0, on: 0 };
  let travel = 0;
  let rush = 0; // scrolling makes you fly faster
  let last = 0;
  let lastScroll = window.scrollY;

  const draw = (time) => {
    const step = last ? Math.min((time - last) / 1000, 0.05) : 0.016;
    last = time;
    rush = Math.min(rush + Math.abs(window.scrollY - lastScroll) * 0.12, 90) * Math.exp(-step * 3.2);
    lastScroll = window.scrollY;
    travel = (travel + step * (reduceMotion ? 0 : 6 + rush)) % 400;
    const target = hasMouse ? mouse : { x: Math.sin(time / 7000) * 0.55, y: Math.cos(time / 9000) * 0.5, on: 0 };
    const follow = 1 - Math.exp(-step * 3);
    eye.x += (target.x * 50 - eye.x) * follow;
    eye.y += (target.y * 25 - eye.y) * follow;
    eye.on += (target.on - eye.on) * follow;
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clear(gl.COLOR_BUFFER_BIT);
    set("travel", travel);
    set("aspect", canvas.width / canvas.height);
    set("tall", canvas.height);
    set("eye", eye.x, eye.y);
    set("mouse", target.x, target.y, eye.on);
    gl.drawArrays(gl.POINTS, 0, COUNT);
  };
  const fit = () => {
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.max(1, Math.round(canvas.clientWidth * ratio));
    canvas.height = Math.max(1, Math.round(canvas.clientHeight * ratio));
    if (reduceMotion) draw(0);
  };
  new ResizeObserver(fit).observe(canvas);
  fit();

  let frame = 0;
  let shown = false;
  const loop = (time) => {
    frame = 0;
    if (!shown) return;
    draw(time);
    frame = requestAnimationFrame(loop);
  };

  // Only on the home screen: they fade out as the game section comes in, then stop
  const game = byId("game");
  scrollParts.push((height) => {
    const light = between(game.getBoundingClientRect().top, height * 0.3, height * 0.85);
    canvas.style.opacity = light.toFixed(3);
    canvas.style.visibility = light ? "" : "hidden";
    if (light && !shown) lastScroll = window.scrollY;
    shown = light > 0;
    if (shown && !frame && !reduceMotion) frame = requestAnimationFrame(loop);
  });

  if (reduceMotion) return;
  window.addEventListener("pointermove", (event) => {
    if (event.pointerType === "touch") return;
    mouse.x = (event.clientX / window.innerWidth) * 2 - 1;
    mouse.y = 1 - (event.clientY / canvas.clientHeight) * 2;
    mouse.on = 1;
  }, { passive: true });
  document.documentElement.addEventListener("pointerleave", () => { mouse.on = 0; });

  canvas.addEventListener("webglcontextlost", (event) => { event.preventDefault(); cancelAnimationFrame(frame); frame = 0; });
  canvas.addEventListener("webglcontextrestored", () => { prepare(); requestScroll(); });
});

// Home: the text steps back and fades as you scroll away from it
run(() => {
  if (reduceMotion) return;
  const text = byId("hero-text");
  scrollParts.push((height) => {
    const end = text.offsetTop + text.parentElement.offsetTop + text.offsetHeight; // where the text ends on the page
    const p = 1 - between(end - window.scrollY, 90, Math.min(end, height * 0.55));
    text.style.transform = p ? "scale(" + (1 - p * 0.08) + ")" : "";
    text.style.opacity = p ? 1 - p : "";
  });
});

// Home: the game card leans towards the mouse
run(() => {
  if (reduceMotion || !window.matchMedia("(hover: hover)").matches) return;
  const card = byId("hero-card");
  card.addEventListener("pointermove", (event) => {
    const box = card.getBoundingClientRect();
    const across = clamp((event.clientX - box.left) / box.width);
    const down = clamp((event.clientY - box.top) / box.height);
    card.classList.add("held");
    card.style.setProperty("--tilt-x", (0.5 - down) * 9 + "deg");
    card.style.setProperty("--tilt-y", (across - 0.5) * 11 + "deg");
    card.style.setProperty("--shine-x", across * 100 + "%");
    card.style.setProperty("--shine-y", down * 100 + "%");
  }, { passive: true });
  card.addEventListener("pointerleave", () => {
    card.classList.remove("held");
    card.style.setProperty("--tilt-x", "0deg");
    card.style.setProperty("--tilt-y", "0deg");
  });
});

// Studio: the sentence lights up word by word
run(() => {
  if (reduceMotion) return;
  const text = byId("statement");
  const words = text.textContent.split(" ").map((word) => {
    const item = document.createElement("span");
    item.textContent = word;
    return item;
  });
  text.replaceChildren(...words.flatMap((word) => [word, " "]));
  scrollParts.push((height) => {
    const box = text.getBoundingClientRect();
    const lit = between(height * 0.82 - box.top, 0, height * 0.32 + box.height) * (words.length + 1);
    words.forEach((word, index) => word.classList.toggle("off", index >= lit));
  });
});

// Game: the wide picture stands up and grows as it comes in
run(() => {
  if (reduceMotion) return;
  const wide = byId("wide");
  scrollParts.push((height) => {
    const box = wide.getBoundingClientRect();
    wide.style.setProperty("--open", between(height - box.top, height * 0.05, Math.min(height * 0.75, box.height + height * 0.25)));
  });
});

// Game pictures: the arrows move the row
run(() => {
  const row = byId("gallery-row");
  const previous = byId("gallery-previous");
  const next = byId("gallery-next");
  let aim = -1; // where the row is heading, so quick clicks add up
  let timer = 0;
  const move = (way) => {
    const card = row.children[1].offsetLeft - row.children[0].offsetLeft;
    const from = aim < 0 ? Math.round(row.scrollLeft / card) : aim;
    aim = clamp(from + way, 0, Math.ceil((row.scrollWidth - row.clientWidth) / card));
    row.scrollTo({ left: aim * card, behavior: reduceMotion ? "auto" : "smooth" });
    settle();
  };
  const settle = () => {
    clearTimeout(timer);
    timer = setTimeout(() => { aim = -1; }, 400);
  };
  const update = () => {
    if (aim >= 0) settle();
    previous.disabled = row.scrollLeft < 8;
    next.disabled = row.scrollLeft > row.scrollWidth - row.clientWidth - 8;
  };
  previous.addEventListener("click", () => move(-1));
  next.addEventListener("click", () => move(1));
  row.addEventListener("scroll", update, { passive: true });
  new ResizeObserver(update).observe(row);
  byId("gallery-buttons").hidden = false;
  update();
});

// YouTube: the line fills as you read
run(() => {
  if (reduceMotion) return;
  const timeline = byId("timeline");
  scrollParts.push((height) => {
    const box = timeline.getBoundingClientRect();
    timeline.style.setProperty("--filled", between(height * 0.66 - box.top, 0, box.height));
  });
});

// Footer: falling binary digits
run(() => {
  const canvas = byId("binaryCanvas");
  const context = canvas.getContext("2d");
  const FONT = 16;
  let width = 0;
  let height = 0;
  let drops = [];
  const fit = () => {
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    if (canvas.clientWidth === width && canvas.clientHeight === height) return;
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    canvas.width = width * ratio;
    canvas.height = height * ratio;
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    context.font = FONT + "px ui-monospace, Menlo, Consolas, monospace";
    drops = Array.from({ length: Math.ceil(width / FONT) }, () => Math.random() * -24);
    for (let i = 0; i < 40; i++) step();
  };
  const step = () => {
    context.globalCompositeOperation = "destination-out"; // fades the older digits
    context.fillStyle = "rgba(0, 0, 0, 0.14)";
    context.fillRect(0, 0, width, height);
    context.globalCompositeOperation = "source-over";
    context.fillStyle = "#00bfff";
    drops.forEach((drop, index) => {
      context.fillText(Math.random() < 0.5 ? "0" : "1", index * FONT, drop * FONT);
      drops[index] = drop * FONT > height && Math.random() > 0.95 ? 0 : drop + 1;
    });
  };
  new ResizeObserver(fit).observe(canvas);
  fit();
  if (reduceMotion) return;
  let visible = false;
  let last = 0;
  const loop = (time) => {
    if (!visible) return;
    if (time - last > 62) { last = time; step(); }
    requestAnimationFrame(loop);
  };
  new IntersectionObserver((entries) => {
    const now = entries[entries.length - 1].isIntersecting;
    if (now && !visible) requestAnimationFrame(loop);
    visible = now;
  }).observe(canvas);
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
    timer = setTimeout(() => { button.textContent = "Copy email"; }, 1800);
  });
});

run(() => { byId("year").textContent = new Date().getFullYear(); });

run(updateScroll);
