// components/CoverHologram.tsx
"use client";
import Image from "next/image";
import { motion } from "framer-motion";
import { cockpit } from "@/config/ui";
import { useState, useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { sfx } from "@/lib/sfx";
import { ELEMENT_COLORS, type Element } from "@/lib/planets";
import TiltSpinCard from "@/components/TiltSpinCard";
import TradingCardFace from "@/components/TradingCardFace";
import { CARD_ASPECT_RATIO } from "@/lib/cardStyle";
import { useAudio } from "@/app/providers/AudioProvider";
import { getCardImageUrl, SUPABASE_CARDS_BASE_URL, encodeSupabasePath } from "@/lib/supabaseCardUrl";
import { useAuth } from "@/app/providers/AuthProvider";
import { songCoverPath } from "@/lib/songCover";

// Helper function to determine element from title/slug
const getTrackElement = (title: string, slug?: string): Element => {
  const searchStr = (slug || title).toLowerCase().replace(/[^a-z0-9\s-]/g, '').replace(/\s+/g, '-');
  
  // Darkness songs
  if (searchStr.includes("alone") || searchStr.includes("cheerleader") || searchStr.includes("little-black-heart") || 
      searchStr.includes("mr-brightside") || searchStr.includes("paris")) return "darkness";
  
  // Heart songs  
  if (searchStr.includes("always-on-my-mind") || searchStr.includes("baby") || searchStr.includes("be-my-bee") ||
      searchStr.includes("collide") || searchStr.includes("colors-of-our-home") || searchStr.includes("i-might-fall-in-love") ||
      searchStr.includes("love-me") || searchStr.includes("somebody-to-love") || searchStr.includes("tienes-un-amigo") ||
      searchStr.includes("we-re-just-friends")) return "heart";
  
  // Lightning songs
  if (searchStr.includes("american-dream") || searchStr.includes("blue") || searchStr.includes("brain-freeze") ||
      searchStr.includes("feeling-this") || searchStr.includes("game-boy-heart") || searchStr.includes("home") ||
      searchStr.includes("house-party") || searchStr.includes("kid-forever") || searchStr.includes("pokemon")) return "lightning";
  
  // Water songs
  if (searchStr.includes("letting-go") || searchStr.includes("ocean-girl")) return "water";
  
  // Legacy fallback for unmapped songs
  if (searchStr.includes("heart") || searchStr.includes("love") || searchStr.includes("friends")) return "heart";
  if (searchStr.includes("lightning") || searchStr.includes("electric") || searchStr.includes("neon")) return "lightning";
  if (searchStr.includes("dark") || searchStr.includes("black") || searchStr.includes("midnight")) return "darkness";
  if (searchStr.includes("ocean") || searchStr.includes("tide") || searchStr.includes("wave") || searchStr.includes("sea")) return "water";
  
  // Default fallback
  return "heart";
};

// Helper functions for element styling
const getElementBackground = (element: string | null) => {
  switch (element) {
    case 'heart': return 'radial-gradient(circle, rgba(252,84,175,0.3), rgba(252,84,175,0.1))';
    case 'water': return 'radial-gradient(circle, rgba(56,182,255,0.3), rgba(56,182,255,0.1))';
    case 'lightning': return 'radial-gradient(circle, rgba(242,239,29,0.3), rgba(242,239,29,0.1))';
    case 'darkness': return 'radial-gradient(circle, rgba(255,255,255,0.3), rgba(255,255,255,0.1))';
    default: return 'radial-gradient(circle, rgba(252,84,175,0.3), rgba(252,84,175,0.1))';
  }
};

const getElementGlow = (element: string | null) => {
  switch (element) {
    case 'heart': return '0 0 12px rgba(252,84,175,0.8), 0 0 24px rgba(252,84,175,0.6), 0 0 36px rgba(252,84,175,0.4)';
    case 'water': return '0 0 12px rgba(56,182,255,0.8), 0 0 24px rgba(56,182,255,0.6), 0 0 36px rgba(56,182,255,0.4)';
    case 'lightning': return '0 0 12px rgba(242,239,29,0.8), 0 0 24px rgba(242,239,29,0.6), 0 0 36px rgba(242,239,29,0.4)';
    case 'darkness': return '0 0 12px rgba(255,255,255,0.8), 0 0 24px rgba(255,255,255,0.6), 0 0 36px rgba(255,255,255,0.4)';
    default: return '0 0 12px rgba(252,84,175,0.8), 0 0 24px rgba(252,84,175,0.6), 0 0 36px rgba(252,84,175,0.4)';
  }
};

// Generate purchase URL based on song title
const getPurchaseUrl = (title: string) => {
  const slug = title.toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, '');
  
  // Debug: log the generated slug to see what's happening
  
  
  // Map of song slugs to their Stripe purchase URLs
  const purchaseUrls: Record<string, string> = {
    'chxndler': 'https://buy.stripe.com/cNi14oetz6p76Bbgxx4gg0k',
    'alone': 'https://buy.stripe.com/dRmfZiclr5l3e3Ddll4gg0i',
    'always-on-my-mind': 'https://buy.stripe.com/9B6cN61GN28R0cN5ST4gg04',
    'baby': 'https://buy.stripe.com/aFacN64SZ4gZcZz8114gg0a',
    'be-my-bee': 'https://buy.stripe.com/7sY9AU1GN00J4t3ftt4gg0l',
    'be-my-bee-acoustic': 'https://buy.stripe.com/eVq4gA7173cV6Bb0yz4gg07',
    'brain-freeze': 'https://buy.stripe.com/8x2aEYfxD00JcZza994gg0h',
    'collide': 'https://buy.stripe.com/7sY3cw5X3fZH0cN0yz4gg05',
    'colors-of-our-home': 'https://buy.stripe.com/5kQ00k2KRfZH9Nn1CD4gg0j',
    'game-boy-heart': 'https://buy.stripe.com/aFa8wQ2KR5l32kV6WX4gg0m',
    'i-might-fall-in-love-with-you': 'https://buy.stripe.com/aFa8wQdpv7tb1gR1CD4gg0c',
    'kid-forever': 'https://buy.stripe.com/00wfZibhnfZH4t3dll4gg0g',
    'letting-go': 'https://buy.stripe.com/3cI9AU85b00J9Nna994gg0d',
    'mrbrightside': 'https://buy.stripe.com/8x25kEetz8xf0cN8114gg02',
    'ocean-girl': 'https://buy.stripe.com/dRmbJ24SZ00J6Bb9554gg00',
    'ocean-girl-acoustic': 'https://buy.stripe.com/aFaeVeclr28R3oZftt4gg09',
    'ocean-girl-remix': 'https://buy.stripe.com/dRmeVeetz8xf0cNchh4gg08',
    'somebody-to-love': 'https://buy.stripe.com/4gM00kgBH4gZaRr1CD4gg0e',
    'tienes-un-amigo': 'https://buy.stripe.com/cNibJ2gBH3cV8Jjgxx4gg0f',
    'were-just-friends': 'https://buy.stripe.com/14A14o99fbJrbVv8114gg0b',
    'were-just-friends-mickey-jas-remix': 'https://buy.stripe.com/aFa5kE3OV14N3oZchh4gg06',
    'were-just-friends-dmvrco-remix': 'https://buy.stripe.com/28EdRa0CJ5l38Jj9554gg03',
    // New mappings from user-provided paylinks
    'were-just-friends-acoustic': 'https://buy.stripe.com/6oU5kE99f9BjgbL6WX4gg0n',
    'love-me-acoustic': 'https://buy.stripe.com/bJecN6adjcNv6Bb3KL4gg0o',
    'love-me': 'https://buy.stripe.com/eVq3cwadj8xf3oZ0yz4gg0p',
    'home-acoustic': 'https://buy.stripe.com/28E3cw3OV14N3oZbdd4gg0q',
    'house-party-acoustic': 'https://buy.stripe.com/3cI14oetzbJr7Ff0yz4gg0r',
    'house-party': 'https://buy.stripe.com/bJe28sdpv5l31gR0yz4gg0s',
    'pink-moon': 'https://buy.stripe.com/bJecN6adjcNv6Bb3KL4gg0o',
    'blue': 'https://buy.stripe.com/14AcN6clrdRz1gRbdd4gg0x',
    'american-dream': 'https://buy.stripe.com/4gM9AUbhneVD3oZbdd4gg0w',
    'always-on-my-mind-remix': 'https://buy.stripe.com/dRm9AUetz3cV0cNepp4gg0A',
    'cheerleader': 'https://buy.stripe.com/cNi5kEadj5l37Ff2GH4gg0y',
    'paris': 'https://buy.stripe.com/28E3cw3OV3cV0cN1CD4gg0z',
    'pokmon': 'https://buy.stripe.com/7sY4gA5X35l39Nn0yz4gg0v', // POKÉMON (diacritic-stripped slug)
    'pokemon': 'https://buy.stripe.com/7sY4gA5X35l39Nn0yz4gg0v', // Safety alias
    'feeling-this': 'https://buy.stripe.com/28EcN6fxD7tb3oZ2GH4gg0u',
  };
  
  // Return specific URL or log error and fallback
  const url = purchaseUrls[slug];
  if (!url) {
    console.error(`🎵 No purchase URL found for slug: "${slug}" (title: "${title}"). Available slugs:`, Object.keys(purchaseUrls));
    console.error(`🎵 Falling back to chxndler URL`);
    return purchaseUrls['chxndler'];
  }
  return url;
};

export default function CoverHologram({ src, title, slug, inline = false, size = 180, onCardOpen }: { src: string; title: string; slug?: string; inline?: boolean; size?: number; onCardOpen?: () => void }) {
  const coverRootRef = useRef<HTMLDivElement | null>(null);
  const [coverDisplayRect, setCoverDisplayRect] = useState<{ top: number; left: number; width: number; height: number } | null>(null);
  // Determine the element type for this track to get appropriate neon glow
  const trackElement = getTrackElement(title, slug);
  const elementColor = ELEMENT_COLORS[trackElement];
  
  // Explicit external card image URLs by slug
  const CARD_URLS: Record<string, string> = {
    // Special/back + brand
    'back': getCardImageUrl('BACK'),
    'chxndler': getCardImageUrl('CHXNDLER'),
    'chxndler_home': getCardImageUrl('CHXNDLER'),

    // Element planet cards
    'water': getCardImageUrl('WATER'),
    'heart': getCardImageUrl('HEART'),
    'lightning': getCardImageUrl('LIGHTNING'),
    'darkness': getCardImageUrl('DARKNESS'),
    'center': getCardImageUrl('CHXNDLER'),

    // Cards by song
    'baby': getCardImageUrl('BABY'),
    'feeling-this': getCardImageUrl('FEELING THIS'),
    'colors-of-our-home': getCardImageUrl('COLORS OF OUR HOME'),
    'tienes-un-amigo': getCardImageUrl('TIENES UN AMIGO'),
    'alone': getCardImageUrl('ALONE'),
    'always-on-my-mind': getCardImageUrl('ALWAYS ON MY MIND'),
    'always-on-my-mind-remix': getCardImageUrl('ALWAYS ON MY MIND (REMIX)'),
    'be-my-bee': getCardImageUrl('BE MY BEE'),
    'be-my-bee-acoustic': getCardImageUrl('BE MY BEE (ACOUSTIC)'),
    'blue': getCardImageUrl('BLUE'),
    'brain-freeze': getCardImageUrl('BRAIN FREEZE'),
    'cheerleader': getCardImageUrl('CHEERLEADER'),
    'colors-of-our-home-bluma': getCardImageUrl('COLORS OF OUR HOME (BLUMA GAME SOUNDTRACK)'),
    'colors-of-our-home-bluma-game-soundtrack': getCardImageUrl('COLORS OF OUR HOME (BLUMA GAME SOUNDTRACK)'),
    'colors-of-our-home-acoustic': getCardImageUrl('COLORS OF OUR HOME (ACOUSTIC)'),
    'game-boy-heart': getCardImageUrl('GAME BOY HEART'),
    'home': getCardImageUrl('HOME'),
    'home-acoustic': getCardImageUrl('HOME (ACOUSTIC)'),
    'letting-go': getCardImageUrl('LETTING GO'),
    'make-believe': getCardImageUrl('MAKE BELIEVE'),
    'house-party': getCardImageUrl('HOUSE PARTY'),
    'i-might-fall-in-love-with-you': getCardImageUrl('I MIGHT FALL IN LOVE WITH YOU'),
    'little-black-heart': getCardImageUrl('LITTLE BLACK HEART'),
    'kid-forever': getCardImageUrl('KID FOREVER'),
    'love-me': getCardImageUrl('LOVE ME'),
    'love-me-acoustic': getCardImageUrl('LOVE ME (ACOUSTIC)'),
    'house-party-acoustic': getCardImageUrl('HOUSE PARTY (ACOUSTIC)'),
    'ocean-girl-remix': getCardImageUrl('OCEAN GIRL (REMIX)'),
    'ocean-girl': getCardImageUrl('OCEAN GIRL'),
    'ocean-girl-acoustic': getCardImageUrl('OCEAN GIRL (ACOUSTIC)'),
    'pink-moon': getCardImageUrl('PINK MOON'),
    'somebody-to-love': getCardImageUrl('SOMEBODY TO LOVE'),
    'were-just-friends-dmvrco-remix': `${SUPABASE_CARDS_BASE_URL}/were-just-friends-dmvcrco-remix.webp`,
    'were-just-friends-acoustic': `${SUPABASE_CARDS_BASE_URL}/WERE-JUST-FRIENDS-ACOUSTIC.webp`,
    'were-just-friends': `${SUPABASE_CARDS_BASE_URL}/were-just-friends.webp`,
    'were-just-friends-mickey-jas-remix': `${SUPABASE_CARDS_BASE_URL}/${encodeSupabasePath("WE'RE JUST FRIENDS (mickey jas REMIX).webp")}`,
    'collide': getCardImageUrl('COLLIDE'),
    'mr-brightside': getCardImageUrl('MR. BRIGHTSIDE'),
    'paris': getCardImageUrl('PARIS'),
    'pokemon': getCardImageUrl('POKEMON'),
    'sugar-were-going-down': getCardImageUrl("SUGAR WE'RE GOING DOWN"),
    'whats-my-age-again': getCardImageUrl("WHAT'S MY AGE AGAIN?"),
  };
  const [showCard, setShowCard] = useState(false);
  const [cardFlipped, setCardFlipped] = useState(false); // legacy flag, kept for compatibility
  // Drag-to-rotate state like HeartCoin cards tab
  const [cardRotation, setCardRotation] = useState(0);
  const [isAnimatingFlip, setIsAnimatingFlip] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [hasRealCard, setHasRealCard] = useState(false);
  const [showShipping, setShowShipping] = useState(false);
  const [shippingForm, setShippingForm] = useState({ email: '', phone_number: '', full_name: '', address_line1: '', address_line2: '', city: '', state: '', zip: '', country: '' });
  const [shippingStatus, setShippingStatus] = useState<'idle' | 'saving' | 'success' | 'error'>('idle');
  const [shippingAttempted, setShippingAttempted] = useState(false);
  const [sendCardPressed, setSendCardPressed] = useState(false);
  const [heartParticles, setHeartParticles] = useState<{id: number, x: number, y: number}[]>([]);
  const [showYoureIn, setShowYoureIn] = useState(false);

  // In the cockpit, expand the card into the blue display viewport itself.
  // Measuring its frame keeps the top bar clear and fills the display to its bottom.
  useEffect(() => {
    if (!showCard || !inline) return;
    const panel = coverRootRef.current?.closest('.hud-panel-responsive');
    if (!panel) return;
    const updateRect = () => {
      const rect = panel.getBoundingClientRect();
      const top = Math.max(0, rect.top);
      const bottom = Math.min(window.innerHeight, rect.bottom);
      setCoverDisplayRect({ top, left: rect.left, width: rect.width, height: Math.max(0, bottom - top) });
    };
    updateRect();
    const observer = new ResizeObserver(updateRect);
    observer.observe(panel);
    window.addEventListener('resize', updateRect);
    window.addEventListener('scroll', updateRect, true);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', updateRect);
      window.removeEventListener('scroll', updateRect, true);
    };
  }, [showCard, inline]);
  
  // Get current track info from unified audio provider
  const { currentTrack } = useAudio();
  const { user } = useAuth();
  
  

  
  // ELEMENT popover state
  const [showElementsPopover, setShowElementsPopover] = useState(false);
  const [elementsLoading, setElementsLoading] = useState(false);
  const [elementsError, setElementsError] = useState<string | null>(null);
  const [elementsContent, setElementsContent] = useState('');
  // Selected element to display within Elements popover; null shows only intro
  type ElementKey = 'water' | 'heart' | 'lightning' | 'darkness';
  const [selectedElement, setSelectedElement] = useState<ElementKey | null>(null);
  // Hovered element for hover effects
  const [hoveredElement, setHoveredElement] = useState<ElementKey | null>(null);
  // Parse ELEMENTS.md content for structured rendering
  const parseElementsContent = (content: string) => {
    if (!content) return { title: '', intro: '', elements: {} as Record<ElementKey, { heading: string; text: string }> };
    
    const lines = content.split(/\r?\n/);
    type Key = ElementKey;
    const keyFromHeading = (s: string): Key | null => {
      const t = s.trim().toLowerCase();
      if (t.startsWith('💧 water')) return 'water';
      if (t.startsWith('🩷 heart')) return 'heart';
      if (t.startsWith('⚡️ lightning') || t.startsWith('⚡ lightning')) return 'lightning';
      if (t.startsWith('🌑 darkness')) return 'darkness';
      return null;
    };
    
    let title = '';
    let intro = '';
    const elements: Record<ElementKey, { heading: string; text: string }> = {} as any;
    
    let currentElement: ElementKey | null = null;
    let buffer: string[] = [];
    let introBuffer: string[] = [];
    let afterTitle = false;
    
    if (process.env.NODE_ENV !== "production") console.log('🔍 Parsing content with', lines.length, 'lines'); // Debug
    
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const asKey = keyFromHeading(line);
      
      // First line is the title
      if (i === 0 && line.trim()) {
        title = line.trim();
        afterTitle = true;
        if (process.env.NODE_ENV !== "production") console.log('📌 Title:', title); // Debug
        continue;
      }
      
      // Found an element heading
      if (asKey) {
        if (process.env.NODE_ENV !== "production") console.log('🎯 Found element:', asKey, 'at line', i); // Debug
        
        // Save previous intro content
        if (!currentElement && introBuffer.length) {
          intro = introBuffer.join('\n').trim();
          introBuffer = [];
        }
        
        // Save previous element content
        if (currentElement && buffer.length) {
          elements[currentElement].text = buffer.join('\n').trim();
          if (process.env.NODE_ENV !== "production") console.log('💾 Saved content for', currentElement, ':', elements[currentElement].text.substring(0, 50) + '...'); // Debug
          buffer = [];
        }
        
        currentElement = asKey;
        elements[asKey] = { heading: line.trim(), text: '' };
        continue;
      }
      
      // Collect content
      if (currentElement) {
        buffer.push(line);
      } else if (afterTitle) {
        introBuffer.push(line);
      }
    }
    
    // Save final content
    if (!currentElement && introBuffer.length) {
      intro = introBuffer.join('\n').trim();
    }
    if (currentElement && buffer.length) {
      elements[currentElement].text = buffer.join('\n').trim();
      if (process.env.NODE_ENV !== "production") console.log('💾 Final save for', currentElement, ':', elements[currentElement].text.substring(0, 50) + '...'); // Debug
    }
    
    if (process.env.NODE_ENV !== "production") console.log('📋 Parsed elements:', Object.keys(elements)); // Debug
    
    return { title, intro, elements };
  };
  
  // Render title above image (clickable to reset to intro)
  const renderElementsTitle = (content: string) => {
    const { title } = parseElementsContent(content);
    return title ? (
      <div 
        style={{ 
          fontSize: 16, 
          fontWeight: 800, 
          margin: '16px 0 10px', 
          lineHeight: 1.6, 
          textShadow: '0 0 12px rgba(242,239,29,1), 0 0 26px rgba(242,239,29,0.75)', 
          textAlign: 'center',
          cursor: 'pointer',
          transition: 'opacity 0.2s ease'
        }}
        onMouseDown={(e) => {
          e.preventDefault();
          e.stopPropagation(); // Prevent event from bubbling up
        }}
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation(); // Prevent event from bubbling up
          setSelectedElement(null); // Reset to intro text
          try { sfx.play('click', 0.4); } catch {}
        }}
        onMouseEnter={() => {
          try { sfx.play('hover', 0.25); } catch {}
        }}
        onMouseOver={(e) => {
          e.currentTarget.style.opacity = '0.8';
        }}
        onMouseOut={(e) => {
          e.currentTarget.style.opacity = '1';
        }}
        title="Click to return to intro"
      >
        {title}
      </div>
    ) : null;
  };
  
  // Render content below image (intro or selected element)
  const renderElementsContent = (content: string) => {
    // Hardcode the updated content to avoid caching issues
    const updatedElements = {
      water: {
        heading: '💧 WATER',
        text: 'Soft yet powerful, WATER represents flow, adaptability, and emotional depth. It carries themes of change, healing, and trusting life\'s current. WATER songs move like tides, calm and cleansing, inviting you to release control and let the moment guide you.'
      },
      heart: {
        heading: '🩷 HEART',
        text: 'HEART embodies emotion, vulnerability, and connection. It symbolizes love, compassion, and the courage to stay open. HEART songs are tender, raw, and real, pulling you into the spaces where feeling becomes truth and connection begins.'
      },
      lightning: {
        heading: '⚡️ LIGHTNING',
        text: 'LIGHTNING holds energy, passion, and awakening. It represents breakthroughs, inspiration, and sudden clarity. These songs are fast, alive, and electric, striking with intensity and capturing the rush of change when everything shifts at once.'
      },
      darkness: {
        heading: '🌑 DARKNESS',
        text: 'DARKNESS carries mystery, shadow, and transformation. It symbolizes the unknown and the growth that rises from struggle. These songs dive into heartbreak, isolation, and truth, revealing that darkness is not the enemy but the place where transformation starts and light returns.'
      }
    };
    
    // Default intro text to show when no element is selected
    const defaultIntro = `Every song in the Heartverse is born from an element — a living force with its own energy and emotion. Each element tells a different truth.
⚡️ Lightning awakens.
🩷 Heart connects.
🌑 Darkness transforms.
💧 Water heals.
Together, they form the emotional ecosystem of the HEARTVERSE.`;
    
    let contentToShow = defaultIntro; // Default to summary text
    
    if (selectedElement && updatedElements[selectedElement]) {
      if (process.env.NODE_ENV !== "production") console.log(`🎯 Showing content for selected element: ${selectedElement}`);
      const element = updatedElements[selectedElement];

      // Special handling: HEART shows only the title "LOVE AND CONNECTION"
      if (selectedElement === 'heart') {
        return (
          <div style={{ lineHeight: 1.6, fontSize: 15, textShadow: '0 0 12px rgba(242,239,29,1), 0 0 26px rgba(242,239,29,0.75)' }}>
            <div style={{ textAlign: 'center', fontWeight: 800 }}>
              LOVE AND CONNECTION
            </div>
          </div>
        );
      }

      // Default rendering for other elements
      return (
        <div style={{ lineHeight: 1.6, fontSize: 15, textShadow: '0 0 12px rgba(242,239,29,1), 0 0 26px rgba(242,239,29,0.75)' }}>
          <div style={{ textAlign: 'center', fontWeight: 700, marginBottom: '8px' }}>
            {element.heading}
          </div>
          <div style={{ textAlign: 'left' }}>
            {element.text}
          </div>
        </div>
      );
    }
    
    return (
      <div style={{ lineHeight: 1.6, fontSize: 15, textShadow: '0 0 12px rgba(242,239,29,1), 0 0 26px rgba(242,239,29,0.75)' }}>
        <div style={{ whiteSpace: 'pre-wrap' }}>
          {contentToShow}
        </div>
      </div>
    );
  };

  // Handle element selection without closing popup
  const selectElement = async (key: ElementKey) => {
    try {
      // Select the element section to reveal; keep intro visible
      if (process.env.NODE_ENV !== "production") console.log(`🔥 Element selected: ${key}`); // Debug log
      setSelectedElement(key);
      try { 
        const a = chimeAudioRef.current; 
        if (a && a.readyState >= 2) { 
          a.currentTime = 0; 
          a.volume = 0.6; 
          a.play().catch(() => {}); 
        }
      } catch {}

      // Save to user profile selected_element field
      try {
        await fetch('/api/profile/element', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ selected_element: key }),
          credentials: 'include'
        });
        // Update the local state for the Heart Coin display
        setUserSelectedElement(key);
      } catch (error) {
        if (process.env.NODE_ENV !== "production") console.warn('Failed to save selected element:', error);
      }
    } catch {}
  };
  
  // Load user's previously selected element
  useEffect(() => {
    if (showElementsPopover) {
      fetch('/api/profile/element', { credentials: 'include' })
        .then(res => res.json())
        .then(data => {
          if (data?.selected_element) {
            setSelectedElement(data.selected_element);
          }
        })
        .catch(() => {}); // Ignore errors
    }
  }, [showElementsPopover]);
  const elementBtnRef = useRef<HTMLButtonElement | null>(null);
  const [elementsPopoverPos, setElementsPopoverPos] = useState<{ left: number; top: number; width?: number } | null>(null);
  const closeCoverRef = useRef(null);
  // Plays when opening the card from the cover art
  const openDingRef = useRef(null);
  // Plays when flipping the card front/back
  const flipCoverRef = useRef(null);
  // Plays a subtle sound when scrolling elements popover
  const scrollAudioRef = useRef<HTMLAudioElement | null>(null);
  const lastScrollSoundRef = useRef<number>(0);
  // Plays when selecting an element quadrant
  const chimeAudioRef = useRef<HTMLAudioElement | null>(null);

  // Warm audio buffers exactly once after first user gesture.
  const coverWarmedUp = useRef(false);
  useEffect(() => {
    const warmUp = () => {
      if (coverWarmedUp.current) return;
      coverWarmedUp.current = true;
      const refs = [closeCoverRef, openDingRef, flipCoverRef, scrollAudioRef, chimeAudioRef];
      let count = 0;
      refs.forEach(ref => {
        try { const el = ref.current as HTMLAudioElement | null; if (el) { el.load(); count++; } } catch {}
      });
      try {
        if (typeof window !== 'undefined' && (window as any).__DEBUG_AUDIO_WARMUP__) {
          if (process.env.NODE_ENV !== "production") console.debug(`[CoverHologram] warm-up ran once, loaded ${count} audio elements`);
        }
      } catch {}
    };
    const onPointer = () => warmUp();
    const onKey = () => warmUp();
    window.addEventListener('pointerdown', onPointer, { once: true });
    window.addEventListener('keydown', onKey, { once: true });
    return () => {
      window.removeEventListener('pointerdown', onPointer);
      window.removeEventListener('keydown', onKey);
    };
  }, []);

  // Compute effective slug and preferred card image path (overridden by CARD_URLS when available)
  const effectiveSlug = (() => {
    // Prefer explicit slug when provided; else derive a diacritic-safe slug from title
    const safeFromTitle = title
      .toLowerCase()
      .normalize('NFD')
      // Remove combining diacritics (e.g., é -> e)
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[’'\"]/g, '')
      .replace(/[()]/g, ' ')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');
    return (slug && slug.toLowerCase()) || safeFromTitle;
  })();
  // Prefer card image that mirrors the cover filename when available
  const coverFilename = src && src.includes('/covers/') ? src.split('/').pop() : null;
  const localCardFromCover = coverFilename ? getCardImageUrl(coverFilename.replace(/\.\w+$/, '')) : null;
  // Fallback to a title-based card filename (files are stored as WEBP with title casing)
  const computedCardSrc = localCardFromCover || getCardImageUrl(title);
  const explicitCardSrc = CARD_URLS[effectiveSlug];
  const localCoverFallbackSrc = songCoverPath(effectiveSlug, title);

  // Open card when dispatched from HeartverseCardModal (only for the chxndler_home instance)
  useEffect(() => {
    if (slug !== 'chxndler_home') return;
    const handler = () => setShowCard(true);
    window.addEventListener('openChxndlerCardDirect', handler);
    return () => window.removeEventListener('openChxndlerCardDirect', handler);
  }, [slug]);

  useEffect(() => {
    setMounted(true);
    // If an explicit external card URL is defined, trust it
    if (explicitCardSrc) { setHasRealCard(true); return; }
    // Otherwise probe local fallbacks as before
    const img = new window.Image();
    img.onload = () => setHasRealCard(true);
    img.onerror = () => {
      const fallbackFilename = src.includes('/covers/') ? src.split('/').pop() : null;
      if (fallbackFilename) {
        const img2 = new window.Image();
        img2.onload = () => setHasRealCard(true);
        img2.onerror = () => {
          const asciiFromTitle = title
            .toLowerCase()
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .replace(/[''\"]/g, '')
            .replace(/[()]/g, ' ')
            .replace(/[^a-z0-9]+/g, '-')
            .replace(/^-+|-+$/g, '');
          const lastTry = getCardImageUrl(asciiFromTitle);
          const img3 = new window.Image();
          img3.onload = () => setHasRealCard(true);
          img3.onerror = () => setHasRealCard(false);
          img3.src = lastTry;
        };
        img2.src = getCardImageUrl(fallbackFilename.replace(/\.\w+$/, ''));
      } else {
        setHasRealCard(false);
      }
    };
    img.src = computedCardSrc;
  }, [src, slug, title, explicitCardSrc, computedCardSrc]);
  
  const handleClick = () => {
    // Play card ding when opening the card (do not play flip)
    try { 
      const a = openDingRef.current; 
      if (a && a.readyState >= 2) { 
        a.currentTime = 0; 
        a.volume = 0.6; 
        a.play().catch(()=>{}); 
      } 
    } catch {}
    
    setShowCard(true);
    // Preserve optional callback for external hooks (no tracking here anymore)
    try { if (onCardOpen) onCardOpen(); } catch {}
  };

  const handleShippingSubmit = async () => {
    setShippingAttempted(true);
    const { email, full_name, address_line1, city, state, zip, country } = shippingForm;
    if (!email || !full_name || !address_line1 || !city || !state || !zip || !country) {
      try { sfx.play('scroll', 0.5); } catch {}
      return;
    }

    try {
      setShippingStatus('saving');
      const res = await fetch('/api/cards/order-chxndler', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(shippingForm),
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || 'Failed');
      try { sfx.play('success', 0.7); } catch {}
      setShippingStatus('success');
    } catch (err) {
      console.error('[order-chxndler] submit error:', err);
      setShippingStatus('error');
    }
  };

  // Reset flip state and rotation when modal closes
  useEffect(() => {
    if (!showCard) {
      setCardFlipped(false);
      setCardRotation(0);
      setIsAnimatingFlip(false);
      setShowElementsPopover(false);
      setShowShipping(false);
      setShippingStatus('idle');
      setShippingAttempted(false);
      setShippingForm({ email: '', phone_number: '', full_name: '', address_line1: '', address_line2: '', city: '', state: '', zip: '', country: '' });
    }
  }, [showCard]);

  // Listen for Escape key
  useEffect(() => {
    if (!showCard) return;
    const onKey = (e) => { if (e.key === 'Escape') setShowCard(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [showCard]);

  // Close Elements popover on outside click / Escape
  useEffect(() => {
    if (!showElementsPopover) return;
    const onDoc = (e: MouseEvent) => {
      const t = e.target as HTMLElement;
      const withinBtn = elementBtnRef.current && t && elementBtnRef.current.contains(t);
      const dialog = document.querySelector('[aria-label="Elements"]');
      const withinDialog = dialog && t && (dialog as HTMLElement).contains(t);
      
      // Check if click is on a quadrant button by checking for the elt-q class
      const isQuadrantButton = t && (t.classList?.contains('elt-q') || t.closest('.elt-q'));
      
      if (!withinBtn && !withinDialog && !isQuadrantButton) { 
        try { sfx.play('close', 0.4); } catch {}; 
        setShowElementsPopover(false); 
      }
    };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { try { sfx.play('close', 0.4); } catch {}; setShowElementsPopover(false); } };
    document.addEventListener('mousedown', onDoc);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', onDoc); document.removeEventListener('keydown', onKey); };
  }, [showElementsPopover]);

  return (
    <motion.div
      ref={coverRootRef}
      className={`cover-hologram-container ${inline ? 'cover-hologram-inline' : ''} ${hovered ? 'hovered' : ''} ${inline ? 'relative rounded-[10px] border-2 border-[#19E3FF]/80 bg-cyan-400/10 shadow-[0_0_18px_rgba(25,227,255,0.35)] backdrop-blur-xl' : 'absolute left-1/2 z-30 -translate-x-1/2 rounded-2xl cursor-pointer border-2 border-[#19E3FF]/80 bg-cyan-400/10 backdrop-blur-xl'}`}
      style={inline ? { 
        // Make the cover touch the sides of the blue box: no extra padding compensation
        width: size,
      } : { 
        top: "calc(50% - 120px)", 
        transform: "translateX(-50%)",
        width: "360px"
      }}
      // Disable slide/tilt-in; render in-place without motion
      initial={{ opacity: 1, y: 0, rotateX: 0 }}
      animate={{ opacity: inline ? 1 : cockpit.cover.hologramOpacity, y: 0, rotateX: 0 }}
      transition={{ duration: 0 }}
      onClick={handleClick}
      onMouseEnter={() => { setHovered(true); try { sfx.play('hover', 0.35); } catch {} }}
      onMouseLeave={() => setHovered(false)}
      role="button"
      data-song={title}
      data-slug={(slug && slug.toLowerCase()) || title.toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, '')}
      tabIndex={0}
      onKeyDown={(e) => {
        const targetTag = (e.target as HTMLElement)?.tagName;
        if (targetTag === 'INPUT' || targetTag === 'TEXTAREA' || targetTag === 'SELECT') {
          return; // Let form fields (e.g. the shipping form rendered via portal) handle their own keys
        }
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          handleClick();
        }
      }}
      aria-label={`View ${title} card`}
    >
      <div className={inline ? 'cover-hologram-inner' : 'cover-hologram-inner p-0.5'}>
        <Image
          src={src}
          alt={`${title} cover`}
          width={size}
          height={size}
          className="cover-hologram-image rounded-2xl object-cover select-none w-full h-auto transition-all duration-150"
          onError={(event) => {
            const image = event.currentTarget;
            if (image.dataset.coverFallback) return;
            image.dataset.coverFallback = '1';
            image.src = localCoverFallbackSrc || '/covers/CHXNDLER.webp';
          }}
          // Mirror attributes onto the image for robust targeting
          data-song={title}
          data-slug={(slug && slug.toLowerCase()) || title.toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, '')}
          priority
        />
      </div>
      {!inline && <div className="px-3 pb-3 text-center text-xs text-white/70">{title}</div>}
      
      {showCard && mounted ? createPortal(
        <div
          className="fixed z-[2147483647]"
          style={{
            ...(inline && coverDisplayRect
              ? {
                  top: coverDisplayRect.top,
                  left: coverDisplayRect.left,
                  width: coverDisplayRect.width,
                  height: coverDisplayRect.height,
                }
              : {
                  top: '62px',
                  bottom: 'calc(var(--light-beam-boundary) + var(--beam-height, 68px))',
                  left: '50%',
                  transform: 'translateX(-50%)',
                  width: 'calc(var(--display-width) + 32px)',
                }),
          }}
          onClick={() => {
            try { const a = closeCoverRef.current; if (a && a.readyState >= 2) { a.currentTime = 0; a.volume = 0.6; a.play().catch(()=>{}); } } catch {}
            setShowCard(false);
          }}
        >
          <div
            className="absolute inset-0 flex items-center justify-center"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Blue container with card - matches blue display dimensions */}
            <div
              className="relative rounded-2xl p-4 flex flex-col items-center overflow-hidden"
              style={{
                background: 'rgba(25, 227, 255, 0.45)',
                backdropFilter: 'blur(24px)',
                WebkitBackdropFilter: 'blur(24px)',
                boxShadow: '0 0 60px rgba(25, 227, 255, 0.45), inset 0 0 0 1px rgba(25, 227, 255, 0.35)',
                width: '100%',
                height: '100%',
              }}
            >
              {/* Close Button */}
              <button
                onClick={() => {
                  try { const a = closeCoverRef.current; if (a && a.readyState >= 2) { a.currentTime = 0; a.volume = 0.6; a.play().catch(()=>{}); } } catch {}
                  setShowCard(false);
                }}
                onMouseEnter={() => { try { sfx.play('hover', 0.45); } catch {} }}
                className="absolute top-2 right-2 w-8 h-8 bg-[#19E3FF] hover:bg-[#19E3FF]/80 rounded-full flex items-center justify-center text-black font-bold transition-all duration-200 z-10 shadow-[0_0_20px_rgba(25,227,255,0.8)]"
              >
                ×
              </button>

              {/* GET YOUR CARD button - homepage only, above card */}
              {slug === 'chxndler_home' && !showShipping && (
                <div className="mb-3 flex justify-center">
                  <button
                    type="button"
                    className="px-6 py-2 rounded-lg font-bold text-sm get-card-pulse"
                    style={{
                      background: 'radial-gradient(100% 100% at 50% 20%, rgba(255,255,210,0.95), #F2EF1D)',
                      color: '#001014',
                      border: '1px solid rgba(255,255,255,.24)',
                    }}
                    onMouseEnter={() => { try { sfx.play('hover', 0.45); } catch {} }}
                    onClick={() => {
                      try { sfx.play('click', 0.7); } catch {}
                      setShowShipping(true);
                    }}
                  >
                    CLAIM THIS CARD
                  </button>
                </div>
              )}

              {/* COLLECT CARD button - song cards only, above card */}
              {slug !== 'chxndler_home' && hasRealCard && (
                <div className="mb-3 flex justify-center">
                  <button
                    type="button"
                    className="px-6 py-2 rounded-lg font-bold text-sm transition-all duration-200"
                    style={{
                      background: 'radial-gradient(100% 100% at 50% 20%, rgba(255,255,210,0.95), #F2EF1D)',
                      color: '#001014',
                      boxShadow: '0 0 20px rgba(242,239,29,.55), inset 0 2px 0 rgba(255,255,255,.6), inset 0 -8px 16px rgba(0,0,0,.22)',
                      border: '1px solid rgba(255,255,255,.24)',
                    }}
                    onMouseEnter={() => { try { sfx.play('hover', 0.45); } catch {} }}
                    onClick={(e) => {
                      try { e.preventDefault(); } catch {}
                      try { sfx.play('click', 0.7); } catch {}
                      setShowCard(false);
                      try {
                        delete (window as any).priceHeartCoinsInitialTab;
                        delete (window as any).priceHeartCoinsSelectedCard;
                        delete (window as any).priceHeartCoinsFromStore;
                      } catch {}
                      try {
                        const cardTitle = title;
                        const eventSlug = (slug || cardTitle || '')
                          .toLowerCase()
                          .trim()
                          .replace(/\s+/g, '-')
                          .replace(/[^a-z0-9-]/g, '');
                        const heartCoinEvent = new CustomEvent('openHeartCoinCards', {
                          detail: {
                            cardTitle: cardTitle,
                            songSlug: eventSlug,
                            cardSrc: src,
                            element: trackElement
                          }
                        });
                        window.dispatchEvent(heartCoinEvent);
                      } catch {}
                    }}
                  >
                    COLLECT CARD
                  </button>
                </div>
              )}

              {/* Card Image */}
              {!(slug === 'chxndler_home' && showShipping) && <div
                className="relative card-float-animation"
                style={{
                  width: 'auto',
                  maxWidth: '100%',
                  // Real trading-card proportions (63×88mm) — matches the 716×1000 card art,
                  // so the rounded corners land on the card itself, not on letterbox space
                  aspectRatio: CARD_ASPECT_RATIO,
                  flex: '1 1 0',
                  minHeight: 0,
                  overflow: 'hidden',
                }}
              >
                <TiltSpinCard
                  className="relative w-full h-full"
                  maxRotateX={10}
                  sensitivity={0.3}
                  returnDuration={400}
                  enableSpin={true}
                  spinSensitivity={0.8}
                  onRotationChange={setCardRotation}
                  onClick={() => {
                    try {
                      const a = flipCoverRef.current as HTMLAudioElement | null;
                      if (a && a.readyState >= 2) {
                        a.currentTime = 0;
                        a.volume = 0.45;
                        a.play().catch(() => {});
                      }
                    } catch {}
                    setIsAnimatingFlip(true);
                    setCardRotation(prev => prev + 180);
                    setCardFlipped(v => !v);
                    setTimeout(() => setIsAnimatingFlip(false), 500);
                  }}
                >
                  {/* Front side */}
                  <TradingCardFace
                    src={explicitCardSrc || computedCardSrc}
                    alt={title}
                    rotation={cardRotation}
                    animating={isAnimatingFlip}
                    onError={(e)=>{
                      const target = e.currentTarget as HTMLImageElement;
                      const objectKey = title || 'unknown';
                      if (process.env.NODE_ENV !== "production") console.warn('[CardImage] Failed to load card image', { objectKey, attemptedUrl: target.src });
                      const fbFilename = src.includes('/covers/') ? src.split('/').pop() : null;
                      if (fbFilename) {
                        // Try card image derived from cover filename, then fall back to cover art itself
                        target.onerror = () => { target.onerror = null; target.src = src; };
                        target.src = getCardImageUrl(fbFilename.replace(/\.\w+$/, ''));
                      } else {
                        // Fall back to cover art instead of card back
                        target.src = src;
                      }
                    }}
                  />
                  {/* Back side */}
                  <TradingCardFace
                    src={getCardImageUrl('BACK')}
                    alt={`${title} card back`}
                    rotation={cardRotation + 180}
                    animating={isAnimatingFlip}
                    onError={(e)=>{
                      (e.currentTarget as HTMLImageElement).src = "/logo/CHXNDLER_Logo.png";
                    }}
                  />
                </TiltSpinCard>
              </div>}

              {/* Shipping mode - form only, no card image (homepage only) */}
              {slug === 'chxndler_home' && showShipping && (
                <div style={{ flex: '1 1 0', minHeight: 0, overflowY: 'auto', width: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8, padding: '4px 0 16px' }}>
                  {shippingStatus === 'success' ? (
                    <div className="text-center mt-2 flex flex-col items-center" style={{ gap: 2 }}>
                      <img src="https://hjpaiolhhugwzblarfix.supabase.co/storage/v1/object/public/cards/CHXNDLER%20gold.webp" alt="CHXNDLER gold" style={{ width: 200, height: 200, objectFit: 'contain' }} />
                      <div className="text-lg" style={{ color: 'rgba(255,255,255,0.9)', lineHeight: 1.2 }}>Your CHXNDLER Card is on the way.</div>
                      <div className="text-lg" style={{ color: '#F2EF1D', textShadow: '0 0 8px rgba(242,239,29,0.9), 0 0 16px rgba(242,239,29,0.6)', fontWeight: 'bold', lineHeight: 1.2 }}>ONE CARD IS GOLD.</div>
                      <div className="text-lg italic" style={{ color: 'rgba(255,255,255,0.7)', lineHeight: 1.2 }}>Find it and we'll make a song together.</div>
                      <button
                        type="button"
                        onClick={() => {
                          try { sfx.play('click', 0.5); } catch {}
                          setShowCard(false);
                          setTimeout(() => {
                            window.dispatchEvent(new CustomEvent('openWelcomeHomeModal'));
                          }, 250);
                        }}
                        onMouseEnter={() => { try { sfx.play('hover', 0.35); } catch {} }}
                        className="send-card-pulse w-full rounded-lg px-4 py-3 font-bold text-base border transition-all"
                        style={{
                          background: '#FF69B4',
                          border: '1px solid rgba(255,105,180,0.8)',
                          color: '#000',
                          boxShadow: '0 0 14px rgba(255,105,180,0.6)',
                        }}
                      >
                        {user ? 'Explore the Heartverse' : 'Join the Heartverse'}
                      </button>
                    </div>
                  ) : (
                    <div style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 5 }}>
                      {[
                        { key: 'full_name', placeholder: 'Full Name', type: 'text', required: true },
                        { key: 'address_line1', placeholder: 'Address Line 1', type: 'text', required: true },
                        { key: 'address_line2', placeholder: 'Address Line 2 (Optional)', type: 'text', required: false },
                      ].map(({ key, placeholder, type, required }) => (
                        <input
                          key={key}
                          type={type}
                          placeholder={placeholder}
                          value={shippingForm[key as keyof typeof shippingForm]}
                          onChange={(e) => setShippingForm(f => ({ ...f, [key]: e.target.value }))}
                          className="w-full px-3 py-1.5 rounded text-white text-sm placeholder-white/50"
                          style={{ background: 'rgba(255,255,255,0.1)', border: `1px solid ${shippingAttempted && required && !shippingForm[key as keyof typeof shippingForm] ? 'rgba(255,80,80,0.7)' : 'rgba(255,255,255,0.3)'}` }}
                          disabled={shippingStatus === 'saving'}
                        />
                      ))}
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 5 }}>
                        {[
                          { key: 'city', placeholder: 'City' },
                          { key: 'state', placeholder: 'State' },
                        ].map(({ key, placeholder }) => (
                          <input
                            key={key}
                            type="text"
                            placeholder={placeholder}
                            value={shippingForm[key as keyof typeof shippingForm]}
                            onChange={(e) => setShippingForm(f => ({ ...f, [key]: e.target.value }))}
                            className="px-3 py-1.5 rounded text-white text-sm placeholder-white/50"
                            style={{ background: 'rgba(255,255,255,0.1)', border: `1px solid ${shippingAttempted && !shippingForm[key as keyof typeof shippingForm] ? 'rgba(255,80,80,0.7)' : 'rgba(255,255,255,0.3)'}` }}
                            disabled={shippingStatus === 'saving'}
                          />
                        ))}
                      </div>
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 5 }}>
                        {[
                          { key: 'zip', placeholder: 'ZIP Code' },
                          { key: 'country', placeholder: 'Country' },
                        ].map(({ key, placeholder }) => (
                          <input
                            key={key}
                            type="text"
                            placeholder={placeholder}
                            value={shippingForm[key as keyof typeof shippingForm]}
                            onChange={(e) => setShippingForm(f => ({ ...f, [key]: e.target.value }))}
                            className="px-3 py-1.5 rounded text-white text-sm placeholder-white/50"
                            style={{ background: 'rgba(255,255,255,0.1)', border: `1px solid ${shippingAttempted && !shippingForm[key as keyof typeof shippingForm] ? 'rgba(255,80,80,0.7)' : 'rgba(255,255,255,0.3)'}` }}
                            disabled={shippingStatus === 'saving'}
                          />
                        ))}
                      </div>
                      <input
                        type="email"
                        placeholder="Email"
                        value={shippingForm.email}
                        onChange={(e) => setShippingForm(f => ({ ...f, email: e.target.value }))}
                        className="w-full px-3 py-1.5 rounded text-white text-sm placeholder-white/50"
                        style={{ background: 'rgba(255,255,255,0.1)', border: `1px solid ${shippingAttempted && !shippingForm.email ? 'rgba(255,80,80,0.7)' : 'rgba(255,255,255,0.3)'}` }}
                        disabled={shippingStatus === 'saving'}
                      />
                      <input
                        type="tel"
                        placeholder="Phone Number (Optional)"
                        value={shippingForm.phone_number}
                        onChange={(e) => setShippingForm(f => ({ ...f, phone_number: e.target.value }))}
                        className="w-full px-3 py-1.5 rounded text-white text-sm placeholder-white/50"
                        style={{ background: 'rgba(255,255,255,0.1)', border: '1px solid rgba(255,255,255,0.3)' }}
                        disabled={shippingStatus === 'saving'}
                      />
                      <div className="relative w-full mt-1">
                        {heartParticles.map(p => (
                          <span
                            key={p.id}
                            className="heart-particle"
                            style={{ '--tx': `${p.x}px`, '--ty': `${p.y}px` } as React.CSSProperties}
                          >💗</span>
                        ))}
                        <motion.button
                          animate={sendCardPressed ? { scale: 0.91 } : { scale: 1 }}
                          transition={{ duration: 0.12, ease: 'easeOut' }}
                          type="button"
                          onClick={() => {
                            try { sfx.play('heart-coin', 0.8); } catch {}
                            setSendCardPressed(true);
                            setTimeout(() => setSendCardPressed(false), 180);
                            const now = Date.now();
                            const particles = Array.from({ length: 8 }, (_, i) => {
                              const angle = (360 / 8) * i + (Math.random() * 30 - 15);
                              const rad = angle * Math.PI / 180;
                              const dist = 36 + Math.random() * 18;
                              return { id: now + i, x: Math.cos(rad) * dist, y: Math.sin(rad) * dist };
                            });
                            setHeartParticles(prev => [...prev, ...particles]);
                            setTimeout(() => setHeartParticles(prev => prev.filter(p => !particles.some(q => q.id === p.id))), 750);
                            handleShippingSubmit();
                          }}
                          onMouseEnter={() => { try { sfx.play('hover', 0.45); } catch {} }}
                          disabled={shippingStatus === 'saving'}
                          className={`w-full px-4 py-2 rounded-lg font-bold text-sm${shippingStatus === 'idle' && !sendCardPressed ? ' send-card-pulse' : ' transition-all duration-200'}`}
                          style={{
                            background: shippingStatus === 'error' ? 'rgba(255,165,0,0.2)' : 'radial-gradient(100% 100% at 50% 20%, rgba(255,180,230,0.95), #FC54AF)',
                            color: shippingStatus === 'error' ? '#FFB347' : '#fff',
                            border: shippingStatus === 'error' ? '1px solid rgba(255,165,0,0.6)' : '1px solid rgba(255,255,255,.24)',
                            opacity: shippingStatus === 'saving' ? 0.6 : 1,
                          }}
                        >
                          {shippingStatus === 'saving' ? 'Saving...' : shippingStatus === 'error' ? 'RETRY' : 'SEND MY CARD 💌'}
                        </motion.button>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* BROWSE ALL CARDS button - homepage only, below card, blue */}
              {slug === 'chxndler_home' && !showShipping && (
                <div className="mt-3 flex justify-center">
                  <button
                    type="button"
                    className="px-6 py-2 rounded-lg font-bold text-sm transition-all duration-200"
                    style={{
                      background: 'radial-gradient(100% 100% at 50% 20%, rgba(180,255,255,0.95), #19E3FF)',
                      color: '#001014',
                      boxShadow: '0 0 20px rgba(25,227,255,.6), inset 0 2px 0 rgba(255,255,255,.6), inset 0 -8px 16px rgba(0,0,0,.22)',
                      border: '1px solid rgba(255,255,255,.24)',
                    }}
                    onMouseEnter={() => { try { sfx.play('hover', 0.45); } catch {} }}
                    onClick={(e) => {
                      try { e.preventDefault(); } catch {}
                      try { sfx.play('click', 0.7); } catch {}
                      setShowCard(false);
                      try {
                        delete (window as any).priceHeartCoinsInitialTab;
                        delete (window as any).priceHeartCoinsSelectedCard;
                        delete (window as any).priceHeartCoinsFromStore;
                      } catch {}
                      try {
                        const heartCoinEvent = new CustomEvent('openHeartCoinCards', {
                          detail: {
                            cardTitle: 'CHXNDLER',
                            songSlug: 'chxndler',
                            cardSrc: src,
                            element: trackElement
                          }
                        });
                        window.dispatchEvent(heartCoinEvent);
                      } catch {}
                    }}
                  >
                    BROWSE ALL CARDS
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>,
        document.body
      ) : null}

      {/* Elements Popover (portal-rendered) */}
      {typeof document !== 'undefined' && showElementsPopover && elementsPopoverPos ? createPortal(
        <div
          role="dialog"
          aria-label="Elements"
          className="elements-popover holo-scrollbar-yellow"
          style={{
            position: 'fixed',
            // Shift slightly left from exact center
            left: 'calc(50% - 6px)',
            // Nudge popover further upward (very slight)
            top: (elementsPopoverPos.top - 54),
            transform: 'translateX(-50%)',
            padding: '14px 16px',
            borderRadius: 12,
            background: 'rgba(3,10,20,0.86)',
            border: '1px solid rgba(25,227,255,0.5)',
            boxShadow: '0 8px 24px rgba(0,0,0,0.35), 0 0 22px rgba(25,227,255,0.55)',
            backdropFilter: 'blur(8px)',
            color: '#F2EF1D',
            zIndex: 2147483647,
            // Slightly wider popover
            width: 'min(92vw, 420px)',
            maxWidth: 'min(92vw, 420px)',
            maxHeight: '44vh',
            overflowY: 'auto'
          } as any}
          onClick={(e) => e.stopPropagation()}
          onScroll={() => {
            try {
              const now = Date.now();
              if (now - lastScrollSoundRef.current > 260) {
                const a = scrollAudioRef.current as any;
                if (a) {
                  a.currentTime = 0;
                  a.volume = 0.25;
                  a.play().catch(() => {});
                }
                lastScrollSoundRef.current = now;
              }
            } catch {}
          }}
          onKeyDown={(e) => { if (e.key === 'Escape') { try { sfx.play('close', 0.4); } catch {}; setShowElementsPopover(false); } }}
        >
          {/* Close (X) button at top-right */}
          <button
            aria-label="Close"
            title="Close"
            onMouseEnter={() => { try { sfx.play('hover', 0.4); } catch {} }}
            onClick={() => { try { sfx.play('close', 0.4); } catch {}; setShowElementsPopover(false); }}
            style={{
              position: 'absolute',
              top: 8,
              right: 8,
              width: 30,
              height: 30,
              borderRadius: 999,
              border: '1px solid rgba(242,239,29,0.6)',
              background: 'rgba(0,0,0,0.5)',
              color: '#F2EF1D',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
              boxShadow: '0 0 16px rgba(242,239,29,0.35)',
              transition: 'transform 0.15s ease, box-shadow 0.15s ease'
            }}
            onMouseOver={(e)=>{ try { (e.currentTarget as HTMLButtonElement).style.transform = 'scale(1.08)'; (e.currentTarget as HTMLButtonElement).style.boxShadow = '0 0 24px rgba(242,239,29,0.75)'; } catch {} }}
            onMouseOut={(e)=>{ try { (e.currentTarget as HTMLButtonElement).style.transform = 'scale(1.0)'; (e.currentTarget as HTMLButtonElement).style.boxShadow = '0 0 16px rgba(242,239,29,0.35)'; } catch {} }}
          >
            <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden>
              <path fill="currentColor" d="M18.3 5.71L12 12l6.3 6.29-1.41 1.41L10.59 13.41 4.29 19.7 2.88 18.29 9.17 12 2.88 5.71 4.29 4.3 10.59 10.59 16.89 4.3z" />
            </svg>
          </button>

          {/* Title always shown above image */}
          {!elementsLoading && !elementsError && (
            renderElementsTitle(elementsContent || '')
          )}

          {/* Header image with clickable quadrants */}
          <div style={{ marginBottom: 8, display: 'grid', placeItems: 'center', position: 'relative' }}>
            <div style={{ position: 'relative', width: '58%', maxWidth: 280 }} id="elemental-container">
              <img
                src="/elements/elementals.webp?v=20241027"
                alt="Elementals"
                className="elt-img"
                style={{ display: 'block', width: '100%', height: 'auto', background: 'transparent' }}
              />
              {/* Quadrant overlay buttons */}
              {/* Mapping per request: TL=darkness, TR=heart, BL=water, BR=lightning */}
              <button 
                aria-label="Darkness" 
                title="Darkness" 
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  selectElement('darkness');
                }} 
                onMouseDown={(e) => {
                  e.stopPropagation();
                }}
                onMouseEnter={() => {
                  setHoveredElement('darkness');
                  try { sfx.play('hover', 0.25); } catch {}
                }}
                onMouseLeave={() => setHoveredElement(null)}
                className="elt-q elt-q-tl"
                data-element="darkness"
              />
              <button 
                aria-label="Heart" 
                title="Heart" 
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  selectElement('heart');
                }} 
                onMouseDown={(e) => {
                  e.stopPropagation();
                }}
                onMouseEnter={() => {
                  setHoveredElement('heart');
                  try { sfx.play('hover', 0.25); } catch {}
                }}
                onMouseLeave={() => setHoveredElement(null)}
                className="elt-q elt-q-tr"
                data-element="heart"
              />
              <button 
                aria-label="Water" 
                title="Water" 
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  selectElement('water');
                }} 
                onMouseDown={(e) => {
                  e.stopPropagation();
                }}
                onMouseEnter={() => {
                  setHoveredElement('water');
                  try { sfx.play('hover', 0.25); } catch {}
                }}
                onMouseLeave={() => setHoveredElement(null)}
                className="elt-q elt-q-bl"
                data-element="water"
              />
              <button 
                aria-label="Lightning" 
                title="Lightning" 
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  selectElement('lightning');
                }} 
                onMouseDown={(e) => {
                  e.stopPropagation();
                }}
                onMouseEnter={() => {
                  setHoveredElement('lightning');
                  try { sfx.play('hover', 0.25); } catch {}
                }}
                onMouseLeave={() => setHoveredElement(null)}
                className="elt-q elt-q-br"
                data-element="lightning"
              />
            </div>
            
            {/* Overlay highlights using mix-blend-mode to ensure visibility */}
            {(hoveredElement || selectedElement) && (
              <div 
                style={{
                  position: 'absolute',
                  top: selectedElement ? '0px' : '-8px',
                  left: '50%',
                  transform: 'translateX(-50%)',
                  width: '54%',
                  maxWidth: 260,
                  aspectRatio: '1',
                  pointerEvents: 'none',
                  zIndex: 10000,
                  mixBlendMode: 'screen'
                }}
              >
                {/* Active highlight */}
                {hoveredElement === 'darkness' && (
                  <div 
                    className="elt-q-tl"
                    style={{
                      position: 'absolute',
                      top: 0,
                      left: 0,
                      width: '100%',
                      height: '100%',
                      background: 'radial-gradient(circle at center, rgba(255,255,255,0.4) 0%, rgba(255,255,255,0.2) 40%, transparent 70%)',
                      filter: 'blur(1px)',
                      animation: 'pulse 2s infinite'
                    }}
                  />
                )}
                {hoveredElement === 'heart' && (
                  <div 
                    className="elt-q-tr"
                    style={{
                      position: 'absolute',
                      top: 0,
                      left: 0,
                      width: '100%',
                      height: '100%',
                      background: 'radial-gradient(circle at center, rgba(252,84,175,0.6) 0%, rgba(252,84,175,0.3) 40%, transparent 70%)',
                      filter: 'blur(1px)',
                      animation: 'pulse 2s infinite'
                    }}
                  />
                )}
                {hoveredElement === 'water' && (
                  <div 
                    className="elt-q-bl"
                    style={{
                      position: 'absolute',
                      top: 0,
                      left: 0,
                      width: '100%',
                      height: '100%',
                      background: 'radial-gradient(circle at center, rgba(56,182,255,0.6) 0%, rgba(56,182,255,0.3) 40%, transparent 70%)',
                      filter: 'blur(1px)',
                      animation: 'pulse 2s infinite'
                    }}
                  />
                )}
                {hoveredElement === 'lightning' && (
                  <div 
                    className="elt-q-br"
                    style={{
                      position: 'absolute',
                      top: 0,
                      left: 0,
                      width: '100%',
                      height: '100%',
                      background: 'radial-gradient(circle at center, rgba(242,239,29,0.6) 0%, rgba(242,239,29,0.3) 40%, transparent 70%)',
                      filter: 'blur(1px)',
                      animation: 'pulse 2s infinite'
                    }}
                  />
                )}
                
                {/* Selected state - steadier glow */}
                {selectedElement === 'darkness' && !hoveredElement && (
                  <div 
                    className="elt-q-tl"
                    style={{
                      position: 'absolute',
                      top: 0,
                      left: 0,
                      width: '100%',
                      height: '100%',
                      background: 'radial-gradient(circle at center, rgba(255,255,255,0.3) 0%, rgba(255,255,255,0.15) 50%, transparent 80%)',
                      filter: 'blur(2px)'
                    }}
                  />
                )}
                {selectedElement === 'heart' && !hoveredElement && (
                  <div 
                    className="elt-q-tr"
                    style={{
                      position: 'absolute',
                      top: 0,
                      left: 0,
                      width: '100%',
                      height: '100%',
                      background: 'radial-gradient(circle at center, rgba(252,84,175,0.4) 0%, rgba(252,84,175,0.2) 50%, transparent 80%)',
                      filter: 'blur(2px)'
                    }}
                  />
                )}
                {selectedElement === 'water' && !hoveredElement && (
                  <div 
                    className="elt-q-bl"
                    style={{
                      position: 'absolute',
                      top: 0,
                      left: 0,
                      width: '100%',
                      height: '100%',
                      background: 'radial-gradient(circle at center, rgba(56,182,255,0.4) 0%, rgba(56,182,255,0.2) 50%, transparent 80%)',
                      filter: 'blur(2px)'
                    }}
                  />
                )}
                {selectedElement === 'lightning' && !hoveredElement && (
                  <div 
                    className="elt-q-br"
                    style={{
                      position: 'absolute',
                      top: 0,
                      left: 0,
                      width: '100%',
                      height: '100%',
                      background: 'radial-gradient(circle at center, rgba(242,239,29,0.4) 0%, rgba(242,239,29,0.2) 50%, transparent 80%)',
                      filter: 'blur(2px)'
                    }}
                  />
                )}
              </div>
            )}
          </div>

          {elementsLoading ? (
            <div style={{ fontSize: 15 }}>Loading…</div>
          ) : elementsError ? (
            <div style={{ fontSize: 15, color: '#ff7b7b' }}>{elementsError}</div>
          ) : (
            renderElementsContent(elementsContent || 'No elements content available.')
          )}
        </div>,
        document.body
      ) : null}

      <style jsx>{`
        /* Card floating animation */
        .card-float-animation {
          animation: cardFloat 3s ease-in-out infinite;
        }
        @keyframes cardFloat {
          0%, 100% { transform: translateY(0); }
          50% { transform: translateY(-8px); }
        }

        /* Cover Hologram Hover Effects */
        .cover-hologram-container {
          /* Grow the whole container (image + border) on hover */
          transition: scale .15s ease, box-shadow .2s ease !important;
          will-change: transform;
          transform-origin: 50% 50%;
          box-shadow: none;
          scale: 1;
        }
        /* Scale the entire container for a cohesive grow */
        .cover-hologram-container:hover,
        .cover-hologram-container.hovered {
          scale: 1.08;
        }
        .cover-hologram-container:hover,
        .cover-hologram-container.hovered {
          box-shadow: none !important;
        }
        
        .cover-hologram-image {
          filter: brightness(1.1) contrast(1.05) saturate(1.1);
          transition: filter .15s ease;
        }
        .cover-hologram-container:hover .cover-hologram-image,
        .cover-hologram-container.hovered .cover-hologram-image {
          filter: brightness(1.6) contrast(1.4) saturate(1.8);
        }
        .cover-hologram-inline:hover,
        .cover-hologram-inline.hovered {
          scale: 1 !important;
        }
        .cover-hologram-inline:hover .cover-hologram-image,
        .cover-hologram-inline.hovered .cover-hologram-image {
          filter: brightness(1.1) contrast(1.05) saturate(1.1);
        }
        
        .cover-glow-frame {
          box-shadow: inset 0 0 40px rgba(255,255,255,0.08);
          border-color: rgba(25, 227, 255, 0.6);
        }
        .cover-hologram-container:hover .cover-glow-frame,
        .cover-hologram-container.hovered .cover-glow-frame {
          border-color: rgba(25, 227, 255, 1);
          box-shadow: none;
        }
        /* Elements popover: no entrance animation, stronger scrollbar */
        .elements-popover { animation: none !important; transition: none !important; }
        .elements-popover::-webkit-scrollbar { width: 18px; }
        .elements-popover::-webkit-scrollbar-thumb {
          box-shadow:
            0 0 18px rgba(242,239,29,0.8),
            0 0 36px rgba(242,239,29,0.5),
            inset 0 0 10px rgba(255,255,255,0.22);
        }
        /* Clickable quadrants overlay for elementals image */
        .elt-img{ position: relative; z-index: 1; }
        .elt-q{ 
          position: absolute; 
          top: 0; 
          left: 0; 
          width: 100%; 
          height: 100%; 
          background: transparent; 
          border: 0; 
          padding: 0; 
          cursor: pointer; 
          z-index: 2;
        }
        .elt-q:focus-visible{ outline: 2px solid rgba(25,227,255,0.85); outline-offset: 2px; }
        
        /* Highlight divs use same clip paths as buttons */
        .elt-highlight{
          transition: all .2s ease;
        }
        
        /* Pulse animation for hover effects */
        @keyframes pulse {
          0%, 100% { opacity: 1; }
          50% { opacity: 0.7; }
        }
        
        /* Quarter-circle clip shapes matching the image quadrants */
        .elt-q-tl{ clip-path: polygon(50% 50%, 50% 0%, 43% 2%, 35% 6%, 27% 12%, 19% 19%, 12% 27%, 6% 35%, 2% 43%, 0% 50%, 50% 50%); }
        .elt-q-tr{ clip-path: polygon(50% 50%, 50% 0%, 57% 2%, 65% 6%, 73% 12%, 81% 19%, 88% 27%, 94% 35%, 98% 43%, 100% 50%, 50% 50%); }
        .elt-q-bl{ clip-path: polygon(50% 50%, 0% 50%, 2% 57%, 6% 65%, 12% 73%, 19% 81%, 27% 88%, 35% 94%, 43% 98%, 50% 100%, 50% 50%); }
        .elt-q-br{ clip-path: polygon(50% 50%, 100% 50%, 98% 57%, 94% 65%, 88% 73%, 81% 81%, 73% 88%, 65% 94%, 57% 98%, 50% 100%, 50% 50%); }
        
        /* Mobile responsive improvements */
        @media (max-width: 768px) {
          .elements-popover {
            width: min(95vw, 380px) !important;
            maxWidth: 95vw !important;
            left: 50% !important;
            transform: translateX(-50%) !important;
            padding: 12px 14px !important;
          }
          
          .elt-q {
            /* Larger touch targets on mobile */
            min-width: 44px;
            min-height: 44px;
          }
          
          .elt-q::after {
            /* Stronger visual feedback on mobile */
            transition: all .3s ease;
          }
          
          .elt-q.elt-q-hovered::after,
          .elt-q:active::after {
            box-shadow: inset 0 0 0 3px rgba(255,255,255,0.9), 0 0 25px rgba(255,255,255,0.7);
          }
        }
        
        @media (max-width: 480px) {
          .elements-popover {
            width: min(98vw, 340px) !important;
            maxWidth: 98vw !important;
            fontSize: 14px !important;
          }
          
          .card-modal {
            width: min(90vw, 260px) !important;
          }
        }
        /* ELEMENT button icon styles */
        .btn-element{
          position: relative; display:inline-grid; place-items:center;
          width: 36px; height: 36px; border-radius: 50%; font-weight:800; letter-spacing:.06em; font-size: 15px; line-height: 1.1;
          color:#001014; text-transform:none; font-family: InterLocal, system-ui, sans-serif;
          background: transparent; /* fill entirely with elementals.png */
          border: 0; /* remove border so image can fill completely */
          padding: 0; /* remove any padding */
          box-shadow: 0 0 8px ${elementColor}88; /* dynamic element color with 55% opacity */
          transition: transform .12s ease, box-shadow .18s ease, filter .18s ease;
          overflow: hidden; /* contain glow within the circular button */
          z-index: 12;
        }
        .btn-element-icon{ 
          position: absolute; 
          top: 50%;
          left: 50%;
          transform: translate(-50%, -50%);
          width: 105%; 
          height: 105%; 
          object-fit: cover !important; 
          display: block; 
          pointer-events: none; 
          border-radius: 50%; /* ensure the image itself is circular */
          margin: 0; /* remove any default margin */
        }
        .btn-element:hover{
          transform: scale(1.12);
          box-shadow:
            0 0 12px ${elementColor}F2, /* 95% opacity */
            0 0 20px ${elementColor}88, /* 55% opacity */
            inset 0 2px 0 rgba(255,255,255,.7),
            inset 0 -10px 18px rgba(0,0,0,.28);
          filter: saturate(1.08) brightness(1.07);
          animation: elementGlow 1.8s ease-in-out infinite;
        }
        .btn-element:active{ transform: scale(.98); }
        @keyframes elementGlow {
          0%, 100% {
            box-shadow: 0 0 12px ${elementColor}F2, 0 0 20px ${elementColor}88, inset 0 2px 0 rgba(255,255,255,.7), inset 0 -10px 18px rgba(0,0,0,.28);
          }
          50% {
            box-shadow: 0 0 16px ${elementColor}FF, 0 0 24px ${elementColor}B2, inset 0 2px 0 rgba(255,255,255,.75), inset 0 -12px 20px rgba(0,0,0,.3);
          }
        }
      `}</style>

      <audio ref={closeCoverRef} src="/audio/close.mp3" preload="none" />
      <audio ref={openDingRef} src="/audio/card-ding.mp3" preload="none" />
      <audio ref={flipCoverRef} src="/audio/flip.mp3" preload="none" />
      <audio ref={scrollAudioRef} src="/audio/scroll.mp3" preload="none" />
      <audio ref={chimeAudioRef} src="/audio/card-ding.mp3" preload="none" />

      {/* "You're In" overlay — shown after star fly-in animation completes */}
      {showYoureIn && typeof document !== 'undefined' && createPortal(
        <div
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 2147483647,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          {/* Blurred backdrop */}
          <div
            style={{
              position: 'absolute',
              inset: 0,
              background: 'rgba(0,0,0,0.55)',
              backdropFilter: 'blur(12px)',
            }}
            onClick={() => setShowYoureIn(false)}
          />

          {/* Modal card */}
          <div
            style={{
              position: 'relative',
              zIndex: 1,
              width: 'min(92vw, 540px)',
              borderRadius: 24,
              overflow: 'hidden',
              background: 'linear-gradient(160deg, rgba(120,60,160,0.82) 0%, rgba(56,60,180,0.78) 40%, rgba(30,120,200,0.75) 100%)',
              border: '1px solid rgba(255,105,180,0.35)',
              boxShadow: '0 8px 48px rgba(0,0,0,0.6), 0 0 60px rgba(252,84,175,0.18)',
              backdropFilter: 'blur(20px)',
              padding: '40px 28px 32px',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: 6,
              textAlign: 'center',
            }}
          >
            {/* Close button */}
            <button
              onClick={() => setShowYoureIn(false)}
              style={{
                position: 'absolute',
                top: 16,
                right: 16,
                width: 36,
                height: 36,
                borderRadius: '50%',
                background: 'rgba(255,255,255,0.15)',
                border: '1px solid rgba(255,255,255,0.3)',
                color: '#fff',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: 18,
                fontWeight: 'bold',
              }}
            >
              ×
            </button>

            {/* CHXNDLER gold card */}
            <img
              src="https://hjpaiolhhugwzblarfix.supabase.co/storage/v1/object/public/cards/CHXNDLER%20gold.webp"
              alt="CHXNDLER gold"
              style={{ width: 200, height: 200, objectFit: 'contain' }}
            />

            {/* Body text */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              <p style={{ fontSize: 20, color: 'rgba(255,255,255,0.92)', margin: 0 }}>
                Your CHXNDLER Card is on the way.
              </p>
              <p style={{ fontSize: 18, fontWeight: 700, color: '#F2EF1D', textShadow: '0 0 8px rgba(242,239,29,0.9), 0 0 16px rgba(242,239,29,0.6)', margin: 0 }}>
                ONE CARD IS GOLD.
              </p>
              <p style={{ fontSize: 18, fontStyle: 'italic', color: 'rgba(255,255,255,0.7)', margin: 0 }}>
                Find it and we&apos;ll make a song together.
              </p>
            </div>

            {/* Join button */}
            <button
              onClick={() => {
                try { sfx.play('click', 0.6); } catch {}
                setShowYoureIn(false);
                setTimeout(() => {
                  window.dispatchEvent(new CustomEvent('openWelcomeHomeModal'));
                }, 150);
              }}
              onMouseEnter={() => { try { sfx.play('hover', 0.35); } catch {} }}
              style={{
                marginTop: 8,
                width: '100%',
                padding: '14px 0',
                borderRadius: 14,
                background: 'radial-gradient(100% 100% at 50% 20%, rgba(255,180,220,0.95), #FC54AF)',
                border: '1px solid rgba(255,255,255,0.25)',
                color: '#fff',
                fontWeight: 700,
                fontSize: 18,
                cursor: 'pointer',
                boxShadow: '0 0 20px rgba(252,84,175,0.5)',
              }}
            >
              {user ? 'Explore the Heartverse' : 'Join the Heartverse'}
            </button>
          </div>
        </div>,
        document.body
      )}

    </motion.div>
  );
}
