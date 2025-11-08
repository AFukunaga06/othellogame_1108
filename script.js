const BLACK = 'B';
const WHITE = 'W';
const DEFAULT_SIZE = 8;
const MIN_SIZE = 4;
const MAX_SIZE = 12;
const CPU_COLOR = WHITE;
const DIRECTIONS = [
  { r: -1, c: -1 },
  { r: -1, c: 0 },
  { r: -1, c: 1 },
  { r: 0, c: -1 },
  { r: 0, c: 1 },
  { r: 1, c: -1 },
  { r: 1, c: 0 },
  { r: 1, c: 1 }
];

const boardEl = document.getElementById('board');
const playerTurnEl = document.getElementById('playerTurn');
const blackScoreEl = document.getElementById('blackScore');
const whiteScoreEl = document.getElementById('whiteScore');
const messageEl = document.getElementById('message');
const resetBtn = document.getElementById('resetBtn');
const sizeSelect = document.getElementById('boardSize');
const cpuToggle = document.getElementById('cpuToggle');

let board = [];
let boardSize = normalizeBoardSize(Number(sizeSelect?.value) || DEFAULT_SIZE);
let currentPlayer = BLACK;
let validMoves = new Map();
let gameOver = false;
let lastMoveKey = null;
let cpuEnabled = Boolean(cpuToggle?.checked);
let cpuMoveTimeout = null;

if (sizeSelect) {
  sizeSelect.value = String(boardSize);
  sizeSelect.addEventListener('change', (event) => {
    boardSize = normalizeBoardSize(Number(event.target.value));
    event.target.value = String(boardSize);
    initGame();
  });
}

if (cpuToggle) {
  cpuToggle.addEventListener('change', (event) => {
    cpuEnabled = event.target.checked;
    initGame();
  });
}

resetBtn?.addEventListener('click', initGame);
boardEl?.addEventListener('click', handleBoardClick);

document.addEventListener('keydown', (event) => {
  if (event.key === 'r' && (event.metaKey || event.ctrlKey)) {
    event.preventDefault();
    initGame();
  }
});

initGame();

function initGame() {
  cancelCpuMove();
  board = Array.from({ length: boardSize }, () => Array(boardSize).fill(null));
  const mid = boardSize / 2;
  board[mid - 1][mid - 1] = WHITE;
  board[mid - 1][mid] = BLACK;
  board[mid][mid - 1] = BLACK;
  board[mid][mid] = WHITE;
  currentPlayer = BLACK;
  validMoves = buildValidMoves(currentPlayer);
  gameOver = false;
  lastMoveKey = null;
  setMessage('ゲーム開始！黒が先手です。');
  render();
  maybeTriggerCpuTurn();
}

function handleBoardClick(event) {
  if (gameOver || isCpuTurn()) return;
  const cell = event.target.closest('.cell');
  if (!cell) return;
  const key = `${cell.dataset.row},${cell.dataset.col}`;
  if (!validMoves.has(key)) return;
  playMove(key);
}

function playMove(key) {
  const [row, col] = key.split(',').map(Number);
  const flips = validMoves.get(key);
  if (!flips) return;
  board[row][col] = currentPlayer;
  flips.forEach(({ row: r, col: c }) => {
    board[r][c] = currentPlayer;
  });
  lastMoveKey = key;
  proceedTurn();
}

function proceedTurn() {
  currentPlayer = opposite(currentPlayer);
  validMoves = buildValidMoves(currentPlayer);

  if (validMoves.size === 0) {
    const opponent = opposite(currentPlayer);
    const opponentMoves = buildValidMoves(opponent);

    if (opponentMoves.size === 0) {
      finishGame();
      return;
    }

    setMessage(`${formatPlayerLabel(currentPlayer)}は置けるマスがありません。${formatPlayerLabel(opponent)}へパスします。`);
    currentPlayer = opponent;
    validMoves = opponentMoves;
  } else {
    setMessage(`${formatPlayerLabel(currentPlayer)}の番です。`);
  }

  render();
  maybeTriggerCpuTurn();
}

function buildValidMoves(player) {
  const map = new Map();
  for (let row = 0; row < boardSize; row += 1) {
    for (let col = 0; col < boardSize; col += 1) {
      if (board[row][col] !== null) continue;
      const flips = gatherFlips(row, col, player);
      if (flips.length) {
        map.set(`${row},${col}`, flips);
      }
    }
  }
  return map;
}

function gatherFlips(row, col, player) {
  const opponent = opposite(player);
  const flips = [];

  for (const { r: dr, c: dc } of DIRECTIONS) {
    let r = row + dr;
    let c = col + dc;
    const stones = [];

    while (inBounds(r, c) && board[r][c] === opponent) {
      stones.push({ row: r, col: c });
      r += dr;
      c += dc;
    }

    if (stones.length && inBounds(r, c) && board[r][c] === player) {
      flips.push(...stones);
    }
  }

  return flips;
}

function render() {
  boardEl.innerHTML = '';
  boardEl.style.setProperty('--board-size', boardSize);
  boardEl.setAttribute('aria-label', `${boardSize}x${boardSize}のオセロ盤`);

  for (let row = 0; row < boardSize; row += 1) {
    for (let col = 0; col < boardSize; col += 1) {
      const cell = document.createElement('button');
      cell.type = 'button';
      cell.className = 'cell';
      cell.dataset.row = row;
      cell.dataset.col = col;
      const occupant = board[row][col];

      if (occupant === BLACK) {
        cell.classList.add('black');
      } else if (occupant === WHITE) {
        cell.classList.add('white');
      }

      const key = `${row},${col}`;
      if (!gameOver && validMoves.has(key) && occupant === null && !isCpuTurn()) {
        cell.classList.add('valid');
      }

      if (lastMoveKey === key && occupant !== null) {
        cell.classList.add('last-move');
      }

      cell.setAttribute('aria-label', buildAriaLabel(row, col, occupant));
      boardEl.appendChild(cell);
    }
  }

  const { black, white } = countPieces();
  blackScoreEl.textContent = black;
  whiteScoreEl.textContent = white;
  playerTurnEl.textContent = gameOver ? '—' : formatPlayerLabel(currentPlayer);
}

function finishGame() {
  cancelCpuMove();
  gameOver = true;
  validMoves = new Map();
  const { black, white } = countPieces();
  if (black > white) {
    setMessage(`ゲーム終了！黒 ${black} - 白 ${white}、黒の勝利です。`);
  } else if (white > black) {
    setMessage(`ゲーム終了！黒 ${black} - 白 ${white}、白の勝利です。`);
  } else {
    setMessage(`ゲーム終了！黒 ${black} - 白 ${white}、引き分けです。`);
  }
  render();
}

function maybeTriggerCpuTurn() {
  if (!isCpuTurn() || gameOver || validMoves.size === 0) return;
  setMessage('白 (CPU) が思考中...');
  cancelCpuMove();
  cpuMoveTimeout = setTimeout(() => {
    cpuMoveTimeout = null;
    if (!isCpuTurn() || gameOver) return;
    const key = pickCpuMove();
    if (key) {
      playMove(key);
    } else {
      proceedTurn();
    }
  }, 500);
}

function pickCpuMove() {
  let bestKey = null;
  let bestScore = -Infinity;
  for (const [key, flips] of validMoves.entries()) {
    const [row, col] = key.split(',').map(Number);
    let score = flips.length;
    if (isCorner(row, col)) {
      score += boardSize * 4;
    } else if (isEdge(row, col)) {
      score += boardSize;
    } else if (isDangerZone(row, col)) {
      score -= boardSize;
    }
    if (score > bestScore) {
      bestScore = score;
      bestKey = key;
    }
  }
  return bestKey;
}

function cancelCpuMove() {
  if (cpuMoveTimeout !== null) {
    clearTimeout(cpuMoveTimeout);
    cpuMoveTimeout = null;
  }
}

function countPieces() {
  let black = 0;
  let white = 0;
  for (let row = 0; row < boardSize; row += 1) {
    for (let col = 0; col < boardSize; col += 1) {
      if (board[row][col] === BLACK) black += 1;
      if (board[row][col] === WHITE) white += 1;
    }
  }
  return { black, white };
}

function isCpuTurn() {
  return cpuEnabled && currentPlayer === CPU_COLOR;
}

function playerName(player) {
  return player === BLACK ? '黒' : '白';
}

function formatPlayerLabel(player) {
  if (player === CPU_COLOR && cpuEnabled) {
    return '白 (CPU)';
  }
  return playerName(player);
}

function opposite(player) {
  return player === BLACK ? WHITE : BLACK;
}

function inBounds(row, col) {
  return row >= 0 && row < boardSize && col >= 0 && col < boardSize;
}

function buildAriaLabel(row, col, occupant) {
  const columnLetter = String.fromCharCode('A'.charCodeAt(0) + col);
  const rowNumber = row + 1;
  if (occupant === BLACK) {
    return `${columnLetter}${rowNumber} 黒石`;
  }
  if (occupant === WHITE) {
    return `${columnLetter}${rowNumber} 白石`;
  }
  if (validMoves.has(`${row},${col}`) && !gameOver && !isCpuTurn()) {
    return `${columnLetter}${rowNumber} に着手可能`;
  }
  return `${columnLetter}${rowNumber} 空き`;
}

function normalizeBoardSize(value) {
  if (!Number.isFinite(value)) return DEFAULT_SIZE;
  let clamped = Math.min(Math.max(value, MIN_SIZE), MAX_SIZE);
  if (clamped % 2 !== 0) {
    clamped = Math.min(clamped + 1, MAX_SIZE);
  }
  if (clamped % 2 !== 0) {
    clamped -= 1;
  }
  return Math.max(clamped, MIN_SIZE);
}

function isCorner(row, col) {
  const last = boardSize - 1;
  return (row === 0 || row === last) && (col === 0 || col === last);
}

function isEdge(row, col) {
  const last = boardSize - 1;
  return row === 0 || row === last || col === 0 || col === last;
}

function isDangerZone(row, col) {
  const last = boardSize - 1;
  const nearTop = row === 1;
  const nearBottom = row === last - 1;
  const nearLeft = col === 1;
  const nearRight = col === last - 1;
  const touchesCornerRow = row === 1 || row === last - 1;
  const touchesCornerCol = col === 1 || col === last - 1;
  const nearTopCorner = nearTop && (col === 0 || col === last);
  const nearBottomCorner = nearBottom && (col === 0 || col === last);
  const nearLeftCorner = nearLeft && (row === 0 || row === last);
  const nearRightCorner = nearRight && (row === 0 || row === last);
  return nearTopCorner || nearBottomCorner || nearLeftCorner || nearRightCorner || (touchesCornerRow && touchesCornerCol);
}

function setMessage(text) {
  messageEl.textContent = text;
}
