import { CircleAlert, CircleCheck, Info, X } from 'lucide-react';
import { useStore } from '../store';

/** The island mark: a sheet of paper resting under a palm on a little sandbar. */
export function Logo({ size = 44 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true" className="logo">
      <circle cx="32" cy="32" r="30" fill="#5EC2FF" stroke="#fff" strokeWidth="4" />
      <path d="M8 44c6-4 14-6 24-6s18 2 24 6v2a26 26 0 0 1-48 0z" fill="#22B8CF" />
      <ellipse cx="32" cy="42" rx="17" ry="6" fill="#FFE3A3" />
      <path d="M33 41c-1-7 0-14 3-20" stroke="#8A5A2B" strokeWidth="3" fill="none" strokeLinecap="round" />
      <path
        d="M36 21c-4-5-11-5-14-1 5-1 9 0 14 1zm0 0c3-5 10-6 14-2-5 0-10 1-14 2zm0 0c-2 4-7 7-11 7 3-3 7-6 11-7zm0 0c4 2 7 6 7 10-3-3-5-6-7-10z"
        fill="#2FB874"
      />
      <rect x="16" y="26" width="13" height="16" rx="2" fill="#fff" stroke="#17325C" strokeWidth="2" />
      <path d="M19 31h7M19 35h7M19 39h4" stroke="#2E9BFF" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

/** A puffy cloud built from round lobes that all sit inside its 150×64 box (nothing gets clipped). */
function Cloud({ className }: { className: string }) {
  return (
    <svg className={className} viewBox="0 0 150 64">
      <rect x="8" y="36" width="134" height="26" rx="13" />
      <circle cx="44" cy="38" r="20" />
      <circle cx="80" cy="31" r="27" />
      <circle cx="114" cy="41" r="18" />
    </svg>
  );
}

/** Fixed sky behind the map: drifting clouds and a sea band along the bottom. */
export function Sky() {
  return (
    <div className="sky" aria-hidden="true">
      <Cloud className="cloud cloud--a" />
      <Cloud className="cloud cloud--b" />
      <Cloud className="cloud cloud--c" />
      <svg className="isle" viewBox="0 0 168 96">
        <ellipse cx="84" cy="84" rx="78" ry="14" fill="#FFE3A3" />
        <ellipse cx="84" cy="80" rx="64" ry="9" fill="#FFF0C8" />
        <path d="M92 80c-3-18-2-36 6-52" stroke="#A86F3A" strokeWidth="6" fill="none" strokeLinecap="round" />
        <path
          d="M98 28c-9-11-25-12-33-3 11-2 21 0 33 3zm0 0c7-11 23-13 32-4-12 0-22 2-32 4zm0 0c-4 10-15 16-25 16 7-7 16-13 25-16zm0 0c9 5 16 13 16 23-7-7-12-14-16-23z"
          fill="#2FB874"
        />
        <rect x="44" y="56" width="22" height="26" rx="3" fill="#fff" stroke="#17325C" strokeWidth="2.5" transform="rotate(-8 55 69)" />
        <path d="M49 64h12M49 70h12M49 76h7" stroke="#2E9BFF" strokeWidth="2.5" strokeLinecap="round" transform="rotate(-8 55 69)" />
      </svg>
      <svg className="sea" viewBox="0 0 1440 90" preserveAspectRatio="none">
        <path d="M0 26 Q 60 10 120 26 T 240 26 T 360 26 T 480 26 T 600 26 T 720 26 T 840 26 T 960 26 T 1080 26 T 1200 26 T 1320 26 T 1440 26 V90 H0z" />
        <path
          className="sea__crest"
          d="M0 26 Q 60 10 120 26 T 240 26 T 360 26 T 480 26 T 600 26 T 720 26 T 840 26 T 960 26 T 1080 26 T 1200 26 T 1320 26 T 1440 26"
        />
      </svg>
    </div>
  );
}

const TONE_ICON = { info: Info, success: CircleCheck, error: CircleAlert };
const TONE_COLOR = { info: '#1A74D6', success: '#1C8450', error: '#D4362F' }; // deep tones: white icons stay at 4.5:1

export function Toasts() {
  const toasts = useStore((s) => s.toasts);
  const dismiss = useStore((s) => s.dismissToast);
  return (
    <div className="toasts" role="status" aria-live="polite">
      {toasts.map((t) => {
        const Icon = TONE_ICON[t.tone];
        return (
          <div key={t.id} className={`toast toast--${t.tone}`}>
            <span className="zone-disc" style={{ background: TONE_COLOR[t.tone], color: '#fff' }}>
              <Icon size={16} strokeWidth={2.8} />
            </span>
            <span>{t.message}</span>
            {t.action && (
              <button
                className="btn btn--sm btn--sun"
                onClick={() => {
                  t.action!.run();
                  dismiss(t.id);
                }}
              >
                {t.action.label}
              </button>
            )}
            <button className="btn btn--sm btn--icon btn--flat" onClick={() => dismiss(t.id)} aria-label="Dismiss">
              <X size={16} strokeWidth={2.6} />
            </button>
          </div>
        );
      })}
    </div>
  );
}
