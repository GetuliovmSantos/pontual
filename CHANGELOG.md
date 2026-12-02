# Changelog

Todas as mudanças relevantes deste projeto são registradas aqui.

O formato segue o [Keep a Changelog](https://keepachangelog.com/pt-BR/1.1.0/) e o projeto usa
[versionamento semântico](https://semver.org/lang/pt-BR/).

## [Não lançado]

### Adicionado
- Estrutura inicial do repositório.
- Login com Google (escopo `drive.file`), token somente em memória e tela de reconexão.
- Criação e localização da planilha "Pontual — Registro de Horas" no Drive do usuário.
- Perfis iniciais "Genérico" e "SENAI (docente)", com parâmetros com vigência.
- Registro de turnos: lançar, editar e excluir, com data, turno, entrada, saída, atividade e
  observação.
- Validação de data, horários, sobreposição e turno repetido no dia; aviso para turno com mais de 6h.
- Cálculo de horas pagas por turno (conversão de aula e hora-aula noturna), vale por dia, planejamento,
  DSR, bruto e data de pagamento, com parâmetros que respeitam a data de vigência.
- Resumo do dia e do mês na tela, a partir dos parâmetros da planilha.
- Interface em abas: Hoje, Mês e Ajustes, com sub-abas e endereço próprio em cada uma.
- Visão mensal em lista (celular) e grade (tela larga), com conferências do mês.
- Tema claro, escuro ou automático, com paleta do azul-marinho da planilha e contraste conferido por teste.
- "Repetir último turno" e última atividade usada já selecionada.
- Começar de novo: arquiva a planilha atual (sem apagar) e cria outra; reparar planilha; aviso quando a
  planilha some do Drive.
- Ajustes: cadastrar e ativar/desativar atividades; editar parâmetros (valor-hora, planejamento, DSR, vale,
  hora-aula noturna) e a tabela de conversão de aula, sempre com data de vigência e sem apagar o histórico.
- Ajustes: ver outras planilhas do Pontual no Drive, escolher qual usar (vale em todos os aparelhos),
  arquivar e restaurar.
- Ao trocar de aba ou sub-aba, a página volta ao topo.
- Lançar por período: em Hoje > Período, escolha a atividade, as datas, os dias da semana e um ou mais
  horários; o app mostra a prévia dia a dia (feriados nacionais já vêm desmarcados), lança tudo de uma vez
  e permite excluir o período inteiro depois.
- Revisão dos textos da interface: horários escritos como "07:10 a 12:30" e frases mais diretas.
