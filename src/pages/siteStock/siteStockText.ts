export const piecesText = (n: number): string =>
  `${n.toLocaleString('en-IN')} ${n === 1 ? 'piece' : 'pieces'}`;
