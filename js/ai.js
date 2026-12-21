export function aiChooseAction(game, rng = Math.random) {
  if (game.phase === 'awaitRoll') return 'roll';
  if (game.phase !== 'awaitDecision') return null;
  if (!game.canBank) return 'roll';

  const total = game.turnTotal;
  const left = game.diceLeft;
  if (left === 0) {
    return total >= 6000 ? 'bank' : 'roll';
  }

  const risk = Math.pow(2 / 3, left);
  const projected = game.currentPlayer.score + total;
  const bestOther = Math.max(
    ...game.players.filter((player) => player.id !== game.currentPlayer.id).map((player) => player.score),
  );
  const behind = projected < bestOther;

  if (total >= 3000) return 'bank';
  if (!behind && total >= 1000 && risk >= 0.2) return 'bank';
  if (risk * total < 150 && total >= 400) return 'bank';
  if (behind && total >= 350 && risk < 0.12) return 'roll';
  return rng() < 0.3 ? 'bank' : 'roll';
}
