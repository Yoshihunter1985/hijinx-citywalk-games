// Content pools for the Lodge escape room. Every game draws a fresh mix from these.

// RFID props that live in the room (no manual reset: they stay wherever the last team left them)
export const OBJECTS = [
  { id: 'key', e: '🔑', name: 'brass key', riddle: 'I open every door in the Lodge' },
  { id: 'candle', e: '🕯️', name: 'candlestick', riddle: 'I shrink every time I work' },
  { id: 'teapot', e: '🫖', name: 'teapot', riddle: 'I pour at four o\'clock' },
  { id: 'compass', e: '🧭', name: 'compass', riddle: 'I always know the way north' },
  { id: 'glass', e: '🔍', name: 'magnifying glass', riddle: 'I make small clues big' },
  { id: 'quill', e: '🪶', name: 'quill', riddle: 'I write without a pen' },
  { id: 'clock', e: '🕰️', name: 'mantel clock', riddle: 'I have hands but never wave' },
  { id: 'hat', e: '🎩', name: 'top hat', riddle: 'I sit on a gentleman\'s head' },
];

export const BOOKS = [
  { id: 'raven', title: 'The Raven', col: '#b0302a' },
  { id: 'moby', title: 'Moby Dick', col: '#2f5fa8' },
  { id: 'jungle', title: 'The Jungle Book', col: '#2f8a4a' },
  { id: 'treasure', title: 'Treasure Island', col: '#d8a72a' },
  { id: 'dracula', title: 'Dracula', col: '#6b3a8c' },
  { id: 'time', title: 'The Time Machine', col: '#d46a2a' },
];
// symbols carved above the 6 bookcase slots (2 shelves of 3)
export const SLOTS = [
  { s: '☾', name: 'moon' }, { s: '☀', name: 'sun' }, { s: '★', name: 'star' },
  { s: '♛', name: 'crown' }, { s: '⚓', name: 'anchor' }, { s: '♞', name: 'knight' },
];

// brass buttons on the wall panel
export const BUTTONS = [
  { id: 'owl', e: '🦉', name: 'owl' }, { id: 'fox', e: '🦊', name: 'fox' },
  { id: 'stag', e: '🦌', name: 'stag' }, { id: 'bear', e: '🐻', name: 'bear' },
];

// gentleman-animal portraits for the picture screens (the cat in the top hat, and friends)
export const ANIMALS = [
  { id: 'hen', e: '🐔', name: 'hen', title: 'Lady Henrietta' }, { id: 'dog', e: '🐶', name: 'dog', title: 'Sir Barkley' },
  { id: 'cow', e: '🐮', name: 'cow', title: 'Duchess Moo' }, { id: 'pig', e: '🐷', name: 'pig', title: 'Lord Trotter' },
  { id: 'sheep', e: '🐑', name: 'sheep', title: 'Baron Woolsley' }, { id: 'horse', e: '🐴', name: 'horse', title: 'Colonel Mane' },
  { id: 'cat', e: '🐱', name: 'cat', title: 'Master Whiskers' }, { id: 'rabbit', e: '🐰', name: 'rabbit', title: 'Madame Lapin' },
  { id: 'duck', e: '🦆', name: 'duck', title: 'Admiral Quackers' }, { id: 'goat', e: '🐐', name: 'goat', title: 'Professor Billy' },
];

export const SCENES = ['#2b3a2a', '#3a2b22', '#22303a', '#3a2232', '#2e2e3e', '#3a3422'];
