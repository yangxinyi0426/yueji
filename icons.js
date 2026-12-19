const paths={
  book:'<path d="M5 21V3l3 1.7L12 3l4 1.7L19 3v18l-3-1.7L12 21l-4-1.7zM9 9h6M9 13h5"/>',
  trend:'<path d="m2.5 18 6-7 4.5 4.5L21 6m-6 0h6v6"/>',
  plus:'<circle cx="12" cy="12" r="9.5"/><path d="M7 12h10m-5-5v10"/>',
  mic:'<rect x="8.5" y="2" width="7" height="13" rx="3.5"/><path d="M5 10v1.5a7 7 0 0014 0V10M12 19v3"/>',
  down:'<path d="m6 9 6 6 6-6"/>',right:'<path d="m9 6 6 6-6 6"/>',left:'<path d="m15 6-6 6 6 6"/>',
  close:'<path d="M5 5l14 14m0-14L5 19"/>',
  send:'<path d="M12 20V4m-7 7 7-7 7 7" stroke-width="2"/>',
  star:'<path d="M10 3Q11 12 19 13 11 14 10 22 9 14 1.5 13 9 12 10 3ZM19 2v6m-3-3h6"/>',
  gear:'<circle cx="12" cy="12" r="3.2"/><path d="m10 2-.7 2.5-2 .9-2.2-1.1L2.8 8 4.6 10v3l-2 2 2.3 4 2.6-.8 2 1 .6 2.8H14l.7-2.8 2-1 2.4.8 2.3-4-2-2V10l1.8-2-2.3-3.7-2.2 1.1-2-.9L14 2Z"/>',
  lock:'<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 018 0v3m-4 5v2"/>',
  edit:'<path d="m4 16 13-13 4 4L8 20l-5 1 1-5zm10-10 4 4M14 21h7"/>',
  check:'<path d="m4 12 5 5 11-11"/>',
  upload:'<rect x="3" y="3" width="18" height="18" rx="4"/><circle cx="9" cy="9" r="2"/><path d="m4 18 5-5 3 3 5-7 4 6"/>',
  undo:'<path d="M4 10h10a6 6 0 1 1 0 12M4 10l6-6m-6 6 6 6"/>',
  more:'<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>'
}
export const icon=(key,n=20)=>`<svg class="i" aria-hidden="true" width="${n}" height="${n}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${paths[key]}</svg>`
const category=[
  ['#73341f','#f7b59d','<path d="M5.7 9h16.6q1.5 0 1.6 2l1.6 12.2q.4 3-3 3h-17q-3.3 0-3-3L4 11q.2-2 1.7-2Z"/><path d="M9 13V7a5 5 0 0110 0v6" fill="none"/>'],
  ['#692d22','#fc9988','<path d="M3 10h22v4a11 11 0 01-22 0z"/><path d="M3 5.5 24 2M8 5v5m4-6v6M3 6v4" fill="none"/>'],
  ['#34434c','#a6d3ec','<rect x="5" y="2.8" width="18" height="19" rx="3"/><rect x="7.8" y="6" width="12.4" height="7" rx="1" fill="#d3eaf5"/><circle cx="9" cy="17.5" r="1.3"/><circle cx="19" cy="17.5" r="1.3"/><path d="m8 22-3 4m15-4 3 4M9 24h10" fill="none"/>'],
  ['#5c3819','#ffbd74','<path d="M10 4H7L2 8l2.2 6L7 13v11q0 1 1 1h12q1 0 1-1V13l2.8 1L26 8l-5-4h-3C18 10 10 10 10 4Z"/><path d="M16 12h2.7"/>'],
  ['#1e4d46','#86e2d2','<path d="M2 13 13 3q1-1 2 0l11 10q1 1-1 1h-3v10q0 1-1 1H7q-1 0-1-1V14H3q-2 0-1-1Z"/><path d="m11 11 3 4 3-4m-3 4v6m-3-6h6m-6 3h6" fill="none"/>'],
  ['#493359','#d7b8f3','<rect x="3" y="5" width="22" height="18" rx="4"/><g fill="#493359" stroke="none"><circle cx="9" cy="14" r="1.35"/><circle cx="14" cy="14" r="1.35"/><circle cx="19" cy="14" r="1.35"/></g>']
]
export function pictogram(i){
  const [stroke,color,shape]=category[i]
  return `<svg class="pic" aria-hidden="true" width="26" height="26" viewBox="0 0 28 28"><defs><linearGradient x1="0" x2="0" y1="0" y2="1" id="ink-${i}"><stop stop-color="#fff"/><stop offset=".4" stop-color="${color}"/><stop offset=".98" stop-color="#fff"/></linearGradient></defs><g stroke="${stroke}" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.25" fill="url(#ink-${i})">${shape}</g></svg>`
}
