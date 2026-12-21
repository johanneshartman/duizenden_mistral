import { Game, MIN_BANK } from './game.js';
import { aiChooseAction } from './ai.js';
import { DiceTable } from './dice3d.js';

const $ = (selector) => document.querySelector(selector);
const format = (number) => number.toLocaleString('nl-NL');
const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

let game = null;
let table = null;
let busy = false;
let computerRunning = false;

const ui = {
  setupScreen: $('#setup-screen'),
  gameScreen: $('#game-screen'),
  players: $('#players'),
  status: $('#status'),
  turnInfo: $('#turn-info'),
  rollBtn: $('#roll-btn'),
  rerollBtn: $('#reroll-btn'),
  bankBtn: $('#bank-btn'),
  log: $('#log'),
  target: $('#target-label'),
  rulesModal: $('#rules-modal'),
  gameoverModal: $('#gameover-modal'),
  gameoverContent: $('#gameover-content'),
};

function escapeHtml(text) {
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}

function initSetup() {
  const countSelect = $('#player-count');
  const rows = $('#player-rows');

  function renderRows() {
    const count = Number(countSelect.value);
    rows.innerHTML = '';
    for (let index = 0; index < count; index += 1) {
      const row = document.createElement('div');
      row.className = 'player-row';
      const defaultName = index === 0 ? 'Jij' : index === 1 ? 'Computer' : `Speler ${index + 1}`;
      row.innerHTML = `
        <span class="player-number">${index + 1}</span>
        <input class="player-name" type="text" maxlength="16" value="${defaultName}" />
        <select class="player-type">
          <option value="human" ${index === 1 ? '' : 'selected'}>Mens</option>
          <option value="computer" ${index === 1 ? 'selected' : ''}>Computer</option>
        </select>`;
      rows.appendChild(row);
    }
  }

  countSelect.addEventListener('change', renderRows);
  renderRows();

  $('#start-btn').addEventListener('click', () => {
    const target = Number(document.querySelector('input[name="target"]:checked').value);
    const count = Number(countSelect.value);
    const players = [...rows.querySelectorAll('.player-row')].map((row, index) => ({
      name: row.querySelector('.player-name').value.trim() || `Speler ${index + 1}`,
      type: row.querySelector('.player-type').value,
    }));
    startGame({ target, players: players.slice(0, count) });
  });
}

async function startGame(config) {
  game = new Game(config);
  ui.setupScreen.hidden = true;
  ui.gameScreen.hidden = false;
  ui.gameoverModal.hidden = true;
  buildPlayerPanels();
  if (!table) {
    table = new DiceTable($('#dice-canvas'), { onDieClick: handleDieClick });
  }
  table.prepareTurn();
  updateUI();
  await maybeComputerTurn();
}

function buildPlayerPanels() {
  ui.players.innerHTML = '';
  for (const player of game.players) {
    const card = document.createElement('div');
    card.className = 'player-card';
    card.dataset.playerId = player.id;
    card.innerHTML = `
      <div class="player-card-name">${escapeHtml(player.name)}${player.type === 'computer' ? ' <span class="badge">Computer</span>' : ''}</div>
      <div class="player-card-score">0</div>
      <div class="player-card-turn"></div>`;
    ui.players.appendChild(card);
  }
}

function updateUI() {
  if (!game) return;
  const humanTurn = game.phase !== 'gameOver' && game.currentPlayer.type === 'human';

  for (const player of game.players) {
    const card = ui.players.querySelector(`[data-player-id="${player.id}"]`);
    card.classList.toggle('active', game.phase !== 'gameOver' && player.id === game.current);
    card.classList.toggle('winner', game.phase === 'gameOver' && game.winners.includes(player.id));
    card.querySelector('.player-card-score').textContent = format(player.score);
    card.querySelector('.player-card-turn').textContent =
      player.id === game.current && game.phase !== 'gameOver' && game.turnPoints > 0
        ? `+${format(game.turnPoints)} deze beurt`
        : '';
  }

  ui.target.textContent = game.finalRound && game.phase !== 'gameOver'
    ? `Laatste ronde — doel ${format(game.target)}`
    : `Doel: ${format(game.target)}`;

  if (game.phase === 'gameOver') {
    ui.status.textContent = 'Het spel is afgelopen.';
  } else if (game.phase === 'awaitRoll') {
    ui.status.textContent = humanTurn
      ? `${game.currentPlayer.name}, gooi de dobbelstenen!`
      : `${game.currentPlayer.name} is aan het gooien…`;
  } else {
    ui.status.textContent = humanTurn
      ? 'Klik op de dobbelstenen om ze apart te leggen of opnieuw te rollen.'
      : `${game.currentPlayer.name} overlegt…`;
  }

  if (game.phase === 'awaitDecision') {
    const groups = game.analysis.groups.map((group) => `${group.label} (${format(group.points)})`).join(' + ');
    ui.turnInfo.innerHTML = `
      <div>Worp: ${groups || 'geen scorende stenen'}</div>
      <div>Apart gelegd: <strong>${format(game.pendingPoints)}</strong> · Beurt totaal: <strong>${format(game.turnTotal)}</strong> (min. ${format(MIN_BANK)} om te noteren)</div>`;
  } else if (game.phase === 'awaitRoll' && game.turnPoints > 0) {
    ui.turnInfo.innerHTML = `<div>Beurt totaal tot nu toe: <strong>${format(game.turnPoints)}</strong></div>`;
  } else {
    ui.turnInfo.innerHTML = '';
  }

  ui.rollBtn.hidden = !(game.phase === 'awaitRoll' && humanTurn);
  ui.rollBtn.disabled = busy;
  ui.rerollBtn.hidden = !(game.phase === 'awaitDecision' && humanTurn);
  ui.bankBtn.hidden = !(game.phase === 'awaitDecision' && humanTurn);
  ui.rerollBtn.disabled = busy;
  ui.bankBtn.disabled = busy || !game.canBank;
  if (game.phase === 'awaitDecision') {
    ui.rerollBtn.textContent = game.diceLeft === 0
      ? 'Volle bak! Opnieuw werpen'
      : `Doorrollen (${game.diceLeft} ${game.diceLeft === 1 ? 'steen' : 'stenen'})`;
    ui.bankBtn.textContent = `Noteren (+${format(game.turnTotal)})`;
    ui.bankBtn.title = game.canBank
      ? 'Beurtpunten noteren en de beurt beëindigen'
      : `Minimaal ${format(MIN_BANK)} beurtpunten nodig om te noteren`;
  }

  renderLog();
}

function renderLog() {
  const entries = game.log.slice(-6).reverse();
  ui.log.innerHTML = entries.map((entry) => `<div class="log-entry">${escapeHtml(entry.message)}</div>`).join('');
}

function handleDieClick(poolIndex) {
  if (busy || !game || game.phase !== 'awaitDecision' || game.currentPlayer.type !== 'human') return;
  if (game.toggleDie(poolIndex)) {
    table.setHighlights(game.analysis.scoringIndices, game.selected);
    updateUI();
  }
}

async function performRoll() {
  busy = true;
  updateUI();
  try {
    const result = game.roll();
    await table.rollPool(game.lastRoll);
    if (result.bust) {
      table.clearHighlights();
      updateUI();
      await delay(1800);
      await afterTurnEnd();
    } else {
      table.setHighlights(game.analysis.scoringIndices, game.selected);
      updateUI();
    }
  } finally {
    busy = false;
    updateUI();
  }
}

async function performRollRemaining() {
  busy = true;
  updateUI();
  try {
    const indices = [...game.selected];
    game.setAside();
    await table.moveAside(indices);
    updateUI();
    await delay(350);
    const result = game.roll();
    await table.rollPool(game.lastRoll);
    if (result.bust) {
      table.clearHighlights();
      updateUI();
      await delay(1800);
      await afterTurnEnd();
    } else {
      table.setHighlights(game.analysis.scoringIndices, game.selected);
      updateUI();
    }
  } finally {
    busy = false;
    updateUI();
  }
}

async function performBank() {
  busy = true;
  updateUI();
  try {
    game.bank();
    updateUI();
    await delay(700);
    await afterTurnEnd();
  } finally {
    busy = false;
    updateUI();
  }
}

async function afterTurnEnd() {
  if (game.phase === 'gameOver') {
    table.clearHighlights();
    showGameOver();
    return;
  }
  table.prepareTurn();
  updateUI();
}

async function maybeComputerTurn() {
  if (!game || computerRunning) return;
  if (game.phase === 'gameOver') {
    showGameOver();
    return;
  }
  if (game.currentPlayer.type !== 'computer') return;
  computerRunning = true;
  try {
    while (game.phase !== 'gameOver' && game.currentPlayer.type === 'computer') {
      if (game.phase === 'awaitRoll') {
        await delay(800);
        await performRoll();
      } else if (game.phase === 'awaitDecision') {
        await delay(1100);
        const action = aiChooseAction(game);
        if (action === 'bank') {
          await performBank();
        } else {
          await performRollRemaining();
        }
      } else {
        break;
      }
    }
  } finally {
    computerRunning = false;
  }
  if (game.phase === 'gameOver') {
    showGameOver();
  } else {
    updateUI();
  }
}

function showGameOver() {
  if (!ui.gameoverModal.hidden) return;
  const winners = game.winners.map((id) => game.players[id]);
  const names = winners.map((player) => escapeHtml(player.name)).join(' & ');
  ui.gameoverContent.innerHTML = `
    <h2>${winners.length === 1 ? `${names} wint!` : `Gedeelde winst: ${names}`}</h2>
    <ul class="final-scores">
      ${game.players.map((player) => `<li>${escapeHtml(player.name)}: <strong>${format(player.score)}</strong></li>`).join('')}
    </ul>
    <button id="again-btn" class="primary">Opnieuw spelen</button>`;
  ui.gameoverModal.hidden = false;
  $('#again-btn').addEventListener('click', () => {
    ui.gameoverModal.hidden = true;
    ui.gameScreen.hidden = true;
    ui.setupScreen.hidden = false;
    game = null;
  });
}

ui.rollBtn.addEventListener('click', async () => {
  if (busy) return;
  await performRoll();
  await maybeComputerTurn();
});

ui.rerollBtn.addEventListener('click', async () => {
  if (busy) return;
  await performRollRemaining();
  await maybeComputerTurn();
});

ui.bankBtn.addEventListener('click', async () => {
  if (busy) return;
  await performBank();
  await maybeComputerTurn();
});

$('#rules-btn').addEventListener('click', () => {
  ui.rulesModal.hidden = false;
});
$('#rules-close').addEventListener('click', () => {
  ui.rulesModal.hidden = true;
});
ui.rulesModal.addEventListener('click', (event) => {
  if (event.target === ui.rulesModal) ui.rulesModal.hidden = true;
});

initSetup();
