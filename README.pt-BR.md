# kMark

[日本語](README.md) · [English](README.en.md) · [简体中文](README.zh-CN.md) · [繁體中文](README.zh-TW.md) · [한국어](README.ko.md) · [Español](README.es.md) · [Français](README.fr.md) · [Deutsch](README.de.md) · [Português (Brasil)](README.pt-BR.md) · [Русский](README.ru.md)

## Escreva o que você quer dizer. Veja a página pronta logo ao lado.

**Escreva em Markdown. Imprima direto em A4 ou B5.**

[Testar no navegador](https://ki2neon.github.io/kMark/) · [Baixar o aplicativo](https://github.com/Ki2Neon/kMark/releases) · [Ajuda em inglês](https://ki2neon.github.io/kMark/help.html?lang=en)

![Demonstração do kMark desde a configuração do papel A4 até a prévia de impressão, com formatação de texto, tabelas, diagramas, código e modelos 3D](docs/screenshots/overview.gif)

**Um capítulo começa com `#`.** Marque títulos e tabelas em Markdown e veja a página ganhar forma. Essa é a ideia do WYSIWYM (What You See Is What You Mean).

**Até as margens ficam no seu arquivo `.md`.** Escolha o tamanho do papel (A4, A5, B5 ou Letter) e ajuste a orientação e as margens. O kMark salva essas configurações e as cores do texto em comentários HTML como `<!-- kmark … -->`. Os comentários ficam no documento e não aparecem na impressão.

**Tudo offline.** Com arquivos e recursos locais, você pode escrever, visualizar e imprimir no aplicativo para computador. Reúna fotos, vídeos, diagramas e modelos 3D que você pode girar em um só documento.

[Primeiro documento](#primeiro-documento) · [Texto e parágrafos](#texto-e-parágrafos) · [Realce de sintaxe](#realce-de-sintaxe) · [Tabelas e diagramas](#tabelas-e-diagramas) · [3D e impressão](#3d-e-impressão) · [Atalhos e ajuda](#atalhos-e-ajuda) · [Arquivos no computador](#arquivos-no-computador)

## Primeiro documento

- **[Baixar o aplicativo](https://github.com/Ki2Neon/kMark/releases)** Windows x64 (`.exe` ou `.msi`, exige WebView2), macOS (`.dmg` para Apple Silicon ou Intel) e Linux x64 (`.deb` ou `.rpm`). Use o aplicativo para computador se precisar de caminhos relativos para arquivos locais ou de integração com REST ou MCP.
  - Os instaladores para Windows x64 (`no-webview2`) não incluem o WebView2 Runtime. Se ele estiver ausente, obtenha-o diretamente da Microsoft e instale-o antes de abrir o kMark. A Microsoft também oferece um instalador offline.
- **[Testar no navegador](https://ki2neon.github.io/kMark/)** Dispensa instalação. Se o navegador não puder gravar no arquivo original, ele baixará uma cópia ao salvar.

Este guia descreve o código atual. As versões publicadas podem ter menos recursos. As capturas mostram a interface em japonês. Na barra lateral, abra **Language** (言語) e escolha inglês, japonês, chinês simplificado ou coreano.

Cole o exemplo no editor. Confira a linha azul em negrito e a tabela na prévia. Salve o arquivo `.md` com `Ctrl+S` (`⌘+S` no macOS). O rascunho automático é armazenado separadamente.

```markdown
# Conferência de envios

<!-- kmark font(size:14pt) color:#1769aa -->
**Confira o conteúdo antes de fechar a caixa.**

<!-- kmark ratio:1,2 -->
| Etapa | Próxima etapa |
| --- | --- |
| Conferir | Embalar |
```

Troque `14pt` por `18pt` para comparar os tamanhos. Mantenha o comentário logo acima do parágrafo. Uma linha em branco cancela essa instrução pontual.

Use `Ctrl+F` para localizar e `Ctrl+Shift+F` para substituir. O link `[Ver conferência](#conferência)` leva ao título `## Conferência`. Para poder renomear o título, use `## Conferência {#check}` e `[Ver](#check)`.

![Código e prévia de um guia do litoral com horários, fluxograma e lista de tarefas](docs/screenshots/editor.png)

## Texto e parágrafos

| **Formatar o trecho selecionado** | **Editar o código** |
| --- | --- |
| ![Frase selecionada com a paleta de cores do texto aberta](docs/screenshots/toolbar.png) | ![Sugestões de preenchimento para o peso da fonte](docs/screenshots/completion.png) |
| Aplique `**negrito**`, `*itálico*`, `_sublinhado_` ou `~~tachado~~` à seleção ou ao próximo texto digitado. Limpar a formatação direta restaura o estilo herdado. Desfaça com `Ctrl+Z`. | `font(size:14pt)` equivale a `font_size:14pt`. Clique no meio de um valor para ver as opções e pressione `Tab` para confirmar. |

**Sublinhe com `Ctrl+U`.** Por padrão, `_texto_` sublinha e `__texto__` aplica negrito. Para sublinhar parte de uma palavra, use `pré<u>via</u>`. Para voltar ao itálico do Markdown padrão, desative **Use underscores for underline** em **Markdown syntax**.

Se você usava `_texto_` para itálico em documentos antigos, **More → Convert legacy italics** troca essa marcação por `*texto*` em todo o documento.

## Realce de sintaxe

![Código TypeScript realçado e amostra ao lado de um valor de cor do kMark](docs/screenshots/code.png)

A primeira linha indica a linguagem, aqui `typescript`. Use `Ctrl+Space` para ver sugestões de linguagem ou código e `Tab` para confirmar. No kMark, cores diferentes distinguem chaves, valores e níveis de parênteses. Cada valor de cor tem uma amostra ao lado.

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

| **Ajustar uma tabela** | **Desenhar com texto** |
| --- | --- |
| ![Horários da oficina de cerâmica e sintaxe para mesclar células](docs/screenshots/table.png) | ![Fluxograma Mermaid da torra ao envio do café e lista de verificação](docs/screenshots/diagrams.png) |
| Avance entre as células com `Tab`. Clique com o botão direito para inserir linhas ou colunas. Se a tabela passar da margem, teste `table_fit:shrink`. | Escreva Mermaid, PlantUML ou Graphviz (`dot`) em um bloco de código. Cole o exemplo e renomeie uma etapa para atualizar o diagrama. |

````markdown
```mermaid
flowchart LR
  A[Conferir] --> B[Embalar]
```
````

Na primeira tabela, `ratio:1,2` deixa a segunda coluna com o dobro da largura da primeira. Use `ratio:1,1,1` para três colunas iguais ou `ratio:80px,1,1` para fixar a largura da primeira. O exemplo coloca dois blocos lado a lado. Na visualização em papel, troque `layout:row` por `layout:col` para dividir a altura restante da página. O conteúdo que excede o espaço é reduzido automaticamente.

```markdown
<!-- kmark { layout:row ratio:1,2 gap:4mm -->
Conferir

Embalar
<!-- kmark } -->
```

[Abrir o exemplo em A5](docs/ratio-example.md)

![Altura restante dividida em um e dois terços com a coluna de horários fixa em 82 px](docs/screenshots/ratio.png)

## 3D e impressão

| **Examinar uma peça em 3D** | **Preparar a impressão** |
| --- | --- |
| ![Modelo 3D de duas engrenagens com 16 e 24 dentes](docs/screenshots/model.png) | ![Página em orientação paisagem com cabeçalho e número da página](docs/screenshots/paper.png) |
| No aplicativo para computador, coloque `part.glb` ao lado do `.md` e digite `![Peça](part.glb)`. Gire o modelo na prévia. | Ative a prévia em papel para testar o exemplo. Insira `<!-- --- -->` em uma linha separada para quebrar a página. Pressione `Ctrl+P` para imprimir ou salvar em PDF se a opção estiver disponível. |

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
| `Ctrl+Shift+B` abre o menu e `Ctrl+B` alterna o negrito. Pressione `F2` e depois `K` para mudar os atalhos. No macOS, use `⌘` no lugar de `Ctrl`. | `F1` abre a ajuda em outra janela ou aba, nos mesmos quatro idiomas. Pesquise com `Ctrl+K` e copie um exemplo. |

## Arquivos no computador

- **Começar com uma nota.** No menu, escolha uma nota como documento inicial e selecione a pasta. Na próxima inicialização normal, será criado um `.md` com data e hora no nome. Pesquise as notas salvas pelo nome ou pelo texto.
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
