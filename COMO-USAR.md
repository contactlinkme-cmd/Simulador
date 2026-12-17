# Como usar o motor para fazer uma simulação

Este repositório é um laboratório: você descreve uma população real num arquivo, o motor simula a vida dela dia
a dia e grava tudo num **replay**: um arquivo com cada pessoa, cada evento e cada mês, do começo ao fim. Ele não
vem com nenhum experimento pronto — o experimento é seu. Este guia vai do zero até um resultado que você pode
defender.

A ideia que sustenta tudo:

- **Gêmeas.** Duas cidades idênticas, com a mesma gente e a mesma sorte. Numa você muda uma coisa; na outra, nada.
  A diferença entre elas é o efeito daquela mudança, sem mais nada no meio.
- **Determinismo.** A mesma seed dá sempre o mesmo resultado. Dá para repetir, conferir e discutir.
- **Placebo.** Rode o mesmo experimento sem a mudança. A diferença tem de dar zero. Se não der, o que você
  mediu foi o acaso.
- **Nada inventado.** Cada número tem fonte real. Onde não houver dado, diga que é estimativa e teste.

## 1. Preparar

```bash
npm install
npx tsc --noEmit -p .     # tem de passar antes de qualquer coisa longa
```

Precisa de Node 20 ou mais novo. Mais nada: o motor não depende de banco, de rede nem de serviço pago.

## 2. Escolher o motor

| Motor | O que simula | Comando |
|---|---|---|
| `src/sim/` | Um grupo isolado num mapa (comida, água, abrigo, doença, filhos, roubo), passo de horas | `npm run simular` |
| `src/cidade/` | Uma cidade de hoje: rotina por ocupação, convívio, conversa e fofoca, passo de 1 hora | `npm run simular-cidade` |
| `src/governo/` | Duas cidades gêmeas por vários anos: emprego, empresas, prefeitura, saúde, eleição | `npm run simular-governo` |

Os três leem um cenário em `cenarios/` e gravam o replay em `saida/<id>/`. O formato de cada um está em
[`cenarios/LEIAME.md`](cenarios/LEIAME.md); os tipos mandam, e estão em `src/shared/`.

## 3. Escrever o cenário

O cenário é um JSON. Abra o tipo do motor que você escolheu (`Cenario`, `CenarioCidade` ou `CenarioGoverno`) e
preencha campo por campo. Dá para pedir a uma IA que gere o JSON a partir da interface — mas os **números** têm
de sair de fonte oficial, não do modelo de linguagem. Um bom pedido é: *"gere um JSON que satisfaça esta
interface; deixe cada número em branco para eu preencher com dado do IBGE"*.

Onde buscar cada coisa, no Brasil:

| O quê | Fonte |
|---|---|
| População, idades, sexo, domicílios | Censo do IBGE (SIDRA, tabelas 4709, 9514, 4712) |
| Empresas, empregos e salário médio por setor | Cempre (SIDRA 1685 e 6450) |
| Orçamento da prefeitura: receita, despesa, folha, dívida, caixa | Siconfi (DCA e RGF) |
| Saúde: equipes, cobertura, internações | CNES, SIH/SUS, Fiocruz/PROADESS |
| Desocupação e informalidade | PNAD Contínua |
| Abstenção e reeleição | TSE |
| Salário mínimo, Bolsa Família, seguro-desemprego, aposentadoria | a lei ou o decreto do ano dos dados |

Três cuidados que evitam quase todo erro:

1. **Escala.** Simular 20 mil pessoas é lento e não melhora nada. Use `escala`: cada boneco vale N moradores de
   verdade, e todo valor em dinheiro do município entra dividido por N. Mantenha a mesma escala em tudo.
2. **Um ano só.** Pegue população, empresas e orçamento do mesmo ano, e use o salário mínimo daquele ano.
   Misturar anos é o jeito mais fácil de produzir um resultado bonito e errado.
3. **Cidade fictícia, números reais.** Dê um nome inventado à cidade e diga de qual município vieram os números.
   Assim ninguém confunde a simulação com um retrato de uma prefeitura de verdade.

### O motor da prefeitura pede dois blocos

Ele não tem município embutido: sem estes dois blocos, a simulação para com erro dizendo o que falta.

**`municipio`** — quem trabalha onde:

```json
"municipio": {
  "firmas": [["industria", "Nome da fábrica", 18], ["comercio", "Nome do mercado", 10, true, 2.4]],
  "salarioSetor": { "industria": 0, "comercio": 0, "servicos": 0, "transporte": 0,
                    "alimentacao": 0, "construcao": 0, "educacao": 0, "saude": 0 },
  "servidores": [["escola", 18], ["saude", 12], ["administracao", 7], ["urbano", 5]],
  "salarioServidorSM": 0
}
```

Cada firma é `[setor, nome, empregos contando o dono, dono mora fora?, salário em salários mínimos]` — os dois
últimos são opcionais. Os salários vão em salários mínimos (Cempre: salários do ano ÷ assalariados ÷ 13,33 ÷ SM
daquele ano). Os oito setores precisam de salário.

**`parametros`** — o orçamento, em R$ milhões por ano do município inteiro (o motor divide pela escala). São
obrigatórios: `receitaLiquida`, `icmsLiquido`, `iss`, `iptu`, `vencimentosPorServidor`, `patronal`,
`auxilioAlimentacao`, `aposentadoriasRpps`, `compras`, `comprasConsumo`, `comprasServicos`, `comprasObrasLote`,
`obras`, `transferencias`, `outrasDespesas`, `servicoDivida`, `divida` e `caixa`. Todos saem do Siconfi: DCA
para receita e despesa, RGF para dívida e caixa. No mesmo bloco você pode sobrescrever qualquer outro parâmetro
do motor (o objeto `PG` em `src/governo/motor.ts`).

## 4. Rodar

```bash
npm run simular-governo -- cenarios/<seu-cenario>.json --seeds 3     # teste rápido
npm run simular-governo -- cenarios/<seu-cenario>.json               # 10 seeds
npm run simular-governo -- cenarios/<seu-cenario>.json --calibrar    # a cidade de controle, ano a ano
```

Sai em `saida/<id>/`: um `seed-NN.json` por seed (o replay completo das duas cidades: meses, eventos, trocas de
emprego, empresas, internações, óbitos, nascimentos) e um `resumo.json` com as médias, a seed representativa e a
escolhida. Os outros motores funcionam igual, com `npm run simular` e `npm run simular-cidade`.

## 5. Conferir antes de acreditar

Nesta ordem — pular um passo é como o resultado deixa de valer:

1. **Calibração.** `--calibrar` imprime a cidade de controle ano a ano: desemprego, empresas abrindo e fechando,
   internações, óbitos, nascimentos, receita e despesa. Compare cada coluna com o número real do seu município.
   Se a cidade de controle não parece com a de verdade, o experimento não vale nada.
2. **Placebo.** Faça uma cópia do cenário com a mudança desligada nas duas gêmeas e rode. A diferença tem de dar
   zero. Dando qualquer coisa diferente de zero, há sorte vazando de um lado para o outro.
3. **Sensibilidade.** Para cada número que você estimou:
   `npm run simular-governo -- cenarios/<seu>.json --sem-salvar --param chave=valor`. Rode com um valor alto e um
   baixo. Se o resultado troca de sinal, aquele chute está decidindo o experimento: ou acha o dado real, ou conte
   a dúvida junto com o resultado.
4. **Dez seeds, não uma.** Olhe a média das dez e o espalhamento, não a corrida mais bonita. A seed escolhida
   serve para contar a história; o resultado é a média.

## 6. O que fazer com o replay

O `seed-NN.json` é o experimento inteiro, em JSON: as pessoas (idade, ocupação, casa, renda), os eventos com o
dia em que aconteceram, os meses de cada cidade e o resultado final. Daí em diante é com você — uma planilha,
um gráfico, um texto, um vídeo. Duas ferramentas de análise já vêm prontas:

```bash
npx tsx ferramentas/governo/diagnostico.ts cenarios/<seu-cenario>.json 4   # as duas gêmeas ano a ano, numa seed
npx tsx ferramentas/governo/fatos.ts saida/<id>/seed-04.json               # personagens e eventos importantes
```

Uma IA ajuda bem nesta parte: entregue o `resumo.json` (que é pequeno) e peça a comparação entre as gêmeas, ou
peça um roteiro de análise. Só não deixe que ela invente número: tudo que for afirmado tem de estar no replay.

## 7. As regras que valem a pena manter

- Todo número que você afirmar tem de existir no replay. Se não foi simulado, não é resultado.
- Trave as regras do experimento antes de rodar. Mudar o modelo depois de ver o resultado é escolher o resultado.
- Publique as fontes e o que você estimou. É o que separa uma simulação de uma história com números.
- Mudar qualquer regra do motor muda todas as seeds. Depois disso, refaça a análise inteira.
