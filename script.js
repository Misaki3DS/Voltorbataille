const BOARD_SIZE = 5;
const ROUND_CONFIGS = [
  {
    id: 1,
    label: "الجولة 1",
    counts: { voltorb: 6, two: 6, three: 2 },
  },
  {
    id: 2,
    label: "الجولة 2",
    counts: { voltorb: 8, two: 7, three: 3 },
  },
];

const STATE = {
  round: 1,
  board: [],
  revealed: [],
  marks: [],
  remainingMultipliers: 0,
  playing: false,
  roundCompleted: false,
};

const elements = {
  page: document.querySelector(".page"),
  board: document.getElementById("board"),
  message: document.getElementById("message"),
  roundLabel: document.getElementById("roundLabel"),
  startButton: document.getElementById("startButton"),
  restartButton: document.getElementById("restartButton"),
  secretBubble: document.getElementById("secretBubble"),
  secretText: document.getElementById("secretText"),
};

const clueCells = {
  rows: [],
  cols: [],
};

const SECRET_SEED = [53, 57, 59, 40, 62, 51, 52, 51, 23];

const AUDIO = {
  theme1: new Audio("assets/audio/GC.mp3"),
  theme2: new Audio("assets/audio/IC.mp3"),
  explosion: new Audio("assets/audio/voltorb.mp3"),
};

AUDIO.theme1.loop = true;
AUDIO.theme2.loop = true;
AUDIO.theme1.volume = 0.5;
AUDIO.theme2.volume = 0.5;
AUDIO.explosion.volume = 0.8;

function decodeSecret() {
  const decoded = SECRET_SEED.map((value) => String.fromCharCode(value ^ 90))
    .join("")
    .split("")
    .reverse()
    .join("");
  return decoded;
}

function setupBoard() {
  elements.board.innerHTML = "";
  clueCells.rows = [];
  clueCells.cols = [];

  for (let row = 0; row < BOARD_SIZE; row += 1) {
    for (let col = 0; col < BOARD_SIZE; col += 1) {
      const cell = document.createElement("button");
      cell.className = "cell";
      cell.dataset.index = row * BOARD_SIZE + col;
      cell.setAttribute("aria-label", "خانة مازال ما تكشفتش");
      cell.addEventListener("click", handleCellClick);
      cell.addEventListener("contextmenu", handleCellMark);
      elements.board.appendChild(cell);
    }

    const clue = document.createElement("div");
    clue.className = "clue";
    clue.innerHTML = '<div class="sum">0</div><div class="voltorb">0</div>';
    elements.board.appendChild(clue);
    clueCells.rows.push(clue);
  }

  for (let col = 0; col < BOARD_SIZE; col += 1) {
    const clue = document.createElement("div");
    clue.className = "clue";
    clue.innerHTML = '<div class="sum">0</div><div class="voltorb">0</div>';
    elements.board.appendChild(clue);
    clueCells.cols.push(clue);
  }

  const corner = document.createElement("div");
  corner.className = "corner";
  elements.board.appendChild(corner);
}

function generateBoard(config) {
  const totalCells = BOARD_SIZE * BOARD_SIZE;
  const { voltorb, two, three } = config.counts;
  const one = totalCells - voltorb - two - three;
  const values = [];

  values.push(...Array(voltorb).fill(0));
  values.push(...Array(one).fill(1));
  values.push(...Array(two).fill(2));
  values.push(...Array(three).fill(3));

  for (let i = values.length - 1; i > 0; i -= 1) {
    const swapIndex = Math.floor(Math.random() * (i + 1));
    [values[i], values[swapIndex]] = [values[swapIndex], values[i]];
  }

  STATE.board = values;
  STATE.revealed = Array(totalCells).fill(false);
  STATE.marks = Array(totalCells).fill(false);
  STATE.remainingMultipliers = values.filter((value) => value > 1).length;
}

function updateClues() {
  for (let row = 0; row < BOARD_SIZE; row += 1) {
    let sum = 0;
    let bombs = 0;
    for (let col = 0; col < BOARD_SIZE; col += 1) {
      const value = STATE.board[row * BOARD_SIZE + col];
      sum += value;
      if (value === 0) {
        bombs += 1;
      }
    }
    const clue = clueCells.rows[row];
    clue.querySelector(".sum").textContent = sum;
    clue.querySelector(".voltorb").textContent = bombs;
  }

  for (let col = 0; col < BOARD_SIZE; col += 1) {
    let sum = 0;
    let bombs = 0;
    for (let row = 0; row < BOARD_SIZE; row += 1) {
      const value = STATE.board[row * BOARD_SIZE + col];
      sum += value;
      if (value === 0) {
        bombs += 1;
      }
    }
    const clue = clueCells.cols[col];
    clue.querySelector(".sum").textContent = sum;
    clue.querySelector(".voltorb").textContent = bombs;
  }
}

function resetCells() {
  const cells = elements.board.querySelectorAll(".cell");
  cells.forEach((cell) => {
    cell.classList.remove("revealed", "voltorb", "marked");
    cell.innerHTML = "";
    cell.disabled = false;
  });
}

function setMessage(text) {
  elements.message.textContent = text;
}

function showSecret() {
  elements.secretText.textContent = decodeSecret();
  elements.secretBubble.classList.add("visible");
}

function hideSecret() {
  elements.secretBubble.classList.remove("visible");
  elements.secretText.textContent = "";
}

function handleCellClick(event) {
  if (!STATE.playing) {
    return;
  }
  const index = Number(event.currentTarget.dataset.index);
  if (STATE.revealed[index] || STATE.marks[index]) {
    return;
  }

  revealCell(index, event.currentTarget);
}

function handleCellMark(event) {
  event.preventDefault();
  if (!STATE.playing) {
    return;
  }
  const index = Number(event.currentTarget.dataset.index);
  if (STATE.revealed[index]) {
    return;
  }
  STATE.marks[index] = !STATE.marks[index];
  event.currentTarget.classList.toggle("marked", STATE.marks[index]);
}

function revealCell(index, cell) {
  STATE.revealed[index] = true;
  cell.classList.add("revealed");
  const value = STATE.board[index];

  if (value === 0) {
    cell.classList.add("voltorb");
    cell.innerHTML = '<img src="assets/voltorb.svg" alt="Voltorb" />';
    playExplosion();
    endRound(false);
    return;
  }

  cell.innerHTML = `<span class="value ${value === 1 ? "one" : value === 2 ? "two" : "three"}">${value}</span>`;
  if (value > 1) {
    STATE.remainingMultipliers -= 1;
    if (STATE.remainingMultipliers <= 0) {
      endRound(true);
    }
  }
}

function endRound(won) {
  STATE.playing = false;
  STATE.roundCompleted = won;
  elements.restartButton.disabled = false;
  stopThemes();

  if (!won) {
    setMessage("Voltorb! خسرت الجولة. اضغط على عاود.");
    return;
  }

  if (STATE.round === 1) {
    setMessage("الجولة 1 سالات. اضغط باش تبدا الجولة 2.");
    elements.startButton.textContent = "ابدا الجولة 2";
    elements.startButton.disabled = false;
    return;
  }

  setMessage("ربحت النهائي! المفتاح بان.");
  showSecret();
}

function playTheme(round) {
  stopThemes();
  const track = round === 1 ? AUDIO.theme1 : AUDIO.theme2;
  track.currentTime = 0;
  track.play().catch(() => {});
}

function stopThemes() {
  [AUDIO.theme1, AUDIO.theme2].forEach((track) => {
    track.pause();
    track.currentTime = 0;
  });
}

function playExplosion() {
  AUDIO.explosion.currentTime = 0;
  AUDIO.explosion.play().catch(() => {});
}

function startRound(roundId) {
  const config = ROUND_CONFIGS.find((round) => round.id === roundId);
  if (!config) {
    return;
  }

  STATE.round = roundId;
  STATE.roundCompleted = false;
  elements.page.setAttribute("data-round", String(roundId));
  elements.roundLabel.textContent = config.label;
  elements.startButton.disabled = true;
  elements.restartButton.disabled = false;

  generateBoard(config);
  updateClues();
  resetCells();
  hideSecret();
  STATE.playing = true;
  setMessage("بالتوفيق!");
  playTheme(roundId);
}

function handleStartClick() {
  if (STATE.round === 1 && STATE.roundCompleted && !STATE.playing) {
    startRound(2);
    return;
  }

  if (STATE.round === 1 && !STATE.playing) {
    startRound(1);
    return;
  }

  if (STATE.round === 2 && !STATE.playing) {
    startRound(2);
  }
}

function handleRestartClick() {
  startRound(STATE.round);
}

function init() {
  setupBoard();
  setMessage("اضغط على ابدا الجولة باش تبدا.");
  elements.startButton.addEventListener("click", handleStartClick);
  elements.restartButton.addEventListener("click", handleRestartClick);
}

init();
