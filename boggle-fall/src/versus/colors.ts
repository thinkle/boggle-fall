/* One per seat, all dark enough to read as text on white */
export const PLAYER_COLORS = [
  "#076b78", "#b3134f", "#5b3cc4", "#8a5a00",
  "#1d6b2c", "#c23b00", "#1553b0", "#8b1a8f",
  "#5f6b00", "#a11212", "#3d4f5c", "#006b5a",
  "#7a3b12", "#4a2a80", "#b0287c", "#2f2f2f",
];

/* As --p0, --p1... for use anywhere below the element it's set on */
export const colorVariables = PLAYER_COLORS.map((c, i) => `--p${i}: ${c}`).join("; ");
