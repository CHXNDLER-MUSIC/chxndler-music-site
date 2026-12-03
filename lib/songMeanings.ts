/** Canonical, artist-approved song meanings. Version titles inherit their
 * original song's line; keep this catalog free of title-generated guesses. */
const SONG_MEANINGS: Record<string, string> = {
  "almost human": "Questioning what makes us human when other living beings share our capacity to feel, suffer and love.",
  "alone": "Feeling completely alone in a city surrounded by millions of people.",
  "always on my mind": "Being unable to escape the thoughts and memories of someone who never seems to leave your mind.",
  "am i pretty when i cry": "Confronting our insecurities and the impossible standards of beauty we place upon ourselves.",
  "american dream": "Chasing the life we've been taught to dream of while questioning society's definition of success.",
  "baby": "Experiencing the intensity of first love and the heartbreak of losing someone you thought would be yours forever.",
  "bad idea": "Knowing someone is bad for you but being unable to resist how good it feels to be with them.",
  "be my bee": "Falling for who you thought someone was, only to discover their true colors and get stung in the end.",
  "blue": "Caring deeply about someone who is always hurting while accepting that you no longer want to be with them.",
  "brain freeze": "Being so overwhelmed by your feelings for someone that you can no longer think straight.",
  "cheerleader": "Chasing your dreams and wanting nothing more than for the people closest to you to believe in you.",
  "chucks on": "Lacing up your shoes, embracing life's challenges and finding the courage to chase your dreams.",
  "collide": "Two people from different worlds unexpectedly crossing paths and changing the course of each other's lives.",
  "colors of our home": "Discovering how sharing life with someone you love brings color into your world and makes you feel fearless.",
  "copycat": "Realizing that someone can steal your art, but they can never steal the imagination or soul behind it.",
  "don't eat the homies": "Challenging the contradiction between calling animals our friends and treating them as food.",
  "emo girl": "Falling for someone whose alternative style and rebellious spirit make them impossible to resist.",
  "feeling this": "A chaotic, fleeting sexual encounter that leaves a lasting impression.",
  "game boy heart": "Wanting to escape adulthood and live inside the magical world of Pokémon, where childhood never has to end.",
  "happy meal": "Challenging McDonald's and the illusion of happiness it sells while exposing the darker reality behind the packaging.",
  "holy": "Experiencing a connection so powerful that falling in love feels like a religious experience.",
  "home": "Searching for someone to fill the emptiness inside you before realizing that finding home begins with yourself.",
  "house party": "Feeling like an alien in a room full of people while searching for someone who understands you.",
  "how to love": "Exploring how past emotional wounds can make it difficult to recognize and accept genuine love.",
  "i like me better": "Falling in love with the version of yourself that comes alive when you're with the right person.",
  "i might fall in love with you": "Discovering love in life's ordinary moments, shared vulnerability and the joy of being kids together.",
  "i would die for your love": "Experiencing a love so consuming that the line between devotion and losing yourself begins to disappear.",
  "i'm on vacation": "Escaping the demands of everyday life and giving yourself permission to exist without expectations.",
  "kid forever": "Refusing to trade childhood wonder for the conventional adult life everyone expects you to live.",
  "letting go": "Releasing the expectations of society, family, friends and yourself to live freely and without fear of being seen.",
  "like this": "An unexpected encounter in an elevator at three in the morning that turns an ordinary night into something worth holding onto.",
  "little black heart": "Wanting to open yourself up to love again but being afraid to feel after teaching your heart not to care.",
  "lost in bermuda": "Finding freedom in getting lost and embracing the journey without worrying about the destination.",
  "love at first swipe": "Searching for genuine human connection in a world where falling in love begins with a swipe.",
  "love me": "Wondering whether someone would still love you if none of your dreams came true and you never became somebody extraordinary.",
  "make believe": "Finding comfort in an imaginary world when reality doesn't feel like somewhere you belong.",
  "mr brightside": "Being consumed by jealousy and the painful scenarios your imagination creates when you fear losing someone.",
  "my mom thinks i'm famous": "Chasing fame in a world that barely knows your name while your mom already believes you're a superstar.",
  "ocean girl": "Falling for someone as beautiful, unpredictable and impossible to hold as the ocean itself.",
  "paris": "Falling in love with the fantasy of a perfect romance while ignoring the destructive reality of the relationship.",
  "pink moon": "Spiraling through addiction and emotional numbness before finding an unexpected connection that makes you want to try again.",
  "play house": "Playing pretend at love and adulthood while trying to build a life neither person truly knows how to live.",
  "playdough": "Allowing yourself to be molded by the expectations of others while struggling to discover who you really are.",
  "pokemon": "Holding onto the childhood imagination that once made the world feel full of magic, adventure and endless possibilities.",
  "somebody to love": "Realizing that loving someone doesn't necessarily mean wanting the same future and continuing to search for a love that feels right.",
  "somebody too": "Seeing life through the eyes of an animal and recognizing that they are somebody, not something.",
  "studio": "Finding refuge from the outside world in a space where imagination comes alive and you can be entirely yourself.",
  "sugar were going down": "Navigating unrequited desire, insecurity and the self-destructive need to be wanted.",
  "superstar": "Reminding someone how extraordinary they are and encouraging them to believe in themselves and chase their dreams.",
  "three cheers for five years": "Mourning a broken relationship and struggling to let go of promises you once believed would last forever.",
  "tide in": "Riding the high of watching your dreams come true, smoking weed, partying and living the life you once imagined.",
  "tienes un amigo": "Finding another alien far from home and forming a friendship that transcends distance and time.",
  "we're just friends": "Sharing moments that feel unmistakably like love while pretending you're nothing more than friends.",
  "what's my age again": "Rejecting the expectations of adulthood and embracing the immaturity everyone tells you to outgrow.",
  "who taught you to love": "Questioning whether love is something we're taught or something that naturally connects all living beings.",
  "wow no cow": "Challenging outdated dairy culture and celebrating oat milk as the cooler, kinder alternative to cow's milk.",
  "you feel it": "Experiencing an undeniable, unspoken connection with someone and wondering whether they feel it too.",
};

export function canonicalSongMeaningKey(value: string): string {
  const normalized = value.trim().replace(/[’‘ʼ`']/g, "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  return normalized.replace(/\s+\([^)]*\)\s*$/, "").replace(/[^a-z0-9]+/g, " ").trim().replace(/\s+/g, " ");
}

const normalizedMeanings = new Map(Object.entries(SONG_MEANINGS).map(([title, meaning]) => [canonicalSongMeaningKey(title), meaning]));

export function canonicalSongMeaning(value: string): string | null {
  return normalizedMeanings.get(canonicalSongMeaningKey(value)) || null;
}

export function allCanonicalSongMeanings(): Readonly<Record<string, string>> {
  return SONG_MEANINGS;
}
