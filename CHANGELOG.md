# Changelog

Todas as mudanças relevantes deste projeto são registradas aqui.

O formato segue o [Keep a Changelog](https://keepachangelog.com/pt-BR/1.1.0/) e o projeto usa
[versionamento semântico](https://semver.org/lang/pt-BR/).

## [Não lançado]

### Adicionado
- Mês > Consulta: horas, bruto aproximado, vales e dias entre duas datas quaisquer, com atalhos de semana, mês e
  quinzena e filtro por turma ou atividade.
- Telas mais enxutas no celular: topo compacto, navegador de mês em uma linha, textos mais curtos, dias da semana em
  sete botões, sub-abas dos Ajustes em grade e parâmetros recolhidos em uma linha cada.
- Aviso de versão nova, com o botão "Atualizar": o app confere ao abrir, ao voltar para a aba e a cada 30 minutos.
- No resumo do mês, o número em destaque mostra só as horas dos turnos; o planejamento aparece à parte, o total com ele
  fica em "Ver detalhes" e os valores em dinheiro são marcados como aproximados.
- Acessibilidade: o foco do teclado acompanha cada ação, as mensagens são anunciadas uma vez pelo leitor de tela, link
  "Pular para o conteúdo", título da página por aba, motivo escrito ao lado de botão desabilitado e suporte ao alto
  contraste do sistema.
- Ajustes > Conta: "Sair" (com a opção de esquecer a planilha e o tema em computador compartilhado) e "Remover acesso",
  que retira a permissão do Pontual na conta Google sem apagar a planilha.
- Quem volta no mesmo navegador é recebido com "Olá de novo!".
- Em Ajustes > Planilha, "Outras planilhas", "Reparar" e "Começar de novo" ficam recolhidos em "Avançado".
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
- Primeiro acesso em um botão ("Começar a anotar minhas horas"), com "Sou docente" para ligar hora-aula, planejamento,
  DSR e vale. O modelo simples não mostra vale, pagamento nem separação entre aula e outras atividades.

### Alterado
- Mês > Lista: uma linha por dia (dia, quantos turnos, total, vale e as turmas); tocar abre os turnos ali mesmo.
- Mês > Lista: as turmas do dia são separadas por "|", porque o nome pode ter vírgula.
- Mês > Grade: tocar em qualquer ponto da linha abre o dia.
- Mês > Grade: só os dias com turno; cada célula mostra o horário, a turma (ou atividade) e as horas; o próprio dia abre
  o lançamento.
- O app abre no Mês, que passa a ser a primeira aba; "Hoje", onde se lançam os turnos, vem em segundo.
- Página de privacidade redesenhada: resumo em três pontos, o que o Pontual pode e não pode acessar, o que fica no
  navegador e como sair, remover o acesso e apagar os dados. Ela também respeita o tema escolhido.
- O aviso de turno longo só aparece acima de 12 h e mostra a duração; turnos normais não geram aviso.
- Horas aparecem como "8 h 20 min". Quando as horas contadas diferem das trabalhadas, o app mostra as duas e o motivo
  ("5 h 20 min trabalhadas, contam como 6 h (tabela de conversão de aula)").
- Resumo do mês mostra só as linhas das regras ligadas; a mensagem do valor da hora leva direto a Ajustes > Parâmetros.
- Parâmetros novos passam a valer a partir do dia 1 do mês por padrão. Nomes mais simples ("Valor da hora", "Aula em sala",
  "Outra atividade", "Ver o dia", "Um dia" e "Vários dias").
- "Excluir" diz qual registro será excluído. A tela Conferências explica o que é conferido.
- Telas de entrada em coluna estreita e centralizada. O login diz, em três linhas, onde as horas ficam, quem vê e o que o app
  não lê. No primeiro acesso, dois cartões lado a lado ("Anotar horas de trabalho" e "Docente") com uma linha cada.
- Quando a planilha some, a tela vira "Não encontramos a sua planilha", com "Procurar de novo" em destaque e a opção de
  começar uma nova logo abaixo.
- A confirmação mostra o que foi salvo ("Salvo na planilha: 07/12/2026, 10:00 a 18:20"). O dia continua o mesmo depois de
  salvar, para lançar vários turnos no mesmo dia; quem troca de dia é a pessoa.
- Um só campo de data na aba Um dia (saiu o "Ver o dia").
- "Repetir último turno" copia também a observação.
- Total da semana (segunda a domingo) na aba Um dia e a soma de cada semana na lista do Mês.
- "Turma ou local" no lugar de "Observação": aparece em cada dia do Mês e pode ser informado em Vários dias.
- Mês no celular: calendário compacto (segunda a domingo) com as horas de cada dia, "✓" nos dias com vale e o total de cada
  semana. Tocar num dia mostra os turnos dele logo abaixo, com "Editar" e "+ Lançar neste dia". Setas, Home e End movem o dia.
- Faixa de resumo no topo do mês: total de horas, valor bruto estimado (com o valor da hora), turnos, dias trabalhados e dias
  com vale, com "Ver detalhes" para o resumo completo.
- A lista do mês mostra só os dias com turno, agrupados por semana; os dias vazios viram uma linha só. A grade passa a
  aparecer como opção apenas em tela larga.
- O rodapé mostra a versão e a data da última mudança (por exemplo, "v0.1.0-beta.1 · atualizado em 02/12/2026"), para saber
  se a tela é a mais nova. O CI reprova o PR que muda o app sem subir a versão.

### Corrigido
- Em Vários dias, o formulário volta ao começo depois de lançar o período (antes os campos continuavam preenchidos).
- A mensagem de período lançado conta os turnos mostrados na prévia e usa singular e plural ("1 turno lançado").
- "Começar de novo" sempre cria uma planilha nova com o modelo escolhido, mesmo havendo outra planilha ativa.
- "Usar esta" vale também nos aparelhos que já tinham a planilha antiga guardada no navegador.
- "Reparar planilha" recria só o que falta: não sobrescreve cabeçalhos existentes nem renomeia abas suas.
- Dois pedidos com acesso expirado ao mesmo tempo não pedem popup duas vezes nem descartam o acesso renovado.
- Sem internet, a mensagem aparece em português. Se algo foi gravado mas a tela não atualizou, o app avisa.
- Tipo e "Ativa" digitados à mão na planilha são reconhecidos sem diferenciar maiúsculas e acentos.
- Valores como "1,234.56" são recusados em vez de virarem outro número.
- Valor inválido não abre o popup do Google; excluir um período já apagado não diz que apagou zero turnos.
