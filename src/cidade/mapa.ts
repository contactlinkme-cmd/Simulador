// Mapa da cidade, para desenhar ou analisar o espaço (a simulação não precisa dele: ela trabalha com lugares).
// Determinístico a partir das casas e dos lugares do replay: o mesmo replay sempre gera o mesmo mapa.
//
// Malha de quadras (8 x 6 tiles, 8 lotes de 2 x 3) separadas por ruas de 2 tiles; no meio, a praça
// com a igreja matriz na frente, prefeitura e Câmara ao lado e o comércio em volta. Asfalto no centro,
// terra vermelha na periferia, e em volta a zona rural: canaviais, pastos e sítios.

import { CasaCidade, LugarCidade, TipoLugar } from "../shared/cidade";
import { Rng } from "../sim/rng";

export const T = {
  GRAMA: 0,
  TERRA: 1, // rua de terra (latossolo vermelho)
  ASFALTO: 2,
  CALCADA: 3,
  PRACA: 4, // piso da praça
  CANTEIRO: 5, // jardim da praça
  QUINTAL: 6, // fundo de lote (terra batida e grama)
  CANA: 7,
  PASTO: 8,
  GRAMADO: 9, // campo de futebol
  ESTRADA: 10, // rodovia asfaltada
  MATA: 11,
  BALDIO: 12, // terreno sem casa (mato)
  TERREIRO: 13, // chão de terra em volta da casa do sítio
} as const;

export type Frente = "N" | "S" | "L" | "O";

export interface LoteCasa {
  casa: number;
  x: number; // canto do lote (tile)
  y: number;
  /** a casa ocupa 2 x 2 na frente do lote; frente = lado da rua */
  frente: Frente;
  rural: boolean;
  estilo: number;
}

export interface LugarNoMapa {
  id: number;
  tipo: TipoLugar;
  /** retângulo do prédio ou da área (tiles) */
  x: number;
  y: number;
  w: number;
  d: number;
  /** onde as pessoas ficam: área aberta (praça, campo, roça) ou a calçada na frente da porta */
  ax: number;
  ay: number;
  aw: number;
  ad: number;
  /** a pessoa fica escondida dentro (escola, prefeitura...) ou à vista (praça, bar, roça)? */
  aberto: boolean;
}

export interface MapaCidade {
  w: number;
  h: number;
  tiles: Uint8Array;
  lotes: LoteCasa[];
  /** por casa: índice em lotes */
  loteDaCasa: Int32Array;
  lugares: LugarNoMapa[];
  /** árvores e enfeites fixos: [tipo, x, y, semente] */
  enfeites: [string, number, number, number][];
  /** ponto de ônibus na entrada da cidade (quem trabalha fora some ali) */
  ponto: { x: number; y: number };
  /** centro da praça */
  centro: { x: number; y: number };
  /** linhas do meio das ruas (horizontais: y; verticais: x) */
  ruasH: number[];
  ruasV: number[];
}

const NX = 12, NY = 11; // quadras
const CX = 10, CY = 8; // célula: quadra + rua
const QW = 8, QD = 6; // quadra
const BORDA = 20; // zona rural em volta

export function gerarMapaCidade(casas: CasaCidade[], lugares: LugarCidade[]): MapaCidade {
  const rng = new Rng(777);
  const w = NX * CX + 2 + BORDA * 2;
  const h = NY * CY + 2 + BORDA * 2;
  const tiles = new Uint8Array(w * h).fill(T.PASTO);
  const set = (x: number, y: number, t: number) => {
    if (x >= 0 && y >= 0 && x < w && y < h) tiles[y * w + x] = t;
  };
  const get = (x: number, y: number) => (x >= 0 && y >= 0 && x < w && y < h ? tiles[y * w + x] : T.PASTO);
  const ox = BORDA, oy = BORDA;
  const ci = 5, cj = 5; // quadra da praça
  const qx = (i: number) => ox + i * CX + 2; // canto da quadra i
  const qy = (j: number) => oy + j * CY + 2;
  const centroDe = (i: number, j: number) => ({ x: qx(i) + QW / 2, y: qy(j) + QD / 2 });
  const centro = centroDe(ci, cj);
  const perto = (i: number, j: number) => Math.max(Math.abs(i - ci), Math.abs(j - cj));

  // ---------- zona rural: canaviais e pastos em manchas ----------
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const n = Math.sin(x * 0.07 + 1.3) + Math.sin(y * 0.09 + 0.4) + Math.sin((x + y) * 0.05);
      set(x, y, n > 0.6 ? T.CANA : n < -1.6 ? T.MATA : T.PASTO);
    }

  // ---------- ruas ----------
  for (let j = 0; j <= NY; j++)
    for (let x = ox; x < ox + NX * CX + 2; x++)
      for (let k = 0; k < 2; k++) set(x, oy + j * CY + k, T.TERRA);
  for (let i = 0; i <= NX; i++)
    for (let y = oy; y < oy + NY * CY + 2; y++)
      for (let k = 0; k < 2; k++) set(ox + i * CX + k, y, T.TERRA);
  // asfalto no centro (3 quadras para cada lado)
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      if (get(x, y) !== T.TERRA) continue;
      const i = Math.floor((x - ox) / CX), j = Math.floor((y - oy) / CY);
      if (perto(i, j) <= 3) set(x, y, T.ASFALTO);
    }
  // avenida de entrada até a rodovia (leste), asfaltada
  const yAv = oy + cj * CY;
  for (let x = ox; x < w; x++) for (let k = 0; k < 2; k++) set(x, yAv + k, T.ASFALTO);
  const xRod = w - 7;
  for (let y = 0; y < h; y++) for (let k = 0; k < 3; k++) set(xRod + k, y, T.ESTRADA);
  const ponto = { x: xRod - 2, y: yAv - 1 };
  // estradas de terra para a zona rural
  for (let y = 0; y < oy; y++) for (let k = 0; k < 2; k++) set(ox + 3 * CX + k, y, T.TERRA), set(ox + 8 * CX + k, y, T.TERRA);
  for (let y = oy + NY * CY + 2; y < h; y++) for (let k = 0; k < 2; k++) set(ox + 4 * CX + k, y, T.TERRA), set(ox + 9 * CX + k, y, T.TERRA);
  for (let x = 0; x < ox; x++) for (let k = 0; k < 2; k++) set(x, oy + 2 * CY + k, T.TERRA), set(x, oy + 8 * CY + k, T.TERRA);

  // ---------- quadras ----------
  // cada quadra começa com 8 lotes; algumas viram praça, igreja, prefeitura, escola, campo
  const especial = new Map<string, string>();
  const marcar = (i: number, j: number, o: string) => especial.set(`${i},${j}`, o);
  marcar(ci, cj, "praca");
  marcar(ci, cj - 1, "igreja");
  marcar(ci + 1, cj, "prefeitura");
  marcar(ci + 2, cj - 2, "escola");
  marcar(NX - 2, NY - 2, "campo");
  // hospital numa quadra inteira perto do centro; fábricas nas quadras da avenida, perto da rodovia
  // (só se o replay tiver esses lugares)
  const QUADRA_HOSPITAL: [number, number] = [ci - 2, cj + 1];
  const QUADRAS_FABRICA: [number, number][] = [[NX - 1, cj - 1], [NX - 1, cj], [NX - 2, cj - 1], [NX - 2, cj]];
  if (lugares.some((l) => l.tipo === "hospital")) marcar(QUADRA_HOSPITAL[0], QUADRA_HOSPITAL[1], "hospital");
  lugares.filter((l) => l.tipo === "fabrica").forEach((_, k) => k < QUADRAS_FABRICA.length && marcar(QUADRAS_FABRICA[k][0], QUADRAS_FABRICA[k][1], "fabrica"));
  for (let j = 0; j < NY; j++)
    for (let i = 0; i < NX; i++) {
      const x0 = qx(i), y0 = qy(j);
      for (let y = y0; y < y0 + QD; y++) for (let x = x0; x < x0 + QW; x++) set(x, y, T.QUINTAL);
    }

  const lugaresMapa: LugarNoMapa[] = [];
  const lugarDo = (id: number, x: number, y: number, ww: number, dd: number, aberto: boolean, area?: [number, number, number, number]) => {
    const l = lugares[id];
    const [ax, ay, aw, ad] = area ?? [x, y + dd, ww, 1];
    lugaresMapa[id] = { id, tipo: l.tipo, x, y, w: ww, d: dd, ax, ay, aw, ad, aberto };
  };
  const ids = (t: TipoLugar) => lugares.filter((l) => l.tipo === t).map((l) => l.id);

  // praça
  {
    const x0 = qx(ci), y0 = qy(cj);
    for (let y = y0; y < y0 + QD; y++) for (let x = x0; x < x0 + QW; x++) set(x, y, T.PRACA);
    for (const [cx, cy] of [[x0 + 1, y0 + 1], [x0 + 5, y0 + 1], [x0 + 1, y0 + 4], [x0 + 5, y0 + 4]])
      for (let y = cy; y < cy + 1; y++) for (let x = cx; x < cx + 2; x++) set(x, y, T.CANTEIRO);
    lugarDo(ids("praca")[0], x0, y0, QW, QD, true, [x0 + 1, y0 + 1, QW - 2, QD - 2]);
  }
  // igreja matriz: no meio da quadra de cima, de frente para a praça
  {
    const x0 = qx(ci), y0 = qy(cj - 1);
    for (let y = y0; y < y0 + QD; y++) for (let x = x0; x < x0 + QW; x++) set(x, y, T.PRACA);
    lugarDo(ids("igreja")[0], x0 + 2, y0 + 1, 4, 4, false, [x0 + 1, y0 + 5, 6, 1]);
  }
  // prefeitura e Câmara lado a lado
  {
    const x0 = qx(ci + 1), y0 = qy(cj);
    lugarDo(ids("prefeitura")[0], x0 + 1, y0 + 1, 4, 3, false, [x0 + 1, y0 + 4, 4, 1]);
    lugarDo(ids("camara")[0], x0 + 5, y0 + 1, 3, 3, false, [x0 + 5, y0 + 4, 3, 1]);
    for (let y = y0; y < y0 + QD; y++) for (let x = x0; x < x0 + QW; x++) set(x, y, T.CALCADA);
  }
  // escola: a quadra inteira, com pátio
  {
    const x0 = qx(ci + 2), y0 = qy(cj - 2);
    for (let y = y0; y < y0 + QD; y++) for (let x = x0; x < x0 + QW; x++) set(x, y, T.CALCADA);
    lugarDo(ids("escola")[0], x0 + 1, y0 + 1, 6, 2, true, [x0 + 1, y0 + 3, 6, 2]);
  }
  // campo de futebol
  {
    const x0 = qx(NX - 2), y0 = qy(NY - 2);
    for (let y = y0; y < y0 + QD; y++) for (let x = x0; x < x0 + QW; x++) set(x, y, T.GRAMADO);
    lugarDo(ids("campo")[0], x0, y0, QW, QD, true, [x0 + 1, y0 + 1, QW - 2, QD - 2]);
  }

  // hospital e fábricas: prédio de 6 x 3 tiles, pátio na frente
  for (const [k, id] of ids("hospital").entries()) {
    if (k > 0) break;
    const x0 = qx(QUADRA_HOSPITAL[0]), y0 = qy(QUADRA_HOSPITAL[1]);
    for (let y = y0; y < y0 + QD; y++) for (let x = x0; x < x0 + QW; x++) set(x, y, T.CALCADA);
    lugarDo(id, x0 + 1, y0 + 1, 6, 3, false, [x0 + 1, y0 + 4, 6, 1]);
  }
  for (const [k, id] of ids("fabrica").entries()) {
    const q = QUADRAS_FABRICA[k];
    if (!q) break;
    const x0 = qx(q[0]), y0 = qy(q[1]);
    for (let y = y0; y < y0 + QD; y++) for (let x = x0; x < x0 + QW; x++) set(x, y, T.TERREIRO);
    lugarDo(id, x0 + 1, y0 + 1, 6, 3, false, [x0 + 1, y0 + 4, 6, 1]);
  }

  // lotes livres, do centro para fora
  type Lote = { x: number; y: number; frente: Frente; i: number; j: number; dist: number };
  const lotes: Lote[] = [];
  for (let j = 0; j < NY; j++)
    for (let i = 0; i < NX; i++) {
      if (especial.has(`${i},${j}`)) continue;
      const x0 = qx(i), y0 = qy(j);
      for (let k = 0; k < 4; k++) {
        lotes.push({ x: x0 + k * 2, y: y0, frente: "N", i, j, dist: 0 });
        lotes.push({ x: x0 + k * 2, y: y0 + 3, frente: "S", i, j, dist: 0 });
      }
    }
  for (const l of lotes) l.dist = Math.hypot(l.x + 1 - centro.x, (l.y + 1.5 - centro.y) * 1.2);
  lotes.sort((a, b) => a.dist - b.dist);
  const usado = new Set<Lote>();

  // comércio e serviços nos lotes mais perto da praça
  const comercio = lugares.filter((l) => ["mercearia", "padaria", "bar", "loja", "banco", "posto"].includes(l.tipo));
  // os lotes de frente para a praça e para a avenida primeiro
  // só lotes de frente "S": a fachada fica do lado que a câmera vê
  const frenteCentro = (l: Lote) => l.frente === "S" && perto(l.i, l.j) <= 1 && (l.j === cj - 1 || l.j === cj);
  const ordemComercio = [...lotes.filter(frenteCentro), ...lotes.filter((l) => !frenteCentro(l) && l.frente === "S")];
  for (const lc of comercio) {
    const lote = ordemComercio.find((l) => !usado.has(l))!;
    usado.add(lote);
    const yPorta = lote.frente === "N" ? lote.y - 1 : lote.y + 3;
    lugarDo(lc.id, lote.x, lote.frente === "N" ? lote.y : lote.y + 1, 2, 2, lc.tipo === "bar", [lote.x, yPorta, 2, 1]);
  }
  // igrejas evangélicas: em lotes da vila
  for (const [k, id] of ids("igreja_ev").entries()) {
    const lote = lotes.filter((l) => !usado.has(l) && l.dist > 25 && l.frente === "S")[k * 30 + 7];
    usado.add(lote);
    const yPorta = lote.frente === "N" ? lote.y - 1 : lote.y + 3;
    lugarDo(id, lote.x, lote.frente === "N" ? lote.y : lote.y + 1, 2, 2, false, [lote.x, yPorta, 2, 1]);
  }

  // ---------- casas ----------
  const urbanas = casas.filter((c) => c.bairro !== "sitio").sort((a, b) => (a.bairro === "centro" ? 0 : 1) - (b.bairro === "centro" ? 0 : 1) || a.id - b.id);
  const rurais = casas.filter((c) => c.bairro === "sitio");
  const lotesCasa: LoteCasa[] = [];
  const loteDaCasa = new Int32Array(casas.length).fill(-1);
  const livres = lotes.filter((l) => !usado.has(l));
  // espalha os vazios: alguns terrenos ficam baldios no meio da vila
  const sobra = Math.max(0, livres.length - urbanas.length);
  const baldios = new Set<Lote>();
  const candidatos = rng.shuffle(livres.filter((l) => perto(l.i, l.j) >= 3));
  for (let k = 0; k < sobra && k < candidatos.length; k++) baldios.add(candidatos[k]);
  const paraCasa = livres.filter((l) => !baldios.has(l));
  urbanas.forEach((c, k) => {
    const l = paraCasa[k];
    if (!l) return;
    loteDaCasa[c.id] = lotesCasa.length;
    lotesCasa.push({ casa: c.id, x: l.x, y: l.y, frente: l.frente, rural: false, estilo: Math.floor(rng.next() * 1000) });
  });
  for (const l of baldios) for (let y = l.y; y < l.y + 3; y++) for (let x = l.x; x < l.x + 2; x++) set(x, y, T.BALDIO);

  // ---------- zona rural: sítios e as fazendas onde se trabalha ----------
  const rocas = ids("roca");
  const ehRural = (x: number, y: number) => x < ox - 1 || y < oy - 1 || x > ox + NX * CX + 3 || y > oy + NY * CY + 3;
  const vagas: { x: number; y: number }[] = [];
  for (let y = 2; y < h - 4; y += 6)
    for (let x = 2; x < w - 10; x += 6) {
      const jx = x + Math.floor(rng.next() * 3), jy = y + Math.floor(rng.next() * 3);
      if (ehRural(jx, jy) && ehRural(jx + 3, jy + 3)) vagas.push({ x: jx, y: jy });
    }
  rng.shuffle(vagas);
  // fazendas: áreas grandes de cana ou pasto, com a sede
  rocas.forEach((id, k) => {
    const v = vagas[k];
    for (let y = v.y; y < v.y + 3; y++) for (let x = v.x; x < v.x + 3; x++) set(x, y, T.TERREIRO);
    lugarDo(id, v.x, v.y, 2, 2, true, [v.x - 3, v.y + 3, 8, 4]);
  });
  rurais.forEach((c, k) => {
    const v = vagas[rocas.length + k];
    if (!v) return;
    for (let y = v.y - 1; y < v.y + 3; y++) for (let x = v.x - 1; x < v.x + 3; x++) if (get(x, y) !== T.ESTRADA && get(x, y) !== T.TERRA) set(x, y, T.TERREIRO);
    loteDaCasa[c.id] = lotesCasa.length;
    lotesCasa.push({ casa: c.id, x: v.x, y: v.y, frente: "S", rural: true, estilo: Math.floor(rng.next() * 1000) });
  });

  // "cidade vizinha": quem trabalha fora fica no ponto de ônibus (e some de vista)
  for (const id of ids("fora")) lugarDo(id, ponto.x, ponto.y, 1, 1, false, [ponto.x, ponto.y, 1, 1]);

  // ---------- enfeites ----------
  const enfeites: [string, number, number, number][] = [];
  // árvores da praça e do pátio da igreja
  {
    const x0 = qx(ci), y0 = qy(cj);
    for (const [x, y] of [[x0 + 0.5, y0 + 0.5], [x0 + 7.3, y0 + 0.5], [x0 + 0.5, y0 + 5.3], [x0 + 7.3, y0 + 5.3], [x0 + 3.2, y0 + 0.6], [x0 + 4.8, y0 + 5.3]]) enfeites.push(["arvore", x, y, Math.floor(x * 7 + y)]);
    enfeites.push(["coreto", x0 + 4, y0 + 3, 0]);
    for (const [x, y] of [[x0 + 2, y0 + 2.2], [x0 + 6, y0 + 2.2], [x0 + 2, y0 + 3.8], [x0 + 6, y0 + 3.8]]) enfeites.push(["banco", x, y, 0]);
  }
  // postes nas esquinas
  for (let j = 0; j <= NY; j++)
    for (let i = 0; i <= NX; i++) if ((i + j) % 2 === 0) enfeites.push(["poste", ox + i * CX + 1.5, oy + j * CY + 1.5, i * 31 + j]);
  // árvores nos quintais (mangueira, pé de limão) e nos baldios
  for (const l of lotesCasa) if (!l.rural && hash(l.x, l.y) < 0.55) enfeites.push(["arvore", l.x + 0.6 + hash(l.y, l.x) * 0.8, l.frente === "N" ? l.y + 2.5 : l.y + 0.4, l.estilo]);
  for (const l of baldios) if (hash(l.x, l.y + 3) < 0.6) enfeites.push(["arbusto", l.x + 1, l.y + 1.5, l.x + l.y]);
  // mata ciliar e árvores soltas no pasto
  for (let y = 0; y < h; y += 2)
    for (let x = 0; x < w; x += 2) {
      const t = get(x, y);
      if (t === T.MATA && hash(x, y, 3) < 0.7) enfeites.push(["arvore", x + hash(x, y, 4), y + hash(x, y, 5), x * 13 + y]);
      else if (t === T.PASTO && hash(x, y, 6) < 0.025) enfeites.push(["arvore", x + 0.5, y + 0.5, x * 7 + y * 3]);
    }
  // sítios: árvores em volta
  for (const l of lotesCasa) if (l.rural) {
    enfeites.push(["arvore", l.x - 1.2, l.y + 0.3, l.estilo]);
    if (hash(l.x, l.y, 9) < 0.6) enfeites.push(["arvore", l.x + 3, l.y - 0.8, l.estilo + 1]);
  }

  const ruasH = Array.from({ length: NY + 1 }, (_, j) => oy + j * CY + 1);
  const ruasV = Array.from({ length: NX + 1 }, (_, i) => ox + i * CX + 1);
  return { w, h, tiles, lotes: lotesCasa, loteDaCasa, lugares: lugaresMapa, enfeites, ponto, centro, ruasH, ruasV };
}

function hash(a: number, b: number, c = 0) {
  const s = Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453;
  return s - Math.floor(s);
}
