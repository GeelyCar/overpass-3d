// Game data: cars, colours, tracks, modes.

export const CARS = [
  { id: 'kinan', n: 'Kinan Thunder', d: "Kinan's supercar: lightning fast and tough", top: 74, acc: 17, grip: 1.1, nos: 1.15, cost: 0, body: 'super',
    plate: 'KINAN', decal: 'bolt', look: { paint: 6, rim: 1, glow: 1, stripe: 1 } },
  { id: 'diala', n: 'Diala Star', d: "Diala's sports car: quick, nimble and shiny", top: 72, acc: 16.5, grip: 1.16, nos: 1.15, cost: 0, body: 'coupe',
    plate: 'DIALA', decal: 'stars', look: { paint: 9, rim: 6, glow: 2, stripe: 0 } },
  { id: 'kestrel', n: 'Kestrel 180', d: 'Light hatchback, easy to drive', top: 62, acc: 13, grip: 1.15, nos: 0.9, cost: 0, body: 'hatch' },
  { id: 'corsair', n: 'Corsair GT', d: 'Balanced sports coupe', top: 68, acc: 14.5, grip: 1.05, nos: 1.0, cost: 0, body: 'coupe' },
  { id: 'bison', n: 'Bison V8', d: 'Muscle car: brutal launch, heavy in bends', top: 71, acc: 17, grip: 0.93, nos: 1.0, cost: 6000, body: 'muscle' },
  { id: 'falcon', n: 'Dune Falcon', d: 'Wide 4x4: keeps its speed off the road', top: 66, acc: 15, grip: 1.02, nos: 1.1, cost: 9000, body: 'suv', off: 1 },
  { id: 'vortex', n: 'Vortex R', d: 'Mid-engine racer with sharp handling', top: 76, acc: 17.5, grip: 1.12, nos: 1.1, cost: 16000, body: 'super' },
  { id: 'phantom', n: 'Phantom X', d: 'Hypercar: fastest car in the game', top: 83, acc: 19.5, grip: 1.08, nos: 1.25, cost: 28000, body: 'hyper' },
];

export const PAINTS = [
  ['Racing red', '#d7261e'], ['Sunburst', '#ff8a00'], ['Taxi yellow', '#ffd400'], ['Lime', '#7ccf1f'],
  ['Racing green', '#0f6b3a'], ['Teal', '#0aa5a5'], ['Electric blue', '#1e6bff'], ['Midnight', '#1b2340'],
  ['Purple', '#7a2fd0'], ['Hot pink', '#ff3d9a'], ['Pearl white', '#eef1f5'], ['Gunmetal', '#4a5058'],
  ['Matte black', '#141518'], ['Gold', '#c9a227'], ['Lavender', '#b58cff'], ['Baby blue', '#7cc4ff'],
];
export const RIMS = [['Silver', '#c9ced6'], ['Black', '#1a1a1a'], ['Gold', '#d4a62a'], ['Bronze', '#9a6a3a'], ['Red', '#c41e1e'], ['Blue', '#2a6cff'], ['White', '#f4f4f4'], ['Pink', '#ff7ac4']];
export const GLOWS = [['Off', null], ['Cyan', '#00e5ff'], ['Magenta', '#ff2bd6'], ['Green', '#39ff6a'], ['Orange', '#ff8a00'], ['White', '#ffffff']];
export const STRIPES = ['None', 'Twin stripes', 'Side stripe'];

export const UPG = [
  { k: 'eng', n: 'Engine', d: 'Top speed and acceleration' },
  { k: 'tyre', n: 'Tyres', d: 'More grip in corners' },
  { k: 'nos', n: 'Nitro', d: 'Bigger and faster-filling nitro' },
];
export const UPG_COST = [2500, 5000, 9000];

export const MODES = [
  { id: 'race', n: 'Street race', d: 'Beat the rivals over several laps' },
  { id: 'time', n: 'Time trial', d: 'Set your fastest lap, alone on the road' },
  { id: 'police', n: 'Police escape', d: 'Finish the laps without getting busted' },
  { id: 'free', n: 'Free drive', d: 'Cruise with no timer' },
];

// Track control points are [x, z, y] in metres. The loop is closed automatically.
export const TRACKS = [
  {
    id: 'downtown', n: 'Downtown', d: 'Fast city blocks with long straights', theme: 'city',
    pts: [[0, 0, 0], [0, -420, 0], [60, -520, 0], [260, -540, 0], [380, -480, 0], [420, -300, 0], [560, -230, 0], [720, -260, 0],
      [800, -120, 0], [760, 60, 0], [600, 120, 0], [420, 90, 0], [300, 200, 0], [140, 230, 0], [30, 150, 0]],
  },
  {
    id: 'canyon', n: 'Desert canyon', d: 'Sweeping bends between red rocks', theme: 'desert',
    pts: [[0, 0, 0], [-40, -300, 4], [80, -560, 10], [330, -640, 14], [520, -520, 8], [480, -320, 2], [650, -180, 6],
      [700, 80, 12], [520, 260, 6], [300, 200, 2], [200, 380, 0], [20, 340, 0], [-80, 160, 0]],
  },
  {
    id: 'coast', n: 'Coast road', d: 'Palm-lined seafront with fast curves', theme: 'coast',
    pts: [[0, 0, 0], [20, -350, 0], [120, -620, 3], [260, -760, 6], [380, -620, 4], [360, -380, 2], [420, -180, 0],
      [400, 120, 0], [300, 330, 2], [120, 420, 4], [-40, 300, 2], [-60, 140, 0]],
  },
  {
    id: 'alpine', n: 'Alpine pass', d: 'Climbing hairpins in the snowy mountains', theme: 'alpine',
    pts: [[0, 0, 0], [0, -260, 14], [90, -460, 34], [260, -500, 52], [330, -360, 64], [220, -260, 70], [240, -110, 62],
      [420, -60, 48], [480, 140, 30], [320, 260, 18], [140, 220, 8], [40, 120, 2]],
  },
  {
    id: 'neon', n: 'Neon city', d: 'Tight night circuit under neon towers', theme: 'neon', night: 1,
    pts: [[0, 0, 0], [0, -300, 0], [140, -380, 0], [300, -300, 0], [300, -150, 0], [460, -110, 0], [560, 40, 0],
      [460, 200, 0], [260, 160, 0], [180, 280, 0], [40, 260, 0], [-60, 130, 0]],
  },
];

export const TIMES = ['Day', 'Sunset', 'Night'];
export const WEATHER = ['Clear', 'Rain', 'Fog'];
export const DIFF = ['Easy', 'Normal', 'Hard'];
export const TRAFFIC = ['Off', 'Light', 'Heavy'];

export const RIVAL_NAMES = ['Rook', 'Viper', 'Nova', 'Blaze', 'Ghost', 'Kira', 'Duke'];
