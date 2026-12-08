# Apuração e Planejamento Previdenciário (CNIS)

Página única (`index.html`), executada integralmente no navegador e sem servidor, destinada à apuração das regras de aposentadoria a partir dos dados do CNIS, à estimativa do valor do benefício com a continuidade das contribuições e ao planejamento contributivo e tributário (empregado, contribuinte individual e MEI).

## Como usar

Acesse a versão hospedada ou baixe o arquivo `index.html` e abra-o em qualquer navegador atualizado. O CNIS pode ser importado de duas formas: enviando o PDF do extrato (Meu INSS → “Extrato de Contribuição (CNIS)” → baixar PDF), por seleção ou arrastando o arquivo, ou colando o texto. A leitura do PDF ocorre inteiramente no navegador; nenhum dado é enviado a terceiros. PDFs digitalizados (imagem) não são lidos.

Não há importação automática a partir do Meu INSS: o INSS não disponibiliza API pública para terceiros, e o acesso exigiria as credenciais gov.br do segurado.

## Página inicial do escritório

A aba **Início**, aberta por padrão, reúne o controle de clientes: painel com indicadores (clientes, análises salvas, requisitos já cumpridos, aposentadorias em até 24 meses, inconsistências graves), lista pesquisável por nome, CPF ou NIT, próximas aposentadorias e gráficos. O novo atendimento parte preferencialmente do CNIS: ao importar o PDF, o cadastro é preenchido com nome, CPF, NIT, nascimento e nome da mãe do extrato (dados que prevalecem sobre os digitados), restando informar o sexo; o cadastro manual continua disponível. Cada ficha guarda até 12 análises, com quadro comparativo (regra mais próxima, data e valor estimados, tempo, carência e média) e gráfico de evolução. A barra “Em atendimento” permite salvar a análise corrente na ficha a partir de qualquer aba, com conferência de CPF, NIT, nascimento e sexo para impedir a mistura de clientes.

A base de clientes fica apenas no armazenamento local do navegador, segue a opção “Guardar automaticamente” e pode ser exportada, importada (mesclando pela versão mais recente) e apagada. O arquivo exportado não é criptografado e deve ser guardado em local protegido (art. 46 da Lei 13.709/2018).

A interface segue a identidade visual Mallora: Carvão Profundo #0B0B0B, Dourado Refinado #D4AF6A, Off-white Quente #F6F3EA e Grafite #3A3A3A, com tom escurecido do dourado (#7A5C22) apenas em texto sobre fundo claro, para contraste WCAG AA.

## Inconsistências do CNIS e peças para corrigi-las

A aba **Inconsistências do CNIS** indica, em cada apontamento, a competência (mês/ano) e o vínculo exatos do problema, com o número de competências afetadas, os valores constantes do extrato quando pertinentes e, para os intervalos sem registro, os vínculos entre os quais se situam. Os indicadores do extrato são localizados pelo número sequencial do vínculo e agrupados por competência.

A aba **Peças e requerimentos** gera, a partir das inconsistências selecionadas e dos dados do cliente, cinco modelos: requerimento administrativo de acerto do CNIS ao INSS, notificação ao empregador com modelo de declaração (art. 19-B, § 4º, do Decreto 3.048/1999), recurso ordinário ao CRPS, petição inicial de ação declaratória de tempo e salários de contribuição e petição inicial de concessão de aposentadoria com pedido subsidiário de reafirmação da DER. Cada peça traz fatos com vínculo e competência, fundamentos com o dispositivo legal exato, pedidos, rol de documentos e quadro de competências; o sistema sugere o documento adequado à fase do caso, calcula o prazo do recurso e sugere o valor da causa. O texto é editável antes de imprimir, salvar em PDF ou baixar em Word (.docx). Campos não informados aparecem destacados entre colchetes e os pontos que dependem de conferência levam **, listados em quadro próprio, para revisão antes do protocolo.

## Relatório com a identidade do escritório

A aba **Relatório** traz, em “Identidade do relatório”, o nome do responsável pelo estudo, o cargo, a OAB, a cidade da assinatura, o nome do escritório e a logo. A logo Mallora, extraída da apresentação de identidade visual, é a padrão; outra logo pode ser carregada em PNG, JPG ou SVG, convertida em PNG e guardada só neste navegador. O relatório sai com a logo e o responsável no cabeçalho de cada página, rodapé com responsável, data de emissão e paginação, e bloco de assinatura ao final, tanto na impressão (ou “Salvar como PDF”) quanto no Word (.docx), gerado no navegador sem envio de dados, com os gráficos convertidos em imagem. Essas preferências são do escritório, não do cliente: ficam guardadas mesmo com “Guardar automaticamente” desligado, entram no backup completo e, no “Resetar sistema”, são apagadas, salvo se marcada a opção “Manter a identidade do relatório”.

## Advertência

Os resultados são estimativas e dependem das premissas indicadas na própria página (índices de correção, teto, salário mínimo e tabelas de IRPF vigentes). Trechos marcados com ** (dois asteriscos) devem ser conferidos na legislação antes de uso em parecer ou peça.

## Testes automatizados

A pasta `tests/` contém 57 testes executados em navegador real (Chromium, via Playwright): 24 sobre o motor de cálculo, conferidos contra a legislação citada em cada caso, 13 sobre a interface, 9 sobre a página inicial do escritório e 5 sobre a competência exata das inconsistências e o gerador de peças (cinco modelos, sugestão do documento, prazo do recurso, valor da causa, edição, exportação em Word com conferência do arquivo, impressão, persistência e saneamento do rascunho), 5 sobre o relatório com a identidade do escritório (logo, responsável, PDF, Word com cabeçalho, rodapé e gráficos, logo própria e reset) (cadastro a partir do CNIS, fichas com várias análises, comparação, salvaguardas, persistência, exportação e importação), abrangendo a leitura de PDFs do CNIS (retrato, paisagem com rotação de página, digitalizado, protegido por senha, arquivo inválido e extrato sem remunerações), o comportamento dos botões, a importação de JSON, a persistência no navegador, o botão Atualizar, a acessibilidade (axe-core, WCAG 2.1 A/AA) e o desempenho. Para executar: `npm install`, `npx playwright install chromium` e `npm test`. Os PDFs de teste, com dados fictícios, são gerados por `tools/gerar_fixtures.py` (requer reportlab). O relatório da auditoria de 08/12/2026 está em `docs/AUDITORIA.md`.

## Componentes de terceiros

O `index.html` embute o [pdf.js](https://github.com/mozilla/pdf.js) 4.10.38, da Mozilla Foundation, sob a licença Apache 2.0, utilizado exclusivamente para extrair o texto do PDF localmente.
