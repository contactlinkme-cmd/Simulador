# cenarios/ — o experimento que você quer rodar

Esta pasta fica **vazia de propósito** no repositório público. O cenário é o conteúdo: é ele que diz qual
cidade, quanta gente, quantos anos, qual regra muda entre as gêmeas e qual é a seed. Os cenários dos
episódios do canal não estão aqui; escreva o seu.

Um cenário é um JSON só. Cada motor lê um formato (os tipos mandam, e estão no código):

| Motor | Comando | Tipo | Onde |
|---|---|---|---|
| Ilha (náufragos) | `npm run simular -- cenarios/<seu>.json` | `Cenario` | `src/shared/tipos.ts` |
| Cidade (rotina e convívio) | `npm run simular-cidade -- cenarios/<seu>.json` | `CenarioCidade` | `src/shared/cidade.ts` |
| Prefeitura (cidades gêmeas) | `npm run simular-governo -- cenarios/<seu>.json` | `CenarioGoverno` | `src/shared/governo.ts` |

## O mínimo de cada formato

**Ilha** (`Cenario`): `id`, `experimento`, `titulo`, `subtitulo`, `populacao`, `dias` (365 = 1 ano),
`simulacoes` (quantas seeds), `mapa` (`tamanho`, `raio`, `seed`), `regras` (`rouboPermitido`, `nascimentos`),
`itens` (quantas pessoas começam com cada item) e `eventosProgramados`.

**Cidade** (`CenarioCidade`): `id`, `titulo`, `subtitulo`, `cidade`, `modelo` (o município real em que você se
baseou), `populacao`, `dias`, `simulacoes`, `grupoSim` (quantas pessoas recebem a regra que você está testando),
`salarioMinimo`, `faixasIdade` (pessoas por faixa de 5 anos: 0-4, 5-9, …, 95+), `mulheres`,
`moradoresPorCasa`, `ocupacoes` (quantas pessoas de 18 a 59 em cada ocupação) e, opcionais, `parametros`
(ajustes no `PC` de `src/cidade/motor.ts`), `deslocSemana`, `veiculos` e `estilo`.

**Prefeitura** (`CenarioGoverno`): o mesmo começo da cidade, mais `escala` (quantos moradores cada boneco
representa), `anos`, `anoPosse`, `governoA` e `governoB` (quem governa cada gêmea), `governos` (todas as
gêmeas, uma por governo) e `municipio` (`firmas`, `servidores`, `salarioServidorSM`, `personagens`…), além de
`parametros` para mexer no `P` de `src/governo/motor.ts`.

## Como escrever o seu (inclusive com ajuda de uma IA)

O passo a passo completo, com as fontes de cada número e os testes que validam o resultado, está em
[`../COMO-USAR.md`](../COMO-USAR.md). Em resumo:

1. Abra o tipo do motor que você escolheu e peça à IA um JSON que satisfaça aquela interface.
2. **Cada número precisa de uma fonte real.** População e faixas de idade: Censo do IBGE. Empregos por setor:
   RAIS/CAGED. Orçamento da prefeitura: Siconfi. Saúde: CNES e DATASUS. Salário mínimo: o do ano dos dados.
   Anote a fonte de cada valor; é isso que separa uma simulação de um chute bonito.
3. Rode com poucas seeds primeiro (`--seeds 3`) e confira se a cidade "comum" bate com a realidade antes de
   testar a sua regra.
4. Rode também um **placebo**: o mesmo cenário sem a regra que você quer testar, nas duas gêmeas. A diferença
   tem de dar perto de zero. Se não der, o que você mediu foi o acaso.
5. A simulação é determinística: a mesma seed dá sempre o mesmo resultado. Guarde a seed junto com o cenário.

As regras de método (tempo e taxa da vida real, nada inventado, placebo, determinismo) estão no
[`../COMO-USAR.md`](../COMO-USAR.md) e no [`../AGENTS.md`](../AGENTS.md).
