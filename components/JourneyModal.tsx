"use client";

import { useState, useEffect } from "react";
import { sfx } from "@/lib/sfx";
import { useProfile } from "@/contexts/ProfileContext";
import TiltSpinCard from "./TiltSpinCard";

interface JourneyModalProps {
  open: boolean;
  onClose: () => void;
  onBeamColorChange?: (color: string) => void;
}

type TierType = 'wanderer' | 'dreamer' | 'lover';

interface TierData {
  name: string;
  color: string;
  glowColor: string;
  image: string;
  priceRange: string;
  backMessage: string;
  benefits: string[];
}

const tierData: Record<TierType, TierData> = {
  wanderer: {
    name: 'WANDERER',
    color: '#00FFFF',
    glowColor: 'rgba(0, 255, 255, 0.8)',
    image: '/elements/wanderer.webp',
    priceRange: '0 - 4',
    backMessage: 'You have just arrived, drawn by the signal.',
    benefits: [
      '♡ Released songs',
      '♡ Digital CHXNDLER card',
      '♡ Entry into the Heartverse'
    ]
  },
  dreamer: {
    name: 'DREAMER', 
    color: '#FFD700',
    glowColor: 'rgba(255, 215, 0, 0.8)',
    image: '/elements/dreamer.webp',
    priceRange: '5 - 24',
    backMessage: 'You begin to awaken to the magic.',
    benefits: [
      '♡ Unreleased songs',
      '♡ Physical CHXNDLER cards',
      '♡ Exclusive merch'
    ]
  },
  lover: {
    name: 'LOVER',
    color: '#FF69B4',
    glowColor: 'rgba(255, 105, 180, 0.8)',
    image: '/elements/lover.webp',
    priceRange: '25+',
    backMessage: 'The ones who feel the Heartverse inside them.',
    benefits: [
      '♡ Direct line to CHXNDLER',
      '♡ Exclusive concerts',
      '♡ Limited Edition Merch / CHXNDLER cards'
    ]
  }
};

function getUserTier(cumulativeHeartCoins: number): TierType {
  if (cumulativeHeartCoins >= 25) return 'lover';
  if (cumulativeHeartCoins >= 5) return 'dreamer';
  return 'wanderer';
}

export default function JourneyModal({ open, onClose, onBeamColorChange }: JourneyModalProps) {
  const [flippedTier, setFlippedTier] = useState<TierType | null>(null);
  const { profile, user } = useProfile();

  const cumulativeHeartCoins = profile?.heartcoin_total || 0;
  const currentTier = getUserTier(cumulativeHeartCoins);

  // For non-logged-in users, force display to show WANDERER
  const displayTier = user ? currentTier : 'wanderer';

  // Set beam color based on user tier when modal opens
  useEffect(() => {
    if (open && onBeamColorChange) {
      const cHC = profile?.heartcoin_total || 0;
      if (cHC >= 25) {
        onBeamColorChange('pink-modal');   // LOVER → pink
      } else if (cHC >= 5) {
        onBeamColorChange('yellow-modal'); // DREAMER → yellow
      } else {
        onBeamColorChange('cyan-modal');   // WANDERER → cyan
      }
    }
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleTierClick = (tier: TierType) => {
    try { sfx.play('click', 0.8); } catch {}
    setFlippedTier(flippedTier === tier ? null : tier);
  };

  const handleClose = () => {
    try { sfx.play('close', 0.8); } catch {}
    setFlippedTier(null);
    // Turn off beam when modal closes
    try { onBeamColorChange?.('off'); } catch {}
    onClose();
  };

  if (!open) return null;

  return (
    <>
      {/* Hologram base glow with tier color */}
      <div
        className="fixed flex items-center justify-center"
        style={{
          zIndex: 100004,
          pointerEvents: 'none',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0
        }}
      >
        <div
          style={{
            width: 'min(120vw, 700px)',
            height: '200px',
            background: `radial-gradient(ellipse 80% 100% at 50% 0%, ${tierData[displayTier].glowColor} 0%, ${tierData[displayTier].glowColor.replace('0.8', '0.4')} 30%, ${tierData[displayTier].glowColor.replace('0.8', '0.1')} 60%, transparent 100%)`,
            filter: 'blur(100px)'
          }}
        />
      </div>
      
      <div
        className="fixed z-[100005] flex justify-center items-stretch"
        style={{
          top: 'var(--profile-bar-boundary, 64px)',
          left: 0,
          right: 0,
          bottom: 0,
          overflow: 'hidden'
        }}
        onClick={(e) => {
          e.stopPropagation();
          e.preventDefault();
          handleClose();
        }}
        onPointerDown={(e) => e.stopPropagation()}
        onPointerUp={(e) => e.stopPropagation()}
        onMouseDown={(e) => e.stopPropagation()}
        onMouseUp={(e) => e.stopPropagation()}
      >
        <div
          className="journey-container"
          style={{
            // Same width as the Badges display
            width: 'min(95vw, 700px)',
            height: '100%',
            padding: '1rem clamp(0.75rem, 3vw, 1.5rem)',
            overflow: 'auto',
            borderRadius: 15,
            background: 'rgba(0,0,0,0.7)',
            border: `2px solid ${tierData[displayTier].color}`,
            backdropFilter: 'blur(15px)',
            position: 'relative',
            boxShadow: `0 -8px 25px ${tierData[displayTier].glowColor}, 0 -4px 15px ${tierData[displayTier].glowColor.replace('0.8', '0.6')}, 0 12px 30px rgba(0,0,0,0.4), 0 0 24px ${tierData[displayTier].glowColor}`
          }}
          onClick={(e) => e.stopPropagation()}
        >
        
        {/* Soft bottom glow pseudo element with tier color */}
        <div 
          className="absolute"
          style={{
            bottom: '-15px',
            left: '50%',
            transform: 'translateX(-50%)',
            width: '120%',
            height: '30px',
            background: `radial-gradient(ellipse 60% 100% at 50% 0%, ${tierData[displayTier].glowColor} 0%, ${tierData[displayTier].glowColor.replace('0.8', '0.3')} 40%, transparent 80%)`,
            filter: 'blur(30px)',
            pointerEvents: 'none',
            zIndex: -1
          }}
        />
        
        {/* Top bloom glow with tier color */}
        <div 
          className="absolute"
          style={{
            top: '-10px',
            left: '50%',
            transform: 'translateX(-50%)',
            width: '80%',
            height: '20px',
            background: `radial-gradient(ellipse 70% 100% at 50% 100%, ${tierData[displayTier].glowColor.replace('0.8', '0.4')} 0%, ${tierData[displayTier].glowColor.replace('0.8', '0.2')} 50%, transparent 100%)`,
            filter: 'blur(25px)',
            pointerEvents: 'none',
            zIndex: -1
          }}
        />

        {/* Close button with tier color */}
        <button
          onClick={(e) => {
            e.stopPropagation();
            e.preventDefault();
            handleClose();
          }}
          onPointerDown={(e) => {
            e.stopPropagation();
          }}
          onPointerUp={(e) => {
            e.stopPropagation();
          }}
          onMouseDown={(e) => {
            e.stopPropagation();
          }}
          onMouseUp={(e) => {
            e.stopPropagation();
          }}
          onMouseEnter={() => {
            try { sfx.play('hover', 0.6); } catch {}
          }}
          className="absolute top-4 right-4 cursor-pointer w-8 h-8 rounded-full flex items-center justify-center transition-all duration-200 hover:scale-110"
          style={{ 
            fontSize: '16px',
            background: `rgba(${tierData[displayTier].color === '#00FFFF' ? '0,255,255' : tierData[displayTier].color === '#FFD700' ? '255,215,0' : '255,105,180'},0.2)`,
            border: `1px solid ${tierData[displayTier].color}`,
            color: tierData[displayTier].color,
            boxShadow: `0 0 10px ${tierData[displayTier].glowColor.replace('0.8', '0.3')}`,
            backdropFilter: 'blur(2px)'
          }}
        >
          <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden>
            <line x1="6" y1="6" x2="18" y2="18" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
            <line x1="6" y1="18" x2="18" y2="6" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
          </svg>
        </button>
        
        {/* Header with tier color */}
        <div className="text-center mb-4">
          <div 
            style={{ 
              color: tierData[displayTier].color, 
              fontSize: '20px',
              fontWeight: 'bold',
              textShadow: `0 0 12px ${tierData[displayTier].glowColor}, 0 0 20px ${tierData[displayTier].glowColor}, 0 0 30px ${tierData[displayTier].glowColor}`,
              marginBottom: '8px'
            }}
          >
            {user ? tierData[displayTier].name.toUpperCase() : 'WANDERER'}
          </div>
          <div 
            style={{ 
              color: '#FFFFFF', 
              fontSize: '14px',
              fontWeight: 'normal',
              textShadow: '0 0 8px rgba(255,255,255,0.6), 0 0 15px rgba(255,255,255,0.4)',
              opacity: 0.9
            }}
          >
            Choose the path that feels true to your heart.
          </div>
        </div>
        
        {/* Three Tier Buttons */}
        <div className="flex justify-center h-3/4" style={{ gap: 'clamp(0.5rem, 2vw, 1rem)' }}>
          {(Object.keys(tierData) as TierType[]).map((tier) => {
            const data = tierData[tier];
            const isFlipped = flippedTier === tier;

            return (
              <TiltSpinCard
                key={tier}
                onClick={() => handleTierClick(tier)}
                maxRotateX={15}
                maxRotateY={25}
                sensitivity={0.4}
                className="tier-card"
                style={{
                  flex: '1 1 0%',
                  minWidth: 0,
                  height: '100%',
                  cursor: 'pointer'
                }}
              >
                <div
                  className="tier-card-inner"
                  style={{
                    position: 'relative',
                    width: '100%',
                    height: '100%',
                    textAlign: 'center',
                    transition: 'transform 0.8s',
                    transformStyle: 'preserve-3d',
                    transform: isFlipped ? 'rotateY(180deg)' : 'rotateY(0deg)'
                  }}
                >
                  {/* Front Face - Tier Name */}
                  <div
                    className="tier-card-front"
                    style={{
                      position: 'absolute',
                      width: '100%',
                      height: '100%',
                      backfaceVisibility: 'hidden',
                      background: 'rgba(0,0,0,0.8)',
                      border: `2px solid ${data.color}`,
                      borderRadius: '15px',
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontSize: '16px',
                      fontWeight: 'bold',
                      color: data.color,
                      textShadow: `0 0 15px ${data.glowColor}`,
                      boxShadow: `0 0 30px ${data.glowColor}, inset 0 0 30px rgba(255,255,255,0.1)`,
                      transition: 'all 0.3s ease',
                      padding: 'clamp(6px, 8%, 15px)',
                      // Icons and text below are sized in cqw, so they grow with the panel
                      containerType: 'inline-size'
                    }}
                    onMouseEnter={(e) => {
                      if (!isFlipped) {
                        try { sfx.play('hover', 0.6); } catch {}
                        e.currentTarget.style.transform = 'scale(1.05)';
                        e.currentTarget.style.boxShadow = `0 0 50px ${data.glowColor}, inset 0 0 50px rgba(255,255,255,0.2)`;
                      }
                    }}
                    onMouseLeave={(e) => {
                      if (!isFlipped) {
                        e.currentTarget.style.transform = 'scale(1)';
                        e.currentTarget.style.boxShadow = `0 0 30px ${data.glowColor}, inset 0 0 30px rgba(255,255,255,0.1)`;
                      }
                    }}
                  >
                    <img 
                      src={data.image}
                      alt={data.name}
                      style={{
                        width: 'clamp(3.75rem, 62cqw, 7rem)',
                        height: 'clamp(3.75rem, 62cqw, 7rem)',
                        objectFit: 'contain',
                        marginBottom: '0.75rem',
                        filter: `drop-shadow(0 0 15px ${data.glowColor})`
                      }}
                    />
                    <span style={{ fontSize: 'clamp(0.7rem, 15.5cqw, 1.75rem)', lineHeight: 1.2 }}>{data.name}</span>
                    <div 
                      style={{
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        justifyContent: 'center',
                        marginTop: '8px',
                      }}
                    >
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          fontSize: 'clamp(0.95rem, 17.5cqw, 1.9rem)',
                          lineHeight: 1.2,
                          color: data.color,
                          marginBottom: '0.6rem',
                          textShadow: `0 0 15px ${data.glowColor}`,
                          fontWeight: 'bold'
                        }}
                      >
                        {data.priceRange}
                      </div>
                      <img 
                        src="/elements/heart-coin.webp"
                        alt="Heart Coin"
                        style={{
                          width: 'clamp(3rem, 46cqw, 5rem)',
                          height: 'clamp(3rem, 46cqw, 5rem)',
                          objectFit: 'contain',
                          filter: 'drop-shadow(0 0 12px rgba(255,255,255,0.9))'
                        }}
                      />
                    </div>
                  </div>
                  
                  {/* Back Face - Benefits */}
                  <div
                    className="tier-card-back"
                    style={{
                      position: 'absolute',
                      width: '100%',
                      height: '100%',
                      backfaceVisibility: 'hidden',
                      transform: 'rotateY(180deg)',
                      background: 'rgba(0,0,0,0.9)',
                      border: `2px solid ${data.color}`,
                      borderRadius: '15px',
                      padding: 'clamp(0.75rem, 7%, 1.5rem) clamp(0.4rem, 6%, 1.5rem)',
                      display: 'flex',
                      flexDirection: 'column',
                      justifyContent: 'space-evenly',
                      alignItems: 'center',
                      overflowY: 'auto',
                      // Text below is sized in cqw/cqh, so it grows to fill the tile
                      containerType: 'size',
                      boxShadow: `0 0 30px ${data.glowColor}, inset 0 0 30px rgba(255,255,255,0.1)`
                    }}
                  >
                    <div
                      style={{
                        fontSize: 'clamp(0.8rem, min(14cqw, 5.5cqh), 1.75rem)',
                        fontWeight: 'bold',
                        color: data.color,
                        textShadow: `0 0 6px ${data.glowColor}, 0 0 12px ${data.glowColor}`,
                        textAlign: 'center',
                        width: '100%',
                        lineHeight: '1.3'
                      }}
                    >
                      {data.backMessage}
                    </div>
                    <div
                      style={{
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 'clamp(0.75rem, 6cqh, 2rem)',
                        fontSize: 'clamp(0.7rem, min(12cqw, 4.5cqh), 1.4rem)',
                        color: '#F0F8FF',
                        fontWeight: 'bold',
                        lineHeight: '1.3',
                        textAlign: 'left',
                        maxWidth: '100%',
                        textShadow: '0 0 4px rgba(240,248,255,1), 0 0 8px rgba(240,248,255,0.8)'
                      }}
                    >
                      {data.benefits.map((benefit, index) => (
                        <div key={index} style={{ display: 'flex', alignItems: 'flex-start', gap: '0.35em' }}>
                          <span aria-hidden="true" style={{ flexShrink: 0, lineHeight: '1.3' }}>♡</span>
                          <span>{benefit.replace(/^♡\s*/, '')}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </TiltSpinCard>
            );
          })}
        </div>
      </div>
    </div>
    </>
  );
}
