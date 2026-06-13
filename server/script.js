
const BOARD_SIZE = 14;
const CASES_P1 = [0, 1, 2, 3, 4, 5, 6];
const CASES_P2 = [7, 8, 9, 10, 11, 12, 13];

let gameState = {
    gameCode: null,
    myToken: null,
    myPlayer: 0,
    myScore: 0,
    oppScore: 0,
    currentTurn: 1,
    boardState: new Array(BOARD_SIZE).fill(5),
    version: 0,
    solidarityMode: false,
    allowedMoves: null,
    opponentConnected: false,
    animating: false,
    loopInterval: null,
    heartbeatInterval: null
};

// ──────────────── AUDIO ──────────────────
let audioContext = null;

function initAudio() {
    if (!audioContext) {
        audioContext = new (window.AudioContext || window.webkitAudioContext)();
    }
}

function playSound(type = 'sow') {
    initAudio();
    const now = audioContext.currentTime;
    
    if (type === 'sow') {
        // Son pour placer une graine (bip court)
        const osc = audioContext.createOscillator();
        const gain = audioContext.createGain();
        osc.connect(gain);
        gain.connect(audioContext.destination);
        osc.frequency.value = 600;
        osc.type = 'sine';
        gain.gain.setValueAtTime(0.4, now);
        gain.gain.exponentialRampToValueAtTime(0.01, now + 0.1);
        osc.start(now);
        osc.stop(now + 0.1);
    } else if (type === 'capture') {
        // Son pour capture (bip plus grave)
        const osc = audioContext.createOscillator();
        const gain = audioContext.createGain();
        osc.connect(gain);
        gain.connect(audioContext.destination);
        osc.frequency.value = 400;
        osc.type = 'sine';
        gain.gain.setValueAtTime(0.6, now);
        gain.gain.exponentialRampToValueAtTime(0.01, now + 0.2);
        osc.start(now);
        osc.stop(now + 0.2);
    } else if (type === 'error') {
        // Son d'erreur (bip aigu)
        const osc = audioContext.createOscillator();
        const gain = audioContext.createGain();
        osc.connect(gain);
        gain.connect(audioContext.destination);
        osc.frequency.value = 800;
        osc.type = 'sine';
        gain.gain.setValueAtTime(0.4, now);
        gain.gain.exponentialRampToValueAtTime(0.01, now + 0.15);
        osc.start(now);
        osc.stop(now + 0.15);
    }
}

const $ = (id) => document.getElementById(id);

function showView(view) {
    const menu = $('menu-screen');
    const game = $('game-screen');
    
    if (view === 'menu') {
        menu.style.display = 'block';
        game.classList.remove('show');
    } else {
        menu.style.display = 'none';
        game.classList.add('show');
    }
}

function showToast(msg, isError = false) {
    const toast = $('toast');
    toast.textContent = msg;
    toast.className = 'toast show' + (isError ? ' error' : '');
    setTimeout(() => toast.className = 'toast', 2500);
}

function API(method, url, body) {
    const opts = {
        method,
        headers: { 'Content-Type': 'application/json' }
    };
    if (body) opts.body = JSON.stringify(body);
    return fetch(url, opts).then(r => r.json());
}

function toggleRules() {
    const panel = $('rules-panel');
    panel.style.display = panel.style.display === 'none' ? 'block' : 'none';
}

function showJoinForm() {
    $('join-form').style.display = 'block';
    $('btn-create').style.display = 'none';
    $('btn-join-toggle').style.display = 'none';
}

function hideJoinForm() {
    $('join-form').style.display = 'none';
    $('btn-create').style.display = 'block';
    $('btn-join-toggle').style.display = 'block';
}


function createGame() {
    $('btn-create').disabled = true;
    $('btn-create').textContent = 'Création...';

    API('POST', 'api/create.php', { visibility: 'public' }).then(r => {
        if (!r.success) {
            showToast(r.message, true);
            $('btn-create').disabled = false;
            $('btn-create').textContent = 'Créer une partie';
            return;
        }

        gameState.gameCode = r.gameCode;
        gameState.myToken = r.sessionToken;
        gameState.myPlayer = 1;
        startGame();
    });
}

function joinGame() {
    const code = $('game-code').value.trim().toUpperCase();
    
    if (code.length < 4) {
        showToast('Entrez un code valide', true);
        return;
    }

    $('btn-join').disabled = true;
    $('btn-join').textContent = 'Connexion...';

    API('POST', 'api/join.php', { code }).then(r => {
        if (!r.success) {
            showToast(r.message, true);
            $('btn-join').disabled = false;
            $('btn-join').textContent = 'Rejoindre';
            return;
        }

        gameState.gameCode = r.gameCode;
        gameState.myToken = r.sessionToken;
        gameState.myPlayer = 2;
        if (r.gameState) applyGameState(r.gameState);
        startGame();
    });
}

// ──────────────── GAME ──────────────────
function startGame() {
    showView('game');
    $('game-code-display').textContent = gameState.gameCode;
    updateUI();
    renderBoard();
    startPolling();
    startHeartbeat();
}

function applyGameState(gs) {
    gameState.boardState = gs.board || new Array(BOARD_SIZE).fill(5);
    gameState.currentTurn = gs.currentTurn || 1;
    gameState.myScore = gameState.myPlayer === 1 ? (gs.scoreP1 || 0) : (gs.scoreP2 || 0);
    gameState.oppScore = gameState.myPlayer === 1 ? (gs.scoreP2 || 0) : (gs.scoreP1 || 0);
    gameState.version = gs.version || 0;
    gameState.solidarityMode = gs.solidarityMode || false;
}

function updateUI() {
    // Scores
    $('score-1').textContent = gameState.myScore;
    $('score-2').textContent = gameState.oppScore;

    // Tour
    const isMyTurn = gameState.currentTurn === gameState.myPlayer;
    const turn = $('turn-indicator');
    turn.textContent = isMyTurn ? 'Votre tour' : "Tour de l'adversaire";
    turn.className = 'turn-indicator ' + (isMyTurn ? 'my-turn' : 'opp-turn');

    // Solidarité
    $('solidarity-banner').style.display = gameState.solidarityMode ? 'block' : 'none';

    // Statut adversaire
    const status = $('opponent-status');
    status.textContent = gameState.opponentConnected ? 'Connecté' : 'En attente...';
    status.className = 'online-status ' + (gameState.opponentConnected ? 'status-playing' : 'status-waiting');
}

function renderBoard() {
    const board = $('board');
    board.innerHTML = '';

    const isMyTurn = gameState.currentTurn === gameState.myPlayer;

    for (let i = 0; i < BOARD_SIZE; i++) {
        const cell = document.createElement('div');
        cell.className = 'cell';

        // Ajouter classe si c'est mon case et j'ai le tour
        if (isMyTurn && gameState.boardState[i] > 0 && isMyCase(i)) {
            cell.classList.add('my-turn');
        }

        // Ajouter classe si c'est un coup autorisé (solidarité)
        if (isMyTurn && gameState.allowedMoves && gameState.allowedMoves.includes(i)) {
            cell.classList.add('solidarity');
        }

        // Index
        const idx = document.createElement('div');
        idx.className = 'idx';
        idx.textContent = i;
        cell.appendChild(idx);

        // Nombre de graines
        const count = document.createElement('span');
        count.textContent = gameState.boardState[i] > 0 ? gameState.boardState[i] : '';
        cell.appendChild(count);

        // Indicateur de capture
        if (gameState.boardState[i] > 0) {
            const capture = document.createElement('div');
            capture.className = 'captured';
            if (isMyCase(i)) {
                capture.className += ' self';
            }
            capture.textContent = gameState.boardState[i] + ' graines';
            cell.appendChild(capture);
        }

        cell.addEventListener('click', () => playMove(i));
        board.appendChild(cell);
    }
}

function isMyCase(i) {
    return gameState.myPlayer === 1 ? CASES_P1.includes(i) : CASES_P2.includes(i);
}

function isOpponentCase(i) {
    return gameState.myPlayer === 1 ? CASES_P2.includes(i) : CASES_P1.includes(i);
}

function playMove(i) {
    if (gameState.animating || gameState.currentTurn !== gameState.myPlayer) return;
    if (gameState.boardState[i] === 0) return;
    if (gameState.allowedMoves && !gameState.allowedMoves.includes(i)) {
        showToast('Coup invalide (solidarité)', true);
        playSound('error');
        return;
    }

    gameState.animating = true;
    API('POST', 'api/move.php', { gameCode: gameState.gameCode, sourceIndex: i }).then(r => {
        if (!r.success) {
            showToast(r.message, true);
            gameState.animating = false;
            return;
        }
        animateMove(r.moveResult, r.gameState);
    });
}

// ──────────────── ANIMATIONS ──────────────────
function animateMove(moveResult, gameStateUpdate) {
    if (moveResult.type === 'forbidden') {
        animateForbidden(() => {
            applyGameState(moveResult);
            updateUI();
            renderBoard();
            gameState.animating = false;
        });
    } else {
        animateSowing(moveResult.path, () => {
            applyGameState(gameStateUpdate);
            updateUI();
            renderBoard();

            if (moveResult.capturedIndices && moveResult.capturedIndices.length > 0) {
                animateCapture(moveResult.capturedIndices, () => {
                    if (moveResult.gameOver) endGame(gameStateUpdate);
                    gameState.animating = false;
                });
            } else {
                if (moveResult.gameOver) endGame(gameStateUpdate);
                gameState.animating = false;
            }
        });
    }
}

function animateSowing(path, callback) {
    if (!path || path.length === 0) {
        callback();
        return;
    }

    let index = 0;

    function step() {
        if (index >= path.length) {
            callback();
            return;
        }

        gameState.boardState[path[index]]++;
        playSound('sow');
        renderBoard();
        index++;
        setTimeout(step, 150);
    }

    step();
}

function animateCapture(indices, callback) {
    setTimeout(() => {
        indices.forEach(i => gameState.boardState[i] = 0);
        playSound('capture');
        renderBoard();
        callback();
    }, 300);
}

function animateForbidden(callback) {
    document.querySelectorAll('.cell').forEach(c => c.classList.add('forbidden-anim'));
    setTimeout(callback, 400);
}

function animateTurnChange(callback) {
    const indicator = $('turn-indicator');
    indicator.style.transition = 'all 0.2s';
    indicator.style.transform = 'scale(1.05)';
    setTimeout(() => {
        indicator.style.transform = 'scale(1)';
        callback();
    }, 200);
}

// ──────────────── FIN DE PARTIE ──────────────────
function endGame(gameStateUpdate) {
    const isWin = gameStateUpdate.winner === gameState.myPlayer;

    $('modal-title').textContent = isWin ? 'Victoire !' : 'Défaite';
    $('modal-score').textContent = gameStateUpdate.scoreP1 + ' — ' + gameStateUpdate.scoreP2;
    $('modal-message').textContent = isWin 
        ? 'Félicitations, vous avez gagné !' 
        : 'Dommage, vous avez perdu.';

    $('modal-overlay').classList.add('show');
}

function quitGame() {
    if (gameState.gameCode) {
        API('POST', 'api/leave.php', { gameCode: gameState.gameCode });
    }
    clearInterval(gameState.loopInterval);
    clearInterval(gameState.heartbeatInterval);
    location.reload();
}

// ──────────────── POLLING ──────────────────
function startPolling() {
    gameState.loopInterval = setInterval(pollGameState, 2000);
}

function startHeartbeat() {
    gameState.heartbeatInterval = setInterval(() => {
        API('POST', 'api/heartbeat.php');
    }, 10000);
}

function pollGameState() {
    if (!gameState.gameCode || gameState.animating) return;

    API('GET', `api/state.php?code=${gameState.gameCode}&since=${gameState.version}`).then(r => {
        if (!r.success) {
            showToast(r.message, true);
            return;
        }

        // Mise à jour statut adversaire
        if (r.opponent) {
            gameState.opponentConnected = r.opponent.connected;
        }

        // Mise à jour jeu
        if (r.modified && r.gameState) {
            const oldTurn = gameState.currentTurn;
            applyGameState(r.gameState);

            if (gameState.currentTurn !== oldTurn && gameState.currentTurn !== gameState.myPlayer) {
                animateTurnChange(() => {
                    updateUI();
                    renderBoard();
                });
            } else {
                updateUI();
                renderBoard();
            }
        } else {
            updateUI();
        }
    });
}

// ──────────────── INITIALISATION ──────────────────
document.addEventListener('DOMContentLoaded', () => {
    showView('menu');
});
