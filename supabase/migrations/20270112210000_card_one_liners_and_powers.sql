-- Store each song's two powers on its card and sync the approved one-liners.
-- Acoustic and remix cards share the original song's text. Safe to re-run.
begin;

alter table public.cards
  add column if not exists power_1_name text,
  add column if not exists power_1_description text,
  add column if not exists power_2_name text,
  add column if not exists power_2_description text;

update public.cards as card
set description = entry.one_liner,
    power_1_name = entry.power_1_name,
    power_1_description = entry.power_1_description,
    power_2_name = entry.power_2_name,
    power_2_description = entry.power_2_description
from (values
  ('ALWAYS ON MY MIND (ACOUSTIC)', 'Some voices never fade — they just guide you from within.', 'Northern Star', 'Uses the memory of someone you love to guide you through darkness.', 'Memory Loop', 'Traps a familiar soul inside a melody that never fades.'),
  ('ALWAYS ON MY MIND (REMIX)', 'Some voices never fade — they just guide you from within.', 'Northern Star', 'Uses the memory of someone you love to guide you through darkness.', 'Memory Loop', 'Traps a familiar soul inside a melody that never fades.'),
  ('I MIGHT FALL IN LOVE WITH YOU (ACOUSTIC)', 'Falling into warm sweaters, slow mornings, and a love that feels like home.', 'Vinyl Spin', 'Replays the little moments that make falling in love feel timeless.', 'Cozy Armor', 'Wraps you in warmth, making the world feel a little less heavy.'),
  ('LITTLE BLACK HEART', 'Are you afraid to live or afraid to die?', 'Shut Down', 'Forms an emotional barrier around a heart afraid of being vulnerable.', 'Black Opium', 'Casts a mysterious curse that leaves another heart under its spell.'),
  ('ALONE', 'Lost in a sea of strangers under the city’s glittering glow.', 'Echo of Silence', 'Amplifies the emptiness of feeling alone in a crowded world.', 'Inner Demon', 'Unleashes the shadows that live within, manifesting fear, doubt, and sorrow into physical form.'),
  ('ALONE (ACOUSTIC)', 'Lost in a sea of strangers under the city’s glittering glow.', 'Echo of Silence', 'Amplifies the emptiness of feeling alone in a crowded world.', 'Inner Demon', 'Unleashes the shadows that live within, manifesting fear, doubt, and sorrow into physical form.'),
  ('YOU FEEL IT', 'You can look away — but you still feel it.', 'Awakening Surge', 'Releases a wave of emotional awareness that breaks through indifference.', 'Shared Pulse', 'Connects all living beings through feeling.'),
  ('YOU FEEL IT (ACOUSTIC)', 'You can look away — but you still feel it.', 'Awakening Surge', 'Releases a wave of emotional awareness that breaks through indifference.', 'Shared Pulse', 'Connects all living beings through feeling.'),
  ('WHAT''S MY AGE AGAIN?', 'Growing older was never the same as growing up.', 'Age Glitch', 'Temporarily suspends the rules of adulthood.', 'Forever Twenty-Three', 'Restores the freedom of not having everything figured out.'),
  ('AMERICAN DREAM (ACOUSTIC)', 'The American Dream isn’t where we live — it’s where our dreams go to die.', 'Cubicle Coffin', 'Traps imagination inside the walls of a predetermined life.', 'Golden Handcuffs', 'Shines like gold, fits like a trap.'),
  ('ALWAYS ON MY MIND', 'Some voices never fade — they just guide you from within.', 'Northern Star', 'Uses the memory of someone you love to guide you through darkness.', 'Memory Loop', 'Traps a familiar soul inside a melody that never fades.'),
  ('AMERICAN DREAM', 'The American Dream isn’t where we live — it’s where our dreams go to die.', 'Cubicle Coffin', 'Traps imagination inside the walls of a predetermined life.', 'Golden Handcuffs', 'Shines like gold, fits like a trap.'),
  ('OCEAN GIRL (REMIX)', 'A love that moves like the sea — you let go and trust it to always come back to you.', 'Heartwave', 'Generates tidal energy from the natural rhythm of love and distance.', 'Ocean Eyes', 'A stare as deep and endless as the sea. You can’t look away.'),
  ('COLORS OF OUR HOME (ACOUSTIC)', 'A journey from isolation to connection in a world full of color.', 'Sunset Glow', 'Restores warmth and color to a world that has faded.', 'Aurora Bow', 'Harnesses radiant energy into blooming flowers made of light.'),
  ('BE MY BEE (ACOUSTIC)', 'You buzzed like love on a first date… but the sting brought you back to Earth.', 'Sting of Love', 'Reveals the painful truth hidden beneath a sweet illusion.', 'Whiskey Kiss', 'Whiskey on your lips, fire in your chest, and one kiss away from regret.'),
  ('BLUE (ACOUSTIC)', 'You were the match to ignite the ash in my heart.', 'Cold Spark', 'Rekindles the warmth you still feel for someone you’ve already let go.', 'Frozen Pulse', 'A heartbeat trapped beneath the ice.'),
  ('BLUE', 'You were the match to ignite the ash in my heart.', 'Cold Spark', 'Rekindles the warmth you still feel for someone you’ve already let go.', 'Frozen Pulse', 'A heartbeat trapped beneath the ice.'),
  ('HOME', 'A journey through the stars to fill the void — only to find home was within all along.', 'Solar Drift', 'Travels through distant galaxies in search of belonging.', 'Crash Landing', 'Brings a wandering soul back to itself, where healing begins.'),
  ('I LIKE ME BETTER', 'You didn''t complete me — you reminded me who I was.', 'Heart Sync', 'Synchronizes two hearts without sacrificing their individuality.', 'True Colors', 'Reveals your authentic self.'),
  ('WE’RE JUST FRIENDS (DMVRCO Remix)', 'Unspoken feelings blur the lines between friendship and something more.', 'Friendzone', 'Creates an invisible barrier between friendship and romance.', 'Mixed Signal Shock', 'Zaps both hearts with confusion — nobody knows if it’s love or friendship.'),
  ('LITTLE BLACK HEART (ACOUSTIC)', 'Are you afraid to live or afraid to die?', 'Shut Down', 'Forms an emotional barrier around a heart afraid of being vulnerable.', 'Black Opium', 'Casts a mysterious curse that leaves another heart under its spell.'),
  ('LOVE ME', 'If I gave it all away for the dream and never made it — would you still love me?', 'Unwritten Vow', 'Reveals the strength of a love that exists without guarantees.', 'Bare Soul', 'Allows the world to see you exactly as you are.'),
  ('LOVE ME (ACOUSTIC)', 'If I gave it all away for the dream and never made it — would you still love me?', 'Unwritten Vow', 'Reveals the strength of a love that exists without guarantees.', 'Bare Soul', 'Allows the world to see you exactly as you are.'),
  ('CHEERLEADER', 'Wanting the person you love most to be cheering in the crowd.', 'Empty Stands', 'Manifests the absence of the person you hoped would believe in you.', 'Blind Faith', 'Generates strength from the belief you have to carry alone.'),
  ('PINK MOON', 'Lost in the static, the pink moon guides me home.', 'Static Dream', 'Traps consciousness between reality and emotional numbness.', 'Color Blind', 'Drains the world of color until everything hums in shades of gray.'),
  ('SOMEBODY TO LOVE', 'You want to give real love — not the kind they expect, but the kind you know. Too bad they’re not the one.', 'A Dozen Tulips', 'Summons a bouquet carrying all the love you have yet to give.', 'Love Signal', 'Sends a signal that cuts through silence — raw, real, and unanswered.'),
  ('TIENES UN AMIGO', 'No galaxy too far, no accent too strong — friendship always finds a way.', 'Cosmic Hug', 'Transmits the warmth of friendship across any distance.', 'Echolink', 'Sends a signal so strong it echoes across galaxies and hearts.'),
  ('WE’RE JUST FRIENDS (ACOUSTIC)', 'Unspoken feelings blur the lines between friendship and something more.', 'Friendzone', 'Creates an invisible barrier between friendship and romance.', 'Mixed Signal Shock', 'Zaps both hearts with confusion — nobody knows if it’s love or friendship.'),
  ('MR. BRIGHTSIDE', 'When love turns to doubt and every glance feels like betrayal.', 'Eager Eyes', 'Magnifies every detail through the distorted lens of jealousy.', 'Kiss of Betrayal', 'Lingers like perfume and paranoia. Strikes when trust breaks.'),
  ('LETTING GO', 'Letting go of expectations — theirs and yours — to finally be free.', 'Release Grip', 'Breaks the invisible chains of other people''s expectations.', 'Moonlit Howl', 'A scream into the night that turns fear into power.'),
  ('STUDIO', 'One life. One shot. Dream bigger than this world.', 'Zero Gravity', 'Removes the weight of reality, allowing imagination to float freely.', 'Shooting Star', 'Make a wish. Chase it farther than you dreamed.'),
  ('HAPPY MEAL (ACOUSTIC)', 'The brightest smiles often hide the darkest truths.', 'Caged Dreams', 'Exposes the hidden suffering behind manufactured happiness.', 'Plastic Smile', 'Makes every lie look comforting.'),
  ('LOST IN BERMUDA', 'The best adventures begin when you stop needing a destination.', 'Leap of Faith', 'Opens a portal into the unknown, powered entirely by trust.', 'Heart Compass', 'Love becomes your only direction.'),
  ('THREE CHEERS FOR FIVE YEARS', 'We were already nostalgic before it was over.', 'Memory Lock', 'Preserves the moments of a love that no longer exists.', 'Future Fade', 'Makes the life you once imagined quietly disappear.'),
  ('HOLY', 'Heaven isn''t a place. It''s who you''re with.', 'Divine Touch', 'Releases celestial energy through a single moment of intimacy.', 'Halo Effect', 'Transforms ordinary moments into something sacred.'),
  ('FEELING THIS', 'When chaos feels like connection, and that’s enough for tonight.', 'Faded Smile', 'Conceals emotional uncertainty beneath a moment of euphoria.', 'Passion Fog', 'Releases a rush of emotion that clouds all logic.'),
  ('OCEAN GIRL (ACOUSTIC)', 'A love that moves like the sea — you let go and trust it to always come back to you.', 'Heartwave', 'Generates tidal energy from the natural rhythm of love and distance.', 'Ocean Eyes', 'A stare as deep and endless as the sea. You can’t look away.'),
  ('PARIS', 'A love affair with self-destruction — poison dressed up as romance.', 'Kiss of Betrayal', 'Conceals heartbreak beneath the beauty of romance.', 'Heroin Heart', 'Creates an intoxicating illusion of love that hides its destructive nature.'),
  ('OCEAN GIRL', 'A love that moves like the sea — you let go and trust it to always come back to you.', 'Heartwave', 'Generates tidal energy from the natural rhythm of love and distance.', 'Ocean Eyes', 'A stare as deep and endless as the sea. You can’t look away.'),
  ('WE’RE JUST FRIENDS', 'Unspoken feelings blur the lines between friendship and something more.', 'Friendzone', 'Creates an invisible barrier between friendship and romance.', 'Mixed Signal Shock', 'Zaps both hearts with confusion — nobody knows if it’s love or friendship.'),
  ('KID FOREVER', 'Live fearlessly in the land your daydreams call home.', 'Bubble Shield', 'Protects childhood imagination from the pressures of adulthood.', 'Giggle', 'Releases laughter that defies the rules of growing up.'),
  ('POKÉMON', 'Some dreams don’t fade — they evolve with you.', 'Adventure Pulse', 'Awakens the courage to explore an unfamiliar world.', 'Spirit Badge', 'Proof you kept going when no one believed.'),
  ('WE’RE JUST FRIENDS (mickey jas Remix)', 'Unspoken feelings blur the lines between friendship and something more.', 'Friendzone', 'Creates an invisible barrier between friendship and romance.', 'Mixed Signal Shock', 'Zaps both hearts with confusion — nobody knows if it’s love or friendship.'),
  ('HOME (ACOUSTIC)', 'A journey through the stars to fill the void — only to find home was within all along.', 'Solar Drift', 'Travels through distant galaxies in search of belonging.', 'Crash Landing', 'Brings a wandering soul back to itself, where healing begins.'),
  ('HOUSE PARTY (ACOUSTIC)', 'A crowded room, an unspoken crush, and the quiet realization that we’re all aliens in disguise.', 'Lucid Dream', 'Transports you into a dreamworld where unspoken feelings become reality.', 'Human Camouflage', 'Allows an alien soul to blend into human society without revealing its true identity.'),
  ('I MIGHT FALL IN LOVE WITH YOU', 'Falling into warm sweaters, slow mornings, and a love that feels like home.', 'Vinyl Spin', 'Replays the little moments that make falling in love feel timeless.', 'Cozy Armor', 'Wraps you in warmth, making the world feel a little less heavy.'),
  ('HOUSE PARTY', 'A crowded room, an unspoken crush, and the quiet realization that we’re all aliens in disguise.', 'Lucid Dream', 'Transports you into a dreamworld where unspoken feelings become reality.', 'Human Camouflage', 'Allows an alien soul to blend into human society without revealing its true identity.'),
  ('MAKE BELIEVE', 'It becomes real the moment you believe it is.', 'Dream State', 'Enters a realm where imagination exists without limitations.', 'Reality Bend', 'Reshapes reality through the power of belief.'),
  ('SUGAR, WE''RE GOING DOWN', 'It was real to me — even if it wasn’t to you.', 'Hidden Crush', 'Conceals an overwhelming attraction beneath apparent indifference.', 'Spiral Love', 'Creates a one-sided love that pulls deeper the more you fight it.'),
  ('CHEERLEADER (ACOUSTIC)', 'Wanting the person you love most to be cheering in the crowd.', 'Empty Stands', 'Manifests the absence of the person you hoped would believe in you.', 'Blind Faith', 'Generates strength from the belief you have to carry alone.'),
  ('AM I PRETTY WHEN I CRY?', 'You were never the problem — you just couldn’t see it yet.', 'Glass Stare', 'Reveals the distorted reflection created by your own insecurities.', 'Inner Glow', 'Breaks through insecurity to reveal real self-worth.'),
  ('AM I PRETTY WHEN I CRY? (ACOUSTIC)', 'You were never the problem — you just couldn’t see it yet.', 'Glass Stare', 'Reveals the distorted reflection created by your own insecurities.', 'Inner Glow', 'Breaks through insecurity to reveal real self-worth.'),
  ('I WOULD DIE FOR YOUR LOVE (ACOUSTIC)', 'You didn’t love me back, and I loved you more for it.', 'Fatal Devotion', 'Reveals the danger of placing someone else''s happiness above your own.', 'Heart Override', 'Pushes love past its limits, blurring the line between devotion and losing yourself.'),
  ('I WOULD DIE FOR YOUR LOVE', 'You didn’t love me back, and I loved you more for it.', 'Fatal Devotion', 'Reveals the danger of placing someone else''s happiness above your own.', 'Heart Override', 'Pushes love past its limits, blurring the line between devotion and losing yourself.'),
  ('COLORS OF OUR HOME (BLUMA Game Soundtrack)', 'A journey from isolation to connection in a world full of color.', 'Sunset Glow', 'Restores warmth and color to a world that has faded.', 'Aurora Bow', 'Harnesses radiant energy into blooming flowers made of light.'),
  ('BABY', 'A chaotic, messy, romantic ride through the magic of a first date.', 'Heartbreak', 'Unleashes the overwhelming emotions of losing your first love.', 'Fireworks', 'Explodes in colors, heat, and hope — then disappears into smoke.'),
  ('BE MY BEE', 'You buzzed like love on a first date… but the sting brought you back to Earth.', 'Sting of Love', 'Reveals the painful truth hidden beneath a sweet illusion.', 'Whiskey Kiss', 'Whiskey on your lips, fire in your chest, and one kiss away from regret.'),
  ('GAME BOY HEART', 'A nostalgic escape into an 8-bit dreamworld where your heart lives free.', 'Heartlink', 'Connects your present self to the imagination of your childhood.', 'Pixel Pulse', 'Sends shockwaves of joy through time and memory.'),
  ('COLLIDE', 'Two souls crash into each other in a cosmic dance of fate.', 'Cosmic Clash', 'Generates an explosion of energy when two destined souls collide.', 'Magnetic Soul', 'Draws you in like gravity — no escape, no reason.'),
  ('BRAIN FREEZE', 'A rush of emotion and chaos from chasing summer highs.', 'Bass Blast', 'Releases an explosive shockwave of excitement and energy.', 'Freeze Ray', 'Hits fast and cold, freezing everything in a moment of overstimulation.'),
  ('COLORS OF OUR HOME', 'A journey from isolation to connection in a world full of color.', 'Sunset Glow', 'Restores warmth and color to a world that has faded.', 'Aurora Bow', 'Harnesses radiant energy into blooming flowers made of light.'),
  ('EMO GIRL', 'You don’t choose chaos — it chooses you.', 'Magnetic Damage', 'Generates an irresistible attraction to beautiful chaos.', 'Chaos Loop', 'Pulls you back in every time you try to leave.')
) as entry(card_name, one_liner, power_1_name, power_1_description, power_2_name, power_2_description)
where card.card_name = entry.card_name;

commit;

notify pgrst, 'reload schema';
