// Quests for When the Mountain Calls. One seed sets exactly one quest, and the
// carved stone in Pine Hollow always tells the truth about it: the target, its
// region, and the gear that opens the way. Nothing here touches the DOM.
export const QUEST_TYPES = ['relic', 'curse', 'beast'];

export const QUESTS = {
  relic: {
    type: 'relic',
    name: 'Recover the Sunstone Relic',
    short: 'Relic',
    targetRegion: 9,
    targetName: 'the Sunstone Relic',
    objective: 'Take the Sunstone Relic from the Summit Shrine (Region 9), then return to Base Camp.',
    clue: 'The Sunstone sleeps in the Summit Shrine, Region 9. The iced stair (Region 7) and the chasm (Region 5) both bar the high pass — pick or rope will open the way. The Blizzard Bowl bites twice as cold — wear fur.',
    doneText: 'The Sunstone is yours. It is warm as a coal in your hand.',
  },
  curse: {
    type: 'curse',
    name: 'Break the Curse of the White Pass',
    short: 'Curse',
    targetRegion: 8,
    targetName: 'the Cursed Cairn',
    objective: 'Carry an ember from the eternal flame (Region 5) to the Cursed Cairn in the Blizzard Bowl (Region 8), then return to Base Camp.',
    clue: 'The curse sits on the cairn in the Blizzard Bowl, Region 8. Only an ember from the eternal flame in The Chasm, Region 5, can break it. The high pass is barred by ice and chasm — pick or rope will open the way.',
    doneText: 'The ember touches the cairn and the curse unravels like smoke.',
  },
  beast: {
    type: 'beast',
    name: 'Drive Out the Beast of the Pass',
    short: 'Beast',
    targetRegion: 9,
    targetName: 'the Beast',
    objective: 'Drive the Beast out of the Summit Shrine (Region 9), then return to Base Camp. Steel alone will not move it — fight it in firelight.',
    clue: 'The Beast nests at the Summit Shrine, Region 9. Steel alone will not move it — drive it into firelight, where it burns like any beast. The high pass is barred by ice and chasm — pick or rope will open the way.',
    doneText: 'The Beast breaks and runs, howling, down into the dark.',
  },
};

/** The quest a seed sets: seed % 3, so the stone and the mountain agree. */
export function questForSeed(seed) {
  return QUESTS[QUEST_TYPES[((seed % 3) + 3) % 3]];
}

/** Lore stones that are not the true clue — flavour, clearly marked as such. */
export const LORE_STONES = {
  5: 'A climber scratched here: "The flame in the Chasm never goes out. Take some with you."',
  7: 'A climber scratched here: "The stair is iced shut in winter. Bring a pick — or walk the long ridge."',
};

export const NPC_LINES = {
  guide: {
    name: 'Old Guide',
    glyph: 'G',
    line: 'Nine regions, one pass, one quest. Read the carved stone in Pine Hollow — it tells the truth. Take this meat; wolves love it more than you.',
    gift: { meat: 2 },
  },
  hermit: {
    name: 'Hermit of the Falls',
    glyph: 'H',
    line: 'The Falls freeze the unwary. Take my spare torch — fire is the only friend up here. Mind the sprites: their touch steals your warmth.',
    gift: { torch: 1 },
  },
  keeper: {
    name: 'Shrine Keeper',
    glyph: 'K',
    line: 'The Shrine remembers every climber. Finish what you came for, then go down — the mountain answers deeds. Take these herbs for the road.',
    gift: { herbs: 2 },
  },
};

export const ENDINGS = {
  victory: {
    title: 'THE MOUNTAIN LETS YOU GO',
    line: 'Quest complete. You walk down out of the snow, and the pass stays quiet behind you.',
  },
  death: {
    title: 'THE MOUNTAIN KEEPS YOU',
    line: 'The snow closes over one more climber.',
  },
  turnback: {
    title: 'YOU TURNED BACK',
    line: 'Alive — but the quest waits for braver feet.',
  },
};
