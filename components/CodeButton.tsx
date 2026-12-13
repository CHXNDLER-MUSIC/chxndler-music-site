"use client";

import { useState } from "react";
import HeartverseButton from "@/components/HeartverseButton";
import { sfx } from "@/lib/sfx";

type Props = React.ButtonHTMLAttributes<HTMLButtonElement> & {
  asChild?: boolean;
  onHoverSound?: () => void;
  onCloseBlueDisplay?: () => void;
  onOpenBlueDisplay?: () => void;
  onBeamColorChange?: (color: string) => void;
  // UI state prop from parent; do not forward to DOM
  isActive?: boolean;
  // External control for the code popout
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
};

export default function CodeButton({ asChild = false, children, onClick, onHoverSound, onCloseBlueDisplay, onOpenBlueDisplay, onBeamColorChange, isActive = false, open: externalOpen, onOpenChange, ...restProps }: Props) {
  const [internalOpen, setInternalOpen] = useState(false);
  
  // Use external open state if provided, otherwise use internal state
  const open = externalOpen !== undefined ? externalOpen : internalOpen;

  const handleClick: React.MouseEventHandler<HTMLButtonElement> = (e) => {
    try { onClick?.(e); } catch {}
    if (!e.defaultPrevented) {
      e.preventDefault();
      try { sfx.play('click', 0.8); } catch {}
      // Change beam color to cyan when Code button is clicked
      try { onBeamColorChange?.('cyan'); } catch {}
      // Close blue display first
      try { onCloseBlueDisplay?.(); } catch {}
      
      // Use external callback if provided, otherwise use internal state
      if (onOpenChange) {
        onOpenChange(true);
      } else {
        setInternalOpen(true);
      }
    }
  };

  return (
    <>
      <button
        data-tour-id="code"
        onClick={handleClick} 
        onMouseEnter={onHoverSound}
        className="p-1 rounded-lg transition-all duration-200 w-14 h-12"
        style={{
          transition: 'all 0.3s ease',
          ...restProps.style
        }}
        onMouseEnter={(e) => {
          if (onHoverSound) onHoverSound();
          e.currentTarget.style.transform = 'scale(1.05)';
          const span = e.currentTarget.querySelector('span');
          if (span) {
            span.style.color = '#FFFFFF';
            span.style.filter = 'brightness(2)';
            span.style.textShadow = '0 0 15px rgba(255, 255, 255, 1), 0 0 30px rgba(255, 255, 255, 0.8)';
          }
        }}
        onMouseLeave={(e) => {
          e.currentTarget.style.transform = 'scale(1)';
          const span = e.currentTarget.querySelector('span');
          if (span) {
            span.style.color = '#FFFFFF';
            span.style.filter = 'brightness(1)';
            span.style.textShadow = 'none';
          }
        }}
        {...restProps}
      >
        <span 
          className="font-bold text-sm"
          style={{
            color: '#FFFFFF !important'
          }}
        >
          CODE
        </span>
      </button>
      
      
      {/* Code Modal - holographic popup */}
      {open && (
        <div 
          className="fixed inset-0 z-[2147483647] flex items-center justify-center"
          style={{
            paddingTop: '300px'
          }}
        >
          <div
            className="code-hologram-container"
            style={{
              width: 'min(92vw, 700px)',
              height: '35vh',
              padding: '10px 14px 14px 14px',
              borderRadius: 18,
              background: 'rgba(0,0,0,0.6)',
              border: '1px solid rgba(0,255,255,0.55)',
              boxShadow: '0 -8px 25px rgba(0,255,255,0.4), 0 -4px 15px rgba(0,255,255,0.25), 0 12px 30px rgba(0,0,0,0.4), 0 0 24px rgba(0,255,255,0.45)',
              backdropFilter: 'blur(12px) saturate(140%)',
              position: 'relative'
            }}
        >
          {/* Soft bottom glow pseudo element */}
          <div 
            className="absolute"
            style={{
              bottom: '-15px',
              left: '50%',
              transform: 'translateX(-50%)',
              width: '120%',
              height: '30px',
              background: 'radial-gradient(ellipse 60% 100% at 50% 0%, rgba(33,150,243,0.6) 0%, rgba(33,150,243,0.3) 40%, transparent 80%)',
              filter: 'blur(30px)',
              pointerEvents: 'none',
              zIndex: -1
            }}
          />
          
          {/* Top bloom glow - simulates hologram light rising through panel */}
          <div 
            className="absolute"
            style={{
              top: '-10px',
              left: '50%',
              transform: 'translateX(-50%)',
              width: '80%',
              height: '20px',
              background: 'radial-gradient(ellipse 70% 100% at 50% 100%, rgba(33,150,243,0.4) 0%, rgba(33,150,243,0.2) 50%, transparent 100%)',
              filter: 'blur(25px)',
              pointerEvents: 'none',
              zIndex: -1
            }}
          />
          {/* Close button */}
          <button
            onClick={() => {
              try { sfx.play('close', 0.8); } catch {}
              // Use external callback if provided, otherwise use internal state
              if (onOpenChange) {
                onOpenChange(false);
              } else {
                setInternalOpen(false);
              }
              // Show blue display when closing code popup
              try { onOpenBlueDisplay?.(); } catch {}
            }}
            className="absolute top-2 right-4 text-cyan-400 hover:text-cyan-200 cursor-pointer w-8 h-8 rounded-full border border-cyan-400/80 flex items-center justify-center"
            style={{ 
              fontSize: '16px',
              boxShadow: '0 0 15px rgba(0,255,255,0.8), 0 0 25px rgba(0,255,255,0.5), 0 0 35px rgba(0,255,255,0.3)',
              textShadow: '0 0 8px rgba(0,255,255,0.8), 0 0 15px rgba(0,255,255,0.6)',
              background: 'rgba(0,255,255,0.1)',
              backdropFilter: 'blur(2px)'
            }}
          >
            <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden>
              <line x1="6" y1="6" x2="18" y2="18" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
              <line x1="6" y1="18" x2="18" y2="6" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
            </svg>
          </button>
          
          {/* Header */}
          <div 
            className="text-center mb-3"
            style={{ 
              color: '#FFFFFF !important', 
              textShadow: '0 0 8px rgba(255,255,255,0.9), 0 0 15px rgba(255,255,255,0.7), 0 0 20px rgba(255,255,255,0.5)', 
              fontSize: '16px',
              fontWeight: 'bold'
            }}
          >
            HEARTVERSE CODE
          </div>
          
          {/* Thin blue neon line */}
          <div 
            className="w-full h-px mb-4"
            style={{
              background: 'linear-gradient(90deg, transparent, rgba(0,255,255,0.8) 20%, rgba(0,255,255,1) 50%, rgba(0,255,255,0.8) 80%, transparent)',
              boxShadow: '0 0 4px rgba(0,255,255,0.6)'
            }}
          />
          <div 
            className="text-center mb-4"
            style={{ 
              fontSize: 18, 
              color: '#FFFFFF !important', 
              textShadow: '0 0 8px rgba(255,255,255,0.9), 0 0 15px rgba(255,255,255,0.7), 0 0 20px rgba(255,255,255,0.5)',
              fontWeight: 'bold'
            }}
          >
            We Believe
          </div>
          
          <div 
            className="text-left space-y-3"
            style={{ 
              fontSize: 14, 
              color: '#FFFFFF !important', 
              background: 'transparent',
              backgroundColor: 'transparent',
              textShadow: 'none',
              background: 'transparent',
            }}
          >
            <div className="flex items-start" style={{ background: 'transparent', backgroundColor: 'transparent' }}>
              <span className="mr-3" style={{ color: '#FFFFFF !important', textShadow: '0 0 8px rgba(255,255,255,0.9), 0 0 15px rgba(255,255,255,0.7)' }}>•</span>
              <span>We believe being your <span style={{ color: '#0099FF', WebkitTextFillColor: '#0099FF', textShadow: '0 0 6px rgba(0,153,255,0.95), 0 0 14px rgba(0,153,255,0.75)', fontWeight: 'inherit', backgroundColor: 'transparent', filter: 'none' }}>truest self</span> is the beginning of freedom.</span>
            </div>
            <div className="flex items-start" style={{ background: 'transparent', backgroundColor: 'transparent' }}>
              <span className="mr-3" style={{ color: '#FFFFFF !important', textShadow: '0 0 8px rgba(255,255,255,0.9), 0 0 15px rgba(255,255,255,0.7)' }}>•</span>
              <span>We believe <span style={{ color: '#FFD700', WebkitTextFillColor: '#FFD700', textShadow: '0 0 6px rgba(255,215,0,0.95), 0 0 14px rgba(255,215,0,0.75)', fontWeight: 'inherit', backgroundColor: 'transparent', filter: 'none' }}>passion</span> is sacred and should be pursued loudly.</span>
            </div>
            <div className="flex items-start" style={{ background: 'transparent', backgroundColor: 'transparent' }}>
              <span className="mr-3" style={{ color: '#FFFFFF !important', textShadow: '0 0 8px rgba(255,255,255,0.9), 0 0 15px rgba(255,255,255,0.7)' }}>•</span>
              <span>We believe <span style={{ color: '#FF1493', WebkitTextFillColor: '#FF1493', textShadow: '0 0 6px rgba(255,20,147,0.95), 0 0 14px rgba(255,20,147,0.75)', fontWeight: 'inherit', backgroundColor: 'transparent', filter: 'none' }}>love</span> is the force that connects every soul.</span>
            </div>
          </div>
          </div>
        </div>
      )}
    </>
  );
}
