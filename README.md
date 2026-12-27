# rpg-front-engine

Transforma uma pasta de arquivos de texto em duas coisas: uma **wiki para o mestre**, com todos os segredos, e um **guia para os jogadores**, sem nenhum. Você escreve textos simples; o programa monta as páginas, o menu, a busca, as fichas e o mapa das missões.

O repositório já vem com uma amostra pequena de *A Maldição de Strahd* (D&D 5e, regras de 2014), feita para ser completada e mudada pela sua mesa.

> **Mantenha tudo isto privado.** A pasta `mestre/` tem os segredos da campanha. Aos jogadores, mande só o que está em `dist/jogadores`.

**Nesta página**

1. [O que é](#o-que-é)
2. [Abrir a wiki pela primeira vez](#abrir-a-wiki-pela-primeira-vez)
3. [Mudar uma página](#mudar-uma-página)
4. [Preencher as lacunas da amostra](#preencher-as-lacunas-da-amostra)
5. [Pôr imagens](#pôr-imagens)
6. [Criar coisas novas](#criar-coisas-novas): [personagem](#personagem), [lugar](#lugar), [missão](#missão), [povo ou facção](#povo-ou-facção), [artefato](#artefato), [categoria](#categoria), [ato](#ato), [grupo do menu](#grupo-do-menu)
7. [Fichas de D&D 5e](#fichas-de-dd-5e)
8. [Ligar uma página a outra](#ligar-uma-página-a-outra)
9. [O guia dos jogadores e os segredos](#o-guia-dos-jogadores-e-os-segredos)
10. [Erros comuns](#erros-comuns)
11. [Pedidos prontos para um agente](#pedidos-prontos-para-um-agente)
12. [Detalhes técnicos](#detalhes-técnicos)
13. [Avisos](#avisos)

## O que é

Cada página da wiki é um arquivo de texto. Você muda o arquivo, salva, e a página muda.

| Pasta | O que tem | Você mexe? |
| --- | --- | --- |
| `mestre/` | As páginas da wiki, em pastas: `pessoas`, `lugares`, `missoes`, `sociedades`, `artefatos` | Sim |
| `mestre/producao/` | A configuração da campanha e a página [Na minha mesa](mestre/producao/na-minha-mesa.md) | Sim |
| `jogadores/` | O guia dos jogadores e a lista de imagens que eles podem ver | Sim |
| `originais/retratos/` | Onde você põe as imagens. A pasta não vem pronta: crie quando precisar | Sim |
| `retratos/` | As imagens já reduzidas pelo programa | Só para apagar uma e trocar |
| `dist/` e `INDICE.md` | O resultado, feito pelo programa | Não |
| `src/` e `exemplo/` | O programa e a campanha de teste dele | Não |

Você não precisa saber programar nem usar inteligência artificial. Se usar um agente, como o Claude Code, há [pedidos prontos](#pedidos-prontos-para-um-agente) no fim.

## Abrir a wiki pela primeira vez

**1. Instale o Node.js.** Baixe em [nodejs.org](https://nodejs.org) a versão marcada como LTS e instale com as opções que já vêm escolhidas. Precisa ser a 22.18 ou mais nova.

**2. Tenha a pasta no computador.** Na página do repositório no GitHub, clique em **Code** e depois em **Download ZIP**, e extraia o arquivo. Quem usa Git pode clonar.

**3. Abra o terminal dentro da pasta.** É a pasta que tem este `README.md`.

- **Windows:** abra a pasta no Explorador de Arquivos, clique com o botão direito em um espaço vazio e escolha **Abrir no Terminal**.
- **Mac:** abra o aplicativo Terminal, escreva `cd` e um espaço, arraste a pasta para a janela e aperte Enter.
- **VS Code, em qualquer sistema:** menu **Arquivo > Abrir Pasta** e depois **Terminal > Novo Terminal**.

**4. Só na primeira vez, instale as partes do programa:**

```
npm install
```

**5. Abra a wiki:**

```
npm run mestre
```

O terminal mostra um endereço, como `http://localhost:8001`. Abra-o no navegador. Só o seu computador consegue abrir.

**6. Deixe o terminal aberto enquanto escreve.** Ao salvar um arquivo, o terminal avisa que atualizou; recarregue a página no navegador. Para parar, aperte **Ctrl+C** no terminal. Da próxima vez, basta repetir o passo 5.

Para ver o que os jogadores vão ver, use `npm run jogador`, em outro terminal se quiser os dois ao mesmo tempo.

## Mudar uma página

Use um editor de texto simples. O [VS Code](https://code.visualstudio.com) é gratuito e mostra a pasta inteira ao lado; o Bloco de Notas também serve. O Word não serve.

Abra `mestre/pessoas/ismark-kolyanovich.md`. Todo arquivo de página tem duas partes:

```markdown
---
titulo: Nome que aparece na página
tipo: pessoa
resumo: Uma frase, que também aparece ao passar o mouse sobre um link.
---

O texto da página vem aqui.
```

- **O topo**, entre as duas linhas `---`, são os dados. Cada linha é `campo: valor`, com um espaço depois dos dois-pontos.
- **O resto** é o texto. Mude uma frase, salve e recarregue a página.

O texto aceita algumas marcas:

| Escreva | Para ter |
| --- | --- |
| `## Um título` | Um título de seção |
| `**negrito**` e `*itálico*` | **negrito** e *itálico* |
| `- item` | Uma lista |
| `- **Quer:** vingança.` | Uma lista de termos, com o nome em destaque |
| `- **Quer (proposta):** vingança.` | O mesmo, com o selo de proposta. `(decidido)` também vale |
| `[[vallaki]]` | Um link para a página de Vallaki |

*Proposta* é uma ideia que ainda pode mudar. *Decidido* é o que já vale na mesa.

## Preencher as lacunas da amostra

A amostra veio incompleta de propósito: os números e os textos do livro não podem ser copiados aqui. Preencha na ordem que quiser. Nada disto impede a wiki de funcionar.

| Lacuna | Onde | Como preencher |
| --- | --- | --- |
| Quem são os jogadores, os limites, a leitura das cartas e o que já aconteceu | `mestre/producao/na-minha-mesa.md` | Troque cada "a preencher". Comece por aqui, antes da primeira sessão |
| Retratos de Strahd, Ireena, Ismark e Madame Eva | As páginas em `mestre/pessoas/` | [Pôr imagens](#pôr-imagens): o prompt de cada um já está pronto |
| Imagem da Espada Solar | `mestre/artefatos/espada-solar.md` | Igual a um retrato: o prompt já está pronto |
| Cena da missão Levar Ireena a Vallaki | `mestre/missoes/levar-ireena-a-vallaki.md` | [Imagem de uma cena](#imagem-de-um-lugar-ou-de-uma-missão): o prompt já está pronto |
| Cenas de Vallaki e da igreja, que não têm imagem nem prompt | As páginas em `mestre/lugares/` | [Imagem de uma cena](#imagem-de-um-lugar-ou-de-uma-missão), com um prompt seu ou uma imagem pronta |
| Desenhos simples do castelo e da vila | `mestre/lugares/` | Já funcionam. Se quiser, troque por uma imagem com o mesmo nome |
| Strahd: atributos, salvaguardas, perícias, resistências, magias, ações, ações lendárias e de covil | `mestre/pessoas/strahd-von-zarovich.ficha.yml` | [Fichas de D&D 5e](#fichas-de-dd-5e), com o livro aberto |
| Ireena e Madame Eva: todos os números de combate | Os arquivos `.ficha.yml` delas | O mesmo |
| Ismark: as ações. Os outros números são os do veterano | `ismark-kolyanovich.ficha.yml` | O mesmo |
| Missão: nível recomendado e quantos lobos | `levar-ireena-a-vallaki.ficha.yml` | O mesmo |
| Quatro missões que só aparecem no grafo | `mestre/producao/grafo.yml` | [Crie a página](#missão) quando chegar a hora |
| O resto do vale | | [Crie as páginas](#criar-coisas-novas), uma região por vez |

A amostra foi escrita de memória. Cada ficha mostra uma linha **A conferir**: confira no livro e, quando estiver certo, apague a linha `conferir` do arquivo e troque `situacao: proposta` por `situacao: decidido`.

## Pôr imagens

O programa aceita **`.png`, `.jpg` e `.webp`** e reduz a imagem sozinho. Qualquer tamanho serve; em pé (três por quatro), com pelo menos 900 pixels de largura, fica melhor para retratos, e deitada, com pelo menos 1500, para cenas.

### Fazer um retrato com o prompt

Um prompt é o texto que descreve a imagem para um programa que gera imagens.

1. Na wiki, abra a página de Ireena Kolyana. No fim dela, abra **Prompt da imagem**.
2. Clique em **Copiar com as regras de estilo**.
3. Cole no programa de imagens que você usa e gere até gostar.
4. Baixe a imagem e siga os passos de uma imagem pronta, logo abaixo.

O outro botão, **Copiar para o projeto do GPT**, é para quem guardou as regras de `mestre/producao/estilo.yml` nas instruções de um projeto do ChatGPT. Para mudar o estilo de todas as imagens, mude esse arquivo.

### Usar uma imagem pronta

1. Crie a pasta `originais` e, dentro dela, a pasta `retratos`.
2. Salve a imagem ali com o nome do arquivo da página. Para `ireena-kolyana.md`, o nome é `ireena-kolyana.png` (ou `.jpg`, ou `.webp`).
3. No topo de `mestre/pessoas/ireena-kolyana.md`, acrescente uma linha, sem o `.png`:

```yaml
retrato: ireena-kolyana
```

Salve e recarregue. O retrato aparece na página, nos cartões e no grafo. Para pessoas e artefatos é sempre assim.

**Trocar uma imagem:** ponha a nova em `originais/retratos`, apague a reduzida em `retratos` (no exemplo, `retratos/ireena-kolyana.webp`) e salve qualquer página.

### Imagem de um lugar ou de uma missão

É igual, com duas diferenças: a pasta é `originais/retratos/cenas`, e o campo é `cena`. Para Vallaki, salve `originais/retratos/cenas/vallaki.jpg` e acrescente no topo de `mestre/lugares/vallaki.md`:

```yaml
cena: vallaki
legenda: Os portões da cidade
```

A `legenda` é opcional. O castelo e a vila já têm `cena`: basta pôr a imagem com o mesmo nome, e ela toma o lugar do desenho.

### Escrever um prompt novo

É opcional. Crie um arquivo ao lado da página, com o mesmo nome e `.prompt.yml` no fim. Escreva em inglês, que os programas de imagem entendem melhor.

**Arquivo `mestre/lugares/vallaki.prompt.yml`:**

```yaml
tipo: cena
situacao: proposta
texto: |
  A small walled town in a cold mountain valley. Colorful festival garlands hang over a muddy square, and nobody is smiling.
enquadramento: Horizontal 3:2, wide shot at eye level.
```

| Página de | `tipo` do prompt | Campos obrigatórios, além de `situacao` e `texto` |
| --- | --- | --- |
| Pessoa | `retrato` | `nomeNoGpt` (o nome do personagem) e `aparencia` (uma frase, usada quando ele aparece em uma cena) |
| Artefato | `objeto` | `nomeNoGpt` |
| Lugar, missão e o resto | `cena` | `enquadramento`. `personagens` é opcional; veja `levar-ireena-a-vallaki.prompt.yml` |

### Direitos de uso

Prefira imagens que você fez, gerou ou tem licença para usar. As ilustrações do livro e as imagens achadas em buscas têm dono: não as ponha em um repositório nem as distribua.

## Criar coisas novas

Para criar uma página, crie um arquivo. Três regras valem para todas:

- **O nome do arquivo** usa só letras sem acento, números e hífen no lugar de espaço, e termina em `.md`: `lenka-varga.md`. Ele é o endereço da página, então não pode se repetir, nem em outra pasta.
- **No topo, só `titulo`, `tipo` e `resumo` são obrigatórios.** O resto é opcional.
- **Campo com nome errado é recusado.** Copie os exemplos e troque os valores.

| Campo opcional | Para que serve |
| --- | --- |
| `pai` | O índice a que a página pertence, como `pessoas` ou `lugares`. Aparece como link em cima do título |
| `categoria` | O povo ou grupo. Dá as cores da página: `barovia`, `vistani` ou `mortos-vivos`, ou [uma nova](#categoria) |
| `atos` | Em que atos aparece, entre colchetes: `[1]` ou `[1, 2]` |
| `ficha` | Dados curtos no cabeçalho, como papel e idade |
| `relacoes` | Ligações com outras páginas, mostradas no pé da página e no grafo |
| `retrato`, `cena`, `legenda` | [Imagens](#pôr-imagens) |
| `elenco` | Pessoas cujos retratos aparecem no topo: `[ireena-kolyana]`. Todas precisam ter retrato |

A página nova entra sozinha no menu. Duas coisas são opcionais: citá-la no índice, acrescentando `- [[lenka-varga]]` à lista de `mestre/pessoas/pessoas.md`, e pôr o nome em `mestre/producao/ordem.yml`, para escolher a posição dela no menu. Sem isso, ela fica no fim.

Os exemplos abaixo foram inventados para este guia e não são do livro. Dá para copiar todos, nesta ordem, ou só o que interessar; se algum citar uma página que você não criou, tire a linha.

### Personagem

Todos ficam em `mestre/pessoas/`, sejam importantes ou de passagem, vivos ou não: alguém que apareceu em uma missão pode voltar em outra.

**Arquivo `mestre/pessoas/lenka-varga.md`:**

```markdown
---
titulo: Lenka Varga
pai: pessoas
tipo: pessoa
categoria: barovia
atos: [1]
resumo: Ferreira da vila. Conserta tudo, menos o que quebrou na própria casa.
ficha: { Papel: aliada, Idade: 52 }
relacoes:
  - [Vende para, ismark-kolyanovich]
  - [Mora em, vila-de-barovia, "na última casa da rua"]
---

Lenka fala pouco e cobra pouco. Mantém a forja acesa a noite inteira, porque acha que o fogo espanta o que anda lá fora.

- **Quer:** notícias do irmão, que saiu para caçar e não voltou.
- **Esconde (proposta):** já sabe o que aconteceu com ele.
```

Os números de combate vão em outro arquivo: veja [Fichas de D&D 5e](#fichas-de-dd-5e).

### Lugar

`dentroDe` é opcional e diz em que outro lugar este fica. A página mostra o caminho até ele, o lugar de fora ganha um cartão, e o menu mostra um recuo. Dá para encaixar quantos níveis quiser. É diferente de `pai`, que diz só em que índice a página está.

**Arquivo `mestre/lugares/forja-da-lenka.md`:**

```markdown
---
titulo: Forja da Lenka
pai: lugares
tipo: lugar
categoria: barovia
atos: [1]
dentroDe: vila-de-barovia
resumo: O único lugar da vila que está sempre quente.
---

A forja é de [[lenka-varga]]. Quem chega com frio pode ficar, desde que não faça perguntas.
```

### Missão

**Arquivo `mestre/missoes/o-irmao-da-ferreira.md`:**

```markdown
---
titulo: O irmão da ferreira
pai: missoes
tipo: missao
categoria: barovia
atos: [1]
resumo: Um caçador sumiu na floresta, e a irmã quer saber como.
abre: [levar-ireena-a-vallaki]
---

- **Quem pede:** [[lenka-varga]].
- **Onde começa:** [[forja-da-lenka]].

## Como termina

O grupo volta com o arco do irmão, e decide o que contar.
```

A missão aparece sozinha no grafo. `abre`, opcional, diz a que missões ela leva, e vira uma seta. Para mudar a borda ou usar duas cores, acrescente uma linha em `missoes`, no fim do arquivo `mestre/producao/grafo.yml`. A borda pode ser `obrigatoria`, `opcional` ou `gatilho`.

A ficha da missão, com objetivo, encontros e testes, é opcional.

**Arquivo `mestre/missoes/o-irmao-da-ferreira.ficha.yml`:**

```yaml
situacao: proposta
objetivo: Descobrir o que aconteceu com o irmão de Lenka
nivelRecomendado: 3
encontros:
  - { quem: lobo, quantos: 3 }
testes:
  - { quando: Seguir as pegadas na neve, cd: 13, pericia: Sabedoria (Sobrevivência) }
recompensa: Lenka conserta uma armadura de graça.
```

Só `situacao` e `objetivo` são obrigatórios.

**Missão que já está no grafo sem página:** ao criar a página de "A relíquia roubada", por exemplo, use o nome que ela tem em `grafo.yml`, `reliquia-roubada.md`, e apague o bloco `reliquia-roubada` de `nos`. Se ele tiver `abre` ou `ajuda`, passe essas linhas para `missoes`, no mesmo arquivo.

### Povo ou facção

O tipo se chama `sociedade`.

**Arquivo `mestre/sociedades/vigias-da-lanterna.md`:**

```markdown
---
titulo: Vigias da Lanterna
pai: indice
tipo: sociedade
categoria: barovia
atos: [1, 2]
resumo: Vizinhos que se revezam para que nenhuma rua fique no escuro.
---

São oito pessoas e três lanternas. [[lenka-varga]] fornece o óleo.

- **Querem:** chegar vivos até a primavera.
- **Oferecem:** companhia para atravessar a vila à noite.
```

### Artefato

**Arquivo `mestre/artefatos/lanterna-sem-oleo.md`:**

```markdown
---
titulo: Lanterna sem Óleo
pai: indice
tipo: artefato
categoria: barovia
atos: [2]
resumo: Acende sozinha quando alguém mente por perto.
---

Pertence aos [[vigias-da-lanterna]], que acham que ela está com defeito.
```

### Categoria

Categoria é o grupo a que uma página pertence, como um povo, um reino ou uma facção. Dá as cores da página e as do grafo. Abra `mestre/producao/campanha.yml` e acrescente uma linha no fim da lista `categorias`, alinhada com as outras:

```yaml
  - { id: vigias, nome: Vigias, cores: { campo: "#5c4312", campo2: "#94701f", fundo: "#2b1f08" }, textura: ondas, efeito: brasas, grafo: "#e6b84a" }
```

- **Obrigatórios:** `id` (minúsculas sem acento, números e hífen), `nome` e `grafo`, que é a cor no grafo.
- **Opcionais:** `cores` (a principal, a clara e a escura), `textura` (`meandros`, `chamas`, `ondas` ou `rajadas`) e `efeito` (`folhas`, `brasas`, `bolhas` ou `vento`).
- As cores vão sempre entre aspas. Para escolher uma, procure "seletor de cores" na internet e copie o código que começa com `#`.

Depois, use o `id` nas páginas: `categoria: vigias`.

### Ato

No mesmo arquivo, acrescente uma linha no fim da lista `atos` e use o número nas páginas, como em `atos: [4]`:

```yaml
  - { numero: 4, nome: Depois da névoa }
```

### Grupo do menu

Os grupos são as seções do menu e da abertura. Cada página entra no **primeiro** grupo da lista em que combina com tudo que está escrito nele. Por isso, um grupo mais específico vem antes do geral. Para separar as missões do segundo ato, acrescente esta linha na lista `grupos` de `campanha.yml`, logo **antes** da linha do grupo `missao`:

```yaml
  - { id: missao-ato-2, titulo: Missões do vale, tipo: missao, ato: 2 }
```

- **Obrigatórios:** `id` e `titulo`.
- **Opcionais:** `tipo`, `pai` e `ato` (o que a página precisa ter para entrar) e `alfabetica: true` (ordem alfabética).
- Um grupo sem nenhuma página não aparece. O exemplo só aparece quando houver uma missão com `atos: [2]`.

## Fichas de D&D 5e

A ficha de uma pessoa fica em um arquivo ao lado da página, com o mesmo nome e `.ficha.yml` no fim. **Só `situacao` é obrigatória:** uma pessoa que não luta pode ter três linhas, e as linhas vazias não aparecem.

**Arquivo `mestre/pessoas/lenka-varga.ficha.yml`:**

```yaml
situacao: proposta
tipo: humanoide (humana)
tamanho: médio
ca: { valor: 12, armadura: avental de couro }
pv: { valor: 22, dados: 4d8 + 4 }
deslocamento: 9 m
atributos: { forca: 15, destreza: 10, constituicao: 13, inteligencia: 11, sabedoria: 12, carisma: 9 }
nd: 1/2
pericias: { Atletismo: 4, Percepção: 3 }
sentidos: [Percepção passiva 13]
idiomas: [Comum]
acoes:
  - { nome: Martelo, texto: "Ataque corpo a corpo, +4 para acertar, 1d6 + 2 de dano de concussão." }
mesa:
  quer: Notícias do irmão.
  fraqueza: Não sabe pedir ajuda.
  segredo: Encontrou o arco dele na neve.
  gesto: Limpa as mãos no avental antes de mentir.
```

A página calcula os modificadores, a experiência e o bônus de proficiência, e cria caixas para marcar pontos de vida e condições durante a sessão. As marcas ficam guardadas no seu navegador.

Outros campos, todos opcionais:

| Campo | Como escrever |
| --- | --- |
| `conferir` | Uma frase com o que falta confirmar no livro |
| `tendencia` | `leal e bom` |
| `salvaguardas` | `{ Destreza: 5, Sabedoria: 3 }`, com o bônus total |
| `resistencias`, `imunidades`, `vulnerabilidades` | `[fogo, frio]` |
| `imunidadesACondicoes` | `[Enfeitiçado, Envenenado]` |
| `caracteristicas`, `reacoes`, `acoesLendarias`, `acoesDeCovil` | Como `acoes`: uma lista de `{ nome: ..., texto: "..." }` |
| `magias` | `{ atributo: Inteligência, cd: 14, ataque: 6, lista: { Truques: [Luz], "1º círculo (4 espaços)": [Escudo Arcano] } }` |

`tamanho` aceita `miúdo`, `pequeno`, `médio`, `grande`, `enorme` ou `imenso`. `nd` aceita números inteiros, `1/8`, `1/4` e `1/2`.

Copie do seu livro só o que for usar na mesa, e não distribua fichas completas: o texto delas tem dono.

## Ligar uma página a outra

- **No texto:** `[[vallaki]]` mostra o título da página. `[[vallaki|a cidade]]` mostra outras palavras.
- **No topo:** em `relacoes`, cada linha é `[como se liga, página]`, com um comentário opcional no fim. Veja [o exemplo da Lenka](#personagem).
- **Lista de páginas:** se todos os itens de uma lista começam com um link, ela vira cartões com imagem.
- **Tabela:** se a primeira coluna só tem links, ela também vira cartões.
- **Para o grafo:** `[Grafo](grafo.html)`.

O nome dentro dos colchetes é o do arquivo, sem o `.md`. Não é preciso escrever a ligação de volta: cada página mostra sozinha em que outras aparece.

## O guia dos jogadores e os segredos

O guia é um texto só, `jogadores/guia.md`. Nada da pasta `mestre/` vai para ele. Para ver o resultado, use `npm run jogador`; para mandar aos jogadores, mande a pasta `dist/jogadores` inteira.

Antes de gerar o guia, o programa procura segredos nele e **para se achar algum**:

- o nome de qualquer pessoa, missão ou artefato que tenha página;
- qualquer termo da lista `termos`, em `mestre/producao/segredos.yml`;
- qualquer imagem que você não tenha liberado.

**Acrescentar um segredo:** ponha uma linha no fim de `segredos.yml`. Escreva só o começo de uma palavra para pegar todas as formas dela: `vampir` pega "vampiro" e "vampira". Os nomes de lugares e de povos não são segredo sozinhos; se um for, ponha na lista.

```yaml
  - irmão da ferreira
```

**Liberar um nome:** ponha o nome do arquivo da página em `permitidos`, no mesmo `segredos.yml`. Se o nome também estiver em `termos`, apague-o de lá.

```yaml
permitidos: [lenka-varga]
```

**Liberar uma imagem:** ponha o nome na lista de `jogadores/liberados.yml`. As cenas levam `cenas/` antes, e só os desenhos levam a terminação `.svg`.

```yaml
retratos: [cenas/vila-de-barovia.svg, ireena-kolyana]
```

Liberar deixa a imagem ser usada e a copia para a pasta dos jogadores, mesmo que o guia não a mostre. A imagem do topo do guia é a `capa`, em `guia.md`.

O programa só conhece os segredos que você escreveu. **Leia o guia inteiro antes de mandar.**

## Erros comuns

Quando algo está errado, o terminal mostra uma linha que começa com `ERRO:`, quase sempre com o nome do arquivo. Se a wiki já estava aberta, a versão anterior continua no ar: corrija, salve, e ela atualiza.

### Ao abrir

- **`npm.ps1 não pode ser carregado porque a execução de scripts foi desabilitada neste sistema`**: é uma proteção do PowerShell, no Windows. Escreva `npm.cmd` no lugar de `npm`: `npm.cmd run mestre`.
- **O terminal diz que não conhece `npm`**: o Node.js não está instalado, ou o terminal já estava aberto quando você instalou. Feche e abra de novo.
- **`Cannot find package`**: faltou o `npm install`.
- **`Could not read package.json`**: o terminal está em outra pasta. Abra-o na pasta que tem este arquivo. Quem extraiu o ZIP pode ter uma pasta dentro da outra.
- **`A porta 8001 já está em uso; usei a 8002.`**: não é um erro. A wiki já está aberta em outro terminal, ou outro programa usa essa porta. Abra o endereço que apareceu. As marcas das fichas são guardadas por endereço, então ali elas começam vazias.

### No topo da página

- **`falta a ficha no topo, entre duas linhas com ---`**: o arquivo precisa começar com `---`, na primeira linha, e ter outro `---` depois dos dados.
- **`não consegui ler o YAML`**: a mensagem mostra o ponto do problema. Quase sempre é falta de espaço depois dos dois-pontos (`tipo: pessoa`, e não `tipo:pessoa`), ou um texto que precisa de aspas porque tem dois-pontos no meio (`titulo: "Lenka: a volta"`) ou começa com `#`.
- **`Chave inválida: "nome"`**: esse campo não existe. Confira a grafia nos exemplos.
- **`esperava um texto, recebeu um valor "undefined"`**: falta um campo obrigatório. A linha de baixo diz qual, como em `→ at resumo`.
- **`esperava um vetor, recebeu um número`**: faltaram os colchetes, como em `atos: [1]`.
- **`Valor de discriminação inválido`**: o `tipo` não existe. A mensagem lista os que valem.
- **`a categoria baróvia não está na lista de campanha.yml`**: use o `id`, sem acento: `barovia`.
- **`o ato 4 não está na lista de campanha.yml`**: [crie o ato](#ato) ou corrija o número.

### Nomes, links e lugares

- **`link para página que não existe: valaki`**: o nome dentro dos colchetes, ou em `pai`, `relacoes`, `abre` ou `dentroDe`, não é o de nenhum arquivo. O começo da mensagem diz em que página está.
- **`já existe outra página com o nome madame-eva`**: dois arquivos têm o mesmo nome. Mude um deles.
- **`no nome do arquivo, use só letras sem acento, números e hífen`**: troque `Dona Ana.md` por `dona-ana.md`.
- **`tire o .txt do fim do nome`**: o Bloco de Notas acrescentou `.txt`. Ao salvar, escolha **Todos os arquivos** em "Tipo". Para ver o fim dos nomes no Explorador, use **Exibir > Mostrar > Extensões de nomes de arquivos**.
- **`não há personagem ou missão com esse nome`**: o arquivo `.ficha.yml` precisa ter o mesmo nome da página.
- **`dentroDe precisa apontar para um lugar`**: a página citada é de outro tipo.
- **`o lugar fica dentro de si mesmo`**: dois lugares estão um dentro do outro. Tire o `dentroDe` de um deles.
- **`a página não entra em nenhum grupo`**: falta um grupo com o `tipo` dela em [`grupos`](#grupo-do-menu).
- **`missão que não existe`**: um nome em `grafo.yml` não é o de nenhuma missão. Acontece ao apagar ou renomear uma.

### Imagens

- **`falta a imagem lenka-varga: ponha lenka-varga.png, .jpg ou .webp em originais/retratos`**: o nome ou a pasta não são esses, ou o arquivo ainda não está lá.
- **`escreva só o nome, sem .png`**: em `retrato` e `cena`, o nome vai sem a terminação.
- **`não é uma imagem que dê para abrir`**: o arquivo está estragado ou em outro formato. Mudar só o nome dele não converte: abra em um programa de imagens e salve de novo como `.png` ou `.jpg`.
- **`está no elenco, mas não tem retrato`**: ponha o retrato da pessoa ou tire-a do `elenco`.
- **A imagem nova não aparece**: apague a reduzida, em `retratos/`.

### Guia dos jogadores

- **`O guia dos jogadores cita segredos: ismark`**: tire o termo do guia ou, se ele puder aparecer, [libere o nome](#o-guia-dos-jogadores-e-os-segredos).
- **`O guia dos jogadores usa uma imagem não liberada`**: ponha a imagem em `jogadores/liberados.yml`, se os jogadores puderem vê-la.
- **`O guia dos jogadores aponta para a wiki do mestre`**: o guia não aceita links com colchetes duplos. Escreva o nome sem eles.

## Pedidos prontos para um agente

Se você usa o Claude Code ou outro agente, abra esta pasta nele e cole um dos pedidos. As regras de trabalho do agente estão no `CLAUDE.md`.

**O primeiro, para começar a sua campanha:**

```text
Leia o README.md e o CLAUDE.md deste repositório, e depois o INDICE.md. Ele tem uma amostra pequena de A Maldição de Strahd, e quero transformá-la na wiki da minha mesa.

Antes de mudar qualquer arquivo, me pergunte, em poucas perguntas por vez:
1. quem são os jogadores e os personagens;
2. o tom que queremos e o que fica fora do jogo;
3. o que mudei ou quero mudar em relação ao livro;
4. onde a mesa está agora e o que já aconteceu: a leitura das cartas, mortes, descobertas e decisões.

Depois, preencha a página "Na minha mesa" com as minhas respostas e me mostre um plano curto do que criar primeiro. Parta da amostra e só acrescente ou mude páginas quando eu aprovar.

Regras para o conteúdo:
- Resuma com as suas palavras. Não copie nem parafraseie de perto o texto do livro, nem as fichas completas.
- Diga a página do livro quando souber. Se não souber, diga que não sabe; não invente número de página, regra nem estatística.
- Quando faltar informação, pergunte em vez de inventar.
- Marque como "proposta" tudo que for ideia sua, e como "decidido" só o que eu decidir.
- O que aconteceu na minha mesa vale mais do que o livro.
- Nada de segredo no guia dos jogadores. Só eu libero nomes e imagens.

No fim de cada mudança, rode npm run gerar e npm run checar e me diga o resultado.
```

**Depois de uma sessão:**

```text
Vou contar o que aconteceu na sessão. Atualize a página "Na minha mesa" e me diga que outras páginas precisam mudar, antes de mudá-las. Se surgir um segredo novo, acrescente o termo em segredos.yml.

O que aconteceu: ...
```

**Para criar uma página:**

```text
Crie a página de [nome], que é [pessoa, lugar, missão, povo ou artefato]. O que eu já sei: [...]. Siga os exemplos do README.md, pergunte o que faltar e marque como proposta o que for ideia sua. Crie também o prompt da imagem, no estilo das outras páginas.
```

**Para conferir os números com o livro:**

```text
Liste os campos "conferir" das fichas e me pergunte os números, uma ficha por vez. Eu leio no meu livro e respondo. Não preencha nenhum número por conta própria.
```

## Detalhes técnicos

| Comando | O que faz |
| --- | --- |
| `npm run mestre` | Gera a wiki, abre o endereço dela e atualiza a cada arquivo salvo |
| `npm run jogador` | O mesmo, só com o guia dos jogadores |
| `npm run gerar` | Gera tudo uma vez, em `dist/`, e termina |
| `npm run checar` | Confere os tipos do código e roda os testes, também sobre a sua campanha |
| `npm run -s prompt -- ireena-kolyana` | Mostra um prompt no terminal. Com `--com-estilo` no fim, inclui as regras de arte |

**Configuração.** Tudo que é desta campanha fica em `mestre/producao/`:

| Arquivo | O que define |
| --- | --- |
| `campanha.yml` | Nome, sistema, cores, atos, categorias, grupos e portas |
| `inicio.yml` | As páginas em destaque na abertura. Cada uma precisa de retrato ou cena |
| `ordem.yml` | A ordem das páginas no menu. Opcional |
| `grafo.yml` | Cores, bordas e ligações das missões, e as que ainda não têm página |
| `estilo.yml` | As regras de arte dos prompts |
| `segredos.yml` | O que o guia dos jogadores não pode dizer |
| `sistema.yml` | O aviso que aparece em toda ficha. Opcional |

Não troque `chave` nem as `portas` depois de começar a jogar: o navegador guarda as marcas das fichas por esses valores. Se mudar o nome de um arquivo, ponha `renomeadas: { nome-antigo: nome-novo }` em `campanha.yml`, e os endereços antigos continuam funcionando.

**Os servidores** só atendem o próprio computador e entregam uma cópia, na memória, da última geração sem erro. O dos jogadores não tem acesso às páginas do mestre.

**Outro sistema de RPG.** `sistema`, em `campanha.yml`, aceita `dnd5e` e `avatar-legends`. Para criar outro, copie `src/sistemas/dnd5e.ts`, mude os campos e as linhas da ficha, e registre o nome em `src/sistemas/indice.ts`.

**Outra campanha.** Guarde uma cópia da pasta, mude `campanha.yml` (inclusive `chave` e `nome`) e troque as páginas. Ao apagar uma página, apague também o nome dela em `ordem.yml`, `inicio.yml` e `grafo.yml`, e em `missaoInicial`; as mensagens de erro dizem o que ficou para trás.

**Código.** `src/` não conhece nenhuma campanha; `exemplo/` é uma campanha fictícia, usada só pelos testes. Os campos aceitos estão em `src/modelo/esquemas.ts` e em `src/sistemas/`. As imagens de `originais/` ficam fora do Git, e as reduzidas, em `retratos/`, entram.

## Avisos

Projeto de fã, não oficial e sem ligação com a Wizards of the Coast nem com a Magpie Games. *Dungeons & Dragons*, *Curse of Strahd* e *Ravenloft* são marcas da Wizards of the Coast; *Avatar Legends* é um jogo da Magpie Games. A amostra traz só resumos curtos, escritos para este repositório: para jogar, é preciso ter o livro da aventura.

Os números do veterano, as tabelas de experiência e de proficiência e os nomes das condições vêm do SRD 5.1:

> This work includes material taken from the System Reference Document 5.1 ("SRD 5.1") by Wizards of the Coast LLC and available at https://dnd.wizards.com/resources/systems-reference-document. The SRD 5.1 is licensed under the Creative Commons Attribution 4.0 International License available at https://creativecommons.org/licenses/by/4.0/legalcode.
