// Culturas agrícolas com tempos reais (aproximados) de plantio até a colheita.
// Fontes de referência, para publicar junto com o resultado: tabelas de ciclo de cultivo da Embrapa
// e guias de horticultura (rabanete 25–35 dias, feijão 60–90 dias, milho 90–120 dias).

export type Cultura = "rabanete" | "feijao" | "milho";

export const ORDEM_CULTURAS: Cultura[] = ["rabanete", "feijao", "milho"];

export const CULTURAS: Record<Cultura, { nome: string; dias: number; rende: number; devolveSementes: number }> = {
  // rende = porções de comida por canteiro; devolveSementes = sementes guardadas da colheita
  rabanete: { nome: "rabanete", dias: 28, rende: 3, devolveSementes: 0 },
  feijao: { nome: "feijão", dias: 75, rende: 8, devolveSementes: 2 },
  milho: { nome: "milho", dias: 100, rende: 12, devolveSementes: 2 },
};

/** Conteúdo de um saco de sementes salvo do naufrágio. */
export const SACO_DE_SEMENTES: Record<Cultura, number> = { rabanete: 3, feijao: 3, milho: 2 };
