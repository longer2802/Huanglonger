// 原創人物頭像（靜態 SVG 字串，不含使用者輸入）
const SKIN = "#F0CFB4", SKIN_SHADE = "#E0B596", INK = "#2B2622", BLUSH = "#EBA99A";

const face = ({ brows = "#6B5E55", glasses = false, mustache = null, smile = true } = {}) => `
  <ellipse cx="33.5" cy="44" rx="3" ry="4" fill="${SKIN_SHADE}"/><ellipse cx="62.5" cy="44" rx="3" ry="4" fill="${SKIN_SHADE}"/>
  <ellipse cx="48" cy="42" rx="15" ry="17" fill="${SKIN}"/>
  <path d="M40.5 37.2 q2.6-1.6 5.2 0 M50.3 37.2 q2.6-1.6 5.2 0" stroke="${brows}" stroke-width="1.6" fill="none" stroke-linecap="round"/>
  <ellipse cx="43" cy="42" rx="1.5" ry="1.8" fill="${INK}"/><ellipse cx="53" cy="42" rx="1.5" ry="1.8" fill="${INK}"/>
  <circle cx="39.5" cy="48" r="2.6" fill="${BLUSH}" opacity=".45"/><circle cx="56.5" cy="48" r="2.6" fill="${BLUSH}" opacity=".45"/>
  <path d="M47 45.5 q1 1.6 2 0" stroke="${SKIN_SHADE}" stroke-width="1.4" fill="none" stroke-linecap="round"/>
  ${mustache ? `<path d="M42.5 50.5 q5.5-3 11 0 q-5.5 2-11 0z" fill="${mustache}"/>` : ""}
  ${smile ? `<path d="M44.2 ${mustache ? 53.2 : 51.2} q3.8 3 7.6 0" stroke="#A45A4C" stroke-width="1.6" fill="none" stroke-linecap="round"/>` : ""}
  ${glasses ? `<g fill="none" stroke="#5C4B3F" stroke-width="1.3"><circle cx="43" cy="42" r="4.2"/><circle cx="53" cy="42" r="4.2"/><path d="M47.2 41.6 h1.6 M38.8 41.2 l-4 -1 M57.2 41.2 l4 -1"/></g>` : ""}`;

const body = (shirt, collar) => `
  <path d="M43 56 h10 v8 h-10z" fill="${SKIN_SHADE}"/>
  <path d="M14 100 C14 76 29 64 48 64 C67 64 82 76 82 100Z" fill="${shirt}"/>
  ${collar || `<path d="M41 64.5 L48 72 L55 64.5" stroke="#FFFFFF" stroke-opacity=".55" stroke-width="2" fill="none" stroke-linejoin="round"/>`}`;

const wrap = (bg, inner, scale = true) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96" role="img"><defs><clipPath id="c"><circle cx="48" cy="48" r="48"/></clipPath></defs><g clip-path="url(#c)"><rect width="96" height="96" fill="${bg}"/><g transform="${scale ? "translate(48 60) scale(1.3) translate(-48 -50)" : ""}">${inner}</g></g></svg>`;

export const AVATARS = [
  { id: "grandpa", label: "爺爺", svg: wrap("#E3EBE6", body("#1D5446") + face({ brows: "#B9BCBE", glasses: true, mustache: "#C9CCCE" }) +
    `<path d="M33 40 q-1-9 4-13 q-3 7 -1 13z M63 40 q1-9 -4-13 q3 7 1 13z" fill="#D3D6D8"/><path d="M36 30 q12-8 24 0 q-12-4 -24 0z" fill="#D3D6D8"/>`) },
  { id: "grandma", label: "奶奶", svg: wrap("#F0E6DC", body("#8A5A6B") + `<path d="M32 46 q-2-20 16-21 q18 1 16 21 q-2-12-16-13 q-14 1-16 13z" fill="#C8C9CB"/><circle cx="48" cy="21" r="7" fill="#C8C9CB"/>` + face({ brows: "#A7AAAD", glasses: true })) },
  { id: "father", label: "爸爸", svg: wrap("#E4E8EE", body("#2E3F5C") + face({ brows: "#3B3430" }) + `<path d="M33 40 q-2-16 15-16 q17 0 15 16 q-3-9-12-10 q-6 4-18 10z" fill="#3B3430"/>`) },
  { id: "mother", label: "媽媽", svg: wrap("#F2E7E3", `<path d="M30 44 q-4 22 4 26 h28 q8-4 4-26z" fill="#4A3A33"/>` + body("#B36B55") + face({ brows: "#4A3A33" }) + `<path d="M32 44 q-1-19 16-19 q17 0 16 19 q-5-11-15-12 q-5 7-17 12z" fill="#4A3A33"/>`) },
  { id: "son", label: "兒子", svg: wrap("#E6EDE3", body("#56636E") + face({ brows: "#2F2A27" }) + `<path d="M33 39 q0-15 15-15 q15 0 15 15 l-3-4 q-2-5-7-5 l-2 3 l-2-3 q-6 0-9 5z" fill="#2F2A27"/>`) },
  { id: "daughter", label: "女兒", svg: wrap("#EEE6F0", `<path d="M63 36 q10 6 6 22 q-3-9-8-14z" fill="#5A4336"/>` + body("#6B5B95") + face({ brows: "#5A4336" }) + `<path d="M33 42 q-1-18 15-18 q16 0 15 18 q-4-9-15-10 q-6 4-15 10z" fill="#5A4336"/><circle cx="62" cy="33" r="2.6" fill="#E0B65C"/>`) },
  { id: "caregiver", label: "照護者", svg: wrap("#E3EBE6", body("#FFFFFF", `<path d="M40 64.5 L48 74 L56 64.5" stroke="#1D5446" stroke-width="2" fill="none"/><path d="M60 80 h6 M63 77 v6" stroke="#1D5446" stroke-width="2.2" stroke-linecap="round"/>`) + face({ brows: "#3B3430" }) + `<path d="M32 43 q-1-19 16-19 q17 0 16 19 q-3-10-16-11 q-13 1-16 11z" fill="#3B3430"/>`) },
  { id: "botanical", label: "森林", svg: wrap("#1D5446", `<path d="M48 76 V42" stroke="#E9DDC7" stroke-width="2.4" stroke-linecap="round"/><path d="M48 52 C34 50 28 40 30 28 C42 30 48 38 48 52Z" fill="#8DB5A2"/><path d="M48 60 C62 58 68 48 66 36 C54 38 48 46 48 60Z" fill="#C7DDD1"/><path d="M48 44 C44 36 46 26 48 20 C50 26 52 36 48 44Z" fill="#E9DDC7"/>`, false) },
];

const LEGACY = { "👴": "grandpa", "👵": "grandma", "🧓": "grandpa", "👨": "father", "👩": "mother", "🙂": "son", "🌳": "botanical", "🌸": "daughter" };
export const avatarById = (id) => AVATARS.find((a) => a.id === (LEGACY[id] || id)) || null;
