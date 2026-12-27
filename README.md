# rpg-front-engine

Transforma uma pasta de arquivos de texto em uma wiki para o mestre de RPG e em um guia separado para os jogadores. Você escreve em Markdown e YAML; o programa gera páginas prontas, com menu, busca, prévia dos links, fichas com caixas para marcar durante a sessão e dois grafos: o das missões e o das pessoas e lugares.

O repositório já traz uma amostra pequena de *A Maldição de Strahd* (D&D 5e, regras de 2014), feita para ser completada e mudada pela sua mesa.

> **Mantenha o repositório privado.** A pasta `mestre/` tem todos os segredos da campanha. Para os jogadores, mande só o conteúdo de `dist/jogadores`.

## O que você precisa

- [Node.js](https://nodejs.org) 22.18 ou mais novo.
- Git, para guardar o histórico.
- Python, ou qualquer outro servidor local simples, para abrir a wiki.

## Gerar e abrir

    npm install
    npm run gerar
    python -m http.server -d dist/mestre

Depois, abra `http://localhost:8000`. Abrir o arquivo direto do disco também mostra as páginas, mas a busca não carrega.

| Comando | O que faz |
| --- | --- |
| `npm run gerar` | Gera `dist/mestre`, `dist/jogadores` e o `INDICE.md` |
| `npm run checar` | Confere os tipos e roda os testes, inclusive os links da sua campanha |
| `npm run -s prompt -- ireena-kolyana` | Mostra o prompt de uma imagem, pronto para colar |
| `npm run gerar -- --campanha exemplo` | Gera a campanha fictícia dos testes |

## Como está organizado

| Pasta | O que tem |
| --- | --- |
| `mestre/` | Uma página por arquivo. O nome do arquivo é o endereço dela |
| `mestre/producao/` | A configuração da campanha: `campanha.yml`, `ordem.yml`, `grafo.yml`, `inicio.yml`, `estilo.yml`, `segredos.yml` e `sistema.yml` |
| `jogadores/` | O guia dos jogadores e a lista de imagens que eles podem ver |
| `retratos/` | As imagens. Cenas de lugares ficam em `retratos/cenas/` |
| `src/` | O programa. Serve para qualquer campanha |
| `exemplo/` | Campanha fictícia e mínima, usada só pelos testes |

`dist/` e `INDICE.md` são gerados: não edite.

## Criar uma página

Crie um arquivo como `mestre/pessoas/nome-da-pessoa.md`:

    ---
    titulo: Nome da Pessoa
    pai: pessoas
    tipo: pessoa
    categoria: barovia
    atos: [1]
    resumo: Uma frase, que também aparece ao passar o mouse sobre um link.
    ---

    Texto da página. Um link é assim: [[vallaki]] ou [[vallaki|a cidade]].

- `tipo` pode ser `pessoa`, `missao`, `lugar`, `sociedade`, `artefato`, `indice` ou `producao`.
- Para a página aparecer no lugar certo, cite-a no índice dela e ponha o nome do arquivo em `ordem.yml`.
- Ao lado, dois arquivos opcionais: `nome-da-pessoa.ficha.yml`, com os números do sistema, e `nome-da-pessoa.prompt.yml`, com o prompt da imagem.
- Para usar um retrato, ponha `retratos/nome-da-pessoa.webp` e escreva `retrato: nome-da-pessoa` no topo da página. Se a imagem for `.png`, deixe-a em `originais/` e rode `npm run gerar -- --retratos originais`: o programa reduz e converte.

Se um link apontar para uma página que não existe ou um campo tiver o nome errado, a geração para e diz onde está o erro.

## Criar uma categoria

Categoria é o grupo a que a página pertence, como um povo, um reino ou uma facção. Acrescente uma linha à lista `categorias` de `mestre/producao/campanha.yml`, com `id`, `nome`, `cores` e a cor no `grafo`. Texturas: `meandros`, `chamas`, `ondas` e `rajadas`. Efeitos animados: `folhas`, `brasas`, `bolhas` e `vento`. Depois, use o `id` no campo `categoria` das páginas. As cores da abertura e das páginas sem categoria ficam em `cores`, no mesmo arquivo.

## Trocar ou criar um sistema de RPG

`sistema`, em `campanha.yml`, escolhe entre `dnd5e` e `avatar-legends`. Para criar outro, copie `src/sistemas/dnd5e.ts`, mude os campos e as linhas que a ficha mostra, e registre o novo nome em `src/sistemas/indice.ts`.

## Aumentar a amostra ou trocar de campanha

- **Aumentar:** crie as páginas que faltam, uma região por vez, e anote em `mestre/producao/na-minha-mesa.md` tudo que a sua mesa mudou.
- **Trocar:** apague o conteúdo de `mestre/`, `jogadores/` e `retratos/`, e copie o de `exemplo/` como ponto de partida. Mude `chave` e `nome` em `campanha.yml`.

## O guia dos jogadores

Sai só da pasta `jogadores/`. Antes de gravar, o programa procura os nomes de pessoas, missões e artefatos e os termos de `mestre/producao/segredos.yml`. Se achar algum, a geração falha. A lista só sabe o que você escreveu nela: acrescente um termo a cada segredo novo e leia o guia antes de mandar.

## Primeiro pedido ao Claude

Abra a pasta no Claude Code e cole:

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

## Avisos

Projeto de fã, não oficial e sem ligação com a Wizards of the Coast nem com a Magpie Games. *Dungeons & Dragons*, *Curse of Strahd* e *Ravenloft* são marcas da Wizards of the Coast; *Avatar Legends* é um jogo da Magpie Games. A amostra traz só resumos curtos, escritos para este repositório: para jogar, é preciso ter o livro da aventura.

Os números do veterano, as tabelas de experiência e de proficiência e os nomes das condições vêm do SRD 5.1:

> This work includes material taken from the System Reference Document 5.1 ("SRD 5.1") by Wizards of the Coast LLC and available at https://dnd.wizards.com/resources/systems-reference-document. The SRD 5.1 is licensed under the Creative Commons Attribution 4.0 International License available at https://creativecommons.org/licenses/by/4.0/legalcode.
