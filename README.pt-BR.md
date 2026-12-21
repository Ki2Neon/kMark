# kMark

[日本語](README.md) · [English](README.en.md) · [简体中文](README.zh-CN.md) · [繁體中文](README.zh-TW.md) · [한국어](README.ko.md) · [Español](README.es.md) · [Français](README.fr.md) · [Deutsch](README.de.md) · [Português (Brasil)](README.pt-BR.md) · [Русский](README.ru.md)

## Escreva o que você quer dizer. Veja a página pronta logo ao lado.

**O kMark é um editor Markdown para criar documentos prontos para impressão e apresentações.**

[Testar no navegador](https://ki2neon.github.io/kMark/) · [Baixar o aplicativo](https://github.com/Ki2Neon/kMark/releases) · [Ajuda em inglês](https://ki2neon.github.io/kMark/help.html?lang=en)

### Veja a página enquanto escreve

![O texto digitado em Markdown aparece na hora na prévia ao lado do editor](docs/screenshots/overview.gif)

Comece uma linha com `#` e um espaço para criar um título ou com `-` e um espaço para iniciar uma lista. A prévia acompanha cada alteração. Essa é a ideia do WYSIWYM (What You See Is What You Mean).

### Ajuste a página antes de imprimir

![Troca do papel A4 pelo B5, escolha da orientação paisagem e ajuste das margens antes da impressão](docs/screenshots/paper.gif)

Pressione `F2` e depois `P` para trocar o papel A4 pelo B5, selecionar a orientação paisagem e ajustar as margens. Também é possível usar A5, Carta (Letter) ou um tamanho personalizado. As configurações ficam no arquivo `.md` em comentários HTML como `<!-- kmark … -->`, que não aparecem na impressão com `Ctrl+P`.

### Monte os slides e apresente em tela cheia

![Escolha de um modelo de apresentação e exibição dos slides em tela cheia](docs/screenshots/slides.gif)

Dos 36 modelos, 8 são apresentações. Escolha uma, adapte o conteúdo e, na visualização em papel, pressione `F2` e depois `W`. Na nova janela, pressione `F` para entrar em tela cheia e use as setas para avançar ou voltar.

[Primeiro documento](#primeiro-documento) · [Texto e parágrafos](#texto-e-parágrafos) · [Realce de sintaxe](#realce-de-sintaxe) · [Tabelas e diagramas](#tabelas-e-diagramas) · [3D e impressão](#3d-e-impressão) · [Atalhos e ajuda](#atalhos-e-ajuda) · [Arquivos no computador](#arquivos-no-computador)

## Primeiro documento

- **[Baixar o aplicativo](https://github.com/Ki2Neon/kMark/releases)** Windows x64 (`.exe` ou `.msi`, exige WebView2), macOS (`.dmg` para Apple Silicon ou Intel) e Linux x64 (`.deb` ou `.rpm`). Use o aplicativo para computador se precisar de caminhos relativos para arquivos locais ou de integração com REST ou MCP.
  - Os instaladores para Windows x64 (`no-webview2`) não incluem o WebView2 Runtime. Se ele estiver ausente, obtenha-o diretamente da Microsoft e instale-o antes de abrir o kMark. A Microsoft também oferece um instalador offline.
- **[Testar no navegador](https://ki2neon.github.io/kMark/)** Dispensa instalação. Se o navegador não puder gravar no arquivo original, ele baixará uma cópia ao salvar.

Este guia descreve o código atual. As versões publicadas podem ter menos recursos. As capturas mostram a interface em japonês. Na barra lateral, abra **Language** (言語) e escolha inglês, japonês, chinês simplificado, coreano ou vietnamita.

Cole o exemplo no editor. Confira a linha azul em negrito e a tabela na prévia. Salve o arquivo `.md` com `Ctrl+S` (`⌘+S` no macOS). O rascunho automático é armazenado separadamente.

```markdown
# Conferência de envios

<!-- kmark font(size:14pt) color:#1769aa -->
**Confira o conteúdo antes de fechar a caixa.**

<!-- kmark ratio:1:2 -->
| Etapa | Próxima etapa |
| --- | --- |
| Conferir | Embalar |
```

Troque `14pt` por `18pt` para comparar os tamanhos. Mantenha o comentário logo acima do parágrafo. Uma linha em branco cancela essa instrução pontual.

Use `Ctrl+F` para localizar e `Ctrl+Shift+F` para substituir. O link `[Ver conferência](#conferência)` leva ao título `## Conferência`. Para poder renomear o título, use `## Conferência {#check}` e `[Ver](#check)`.

![Código e prévia de um guia do litoral com horários, fluxograma e lista de tarefas](docs/screenshots/editor.png)

## Texto e parágrafos

### Reaplique a formatação em outros trechos

![Ajuste da cor e do tamanho da letra, opções avançadas e escolha de uma formatação no histórico](docs/screenshots/formatting.gif)

Selecione um trecho e escolha a cor e o tamanho da fonte. Abra **More** para ajustar outros detalhes. Em **History**, escolha uma formatação recente para aplicá-la a outro trecho.

Aplique `**negrito**`, `*itálico*`, `_sublinhado_` ou `~~tachado~~` à seleção ou ao próximo texto digitado. Limpar a formatação direta restaura o estilo herdado. Desfaça com `Ctrl+Z`.

**Sublinhe com `Ctrl+U`.** Por padrão, `_texto_` sublinha e `__texto__` aplica negrito. Para sublinhar parte de uma palavra, use `pré<u>via</u>`. Para voltar ao itálico do Markdown padrão, desative **Use underscores for underline** em **Markdown syntax**.

Se você usava `_texto_` para itálico em documentos antigos, **More → Convert legacy italics** troca essa marcação por `*texto*` em todo o documento.

### Complete um valor pelo teclado

![Abertura da lista de sugestões, seleção de um valor e inserção no texto](docs/screenshots/completion.gif)

Com o cursor em um valor, pressione `Ctrl+Space`, escolha uma sugestão com as setas e confirme com `Enter`. Nas configurações, você pode escolher `Tab` para confirmar. `font(size:14pt)` equivale a `font_size:14pt`.

## Realce de sintaxe

![Código TypeScript realçado e amostra ao lado de um valor de cor do kMark](docs/screenshots/code.png)

A primeira linha indica a linguagem, aqui `typescript`. Use `Ctrl+Space` para ver sugestões de linguagem ou código. Por padrão, `Enter` confirma a seleção. No kMark, cores diferentes distinguem chaves, valores e níveis de parênteses. Cada valor de cor tem uma amostra ao lado.

````markdown
<!-- kmark font(size:13pt weight:bold) color:#117464 -->
TypeScript

```typescript
function total(prices: number[]): number {
  return prices.reduce((sum, price) => sum + price, 0)
}

console.log(total([450, 1200, 800])) // 2450
```
````

O realce aparece no editor, na prévia, na impressão e no HTML portátil. Em **Code blocks** na barra lateral, ajuste os recursos de digitação ou importe offline um arquivo `.tmLanguage.json` independente.

## Tabelas e diagramas

### Insira uma tabela e disponha blocos lado a lado

![Seleção das dimensões da tabela na grade e ajuste da largura de dois blocos lado a lado](docs/screenshots/layout.gif)

Escolha na grade quantas linhas e colunas a tabela terá. Ao colocar dois blocos lado a lado, use `ratio:1:2` para deixar o bloco da direita com o dobro da largura do da esquerda.

Avance entre as células com `Tab`. Clique com o botão direito para inserir linhas ou colunas. Se a tabela passar da margem, teste `table_fit:shrink`.

Na primeira tabela, `ratio:1:2` deixa a segunda coluna com o dobro da largura da primeira. Use `ratio:1:1:1` para três colunas iguais ou `ratio:80px:1:1` para fixar a largura da primeira. O exemplo coloca dois blocos lado a lado. Na visualização em papel, troque `layout:row` por `layout:col` para dividir a altura restante da página. O conteúdo que excede o espaço é reduzido automaticamente.

```markdown
<!-- kmark { layout:row ratio:1:2 -->
Conferir

Embalar
<!-- kmark } -->
```

[Abrir o exemplo em A5](docs/ratio-example.md)

![Altura restante dividida em um e dois terços com a coluna de horários fixa em 82 px](docs/screenshots/ratio.png)

### Edite um diagrama pelo código

![Código com realce de sintaxe e diagrama Mermaid atualizado na prévia durante a edição](docs/screenshots/diagrams.gif)

O realce de sintaxe ajuda a localizar cada etapa no código Mermaid. Renomeie uma etapa do exemplo e acompanhe a mudança na prévia. Os blocos de código também aceitam PlantUML e Graphviz (`dot`).

````markdown
```mermaid
flowchart LR
  A[Conferir] --> B[Embalar]
```
````

## 3D e impressão

### Gire engrenagens e reproduza um vídeo

![Rotação de duas engrenagens em 3D e reprodução de um vídeo de um veleiro na prévia](docs/screenshots/media.gif)

Gire o modelo das engrenagens com o mouse e reproduza o vídeo do veleiro na prévia. Com fotos, vídeos, diagramas e modelos 3D locais, você pode escrever, conferir o resultado e imprimir offline no aplicativo para computador.

No aplicativo para computador, coloque `part.glb` ao lado do `.md` e digite `![Peça](part.glb)`.

![Página em orientação paisagem com cabeçalho e número da página](docs/screenshots/paper.png)

Ative a prévia em papel para testar o exemplo. Insira `<!-- --- -->` em uma linha separada para quebrar a página. Pressione `Ctrl+P` para imprimir ou salvar em PDF se a opção estiver disponível.

```markdown
<!-- kmark {
  page(size:A4 direction:horizontal margin:15mm number:bottom-center)
-->
# Conferência de envios

Confira o conteúdo antes de fechar a caixa.
<!-- kmark } -->
```

**Compartilhar offline.** No aplicativo para computador, pressione `F2` e depois `X` para reunir diagramas, vídeos e modelos interativos em um único HTML. Confira a lista antes de salvar. Arquivos locais vinculados são anexados mesmo quando estão fora da pasta do documento. Abra o `.html` no navegador do computador.

## Atalhos e ajuda

| **Usar o teclado** | **Encontrar exemplos** |
| --- | --- |
| ![Atalhos para salvar, imprimir e exportar em HTML](docs/screenshots/shortcuts.png) | ![Introdução da ajuda com busca e quatro opções de idioma](docs/screenshots/help.png) |
| `Ctrl+Shift+B` abre o menu e `Ctrl+B` alterna o negrito. Pressione `F2` e depois `K` para mudar os atalhos. No macOS, use `⌘` no lugar de `Ctrl`. | `F1` abre a ajuda em outra janela ou aba, nos mesmos cinco idiomas. Pesquise com `Ctrl+K` e copie um exemplo. |

**Help → About kMark** mostra a versão e o autor. **Check for updates** consulta a versão estável mais recente do aplicativo de desktop no GitHub. As atualizações são instaladas manualmente.

## Arquivos no computador

- **Começar com uma nota.** No menu, escolha uma nota como documento inicial e selecione a pasta. Na próxima inicialização normal, será criada uma pasta com data e hora para o novo `.md` e os arquivos de mídia importados. Pesquise as notas salvas pelo nome ou pelo texto.
- **Resolver alterações externas.** Arquivos sem edições pendentes são recarregados automaticamente. Se houver alterações não salvas, carregue a versão externa, sobrescreva o arquivo com suas edições ou cancele.

## Referências

Os guias detalhados estão em japonês. A ajuda do aplicativo também está disponível em inglês.

[Guia de uso](docs/usage.md) · [Manual](Manual/kmark-user-manual.md) · [Parâmetros](Manual/kmark-parameter-reference.md) · [Migração](Manual/kmark-parameter-reference.md#旧記法からの移行)

[API externa e MCP](docs/external-api-mcp.md) · [Desenvolvimento](docs/development.md) · [Testes](docs/testing.md) · [Licença MIT](LICENSE) · [Avisos de terceiros](THIRD-PARTY-NOTICES.md)

[Termos de uso e garantias](public/licenses/terms-pt-BR.txt) · [Aviso de privacidade](public/licenses/privacy-pt-BR.txt)

A edição ocorre no seu dispositivo. A versão web hospedada e o carregamento de conteúdo remoto usam a rede.

## Ainda não está pronto.

Desenvolvo o kMark por conta própria. Ainda estou aprendendo e você certamente vai encontrar uma coisinha ou outra fora do lugar.

Quero criar a melhor ferramenta de escrita que eu puder. Então vou continuar corrigindo e melhorando, um detalhe de cada vez.
