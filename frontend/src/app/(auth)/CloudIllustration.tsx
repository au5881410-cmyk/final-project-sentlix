import { Cloud, Database, KeyRound, Server } from "lucide-react";

export function CloudIllustration() {
  return (
    <svg aria-hidden="true" viewBox="0 0 640 460" fill="none" className="w-full max-w-[42rem] text-primary">
      <defs>
        <pattern id="mesh" width="80" height="46" patternUnits="userSpaceOnUse">
          <path d="M0 0 80 46M80 0 0 46" stroke="currentColor" strokeOpacity=".13" />
          <circle cx="40" cy="23" r="1.8" fill="currentColor" opacity=".26" />
        </pattern>
        <g id="platform" strokeLinejoin="round" stroke="currentColor" strokeWidth="1.4">
          <path d="M-132 0v14L0 90l132-76V0" fill="var(--color-card)" />
          <path d="M-132 0v14L0 90V76Z" fill="currentColor" fillOpacity=".14" />
          <path d="M0 76v14l132-76V0Z" fill="currentColor" fillOpacity=".32" />
          <path d="M0-76 132 0 0 76-132 0Z" fill="var(--color-card)" />
        </g>
      </defs>
      <path fill="url(#mesh)" d="M0 184 320 0l320 184v92L320 460 0 276Z" />
      <g stroke="currentColor" strokeWidth="2" strokeDasharray="5 5" strokeLinecap="round" strokeLinejoin="round">
        <path d="m320 276-80-46h-80l-80-46m240 92 80-46h80l80-46M320 276l-160 92-80-46m240-46 160 92 80-46" />
      </g>
      {[[160,230],[480,230],[160,368],[480,368],[320,414],[200,115],[440,115]].map(([cx,cy]) => (
        <circle key={cx + "-" + cy} cx={cx} cy={cy} r="5" fill="var(--color-card)" stroke="currentColor" strokeWidth="2" />
      ))}
      {[
        {x:100, y:174, Icon:Cloud}, {x:540, y:174, Icon:Server},
        {x:100, y:332, Icon:KeyRound}, {x:540, y:332, Icon:Database},
      ].map(({ x, y, Icon }) => (
        <g transform={`translate(${x} ${y})`} key={x + "-" + y}>
          <use href="#platform" transform="scale(.41)" />
          <rect x="-30" y="-66" width="60" height="60" rx="14" fill="currentColor" />
          <rect x="-34" y="-70" width="60" height="60" rx="14" fill="var(--color-card)" stroke="currentColor" strokeWidth="2" />
          <Icon x="-20" y="-56" width="32" height="32" strokeWidth="1.6" />
        </g>
      ))}
      <g transform="translate(320 258)">
        <use href="#platform" y="52" />
        <use href="#platform" y="26" />
        <use href="#platform" />
        <path d="M0-76 132 0 0 76-132 0Z" fill="currentColor" fillOpacity=".1" />
        <path d="M0-61 106 0 0 61-106 0Z" stroke="currentColor" strokeDasharray="4 5" />
        <path d="M0-38 66 0 0 38-66 0Z" fill="currentColor" fillOpacity=".16" />
        <path d="M-88-164 0-194 88-164v55q0 76-88 119-88-43-88-119Z" fill="currentColor" stroke="currentColor" strokeWidth="8" strokeLinejoin="round" />
        <path d="M-88-164 0-194V10q-88-43-88-119Z" fill="var(--color-secondary)" />
        <path d="M-73-153 0-178l73 25v44q0 63-73 102-73-39-73-102Z" stroke="var(--color-on-primary)" strokeWidth="2.5" strokeOpacity=".64" strokeLinejoin="round" />
        <path d="m-36-97 24 24 51-54" stroke="var(--color-on-primary)" strokeWidth="15" strokeLinecap="round" strokeLinejoin="round" />
      </g>
    </svg>
  );
}
