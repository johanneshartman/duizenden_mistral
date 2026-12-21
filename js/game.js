export const MIN_BANK = 350;
export const STRAIGHT_POINTS = 1500;
export const THREE_PAIRS_POINTS = 1500;
export const TARGETS = [5000, 10000];

const MULTIPLIERS = { 3: 1, 4: 2, 5: 4, 6: 8 };
const COUNT_LABELS = { 3: 'Drie', 4: 'Vier', 5: 'Vijf', 6: 'Zes' };

export function threeOfKindPoints(value) {
  return value === 1 ? 1000 : value * 100;
}

export function rollDice(count, rng = Math.random) {
  return Array.from({ length: count }, () => 1 + Math.floor(rng() * 6));
}

export function analyzeRoll(dice) {
  const groups = [];
  const scoring = new Set();
  const n = dice.length;
  const counts = new Map();
  dice.forEach((value, index) => {
    if (!counts.has(value)) counts.set(value, []);
    counts.get(value).push(index);
  });

  const all = dice.map((_, index) => index);
  let special = null;
  if (n === 6 && counts.size === 1) {
    const value = dice[0];
    special = { indices: all, points: MULTIPLIERS[6] * threeOfKindPoints(value), label: `Zes ${value}'en` };
  } else if (n === 6 && counts.size === 6) {
    special = { indices: all, points: STRAIGHT_POINTS, label: 'Straat' };
  } else if (n === 6 && counts.size === 3 && [...counts.values()].every((idxs) => idxs.length === 2)) {
    special = { indices: all, points: THREE_PAIRS_POINTS, label: 'Drie paren' };
  }
  if (special) {
    all.forEach((i) => scoring.add(i));
    return { groups: [special], points: special.points, scoringIndices: scoring };
  }

  for (const [value, idxs] of counts) {
    if (idxs.length >= 3) {
      groups.push({
        indices: idxs,
        points: MULTIPLIERS[idxs.length] * threeOfKindPoints(value),
        label: `${COUNT_LABELS[idxs.length]} ${value}'en`,
      });
      idxs.forEach((i) => scoring.add(i));
    } else if (value === 1 || value === 5) {
      const each = value === 1 ? 100 : 50;
      groups.push({ indices: idxs, points: idxs.length * each, label: `${idxs.length}× ${value}` });
      idxs.forEach((i) => scoring.add(i));
    }
  }

  const points = groups.reduce((sum, group) => sum + group.points, 0);
  return { groups, points, scoringIndices: scoring };
}

export class Game {
  constructor({ target = 10000, players, rng = Math.random }) {
    if (!Array.isArray(players) || players.length < 2) {
      throw new Error('Minimaal 2 spelers nodig');
    }
    this.target = target;
    this.rng = rng;
    this.players = players.map((player, index) => ({
      id: index,
      name: player.name || `Speler ${index + 1}`,
      type: player.type === 'computer' ? 'computer' : 'human',
      score: 0,
    }));
    this.current = 0;
    this.turnNumber = 0;
    this.turnPoints = 0;
    this.pool = [];
    this.lastRoll = [];
    this.asideDice = [];
    this.selected = new Set();
    this.analysis = null;
    this.phase = 'awaitRoll';
    this.finalRound = false;
    this.finalRoundRemaining = 0;
    this.triggeredThisTurn = false;
    this.playoff = false;
    this.participants = new Set(this.players.map((_, index) => index));
    this.winners = [];
    this.log = [];
    this.startTurn();
  }

  get currentPlayer() {
    return this.players[this.current];
  }

  get selectedDice() {
    return [...this.selected].sort((a, b) => a - b).map((index) => this.pool[index]);
  }

  get pendingPoints() {
    return this.selected.size === 0 ? 0 : analyzeRoll(this.selectedDice).points;
  }

  get turnTotal() {
    return this.turnPoints + this.pendingPoints;
  }

  get canBank() {
    return this.phase === 'awaitDecision' && this.turnTotal >= MIN_BANK;
  }

  get diceLeft() {
    return this.pool.length - this.selected.size;
  }

  addLog(message) {
    this.log.push({ turn: this.turnNumber, message });
    if (this.log.length > 100) this.log.shift();
  }

  startTurn() {
    this.turnNumber += 1;
    this.turnPoints = 0;
    this.pool = [];
    this.lastRoll = [];
    this.asideDice = [];
    this.selected = new Set();
    this.analysis = null;
    this.phase = 'awaitRoll';
  }

  roll() {
    if (this.phase !== 'awaitRoll') {
      throw new Error(`Kan niet rollen in fase '${this.phase}'`);
    }
    const count = this.pool.length === 0 ? 6 : this.pool.length;
    this.pool = rollDice(count, this.rng);
    this.lastRoll = [...this.pool];
    this.analysis = analyzeRoll(this.pool);
    this.selected = new Set(this.analysis.scoringIndices);
    if (this.analysis.points === 0) {
      this.addLog(`${this.currentPlayer.name} dobbert af: ${this.turnPoints} beurtpunten vervallen.`);
      this.turnPoints = 0;
      this.endTurn();
      return { bust: true };
    }
    this.phase = 'awaitDecision';
    return { bust: false };
  }

  toggleDie(index) {
    if (this.phase !== 'awaitDecision') return false;
    if (!this.analysis.scoringIndices.has(index)) return false;
    if (this.selected.has(index)) {
      if (this.selected.size === 1) return false;
      this.selected.delete(index);
    } else {
      this.selected.add(index);
    }
    return true;
  }

  setAside() {
    if (this.phase !== 'awaitDecision') {
      throw new Error(`Kan niet apart leggen in fase '${this.phase}'`);
    }
    if (this.selected.size === 0) {
      throw new Error('Selecteer eerst scorende dobbelstenen');
    }
    const kept = this.pool.filter((_, index) => !this.selected.has(index));
    const gained = this.pendingPoints;
    this.turnPoints += gained;
    this.addLog(`${this.currentPlayer.name} legt ${gained} punten apart (beurt: ${this.turnPoints}).`);
    this.asideDice.push(...this.selectedDice);
    this.selected = new Set();
    this.analysis = null;
    this.pool = kept;
    this.phase = 'awaitRoll';
    if (kept.length === 0) {
      this.addLog(`${this.currentPlayer.name} gooit volle bak — alle zes stenen opnieuw!`);
    }
  }

  rollRemaining() {
    this.setAside();
    return this.roll();
  }

  bank() {
    if (!this.canBank) return false;
    const total = this.turnTotal;
    this.players[this.current].score += total;
    this.addLog(`${this.currentPlayer.name} noteert ${total} punten — totaal ${this.players[this.current].score}.`);
    this.turnPoints = 0;
    this.selected = new Set();
    if (!this.finalRound && !this.playoff && this.players[this.current].score >= this.target) {
      this.finalRound = true;
      this.finalRoundRemaining = this.participants.size - 1;
      this.triggeredThisTurn = true;
      this.addLog(`${this.currentPlayer.name} haalt het doel van ${this.target}! Laatste ronde.`);
    }
    this.endTurn();
    return true;
  }

  endTurn() {
    this.pool = [];
    this.selected = new Set();
    this.analysis = null;
    this.phase = 'awaitRoll';
    if (this.finalRound && !this.triggeredThisTurn) {
      this.finalRoundRemaining -= 1;
      if (this.finalRoundRemaining <= 0) {
        this.finishGame();
        return;
      }
    }
    this.triggeredThisTurn = false;
    this.advancePlayer();
    this.startTurn();
  }

  advancePlayer() {
    do {
      this.current = (this.current + 1) % this.players.length;
    } while (!this.participants.has(this.current));
  }

  finishGame() {
    const max = Math.max(...this.players.map((player) => player.score));
    const leaders = this.players.filter((player) => player.score === max);
    if (leaders.length > 1 && !this.playoff) {
      this.playoff = true;
      this.finalRound = true;
      this.participants = new Set(leaders.map((player) => player.id));
      this.finalRoundRemaining = leaders.length;
      this.current = leaders[0].id;
      this.addLog(`Gelijkspel op ${max} punten — playoff tussen ${leaders.map((player) => player.name).join(' en ')}.`);
      this.startTurn();
      return;
    }
    this.phase = 'gameOver';
    this.winners = leaders.map((player) => player.id);
    const names = this.winners.map((id) => this.players[id].name).join(' en ');
    this.addLog(this.winners.length === 1 ? `${names} wint het spel!` : `Gedeelde winst voor ${names}.`);
  }
}
