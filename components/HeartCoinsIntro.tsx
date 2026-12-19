// Same icons the quest cards use
const WAYS_TO_EARN = [
  { icon: "/elements/journal.webp", text: <>Complete <strong>quests</strong></> },
  { icon: "/elements/antennas.webp", text: <>Attend <strong>community events</strong></> },
  { icon: "/elements/music.webp", text: <>Engage with the <strong>Heartverse</strong></> },
];

/** What HeartCoins are, shown when the HeartCoins title is tapped. Sized to fill the display. */
export default function HeartCoinsIntro() {
  return (
    <div className="heartcoins-intro">
      <img src="/elements/heart-coin.webp" alt="" className="heartcoins-intro-coin" />
      <p>
        <strong>HeartCoins</strong> are the <strong>energy</strong> of the Heartverse. You earn them by{" "}
        <strong>exploring</strong>, <strong>connecting</strong>, and <strong>showing up</strong>.
      </p>
      <ul className="heartcoins-intro-list">
        {WAYS_TO_EARN.map(({ icon, text }) => (
          <li key={icon}>
            <img src={icon} alt="" className="heartcoins-intro-icon" />
            <span>{text}</span>
          </li>
        ))}
      </ul>
      <div className="heartcoins-intro-use">
        <img src="/elements/relics.webp" alt="" className="heartcoins-intro-icon" />
        <p>
          Use your HeartCoins to <strong>unlock collectibles and cards</strong>, and <strong>deepen your place</strong> in the community.
        </p>
      </div>
    </div>
  );
}
