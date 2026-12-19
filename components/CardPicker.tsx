"use client";

import { useEffect, useRef } from "react";
import Image from "next/image";
import { getCardImageUrl } from "@/lib/supabaseCardUrl";
import { CARD_ASPECT_RATIO, CARD_CORNER_RADIUS } from "@/lib/cardStyle";

export interface PickerCard {
  id: string;
  card_name: string;
  is_released?: boolean;
}

// Darkness is black in the planet palette, which can't glow, so it gets purple here
const ELEMENT_GLOW: Record<string, string> = {
  lightning: "#F2EF1D",
  darkness: "#B46BFF",
  water: "#38B6FF",
  heart: "#FC54AF",
};

const glowFor = (element?: string | null) => ELEMENT_GLOW[(element || "").toLowerCase()] || "#FFFFFF";

/** Card art shrunk to thumbnail size; the stored originals are about 1 MB each. */
function CardThumb({ name, sizes, blurred = false }: { name: string; sizes: string; blurred?: boolean }) {
  return (
    <Image
      src={getCardImageUrl(name)}
      alt=""
      width={716}
      height={1000}
      sizes={sizes}
      draggable={false}
      className={`h-auto w-full object-cover ${blurred ? "opacity-60 blur-sm" : ""}`}
      style={{ aspectRatio: CARD_ASPECT_RATIO }}
    />
  );
}

/** The bar above the card: small card, its name, and an arrow that opens the picker. */
export function CardPickerButton({ card, element, open, blurred, onToggle, onHover }: {
  card?: PickerCard;
  element?: string | null;
  open: boolean;
  blurred: boolean;
  onToggle: () => void;
  onHover?: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onToggle}
      onMouseEnter={onHover}
      aria-expanded={open}
      aria-label={`${card?.card_name || "Cards"}. ${open ? "Close" : "Open"} the card list`}
      className="flex min-h-11 min-w-0 flex-1 items-center gap-3 rounded-lg border bg-black/80 px-3 py-1.5 text-white transition duration-200 hover:brightness-125"
      style={{ borderColor: glowFor(element), boxShadow: `0 0 0.6rem ${glowFor(element)}66` }}
    >
      {card && (
        <span className="w-7 shrink-0 overflow-hidden" style={{ borderRadius: CARD_CORNER_RADIUS }}>
          <CardThumb name={card.card_name} sizes="64px" blurred={blurred} />
        </span>
      )}
      <span className="card-picker-name min-w-0 flex-1 text-center" style={{ ["--card-glow" as string]: glowFor(element) }}>
        {card?.card_name || "Choose a card"}
      </span>
      <span aria-hidden="true" className={`shrink-0 transition-transform duration-200 ${open ? "rotate-180" : ""}`}>▼</span>
    </button>
  );
}

/** Every card of the element, filling the display below the bar. */
export function CardPickerGrid({ cards, element, currentIndex, isBlurred, onPick, onClose, onHover }: {
  cards: PickerCard[];
  element?: string | null;
  currentIndex: number;
  isBlurred: (card: PickerCard) => boolean;
  onPick: (index: number) => void;
  onClose: () => void;
  onHover?: () => void;
}) {
  const currentRef = useRef<HTMLButtonElement>(null);
  useEffect(() => { currentRef.current?.focus(); }, []);

  return (
    <div
      className="card-picker-grid"
      style={{ ["--card-glow" as string]: glowFor(element) }}
      onKeyDown={(e) => {
        if (e.key !== "Escape") return;
        e.stopPropagation();
        onClose();
      }}
    >
      {cards.map((card, index) => {
        const blurred = isBlurred(card);
        const current = index === currentIndex;
        return (
          <button
            key={card.id || index}
            ref={current ? currentRef : undefined}
            type="button"
            aria-current={current || undefined}
            onClick={() => onPick(index)}
            onMouseEnter={onHover}
            className="card-picker-tile"
          >
            <span className="card-picker-art" style={{ borderRadius: CARD_CORNER_RADIUS }}>
              <CardThumb name={card.card_name} sizes="(max-width: 700px) 30vw, 160px" blurred={blurred} />
              {blurred && <span className="card-picker-lock">{card.is_released === false ? "UNRELEASED" : "LOCKED"}</span>}
            </span>
            <span className="card-picker-name">{card.card_name || `Card ${index + 1}`}</span>
          </button>
        );
      })}
    </div>
  );
}
