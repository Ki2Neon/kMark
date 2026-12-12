# kMark

[日本語](README.md) · [English](README.en.md) · [简体中文](README.zh-CN.md) · [繁體中文](README.zh-TW.md) · [한국어](README.ko.md) · [Español](README.es.md) · [Français](README.fr.md) · [Deutsch](README.de.md) · [Português (Brasil)](README.pt-BR.md) · [Русский](README.ru.md)

**Transforme anotações em Markdown em um documento com tabelas, diagramas e páginas numeradas.**

No kMark, você escreve e confere ao lado como ficará a página impressa. A barra de ferramentas grava `**negrito**` diretamente no arquivo `.md` e salva as cores e os ajustes da página em comentários do kMark. Assim fica fácil ajustar um valor ou comparar versões.

[Testar no navegador](https://ki2neon.github.io/kMark/) · [Baixar o aplicativo](https://github.com/Ki2Neon/kMark/releases) · [Ajuda em inglês](https://ki2neon.github.io/kMark/help.html?lang=en)

![Código e prévia de um guia do litoral com horários, fluxograma e lista de tarefas](docs/screenshots/editor.png)

[Primeiro documento](#primeiro-documento) · [Texto e parágrafos](#texto-e-parágrafos) · [Tabelas e diagramas](#tabelas-e-diagramas) · [3D e impressão](#3d-e-impressão) · [Atalhos e ajuda](#atalhos-e-ajuda) · [Arquivos no computador](#arquivos-no-computador)

## Primeiro documento

- **[Baixar o aplicativo](https://github.com/Ki2Neon/kMark/releases)** Windows x64 (`.exe` ou `.msi`, exige WebView2), macOS (`.dmg` para Apple Silicon ou Intel) e Linux x64 (`.AppImage`, `.deb` ou `.rpm`). Use o aplicativo para computador se precisar de caminhos relativos para arquivos locais ou de integração com REST ou MCP.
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

## Texto e parágrafos

| **Formatar o trecho selecionado** | **Editar o código** |
| --- | --- |
| ![Frase selecionada com a paleta de cores do texto aberta](docs/screenshots/toolbar.png) | ![Sugestões de preenchimento para o peso da fonte](docs/screenshots/completion.png) |
| `**Negrito**`, `*itálico*` e `~~tachado~~` valem para a seleção ou o próximo texto digitado. Ao limpar a formatação direta, você remove essas marcas e os estilos em linha do kMark e restaura o estilo herdado. Desfaça com `Ctrl+Z`. | `font(size:14pt)` equivale a `font_size:14pt`. Clique no meio de um valor para ver as opções e pressione `Tab` para confirmar. |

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
