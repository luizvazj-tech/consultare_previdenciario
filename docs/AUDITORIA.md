# Relatório de auditoria técnica e jurídica do Sistema de Apuração e Planejamento Previdenciário

Data da auditoria: 08/12/2026. Objeto: `index.html` (versão publicada 2026-12-07.12) e versão corrigida 2026-12-08.1. Convenção: o sinal ** indica ponto que depende de confirmação em fonte oficial antes de uso em parecer ou peça.

## I – Síntese

A auditoria submeteu o sistema a 37 testes automatizados executados em navegador real, dos quais 16 falharam na versão publicada. As falhas revelaram cinco defeitos de conformidade jurídica no motor de cálculo, um parâmetro desatualizado (tábua de mortalidade do IBGE, substituída em 27/11/2026), um erro de base de cálculo no imposto de renda do contribuinte individual com livro-caixa e deficiências de robustez, persistência e acessibilidade. Todos foram corrigidos, e a versão 2026-12-08.1 passa nos 37 testes. **A nota global atribuída à versão corrigida é 9,1**, contra 6,5 da versão publicada, com as ressalvas da seção V, que indicam os pontos ainda pendentes de confirmação e as limitações conhecidas.

## II – Fato: metodologia

O código foi lido integralmente, e cada regra de cálculo foi confrontada com o dispositivo legal que lhe dá fundamento. Os parâmetros numéricos foram conferidos em fonte primária ou oficial: o teto de R$ 8.475,55, o piso de R$ 1.621,00 e as faixas progressivas do empregado constam do art. 2º e do Anexo II da Portaria Interministerial MPS/MF nº 13/2026; a tabela mensal do IRPF e o redutor de R$ 312,89 e de R$ 978,62 − 0,133145 × rendimento constam do art. 3º-A da Lei 9.250/1995, incluído pela Lei 15.270/2025; a série do INPC de janeiro de 2025 a outubro de 2026 foi conferida com o caderno de índices do IBGE de outubro de 2026, sem divergência; as expectativas de sobrevida foram conferidas com as Tábuas Completas de Mortalidade do IBGE de 2024 e de 2025.

A suíte de testes (pasta `tests/`) compõe-se de 24 testes do motor, com valores esperados calculados à mão a partir da lei, e de 13 testes de interface. Os casos de borda incluem CNIS vazio, extrato sem remunerações, vínculos sobrepostos, lacunas internas e externas aos vínculos, datas inexistentes (31/02), vínculo com data fim anterior ao início, nascimento futuro, valores extremos (negativos, nulos, não numéricos, infinitos e acima de R$ 1 milhão), teto e piso do benefício, PDF em paisagem com rotação de página, PDF digitalizado, PDF protegido por senha e arquivo que não é PDF. Um teste de propriedades gera 300 segurados aleatórios e verifica, em cinco categorias de contribuição, que nenhum benefício fica fora do intervalo entre piso e teto, que não há valores não numéricos e que o demonstrativo de datas futuras é crescente. A acessibilidade foi aferida com axe-core nas normas WCAG 2.1 A e AA, em todas as abas.

## III – Direito: defeitos encontrados e correções

**1. Correção monetária sem a variação do mês da competência.** O fator de correção começava no mês seguinte ao da competência. O art. 29-B da Lei 8.213/1991 determina a correção mês a mês pela variação integral do INPC, e o art. 33 do Decreto 3.048/1999 fixa o período "a partir da primeira competência do salário-de-contribuição que compõe o período básico de cálculo" "até o mês anterior ao do início do benefício". A correção passou a incluir a variação do próprio mês. O efeito típico é uma elevação da média em torno de 0,5%. ** (conferir a prática da tabela mensal de fatores de atualização publicada pelo INSS)

**2. Competências abaixo do salário mínimo após a EC 103/2019.** O sistema as incluía na média e no tempo, e, em sentido oposto, excluía da carência as competências anteriores à emenda com valor inferior ao mínimo. O art. 195, § 14, da Constituição, incluído pela EC 103/2019, o art. 29 da própria emenda e o art. 19-E, caput, do Decreto 3.048/1999 limitam a exclusão às competências a partir de 13/11/2019 e a estendem expressamente à "qualidade de segurado", à "carência", ao "tempo de contribuição" e ao "cálculo do salário de benefício". O motor passou a aplicar a regra a partir da competência 11/2019 em todos esses efeitos e a contar normalmente as competências anteriores. Em caso de teste (segurada com doze competências de R$ 800,00 em 2022), a data da aposentadoria passou de 10/02/2032 para 09/02/2033 e a média subiu de R$ 4.904,80 para R$ 4.983,69. ** (marco inicial na competência 11/2019, inteira)

**3. Regras de transição aplicadas a quem se filiou depois da emenda.** Os arts. 15, 16, 17, 18 e 20 da EC 103/2019 destinam-se ao segurado filiado ao RGPS até a data de entrada em vigor da emenda; para os filiados depois dela, o art. 19 exige 65 anos de idade e 20 anos de tempo de contribuição (homem) ou 62 anos e 15 anos (mulher), com a carência de 180 contribuições do art. 25, II, da Lei 8.213/1991. O sistema não tinha o art. 19 e aplicava o art. 18 a todos, o que, para o homem filiado depois de 13/11/2019, antecipava a aposentadoria com apenas 15 anos de contribuição. O art. 19 foi implementado, com coeficiente do art. 26, §§ 2º e 5º, e as regras de transição passaram a exigir filiação anterior à emenda. O CNIS vazio passou a ser tratado como nova filiação.

**4. Art. 18 sem o requisito de tempo.** O art. 18, II, da EC 103/2019 exige 15 anos de contribuição, e o sistema verificava apenas as 180 contribuições de carência, que podem somar menos de 5.475 dias quando há vínculos iniciados ou encerrados no curso do mês. O requisito de tempo foi acrescentado.

**5. Competência corrente.** A remuneração já lançada no CNIS para o mês corrente entrava na média, mas não no tempo nem na carência. Passou a contar para ambos, sem duplicar a média.

**6. Tábua de mortalidade desatualizada.** O fator previdenciário do art. 17 (art. 29, §§ 7º a 9º, da Lei 8.213/1991) usava a Tábua IBGE 2024. O art. 29, § 8º, manda usar a tábua completa de mortalidade do IBGE, média nacional única para ambos os sexos; a Tábua 2025 foi divulgada em 27/11/2026 e eleva a sobrevida aos 60 anos de 22,6 para 22,7 anos e aos 65 anos de 18,8 para 18,9 anos. O sistema passou a escolher a tábua pela data do benefício, com a Tábua 2025 para datas a partir de 01/12/2026. ** (vigência a partir de 1º de dezembro do ano de divulgação)

**7. Redutor do IRPF do contribuinte individual com livro-caixa.** O redutor do art. 3º-A da Lei 9.250/1995 incide conforme os "rendimentos tributáveis" mensais, e o sistema o calculava sobre o rendimento já diminuído das despesas de livro-caixa, que são dedução da base (art. 6º da Lei 8.134/1990 **). Passou a usar o rendimento bruto como referência do redutor, mantendo o livro-caixa como dedução. Com R$ 7.000,00 de rendimento e R$ 2.000,00 de despesas, o imposto mensal passou de zero para R$ 99,24.

**8. MEI com atividade mista.** A opção "misto" usava 16%, percentual de presunção do transporte de passageiros (art. 15, § 1º, II, "a", da Lei 9.249/1995 **), sem relação com a atividade mista de comércio e serviços. Passou a usar a média ponderada de 8% (art. 15, caput) e 32% (art. 15, § 1º, III, "a") com a premissa, exibida na tela, de receita metade de cada natureza, isto é, 20%. ** (o cálculo correto exige a segregação efetiva das receitas)

**9. Robustez, persistência e acessibilidade.** Datas inexistentes eram convertidas para o mês seguinte (31/02/2006 virava 03/03/2006) e passaram a ser rejeitadas; vínculos com data fim anterior ao início distorciam a união de intervalos e passaram a ser desconsiderados e apontados como inconsistência de gravidade alta; o nascimento futuro passou a ser recusado com aviso; a importação de JSON alterava parte dos dados antes de falhar e passou a ser validada e atômica; os dados se perdiam ao recarregar a página e passaram a ser guardados automaticamente no próprio navegador, com opção de desativar e de apagar, sem envio a terceiros; nomes de vínculo com "&" apareciam com escape duplo; a área de arrastar o PDF tinha controle interativo aninhado, violação grave de acessibilidade, corrigida; campos de tabelas e gráficos receberam nomes acessíveis.

## IV – Resultado: notas por critério

| Critério | Peso | Antes | Depois | Fundamento da nota |
|---|---|---|---|---|
| Conformidade jurídica dos cálculos | 3 | 6,5 | 9,0 | Defeitos 1 a 5 corrigidos e cobertos por testes; restam as limitações da seção V |
| Parâmetros e séries oficiais | 1 | 8,0 | 9,5 | Tabelas 2026, INPC até 10/2026 e Tábua 2025 conferidos em fonte oficial |
| Tributação (IRPF, INSS, MEI) | 1 | 7,5 | 9,0 | Redutor do CI e presunção do MEI misto corrigidos; MEI calculado mensalmente, e não no ajuste anual |
| Leitura do CNIS (PDF e texto) | 1 | 8,0 | 8,5 | Retrato, paisagem rotacionada e erros cobertos; testada apenas com PDFs sintéticos |
| Robustez e tratamento de erros | 1 | 6,0 | 9,0 | Datas, valores extremos, JSON e 300 perfis aleatórios sem falha |
| Testes automatizados | 1 | 0,0 | 9,5 | 37 testes em navegador real, com integração contínua no GitHub |
| Interface e acessibilidade | 1 | 7,0 | 9,0 | Zero violações graves ou críticas no axe-core; sem teste com leitor de tela |
| Persistência e privacidade | 0,5 | 5,0 | 9,0 | Guarda local opcional, apagável, sem servidor |
| Desempenho | 0,5 | 9,0 | 9,5 | Simulação média abaixo de 150 ms; relatório completo abaixo de 4 s |
| Documentação e rastreabilidade legal | 1 | 8,0 | 9,0 | Base legal no código, no relatório e neste documento |
| **Nota global ponderada** | | **6,5** | **9,1** | |

A nota é atribuída pelo próprio auditor que implementou as correções, o que recomenda revisão independente por profissional da área antes de uso do sistema como fundamento de parecer.

## V – Pontos a confirmar e limitações conhecidas

O descarte de contribuições do art. 26, § 6º, da EC 103/2019 não é aplicado, de modo que o sistema não simula a exclusão de salários que reduzam a média, admitida desde que mantido o tempo mínimo, nem o seu efeito sobre o coeficiente **. O direito adquirido às regras anteriores à emenda, resguardado pelo art. 3º da EC 103/2019, não é apurado, e o segurado que preenchia os requisitos até 13/11/2019 deve ser examinado à parte. Não há cálculo de aposentadoria especial, da pessoa com deficiência (LC 142/2013) ou do professor (art. 15, § 3º, e art. 16, § 2º, da EC 103/2019), nem conversão de tempo especial em comum até 13/11/2019 (art. 25, § 2º). A tábua do IBGE para benefícios a partir de 01/12/2027 não existe ainda, e o sistema mantém a última conhecida, o que afeta apenas o fator previdenciário do art. 17 **. Teto e mínimo futuros são supostos constantes em termos reais. O MEI é tributado pela tabela mensal, ao passo que a parcela tributável do lucro integra o ajuste anual da declaração **. A retenção de 11% pela empresa tomadora de serviços do contribuinte individual (art. 4º da Lei 10.666/2003) não é simulada. Recolhimentos em atraso não incluem juros e multa (art. 45-A da Lei 8.212/1991). A presunção de recolhimento do empregado sem remuneração lançada (art. 33, § 5º, da Lei 8.212/1991) é opção do usuário e não dispensa a prova do vínculo **. Por fim, a leitura do PDF foi testada com extratos sintéticos que reproduzem o leiaute do Meu INSS, e convém validá-la com um extrato real anonimizado.

## VI – Conclusão

Corrigidos os defeitos apontados, o sistema atende às regras da EC 103/2019, da Lei 8.213/1991, da Lei 8.212/1991 e da legislação do imposto de renda vigente em dezembro de 2026, dentro do escopo declarado, e conta com suíte de testes que impede o retorno dos defeitos. A nota global de 9,1 depende da manutenção anual dos parâmetros (tabelas de janeiro, INPC mensal e tábua do IBGE de dezembro) e da confirmação dos pontos marcados com **.

** Ponto que depende de confirmação em fonte oficial (legislação, ato normativo ou publicação do órgão competente) antes de uso em parecer ou peça.
