/* Small pixel sprites drawn as SVG rects so they stay crisp at any size. */
const palette: Record<string, string> = {
  k: '#1b1030', w: '#fff6ff', v: '#c6a6ff', p: '#8f6ce0', m: '#83f4ce', t: '#3fb394',
  g: '#ffd675', o: '#e9963f', r: '#ff5f87', d: '#b8305e', h: '#ffb3c6',
};

const art = {
  shard: ['....kk....', '...kwmk...', '..kwmmtk..', '.kwmmmttk.', '.kmmmtttk.', '..kmmttk..', '...kmtk...', '....kk....'],
  heart: ['.kk...kk.', 'khrk.krrk', 'krrrkrrdk', 'krrrrrrdk', '.krrrrdk.', '..krrdk..', '...kdk...', '....k....'],
  trophy: ['kkkkkkkkkkk', 'kgggwgggggk', 'ogkgwggkgko', 'o.kgggggk.o', '.o.kgggk.o.', '..okkgkkoo.', '....kgk....', '...kgggk...', '..kkkkkkk..'],
  star: ['....g....', '...ggg...', '...gwg...', 'ggggwgggg', '.ggwwwgg.', '..ggggg..', '..gg.gg..', '.gg...gg.'],
};

export type SpriteName = keyof typeof art;

export function Sprite({name, size = 20, className}: {name: SpriteName; size?: number; className?: string}) {
  const rows = art[name];
  const width = rows[0].length;
  return (
    <svg className={className} width={size} height={size * rows.length / width} viewBox={`0 0 ${width} ${rows.length}`} shapeRendering="crispEdges" aria-hidden="true">
      {rows.map((row, y) => [...row].map((c, x) => palette[c] && <rect key={`${x}-${y}`} x={x} y={y} width="1" height="1" fill={palette[c]}/>))}
    </svg>
  );
}
