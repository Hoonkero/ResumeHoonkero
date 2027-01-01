import profile from "./resume-data.js";

const track = document.querySelector("#scenes");
const scenes = Array.from(track.querySelectorAll(".scene"));
const dialog = document.querySelector("#details");
const detailBody = dialog.querySelector("[data-detail-body]");
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
const colors = {violet:"#d3b1ff", lime:"#d3ecaa", blue:"#b1d8fb", peach:"#ffc6b9"};
const assets = new URL("./", import.meta.url);
const records = profile.documents;
let sceneIndex = 0;
let wheelAt = -Infinity;
let wheelDistance = 0;
let wheelStepped = false;
let touchStart;
let roleIndex = 0;
let detail;
let opener;
let listBehind;

const escape = value => String(value ?? "").replace(/[&<>"']/g, char =>
  ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[char]);
const resolveImage = path => new URL(path, assets).href;
const imageURL = path => escape(resolveImage(path));
const array = (count, callback) => Array.from({length:count}, (_, i) => callback(i)).join("");
const arrow = '<span class="link-arrow" aria-hidden="true">→</span>';

function external(url, text, className, description = "", accessibleName = "") {
  const href = safeLink(url);
  if (!href) return "";
  const target = ["http:","https:"].includes(href.protocol) ? ' target="_blank" rel="noopener noreferrer"' : "";
  const title = description ? ` title="${escape(description)}"` : "";
  const label = accessibleName ? ` aria-label="${escape(accessibleName)}"` : "";
  return `<a class="${className}" href="${escape(href.href)}"${target}${title}${label}>${text}${arrow}</a>`;
}

function safeLink(url) {
  if (!url) return;
  try {
    const href = new URL(url);
    if (["https:", "http:"].includes(href.protocol)) return href;
  } catch {
    // An incomplete URL in the editable profile should not prevent the page loading.
  }
}

function positionForHash() {
  const match = scenes.findIndex(scene => "#" + scene.id === location.hash);
  return match < 0 ? 0 : match;
}

function showScene(index, {instant = false, historyMode = "", focus = false} = {}) {
  const next = Math.max(0, Math.min(scenes.length - 1, index));
  const moveFocus = focus || (next !== sceneIndex && scenes[sceneIndex].contains(document.activeElement));
  sceneIndex = next;
  if (scenes[next].id === "documents") populateDocumentWall();
  scenes.forEach((scene, sceneNumber) => {
    const active = sceneNumber === next;
    scene.classList.toggle("active", active);
    scene.inert = !active;
  });
  if (historyMode) {
    const hash = "#" + scenes[next].id;
    if (hash !== location.hash) history[historyMode](null, "", hash);
  }
  if (moveFocus) scenes[next].focus({preventScroll:true});
  track.scrollTo({top:scenes[next].offsetTop, behavior:instant || reducedMotion.matches ? "auto" : "smooth"});
}

function turnScene(direction) {
  const index = sceneIndex + direction;
  if (index >= 0 && index < scenes.length) showScene(index, {historyMode:"replaceState"});
}

track.addEventListener("wheel", event => {
  if (event.ctrlKey || event.metaKey || dialog.open || Math.abs(event.deltaX) > Math.abs(event.deltaY)) return;
  event.preventDefault();
  const now = performance.now();
  if (now - wheelAt > 165) {
    wheelDistance = 0;
    wheelStepped = false;
  }
  wheelAt = now;
  if (wheelStepped) return;
  wheelDistance += event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? track.clientHeight : 1);
  if (Math.abs(wheelDistance) < 25) return;
  wheelStepped = true;
  turnScene(Math.sign(wheelDistance));
}, {passive:false});

track.addEventListener("touchstart", event => {
  touchStart = event.touches.length === 1
    ? {x:event.touches[0].clientX, y:event.touches[0].clientY}
    : null;
}, {passive:true});

track.addEventListener("touchend", event => {
  if (!touchStart || event.touches.length || dialog.open) return;
  const dx = touchStart.x - event.changedTouches[0].clientX;
  const dy = touchStart.y - event.changedTouches[0].clientY;
  touchStart = null;
  if (Math.abs(dy) > 42 && Math.abs(dy) > Math.abs(dx) * 1.12) turnScene(Math.sign(dy));
}, {passive:true});

track.addEventListener("touchcancel", () => { touchStart = null; }, {passive:true});

document.addEventListener("keydown", event => {
  if (dialog.open || event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.repeat) return;
  if (window.getSelection()?.isCollapsed === false) return;
  let target;
  if (["ArrowDown","PageDown"].includes(event.key)) target = sceneIndex + 1;
  if (["ArrowUp","PageUp"].includes(event.key)) target = sceneIndex - 1;
  if (event.key === "Home") target = 0;
  if (event.key === "End") target = scenes.length - 1;
  if (event.key === " " && !event.target.closest("a,button,input")) target = sceneIndex + (event.shiftKey ? -1 : 1);
  if (target === undefined) return;
  event.preventDefault();
  showScene(target, {historyMode:"replaceState"});
});

addEventListener("hashchange", () => showScene(positionForHash(), {instant:true}));

const role = document.querySelector("[data-role]");
const roleBox = role.parentElement;
const introCopy = role.closest(".intro-copy");
const fitProbe = roleBox.parentElement.cloneNode(true);
fitProbe.removeAttribute("id");
fitProbe.classList.add("role-probe");
fitProbe.setAttribute("aria-hidden", "true");
fitProbe.removeAttribute("aria-label");
fitProbe.style.fontSize = "72px";
const probeRole = fitProbe.querySelector("[data-role]");
probeRole.removeAttribute("data-role");
const probePrefix = fitProbe.querySelector(".intro-prefix");
introCopy.append(fitProbe);

const skillPhrase = document.querySelector(".skill-phrase");
const phraseProbe = skillPhrase.cloneNode(true);
phraseProbe.removeAttribute("id");
phraseProbe.removeAttribute("aria-label");
phraseProbe.setAttribute("aria-hidden", "true");
phraseProbe.classList.add("phrase-probe");
skillPhrase.parentElement.append(phraseProbe);

function fitSkillPhrase() {
  const width = skillPhrase.parentElement.clientWidth;
  if (!width || !phraseProbe.offsetWidth) return;
  const fontSize = Math.min(210, track.clientHeight * .216, width * 72 / phraseProbe.offsetWidth * .94);
  skillPhrase.style.setProperty("--skill-size", Math.floor(fontSize) + "px");
}

function fitRole() {
  const availableWidth = roleBox.clientWidth - 2 * parseFloat(getComputedStyle(roleBox).paddingInlineStart);
  if (availableWidth <= 0) return;
  probeRole.textContent = role.textContent;
  const measuredWidth = Math.max(1, probeRole.offsetWidth);
  const oneLine = availableWidth * 72 / measuredWidth;
  const words = role.textContent.split(" ");
  const tall = roleBox.clientHeight >= 47 && oneLine < 21 && words.length === 2;
  let size = oneLine;
  role.classList.toggle("two-lines", tall);
  if (tall) {
    const widest = Math.max(...words.map(word => {
      probeRole.textContent = word;
      return probeRole.offsetWidth;
    }));
    size = Math.min(availableWidth * 72 / widest, roleBox.clientHeight * .42);
  }
  role.style.setProperty("--role-size", Math.floor(size * 1.96) / 2 + "px");
}

function fitIntro() {
  const width = introCopy.clientWidth;
  if (!width) return;
  const card = introCopy.parentElement;
  const padding = getComputedStyle(card);
  const description = introCopy.querySelector("p");
  const verticalPadding = parseFloat(padding.paddingTop) + parseFloat(padding.paddingBottom);
  const paragraphHeight = description.offsetHeight + parseFloat(getComputedStyle(description).marginTop);
  const links = introCopy.querySelector(".intro-links");
  const linksHeight = links.offsetHeight + parseFloat(getComputedStyle(links).marginTop);
  const availableHeight = Math.max(9, card.clientHeight - verticalPadding - paragraphHeight - linksHeight - 3);
  const size = Math.max(8, Math.floor(Math.min(175, availableHeight, width * (width < 550 ? .32 : .365) * 72 / Math.max(1, probePrefix.offsetWidth)) * 2) / 2);
  const roleHeight = Math.min(availableHeight, size * 1.06);

  introCopy.style.setProperty("--prefix-size", size + "px");
  introCopy.style.setProperty("--max-role-size", roleHeight * .74 + "px");
  introCopy.style.setProperty("--role-height", roleHeight + "px");
  fitRole();
}

function setRole(next, animate = true) {
  const roles = profile.roles.length ? profile.roles : [{name:profile.name}];
  roleIndex = next % roles.length;
  const item = roles[roleIndex];
  role.textContent = item.name;
  roleBox.style.setProperty("--role-color", colors[item.color] || colors.violet);
  fitRole();
  if (animate && !reducedMotion.matches) role.animate(
    [{transform:"translateY(.16em)",opacity:.38},{transform:"none",opacity:1}],
    {duration:230,easing:"cubic-bezier(.2,.73,.25,1)"}
  );
}

// Главная должность не меняется автоматически; остальные направления остаются в навыках и опыте.

const mosaic = document.querySelector(".mosaic");
for (const tile of mosaic.querySelectorAll(".home-tile:not(.tile-documents)")) {
  function followPointer(event) {
    if (event.pointerType === "touch" || reducedMotion.matches) return;
    const grid = mosaic.getBoundingClientRect();
    const x = Math.min(1, Math.max(-1, (event.clientX - grid.left - tile.offsetLeft) / tile.offsetWidth * 2 - 1));
    const y = Math.min(1, Math.max(-1, (event.clientY - grid.top - tile.offsetTop) / tile.offsetHeight * 2 - 1));
    tile.classList.add("is-pointed");
    tile.style.setProperty("--tile-pitch", (-y * 1.18) + "deg");
    tile.style.setProperty("--tile-yaw", (x * 1.5) + "deg");
    tile.style.setProperty("--follow-x", (x * 4) + "px");
    tile.style.setProperty("--follow-y", (y * 3) + "px");
  }
  tile.addEventListener("pointerenter", followPointer);
  tile.addEventListener("pointermove", followPointer);
  tile.addEventListener("pointerleave", () => tile.classList.remove("is-pointed"));
  tile.addEventListener("pointercancel", () => tile.classList.remove("is-pointed"));
}

function documentPreview(item) {
  return `<img src="${imageURL(item.pages[0])}" alt="" draggable="false" decoding="async">`;
}

const documentWall = document.querySelector("[data-document-wall]");
function populateDocumentCovers() {
  const images = records.slice(0, 2).map(item => documentPreview(item)).join("");
  document.querySelector(".tile-papers").innerHTML = images;
}

function populateDocumentWall() {
  const items = records;
  if (!items.length || documentWall.childElementCount) return;
  const cardsPerRow = items.length < 14 ? Math.ceil(14 / items.length) * items.length : Math.max(14, Math.ceil(items.length / 6));
  // A static wall should show different papers in neighbouring rows, too.
  const rowOffset = items.length <= cardsPerRow ? Math.max(1, Math.floor((items.length - 1) / 2)) : cardsPerRow;
  const rowDelays = [8,31,25,48,12,57,37,64];
  documentWall.innerHTML = array(rowDelays.length, rowIndex => {
    const group = array(cardsPerRow, position => {
      const index = (rowIndex * rowOffset + position) % items.length;
      const item = items[index];
      return `<button class="doc-card" type="button" tabindex="-1" aria-label="${escape(item.title)}" data-document="${index}" style="--doc-aspect:var(--doc-aspect-${index},1.47)">
        ${documentPreview(item)}
      </button>`;
    });
    return `<div class="doc-row" style="--speed:${47 + rowIndex * 5}s;--delay:-${rowDelays[rowIndex]}s">
      <div class="doc-track"><div class="doc-repeat">${group}</div><div class="doc-repeat" aria-hidden="true">${group}</div></div>
    </div>`;
  });
  items.forEach((_, index) => {
    const image = documentWall.querySelector(`[data-document="${index}"] img`);
    if (!image) return;
    const applyAspect = () => {
      if (image.naturalWidth && image.naturalHeight) {
        documentWall.style.setProperty("--doc-aspect-" + index, image.naturalWidth / image.naturalHeight);
      }
    };
    if (image.complete) applyAspect();
    else image.addEventListener("load", applyAspect, {once:true});
  });
}

function tag(text, color) {
  return `<span class="skill-tag" data-color="${color % 4}"><i aria-hidden="true"></i><span>${escape(text)}</span></span>`;
}

const tileTags = document.querySelector(".tile-tags");

function fitTileTags() {
  const tile = tileTags.parentElement;
  const styles = getComputedStyle(tile);
  const reservedHeight = tile.querySelector(".tile-label").offsetHeight
    + parseFloat(styles.paddingTop) + parseFloat(styles.paddingBottom) + parseFloat(styles.rowGap);
  const maxHeight = tile.clientHeight - reservedHeight;
  const tags = Array.from(tileTags.children);
  tags.forEach(tag => { tag.hidden = false; });
  for (const tag of tags.reverse()) {
    if (tileTags.offsetHeight <= maxHeight) break;
    tag.hidden = true;
  }
}

function populateSkills() {
  const skills = profile.skills.flatMap((group, i) => group.items.map(text => [text, i]));
  if (!skills.length) return;
  const featured = (profile.featuredSkills || []).map(name => skills.find(([text]) => text === name)).filter(Boolean);
  const tileSkills = (featured.length ? featured : skills).slice(0, 7);
  tileTags.innerHTML = tileSkills.map(([text, color], i) =>
    tag(text, color + i % 3)).join("");
  document.querySelector("[data-skill-wall]").innerHTML = array(2, side => {
    const tags = array(Math.max(72, skills.length), index => {
      const offset = index % skills.length;
      const [text, group] = skills[side ? skills.length - 1 - offset : offset];
      return tag(text, group + index % 3);
    });
    return `<div class="skill-lane" style="--speed:${side ? 66 : 52}s;--delay:-${side ? 27 : 12}s">
      <div class="skill-track"><div class="skill-stack">${tags}</div><div class="skill-stack">${tags}</div></div>
    </div>`;
  });
}

function stack(items) {
  return `<ul class="stack" aria-label="Технологии">${items.map(item => "<li>" + escape(item) + "</li>").join("")}</ul>`;
}

function projectCard(project, index, featured = false) {
  const links = (project.demo ? external(project.demo, "Демо", "pill", "", `Демо проекта ${project.name}`) : "") +
    (project.repository ? external(project.repository, "Код", "pill", "", `Код проекта ${project.name}`) : "");
  const title = external(project.demo || project.repository, escape(project.name), "project-link")
    || `<span class="project-link">${escape(project.name)}</span>`;
  return `<li class="project-row">
    ${featured ? `<div class="project-art art-${index}" aria-hidden="true">${array([15,3,23][index] || 0,
      i => `<i style="--level:${(Math.sin(i * 5.37) + 1.3) * .32 + .15};--beat:-${i * 147}ms"></i>`)}</div>` : ""}
    <div class="project-summary">
      <small>${escape(project.category)}</small>
      <h3>${title}</h3>
      <p class="project-description">${escape(project.description)}</p>
    </div>
    <div class="project-bottom">${stack(project.stack)}
      ${links ? `<div class="project-actions">${links}</div>` : ""}
    </div>
  </li>`;
}

function populateProjects() {
  const featured = profile.projects.filter(project => project.repository).slice(0, 3);
  document.querySelector("[data-project-list]").innerHTML = featured.map((p,i) => projectCard(p,i,true)).join("");
  document.querySelector("[data-count]").textContent = profile.projects.length;
  document.querySelector(".tile-project-names").innerHTML = featured
    .map(project => "<span>" + escape(project.name) + "</span>").join("");
}

function populateIdentity() {
  const portrait = document.querySelector(".portrait img");
  portrait.src = resolveImage(profile.portrait);
  portrait.alt = profile.fullName || profile.name;
  const nameParts = profile.name.trim().split(/\s+/);
  const firstName = nameParts.shift();
  document.querySelector("[data-name]").innerHTML = `<span>${escape(firstName)}</span>${nameParts.length ? `<span>${escape(nameParts.join(" "))}</span>` : ""}`;
  document.querySelector("[data-intro]").textContent = profile.intro;
  document.querySelector("[data-city]").textContent = profile.city || "";
  document.querySelector("#intro-title").setAttribute("aria-label", (profile.fullName || profile.name) + " — резюме");
  document.title = profile.name + " — резюме";
  document.querySelector('meta[name="description"]').content = profile.name + ". " + profile.intro;
}

function logo(team) {
  if (team.logo) return `<img src="${imageURL(team.logo)}" alt="" decoding="async">`;
  const mark = team.shortName || team.name;
  const size = Math.min(28, 170 / Math.max(1, mark.length));
  return `<span class="team-wordmark" style="--type-size:${size}cqi">${escape(mark)}</span>`;
}

function populateTeams() {
  const teams = profile.experience;
  if (!teams.length) return;
  // Each company keeps a tappable target clear of the title on narrow screens.
  const positions = [
    // employer, x, y, width, tilt, x (portrait), y (portrait), width (portrait)
    [0, 68, 15, 19, -10, 70, 10, 40],
    [1, 21, 48, 23, -12, 27, 24, 40],
    [2, 78, 71, 20,  11, 72, 49, 37],
    [3, 49, 47, 17,   7, 26, 64, 34],
    [4, 33, 80, 23,   9, 69, 84, 42],
    [3, 89, 34, 11, -11, 75, 29, 23],
    [2, 10, 76, 11,  12, 26, 43, 26],
    [0, 56, 86, 13,  -9, 22, 87, 30],
    [1, 69, 42, 13,  13, 76, 65, 27],
    [4, 87, 89, 13,  -7, 12, 12, 26]
  ];
  document.querySelector("[data-team-field]").innerHTML = positions.map(([id,x,y,w,angle,px,py,pw], i) => {
    const teamIndex = id % teams.length;
    const team = teams[teamIndex];
    const dir = i % 2 ? 1 : -1;
    return `<div class="team-flight" style="--x:${x}%;--y:${y}%;--w:${w}vw;--px:${px}%;--py:${py}%;--pw:${pw}vw;--angle:${angle}deg;--dx:${dir * (1.3 + i % 3 * .25)}vw;--dy:${-dir * (2.2 + i % 3 * .3)}dvh;--speed:${7 + i * 7 % 9}s;--delay:-${i * 11 % 17}s">
      <button class="team-logo" type="button" data-team="${teamIndex}" ${i >= teams.length ? 'tabindex="-1"' : ""} aria-label="${escape(team.name)} — подробнее">${logo(team)}</button>
    </div>`;
  }).join("");
}

const contactMarks = {
  telegram: '<path fill="currentColor" d="M20.7 3.6 2.5 10.7c-1.25.5-1.24 1.2-.22 1.51l4.66 1.45 10.8-6.81c.51-.31.97-.14.58.2l-8.75 7.9-.32 4.81c.47 0 .67-.21.93-.47l2.23-2.17 4.63 3.43c.85.47 1.47.23 1.69-.8l3.03-14.31c.31-1.25-.47-1.81-1.06-1.84Z"/>',
  github: '<path fill="currentColor" d="M12 .75a11.25 11.25 0 0 0-3.56 21.92c.56.1.77-.24.77-.54l-.01-2.1c-3.13.68-3.8-1.33-3.8-1.33-.5-1.3-1.24-1.64-1.24-1.64-1.02-.7.08-.69.08-.69 1.13.08 1.72 1.15 1.72 1.15 1 1.72 2.64 1.22 3.28.93.1-.73.4-1.22.72-1.5-2.5-.29-5.13-1.25-5.13-5.57 0-1.23.44-2.24 1.15-3.03-.12-.28-.5-1.43.11-2.98 0 0 .95-.3 3.1 1.16a10.8 10.8 0 0 1 5.62 0c2.15-1.46 3.09-1.16 3.09-1.16.62 1.55.23 2.7.11 2.98.72.79 1.16 1.8 1.16 3.03 0 4.33-2.64 5.28-5.15 5.56.4.35.76 1.03.76 2.08l-.01 3.11c0 .3.2.65.77.54A11.25 11.25 0 0 0 12 .75Z"/>',
};

function populateContacts() {
  document.querySelector("[data-contacts]").innerHTML = profile.contacts.map(({icon, label, value, url}) => {
    const mark = contactMarks[icon];
    const badge = `<span class="contact-icon" data-brand="${escape(icon)}" aria-hidden="true">${mark ? `<svg viewBox="0 0 24 24">${mark}</svg>` : ""}</span>`;
    const name = `<strong>${escape(label)}</strong>`;
    const note = value ? `<small>${escape(value)}</small>` : "";
    const content = `${badge}<span class="contact-copy">${name}${note}</span>`;
    return external(url, content, "contact-card") || `<article class="contact-card">${badge}<span class="contact-copy">${name}${note || "<small>Контакт не указан</small>"}</span></article>`;
  }).join("");
}

function showDialog(kind, index, trigger) {
  const previous = dialog.open && kind === detail?.kind + "-list" ? detail : null;
  const origin = kind === "document" && trigger?.classList.contains("doc-card")
    ? trigger.getBoundingClientRect() : undefined;
  if (!dialog.open) {
    opener = trigger;
    listBehind = undefined;
  }
  if (detail?.kind.endsWith("-list") && dialog.open && !kind.endsWith("-list")) listBehind = detail.kind;
  if (kind.endsWith("-list")) listBehind = undefined;
  detail = {kind,index};
  dialog.dataset.kind = kind;
  const nav = dialog.querySelector(".document-nav");
  nav.hidden = kind !== "document" || records.length < 2;
  if (!nav.hidden) nav.querySelector("span").textContent = (index + 1) + " / " + records.length;
  const back = dialog.querySelector(".detail-back");
  back.hidden = !listBehind && kind !== "team" && kind !== "document";
  back.textContent = listBehind ? "← К списку" : kind === "document" ? "Все документы" : "Все команды";
  switch (kind) {
    case "document-list": {
      detailBody.innerHTML = `<h2 id="detail-title">Все документы</h2>
        <div class="list-grid">${records.map((item, i) => `<button class="list-item" type="button" aria-label="${escape(item.title)} · ${escape(item.year)}" data-document="${i}">
          ${documentPreview(item)}
          <small>${escape(item.type)} · <span>${escape(item.year)}</span></small>
          <strong>${escape(item.title)}</strong>${arrow}
        </button>`).join("")}</div>`;
      break;
    }
    case "document": {
      const item = records[index];
      const multiple = item.pages.length > 2;
      const spread = item.pages.length === 2;
      const captions = [item.type,item.issuer,item.year].filter(Boolean);
      const ratio = documentWall.style.getPropertyValue("--doc-aspect-" + index) || 1;
      detailBody.innerHTML = `<figure class="floating-document" style="--page-ratio:${ratio}">
        <div class="document-flow" ${multiple ? 'data-multiple tabindex="0" role="group" aria-label="Страницы документа. Листайте свайпом или стрелками влево и вправо."' : spread ? "data-spread" : ""}>
          <div class="document-sheets">${item.pages.map((url, page) =>
            `<div class="document-sheet"><img src="${imageURL(url)}" alt="${escape(item.title)}${multiple ? " — страница " + (page + 1) : ""}" draggable="false"></div>`
          ).join("")}</div>
        </div>
        <figcaption class="document-caption">
          <h2 id="detail-title">${escape(item.title)}</h2>
          ${captions.length ? "<small>" + captions.map(escape).join(" · ") + "</small>" : ""}
          ${item.description ? "<p>" + escape(item.description) + "</p>" : ""}
        </figcaption>
      </figure>`;
      break;
    }
    case "project-list": {
      detailBody.innerHTML = `<h2 id="detail-title">Все проекты</h2>
        <ul class="project-list archive">${profile.projects.map((p,i) => projectCard(p,i)).join("")}</ul>`;
      break;
    }
    case "skill-list": {
      detailBody.innerHTML = `<h2 id="detail-title">Навыки</h2>
        <p class="verified">Подтверждены на hh.ru · ${profile.verifiedSkills.map(escape).join(" и ")}</p>
        <div class="dialog-skills">
        ${profile.skills.map((group,i) => "<div><h3>" + escape(group.title) + "</h3><p>" + group.items.map(skill => tag(skill,i)).join("") + "</p></div>").join("")}
      </div>`;
      break;
    }
    case "team-list": {
      detailBody.innerHTML = `<h2 id="detail-title">Все места работы</h2>
        <div class="team-list">${profile.experience.map((team, i) => `
          <button class="team-list-item" type="button" data-team="${i}">
            <span class="row-logo" aria-hidden="true">${logo(team)}</span>
            <span class="team-period">${escape(team.period)}</span>
            <strong>${escape(team.name)}</strong>
            <span class="team-position">${escape(team.role || team.description)}</span>
            ${arrow}
          </button>`).join("")}</div>
        ${profile.experience.length ? "" : "<p>В списке пока нет команд.</p>"}`;
      break;
    }
    case "team": {
      const team = profile.experience[index];
      const links = (team.links || []).map(link => external(link.url, escape(link.label), "pill")).join("");
      const [width, height] = team.photoSize || [];
      const sized = Number.isInteger(width) && width > 0 && Number.isInteger(height) && height > 0;
      const dimensions = sized ? ` width="${width}" height="${height}"` : "";
      const ratio = sized ? ` style="--photo-ratio:${width / height}"` : "";
      const photoSource = team.photoSource && external(team.photoSource, "Источник фото", "photo-source");
      detailBody.innerHTML = `<article class="team-detail${team.photo ? " has-photo" : ""}">
        <header class="team-heading">
          ${team.period ? `<p class="team-period">${escape(team.period)}</p>` : ""}
          ${team.role && !team.positions?.length ? `<p class="team-role">${escape(team.role)}</p>` : ""}
          <h2 id="detail-title">${escape(team.name)}</h2>
        </header>
        ${team.photo ? `<figure class="team-photo"${ratio}>
          <img src="${imageURL(team.photo)}"${dimensions} alt="${escape(team.photoAlt || team.name)}" draggable="false">
          ${photoSource ? `<figcaption>${photoSource}</figcaption>` : ""}
        </figure>` : ""}
        <div class="team-work">
          ${team.tags?.length ? stack(team.tags) : ""}
          ${team.description ? `<p>${escape(team.description)}</p>` : ""}
          ${(team.positions || []).map(position =>
            `<section><h3>${escape(position.role)}</h3><p>${escape(position.description)}</p></section>`
          ).join("")}
          ${team.work?.length ? `<section class="work-bullets"><ul>${team.work.map(item => `<li>${escape(item)}</li>`).join("")}</ul></section>` : ""}
          ${team.projects?.length ? `<section><h3>Кружки</h3><ul class="team-projects">${team.projects.map(project =>
            `<li>${external(project.url, escape(project.name), "team-project-link") || `<strong>${escape(project.name)}</strong>`}
            ${project.description ? `<p>${escape(project.description)}</p>` : ""}</li>`
          ).join("")}</ul></section>` : ""}
          ${links ? `<div class="team-links">${links}</div>` : ""}
        </div>
      </article>`;
      break;
    }
  }
  if (!dialog.open) dialog.showModal();
  dialog.scrollTop = 0;
  if (origin && !reducedMotion.matches) {
    const stage = dialog.querySelector(".document-sheet");
    const target = stage.getBoundingClientRect();
    const dx = (origin.left + origin.width / 2 - target.left - target.width / 2) * .085;
    const dy = (origin.top + origin.height / 2 - target.top - target.height / 2) * .085;
    stage.animate([
      {transform:`translate(${dx}px,${dy}px) scale(.84)`,opacity:.53},
      {transform:"none",opacity:1},
    ], {duration:375,easing:"cubic-bezier(.2,.73,.25,1)"});
  }
  dialog.querySelector("#detail-title").setAttribute("tabindex", "-1");
  const previousRow = previous && detailBody.querySelector(`[data-${previous.kind}="${previous.index}"]`);
  if (previousRow) previousRow.focus();
  else dialog.querySelector("#detail-title").focus({preventScroll:true});
}

function stepDocument(step) {
  const focus = document.activeElement;
  showDialog("document", (detail.index + step + records.length) % records.length);
  if (focus?.matches("[data-step]")) focus.focus({preventScroll:true});
}

function dismissDetail() {
  if (listBehind) showDialog(listBehind);
  else dialog.close();
}

dialog.addEventListener("pointermove", event => {
  if (detail?.kind !== "document" || reducedMotion.matches || event.pointerType === "touch") return;
  const sheet = event.target.closest(".document-sheet");
  if (!sheet) return;
  const box = sheet.getBoundingClientRect();
  const x = Math.min(1, Math.max(-1, (event.clientX - box.left) / box.width * 2 - 1));
  const y = Math.min(1, Math.max(-1, (event.clientY - box.top) / box.height * 2 - 1));
  sheet.style.setProperty("--pitch", (-y * 8) + "deg");
  sheet.style.setProperty("--yaw", (x * 10) + "deg");
  sheet.style.setProperty("--roll", (x * .7) + "deg");
});
dialog.addEventListener("pointerout", event => {
  const sheet = event.target.closest(".document-sheet");
  if (!sheet || sheet.contains(event.relatedTarget)) return;
  ["--pitch","--yaw","--roll"].forEach(property => sheet.style.removeProperty(property));
});
dialog.addEventListener("keydown", event => {
  if (event.key === "Escape" && listBehind) {
    event.preventDefault();
    if (!event.repeat) dismissDetail();
    return;
  }
  if (detail?.kind !== "document" || !["ArrowLeft","ArrowRight"].includes(event.key)) return;
  const flow = dialog.querySelector(".document-flow[data-multiple]");
  event.preventDefault();
  const step = event.key === "ArrowLeft" ? -1 : 1;
  if (!flow || flow.scrollWidth <= flow.clientWidth) {
    stepDocument(step);
    return;
  }
  const sheet = flow.querySelector(".document-sheet");
  const gap = parseFloat(getComputedStyle(sheet.parentElement).columnGap) || 0;
  flow.scrollBy({left:(sheet.offsetWidth + gap) * step,behavior:reducedMotion.matches ? "auto" : "smooth"});
});
dialog.addEventListener("click", event => {
  const step = event.target.closest("[data-step]");
  if (step && detail?.kind === "document") stepDocument(Number(step.dataset.step));
  else if (event.target.closest(".detail-close")) dialog.close();
  else if (detail?.kind === "document" && !event.target.closest(".document-sheet,.document-caption,.detail-bar")) dismissDetail();
  else if (event.target === dialog) dialog.close();
});
dialog.addEventListener("cancel", event => {
  if (!listBehind) return;
  event.preventDefault();
  dismissDetail();
});
dialog.addEventListener("close", () => {
  detail = undefined;
  (opener?.tabIndex === -1 ? scenes[sceneIndex] : opener)?.focus({preventScroll:true});
});

document.addEventListener("click", event => {
  const link = event.target.closest('a[href^="#"]');
  if (link) {
    const index = scenes.findIndex(scene => "#" + scene.id === link.getAttribute("href"));
    if (index !== -1) {
      event.preventDefault();
      showScene(index, {historyMode:"pushState",focus:true});
    }
  }
  const button = event.target.closest("button");
  if (!button || button.disabled) return;
  if (button.dataset.document !== undefined) showDialog("document", Number(button.dataset.document), button);
  if (button.dataset.team !== undefined) showDialog("team", Number(button.dataset.team), button);
  switch (button.dataset.action) {
    case "document-list":
    case "skill-list":
    case "project-list":
    case "team-list": showDialog(button.dataset.action, null, button); break;
    case "detail-back":
      if (listBehind) showDialog(listBehind);
      else if (detail?.kind === "team") showDialog("team-list");
      else if (detail?.kind === "document") showDialog("document-list");
      break;
  }
});

populateIdentity();
populateDocumentCovers();
populateSkills();
populateProjects();
populateTeams();
populateContacts();
setRole(0, false);
document.body.classList.add("ready");
showScene(positionForHash(), {instant:true});
fitIntro();
fitSkillPhrase();
fitTileTags();
document.fonts.ready.then(() => {
  fitIntro();
  fitSkillPhrase();
  fitTileTags();
});
new ResizeObserver(() => {
  fitIntro();
  fitSkillPhrase();
  fitTileTags();
  track.scrollTo({top:scenes[sceneIndex].offsetTop, behavior:"auto"});
}).observe(track);
