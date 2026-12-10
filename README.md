# Consultare · Apuração e Planejamento Previdenciário (CNIS)

Versão do sistema com a identidade da **Consultare – Assessoria e Consultoria Jurídica**, publicada em https://consultare-previdenciario.onrender.com. Originada de cópia integral do repositório `Planejamento-Previdenci-rio` (versão 2026-12-08.10); os cálculos são os mesmos.

Página única (`index.html`), executada integralmente no navegador e sem servidor, destinada à apuração das regras de aposentadoria a partir dos dados do CNIS, à estimativa do valor do benefício com a continuidade das contribuições e ao planejamento contributivo e tributário (empregado, contribuinte individual e MEI).

## Como usar

Acesse a versão hospedada ou baixe o arquivo `index.html` e abra-o em qualquer navegador atualizado. O CNIS pode ser importado de duas formas: enviando o PDF do extrato (Meu INSS → “Extrato de Contribuição (CNIS)” → baixar PDF), por seleção ou arrastando o arquivo, ou colando o texto. A leitura do PDF ocorre inteiramente no navegador; nenhum dado é enviado a terceiros. PDFs digitalizados (imagem) não são lidos.

Não há importação automática a partir do Meu INSS: o INSS não disponibiliza API pública para terceiros, e o acesso exigiria as credenciais gov.br do segurado.

## Página inicial do escritório

A aba **Início**, aberta por padrão, reúne o controle de clientes: painel com indicadores (clientes, análises salvas, requisitos já cumpridos, aposentadorias em até 24 meses, inconsistências graves), lista pesquisável por nome, CPF ou NIT, próximas aposentadorias e gráficos. O novo atendimento parte preferencialmente do CNIS: ao importar o PDF, o cadastro é preenchido com nome, CPF, NIT, nascimento e nome da mãe do extrato (dados que prevalecem sobre os digitados), restando informar o sexo; o cadastro manual continua disponível. Cada ficha guarda até 12 análises, com quadro comparativo (regra mais próxima, data e valor estimados, tempo, carência e média) e gráfico de evolução. A barra “Em atendimento” permite salvar a análise corrente na ficha a partir de qualquer aba, com conferência de CPF, NIT, nascimento e sexo para impedir a mistura de clientes.

A base de clientes fica apenas no armazenamento local do navegador, segue a opção “Guardar automaticamente” e pode ser exportada, importada (mesclando pela versão mais recente) e apagada. O arquivo exportado não é criptografado e deve ser guardado em local protegido (art. 46 da Lei 13.709/2018).

A interface segue a identidade visual Consultare, com as cores oficiais do logotipo (arquivo `.ai`, em CMYK com perfil U.S. Web Coated SWOP v2, convertidas para sRGB por gerenciamento de cor): Azul Petróleo #074D74 (C99 M70 Y33 K16), Azul Consultare #0D73AF (C89 M50 Y8 K0), Grafite #222222 (C72 M66 Y64 K72) e Branco. No tema claro o cabeçalho é branco e o monograma aparece nas cores oficiais; no escuro, usa a versão negativa (branca) do próprio logotipo. Todas as cores ficam em variáveis CSS no início do `index.html`; os tons derivados existem apenas para manter o contraste WCAG AA em cada tema.

## Tema claro e escuro

Ao lado dos botões Atualizar e Resetar, dois botões de ícone (sol e lua) alternam entre o tema claro e o escuro. Na primeira visita vale a preferência do sistema operacional (`prefers-color-scheme`); depois, a escolha fica guardada neste navegador (chave `cnsPrevTema`, que não contém dado de cliente e é preservada no “Resetar sistema”). A troca apenas muda as cores: nada é recalculado nem recarregado e os dados digitados permanecem. Gráficos usam cores de série com contraste mínimo de 3:1 nos dois fundos; o relatório continua em papel branco na tela, e a impressão, o “Salvar como PDF” e o Word saem sempre no tema claro.

## Armazenamento local separado do sistema original

Todas as chaves guardadas no navegador usam o prefixo `cnsPrev` (por exemplo `cnsPrevEscritorio`, `cnsPrevRelatorio`), de modo que a Consultare e o sistema original não leem nem apagam os dados um do outro, mesmo abertos no mesmo navegador. O botão Atualizar compara a versão com a publicada no próprio endereço em que o sistema está aberto.

## Inconsistências do CNIS e peças para corrigi-las

A aba **Inconsistências do CNIS** indica, em cada apontamento, a competência (mês/ano) e o vínculo exatos do problema, com o número de competências afetadas, os valores constantes do extrato quando pertinentes e, para os intervalos sem registro, os vínculos entre os quais se situam. Os indicadores do extrato são localizados pelo número sequencial do vínculo e agrupados por competência.

A aba **Peças e requerimentos** gera, a partir das inconsistências selecionadas e dos dados do cliente, cinco modelos: requerimento administrativo de acerto do CNIS ao INSS, notificação ao empregador com modelo de declaração (art. 19-B, § 4º, do Decreto 3.048/1999), recurso ordinário ao CRPS, petição inicial de ação declaratória de tempo e salários de contribuição e petição inicial de concessão de aposentadoria com pedido subsidiário de reafirmação da DER. Cada peça traz fatos com vínculo e competência, fundamentos com o dispositivo legal exato, pedidos, rol de documentos e quadro de competências; o sistema sugere o documento adequado à fase do caso, calcula o prazo do recurso e sugere o valor da causa. O texto é editável antes de imprimir, salvar em PDF ou baixar em Word (.docx). Campos não informados aparecem destacados entre colchetes e os pontos que dependem de conferência levam **, listados em quadro próprio, para revisão antes do protocolo.

## Relatório com a identidade do escritório

A aba **Relatório** traz, em “Identidade do relatório”, o nome do responsável pelo estudo, o cargo, a OAB, a cidade da assinatura, o nome do escritório e a logo. A logo Consultare, em versão horizontal montada a partir dos vetores do logotipo oficial (monograma à esquerda, nome e assinatura à direita), é a padrão (** confirmar com o responsável pela marca se essa composição horizontal é aprovada); outra logo pode ser carregada em PNG, JPG ou SVG, convertida em PNG e guardada só neste navegador. O relatório sai com a logo e o responsável no cabeçalho de cada página, rodapé com responsável, data de emissão e paginação, e bloco de assinatura ao final, tanto na impressão (ou “Salvar como PDF”) quanto no Word (.docx), gerado no navegador sem envio de dados, com os gráficos convertidos em imagem. Essas preferências são do escritório, não do cliente: ficam guardadas mesmo com “Guardar automaticamente” desligado, entram no backup completo e, no “Resetar sistema”, são apagadas, salvo se marcada a opção “Manter a identidade do relatório”.

## Configurações e painel de uso

Os dois ícones à esquerda do botão Atualizar abrem o **Painel de uso** (gráfico de barras) e as **Configurações** (engrenagem), sem ocupar espaço no menu principal.

Configurações: identidade do escritório (o mesmo formulário da aba Relatório), título do cabeçalho do relatório, data de emissão numérica ou por extenso, texto adicional no rodapé, seções do relatório que entram e sua ordem (numeração refeita automaticamente; anexos sempre ao final; as notas ** saem sempre), premissas padrão de novos atendimentos (inflação, expectativa de vida, atividade do MEI, critérios de contagem), tema e aba de abertura. Ficam em `cnsPrevConfig`, também com a guarda automática desligada, e podem ser exportadas e importadas em JSON; o backup completo as inclui.

Painel de uso: clientes cadastrados e com atividade em 30 dias, análises salvas por mês, atividade recente, situação da carteira, regra mais próxima, faixa etária e sexo, renda estimada média, CNIS lidos, relatórios e peças gerados (contadores em `cnsPrevUso`, sem dado pessoal), alerta de backup e espaço ocupado por cada dado no armazenamento local. Tudo é calculado no navegador; nada é enviado a servidor.

## Advertência

Os resultados são estimativas e dependem das premissas indicadas na própria página (índices de correção, teto, salário mínimo e tabelas de IRPF vigentes). Trechos marcados com ** (dois asteriscos) devem ser conferidos na legislação antes de uso em parecer ou peça.

## Testes automatizados

A pasta `tests/` contém 81 testes executados em navegador real (Chromium, via Playwright): 24 sobre o motor de cálculo, conferidos contra a legislação citada em cada caso, 13 sobre a interface, 9 sobre a página inicial do escritório e 5 sobre a competência exata das inconsistências e o gerador de peças (cinco modelos, sugestão do documento, prazo do recurso, valor da causa, edição, exportação em Word com conferência do arquivo, impressão, persistência e saneamento do rascunho), 5 sobre o relatório com a identidade do escritório (logo, responsável, PDF, Word com cabeçalho, rodapé e gráficos, logo própria e reset) 6 sobre o tema claro e escuro (cores oficiais do logotipo, preferência do sistema, botões, persistência sem perda de dados, contraste no tema escuro, impressão clara e separação das chaves locais) (cadastro a partir do CNIS, fichas com várias análises, comparação, salvaguardas, persistência, exportação e importação), abrangendo a leitura de PDFs do CNIS (retrato, paisagem com rotação de página, digitalizado, protegido por senha, arquivo inválido e extrato sem remunerações), o comportamento dos botões, a importação de JSON, a persistência no navegador, o botão Atualizar, a acessibilidade (axe-core, WCAG 2.1 A/AA) e o desempenho. Para executar: `npm install`, `npx playwright install chromium` e `npm test`. Os PDFs de teste, com dados fictícios, são gerados por `tools/gerar_fixtures.py` (requer reportlab). O relatório da auditoria de 08/12/2026 está em `docs/AUDITORIA.md`.

## Componentes de terceiros

O `index.html` embute o [pdf.js](https://github.com/mozilla/pdf.js) 4.10.38, da Mozilla Foundation, sob a licença Apache 2.0, utilizado exclusivamente para extrair o texto do PDF localmente.
