// Nomes por geração (cidade do interior paulista). Ano de referência: 2026.

const GERACOES: { ate: number; F: string[]; M: string[] }[] = [
  {
    ate: 1965,
    F: ["Maria", "Aparecida", "Terezinha", "Conceição", "Rosa", "Neusa", "Cleusa", "Irene", "Dirce", "Benedita", "Zilda", "Odete", "Nair", "Iracema", "Laura", "Diva", "Alzira", "Cida", "Ivone", "Jandira"],
    M: ["José", "Sebastião", "Benedito", "Joaquim", "Geraldo", "Luiz", "Francisco", "Vicente", "Pedro", "Osvaldo", "Valdemar", "Antenor", "Orlando", "Ademir", "Aparecido", "Nelson", "Waldir", "Dorival", "Tião", "Milton"],
  },
  {
    ate: 1995,
    F: ["Adriana", "Cristiane", "Simone", "Fernanda", "Juliana", "Sandra", "Rosângela", "Valéria", "Eliane", "Andréa", "Luciana", "Patrícia", "Márcia", "Renata", "Daniela", "Cláudia", "Silvana", "Kelly", "Elaine", "Priscila"],
    M: ["Carlos", "Marcos", "Sérgio", "Márcio", "Fábio", "Rodrigo", "Alexandre", "Anderson", "Edson", "Wellington", "Cláudio", "Rogério", "Leandro", "Ricardo", "Adriano", "Luciano", "Reginaldo", "Marcelo", "Emerson", "Wagner"],
  },
  {
    ate: 2010,
    F: ["Bruna", "Amanda", "Larissa", "Beatriz", "Letícia", "Camila", "Isabela", "Vitória", "Gabriela", "Jéssica", "Natália", "Mariana", "Ana Clara", "Thaís", "Carolina", "Bianca", "Giovana", "Yasmin", "Rafaela", "Lívia"],
    M: ["Gabriel", "Matheus", "Guilherme", "Felipe", "Gustavo", "Vinícius", "Rafael", "Leonardo", "Thiago", "Pedro Henrique", "João Vitor", "Kauã", "Diego", "Caio", "Eduardo", "Murilo", "Igor", "Henrique", "Samuel", "Danilo"],
  },
  {
    ate: 9999,
    F: ["Helena", "Alice", "Laura", "Valentina", "Sophia", "Manuela", "Lorena", "Cecília", "Maria Eduarda", "Heloísa", "Isadora", "Lara", "Antonella", "Maitê", "Esther", "Lívia", "Júlia", "Melissa", "Aurora", "Clara"],
    M: ["Enzo", "Miguel", "Arthur", "Heitor", "Davi", "Theo", "Bernardo", "Gael", "Ravi", "Noah", "Lorenzo", "Benício", "Samuel", "Joaquim", "Bento", "Anthony", "Lucca", "Isaac", "Pietro", "Benjamin"],
  },
];

export const SOBRENOMES = [
  "Silva", "Santos", "Oliveira", "Souza", "Pereira", "Lima", "Ferreira", "Costa", "Rodrigues", "Almeida",
  "Nascimento", "Carvalho", "Gomes", "Ribeiro", "Martins", "Barbosa", "Rocha", "Moreira", "Mendes", "Freitas",
  "Cardoso", "Teixeira", "Batista", "Moraes", "Garcia", "Lopes", "Dias", "Ramos", "Nunes", "Vieira",
  "Castro", "Andrade", "Machado", "Prado", "Tavares", "Fonseca", "Campos", "Bueno", "Domingues", "Marques",
  "Correia", "Peixoto", "Rezende", "Galvão", "Furlan", "Bortolotto", "Zanetti", "Tonin", "Sakamoto", "Nakamura",
];

export const ANO = 2026;

export function nomesDaGeracao(idade: number, sexo: "F" | "M"): string[] {
  const nasc = ANO - idade;
  return (GERACOES.find((g) => nasc <= g.ate) ?? GERACOES[GERACOES.length - 1])[sexo];
}
