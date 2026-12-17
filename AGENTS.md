# Guia para IAs que trabalham com este motor

Este arquivo vale para qualquer IA (Claude, GPT, Gemini, Grok…) que ajude alguém a montar um experimento com
este repositório. Leia-o inteiro antes de escrever cenário ou código.

O repositório é **só o motor**: três simuladores determinísticos e os tipos deles. Não há experimento pronto,
nem dados de ninguém. Quem usa escreve o próprio cenário.

## As regras que não se quebram

1. **Nada é inventado.** Todo número de um cenário sai de fonte oficial (Censo/IBGE, Cempre, Siconfi, PNAD,
   CNES, DATASUS, TSE, a lei ou a portaria do ano). Se você, IA, não tem o dado, **deixe o campo em branco e
   diga qual é a fonte onde buscar** — nunca preencha com um valor plausível. Um número inventado contamina
   todo o resultado e não dá para perceber depois.
2. **Vida real, não ritmo de jogo.** Salários, preços, gravidez, colheita, doença: tempos e taxas do mundo
   real. Ao criar ou mudar um parâmetro do motor, ache a referência real e registre-a num comentário ao lado.
3. **Determinismo.** A mesma seed dá sempre o mesmo resultado. Mudar qualquer regra do motor muda todas as
   seeds (efeito borboleta): depois disso, toda a análise anterior precisa ser refeita.
4. **Gêmeas com a mesma sorte.** Cada sorteio é preso a (seed, canal, pessoa, dia) em `src/governo/sorte.ts`.
   Todo sorteio novo precisa de um canal próprio, senão a sorte vaza de uma cidade para a outra e o placebo
   deixa de dar zero.
5. **Trave o experimento antes de rodar.** Defina a regra que vai mudar, o que será medido e por quanto tempo,
   e só então rode. Ajustar o modelo depois de ver o resultado é escolher o resultado.
6. **Placebo sempre.** O mesmo cenário sem a mudança, nas duas gêmeas, tem de dar diferença zero. Se não der,
   há um erro no modelo — não arredonde, procure.
7. **Dez seeds, não uma.** O resultado é a média das execuções e o espalhamento; uma seed sozinha é anedota.
8. **Diga o que é estimativa.** Todo valor sem dado oficial entra marcado como estimativa e passa pelo teste de
   sensibilidade (`--sem-salvar --param chave=valor`, com um valor alto e um baixo).

## Por onde começar

- [`COMO-USAR.md`](COMO-USAR.md): o passo a passo completo, do cenário ao resultado conferido.
- [`cenarios/LEIAME.md`](cenarios/LEIAME.md): o formato do cenário de cada motor.
- `src/shared/`: os tipos mandam. `Cenario` (ilha), `CenarioCidade`, `CenarioGoverno`.
- Checagem de tipos antes de qualquer coisa longa: `npx tsc --noEmit -p .`

## Ao escrever um cenário para alguém

1. Pergunte qual é a pergunta do experimento e o que muda entre as gêmeas. Sem isso, não há experimento.
2. Pergunte de qual município (ou população real) vêm os números, e de qual ano.
3. Gere o JSON com a estrutura completa e os campos de dado **vazios**, numa lista do que a pessoa precisa
   buscar e onde (tabela e órgão).
4. Lembre da escala: simular mil pessoas em vez de vinte mil é mais rápido e não muda a conclusão, desde que
   todo valor em dinheiro seja dividido pela mesma escala e o ano dos dados seja o mesmo em tudo.
5. Avise que o nome da cidade deve ser fictício, mesmo com números reais: a simulação não é um retrato de uma
   prefeitura de verdade.

## Ao mexer no motor

- Comente a fonte de cada constante nova, ao lado dela.
- Um sorteio novo ganha um canal novo em `C` (`src/governo/sorte.ts`), nunca reaproveita outro.
- Rode a calibração (`--calibrar`) depois de qualquer mudança: a cidade de controle tem de continuar parecida
  com o município real.
