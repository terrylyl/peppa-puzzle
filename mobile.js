const phoneQuery = matchMedia("(max-width: 599px), (orientation: landscape) and (max-height: 560px)");
const shell = document.querySelector(".board-shell");
const menu = byId("toolsPanel");
const photos = byId("photoPanel");
const peek = byId("peekBtn");
const pager = byId("pageBtn");
const destinations = [
  [previewTrigger, shell],
  [document.querySelector(".settings"), byId("choices")],
  [document.querySelector(".options"), byId("choices")],
  ...[soundBtn, byId("mapBtn"), shuffleBtn, openLevelsBtn, nextBtn].map(button => [button, byId("menuActions")]),
  [manageImages.closest("section"), byId("parentContent")],
  [levelsPanel, photos.querySelector(".dialog-inner")]
].map(([node, parent]) => {
  const original = document.createComment("desktop");
  node.before(original);
  return { node, parent, original };
});

function setPhoneLayout() {
  const active = phoneQuery.matches;
  menu.close();
  photos.close();
  document.body.classList.toggle("phone", active);
  for (const { node, parent, original } of destinations) {
    if (active) parent.append(node);
    else original.after(node);
  }
  setFocusMode(document.body.classList.contains("focus"));
  if (!active) {
    document.body.classList.remove("tall-photo");
    pager.hidden = true;
    for (const piece of tray.children) piece.hidden = false;
  }
  requestAnimationFrame(() => fitPhone());
}

// Fit the board first, then try tray grids that keep every touch target large.
function fitPhone(reveal) {
  if (!phoneQuery.matches || !order.length) return;
  const ratio = Number(document.documentElement.style.getPropertyValue("--puzzle-ratio-num")) || 16 / 9;
  const wide = matchMedia("(orientation: landscape)").matches;
  document.body.classList.toggle("tall-photo", ratio < 1);
  const width = shell.clientWidth - 12;
  const height = shell.clientHeight - 12;
  if (width <= 0 || height <= 0) return;
  const split = !tray.hidden;
  let boardW = Math.min(width, height * ratio);
  let boardH = boardW / ratio;
  const spare = height - boardH - 26;
  shell.classList.toggle("with-preview", !placing && !wide && spare > 98 && !document.body.classList.contains("focus"));
  shell.style.setProperty("--preview-height", Math.min(154, spare) + "px");
  let layout;
  if (split) {
    for (const count of [TOTAL, Math.ceil(TOTAL / 2), 4]) {
      for (let cols = 1; cols <= Math.min(count, 8); cols++) {
        const rows = Math.ceil(count / cols);
        const pagerHeight = count < TOTAL ? 48 : 0;
        const gap = 6;
        const minSide = Math.min(44 * SIZE, boardW, boardH);
        // Try progressively smaller boards to avoid wasting tray space on narrow photos.
        for (let h = boardH; h >= minSide && h * ratio >= minSide; h -= 3) {
          const w = h * ratio;
          const tw = wide ? width - w - 12 : width;
          const th = (wide ? height : height - h - 12) - pagerHeight;
          const cw = (tw - (cols - 1) * gap) / cols;
          const ch = (th - (rows - 1) * gap) / rows;
          if (Math.min(cw, ch) < 44) continue;
          const pieceSide = Math.min(cw, ch * ratio) / Math.max(1, ratio);
          const quality = Math.min(w, h) / SIZE + Math.min(pieceSide, 76) - (cols * rows - count) * 1.5;
          if (!layout || quality > layout.quality) layout = { count, cols, rows, w, h, tw, th, cw, ch, quality };
        }
      }
      if (layout) break;
    }
    if (!layout) {
      // Narrow windows and unusually long imported photos.
      boardW = Math.min(wide ? width * 0.52 : width, (wide ? height : height * 0.48) * ratio);
      boardH = boardW / ratio;
      const tw = wide ? width - boardW - 12 : width;
      const th = (wide ? height : height - boardH - 12) - (TOTAL > 4 ? 48 : 0);
      layout = { count: 4, cols: 2, rows: 2, w: boardW, h: boardH, tw, th, cw: (tw - 6) / 2, ch: (th - 6) / 2 };
    }
    const { count, cols, rows, w, h, tw, th, cw, ch } = layout;
    boardW = w;
    boardH = h;
    const pieceW = Math.min(cw, ch * ratio, 150);
    tray.style.setProperty("--cols", cols);
    tray.style.setProperty("--rows", rows);
    tray.style.setProperty("--piece-w", pieceW + "px");
    tray.style.setProperty("--piece-h", pieceW / ratio + "px");
    tray.style.setProperty("--tray-w", tw + "px");
    tray.style.setProperty("--tray-h", th + "px");
    tray.style.setProperty("--label", Math.max(12, Math.min(19, pieceW / 3, pieceW / ratio / 3)) + "px");
    const pages = Math.ceil(TOTAL / count);
    const index = order.indexOf(reveal ?? selectedTile);
    let page = index >= 0 ? Math.floor(index / count) : Math.min(Number(tray.dataset.page), pages - 1);
    const firstFree = order.findIndex(n => !placed.has(n));
    if (order.slice(page * count, (page + 1) * count).every(n => placed.has(n))) page = Math.floor(firstFree / count);
    tray.dataset.page = page;
    tray.dataset.pages = pages;
    tray.dataset.count = count;
    Array.from(tray.children).forEach((piece, i) => { piece.hidden = Math.floor(i / count) !== page; });
    pager.textContent = "换一组  " + (page + 1) + "/" + pages;
    pager.hidden = pages === 1;
    tray.classList.toggle("paged", pages > 1);
    shell.style.setProperty("--page-width", tw + "px");
  } else {
    pager.hidden = true;
  }
  shell.classList.toggle("split", split);
  shell.style.setProperty("--board-w", boardW + "px");
  shell.style.setProperty("--board-h", boardH + "px");
  shell.style.setProperty("--label", Math.max(12, Math.min(22, Math.min(boardW, boardH) / SIZE / 3)) + "px");
  syncBoardSize();
}

pager.onclick = () => {
  selectedTile = null;
  clearHint();
  const pages = Number(tray.dataset.pages);
  const count = Number(tray.dataset.count);
  let page = Number(tray.dataset.page);
  for (let i = 0; i < pages; i++) {
    page = (page + 1) % pages;
    if (order.slice(page * count, (page + 1) * count).some(n => !placed.has(n))) break;
  }
  tray.dataset.page = page;
  updatePlayControls();
};
function openMenu() {
  if (pointerSession || trayDrag) return;
  byId("parentTools").open = false;
  manageImages.open = true;
  menu.showModal();
  menu.scrollTop = 0;
}
byId("menuBtn").onclick = openMenu;
byId("gameMode").onclick = openMenu;
byId("resumeBtn").onclick = () => menu.close();
menu.querySelector(".dialog-close").onclick = () => menu.close();
photos.querySelector(".dialog-close").onclick = () => photos.close();
nextBtn.addEventListener("click", () => menu.close());
menu.addEventListener("close", () => { manageImages.open = false; });

let peekPointer = null;
function stopPeek() {
  peekPointer = null;
  document.body.classList.remove("peeking");
}
peek.oncontextmenu = event => event.preventDefault();
peek.onpointerdown = event => {
  if (event.button !== 0 || pointerSession || trayDrag) return;
  peekPointer = event.pointerId;
  peek.setPointerCapture(event.pointerId);
  document.body.classList.add("peeking");
};
peek.onlostpointercapture = peek.onpointerup = peek.onpointercancel = event => {
  if (event.pointerId === peekPointer) stopPeek();
};
peek.onkeydown = event => {
  if (event.key === " " || event.key === "Enter") {
    event.preventDefault();
    document.body.classList.add("peeking");
  }
};
peek.onkeyup = peek.onblur = stopPeek;
window.addEventListener("blur", stopPeek);
document.addEventListener("visibilitychange", stopPeek);
phoneQuery.addEventListener("change", setPhoneLayout);
new ResizeObserver(() => fitPhone()).observe(shell);
setPhoneLayout();
