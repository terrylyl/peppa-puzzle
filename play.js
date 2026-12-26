const byId = id => document.getElementById(id);
const tray = byId("tray");
const numbersOption = byId("numbers");
const ghostOption = byId("ghost");
const reward = byId("reward");
const journey = byId("journey");
let placing = false;
let campaign = false;
let backgrounds = {};
let placed = new Set();
let usedHint = false;
let hintStage = 0;
let undoStack = [];
let trayDrag = null;

function score() {
  return usedHint ? 1 : moves <= TOTAL ? 3 : 2;
}

function clearHint() {
  hintStage = 0;
  helpBtn.textContent = "提示";
  document.querySelectorAll(".hint-piece, .hint-home").forEach(el => el.classList.remove("hint-piece", "hint-home"));
}

function resetRound() {
  cancelTrayDrag();
  clearHint();
  tray.replaceChildren();
  tray.dataset.page = "0";
  undoStack = [];
  if (reward.open) reward.close();
  ghostOption.checked = backgrounds[SIZE] ?? (SIZE === 2);
  byId("swapMode").setAttribute("aria-pressed", String(!placing));
  byId("placeMode").setAttribute("aria-pressed", String(placing));
  byId("lockLabel").hidden = placing;
  board.classList.toggle("placing", placing);
  board.setAttribute("aria-label", placing ? "先选拼块，再选空格" : "点两块交换或拖动换位");
  updateOptions();
}

function updateOptions() {
  document.body.classList.toggle("no-numbers", !numbersOption.checked);
  board.classList.toggle("ghost", ghostOption.checked);
}

function rememberMove() {
  clearHint();
  undoStack.push({ order: order.slice(), moves, placed: new Set(placed) });
  byId("undoBtn").disabled = false;
}

function undo() {
  if (pointerSession || trayDrag || !undoStack.length) return;
  clearHint();
  pendingFeedback = null;
  selectedTile = null;
  const previous = undoStack.pop();
  order = previous.order;
  placed = previous.placed;
  moves = previous.moves;
  order.forEach((tile, slot) => { tileSlots[tile] = placing ? tile : slot; });
  completionAnnounced = countCorrect() === TOTAL;
  updateTilePositions(true);
  saveProgress();
  updateStats();
  praiseEl.textContent = "已经回到上一步。";
}

function helpOneTile() {
  if (pointerSession || trayDrag || countCorrect() === TOTAL) return;
  flushPendingFeedback();
  const home = placing ? order.find(n => !placed.has(n)) : order.findIndex((tile, i) => tile !== i);
  usedHint = true;
  saveProgress();
  if (hintStage === 0) {
    const piece = placing ? tray.querySelector('[data-piece="' + home + '"]') : tileElements[home];
    piece.classList.add("hint-piece");
    if (placing && document.body.classList.contains("phone")) fitPhone(home);
    else piece.scrollIntoView({ block: "nearest" });
    praiseEl.textContent = "看看发光的这一块，它应该放在哪里？";
    helpBtn.textContent = "看位置";
    hintStage = 1;
  } else if (hintStage === 1) {
    slotGuides[home].classList.add("hint-home");
    praiseEl.textContent = "把它放到金色框里吧！";
    helpBtn.textContent = "帮我放";
    hintStage = 2;
  } else if (placing) {
    placePiece(home, home, true);
  } else {
    swapTiles(home, tileSlots[home], true);
  }
}

function updatePlayControls() {
  byId("undoBtn").disabled = !undoStack.length;
  tray.hidden = !placing || placed.size === TOTAL;
  byId("gameMode").textContent = (placing ? "拖放 " : "交换 ") + SIZE + "×" + SIZE;
  requestAnimationFrame(() => fitPhone());
  if (!placing) return;
  if (!tray.children.length) {
    tray.style.setProperty("--size", SIZE);
    tray.dataset.size = SIZE;
    order.forEach(n => {
      const piece = document.createElement("button");
      piece.className = "piece";
      piece.dataset.piece = n;
      piece.dataset.number = n + 1;
      piece.setAttribute("aria-label", "拼块 " + (n + 1));
      piece.style.backgroundPosition = tileElements[n].style.backgroundPosition;
      piece.addEventListener("pointerdown", event => startTrayDrag(event, n));
      piece.addEventListener("click", event => {
        if (event.detail === 0) selectPiece(n);
      });
      tray.appendChild(piece);
    });
    slotGuides.forEach((guide, slot) => {
      guide.removeAttribute("aria-hidden");
      guide.setAttribute("role", "button");
      guide.setAttribute("aria-label", "第 " + (slot + 1) + " 格");
      guide.onclick = () => placePiece(selectedTile, slot);
      guide.onkeydown = event => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          placePiece(selectedTile, slot);
        }
      };
    });
  }
  order.forEach((n, i) => {
    tray.children[i].classList.toggle("taken", placed.has(n));
    tray.children[i].disabled = placed.has(n);
    tray.children[i].setAttribute("aria-pressed", String(selectedTile === n));
    tileElements[n].hidden = !placed.has(n);
    tileElements[n].tabIndex = -1;
    tileElements[n].setAttribute("aria-label", "拼块 " + (n + 1) + " 已就位");
    tileElements[n].classList.toggle("correct", placed.has(n));
    slotGuides[n].tabIndex = placed.has(n) ? -1 : 0;
    slotGuides[n].setAttribute("aria-disabled", String(placed.has(n)));
  });
}

function selectPiece(n) {
  selectedTile = selectedTile === n ? null : n;
  praiseEl.textContent = selectedTile === null ? "再选一块吧。" : "点一下它应该去的格子。";
  updatePlayControls();
}

function placePiece(n, slot, assisted = false) {
  if (!placing || n === null || placed.has(n) || slot === null || trayDrag) return;
  if (n !== slot) {
    if (!isReducedMotion()) tray.children[order.indexOf(n)].animate?.([{ translate: "0 -6px" }, { translate: "0 0" }], 180);
    moves++;
    praiseEl.textContent = "再看看拼块的边缘，试试别的格子。";
    movesEl.textContent = String(moves);
    saveProgress();
    return;
  }
  rememberMove();
  if (!assisted) moves++;
  placed.add(n);
  selectedTile = null;
  saveProgress();
  finishMoveFeedback(placed.size - 1, assisted, [n]);
}

function startTrayDrag(event, n) {
  if (trayDrag || event.button !== 0) return;
  const piece = event.currentTarget;
  piece.setPointerCapture(event.pointerId);
  trayDrag = { n, piece, id: event.pointerId, x: event.clientX, y: event.clientY };
}

function dropSlot(point, n) {
  const home = tileOffset(n);
  const dx = (point.x - home.x) * SIZE / boardSize.width - 0.5;
  const dy = (point.y - home.y) * SIZE / boardSize.height - 0.5;
  if (Math.abs(dx) <= 0.63 && Math.abs(dy) <= 0.63) return n;
  return slotAtPoint(point.x, point.y);
}

function cancelTrayDrag() {
  if (!trayDrag) return;
  trayDrag.copy?.remove();
  trayDrag.piece.classList.remove("lifted");
  trayDrag = null;
  updateSlotGuides();
}

window.addEventListener("pointermove", event => {
  const drag = trayDrag;
  if (!drag || event.pointerId !== drag.id) return;
  if (!drag.copy) {
    if (Math.hypot(event.clientX - drag.x, event.clientY - drag.y) < 6) return;
    drag.copy = drag.piece.cloneNode(false);
    drag.copy.classList.add("carried");
    drag.copy.setAttribute("aria-hidden", "true");
    drag.copy.style.setProperty("--size", SIZE);
    drag.copy.style.setProperty("--lift", event.pointerType === "touch" ? "-24px" : "0px");
    drag.copy.style.width = boardSize.width / SIZE + "px";
    drag.copy.style.height = boardSize.height / SIZE + "px";
    document.body.appendChild(drag.copy);
    drag.piece.classList.add("lifted");
  }
  drag.copy.style.left = event.clientX + "px";
  drag.copy.style.top = event.clientY + "px";
  const point = boardPoint(event);
  updateSlotGuides(dropSlot(point, drag.n));
});

window.addEventListener("pointerup", event => {
  const drag = trayDrag;
  if (!drag || event.pointerId !== drag.id) return;
  cancelTrayDrag();
  if (!drag.copy) return selectPiece(drag.n);
  const point = boardPoint(event);
  placePiece(drag.n, dropSlot(point, drag.n));
});
window.addEventListener("pointercancel", event => {
  if (trayDrag?.id === event.pointerId) cancelTrayDrag();
});
window.addEventListener("blur", cancelTrayDrag);

function stars(value) {
  return "★".repeat(value) + "☆".repeat(3 - value);
}

function showReward() {
  const earned = score();
  byId("rating").textContent = stars(earned);
  byId("rating").setAttribute("aria-label", earned + " 星");
  byId("finishedImage").src = currentImage();
  byId("result").textContent = (usedHint ? "和小帮手一起完成" : "独立完成") + " · " + moves + " 步 · 最佳 " + progress[progressKey()].stars + " 星";
  byId("advance").textContent = campaign && currentLevel === baseLevels.length - 1 ? "看地图" : "下一关";
  reward.showModal();
  reward.scrollTop = 0;
}

function showMap() {
  const records = baseLevels.map(level => progress[progressKey(level)]);
  const total = records.reduce((sum, item) => sum + (item?.stars || 0), 0);
  byId("mapTitle").textContent = total === 27 ? "满星通关！" : records.every(item => item?.done) ? "九关全通！" : "闯关地图";
  byId("routeInfo").textContent = (placing ? "拖放" : "交换") + " · " + SIZE + "×" + SIZE + " · 已收集 " + total + " / 27 星";
  const route = byId("route");
  route.replaceChildren();
  let unlocked = true;
  records.forEach((record, i) => {
    const button = document.createElement("button");
    button.disabled = !unlocked;
    button.className = record?.done ? "cleared" : unlocked ? "frontier" : "";
    const badge = document.createElement("span");
    badge.textContent = unlocked ? "去挑战" : "待解锁";
    if (record?.done) badge.textContent = record.stars ? stars(record.stars) : "已完成";
    button.append("第 " + (i + 1) + " 关", badge);
    button.onclick = () => {
      journey.close();
      campaign = true;
      const solved = placing ? record?.placed?.length === TOTAL : record?.order?.every((n, slot) => n === slot);
      startLevel(i, Boolean(solved));
      window.scrollTo(0, 0);
    };
    route.appendChild(button);
    unlocked = unlocked && Boolean(record?.done);
  });
  const all = Object.values(progress).filter(item => item?.done);
  const achievements = [
    ["初次过关", all.length >= 1],
    ["完成五关", records.filter(item => item?.done).length >= 5],
    ["独立完成", all.some(item => item.stars >= 2)],
    ["拿到三星", all.some(item => item.stars === 3)],
    ["九关全通", records.every(item => item?.done)],
    ["集齐 27 星", total === 27]
  ];
  byId("trophies").replaceChildren(...achievements.map(([name, earned]) => {
    const badge = document.createElement("span");
    badge.textContent = (earned ? "✓ " : "○ ") + name;
    badge.classList.toggle("earned", earned);
    return badge;
  }));
  journey.showModal();
  journey.scrollTop = 0;
}

function switchMode(next) {
  if (next === placing) return;
  placing = next;
  campaign = false;
  setDifficulty(SIZE);
  startLevel(currentLevel);
  praiseEl.textContent = placing ? "已切换到拖放，选一块放进空格吧。" : "已切换到交换，点两块就能换位。";
}

byId("swapMode").onclick = () => switchMode(false);
byId("placeMode").onclick = () => switchMode(true);
byId("undoBtn").onclick = undo;
byId("mapBtn").onclick = () => { byId("toolsPanel").close(); showMap(); };
numbersOption.onchange = () => { updateOptions(); saveProgress(); };
ghostOption.onchange = () => {
  backgrounds[SIZE] = ghostOption.checked;
  updateOptions();
  saveProgress();
};
for (const dialog of [journey, reward]) {
  dialog.querySelector(".dialog-close").onclick = () => dialog.close();
}
byId("retry").onclick = () => { reward.close(); startLevel(currentLevel, true); };
byId("advance").onclick = () => { reward.close(); nextLevel(); };
byId("collection").onclick = () => { reward.close(); showMap(); };
byId("freePlay").onclick = () => {
  journey.close();
  campaign = false;
  saveProgress();
  updateStats();
  openLevelsBtn.click();
};
