
//demanou  foudji karl albert kuete 24F2995


const BOARD_SIZE = 14;
const WINNING_SCORE = 40;
const MIN_SEEDS = 10;
const SEED_DISTRIBUTION_DELAY = 150; // Délai entre chaque graine distribuée (ms)

// ═══════════════════════════════════════════════════
//  AUDIO SYSTEM
// ═══════════════════════════════════════════════════

function playSound(frequency = 800, duration = 50, volume = 0.1) {
  try {
    const audioContext = new (window.AudioContext || window.webkitAudioContext)();
    const oscillator = audioContext.createOscillator();
    const gainNode = audioContext.createGain();

    oscillator.frequency.value = frequency;
    oscillator.type = 'sine';

    gainNode.gain.setValueAtTime(volume, audioContext.currentTime);
    gainNode.gain.exponentialRampToValueAtTime(0.01, audioContext.currentTime + duration / 1000);

    oscillator.connect(gainNode);
    gainNode.connect(audioContext.destination);

    oscillator.start(audioContext.currentTime);
    oscillator.stop(audioContext.currentTime + duration / 1000);
  } catch (e) {
    console.log('Audio non disponible');
  }
}

function playSeedSound() {
  // Son léger pour chaque graine distribuée
  playSound(1200, 40, 0.08);
}

function playCaptureSound() {
  // Son de capture - deux notes en montant
  playSound(1500, 100, 0.15);
  setTimeout(() => playSound(2000, 100, 0.15), 120);
}

function playStrongSound() {
  // TRÈS FORT son pour victoire/événement majeur
  playSound(400, 200, 0.4);
  setTimeout(() => playSound(600, 200, 0.4), 220);
  setTimeout(() => playSound(800, 200, 0.4), 440);
}

function plasForbiddenSound() {
  // Son d'erreur pour coup interdit
  playSound(300, 200, 0.2);
}

// Circular mapping (clockwise)
const TO_CIRCULAR = [8,9,10,11,12,13,0,7,6,5,4,3,2,1];
const TO_BOARD = [6,13,12,11,10,9,8,7,0,1,2,3,4,5];

let board, players, currentPlayer, gameOver, solidarityMode, allowedMoves;

function initGame() {
  board = new Array(BOARD_SIZE).fill(5);
  players = [
    { name: 'Nord', territory: 'north', score: 0 },
    { name: 'Sud', territory: 'south', score: 0 }
  ];
  currentPlayer = 0;
  gameOver = false;
  solidarityMode = false;
  allowedMoves = null;
}

function getCases(player) {
  return player.territory === 'north' ? [0,1,2,3,4,5,6] : [7,8,9,10,11,12,13];
}

function getOpponentCases(player) {
  return player.territory === 'north' ? [7,8,9,10,11,12,13] : [0,1,2,3,4,5,6];
}

function getCase7Index(player) {
  return player.territory === 'north' ? 6 : 7;
}

function getCase1Index(player) {
  return player.territory === 'north' ? 13 : 0;
}

function isOpponentTerritory(index, player) {
  return getOpponentCases(player).includes(index);
}

function sow(sourceIndex, player) {
  let seedsToSow = board[sourceIndex];
  board[sourceIndex] = 0;
  let currentCircular = TO_CIRCULAR[sourceIndex];
  const skipCircular = currentCircular;
  const path = [];

  for (let k = 0; k < seedsToSow; k++) {
    currentCircular = (currentCircular + 1) % BOARD_SIZE;
    if (currentCircular === skipCircular) currentCircular = (currentCircular + 1) % BOARD_SIZE;
    const boardIdx = TO_BOARD[currentCircular];
    board[boardIdx]++;
    path.push(boardIdx);
  }

  return { path, lastIndex: TO_BOARD[currentCircular], totalSeeds: seedsToSow };
}

function checkCapture(lastIndex, player, totalSeeds) {
  const captured = [];
  const capturedIndices = [];

  // Case 1 speciale
  if (totalSeeds % BOARD_SIZE === 0 && lastIndex === getCase1Index(player)) {
    board[lastIndex]--;
    player.score++;
    return { captured: [1], capturedIndices: [lastIndex], singleCapture: true };
  }

  // Capture normale
  if (isOpponentTerritory(lastIndex, player) && board[lastIndex] >= 2 && board[lastIndex] <= 4) {
    captured.push(board[lastIndex]);
    capturedIndices.push(lastIndex);
    player.score += board[lastIndex];
    board[lastIndex] = 0;

    // Prise a la chaine
    let prevCircular = (TO_CIRCULAR[lastIndex] - 1 + BOARD_SIZE) % BOARD_SIZE;
    while (isOpponentTerritory(TO_BOARD[prevCircular], player)) {
      const idx = TO_BOARD[prevCircular];
      if (board[idx] >= 2 && board[idx] <= 4) {
        captured.push(board[idx]);
        capturedIndices.push(idx);
        player.score += board[idx];
        board[idx] = 0;
        prevCircular = (prevCircular - 1 + BOARD_SIZE) % BOARD_SIZE;
      } else {
        break;
      }
    }
  }

  return { captured, capturedIndices, singleCapture: false };
}

function checkCase7Forbidden(player) {
  const case7Idx = getCase7Index(player);
  const seeds = board[case7Idx];
  if (seeds === 1 || seeds === 2) {
    board[case7Idx] = 0;
    const opponent = players[1 - currentPlayer];
    opponent.score += seeds;
    return { forbidden: true, seedsReturned: seeds };
  }
  return { forbidden: false };
}

function checkSolidarity(player) {
  const opponentCases = getOpponentCases(player);
  const seedsInOpponent = opponentCases.reduce((s, i) => s + board[i], 0);

  if (seedsInOpponent === 0) {
    solidarityMode = true;
    const playerCases = getCases(player);
    const validMoves = getValidMovesRaw(player);
    const maxSeeds = Math.max(...playerCases.map(i => board[i]));
    const threshold = Math.min(7, maxSeeds);
    allowedMoves = validMoves.filter(i => board[i] >= threshold);
    if (allowedMoves.length === 0) {
      allowedMoves = validMoves.filter(i => board[i] >= maxSeeds);
    }
    if (allowedMoves.length === 0) return { gameOver: true, reason: 'solidarity_impossible' };
  }
  return { gameOver: false };
}

function getValidMovesRaw(player) {
  const cases = getCases(player);
  return cases.filter(i => board[i] > 0);
}

function getValidMoves(player) {
  if (solidarityMode && allowedMoves) return allowedMoves;
  return getValidMovesRaw(player);
}

function wouldEmptyOpponent(sourceIndex, player) {
  const seedsToSow = board[sourceIndex];
  const opponentSeeds = getOpponentCases(player).reduce((s, i) => s + board[i], 0);
  return seedsToSow > 0 && opponentSeeds === 0;
}

function checkGameOver() {
  const totalSeeds = board.reduce((s, v) => s + v, 0);
  if (totalSeeds < MIN_SEEDS) return { gameOver: true, reason: 'few_seeds' };
  for (const p of players) {
    if (p.score >= WINNING_SCORE) return { gameOver: true, reason: 'reached_40' };
  }
  if (solidarityMode && (!allowedMoves || allowedMoves.length === 0)) {
    return { gameOver: true, reason: 'solidarity_impossible' };
  }
  if (getValidMovesRaw(players[currentPlayer]).length === 0) {
    return { gameOver: true, reason: 'no_moves' };
  }
  return { gameOver: false };
}

function playTurn(sourceIndex) {
  const player = players[currentPlayer];

  // Verifier case 7
  const forbidden = checkCase7Forbidden(player);
  if (forbidden.forbidden) {
    return { valid: true, type: 'forbidden', seedsReturned: forbidden.seedsReturned };
  }

  // Sow
  const sowResult = sow(sourceIndex, player);

  // Capture
  const captureResult = checkCapture(sowResult.lastIndex, player, sowResult.totalSeeds);

  // Check game over after play
  const go1 = checkGameOver();

  // Check solidarity
  const solidResult = checkSolidarity(player);

  // Check game over after solidarity
  const go2 = checkGameOver();

  return {
    valid: true,
    type: 'sow',
    path: sowResult.path,
    lastIndex: sowResult.lastIndex,
    totalSeeds: sowResult.totalSeeds,
    captured: captureResult.captured,
    capturedIndices: captureResult.capturedIndices,
    singleCapture: captureResult.singleCapture,
    gameOver: go2.gameOver || go1.gameOver,
    gameOverReason: (go2.gameOver ? go2.reason : go1.reason) || null
  };
}

function nextTurn() {
  currentPlayer = 1 - currentPlayer;
  checkSolidarity(players[currentPlayer]);
}

function determineWinner() {
  if (players[0].score > players[1].score) return { type: 'win', winner: players[0] };
  if (players[1].score > players[0].score) return { type: 'win', winner: players[1] };
  return { type: 'draw' };
}

// ═══════════════════════════════════════════════════
//  UI
// ═══════════════════════════════════════════════════

function render() {
  const northHoles = document.getElementById('holes-north');
  const southHoles = document.getElementById('holes-south');
  northHoles.innerHTML = '';
  southHoles.innerHTML = '';

  const validMoves = gameOver ? [] : getValidMoves(players[currentPlayer]);

  for (let i = 0; i <= 6; i++) {
    const hole = createHoleElement(i);
    northHoles.appendChild(hole);
  }
  for (let i = 7; i <= 13; i++) {
    const hole = createHoleElement(i);
    southHoles.appendChild(hole);
  }

  document.getElementById('val-north').textContent = players[0].score;
  document.getElementById('val-south').textContent = players[1].score;

  document.getElementById('score-north').classList.toggle('active', currentPlayer === 0);
  document.getElementById('score-south').classList.toggle('active', currentPlayer === 1);
}

function createHoleElement(index) {
  const hole = document.createElement('div');
  hole.className = 'hole' + (board[index] === 0 ? ' empty' : '');
  hole.textContent = board[index];
  hole.dataset.index = index;

  const validMoves = gameOver ? [] : getValidMoves(players[currentPlayer]);
  if (validMoves.includes(index)) hole.classList.add('valid');

  hole.addEventListener('click', () => onHoleClick(index));
  return hole;
}

function onHoleClick(index) {
  if (gameOver) return;
  const player = players[currentPlayer];
  const validMoves = getValidMoves(player);
  if (!validMoves.includes(index)) return;

  const result = playTurn(index);
  if (!result.valid) return;

  // Animation progressive de la distribution avec latence
  animateSeedDistribution(result, player);
}

function animateSeedDistribution(result, player) {
  // Marquer toutes les cases impliquées
  const allCases = new Set(result.path);
  if (result.capturedIndices) {
    result.capturedIndices.forEach(i => allCases.add(i));
  }

  let stepCount = 0;
  const totalSteps = result.path.length;

  // Animation progressive
  const animateStep = () => {
    if (stepCount < totalSteps) {
      playSeedSound(); // Son pour chaque graine
      render();
      stepCount++;
      setTimeout(animateStep, SEED_DISTRIBUTION_DELAY);
    } else {
      // Animation terminée, afficher les résultats
      completeDistribution(result, player);
    }
  };

  animateStep();
}

function completeDistribution(result, player) {
  if (result.type === 'forbidden') {
    plasForbiddenSound();
    setStatus(`Coup interdit ! ${result.seedsReturned} graine(s) retournée(s).`, true);
  } else {
    const msg = result.captured.length > 0
      ? `${player.name} capture ${result.captured.reduce((a,b)=>a+b,0)} graine(s) !`
      : result.singleCapture
        ? `${player.name} capture 1 graine (case spéciale).`
        : `${player.name} pose ${result.totalSeeds} graine(s).`;
    setStatus(msg, false);

    // Son de capture si applicable
    if (result.captured.length > 0 || result.singleCapture) {
      playCaptureSound();
    }
  }

  render();

  if (result.gameOver) {
    setTimeout(() => {
      playStrongSound(); // TRÈS FORT son pour la fin de partie
      showGameOver(result.gameOverReason);
    }, 500);
    return;
  }

  nextTurn();
  render();
}

function setStatus(msg, alert) {
  const el = document.getElementById('status');
  el.textContent = msg;
  el.classList.toggle('alert', alert);
}

function showGameOver(reason) {
  gameOver = true;
  let msg = '';
  if (reason === 'few_seeds') msg = 'Moins de 10 graines restantes.';
  else if (reason === 'reached_40') msg = 'Un joueur a atteint 40 graines.';
  else if (reason === 'solidarity_impossible') msg = 'Solidarité impossible.';
  else if (reason === 'no_moves') msg = 'Plus de coups possibles.';

  const result = determineWinner();
  document.getElementById('winner-text').textContent = result.type === 'draw' ? 'Match nul' : `${result.winner.name} gagne !`;
  document.getElementById('winner-detail').textContent = msg + ` (${players[0].score} - ${players[1].score})`;
  document.getElementById('overlay').style.display = 'flex';
}

function resetGame() {
  initGame();
  render();
  setStatus('Choisissez une case dans votre territoire', false);
  document.getElementById('overlay').style.display = 'none';
}

function toggleRules() {
  const el = document.getElementById('rules');
  el.style.display = el.style.display === 'none' ? 'block' : 'none';
}

initGame();
render();
