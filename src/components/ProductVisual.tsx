import { useEffect, useState } from 'react';
import { VisualMotif } from '../types/store';

interface ProductVisualProps {
  image?: string;
  imagePosition?: string;
  imageScale?: number;
  motif?: VisualMotif;
  alt: string;
  className?: string;
  accentHex?: string;
}

function ArchitecturalMotif({ motif, accentHex = '#2C2E31' }: { motif: VisualMotif; accentHex?: string }) {
  const stroke = '#232322';
  const mutedStroke = '#6E6C66';
  const fillLight = '#E7E4DC';
  const fillMid = '#D8D4CB';

  return (
    <div className="w-full h-full flex items-center justify-center bg-[#EFEEEA] p-8 relative overflow-hidden">
      <div
        className="w-full h-full flex items-center justify-center"
        aria-hidden="true"
      >
        {motif === 'watch-field' && (
          <svg viewBox="0 0 240 180" className="w-4/5 h-4/5 max-w-[230px]">
            <ellipse cx="120" cy="156" rx="68" ry="8" fill="#DCD9D0" />
            <rect x="103" y="18" width="34" height="142" rx="4" fill={accentHex} opacity="0.9" />
            <rect x="107" y="18" width="26" height="142" fill="none" stroke="#FFFFFF" strokeOpacity="0.16" strokeDasharray="3 4" />
            <circle cx="120" cy="90" r="46" fill="#C9C8C3" stroke={stroke} strokeWidth="2" />
            <circle cx="120" cy="90" r="40" fill="#232528" />
            <circle cx="120" cy="90" r="35" fill="none" stroke="#8C8D8A" strokeWidth="0.7" />
            {[0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330].map((deg) => (
              <line
                key={deg}
                x1="120"
                y1={deg % 90 === 0 ? '57' : '59'}
                x2="120"
                y2="64"
                stroke={deg % 90 === 0 ? '#EAE7DF' : '#9B9C97'}
                strokeWidth={deg % 90 === 0 ? '2' : '1.1'}
                transform={`rotate(${deg} 120 90)`}
              />
            ))}
            <line x1="120" y1="90" x2="104" y2="74" stroke="#F4F2EC" strokeWidth="2.4" strokeLinecap="round" />
            <line x1="120" y1="90" x2="144" y2="72" stroke="#F4F2EC" strokeWidth="1.6" strokeLinecap="round" />
            <line x1="120" y1="96" x2="120" y2="62" stroke="#C5A375" strokeWidth="0.9" />
            <circle cx="120" cy="90" r="3" fill="#EAE7DF" />
            <rect x="166" y="84" width="6" height="12" rx="1.5" fill="#B5B4AF" stroke={stroke} strokeWidth="1" />
          </svg>
        )}

        {motif === 'watch-dress' && (
          <svg viewBox="0 0 240 180" className="w-4/5 h-4/5 max-w-[230px]">
            <ellipse cx="120" cy="156" rx="64" ry="7" fill="#DCD9D0" />
            <rect x="106" y="16" width="28" height="146" rx="3" fill="#1C1C1E" />
            <circle cx="120" cy="90" r="44" fill="#D5D3CD" stroke={stroke} strokeWidth="1.6" />
            <circle cx="120" cy="90" r="40" fill={accentHex} />
            <circle cx="120" cy="90" r="31" fill="none" stroke={mutedStroke} strokeWidth="0.8" />
            {[0, 90, 180, 270].map((deg) => (
              <line
                key={deg}
                x1="120"
                y1="54"
                x2="120"
                y2="62"
                stroke="#595751"
                strokeWidth="1.5"
                transform={`rotate(${deg} 120 90)`}
              />
            ))}
            <line x1="120" y1="90" x2="108" y2="70" stroke="#1E1E1D" strokeWidth="1.8" strokeLinecap="round" />
            <line x1="120" y1="90" x2="145" y2="86" stroke="#1E1E1D" strokeWidth="1.3" strokeLinecap="round" />
            <circle cx="120" cy="90" r="2.2" fill="#8A6A42" />
            <rect x="164" y="86" width="5" height="8" rx="1" fill="#C4C2BC" stroke={stroke} strokeWidth="1" />
          </svg>
        )}

        {motif === 'wallet-long' && (
          <svg viewBox="0 0 240 180" className="w-4/5 h-4/5 max-w-[235px]">
            <ellipse cx="120" cy="148" rx="84" ry="8" fill="#DCD9D0" />
            <rect x="44" y="48" width="152" height="90" rx="6" fill={accentHex} />
            <rect x="50" y="54" width="140" height="78" rx="3" fill="none" stroke="#FFFFFF" strokeOpacity="0.18" strokeDasharray="3 3" />
            <path d="M44 92 H196" stroke="#000000" strokeOpacity="0.22" strokeWidth="1.5" />
            <rect x="56" y="64" width="128" height="22" rx="2" fill="#FFFFFF" fillOpacity="0.08" />
            <rect x="56" y="102" width="128" height="20" rx="2" fill="#FFFFFF" fillOpacity="0.06" />
          </svg>
        )}

        {motif === 'cardholder-zip' && (
          <svg viewBox="0 0 240 180" className="w-4/5 h-4/5 max-w-[220px]">
            <ellipse cx="120" cy="146" rx="70" ry="8" fill="#DCD9D0" />
            <rect x="64" y="42" width="112" height="94" rx="7" fill={accentHex} />
            <path d="M64 114 V49 Q64 42 71 42 H169 Q176 42 176 49" fill="none" stroke="#B6B3AC" strokeWidth="3.5" strokeDasharray="2.5 2.5" />
            <rect x="171" y="54" width="12" height="24" rx="2" fill="#9E9B94" stroke={stroke} strokeWidth="0.9" />
            <rect x="78" y="64" width="84" height="16" rx="2" fill="#FFFFFF" fillOpacity="0.08" />
            <rect x="78" y="86" width="84" height="16" rx="2" fill="#FFFFFF" fillOpacity="0.08" />
            <rect x="78" y="108" width="84" height="16" rx="2" fill="#FFFFFF" fillOpacity="0.08" />
          </svg>
        )}

        {motif === 'cardholder-slim' && (
          <svg viewBox="0 0 240 180" className="w-4/5 h-4/5 max-w-[220px]">
            <ellipse cx="120" cy="146" rx="66" ry="7" fill="#DCD9D0" />
            <rect x="68" y="44" width="104" height="92" rx="6" fill={accentHex} />
            <path d="M68 72 H104 Q120 88 136 72 H172 V130 Q172 136 166 136 H74 Q68 136 68 130 Z" fill="#FFFFFF" fillOpacity="0.09" />
            <path d="M68 96 H172" stroke="#FFFFFF" strokeOpacity="0.2" strokeWidth="1" />
          </svg>
        )}

        {motif === 'eyewear-wire' && (
          <svg viewBox="0 0 240 180" className="w-4/5 h-4/5 max-w-[240px]">
            <ellipse cx="120" cy="138" rx="82" ry="7" fill="#DCD9D0" />
            <line x1="36" y1="86" x2="10" y2="72" stroke={accentHex} strokeWidth="2.5" strokeLinecap="round" />
            <line x1="204" y1="86" x2="230" y2="72" stroke={accentHex} strokeWidth="2.5" strokeLinecap="round" />
            <circle cx="76" cy="92" r="34" fill="#FFFFFF" fillOpacity="0.55" stroke={accentHex} strokeWidth="3.2" />
            <circle cx="164" cy="92" r="34" fill="#FFFFFF" fillOpacity="0.55" stroke={accentHex} strokeWidth="3.2" />
            <path d="M110 88 Q120 79 130 88" fill="none" stroke={accentHex} strokeWidth="2.8" />
            <path d="M58 76 Q74 66 89 72" fill="none" stroke="#FFFFFF" strokeWidth="2.2" strokeLinecap="round" opacity="0.8" />
            <path d="M146 76 Q162 66 177 72" fill="none" stroke="#FFFFFF" strokeWidth="2.2" strokeLinecap="round" opacity="0.8" />
          </svg>
        )}

        {motif === 'cap-linen' && (
          <svg viewBox="0 0 240 180" className="w-4/5 h-4/5 max-w-[235px]">
            <ellipse cx="124" cy="138" rx="86" ry="9" fill="#DCD9D0" />
            <path d="M54 114 C54 68 86 44 128 44 C166 44 188 68 188 114 Z" fill={accentHex} />
            <path d="M128 44 C112 68 106 88 106 114" fill="none" stroke={stroke} strokeOpacity="0.22" strokeWidth="1.2" />
            <path d="M128 44 C144 68 150 88 150 114" fill="none" stroke={stroke} strokeOpacity="0.22" strokeWidth="1.2" />
            <path d="M44 114 C72 110 176 112 204 120 C172 132 76 128 44 114 Z" fill={accentHex} />
            <path d="M44 114 C72 110 176 112 204 120" fill="none" stroke={stroke} strokeOpacity="0.26" strokeWidth="1.2" />
            <circle cx="128" cy="44" r="3.5" fill={stroke} opacity="0.35" />
          </svg>
        )}

        {(motif === 'accessory-belt') && (
          <svg viewBox="0 0 240 180" className="w-4/5 h-4/5 max-w-[235px]">
            <ellipse cx="120" cy="144" rx="84" ry="8" fill="#DCD9D0" />
            <circle cx="120" cy="88" r="46" fill="none" stroke={accentHex} strokeWidth="18" />
            <circle cx="120" cy="88" r="36" fill="none" stroke="#4A3628" strokeWidth="5" />
            <rect x="64" y="106" width="52" height="24" rx="3" fill="#B5B4AE" stroke={stroke} strokeWidth="1.5" />
            <rect x="70" y="111" width="40" height="14" rx="2" fill="#EFEEEA" />
            <line x1="88" y1="118" x2="108" y2="118" stroke={stroke} strokeWidth="2.4" strokeLinecap="round" />
          </svg>
        )}

        {motif === 'accessory-watch-roll' && (
          <svg viewBox="0 0 240 180" className="w-4/5 h-4/5 max-w-[235px]">
            <ellipse cx="120" cy="146" rx="86" ry="9" fill="#DCD9D0" />
            <rect x="38" y="64" width="164" height="68" rx="34" fill={accentHex} />
            <circle cx="72" cy="98" r="34" fill="#3B2B20" stroke="#6E5A4C" strokeWidth="1.5" />
            <circle cx="72" cy="98" r="22" fill={fillLight} opacity="0.2" />
            <line x1="112" y1="64" x2="112" y2="132" stroke="#FFFFFF" strokeOpacity="0.16" strokeWidth="1.2" strokeDasharray="3 4" />
            <line x1="164" y1="64" x2="164" y2="132" stroke="#FFFFFF" strokeOpacity="0.16" strokeWidth="1.2" strokeDasharray="3 4" />
            <circle cx="138" cy="108" r="4" fill="#C2B194" />
            <circle cx="182" cy="108" r="4" fill="#C2B194" />
          </svg>
        )}

        {motif === 'accessory-passport' && (
          <svg viewBox="0 0 240 180" className="w-4/5 h-4/5 max-w-[235px]">
            <ellipse cx="120" cy="148" rx="86" ry="8" fill="#DCD9D0" />
            <rect x="46" y="34" width="84" height="110" rx="5" fill={accentHex} />
            <rect x="52" y="40" width="72" height="98" rx="2" fill="none" stroke="#FFFFFF" strokeOpacity="0.16" strokeDasharray="3 3" />
            <rect x="74" y="64" width="28" height="28" rx="14" fill="none" stroke="#D5D2CA" strokeOpacity="0.4" strokeWidth="1.2" />
            <rect x="150" y="54" width="38" height="86" rx="19" fill={fillMid} stroke={stroke} strokeWidth="1.6" />
            <circle cx="169" cy="74" r="6" fill="#3D3E42" />
            <circle cx="169" cy="122" r="4" fill="#3D3E42" />
            <line x1="169" y1="80" x2="169" y2="118" stroke={mutedStroke} strokeWidth="1.4" />
          </svg>
        )}

        {(motif === 'bag-tote' || motif === 'bag-folio' || motif === 'bag-brief' || motif === 'accessory-key') && (
          <svg viewBox="0 0 240 180" className="w-4/5 h-4/5 max-w-[235px]">
            <ellipse cx="120" cy="148" rx="76" ry="8" fill="#DCD9D0" />
            <rect x="56" y="46" width="128" height="96" rx="8" fill={accentHex} />
            <rect x="64" y="54" width="112" height="80" rx="4" fill="none" stroke="#FFFFFF" strokeOpacity="0.16" />
          </svg>
        )}
      </div>
    </div>
  );
}

export function ProductVisual({
  image,
  imagePosition = 'center center',
  imageScale = 1,
  motif = 'cardholder-slim',
  alt,
  className = '',
  accentHex,
}: ProductVisualProps) {
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [image]);

  if (image && !imgFailed) {
    return (
      <div className={`relative w-full h-full overflow-hidden bg-[#EFEEEA] ${className}`}>
        <img
          src={image}
          alt={alt}
          referrerPolicy="no-referrer"
          loading="lazy"
          onError={() => setImgFailed(true)}
          className="w-full h-full object-cover transition-transform duration-500 ease-out"
          style={{
            objectPosition: imagePosition,
            transform: imageScale > 1 ? `scale(${imageScale})` : undefined,
          }}
        />
      </div>
    );
  }

  return (
    <div className={`relative w-full h-full overflow-hidden bg-[#EFEEEA] ${className}`}>
      <ArchitecturalMotif motif={motif} accentHex={accentHex} />
    </div>
  );
}
