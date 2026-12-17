// Onde cada pessoa está a cada hora. Função pura, usada pelo motor (encontros) e por quem desenhar a cidade
// (quem anda por onde), para que os dois vejam exatamente a mesma cidade.
//
// O sorteio do dia (aonde vai à noite, aonde vai de manhã, se tem bico, se está afastado) fica
// guardado no replay como um código de 16 bits por pessoa por dia: a "agenda".

import { LugarCidade, PessoaCidade } from "../shared/cidade";

export const CASA = -1;

export interface LugaresRotina {
  praca: number;
  igreja: number;
  campo: number;
  camara: number;
  escola: number;
  fora: number;
  rocas: number[];
}

export function lugaresDaRotina(lugares: LugarCidade[]): LugaresRotina {
  const L = (tipo: string) => lugares.filter((l) => l.tipo === tipo).map((l) => l.id);
  return { praca: L("praca")[0], igreja: L("igreja")[0], campo: L("campo")[0], camara: L("camara")[0], escola: L("escola")[0], fora: L("fora")[0], rocas: L("roca") };
}

/** agenda do dia: lazer e recado são lugares (ou CASA); 6 + 6 bits, bico e afastado 1 bit cada */
export function codificarAgenda(lazer: number, recado: number, bico: boolean, afastado: boolean): number {
  return (lazer + 1) | ((recado + 1) << 6) | (bico ? 1 << 12 : 0) | (afastado ? 1 << 13 : 0);
}

export function decodificarAgenda(a: number) {
  return { lazer: (a & 63) - 1, recado: ((a >> 6) & 63) - 1, bico: (a & (1 << 12)) !== 0, afastado: (a & (1 << 13)) !== 0 };
}

type Quem = Pick<PessoaCidade, "id" | "idade" | "sexo" | "religiao" | "ocupacao" | "trabalho" | "vereador">;

export function ondeEsta(p: Quem, dia: number, hora: number, agenda: number, L: LugaresRotina): number {
  const i = p.id;
  const { lazer, recado, bico, afastado } = decodificarAgenda(agenda);
  if (hora < 6 || hora >= 23 || afastado || p.idade < 6) return CASA;
  const dow = (dia - 1) % 7;
  const util = dow < 5;
  // domingo: missa, futebol, culto à noite
  if (dow === 6) {
    if (p.religiao === "catolica" && hora >= 8 && hora < 10 && (i * 7 + dia) % 10 < 5) return L.igreja;
    if (p.sexo === "M" && p.idade >= 15 && p.idade <= 45 && hora >= 15 && hora < 17 && (i + dia) % 3 === 0) return L.campo;
    if (hora >= 18) return lazer;
    if (hora >= 10 && hora < 13 && (i + dia) % 4 === 0) return L.praca;
    return CASA;
  }
  // Câmara: sessão em segundas alternadas, 19h às 21h
  if (dow === 0 && Math.floor((dia - 1) / 7) % 2 === 0 && hora >= 19 && hora < 21 && (p.vereador || p.ocupacao === "prefeito" || i % 120 === 0)) return L.camara;
  switch (p.ocupacao) {
    case "estudante":
      if (util && hora >= 7 && hora < 12) return L.escola;
      break;
    case "prefeitura":
    case "prefeito":
    case "comercio":
    case "comerciante":
      if ((util || (dow === 5 && (p.ocupacao === "comercio" || p.ocupacao === "comerciante") && hora < 12)) && ((hora >= 8 && hora < 11) || (hora >= 13 && hora < 17))) return p.trabalho ?? CASA;
      break;
    case "roca":
      if (dow < 6 && hora >= 6 && hora < 15) return p.trabalho ?? L.rocas[0];
      break;
    case "fora":
      if (util && hora >= 6 && hora < 18) return L.fora;
      break;
    case "bico":
      if (bico && hora >= 7 && hora < 16) return L.rocas[i % L.rocas.length];
      break;
    default:
      break;
  }
  if (hora >= 8 && hora < 11 && recado !== CASA) return recado;
  if (hora >= 18 && hora < 22) return lazer;
  return CASA;
}
