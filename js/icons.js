'use strict';
// ---------- Icon set: original line-art glyphs, drawn once as an SVG sprite and reused with <use> ----------
const _A = ' style="fill:var(--i2);stroke:none"';      // filled accent
const _S = ' style="stroke:var(--i2)"';                 // accent stroke
const _F = ' fill="currentColor" stroke="none"';
const _G = '<circle cx="15" cy="19" r="8.5"/><path d="M11.5 10.5h7v-3h-7z"/><path d="M18.5 9l5-3.5"/><circle cx="25" cy="5" r="2"/>'; // grenade base
const _V = '<path d="M11 4l-5 4v17l5 3h10l5-3V8l-5-4-2.5 3h-5z"/><path d="M13.5 7l2.5 5 2.5-5"/>'; // vest base
const _SH = '<path d="M16 3l11 4v8c0 7-5 12-11 14C10 27 5 22 5 15V7z"/>'; // shield base
const GLYPHS = {
  // weapons
  'w-rifle': '<path d="M3 14h17l2-2h4v2h3v3h-3l-1 1H13l-2 5H7l1.5-5H3z"/><path d="M14 18l-1 4h3.5l1-4"/><path d="M9 14v-3h6v3"' + _S + '/>',
  'w-shotgun': '<path d="M2 13.5h25v4H11l-2.5 5.5H4.5l1.5-5.5H2z"/><rect x="15" y="17.5" width="7" height="3" rx="1"' + _A + '/><path d="M27 15.5h3"/>',
  'w-longrifle': '<path d="M1.5 16h28v2.5H12l-2 4.5H6.5l1.5-4.5H1.5z"/><rect x="9" y="10.5" width="10" height="3.5" rx="1.5"' + _A + '/><path d="M11.5 14v2M16.5 14v2"/>',
  'w-cannon': '<path d="M2 12.5h21v8H13l-2 4.5H7l1-4.5H2z"/><path d="M23 14.5h7v4h-7"/><circle cx="16" cy="23.5" r="3"' + _A + '/><path d="M6 15.5h12"' + _S + '/>',
  // armor
  'a-vest': _V,
  'a-plated': _V + '<path d="M9 14h14M9 18h14M9 22h14"' + _S + '/>',
  'a-aegis': _V + '<path d="M16 14l3 2v3.5l-3 2-3-2V16z"' + _A + '/><circle cx="16" cy="16.5" r="13.5" style="stroke:var(--i2);stroke-dasharray:2.5 3"/>',
  // grenades
  'g-frag': _G + '<path d="M7.5 17h15M7.5 21h15M15 10.5v17"' + _S + '/>',
  'g-arc': _G + '<path d="M16.5 13.5l-4 6h4.5l-4 6"' + _S + '/>',
  'g-fire': _G + '<path d="M15 26c-3 0-4.5-2-4.5-4.5 0-3 3-4.5 3-7.5 2 1.5 2.5 3 2.5 4.5 1-1 1.5-2 1.5-3 2 2 2.5 4 2.5 6 0 2.5-2 4.5-5 4.5z"' + _A + '/>',
  'g-siege': '<rect x="4" y="13" width="24" height="14" rx="2.5"/><path d="M10 13v14M22 13v14"' + _S + '/><path d="M16 13c0-4 3-5 6-8"/><path d="M24 2.5l1 2 2 1-2 1-1 2-1-2-2-1 2-1z"' + _A + '/>',
  'g-gel': '<path d="M16 3.5c5 7 9.5 11 9.5 16.5a9.5 9.5 0 0 1-19 0C6.5 14.5 11 10.5 16 3.5z"/><path d="M11.5 20.5a4.5 4.5 0 0 0 4.5 4.5"' + _S + '/><circle cx="19" cy="17" r="2"' + _A + '/>',
  'g-snare': _G + '<path d="M8 15l14 8M8 23l14-8M15 10.5v17"' + _S + '/><circle cx="15" cy="19" r="3.8"' + _S + '/>',
  'g-toxin': _G + '<circle cx="12" cy="18" r="1.9"' + _A + '/><circle cx="17.8" cy="16" r="1.6"' + _A + '/><circle cx="16" cy="22.3" r="2.1"' + _A + '/>',
  // medical
  'm-kit': '<rect x="4" y="9" width="24" height="18" rx="3"/><path d="M12 9V6h8v3"/><path d="M16 13v10M11 18h10" style="stroke:var(--i2);stroke-width:3.2"/>',
  'm-nano': '<path d="M16 3l11 6.5v13L16 29 5 22.5v-13z"/><path d="M16 11v10M11 16h10" style="stroke:var(--i2);stroke-width:3.2"/>',
  // gear
  'x-scope': '<circle cx="16" cy="16" r="10"/><path d="M16 3v6M16 23v6M3 16h6M23 16h6"/><circle cx="16" cy="16" r="2.4"' + _A + '/>',
  'ac-pistol': '<path d="M5 11h17l2 2v3H14l-2 8H7l2-8H5z"/><path d="M22 11V9"' + _S + '/>',
  'ac-blade': '<path d="M6 26l14-14 5-7-7 5L4 24z"/><path d="M9 19l4 4"' + _S + '/>',
  'ac-drone': '<rect x="12" y="14" width="8" height="5" rx="1.5"/><path d="M5 11h8M19 11h8M9 11v3M23 11v3"/><circle cx="16" cy="21.5" r="1.6"' + _A + '/>',
  'ac-strike': '<path d="M16 3v6M16 23v6M3 16h6M23 16h6"/><circle cx="16" cy="16" r="6"/><path d="M13 13l6 6M19 13l-6 6"' + _S + '/>',
  'ac-shock': '<path d="M18 3L8 18h7l-2 11 11-16h-7z"/>',
  'm-reflex': '<path d="M5 23h22"/><path d="M8 23v-8h16v8"/><path d="M11 15l2-5h6l2 5"/><circle cx="16" cy="18.5" r="1.9"' + _A + '/>',
  'm-holo': '<rect x="6" y="8" width="20" height="14" rx="2"/><path d="M4 26h24"/><circle cx="16" cy="15" r="4"' + _S + '/><path d="M16 10.5v9M11.5 15h9"' + _S + '/>',
  'm-seeker': '<path d="M3 16c5-7 21-7 26 0-5 7-21 7-26 0z"/><path d="M16 10.5l3.2 5.5-3.2 5.5-3.2-5.5z"' + _A + '/>',
  'm-drum': '<circle cx="16" cy="18" r="9"/><circle cx="16" cy="18" r="3.4"' + _A + '/><path d="M13 9V4.5h6V9"/>',
  'm-twin': '<path d="M6 6h7.5l1.5 20H7.5z"/><path d="M17 6h7.5l1.5 20h-7.5z"/><path d="M8.5 12h5M19.5 12h5M9 18h5M20 18h5"' + _S + '/>',
  'm-shred': '<path d="M4 13h13c4 0 9 1.5 9 3s-5 3-9 3H4z"/><path d="M8 9.5l2 3.5M12.5 8.5l1.5 4.5M8 22.5l2-3.5M12.5 23.5l1.5-4.5"' + _S + '/>',
  'm-brace': '<path d="M4 11h14l9 3.5v6.5l-9-2.5H9l-5 5z"/><path d="M18 11v7.5"' + _S + '/>',
  'm-trigger': '<path d="M4 9h24v6.5H15.5L13.5 25h-5l2-9.5H4z"/><path d="M15.5 15.5c0 3.2 2 4.5 4.5 4.5"' + _S + '/>',
  'm-skel': '<path d="M4 11h15l8 3.5v6.5l-8-2.5H9.5l-5.5 5z"/><path d="M10 13.5h6.5v3H10z"' + _A + '/>',
  'x-mag': '<path d="M11 6h9l2.5 21h-11z"/><path d="M13 11h7.5M13.5 16h7.5M14 21h7.5"' + _S + '/><path d="M13 6V3.5h5V6"/>',
  'x-damp': '<path d="M6 19v-3a10 10 0 0 1 20 0v3"/><rect x="4" y="18" width="6" height="9" rx="2"' + _A + '/><rect x="22" y="18" width="6" height="9" rx="2"' + _A + '/><path d="M13 23h6"' + _S + '/>',
  'x-weave': '<path d="M16 4c-6 0-9 5.5-9 11.5V28l4.5-3 4.5 3 4.5-3 4.5 3V15.5C25 9.5 22 4 16 4z"/><path d="M11 13c3 2 7 2 10 0M11 18c3 2 7 2 10 0"' + _S + '/>',
  'x-plates': '<rect x="5" y="5" width="22" height="6" rx="2"/><rect x="5" y="13" width="22" height="6" rx="2"' + _A + '/><rect x="5" y="21" width="22" height="6" rx="2"/>',
  'x-psi': '<circle cx="16" cy="18" r="7.5"/><ellipse cx="16" cy="6.5" rx="8.5" ry="2.8"' + _S + '/><path d="M12.5 18.5c1.5-3 5.5-3 7 0M13.5 22h5"' + _S + '/>',
  'x-chitin': '<path d="M16 11l-3 5.2H7L4 11l3-5.2h6z"/><path d="M28 11l-3 5.2h-6L16 11l3-5.2h6z"/><path d="M22 21.4l-3 5.2h-6l-3-5.2 3-5.2h6z"' + _A + '/>',
  'x-optic': '<path d="M3 16c5-8 21-8 26 0-5 8-21 8-26 0z"/><circle cx="16" cy="16" r="4.5"' + _A + '/><circle cx="16" cy="16" r="8.5" style="stroke:var(--i2);stroke-dasharray:2 3"/>',
  'x-phase': '<path d="M9 8l8 8-8 8"/><path d="M17 8l8 8-8 8"' + _S + '/><path d="M3 12h3M2 16h4M3 20h3"/>',
  'x-hush': '<path d="M3 12.5h13l7 3.5-7 3.5H3z"/><path d="M7.5 12.5v7"/><path d="M25.5 9.5c2 2.5 2 10.5 0 13M28.5 6.5c3.5 4 3.5 15 0 19"' + _S + '/>',
  'x-ravplate': _SH + '<path d="M11 10l3 10M15.5 9l3 10M20 10l2 7"' + _S + '/>',
  // research
  't-triage': '<path d="M16 27S5 20 5 12a5.5 5.5 0 0 1 11-1 5.5 5.5 0 0 1 11 1c0 8-11 15-11 15z"/><path d="M8 15h4l2-4 3 8 2-4h5"' + _S + '/>',
  't-alloy': '<path d="M3 27l2.5-5h10l2.5 5z"/><path d="M14 27l2.5-5h10l2.5 5z"/><path d="M8.5 20.5l2.5-5h10l2.5 5z"' + _A + '/><path d="M12 9l1-3M16 8V4M20 9l-1-3"' + _S + '/>',
  't-echo': '<path d="M16 3l6.5 10L16 29 9.5 13z"/><path d="M9.5 13h13M16 3v26"' + _S + '/><path d="M5 9c-2 4-2 10 0 14M27 9c2 4 2 10 0 14"/>',
  't-coil': '<path d="M2.5 16h27"/><ellipse cx="10.5" cy="16" rx="2.6" ry="6.5"' + _S + '/><ellipse cx="16" cy="16" rx="2.6" ry="6.5"' + _S + '/><ellipse cx="21.5" cy="16" rx="2.6" ry="6.5"' + _S + '/>',
  't-arc': '<path d="M18.5 3L7 18h8l-2.5 11L25 13h-8z" style="fill:var(--i2)"/>',
  't-decrypt': '<path d="M16 4l4 24h-8z"' + _A + '/><path d="M2 17c2-6 4-6 6 0s4 6 6 0M18 17c2-6 4-6 6 0s4 6 6 0"/>',
  // facilities
  'f-lab': '<path d="M12.5 4h7M13.5 4v8L6 25.5a2 2 0 0 0 1.8 3h16.4a2 2 0 0 0 1.8-3L18.5 12V4"/><path d="M9.2 20.5h13.6l2.3 4.4a1 1 0 0 1-.9 1.5H7.8a1 1 0 0 1-.9-1.5z"' + _A + '/>',
  'f-infirmary': '<path d="M3 27V9M3 21h26v6M29 21v-4a3 3 0 0 0-3-3H14v7"/><circle cx="8.5" cy="16.5" r="2.8"' + _A + '/><path d="M22 3.5v6M19 6.5h6"' + _S + '/>',
  'f-uplink': '<path d="M7 21A10 10 0 0 1 21 7z"/><path d="M14 14l5-5"/><path d="M9 28h10M14 21v7"/><path d="M21 3a8 8 0 0 1 8 8M21 7a4 4 0 0 1 4 4"' + _S + '/>',
  'f-relay': '<path d="M16 9L9 29M16 9l7 20M11.5 22h9M13.5 15.5h5"/><circle cx="16" cy="7" r="2.2"' + _A + '/><path d="M10 2.5a9 9 0 0 0 0 9M22 2.5a9 9 0 0 1 0 9"' + _S + '/>',
  'f-foundry': '<path d="M3 14h19c0 4-3 6.5-7 6.5V24h4v3.5H8V24h4v-3.5C7 20.5 3 18 3 14z"/><path d="M23.5 3l5 5-4.5 4.5-5-5z"' + _A + '/><path d="M21 10l-5 5"/>',
  'f-hall': '<circle cx="14" cy="18" r="10"/><circle cx="14" cy="18" r="5"' + _S + '/><circle cx="14" cy="18" r="1.7"' + _F + '/><path d="M20 12l9-9M24 3h5v5"/>',
  // battle actions
  'ac-fire': '<path d="M4 10V4h6M22 4h6v6M28 22v6h-6M10 28H4v-6"/><circle cx="16" cy="16" r="3"' + _A + '/><path d="M16 8v3M16 21v3M8 16h3M21 16h3"/>',
  'ac-ow': '<path d="M3 18c5-7.5 21-7.5 26 0-5 7.5-21 7.5-26 0z"/><circle cx="16" cy="18" r="4"' + _A + '/><path d="M16 3.5v4M8 5.5l2 3M24 5.5l-2 3"' + _S + '/>',
  'ac-hunker': _SH + '<path d="M16 10v10M11.5 16l4.5 4.5 4.5-4.5"' + _S + '/>',
  'ac-reload': '<path d="M26 16a10 10 0 1 1-3-7.1"/><path d="M24 3v6h-6"/><rect x="13" y="12" width="6" height="8" rx="1.5"' + _A + '/>',
  'ac-recover': '<rect x="4" y="10" width="24" height="16" rx="3"/><path d="M12 10V7h8v3M4 17h24"/><rect x="14" y="15" width="4" height="4" rx="1"' + _A + '/>',
  'ac-evac': '<path d="M16 25V6M9 13l7-7 7 7"/><path d="M6 28h20"' + _S + '/>',
  // ability actions
  'p-breach': '<path d="M7 4v24M7 4l7 3v18l-7 3"/><path d="M14 16h15M23 10l6 6-6 6"' + _S + '/>',
  'p-double': '<path d="M4 9h14l5 3.5-5 3.5H4z"/><path d="M8 17.5h14l5 3.5-5 3.5H8z"' + _A + '/>',
  'p-mark': '<circle cx="14" cy="18" r="9"/><circle cx="14" cy="18" r="3.5"' + _A + '/><path d="M21 3v10M21 3l7 2.5-7 2.5"' + _S + '/>',
  'p-deadeye': '<circle cx="16" cy="16" r="11"/><circle cx="16" cy="16" r="6"' + _S + '/><circle cx="16" cy="16" r="2"' + _F + '/><path d="M16 2v5M16 25v5M2 16h5M25 16h5"/>',
  'p-barricade': '<rect x="3" y="9" width="26" height="9" rx="1.5"/><path d="M9 9l-5 9M16 9l-5 9M23 9l-5 9M29 10l-4.5 8"' + _S + '/><path d="M7 18v8M25 18v8"/>',
  'p-sentry': '<path d="M16 21L9 29M16 21l7 8M16 21v8"/><rect x="9" y="11" width="14" height="10" rx="2.5"' + _A + '/><path d="M23 14h7"/>',
  'p-overclock': '<path d="M14 3L5 17h7l-2 12 10-15h-7z"/><path d="M24 4v8M20 8h8"' + _S + '/>',
  'p-arcpulse': '<circle cx="16" cy="16" r="12"/><path d="M17.5 7l-6 10h5l-3 8"' + _S + '/>',
  'p-protocol': '<rect x="8" y="8" width="16" height="16" rx="2"/><path d="M12 8V4M16 8V4M20 8V4M12 28v-4M16 28v-4M20 28v-4M8 12H4M8 20H4M28 12h-4M28 20h-4"/><path d="M17 11l-4 6h4l-2 4"' + _S + '/>',
  'p-suppress': '<path d="M3 16h6M4 9.5l5 3.5M4 22.5l5-3.5"/><path d="M14 9h13M14 16h15M14 23h13"' + _S + '/>',
  'p-barrage': '<circle cx="9" cy="20" r="4"' + _A + '/><circle cx="21" cy="11" r="4"' + _A + '/><circle cx="22" cy="24" r="3.5"' + _A + '/><path d="M9 12v3M3 20h2M21 3v3M28 11h-2M28 29l-2-2M4 26l2-2"/>',
  'p-rupture': '<circle cx="16" cy="16" r="11"/><path d="M16 5l-2.5 7 4 3-3 6 2 6"' + _S + '/>',
  // passive abilities
  'pp-duet': '<path d="M4 7l12 9L4 25z"/><path d="M28 7l-12 9 12 9z"' + _A + '/>',
  'pp-close': '<circle cx="16" cy="16" r="4"' + _A + '/><path d="M2.5 16h7M6 12l4 4-4 4M29.5 16h-7M26 12l-4 4 4 4"/>',
  'pp-daze': '<circle cx="16" cy="19" r="8"/><path d="M8 4l1.5 3 3 1.5-3 1.5L8 13l-1.5-3-3-1.5 3-1.5z"' + _A + '/><path d="M24 3l1 2 2 1-2 1-1 2-1-2-2-1 2-1z"' + _A + '/>',
  'pp-loop': '<path d="M26 12a10 10 0 1 0 1 6"/><path d="M27 4v8h-8"/><path d="M16 11.5v9M11.5 16h9"' + _S + '/>',
  'pp-react': '<path d="M3 16c5-7 21-7 26 0-5 7-21 7-26 0z"/><path d="M16 10.5l1.6 3.6 3.9.4-2.9 2.6.8 3.9-3.4-2-3.4 2 .8-3.9-2.9-2.6 3.9-.4z"' + _A + '/>',
  'pp-heart': '<path d="M16 27S4 20 4 12a6 6 0 0 1 12-1.5A6 6 0 0 1 28 12c0 8-12 15-12 15z"/><path d="M16 12v9M11.5 16.5h9"' + _S + '/>',
  'pp-fang': '<path d="M5 6h22l-3 4H8z"/><path d="M9 10l3 15 3-15M17 10l3 15 3-15"' + _S + '/>',
  'pp-guard': _SH + '<path d="M16 10l1.8 3.8 4.2.6-3 3 .7 4.2-3.7-2-3.7 2 .7-4.2-3-3 4.2-.6z"' + _A + '/>',
  'pp-link': '<path d="M13 19l6-6"/><path d="M11 14l-3 3a4.5 4.5 0 0 0 6.4 6.4l3-3"/><path d="M21 18l3-3a4.5 4.5 0 0 0-6.4-6.4l-3 3"' + _S + '/>',
  'pp-bullet': '<path d="M4 12h15c4 0 8 2 8 4s-4 4-8 4H4z"/><path d="M9.5 12v8"' + _S + '/><circle cx="21.5" cy="16" r="1.8"' + _A + '/>',
  'pp-tower': '<path d="M10 29l3-17h6l3 17M8 29h16"/><path d="M11 12h10l1-4H10z"' + _A + '/><path d="M16 8V3"/><path d="M5 6c-2 2-2 5 0 7M27 6c2 2 2 5 0 7"' + _S + '/>',
  'pp-level': '<rect x="3" y="12" width="26" height="8" rx="3"/><circle cx="16" cy="16" r="2.4"' + _A + '/><path d="M12 12v8M20 12v8"' + _S + '/>',
  'pp-exec': '<circle cx="16" cy="16" r="11"/><path d="M11 11l10 10M21 11L11 21"' + _S + '/><path d="M16 2v4M16 26v4M2 16h4M26 16h4"/>',
  'pp-vital': '<path d="M16 24s-7-4.5-7-9a3.6 3.6 0 0 1 7-1 3.6 3.6 0 0 1 7 1c0 4.5-7 9-7 9z"' + _A + '/><circle cx="16" cy="16" r="12"/><path d="M16 1.5v4M16 26.5v4M1.5 16h4M26.5 16h4"/>',
  'pp-box': '<path d="M4 11l12-6 12 6v12l-12 6-12-6z"/><path d="M4 11l12 6 12-6M16 17v12"/><path d="M16 7.5v5M13.5 10h5"' + _S + '/>',
  'pp-aid': '<path d="M16 9v14M9 16h14" style="stroke:var(--i2);stroke-width:3.6"/><path d="M6 6a14 14 0 0 0 0 20M26 6a14 14 0 0 1 0 20"/>',
  'pp-hexshield': '<path d="M16 3l11 6.5v13L16 29 5 22.5v-13z"/><path d="M16 9.5l5.5 3.2v6.6L16 22.5l-5.5-3.2v-6.6z"' + _A + '/>',
  'pp-burst': '<circle cx="16" cy="16" r="4.5"' + _A + '/><path d="M16 3v6M16 23v6M3 16h6M23 16h6M7 7l4 4M21 21l4 4M25 7l-4 4M11 21l-4 4"/>',
  'pp-arc': '<path d="M5 25C7 12 18 6 27 9" style="stroke-dasharray:3 3.5"/><path d="M22 4l5 5-6.5 2.5"/><circle cx="6" cy="25" r="3"' + _A + '/>',
  'pp-toss': '<circle cx="10" cy="20" r="6.5"/><path d="M7.5 13h5v-2.5h-5z"/><path d="M18 10l5 6-5 6M23.5 10l5 6-5 6"' + _S + '/>',
  'pp-shred': '<path d="M4 9h24v14H4z"/><path d="M14 9l3 5-4 3 3 6"' + _S + '/><path d="M8 13v6M23 13v6"/>',
  'pp-salvo': '<path d="M4 7l6 4.5L4 16M12 7l6 4.5-6 4.5M20 7l6 4.5-6 4.5"/><path d="M4 23h24M4 27h16"' + _S + '/>',
  'pp-bombs': '<circle cx="10" cy="20" r="6.5"/><path d="M7.5 13.5h5V11h-5z"/><circle cx="22" cy="18" r="6.5"' + _A + '/><path d="M19.5 11.5h5V9h-5z"/>',
};

const ITEM_GLYPH = { frag: 'g-frag', medkit: 'm-kit', nanomed: 'm-nano', scope: 'x-scope', extmag: 'x-mag', dampener: 'x-damp', arcnade: 'g-arc', weave: 'x-weave', plates: 'x-plates', incendiary: 'g-fire', psiward: 'x-psi', siege: 'g-siege', chitin: 'x-chitin', gel: 'g-gel', snarenade: 'g-snare', optic: 'x-optic', phase: 'x-phase', hush: 'x-hush', ravplate: 'x-ravplate', toxin: 'g-toxin' };
const TECH_GLYPH = { triage: 't-triage', alloys: 't-alloy', echo: 't-echo', coil: 't-coil', plated: 'a-plated', arc: 't-arc', aegis: 'a-aegis', decrypt: 't-decrypt' };
const PROJECT_GLYPH = { coil: ['t-coil', 'wpn'], arc: ['t-arc', 'wpn'], plated: ['a-plated', 'arm'], aegis: ['a-aegis', 'arm'] };
const FAC_GLYPH = { lab: 'f-lab', infirmary: 'f-infirmary', uplink: 'f-uplink', relay: 'f-relay', foundry: 'f-foundry', hall: 'f-hall' };
const PERK_GLYPH = {
  scout_drone: 'ac-drone', uplink_strike: 'ac-strike', drone_shock: 'ac-shock', drone_armor: 'x-plates', quick_deploy: 'pp-level', spotter_net: 'pp-link', second_drone: 'ac-drone', signal_boost: 'x-optic', jammer: 'x-hush', triangulate: 'pp-tower', guardian_drone: 'pp-guard',
  breach: 'p-breach', point_blank: 'pp-close', shell_shock: 'pp-daze', lightfoot: 'x-phase', momentum: 'pp-loop', close_fire: 'pp-react', blast_plating: 'x-plates', double_tap: 'p-double', second_wind: 'pp-heart', ruthless: 'pp-fang', juggernaut: 'pp-guard',
  spotter_link: 'pp-link', quickscope: 'x-scope', hollow_point: 'pp-bullet', mark_target: 'p-mark', watchtower: 'pp-tower', deadeye: 'p-deadeye', steady_hands: 'pp-level', executioner: 'pp-exec', vital_point: 'pp-vital', sentinel: 'ac-ow', phantom_sight: 'x-optic',
  barricade: 'p-barricade', field_medic: 'm-kit', sentry: 'p-sentry', overclock: 'p-overclock', arc_pulse: 'p-arcpulse', hardened: 'pp-hexshield', restock: 'pp-box', aid_protocol: 'pp-aid', defense_matrix: 'x-chitin', combat_protocol: 'p-protocol', guardian_link: 'pp-link',
  suppress: 'p-suppress', shrapnel: 'pp-burst', long_arm: 'pp-arc', quick_toss: 'pp-toss', shredder: 'pp-shred', barrage: 'p-barrage', heavy_frame: 'a-plated', salvo: 'pp-salvo', rupture: 'p-rupture', bombardier: 'pp-bombs', iron_will: 'x-psi',
};
const ACT_GLYPH = { sidearm: 'ac-pistol', blade: 'ac-blade', shock: 'ac-shock', 'c:fire': 'ac-fire', 'c:strike': 'pp-fang', 'c:ow': 'ac-ow', 'c:reload': 'ac-reload', 'c:hunker': 'ac-hunker', 'c:auto': 'x-psi', fire: 'ac-fire', overwatch: 'ac-ow', hunker: 'ac-hunker', reload: 'ac-reload', medkit: 'm-kit', recover: 'ac-recover', evac: 'ac-evac' };
const TIER_NAMES = ['I', 'II', 'III'];

(function injectIconSprite() {
  const sym = Object.entries(GLYPHS).map(([id, body]) => `<symbol id="i-${id}" viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">${body}</symbol>`).join('');
  document.body.insertAdjacentHTML('afterbegin', `<svg width="0" height="0" style="position:absolute;width:0;height:0;overflow:hidden" aria-hidden="true" focusable="false"><defs>${sym}</defs></svg>`);
})();

// ico(glyph, category, {s: size px, color, cls, badge})
function ico(glyph, cat, o = {}) {
  const st = (o.s ? `--s:${o.s}px;` : '') + (o.color ? `--ic:${o.color};` : '');
  return `<span class="icb c-${cat}${o.cls ? ' ' + o.cls : ''}"${st ? ` style="${st}"` : ''} aria-hidden="true"><svg viewBox="0 0 32 32"><use href="#i-${glyph}"/></svg>${o.badge ? `<em>${o.badge}</em>` : ''}</span>`;
}
function itemIcon(id, o = {}) {
  const it = ITEMS[id]; if (!it) return '';
  return ico(ITEM_GLYPH[id] || 'x-plates', it.kind === 'grenade' ? 'gren' : it.kind === 'medkit' ? 'med' : 'gear', o);
}
function weaponIcon(fam, tier, o = {}) { return ico('w-' + fam, 'wpn', { ...o, cls: ((o.cls || '') + ' t' + tier).trim(), badge: o.badge === false ? '' : TIER_NAMES[tier] }); }
function armorIcon(tier, o = {}) { return ico(['a-vest', 'a-plated', 'a-aegis'][tier] || 'a-vest', 'arm', { ...o, badge: o.badge === false ? '' : TIER_NAMES[tier] }); }
function facIcon(type, o = {}) { return ico(FAC_GLYPH[type] || 'f-lab', 'fac', o); }
function projectIcon(id, o = {}) { const g = PROJECT_GLYPH[id] || ['t-coil', 'wpn']; return ico(g[0], g[1], { ...o, cls: ((o.cls || '') + (id === 'arc' ? ' t2' : id === 'coil' ? ' t1' : '')).trim() }); }
function perkIcon(id, color, o = {}) { return ico(PERK_GLYPH[id] || 'pp-burst', 'perk', { ...o, color }); }
function techIcon(id, o = {}) {
  const t = TECHS.find(x => x.id === id); if (!t) return '';
  if (t.corpse) return portraitIcon(t.corpse, o);
  if (PROJECT_GLYPH[id]) return projectIcon(id, o);
  return ico(TECH_GLYPH[id] || 't-echo', 'tech', o);
}
function actionIcon(id, u, o = {}) {
  if (id.startsWith('g:')) return itemIcon(id.slice(2), o);
  if (ACT_GLYPH[id]) return ico(ACT_GLYPH[id], id === 'medkit' ? 'med' : 'act', o);
  const cls = u && u.cls ? CLASSES[u.cls] : null;
  return perkIcon(id, cls ? cls.color : '#c9d3d6', o);
}
// small painted portraits of Choir specimens, drawn once with the battle renderer and cached
const _portraits = new Map();
function portraitURL(kind) {
  if (_portraits.has(kind)) return _portraits.get(kind);
  let url = '';
  try {
    const cv = document.createElement('canvas'); cv.width = 96; cv.height = 96; const c = cv.getContext('2d');
    const keepT = R.t; R.t = 0.6;
    c.translate(48, 88);
    const sc = kind === 'colossus' ? 0.95 : kind === 'matron' ? 1.2 : kind === 'shardling' ? 2 : kind === 'watcher' || kind === 'gnat' ? 1.3 : 1.45;
    c.scale(sc, sc);
    R.drawBody(c, { id: 7, kind, st: {}, alive: true, face: 1 }, 1);
    R.t = keepT; url = cv.toDataURL('image/png');
  } catch (e) { url = ''; }
  _portraits.set(kind, url); return url;
}
const _spics = new Map();
function soldierPicURL(s) {
  const L = soldierLook(s); const cls = CLASSES[s.cls] ? s.cls : 'recruit'; const tier = (C && C.armorTier) || 0; const wt = (C && C.weaponTier) || 0;
  const mods = s.mods || {}; const key = [cls, tier, wt, L.skin, L.head, L.hair, L.tint, L.accent, mods.optic || '', mods.mag || ''].join('|');
  if (_spics.has(key)) return _spics.get(key);
  let url = '';
  try {
    const cv = document.createElement('canvas'); cv.width = 192; cv.height = 192; const c = cv.getContext('2d');
    const keepT = R.t; R.t = 0.6; c.translate(84, 220); c.scale(4.7, 4.7);
    R.drawSoldier(c, { id: 3, kind: 'soldier', cls, skin: L.skin, look: L, armorTier: tier, weapon: { ...makeWeapon(CLASSES[cls].weapon, wt), mods }, st: {}, alive: true, face: 1 }, 1);
    R.t = keepT; url = cv.toDataURL('image/png');
  } catch (e) { url = ''; }
  if (_spics.size > 300) _spics.clear(); _spics.set(key, url); return url;
}
function soldierPic(s, o = {}) {
  const c = CLASSES[s.cls] || CLASSES.recruit; const url = soldierPicURL(s);
  return `<span class="icb portrait spic${o.cls ? ' ' + o.cls : ''}" style="--s:${o.s || 44}px;--ic:${c.color}" aria-hidden="true">${url ? `<img src="${url}" alt="">` : ''}</span>`;
}
const ATTACH_GLYPH = { reflex: 'm-reflex', holo: 'm-holo', seeker: 'm-seeker', drum: 'm-drum', twin: 'm-twin', shred: 'm-shred', brace: 'm-brace', trigger: 'm-trigger', skeleton: 'm-skel' };
function attachIcon(id, o = {}) { if (!id) return ico({ optic: 'm-reflex', mag: 'm-drum', stock: 'm-brace' }[o.slot] || 'm-reflex', 'gear', { ...o, cls: ((o.cls || '') + ' dim').trim() }); return ico(ATTACH_GLYPH[id] || 'm-reflex', 'gear', o); }
function portraitIcon(kind, o = {}) {
  const d = ENEMIES[kind]; const url = portraitURL(kind);
  const st = (o.s ? `--s:${o.s}px;` : '') + `--ic:${d ? d.color : '#c88cff'};`;
  return `<span class="icb c-bio portrait${o.cls ? ' ' + o.cls : ''}" style="${st}" aria-hidden="true">${url ? `<img src="${url}" alt="">` : ''}</span>`;
}
