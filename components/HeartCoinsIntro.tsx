/** What HeartCoins are, shown when the HeartCoins title is tapped. Sized to fill the display. */
export default function HeartCoinsIntro() {
  return (
    <div className="heartcoins-intro">
      <p className="font-bold" style={{ textShadow: '0 0 4px rgba(255,255,255,0.8)' }}>
        HeartCoins are the energy of the Heartverse. You earn them by exploring, connecting, and showing up.
      </p>
      <p>Complete quests. Attend community events. Engage with the Heartverse.</p>
      <p>Use your HeartCoins to unlock collectibles and cards, and deepen your place in the community.</p>
    </div>
  );
}
