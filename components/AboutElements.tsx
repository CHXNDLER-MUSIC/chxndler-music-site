"use client";

import { useState, type CSSProperties } from "react";
import { sfx } from "@/lib/sfx";
import type { LibraryElement } from "@/lib/musicLibraryRequest";

type ElementInfo = { key: LibraryElement; name: string; color: string; textColor: string; phrase: string; description: string };

// textColor is only lighter than the official color where that color is too dark to read on the panel.
const ELEMENTS: ElementInfo[] = [
  { key: "lightning", name: "LIGHTNING", color: "#FFFF00", textColor: "#FFFF00", phrase: "The energy that moves us.", description: "Lightning embodies passion, excitement, desire, ambition, and rebellion. It is the spark that makes us feel alive and gives us the courage to pursue what sets our souls on fire." },
  { key: "heart", name: "HEART", color: "#FF1493", textColor: "#FF5CB3", phrase: "The energy that connects us.", description: "Heart embodies love, affection, compassion, devotion, and belonging. It is the warmth we find in others and the connections that remind us we are not alone." },
  { key: "darkness", name: "DARKNESS", color: "#9A00FF", textColor: "#C07BFF", phrase: "The energy that challenges us.", description: "Darkness embodies fear, insecurity, obsession, isolation, and inner conflict. It reveals the hidden parts of ourselves and reminds us that even our most difficult emotions deserve to be understood." },
  { key: "water", name: "WATER", color: "#00E5FF", textColor: "#00E5FF", phrase: "The energy that transforms us.", description: "Water embodies reflection, healing, acceptance, growth, and letting go. It represents the ever-changing nature of life and our ability to find peace through change." },
];

const colors = (element: ElementInfo) => ({ "--element": element.color, "--element-text": element.textColor }) as CSSProperties;

/** The Elements tab of the About modal. It unmounts with the modal, so every visit starts with nothing selected. */
export default function AboutElements({ onExploreSongs }: { onExploreSongs: (element: LibraryElement) => void }) {
  const [selected, setSelected] = useState<LibraryElement | null>(null);

  return (
    <div className="about-elements">
      {/* Ambient glow: one layer per Element, so the colors cross-fade. */}
      {ELEMENTS.map(element => (
        <div key={element.key} aria-hidden="true" className="about-elements-ambient" data-active={selected === element.key} style={colors(element)} />
      ))}

      <div className="about-elements-content">
        <div className="about-elements-intro">
          <h2>Four Elements. Infinite emotions.</h2>
          <p>The Heartverse is shaped by four Elements, each embodying a different side of the human experience. Every song carries the energy of an Element, reflecting the emotions, stories, and experiences that inspired it.</p>
        </div>

        <div role="group" aria-label="Elements" className="about-elements-row" data-has-selection={selected !== null}>
          {ELEMENTS.map(element => (
            <button
              key={element.key}
              type="button"
              aria-pressed={selected === element.key}
              aria-controls="about-element-details"
              className="about-elements-button"
              style={colors(element)}
              onPointerEnter={event => {
                if (event.pointerType !== "mouse") return;
                try { sfx.play("hover", 0.3); } catch {}
              }}
              onClick={() => {
                try { sfx.play("click", 0.6); } catch {}
                setSelected(current => current === element.key ? null : element.key);
              }}
            >
              <img src={`/elements/${element.key}.webp`} alt="" draggable={false} />
              <span className="about-elements-name">{element.name}</span>
              <span aria-hidden="true" className="about-elements-indicator" />
            </button>
          ))}
        </div>

        {/* Every message shares one grid cell, so the space always fits the longest and nothing moves. */}
        <div id="about-element-details" aria-live="polite" className="about-elements-details">
          <p className="about-elements-panel about-elements-hint" data-active={selected === null}>Select an Element to discover its energy.</p>
          {ELEMENTS.map(element => (
            <div key={element.key} className="about-elements-panel" data-active={selected === element.key} style={colors(element)}>
              <h3>{element.name}</h3>
              <p className="about-elements-phrase">{element.phrase}</p>
              <p className="about-elements-description">{element.description}</p>
              <button
                type="button"
                className="about-elements-explore"
                aria-label={`Explore ${element.name.toLowerCase()} songs`}
                onClick={() => {
                  try { sfx.play("click", 0.7); } catch {}
                  onExploreSongs(element.key);
                }}
              >
                EXPLORE SONGS <span aria-hidden="true">↗</span>
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
