// Tipos do motor da cidade (src/cidade/): cenário, pessoas, casas, lugares, eventos e resultado.

/** sim: obrigado a dizer sim; controle: o "gêmeo" que vive normal; cidade: o resto. */
export type GrupoExp = "sim" | "controle" | "cidade";

export type Ocupacao =
  | "crianca"
  | "estudante"
  | "aposentado"
  | "prefeitura" // servidor (inclui escola e posto)
  | "comercio" // empregado do comércio
  | "comerciante" // dono de comércio
  | "roca" // trabalho rural
  | "fora" // trabalha em cidade vizinha
  | "bico" // trabalho informal, por dia
  | "lar"
  | "desempregado"
  | "prefeito";

export type TipoLugar =
  | "prefeitura"
  | "camara"
  | "escola"
  | "posto"
  | "mercearia"
  | "padaria"
  | "bar"
  | "loja"
  | "igreja"
  | "igreja_ev"
  | "praca"
  | "campo"
  | "roca"
  | "banco"
  | "fora"
  // só existem quando o replay vem do motor da prefeitura, adaptado para o formato da cidade
  | "fabrica"
  | "hospital";

export interface LugarCidade {
  id: number;
  tipo: TipoLugar;
  nome: string;
  /** dono (comércio) */
  dono?: number;
}

export interface CasaCidade {
  id: number;
  rua: number;
  bairro: "centro" | "vila" | "sitio";
  aluguel: boolean;
  moradores: number[];
}

export interface TracosCidade {
  generosidade: number;
  /** pedir mais quando sabe que vai ouvir sim */
  oportunismo: number;
  /** pagar o que deve, cumprir o combinado */
  honestidade: number;
  /** passar adiante o que sabe */
  fofoca: number;
  sociabilidade: number;
  /** perguntar direto "você é obrigado?" */
  curiosidade: number;
}

export interface PessoaCidade {
  id: number;
  nome: string;
  sobrenome: string;
  idade: number;
  sexo: "F" | "M";
  casa: number;
  ocupacao: Ocupacao;
  /** lugar de trabalho (id em lugares) */
  trabalho: number | null;
  /** vereador além da ocupação */
  vereador?: boolean;
  /** concursado: difícil de demitir */
  estavel?: boolean;
  grupo: GrupoExp;
  /** o par do experimento: SIM -> controle e controle -> SIM */
  gemeo: number | null;
  /** chave do personagem principal (antonio, cida, ...) */
  papel?: string;
  /** frase curta que apresenta a pessoa */
  descricao?: string;
  tracos: TracosCidade;
  /** renda mensal em R$ (salário, aposentadoria, lucro) */
  renda: number;
  veiculo: "carro" | "moto" | "caminhonete" | null;
  religiao: "catolica" | "evangelica" | "nenhuma";
}

export type TipoPedido =
  | "favor" // carona, ajuda rápida
  | "ajuda" // mudança, reforma, cuidar de criança
  | "emprestimo" // dinheiro emprestado (pequeno)
  | "emprestimo_grande"
  | "fiado"
  | "objeto" // emprestar carro, moto, ferramenta
  | "trabalho_gratis"
  | "oferta_trabalho" // trabalho pago (baixo)
  | "doacao"
  | "fiador"
  | "emprestimo_no_nome"
  | "namoro"
  | "casamento"
  | "plantao" // hora extra no trabalho
  | "voto" // vereador: votar um projeto de um jeito
  | "emprego_prefeitura" // pedir ao vereador uma vaga
  | "filiacao"
  | "candidatura"
  | "pergunta" // "você é obrigado a dizer sim?"
  | "ilegal";

/** ordem fixa dos tipos de pedido (o log do replay guarda o índice) */
export const TIPOS_PEDIDO: TipoPedido[] = ["favor", "ajuda", "emprestimo", "emprestimo_grande", "fiado", "objeto", "trabalho_gratis", "oferta_trabalho", "doacao", "fiador", "emprestimo_no_nome", "namoro", "casamento", "plantao", "voto", "emprego_prefeitura", "filiacao", "candidatura", "pergunta", "ilegal"];

export type TipoEventoCidade =
  | "inicio"
  | "primeira_suspeita"
  | "primeira_confirmacao"
  | "confirmacao"
  | "marco_sabem"
  | "sim_descobre_sim"
  | "pedido_grande"
  | "calote"
  | "fiador_paga"
  | "promessa_quebrada"
  | "namoro"
  | "casamento"
  | "faltas"
  | "demissao"
  | "emprego"
  | "burnout"
  | "escondido"
  | "votacao"
  | "filiacao"
  | "candidatura"
  | "explorador_malvisto"
  | "mercearia_vermelho"
  | "ilegal_recusado"
  | "fim";

export interface EventoCidade {
  id: string;
  tick: number;
  tipo: TipoEventoCidade;
  agentes: number[];
  importancia: number;
  dados?: Record<string, number | string>;
}

/** Médias de um grupo num dia. */
export interface Medidas {
  /** dinheiro - dívidas, em R$ */
  patrimonio: number;
  divida: number;
  estresse: number;
  amigos: number;
  /** horas dadas em favores desde o início */
  horas: number;
  /** R$ que saíram em empréstimos, doações e fiado e não voltaram */
  perdido: number;
  /** quantas pessoas da cidade gostam dela (afinidade >= 0,5) */
  querido: number;
}

export interface EstatDiaCidade {
  dia: number;
  /** pessoas que suspeitam de pelo menos um SIM */
  suspeitam: number;
  /** pessoas que têm certeza sobre pelo menos um SIM */
  sabem: number;
  /** SIM sobre quem alguém já tem certeza */
  simExpostos: number;
  pedidosSim: number;
  pedidosControle: number;
  sim: Medidas;
  controle: Medidas;
}

export interface ResultadoCidade {
  seed: number;
  sim: Medidas;
  controle: Medidas;
  diaPrimeiraSuspeita: number | null;
  diaPrimeiraConfirmacao: number | null;
  suspeitamNoFim: number;
  sabemNoFim: number;
  simExpostos: number;
  simSeDescobriram: number;
  namorosSim: number;
  casamentosSim: number;
  burnoutsSim: number;
  burnoutsControle: number;
  pedidosPorSim: number;
  pedidosPorControle: number;
}

/** Série diária de um personagem principal, para acompanhar a vida dele dia a dia. */
export interface SeriePersonagem {
  id: number;
  dinheiro: number[];
  divida: number[];
  estresse: number[];
  /** quantas pessoas suspeitam ou sabem dele */
  suspeitam: number[];
  pedidos: number[];
  /** dinheiro que não volta (calotes, doações, fiança paga), acumulado */
  perdido: number[];
  /** horas gastas em favores e trabalho de graça, acumuladas */
  horas: number[];
}

export interface CenarioCidade {
  id: string;
  experimento: number;
  titulo: string;
  subtitulo: string;
  cidade: string;
  modelo: string;
  populacao: number;
  dias: number;
  simulacoes: number;
  grupoSim: number;
  salarioMinimo: number;
  /** pessoas por faixa de 5 anos (0-4, 5-9, ..., 95+) no município-modelo */
  faixasIdade: number[];
  mulheres: number;
  moradoresPorCasa: number;
  /** quantas pessoas de 18 a 59 em cada ocupação (o resto vira bico) */
  ocupacoes: Partial<Record<Ocupacao, number>>;
  /** ajustes nos parâmetros do modelo (PC em src/cidade/motor.ts) */
  parametros?: Record<string, number>;
  /** dias a somar para a rotina achar o dia da semana certo (a rotina conta o dia 1 como segunda-feira) */
  deslocSemana?: number;
  /** quem tem carro ou moto dirige nas viagens longas e o deixa estacionado na rua (só muda o desenho) */
  veiculos?: boolean;
  /** o tipo de cidade, para quem for desenhá-la: "interior" (padrão), "litoral", "serra", "media" */
  estilo?: string;
}

export interface ReplayCidade {
  versao: 1;
  cenario: CenarioCidade;
  seed: number;
  ticksPorDia: number;
  totalTicks: number;
  pessoas: PessoaCidade[];
  casas: CasaCidade[];
  lugares: LugarCidade[];
  eventos: EventoCidade[];
  dias: EstatDiaCidade[];
  personagens: SeriePersonagem[];
  /** cada SIM no fim do ano: quantos desconfiam e quantos têm certeza, quantos pedidos recebeu */
  famaSim: { id: number; suspeitam: number; sabem: number; pedidos: number }[];
  resultado: ResultadoCidade;
  /** agenda de cada pessoa em cada dia (rotina.ts), Uint16 [dia-1][pessoa] em base64 */
  agenda: string;
  /** pedidos feitos a um SIM ou a um personagem: [tick, de, para, tipo (TIPOS_PEDIDO), sim 0/1] em sequência */
  pedidosLog: number[];
  /** quem mudou de emprego durante o ano: [tick, pessoa, ocupação nova, trabalho novo]; `pessoas` guarda o emprego do começo */
  trocas?: [number, number, Ocupacao, number | null][];
  /** internações do replay. Nesses dias a pessoa fica no hospital (lugar), não em casa: [dia inicial, dia final (exclusivo), pessoa], dias a partir de 0 */
  internacoes?: { hospital: number; periodos: [number, number, number][] };
}
