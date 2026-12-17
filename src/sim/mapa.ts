import { Objeto, Sitio, TILE, TipoSitio } from "../shared/tipos";
import { Rng } from "./rng";

export interface Ponto {
  x: number;
  y: number;
}

export interface Mapa {
  tamanho: number;
  tiles: number[];
  objetos: Objeto[];
  sitios: Sitio[];
  /** Tiles de areia/grama vizinhos do mar raso (onde dá para pescar). */
  margemMar: Ponto[];
  /** Tiles andáveis vizinhos do lago (onde dá para beber). */
  margemLago: Ponto[];
  naufragio: Ponto;
}

export const ehAgua = (t: number) => t === TILE.FUNDO || t === TILE.RASO || t === TILE.LAGO;

export function tileEm(m: { tamanho: number; tiles: number[] }, x: number, y: number): number {
  if (x < 0 || y < 0 || x >= m.tamanho || y >= m.tamanho) return TILE.FUNDO;
  return m.tiles[y * m.tamanho + x];
}

export function andavel(m: { tamanho: number; tiles: number[] }, x: number, y: number): boolean {
  return !ehAgua(tileEm(m, x, y));
}

/** Ruído de valor suave (determinístico). */
function criarRuido(rng: Rng, tamanho: number, celula: number) {
  const n = Math.ceil(tamanho / celula) + 2;
  const grade = Array.from({ length: n * n }, () => rng.next());
  const v = (i: number, j: number) => grade[j * n + i];
  return (x: number, y: number) => {
    const fx = x / celula;
    const fy = y / celula;
    const i = Math.floor(fx);
    const j = Math.floor(fy);
    const tx = fx - i;
    const ty = fy - j;
    const sx = tx * tx * (3 - 2 * tx);
    const sy = ty * ty * (3 - 2 * ty);
    const a = v(i, j) + (v(i + 1, j) - v(i, j)) * sx;
    const b = v(i, j + 1) + (v(i + 1, j + 1) - v(i, j + 1)) * sx;
    return a + (b - a) * sy;
  };
}

export function gerarMapa(tamanho: number, raio: number, seed: number): Mapa {
  const rng = new Rng(seed);
  const tiles = new Array<number>(tamanho * tamanho).fill(TILE.FUNDO);
  const c = tamanho / 2;
  const fases = [0, 1, 2].map(() => rng.range(0, Math.PI * 2));
  const raioEm = (a: number) =>
    raio * (1 + 0.1 * Math.sin(2 * a + fases[0]) + 0.06 * Math.sin(5 * a + fases[1]) + 0.035 * Math.sin(9 * a + fases[2]));
  const ruidoMata = criarRuido(rng, tamanho, 6);
  const ruidoBorda = criarRuido(rng, tamanho, 3);

  // Montanha (norte) e lago (ao pé da montanha).
  const montanha = { x: c - 3, y: c - 8, rx: 7, ry: 4.5 };
  const lago = { x: c + 4, y: c - 3, r: 2.6 };

  const idx = (x: number, y: number) => y * tamanho + x;
  for (let y = 0; y < tamanho; y++) {
    for (let x = 0; x < tamanho; x++) {
      const dx = x + 0.5 - c;
      const dy = y + 0.5 - c;
      const d = Math.hypot(dx, dy);
      const r = raioEm(Math.atan2(dy, dx)) + (ruidoBorda(x, y) - 0.5) * 1.6;
      if (d >= r) {
        if (d < r + 2.2 + ruidoBorda(y, x) * 1.5) tiles[idx(x, y)] = TILE.RASO;
        continue;
      }
      let t: number = d > r - 3 ? TILE.AREIA : TILE.GRAMA;
      const em = ((x - montanha.x) / montanha.rx) ** 2 + ((y - montanha.y) / montanha.ry) ** 2;
      if (t === TILE.GRAMA && em < 1 + (ruidoBorda(x, y) - 0.5) * 0.5) t = TILE.PEDRA;
      if (Math.hypot(x + 0.5 - lago.x, y + 0.5 - lago.y) < lago.r) t = TILE.LAGO;
      if (t === TILE.GRAMA && ruidoMata(x, y) > 0.58 && d > 6) t = TILE.MATA;
      tiles[idx(x, y)] = t;
    }
  }

  const objetos: Objeto[] = [];
  const obj = (tipo: Objeto["tipo"], x: number, y: number, escala = 1, rot = 0) => objetos.push({ tipo, x, y, escala, rot });
  const vizinhos = (x: number, y: number) => [
    [x + 1, y],
    [x - 1, y],
    [x, y + 1],
    [x, y - 1],
  ];
  const margemMar: Ponto[] = [];
  const margemLago: Ponto[] = [];

  for (let y = 0; y < tamanho; y++) {
    for (let x = 0; x < tamanho; x++) {
      const t = tiles[idx(x, y)];
      if (ehAgua(t)) continue;
      const viz = vizinhos(x, y).map(([vx, vy]) => tileEm({ tamanho, tiles }, vx, vy));
      if (viz.includes(TILE.RASO)) margemMar.push({ x, y });
      if (viz.includes(TILE.LAGO)) margemLago.push({ x, y });

      if (t === TILE.MATA) {
        if (rng.chance(0.75)) obj(rng.chance(0.3) ? "frutifera" : "arvore", x, y, rng.range(0.85, 1.2));
      } else if (t === TILE.AREIA) {
        if (rng.chance(0.1) && !viz.includes(TILE.RASO)) obj("coqueiro", x, y, rng.range(0.9, 1.15));
      } else if (t === TILE.GRAMA) {
        const pertoAreia = viz.includes(TILE.AREIA);
        if (pertoAreia && rng.chance(0.12)) obj("coqueiro", x, y, rng.range(0.9, 1.15));
        else if (rng.chance(0.035)) obj("arvore", x, y, rng.range(0.8, 1.1));
        else if (rng.chance(0.05)) obj("arbusto", x, y, rng.range(0.7, 1.1));
      } else if (t === TILE.PEDRA) {
        if (rng.chance(0.08)) obj("rocha", x, y, rng.range(0.6, 1.2), rng.range(0, 6));
      }
    }
  }

  // Picos da montanha
  for (let k = 0; k < 7; k++) {
    const a = rng.range(0, Math.PI * 2);
    const rr = Math.sqrt(rng.next()) * 0.6;
    obj("pico", Math.round(montanha.x + Math.cos(a) * montanha.rx * rr), Math.round(montanha.y + Math.sin(a) * montanha.ry * rr), rng.range(2.2, 3.6));
  }
  // Pedras em volta do lago
  for (let k = 0; k < 16; k++) {
    const a = (k / 16) * Math.PI * 2;
    objetos.push({ tipo: "rocha", x: lago.x - 0.5 + Math.cos(a) * (lago.r + 0.3), y: lago.y - 0.5 + Math.sin(a) * (lago.r + 0.3), escala: 0.45, rot: a });
  }

  // Naufrágio: na praia sul.
  let naufragio = { x: Math.round(c), y: tamanho - 1 };
  for (let y = tamanho - 1; y > c; y--) {
    const x = Math.round(c + 2);
    if (tiles[idx(x, y)] === TILE.AREIA) {
      naufragio = { x, y };
      break;
    }
  }
  objetos.push({ tipo: "naufragio", x: naufragio.x - 1, y: naufragio.y + 1.5, escala: 1, rot: 0.5 });

  // Sítios de acampamento: lugares onde grupos podem se formar.
  const sitios: Sitio[] = [{ id: 0, tipo: "naufragio", x: naufragio.x, y: naufragio.y - 1 }];
  const angulos = [-0.2, 0.9, 2.1, 3.0, 4.1, 5.2];
  for (const a of angulos) {
    let melhor: Ponto | null = null;
    for (let rr = raioEm(a) - 4; rr > 4; rr -= 0.5) {
      const x = Math.round(c + Math.cos(a) * rr);
      const y = Math.round(c + Math.sin(a) * rr);
      const t = tiles[idx(x, y)];
      if (t === TILE.GRAMA || t === TILE.AREIA) {
        melhor = { x, y };
        break;
      }
    }
    if (!melhor) continue;
    if (sitios.some((s) => Math.hypot(s.x - melhor!.x, s.y - melhor!.y) < 9)) continue;
    sitios.push({ id: sitios.length, tipo: classificarSitio(tiles, tamanho, objetos, melhor, lago), ...melhor });
  }
  // Garante um sítio na fonte.
  if (!sitios.some((s) => s.tipo === "fonte")) {
    const p = margemLago.find((m) => tiles[idx(m.x, m.y)] === TILE.GRAMA) ?? margemLago[0];
    sitios.push({ id: sitios.length, tipo: "fonte", x: p.x + 1, y: p.y + 2 });
  }

  return { tamanho, tiles, objetos, sitios, margemMar, margemLago, naufragio };
}

function classificarSitio(
  tiles: number[],
  tamanho: number,
  objetos: Objeto[],
  p: Ponto,
  lago: { x: number; y: number; r: number },
): TipoSitio {
  if (Math.hypot(p.x - lago.x, p.y - lago.y) < 8) return "fonte";
  let areia = 0;
  let pedra = 0;
  for (let dy = -3; dy <= 3; dy++)
    for (let dx = -3; dx <= 3; dx++) {
      const t = tiles[(p.y + dy) * tamanho + p.x + dx];
      if (t === TILE.AREIA) areia++;
      if (t === TILE.PEDRA) pedra++;
    }
  if (pedra > 6) return "pedra";
  const perto = objetos.filter((o) => Math.abs(o.x - p.x) <= 4 && Math.abs(o.y - p.y) <= 4);
  const coqueiros = perto.filter((o) => o.tipo === "coqueiro").length;
  const arvores = perto.filter((o) => o.tipo === "arvore" || o.tipo === "frutifera").length;
  if (coqueiros >= 3) return "coqueiral";
  if (arvores >= 9) return "mata";
  if (areia > 10) return "praia";
  return arvores > coqueiros ? "mata" : "praia";
}

// ---------------------------------------------------------------- A*

export function caminho(m: Mapa, de: Ponto, para: Ponto, limite = 4000): Ponto[] {
  if (!andavel(m, para.x, para.y)) return [];
  const n = m.tamanho;
  const chave = (x: number, y: number) => y * n + x;
  const g = new Map<number, number>();
  const pai = new Map<number, number>();
  const aberto: [number, number][] = []; // [f, chave]
  const h = (x: number, y: number) => Math.max(Math.abs(x - para.x), Math.abs(y - para.y));
  const push = (f: number, k: number) => {
    aberto.push([f, k]);
    let i = aberto.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (aberto[p][0] <= aberto[i][0]) break;
      [aberto[p], aberto[i]] = [aberto[i], aberto[p]];
      i = p;
    }
  };
  const pop = () => {
    const topo = aberto[0];
    const ult = aberto.pop()!;
    if (aberto.length) {
      aberto[0] = ult;
      let i = 0;
      for (;;) {
        const l = i * 2 + 1;
        const r = l + 1;
        let s = i;
        if (l < aberto.length && aberto[l][0] < aberto[s][0]) s = l;
        if (r < aberto.length && aberto[r][0] < aberto[s][0]) s = r;
        if (s === i) break;
        [aberto[s], aberto[i]] = [aberto[i], aberto[s]];
        i = s;
      }
    }
    return topo;
  };
  const k0 = chave(de.x, de.y);
  const kf = chave(para.x, para.y);
  g.set(k0, 0);
  push(h(de.x, de.y), k0);
  let iter = 0;
  while (aberto.length && iter++ < limite) {
    const [, k] = pop();
    if (k === kf) break;
    const x = k % n;
    const y = (k - x) / n;
    const gk = g.get(k)!;
    for (let dy = -1; dy <= 1; dy++)
      for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dy) continue;
        const nx = x + dx;
        const ny = y + dy;
        if (!andavel(m, nx, ny)) continue;
        if (dx && dy && (!andavel(m, x + dx, y) || !andavel(m, x, y + dy))) continue;
        const nk = chave(nx, ny);
        const custo = gk + (dx && dy ? 1.41 : 1) + (m.tiles[nk] === TILE.PEDRA ? 0.8 : 0);
        if (custo < (g.get(nk) ?? Infinity)) {
          g.set(nk, custo);
          pai.set(nk, k);
          push(custo + h(nx, ny), nk);
        }
      }
  }
  if (!pai.has(kf)) return [];
  const res: Ponto[] = [];
  let k = kf;
  while (k !== k0) {
    res.push({ x: k % n, y: Math.floor(k / n) });
    k = pai.get(k)!;
  }
  return res.reverse();
}
