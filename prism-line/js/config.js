// World units: the course is 400 wide; y grows upward (the direction you travel).
export const WORLD_W = 400;
export const TRACK_W = 120;         // track (paper) width
export const DOT_R = 14;            // drawn dot radius
export const HIT_R = 9;             // forgiving collision radius
export const GRID = 34;            // one letter-grid unit across, in world units
export const GRID_Y = 19;          // and up: letters are squat enough to see whole on screen
export const LETTER_X = 30;        // left edge of the 10-unit letter box
export const LINK = 300;            // connector length between letters
export const BEAT = 100;            // hazards run on a distance clock: one beat per 100 units travelled
export const SHOT_SPEED = 120;      // cannon shots, units per beat
export const SAW_R = 21;
export const SPEED_A = 240;         // units/s on the first letter
export const SPEED_STEP = 7;        // + per letter cleared
export const SPEED_MAX = 470;
export const RIDE_PULL = 260;       // how fast a released dot settles onto a rail (units/s)

export const INK = {
  paper: '#f2ebdd',
  paperShade: '#e4dac6',
  wall: '#202a45',
  wallDot: '#2b375a',
  ink: '#151b2e',
  orange: '#ff6a2b',
  blue: '#1d7fd6',
  pink: '#ff3f8e',
  yellow: '#ffd23f',
  yellowDeep: '#e0a21a',
};
export const AHEAD = 300;           // how far ahead of the scroll line you can drag the dot
export const BEHIND = 110;          // and how far behind it
