# Wiki de campanha de RPG

Este repositório gera a wiki do mestre e o guia dos jogadores a partir de `mestre/`, `jogadores/` e `retratos/`. Quem fala com você é o mestre, dono da campanha. O `README.md` explica o uso; aqui estão as regras de trabalho.

## Segredos
- `mestre/`, `dist/mestre` e `INDICE.md` têm segredos. Nunca publique, não torne o repositório público e não mande nada disso aos jogadores. Só `dist/jogadores` é deles.
- A geração falha se o guia citar um termo de `mestre/producao/segredos.yml`, o nome de uma pessoa, missão ou artefato que não esteja em `permitidos`, ou usar imagem fora de `jogadores/liberados.yml`. Não contorne a checagem: mude o texto ou pergunte. Só o mestre libera nome ou imagem.
- Segredo novo na wiki pede termo novo em `segredos.yml`.

## Conteúdo
- A campanha parte de uma aventura publicada. Resuma com palavras próprias, em poucas frases. Não copie nem parafraseie de perto o texto do livro, e não transcreva fichas completas.
- Não invente número de página, regra nem estatística. O que não tiver certeza vai para o campo `conferir` da ficha, ou vira pergunta ao mestre.
- `mestre/producao/na-minha-mesa.md` registra o que aconteceu no jogo e vale mais do que o livro e do que as outras páginas. Leia-a antes de escrever sobre o futuro da campanha, e atualize-a quando o mestre contar uma sessão.
- `(decidido)` e `situacao: decidido` só para o que o mestre decidiu. Ideia sua é `proposta`.
- Pergunte antes de criar páginas em lote, apagar uma página ou mudar um fato já decidido.
- Representação: nenhum povo é mau por inteiro, e os limites combinados com o grupo valem também para o texto e para as imagens.

## Como achar as coisas
Leia `INDICE.md` primeiro (caminho, resumo e ligações de cada página) e abra só o que a tarefa pede.

- `mestre/<pasta>/<slug>.md`: uma página. O nome do arquivo é o endereço, e não pode se repetir em outra pasta.
- `<slug>.ficha.yml`: números do sistema de RPG. Os campos estão em `src/sistemas/`, um arquivo por sistema.
- `<slug>.prompt.yml`: prompt da imagem, em inglês: `retrato`, `cena` ou `objeto`. O nome e a aparência de cada personagem entram sozinhos na cena. As regras de arte ficam em `mestre/producao/estilo.yml`; não as repita no prompt.
- `mestre/producao/campanha.yml`: nome, sistema, atos, categorias e grupos do menu. Página que não cai em nenhum grupo faz a geração falhar.
- `mestre/producao/grafo.yml`: cores e bordas das missões, e as que ainda não têm página.
- Os campos aceitos em cada arquivo estão em `src/modelo/esquemas.ts`.

## Como escrever uma página
- Topo: `titulo`, `tipo`, `resumo` e, quando houver, `pai`, `categoria`, `atos`, `ficha`, `relacoes`, `retrato`, `legenda`, `cena`, `elenco` (só quem tem retrato), em missão `abre`, e em lugar `dentroDe` (o lugar em que este fica; `pai` é só o índice) e `posicao: { x, y }`, para um mapa futuro.
- Links: `[[slug]]` ou `[[slug|outro texto]]`. Para o grafo: `[Grafo](grafo.html)`.
- Não escreva navegação nem "Aparece em": o gerador faz os dois.
- O visual sai da forma do texto, sem marca nenhuma (`src/corpo.ts`):
  - lista em que todo item começa por `[[página]]` vira cartões;
  - tabela cuja primeira coluna é sempre `[[página]]` vira cartões com os dados;
  - tabela de duas colunas com oito linhas ou mais vira fichas de texto;
  - tabela com a coluna `Só para o mestre` também, com uma parte por coluna, e `(proposta)` no fim do nome vira selo;
  - `- **Suporte: [[página]].** texto` ganha o retrato, se houver;
  - `- **Rótulo (proposta):** texto` vira uma lista de termos com o selo.
- Imagem nova: o original em `originais/retratos` (cena em `originais/retratos/cenas`), em .png, .jpg ou .webp, com o nome usado em `retrato` ou `cena`; a geração reduz. Para trocar, apague antes a de `retratos/`.
- Todos os personagens ficam em `mestre/pessoas/` e em um grupo só do menu: não separe os principais dos de missão, porque qualquer um pode voltar.
- Página nova entra no índice dela e em `mestre/producao/ordem.yml`.
- Os arquivos usam fim de linha LF.

## Código
- `src/` não conhece campanha nenhuma. O que for desta campanha vai para `mestre/producao/`.
- `exemplo/` é a campanha fictícia dos testes. Um teste que precise de uma página certa usa essa pasta, nunca `mestre/`.
- `dist/` e `INDICE.md` são gerados; não edite.

## Conferir
Depois de mudar qualquer coisa:

    npm run gerar
    npm run checar

Se o visual mudou, veja a página com `npm run mestre`, que também refaz tudo a cada arquivo salvo; `npm run jogador` mostra só o guia. Os dois ficam ligados até alguém parar, então rode-os em segundo plano. A geração para no primeiro erro e diz o arquivo; corrija a causa em vez de tirar a checagem.
