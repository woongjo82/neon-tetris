(() => {
  const COLS = 10;
  const ROWS = 20;
  const BLOCK = 30;
  const LB_KEY = 'neonTetrisLeaderboard';
  const MAX_LB_ENTRIES = 10;

  const boardCanvas = document.getElementById('board-canvas');
  const ctx = boardCanvas.getContext('2d');
  const nextCanvas = document.getElementById('next-canvas');
  const nctx = nextCanvas.getContext('2d');
  const overlayEl = document.getElementById('overlay');
  const overlayContentEl = document.getElementById('overlay-content');
  const scoreEl = document.getElementById('score');
  const levelEl = document.getElementById('level');
  const linesEl = document.getElementById('lines');
  const leaderboardEl = document.getElementById('leaderboard-list');

  const SHAPES = {
    I: { matrix: [[0,0,0,0],[1,1,1,1],[0,0,0,0],[0,0,0,0]], color: '#00fff5' },
    O: { matrix: [[1,1],[1,1]], color: '#f5ff00' },
    T: { matrix: [[0,1,0],[1,1,1],[0,0,0]], color: '#b300ff' },
    S: { matrix: [[0,1,1],[1,1,0],[0,0,0]], color: '#00ff85' },
    Z: { matrix: [[1,1,0],[0,1,1],[0,0,0]], color: '#ff0040' },
    J: { matrix: [[1,0,0],[1,1,1],[0,0,0]], color: '#0080ff' },
    L: { matrix: [[0,0,1],[1,1,1],[0,0,0]], color: '#ff7b00' },
  };

  let board = createEmptyBoard();
  let bag = [];
  let current = null;
  let nextPiece = null;
  let score = 0;
  let level = 1;
  let lines = 0;
  let dropInterval = 800;
  let dropCounter = 0;
  let lastTime = 0;
  let state = 'start'; // start | playing | paused | gameover

  function createEmptyBoard() {
    return Array.from({ length: ROWS }, () => Array(COLS).fill(null));
  }

  function rotateMatrix(matrix) {
    const n = matrix.length;
    const result = Array.from({ length: n }, () => Array(n).fill(0));
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        result[c][n - 1 - r] = matrix[r][c];
      }
    }
    return result;
  }

  function nextFromBag() {
    if (bag.length === 0) {
      bag = Object.keys(SHAPES);
      for (let i = bag.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [bag[i], bag[j]] = [bag[j], bag[i]];
      }
    }
    return bag.pop();
  }

  function createPiece(type) {
    const def = SHAPES[type];
    const matrix = def.matrix.map((row) => row.slice());
    const col = Math.floor((COLS - matrix.length) / 2);
    return { type, matrix, color: def.color, row: 0, col };
  }

  function collide(matrix, row, col) {
    for (let r = 0; r < matrix.length; r++) {
      for (let c = 0; c < matrix[r].length; c++) {
        if (!matrix[r][c]) continue;
        const boardRow = row + r;
        const boardCol = col + c;
        if (boardCol < 0 || boardCol >= COLS || boardRow >= ROWS) return true;
        if (boardRow >= 0 && board[boardRow][boardCol]) return true;
      }
    }
    return false;
  }

  function move(dir) {
    if (!collide(current.matrix, current.row, current.col + dir)) {
      current.col += dir;
    }
  }

  function rotate() {
    const rotated = rotateMatrix(current.matrix);
    const kicks = [0, -1, 1, -2, 2];
    for (const k of kicks) {
      if (!collide(rotated, current.row, current.col + k)) {
        current.matrix = rotated;
        current.col += k;
        return;
      }
    }
  }

  function softDrop() {
    if (!collide(current.matrix, current.row + 1, current.col)) {
      current.row++;
      score += 1;
      updateStats();
      dropCounter = 0;
    }
  }

  function hardDrop() {
    let dist = 0;
    while (!collide(current.matrix, current.row + 1, current.col)) {
      current.row++;
      dist++;
    }
    score += dist * 2;
    updateStats();
    lockPiece();
    dropCounter = 0;
  }

  function dropPiece() {
    if (!collide(current.matrix, current.row + 1, current.col)) {
      current.row++;
    } else {
      lockPiece();
    }
  }

  function lockPiece() {
    current.matrix.forEach((row, r) => {
      row.forEach((val, c) => {
        if (val) {
          const br = current.row + r;
          const bc = current.col + c;
          if (br >= 0) board[br][bc] = current.color;
        }
      });
    });
    clearLines();
    current = nextPiece;
    nextPiece = createPiece(nextFromBag());
    drawNext();
    if (collide(current.matrix, current.row, current.col)) {
      gameOver();
    }
  }

  function clearLines() {
    let cleared = 0;
    for (let r = ROWS - 1; r >= 0; r--) {
      if (board[r].every((cell) => cell)) {
        board.splice(r, 1);
        board.unshift(Array(COLS).fill(null));
        cleared++;
        r++;
      }
    }
    if (cleared > 0) {
      const points = [0, 100, 300, 500, 800][cleared] * level;
      score += points;
      lines += cleared;
      const newLevel = Math.floor(lines / 10) + 1;
      if (newLevel !== level) {
        level = newLevel;
        dropInterval = Math.max(100, 800 - (level - 1) * 70);
      }
      updateStats();
    }
  }

  function gameOver() {
    state = 'gameover';
    showGameOverOverlay();
  }

  function updateStats() {
    scoreEl.textContent = score;
    levelEl.textContent = level;
    linesEl.textContent = lines;
  }

  function drawBlock(context, x, y, size, color) {
    context.save();
    context.shadowColor = color;
    context.shadowBlur = 12;
    context.fillStyle = color;
    context.fillRect(x + 1, y + 1, size - 2, size - 2);
    context.strokeStyle = 'rgba(255,255,255,0.6)';
    context.lineWidth = 1;
    context.strokeRect(x + 1, y + 1, size - 2, size - 2);
    context.restore();
  }

  function drawGrid() {
    ctx.strokeStyle = 'rgba(0,255,245,0.06)';
    ctx.lineWidth = 1;
    for (let x = 0; x <= COLS; x++) {
      ctx.beginPath();
      ctx.moveTo(x * BLOCK, 0);
      ctx.lineTo(x * BLOCK, ROWS * BLOCK);
      ctx.stroke();
    }
    for (let y = 0; y <= ROWS; y++) {
      ctx.beginPath();
      ctx.moveTo(0, y * BLOCK);
      ctx.lineTo(COLS * BLOCK, y * BLOCK);
      ctx.stroke();
    }
  }

  function drawBoard() {
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        if (board[r][c]) {
          drawBlock(ctx, c * BLOCK, r * BLOCK, BLOCK, board[r][c]);
        }
      }
    }
  }

  function drawPiece() {
    if (!current) return;
    current.matrix.forEach((row, r) => {
      row.forEach((val, c) => {
        if (val) {
          const br = current.row + r;
          const bc = current.col + c;
          if (br >= 0) drawBlock(ctx, bc * BLOCK, br * BLOCK, BLOCK, current.color);
        }
      });
    });
  }

  function drawNext() {
    nctx.clearRect(0, 0, nextCanvas.width, nextCanvas.height);
    if (!nextPiece) return;
    const size = 24;
    const matrix = nextPiece.matrix;
    const n = matrix.length;
    const offsetX = (nextCanvas.width - n * size) / 2;
    const offsetY = (nextCanvas.height - n * size) / 2;
    matrix.forEach((row, r) => {
      row.forEach((val, c) => {
        if (val) drawBlock(nctx, offsetX + c * size, offsetY + r * size, size, nextPiece.color);
      });
    });
  }

  function draw() {
    ctx.clearRect(0, 0, boardCanvas.width, boardCanvas.height);
    drawGrid();
    drawBoard();
    drawPiece();
  }

  function update(time = 0) {
    if (state === 'playing') {
      const delta = time - lastTime;
      dropCounter += delta;
      if (dropCounter > dropInterval) {
        dropPiece();
        dropCounter = 0;
      }
    }
    lastTime = time;
    draw();
    requestAnimationFrame(update);
  }

  function showOverlay(html) {
    overlayContentEl.innerHTML = html;
    overlayEl.classList.add('active');
  }

  function hideOverlay() {
    overlayEl.classList.remove('active');
  }

  function showStartOverlay() {
    showOverlay(`
      <h2 class="overlay-title">NEON TETRIS</h2>
      <p>&larr; &rarr; 이동 &middot; &uarr; 회전 &middot; &darr; 소프트드롭 &middot; SPACE 하드드롭</p>
      <button id="start-btn" class="neon-btn">START (ENTER)</button>
    `);
    document.getElementById('start-btn').addEventListener('click', startGame);
  }

  function showPauseOverlay() {
    showOverlay(`<h2 class="overlay-title">PAUSED</h2><p>P 키를 눌러 계속하기</p>`);
  }

  function escapeHtml(str) {
    const div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
  }

  function getLeaderboard() {
    try {
      return JSON.parse(localStorage.getItem(LB_KEY)) || [];
    } catch (e) {
      return [];
    }
  }

  function saveLeaderboardList(list) {
    localStorage.setItem(LB_KEY, JSON.stringify(list));
  }

  function qualifiesForLeaderboard(s) {
    if (s <= 0) return false;
    const list = getLeaderboard();
    if (list.length < MAX_LB_ENTRIES) return true;
    return s > list[list.length - 1].score;
  }

  function addToLeaderboard(name, s, lvl, ln) {
    const list = getLeaderboard();
    list.push({ name, score: s, level: lvl, lines: ln });
    list.sort((a, b) => b.score - a.score);
    list.splice(MAX_LB_ENTRIES);
    saveLeaderboardList(list);
    renderLeaderboard();
  }

  function renderLeaderboard() {
    const list = getLeaderboard();
    leaderboardEl.innerHTML = '';
    if (list.length === 0) {
      leaderboardEl.innerHTML = '<li class="empty">기록 없음</li>';
      return;
    }
    list.forEach((entry, i) => {
      const li = document.createElement('li');
      li.className = 'rank-' + (i + 1);
      li.innerHTML = `<span class="rank">${i + 1}</span><span class="name">${escapeHtml(entry.name)}</span><span class="score">${entry.score}</span>`;
      leaderboardEl.appendChild(li);
    });
  }

  function showGameOverOverlay() {
    const qualifies = qualifiesForLeaderboard(score);
    let html = `<h2 class="overlay-title gameover">GAME OVER</h2><p class="final-score">SCORE ${score}</p>`;
    if (qualifies) {
      html += `<div class="name-entry">
        <p>랭킹 등록! 이름을 입력하세요</p>
        <input id="name-input" maxlength="10" placeholder="PLAYER" autocomplete="off" />
        <button id="save-score-btn" class="neon-btn">저장</button>
      </div>`;
    } else {
      html += `<p>ENTER 키로 재시작</p>`;
    }
    showOverlay(html);

    if (qualifies) {
      const input = document.getElementById('name-input');
      const btn = document.getElementById('save-score-btn');
      input.focus();
      const save = () => {
        const name = input.value.trim() || 'PLAYER';
        addToLeaderboard(name, score, level, lines);
        showOverlay(`<h2 class="overlay-title gameover">GAME OVER</h2><p class="final-score">SCORE ${score}</p><p>ENTER 키로 재시작</p>`);
      };
      btn.addEventListener('click', save);
      input.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.stopPropagation();
          save();
        }
      });
    }
  }

  function togglePause() {
    if (state === 'playing') {
      state = 'paused';
      showPauseOverlay();
    } else if (state === 'paused') {
      state = 'playing';
      hideOverlay();
    }
  }

  function startGame() {
    board = createEmptyBoard();
    bag = [];
    score = 0;
    level = 1;
    lines = 0;
    dropInterval = 800;
    dropCounter = 0;
    current = createPiece(nextFromBag());
    nextPiece = createPiece(nextFromBag());
    state = 'playing';
    updateStats();
    drawNext();
    hideOverlay();
  }

  document.addEventListener('keydown', (e) => {
    if (state === 'start') {
      if (e.key === 'Enter') startGame();
      return;
    }
    if (state === 'gameover') {
      if (e.key === 'Enter' && document.activeElement.id !== 'name-input') {
        startGame();
      }
      return;
    }
    if (e.key === 'p' || e.key === 'P') {
      togglePause();
      return;
    }
    if (state !== 'playing') return;
    switch (e.key) {
      case 'ArrowLeft':
        e.preventDefault();
        move(-1);
        break;
      case 'ArrowRight':
        e.preventDefault();
        move(1);
        break;
      case 'ArrowDown':
        e.preventDefault();
        softDrop();
        break;
      case 'ArrowUp':
        e.preventDefault();
        rotate();
        break;
      case ' ':
        e.preventDefault();
        hardDrop();
        break;
    }
  });

  window.addEventListener('blur', () => {
    if (state === 'playing') togglePause();
  });

  renderLeaderboard();
  showStartOverlay();
  requestAnimationFrame(update);
})();
