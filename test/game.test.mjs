import test from 'node:test';
import assert from 'node:assert/strict';
import { Game, analyzeRoll, rollDice, threeOfKindPoints, MIN_BANK } from '../js/game.js';
import { aiChooseAction } from '../js/ai.js';

function seqRng(values) {
  let index = 0;
  return () => (values[index++ % values.length] - 0.5) / 6;
}

function pointsOf(dice) {
  return analyzeRoll(dice).points;
}

test('losse enen en vijven', () => {
  assert.equal(pointsOf([1, 5]), 150);
  assert.equal(pointsOf([1, 1, 5]), 250);
  assert.equal(pointsOf([5, 5]), 100);
  assert.equal(pointsOf([1]), 100);
  assert.equal(pointsOf([5]), 50);
});

test('geen scorende stenen is een afdobbelworp', () => {
  const result = analyzeRoll([2, 3, 4, 6]);
  assert.equal(result.points, 0);
  assert.equal(result.scoringIndices.size, 0);
  assert.equal(pointsOf([2, 2, 3, 3]), 0);
});

test('drietallen', () => {
  assert.equal(threeOfKindPoints(1), 1000);
  assert.equal(pointsOf([1, 1, 1]), 1000);
  assert.equal(pointsOf([2, 2, 2]), 200);
  assert.equal(pointsOf([3, 3, 3]), 300);
  assert.equal(pointsOf([4, 4, 4]), 400);
  assert.equal(pointsOf([5, 5, 5]), 500);
  assert.equal(pointsOf([6, 6, 6]), 600);
});

test('viertallen, vijf-tallen en zes-tallen tellen dubbel, viervoudig en achtvoudig', () => {
  assert.equal(pointsOf([1, 1, 1, 1]), 2000);
  assert.equal(pointsOf([2, 2, 2, 2]), 400);
  assert.equal(pointsOf([6, 6, 6, 6]), 1200);
  assert.equal(pointsOf([1, 1, 1, 1, 1]), 4000);
  assert.equal(pointsOf([5, 5, 5, 5, 5]), 2000);
  assert.equal(pointsOf([1, 1, 1, 1, 1, 1]), 8000);
  assert.equal(pointsOf([6, 6, 6, 6, 6, 6]), 4800);
});

test('straat en drie paren', () => {
  assert.equal(pointsOf([1, 2, 3, 4, 5, 6]), 1500);
  assert.equal(pointsOf([6, 5, 4, 3, 2, 1]), 1500);
  assert.equal(pointsOf([1, 1, 5, 5, 2, 2]), 1500);
  assert.equal(pointsOf([2, 2, 3, 3, 4, 4]), 1500);
});

test('gecombineerde combinaties en scorende indices', () => {
  assert.equal(pointsOf([1, 1, 1, 5, 5, 5]), 1500);
  assert.equal(pointsOf([1, 1, 1, 1, 5, 5]), 2100);
  assert.equal(pointsOf([5, 5, 5, 5, 5, 1]), 2100);
  const mixed = analyzeRoll([1, 1, 1, 5, 2, 3]);
  assert.equal(mixed.points, 1050);
  assert.deepEqual([...mixed.scoringIndices].sort(), [0, 1, 2, 3]);
  const twoPairsNoScore = analyzeRoll([2, 2, 3, 3, 1, 6]);
  assert.equal(twoPairsNoScore.points, 100);
  assert.deepEqual([...twoPairsNoScore.scoringIndices], [4]);
});

test('rollDice levert geldige waarden', () => {
  const rng = seqRng([1, 6, 3]);
  assert.deepEqual(rollDice(4, rng), [1, 6, 3, 1]);
});

function newGame(overrides = {}) {
  return new Game({
    target: 5000,
    players: [{ name: 'Anna', type: 'human' }, { name: 'Bot', type: 'computer' }],
    rng: seqRng([1, 5, 2, 3, 4, 6]),
    ...overrides,
  });
}

test('een beurt start met zes stenen en rollen levert een beslissing op', () => {
  const game = newGame({ rng: seqRng([1, 1, 2, 3, 4, 6]) });
  const result = game.roll();
  assert.equal(result.bust, false);
  assert.equal(game.phase, 'awaitDecision');
  assert.equal(game.pool.length, 6);
  assert.equal(game.pendingPoints, 200);
  assert.equal(game.diceLeft, 4);
  assert.equal(game.canBank, false);
});

test('noteren mag pas vanaf 350 beurtpunten', () => {
  const game = newGame({ rng: seqRng([1, 1, 2, 3, 4, 6]) });
  game.roll();
  assert.equal(game.canBank, false);
  assert.equal(game.bank(), false);
  game.turnPoints = MIN_BANK - game.pendingPoints;
  assert.equal(game.canBank, true);
  assert.equal(game.bank(), true);
  assert.equal(game.players[0].score, MIN_BANK);
});

test('afdobben kost alle beurtpunten en beëindigt de beurt', () => {
  const game = newGame({ rng: seqRng([1, 1, 2, 3, 4, 6, 5, 2, 3, 4, 2, 3, 4]) });
  game.roll();
  game.rollRemaining();
  assert.equal(game.turnPoints, 200);
  assert.equal(game.pendingPoints, 50);
  const result = game.rollRemaining();
  assert.equal(result.bust, true);
  assert.equal(game.turnPoints, 0);
  assert.equal(game.current, 1);
  assert.equal(game.phase, 'awaitRoll');
});

test('volle bak geeft zes nieuwe stenen', () => {
  const game = newGame({ rng: seqRng([1, 1, 1, 5, 5, 5, 2, 2, 2, 3, 3, 3]) });
  game.roll();
  assert.equal(game.pendingPoints, 1500);
  const result = game.rollRemaining();
  assert.equal(result.bust, false);
  assert.equal(game.turnPoints, 1500);
  assert.equal(game.pool.length, 6);
  assert.equal(game.pendingPoints, 500);
});

test('alleen scorende stenen zijn selecteerbaar en minstens één blijft geselecteerd', () => {
  const game = newGame({ rng: seqRng([1, 1, 1, 2, 3, 4]) });
  game.roll();
  assert.equal(game.selected.size, 3);
  assert.equal(game.toggleDie(3), false);
  assert.equal(game.toggleDie(0), true);
  assert.equal(game.selected.size, 2);
  assert.equal(game.toggleDie(0), true);
  assert.equal(game.selected.size, 3);
  game.toggleDie(0);
  game.toggleDie(1);
  assert.equal(game.selected.size, 1);
  assert.equal(game.toggleDie(2), false);
  assert.equal(game.selected.size, 1);
});

test('doel halen start de laatste ronde en hoogste score wint', () => {
  const game = newGame({ rng: seqRng([1, 1, 1, 2, 3, 4]) });
  game.players[0].score = 4900;
  game.roll();
  assert.equal(game.pendingPoints, 1000);
  game.bank();
  assert.equal(game.players[0].score, 5900);
  assert.equal(game.finalRound, true);
  assert.equal(game.finalRoundRemaining, 1);
  assert.equal(game.current, 1);
  game.players[1].score = 100;
  game.roll();
  game.bank();
  assert.equal(game.phase, 'gameOver');
  assert.deepEqual(game.winners, [0]);
});

test('gelijkspel leidt tot playoff tussen de koplopers', () => {
  const game = newGame();
  game.players[0].score = 5000;
  game.players[1].score = 5000;
  game.finishGame();
  assert.equal(game.playoff, true);
  assert.equal(game.phase, 'awaitRoll');
  assert.deepEqual([...game.participants].sort(), [0, 1]);
  game.players[0].score = 5100;
  game.finishGame();
  assert.equal(game.phase, 'gameOver');
  assert.deepEqual(game.winners, [0]);
});

test('blijft het na de playoff gelijk, dan is er gedeelde winst', () => {
  const game = newGame();
  game.players[0].score = 5000;
  game.players[1].score = 5000;
  game.finishGame();
  game.finishGame();
  assert.equal(game.phase, 'gameOver');
  assert.deepEqual(game.winners.sort(), [0, 1]);
});

test('lastRoll bevat de afdobbelworp na afdobben aan het begin van een beurt', () => {
  const game = newGame({ rng: seqRng([2, 3, 4, 6, 2, 3]) });
  const result = game.roll();
  assert.equal(result.bust, true);
  assert.deepEqual(game.lastRoll, [2, 3, 4, 6, 2, 3]);
  assert.equal(game.current, 1);
});

test('lastRoll bevat de afdobbelworp na afdobben midden in een beurt', () => {
  const game = newGame({ rng: seqRng([1, 1, 2, 3, 4, 6, 2, 3, 4, 6]) });
  game.roll();
  const result = game.rollRemaining();
  assert.equal(result.bust, true);
  assert.deepEqual(game.lastRoll, [2, 3, 4, 6]);
  assert.equal(game.turnPoints, 0);
  assert.equal(game.current, 1);
});

test('computer kiest een geldige actie', () => {
  const game = newGame({ rng: seqRng([1, 1, 2, 3, 4, 6]) });
  assert.equal(aiChooseAction(game), 'roll');
  game.roll();
  assert.equal(aiChooseAction(game), 'roll');
  game.turnPoints = 5000;
  const action = aiChooseAction(game, () => 0.99);
  assert.ok(action === 'bank' || action === 'roll');
  game.phase = 'gameOver';
  assert.equal(aiChooseAction(game), null);
});
