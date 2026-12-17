import { canonicalSongMeaningKey } from "@/lib/songMeanings";

export type SongCardPower = { name: string; description: string };
export type SongCardText = { oneLiner: string; powers: readonly [SongCardPower, SongCardPower] };

/** Artist-approved card one-liners and powers. Acoustic, remix and other
 * parenthesized versions inherit the original song's entry. Song meanings are
 * separate: see lib/songMeanings.ts. The cards table stores the same text. */
const SONG_CARDS: Record<string, SongCardText> = {
  "A LITTLE SOUL": {
    oneLiner: "Even the smallest souls can have the biggest hearts.",
    powers: [
      { name: "Astral Bond", description: "Connects two souls through an invisible force that no barrier can break." },
      { name: "Everglow", description: "A tiny soul radiates enough warmth to melt even the coldest hearts." },
    ],
  },
  "ALMOST HUMAN": {
    oneLiner: "How human do you have to be to matter?",
    powers: [
      { name: "Alien Sense", description: "Picks up feelings in creatures whose language you’ve never understood." },
      { name: "Soulwave", description: "Tunes into the emotional frequency shared by every living being, regardless of its form." },
    ],
  },
  "ALONE": {
    oneLiner: "Lost in a sea of strangers under the city’s glittering glow.",
    powers: [
      { name: "Echo of Silence", description: "Amplifies the emptiness of feeling alone in a crowded world." },
      { name: "Inner Demon", description: "Unleashes the shadows that live within, manifesting fear, doubt, and sorrow into physical form." },
    ],
  },
  "ALWAYS ON MY MIND": {
    oneLiner: "Some voices never fade — they just guide you from within.",
    powers: [
      { name: "Northern Star", description: "Uses the memory of someone you love to guide you through darkness." },
      { name: "Memory Loop", description: "You run through my mind like a melody that never fades." },
    ],
  },
  "AM I PRETTY WHEN I CRY?": {
    oneLiner: "You were never the problem — you just couldn’t see it yet.",
    powers: [
      { name: "Glass Stare", description: "Reveals the distorted reflection created by your own insecurities." },
      { name: "Inner Glow", description: "Breaks through insecurity, revealing a quiet, undeniable self-worth beneath the surface." },
    ],
  },
  "AMERICAN DREAM": {
    oneLiner: "The American Dream isn’t where we live — it’s where our dreams go to die.",
    powers: [
      { name: "Cubicle Coffin", description: "Traps imagination inside the walls of a predetermined life." },
      { name: "Golden Handcuffs", description: "Shines like gold, fits like a trap." },
    ],
  },
  "BABY": {
    oneLiner: "A chaotic, messy, romantic ride through the magic of a first date.",
    powers: [
      { name: "Heartbreak", description: "Unleashes the overwhelming emotions of losing your first love." },
      { name: "Fireworks", description: "Explodes in colors, heat, and hope — then disappears into smoke." },
    ],
  },
  "BAD IDEA": {
    oneLiner: "I knew how it would end, and I’d choose you all over again.",
    powers: [
      { name: "Magnetic Kiss", description: "Reverses the force pulling two people apart, making every goodbye bring them closer." },
      { name: "Loveblind", description: "Transforms every warning sign into another reason to fall in love." },
    ],
  },
  "BE MY BEE": {
    oneLiner: "You buzzed like love on a first date… but the sting brought you back to Earth.",
    powers: [
      { name: "Sting of Love", description: "Reveals the painful truth hidden beneath a sweet illusion." },
      { name: "Whiskey Kiss", description: "Whiskey on your lips, fire in your chest, and one kiss away from regret." },
    ],
  },
  "BLUE": {
    oneLiner: "You were the match to ignite the ash in my heart.",
    powers: [
      { name: "Cold Spark", description: "Rekindles the warmth you still feel for someone you’ve already let go." },
      { name: "Frozen Pulse", description: "A heartbeat trapped beneath the ice." },
    ],
  },
  "BRAIN FREEZE": {
    oneLiner: "A rush of emotion and chaos from chasing summer highs.",
    powers: [
      { name: "Bass Blast", description: "Releases an explosive shockwave of excitement and energy." },
      { name: "Freeze Ray", description: "Hits fast and cold, freezing everything in a moment of overstimulation." },
    ],
  },
  "CHEERLEADER": {
    oneLiner: "Wanting the person you love most to be cheering in the crowd.",
    powers: [
      { name: "Empty Stands", description: "Manifests the absence of the person you hoped would believe in you." },
      { name: "Blind Faith", description: "Generates strength from the belief you have to carry alone." },
    ],
  },
  "CHUCKS ON": {
    oneLiner: "Chucks on. I’ll figure out the rest on the way.",
    powers: [
      { name: "Green Lights", description: "Turns every light green the second your Chucks hit the pavement." },
      { name: "Uncharted", description: "Every step reveals a new part of the world you haven't explored." },
    ],
  },
  "COLLIDE": {
    oneLiner: "Two souls crash into each other in a cosmic dance of fate.",
    powers: [
      { name: "Cosmic Clash", description: "Generates an explosion of energy when two destined souls collide." },
      { name: "Magnetic Soul", description: "Draws you in like gravity — no escape, no reason." },
    ],
  },
  "COLORS OF OUR HOME": {
    oneLiner: "A journey from isolation to connection in a world full of color.",
    powers: [
      { name: "Sunset Glow", description: "Restores warmth and color to a world that has faded." },
      { name: "Aurora Bow", description: "Harnesses radiant energy into blooming flowers made of light." },
    ],
  },
  "COPYCAT": {
    oneLiner: "You can steal my song, but you can’t steal my soul.",
    powers: [
      { name: "Counterfeit", description: "Replicates the appearance of anything but fails to capture its essence." },
      { name: "Original Spark", description: "Creates something extraordinary from memories and feelings that belong uniquely to you." },
    ],
  },
  "DON'T EAT THE HOMIES": {
    oneLiner: "You’d think twice if you knew their names.",
    powers: [
      { name: "Animal Instinct", description: "Awakens the ability to recognize a friend in any living creature." },
      { name: "Wake-Up Call", description: "Shatters the invisible divide between the animals we love and the animals we overlook." },
    ],
  },
  "EMO GIRL": {
    oneLiner: "You don’t choose chaos — it chooses you.",
    powers: [
      { name: "Magnetic Damage", description: "Generates an irresistible attraction to beautiful chaos." },
      { name: "Chaos Loop", description: "Pulls you back in every time you try to leave." },
    ],
  },
  "FEELING THIS": {
    oneLiner: "When chaos feels like connection, and that’s enough for tonight.",
    powers: [
      { name: "Faded Smile", description: "Conceals emotional uncertainty beneath a moment of euphoria." },
      { name: "Passion Fog", description: "A steamy rush of emotion that clouds all logic." },
    ],
  },
  "GAME BOY HEART": {
    oneLiner: "A nostalgic escape into an 8-bit dreamworld where your heart lives free.",
    powers: [
      { name: "Heartlink", description: "Connects your present self to the imagination of your childhood." },
      { name: "Pixel Pulse", description: "Sends shockwaves of joy through time and memory." },
    ],
  },
  "HAPPY MEAL": {
    oneLiner: "The brightest smiles often hide the darkest truths.",
    powers: [
      { name: "Caged Dreams", description: "Exposes the hidden suffering behind manufactured happiness." },
      { name: "Plastic Smile", description: "Makes every lie look comforting." },
    ],
  },
  "HOLY": {
    oneLiner: "Heaven isn't a place. It's who you're with.",
    powers: [
      { name: "Divine Touch", description: "Releases celestial energy through a single moment of intimacy." },
      { name: "Halo Effect", description: "Transforms ordinary moments into something sacred." },
    ],
  },
  "HOME": {
    oneLiner: "A journey through the stars to fill the void — only to find home was within all along.",
    powers: [
      { name: "Solar Drift", description: "Travels through distant galaxies in search of belonging." },
      { name: "Crash Landing", description: "Brings a wandering soul back to itself, where healing begins." },
    ],
  },
  "HOUSE PARTY": {
    oneLiner: "A crowded room, an unspoken crush, and the quiet realization that we’re all aliens in disguise.",
    powers: [
      { name: "Lucid Dream", description: "Transports you into a dreamworld where unspoken feelings become reality." },
      { name: "Human Camouflage", description: "Allows an alien soul to blend into human society without revealing its true identity." },
    ],
  },
  "HOW TO LOVE": {
    oneLiner: "No one ever really teaches you how to love.",
    powers: [
      { name: "Heart Restore", description: "Restores a wounded heart's ability to experience love without fear." },
      { name: "Trust Fall", description: "Opens the parts of a heart that have been closed off by fear." },
    ],
  },
  "I LIKE ME BETTER": {
    oneLiner: "You didn't complete me — you reminded me who I was.",
    powers: [
      { name: "Heart Sync", description: "Synchronizes two hearts without sacrificing their individuality." },
      { name: "True Colors", description: "Reveals your authentic self." },
    ],
  },
  "I MIGHT FALL IN LOVE WITH YOU": {
    oneLiner: "Falling into warm sweaters, slow mornings, and a love that feels like home.",
    powers: [
      { name: "Vinyl Spin", description: "Replays the little moments that make falling in love feel timeless." },
      { name: "Cozy Armor", description: "Wraps you in warmth, making the world feel a little less heavy." },
    ],
  },
  "I WOULD DIE FOR YOUR LOVE": {
    oneLiner: "You didn’t love me back, and I loved you more for it.",
    powers: [
      { name: "Fatal Devotion", description: "Reveals the danger of placing someone else's happiness above your own." },
      { name: "Heart Override", description: "Pushes love past its limits, blurring the line between devotion and losing yourself." },
    ],
  },
  "I'M ON VACATION": {
    oneLiner: "The world can wait a little longer.",
    powers: [
      { name: "Forever Young", description: "Temporarily suspends the responsibilities of growing up." },
      { name: "Wild Spirit", description: "Embraces chaos as freedom, not avoidance." },
    ],
  },
  "KID FOREVER": {
    oneLiner: "Live fearlessly in the land your daydreams call home.",
    powers: [
      { name: "Bubble Shield", description: "Protects childhood imagination from the pressures of adulthood." },
      { name: "Giggle", description: "Releases laughter that defies the rules of growing up." },
    ],
  },
  "LETTING GO": {
    oneLiner: "Letting go of expectations — theirs and yours — to finally be free.",
    powers: [
      { name: "Release Grip", description: "Breaks the invisible chains of other people's expectations." },
      { name: "Moonlit Howl", description: "A scream into the night that turns fear into power." },
    ],
  },
  "LIKE THIS": {
    oneLiner: "Nothing changed about the city. Everything changed about the night.",
    powers: [
      { name: "Dimension Shift", description: "Transports two people into a dimension where nothing exists except each other." },
      { name: "Time Warp", description: "Stretches a single night into an eternity." },
    ],
  },
  "LITTLE BLACK HEART": {
    oneLiner: "Are you afraid to live or afraid to die?",
    powers: [
      { name: "Shut Down", description: "Forms an emotional barrier around a heart afraid of being vulnerable." },
      { name: "Black Opium", description: "Casts a mysterious curse that leaves another heart under its spell." },
    ],
  },
  "LOST IN BERMUDA": {
    oneLiner: "The best adventures begin when you stop needing a destination.",
    powers: [
      { name: "Leap of Faith", description: "Opens a portal into the unknown, powered entirely by trust." },
      { name: "Heart Compass", description: "Love becomes your only direction." },
    ],
  },
  "LOVE AT FIRST SWIPE": {
    oneLiner: "Out of the whole damn world, I found you.",
    powers: [
      { name: "Heart Algorithm", description: "Finds an unexpected connection among millions of possibilities." },
      { name: "Digital Destiny", description: "Transforms a passing swipe into a moment that changes everything." },
    ],
  },
  "LOVE ME": {
    oneLiner: "If I gave it all away for the dream and never made it — would you still love me?",
    powers: [
      { name: "Unwritten Vow", description: "Reveals the strength of a love that exists without guarantees." },
      { name: "Bare Soul", description: "Allows the world to see you exactly as you are." },
    ],
  },
  "MAKE BELIEVE": {
    oneLiner: "It becomes real the moment you believe it is.",
    powers: [
      { name: "Dream State", description: "Enters a realm where imagination exists without limitations." },
      { name: "Reality Bend", description: "Reshapes reality through the power of belief." },
    ],
  },
  "MR. BRIGHTSIDE": {
    oneLiner: "When love turns to doubt and every glance feels like betrayal.",
    powers: [
      { name: "Eager Eyes", description: "Magnifies every detail through the distorted lens of jealousy." },
      { name: "Kiss of Betrayal", description: "Lingers like perfume and paranoia. Strikes when trust breaks." },
    ],
  },
  "MY MOM THINKS I'M FAMOUS": {
    oneLiner: "I haven’t topped the charts, but I’m still number one in my mom’s car.",
    powers: [
      { name: "Fame Beam", description: "Transforms an undiscovered artist into a global superstar in the eyes of everyone it touches." },
      { name: "Invincibility", description: "Harnesses a mother’s unconditional belief, making you immune to doubt, criticism, and rejection." },
    ],
  },
  "OCEAN GIRL": {
    oneLiner: "A love that moves like the sea — you let go and trust it to always come back to you.",
    powers: [
      { name: "Heartwave", description: "Generates tidal energy from the natural rhythm of love and distance." },
      { name: "Ocean Eyes", description: "A stare as deep and endless as the sea. You can’t look away." },
    ],
  },
  "PARIS": {
    oneLiner: "A love affair with self-destruction — poison dressed up as romance.",
    powers: [
      { name: "Kiss of Betrayal", description: "Conceals heartbreak beneath the beauty of romance." },
      { name: "Heroin Heart", description: "Creates an intoxicating illusion of love that hides its destructive nature." },
    ],
  },
  "PINK MOON": {
    oneLiner: "Lost in the static, the pink moon guides me home.",
    powers: [
      { name: "Static Dream", description: "Traps consciousness between reality and emotional numbness." },
      { name: "Color Blind", description: "Drains the world of color until everything hums in shades of gray." },
    ],
  },
  "PLAY HOUSE": {
    oneLiner: "We built a home before we knew how to live in it.",
    powers: [
      { name: "House Lights", description: "Lights every window in the dollhouse. From the street, it looks like you’ve figured everything out." },
      { name: "No Script", description: "Takes away the lines you’ve been saying for each other. The next thing you say has to be yours." },
    ],
  },
  "PLAYDOUGH": {
    oneLiner: "The world can shape you, but only you decide what you become.",
    powers: [
      { name: "Shape Shift", description: "Transforms into any imaginable form, refusing to be confined to a single identity." },
      { name: "Break the Mold", description: "Shatters the shape you were given and puts the pieces back in your hands." },
    ],
  },
  "POKÉMON": {
    oneLiner: "Some dreams don’t fade — they evolve with you.",
    powers: [
      { name: "Adventure Pulse", description: "Awakens the courage to explore an unfamiliar world." },
      { name: "Spirit Badge", description: "Proof you kept going when no one believed." },
    ],
  },
  "SOMEBODY TO LOVE": {
    oneLiner: "You want to give real love — not the kind they expect, but the kind you know. Too bad they’re not the one.",
    powers: [
      { name: "A Dozen Tulips", description: "Summons a bouquet carrying all the love you have yet to give." },
      { name: "Love Signal", description: "Sends a signal that cuts through silence — raw, real, and unanswered." },
    ],
  },
  "SOMEBODY TOO": {
    oneLiner: "There’s a whole life in the eyes looking back at you.",
    powers: [
      { name: "Soul Swap", description: "Lets you experience life through the eyes of another living creature." },
      { name: "Invisibility", description: "Reveals the lives the world fails to notice." },
    ],
  },
  "STUDIO": {
    oneLiner: "One life. One shot. Dream bigger than this world.",
    powers: [
      { name: "Zero Gravity", description: "Removes the weight of reality, allowing imagination to float freely." },
      { name: "Shooting Star", description: "Make a wish. Chase it farther than you dreamed." },
    ],
  },
  "SUGAR, WE'RE GOING DOWN": {
    oneLiner: "It was real to me — even if it wasn’t to you.",
    powers: [
      { name: "Hidden Crush", description: "Conceals an overwhelming attraction beneath apparent indifference." },
      { name: "Spiral Love", description: "Creates a one-sided love that pulls deeper the more you fight it." },
    ],
  },
  "SUPERSTAR": {
    oneLiner: "You don’t need the world to see you to know you shine.",
    powers: [
      { name: "Star Vision", description: "Reveals the extraordinary potential someone has yet to discover within themselves." },
      { name: "Supernova", description: "Unleashes years of hidden potential in a single, brilliant moment of self-belief." },
    ],
  },
  "THREE CHEERS FOR FIVE YEARS": {
    oneLiner: "We were already nostalgic before it was over.",
    powers: [
      { name: "Memory Lock", description: "Preserves the moments of a love that no longer exists." },
      { name: "Future Fade", description: "Makes the life you once imagined quietly disappear." },
    ],
  },
  "TIDE IN": {
    oneLiner: "I looked around the room and saw the life I used to wish for.",
    powers: [
      { name: "High Tide", description: "Brings everything you've been working toward within reach." },
      { name: "Dream Current", description: "Carries you into the life you once imagined." },
    ],
  },
  "TIENES UN AMIGO": {
    oneLiner: "No galaxy too far, no accent too strong — friendship always finds a way.",
    powers: [
      { name: "Cosmic Hug", description: "Transmits the warmth of friendship across any distance." },
      { name: "Echolink", description: "Sends a signal so strong it echoes across galaxies and hearts." },
    ],
  },
  "WE'RE JUST FRIENDS": {
    oneLiner: "Unspoken feelings blur the lines between friendship and something more.",
    powers: [
      { name: "Friendzone", description: "Creates an invisible barrier between friendship and romance." },
      { name: "Mixed Signal Shock", description: "Zaps both hearts with confusion — nobody knows if it’s love or friendship." },
    ],
  },
  "WHAT'S MY AGE AGAIN?": {
    oneLiner: "Growing older was never the same as growing up.",
    powers: [
      { name: "Age Glitch", description: "Temporarily suspends the rules of adulthood." },
      { name: "Forever Twenty-Three", description: "Restores the freedom of not having everything figured out." },
    ],
  },
  "WHO TAUGHT YOU TO LOVE?": {
    oneLiner: "Some things the heart knows without ever being taught.",
    powers: [
      { name: "First Breath", description: "Awakens the instinct to love that exists within us from the beginning of life." },
      { name: "Wild Heart", description: "Allows affection to transcend the boundaries of species, instinct, and understanding." },
    ],
  },
  "WOW NO COW": {
    oneLiner: "A little less moo, a little more you.",
    powers: [
      { name: "Oat Power", description: "Draws energy from an unexpected plant-powered source." },
      { name: "Pasture Pass", description: "Gives the cows a day off and changes the rules of the game." },
    ],
  },
  "YOU FEEL IT": {
    oneLiner: "You can look away — but you still feel it.",
    powers: [
      { name: "Awakening Surge", description: "Releases a wave of emotional awareness that breaks through indifference." },
      { name: "Shared Pulse", description: "Connects all living beings through feeling." },
    ],
  },
};

const cardsByKey = new Map(Object.entries(SONG_CARDS).map(([title, card]) => [canonicalSongMeaningKey(title), card]));

export function songCardText(title: string): SongCardText | null {
  return cardsByKey.get(canonicalSongMeaningKey(title)) || null;
}
