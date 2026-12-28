// Card art and wording. Every picture is drawn here as inline SVG.
const svg = body => `<svg viewBox="0 0 100 80" aria-hidden="true">${body}</svg>`;
const leaf = a => `<path transform="rotate(${a} 50 58)" d="M50 58Q42 38 50 ${Math.abs(a) > 80 ? 30 : 8}Q58 38 50 58Z"/>`;
const wall = [0, 1, 2].map(r => [0, 1, 2, 3].map(c => `<rect x="${12 + c * 21 - (r % 2) * 9}" y="${24 + r * 15}" width="19" height="13" rx="2" fill="${(r + c) % 3 ? '#e2784c' : '#f4a077'}"/>`).join('')).join('');
const ART = {
  meat: svg('<path d="M18 46C12 22 40 8 62 14C86 20 92 44 78 58C64 72 26 72 18 46Z" fill="#fff0e6"/><path d="M25 45C20 27 42 16 60 21C79 26 83 43 72 53C60 64 32 64 25 45Z" fill="#d8294b"/><path d="M36 30Q46 36 42 50M54 27Q64 36 57 54" stroke="#ffb3c0" stroke-width="4" fill="none" stroke-linecap="round"/><circle cx="67" cy="39" r="8" fill="#fff0e6"/><circle cx="67" cy="39" r="3.5" fill="#e8b98f"/>'),
  weed: svg(`<g fill="#4fc258">${[-100, -68, -34, 34, 68, 100].map(leaf).join('')}</g><g fill="#a5ee7f">${leaf(0)}</g><path d="M50 76V22" stroke="#d8f7b8" stroke-width="2.5" stroke-linecap="round"/>`),
  crystals: svg('<path d="M22 70L14 42L26 26L38 42L34 70Z" fill="#b44be0"/><path d="M26 26L38 42L34 70L26 44Z" fill="#8a2fb8"/><path d="M66 70L62 40L76 22L88 40L80 70Z" fill="#ff7ad9"/><path d="M76 22L88 40L80 70L75 42Z" fill="#d04bb0"/><path d="M36 74L30 32L50 6L70 32L64 74Z" fill="#e9fdff"/><path d="M50 6L70 32L64 74L50 36Z" fill="#8fe6fb"/><path d="M30 32L50 36L70 32" stroke="#fff" stroke-width="2" fill="none"/>'),
  bricks: svg(`<path d="M6 72H94" stroke="#5a2412" stroke-width="4"/>${wall}`),
  party: svg('<path d="M10 12Q50 34 90 12" stroke="#fff" stroke-width="2" fill="none"/><path d="M20 17l5 11 6-9zM43 23l6 11 6-11zM68 19l6 10 5-12z" fill="#ffd21f"/><rect x="18" y="40" width="64" height="32" rx="5" fill="#2b1638"/><circle cx="34" cy="56" r="11" fill="#ff5fa2"/><circle cx="66" cy="56" r="11" fill="#ff5fa2"/><circle cx="34" cy="56" r="4" fill="#fff"/><circle cx="66" cy="56" r="4" fill="#fff"/><rect x="45" y="45" width="10" height="6" fill="#7ddb62"/>'),
  roads: svg('<path d="M36 6H64L92 76H8Z" fill="#2b1638"/><path d="M50 12V24M50 34V48M50 58V74" stroke="#ffd21f" stroke-width="5"/><path d="M72 72L80 40L88 72Z" fill="#ff7a1a"/><path d="M75.500 58H84.500" stroke="#fff" stroke-width="5"/><rect x="67" y="70" width="26" height="5" fill="#ff7a1a"/>'),
  swap: svg('<path d="M28 18L46 28V50L28 60L10 50V28Z" fill="#ffd21f"/><path d="M72 18L90 28V50L72 60L54 50V28Z" fill="#7ddb62"/><g font-family="Rubik,sans-serif" font-weight="900" font-size="20" text-anchor="middle" fill="#2b1638"><text x="28" y="46">8</text><text x="72" y="46">3</text></g><path d="M30 12Q50 -2 68 10M70 67Q50 82 32 70" stroke="#fff" stroke-width="4" fill="none"/><path d="M62 12l11 3-3-11zM38 68l-11-3 3 11z" fill="#fff"/>'),
  force: svg('<g transform="rotate(-32 46 34)"><rect x="24" y="16" width="44" height="24" rx="4" fill="#c4773f"/><rect x="20" y="13" width="8" height="30" rx="3" fill="#8a4a22"/><rect x="64" y="13" width="8" height="30" rx="3" fill="#8a4a22"/><rect x="42" y="40" width="8" height="40" rx="4" fill="#e6b27a"/></g><rect x="14" y="68" width="46" height="8" rx="3" fill="#2b1638"/>'),
  mural: svg('<rect x="8" y="12" width="62" height="56" fill="#fff"/><path d="M8 68V46L26 30L42 48L54 36L70 52V68Z" fill="#8e3fd1"/><circle cx="54" cy="24" r="7" fill="#ff7a1a"/><path d="M22 60C10 46 28 40 30 50C32 40 50 46 38 60L30 67Z" fill="#ff5fa2"/><rect x="78" y="34" width="16" height="36" rx="3" fill="#1f6fe0"/><rect x="82" y="25" width="8" height="8" fill="#2b1638"/>'),
};
const TEXT = {
  party: 'The next time a roll pays you, collect double.',
  roads: 'Build two roads right now for free.',
  swap: 'Pick two hexagons and trade their numbers.',
  force: 'Make a rival swap 1 good you choose for 1 of yours.',
  mural: 'Worth 1 point. It scores as soon as you buy it.',
};
const goodCard = (r, n) => `<div class="card good ${r}${n ? '' : ' out'}${n > 1 ? ' many' : ''}" role="img" aria-label="${n} ${r}">${ART[r]}<b>${r}</b><span>${n}</span></div>`;
const streetFace = (k, n, foot) => `<b>${CARDS[k]}${n > 1 ? ` x${n}` : ''}</b><i>${ART[k]}</i><em>${TEXT[k]}</em>${foot ? `<small>${foot}</small>` : ''}`;
// Each player's tower, drawn to match the one they build on the board
const lit = (x, y, cols, rows, dx = 8, dy = 8) => [...Array(cols * rows)].map((_, i) => `<rect class="w${i * 7 % 5 === 3 ? ' off' : ''}" x="${x + i % cols * dx}" y="${y + Math.floor(i / cols) * dy}" width="4.500" height="5"/>`).join('');
const TOWER = [
  `<path class="b" d="M10 84V48H16V28H22V14H29V3H31V14H38V28H44V48H50V84Z"/>${lit(25, 19, 2, 1, 6)}${lit(20, 33, 3, 2)}${lit(14, 53, 4, 3, 9, 9)}`,
  `<path class="b" d="M16 84V26L30 6L44 26V84Z"/><path class="b" d="M12 38H48V42H12ZM12 54H48V58H12ZM12 70H48V74H12Z"/>${lit(20, 29, 3, 1)}${lit(20, 46, 3, 1)}${lit(20, 62, 3, 1)}`,
  `<path class="b" d="M8 84V18H26V40H34V26H52V84H34V48H26V84Z"/><path class="b" d="M5 13H29V16H5Z"/>${lit(12, 23, 2, 6, 7, 9)}${lit(38, 32, 2, 5, 7, 9)}`,
  `<path class="b" d="M14 84L18 68L13 52L18 36L15 26A15 15 0 0 1 45 26L42 36L47 52L42 68L46 84Z"/>${lit(20, 25, 3, 1)}${lit(21, 40, 3, 1)}${lit(19, 54, 3, 1)}${lit(21, 70, 3, 1)}`,
  `<path class="b" d="M6 84V64H14V44H22V22H46V44H50V64H54V84Z"/><path class="g" d="M6 64Q10 57 14 64ZM14 44Q18 37 22 44ZM22 22Q34 11 46 22Z"/>${lit(27, 28, 2, 2, 9)}${lit(20, 50, 3, 1, 10)}${lit(13, 70, 4, 1, 10)}`,
  `<path class="b" d="M18 84V20H24V12H22V4H36V12H34V20H42V84Z"/><path class="b" d="M42 30H49V33H42ZM42 46H49V49H42ZM42 62H49V65H42Z"/>${lit(23, 26, 2, 6, 9, 9)}`,
].map(b => `<svg class="tower" viewBox="0 0 60 85" aria-hidden="true">${b}</svg>`);
