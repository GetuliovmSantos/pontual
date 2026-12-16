# Changelog

Todas as mudanças relevantes deste projeto são registradas aqui.

O formato segue o [Keep a Changelog](https://keepachangelog.com/pt-BR/1.1.0/) e o projeto usa
[versionamento semântico](https://semver.org/lang/pt-BR/).

## [Não lançado]

### Mudanças de regra (mutirão de testes)
- Folha "Como fui orientado": os períodos sugeridos não se sobrepõem, e o ajuste de um dia deixa de valer quando os turnos dele mudam.
- Um período sugerido em "Como fui orientado" nunca passa de 23:59.
- Reparar planilha usa o modelo de docente só se a própria planilha mostrar isso.
- Um turno alterado ou excluído em outro aparelho não é mais sobrescrito: o app avisa. IDs repetidos ou um título de
  coluna diferente na aba Lançamentos param a operação, com a indicação do que conferir.

### Corrigido (mutirão de testes)
- Salvar depois de uma falha de conexão não sobrescreve o turno anterior nem cria repetidos; lançar um período insere
  linhas novas, sem escrever por cima das que já existem.
- Sair e entrar em outra conta com um pedido pendente não leva mais dados de uma para a outra.
- Linhas digitadas à mão na planilha que o app não entende não travam a abertura nem são adivinhadas: aparecem nas
  Conferências.
- Reparar planilha, migração interrompida e abas criadas pela própria pessoa.
- Vários dias: prévia antiga não é gravada, e o toque duplo não exclui um período.
- Ajustes mantém o que foi digitado depois de um erro; Excel e telas com textos longos.

### Alterado
- Nas listas, o turno mostra a unidade curricular em destaque e o curso embaixo; o ID só aparece para desempatar.
- Relatório de horas em sala no desenho do modelo em papel.
- Espaçamentos: botões, cartões e listas que encostavam um no outro, a começar por Relatórios.
- Folha de frequência no desenho do modelo em papel: cores, "Horas no Mês" só no topo (sem linha de total no rodapé), data por extenso e zeros visíveis.
- Aula em sala: a turma é escolhida numa lista, com o botão "Cadastrar turma" (curso, UC e ID; o nome da turma sai deles); atividade extra não pede turma nem local.
- Abrir ou recarregar o app começa sempre no Mês.
- Vários dias: "Períodos lançados" mostra os horários e a turma de cada um.
- Desativar uma atividade pede confirmação.
- Aviso antes de fechar, recarregar ou sair com um turno digitado e não salvo.

### Adicionado
- Hoje: numa aula em sala com turma ainda sem cadastro, dá para informar curso e unidade curricular ali mesmo.
- Ajustes > Turmas lista as turmas já lançadas sem cadastro e pede confirmação antes de remover.
- Avisos mais claros: os dias sem turma no relatório de sala e a regra da noite na tabela de conversão.

### Corrigido
- Valor da hora, planejamento, DSR e vale passam a valer pela data de cada turno. Antes, o mês inteiro usava o que
  valia no dia 1: um reajuste no meio do mês era ignorado. **Se algum valor foi salvo com data no meio de um mês, o
  total daquele mês muda.** Turnos anteriores ao primeiro valor da hora ficam fora do total em reais, com aviso.
- O aviso de turnos sem valor da hora diz o mês, e o convite para informar o valor aparece também no modelo simples.
- Folha de frequência: um mês inteiro escolhido em "De/Até" mostrava no cabeçalho o mês aberto no app, e não o do período.
- Turmas: se o Google falhasse no meio da troca de nome, "Tentar de novo" agora termina a troca nos turnos.
- "Trocar nos outros turnos", ao editar um turno, também atualiza o nome no cadastro da turma.

### Adicionado
- Mês > Relatórios > Horas em sala: relatório de horas por curso e unidade curricular, só aulas em sala, em horas pagas
  (com a conversão de aula), de qualquer período. Imprime ou salva em PDF e baixa em Excel. As horas de turnos sem turma
  cadastrada aparecem na linha "Sem curso cadastrado", com aviso para cadastrar em Ajustes > Turmas.

### Adicionado
- Ajustes > Turmas: cadastro de cada turma com curso, unidade curricular (obrigatórios) e ID da turma (opcional). O nome da
  turma é o texto de "Turma ou local" dos turnos, que passa a sugerir primeiro as turmas cadastradas.
- Ao mudar o nome de uma turma (em Ajustes ou ao editar um turno), o app pergunta se troca também nos outros turnos que
  tinham o nome antigo, mostrando quantos são.

### Alterado
- Planilha (schema 3): a aba Turmas ganha a coluna "ID da turma". Planilhas anteriores são atualizadas sozinhas na primeira
  abertura; só o cabeçalho muda, as linhas ficam como estão.

### Corrigido
- PDF da folha com mais de uma página: a linha de total aparece só no fim, e não repetida no rodapé de cada página.

### Adicionado
- Folha de frequência por período livre: escolha "De" e "Até" (por exemplo, 21/10 a 15/11, até 62 dias) em Mês >
  Relatórios, com atalhos de mês inteiro e quinzenas. O cabeçalho mostra "Período", o total vira "Total do período" e o
  arquivo do Excel leva as datas no nome. A conta (horas pagas, hora extra por dia) é a mesma do mês.

## [0.2.1] - 2026-12-15

Confirmação antes de salvar e correções de uso.

### Adicionado
- Antes de salvar, o app pergunta quando algo parece erro: data longe de hoje ou de outro ano, turno marcado que não combina
  com o horário (ex.: Tarde às 07:10, o que pode mudar o pagamento) e turno ou dia de 12 h ou mais. Um segundo toque em
  "Confirmar e salvar" grava; o app nunca bloqueia.
- "Desfazer" depois de excluir um registro (só enquanto a tela não muda; nada fica guardado no navegador).

### Corrigido
- Folha: o ajuste de um dia passa a guardar os turnos que existiam; se um turno for excluído depois, o ajuste antigo não é
  mais aplicado ao dia que sobrou (aparece como desatualizado).
- Depois de salvar um turno de outro mês, o Mês passa a mostrar o mês dele, em vez de o turno parecer ter sumido.
- A mensagem "Salvo" some ao começar outro lançamento.
- Mensagem de horário sobreposto diz a partir de que hora dá para lançar; falhas do Google mostram texto curto e a orientação
  de tentar de novo sem repetir o turno.

## [0.2.0] - 2026-12-08

Folha de frequência do mês, em PDF e Excel.

### Adicionado
- Mês > Relatórios: folha de frequência com um dia por linha, entradas e saídas, horas trabalhadas, hora extra (a partir
  de 9 h no dia, o que passa de 8 h) e total. Imprime ou salva em PDF e baixa em Excel (.xlsx), tudo no aparelho.
- Dois modos para os horários: "Horários reais", com cada turno como foi lançado (com três turnos no dia, há uma terceira
  coluna), ou "Como fui orientado", em que cada período dura as horas pagas e pode ser ajustado.
- Dados do cabeçalho (empresa, CNPJ, nome, matrícula) guardados na planilha; logo (PNG ou JPG) escolhido no aparelho e
  guardado só no navegador.
- Tocar num turno preenche o horário padrão, sem apagar um horário digitado; cada pessoa define o seu em Ajustes >
  Parâmetros.
- Nos campos de horário, o foco passa sozinho para o campo seguinte. Ícone da página.

### Alterado
- A planilha ganha as abas Relatórios, Folha e Turmas (schema 2). Planilhas já criadas recebem as abas na primeira
  abertura, sem alterar o que existe. Versões anteriores do app não abrem uma planilha atualizada.
- A semana vai de domingo a sábado em todo o app.
- Mês > Calendário: tocar num dia com turnos desce até o painel do dia; em tela larga, o painel fica ao lado.
- Mês > Grade e Lista: tocar num dia abre os detalhes ali mesmo, com os turnos lado a lado em tela larga.
- Em Um dia, o Turno vem antes da Entrada. Links de ação com cara de botão.

### Corrigido
- Avisos de "salvo" não acompanham a pessoa para outra tela.
- Tela de erro com "Sair e entrar de novo"; "Reparar" recria as atividades do modelo certo; textos mais claros.

## [0.1.1] - 2026-12-05

### Adicionado
- "Turma ou local" sugere as turmas já anotadas.
- Botão "Tentar de novo" quando o login do Google não carrega.

### Corrigido
- Com o app aberto de um dia para o outro, a data passa para o novo dia. Se já havia algo digitado, a data fica como
  estava e o app avisa.

## [0.1.0] - 2026-12-04

Primeira versão. Horas, vale e valor bruto aproximado; o líquido fica para uma versão futura.

### Adicionado
- Login com Google usando só o escopo `drive.file`, com o token apenas em memória. Os registros ficam na planilha
  "Pontual — Registro de Horas", criada no Drive de quem usa.
- Primeiro acesso em um botão, com um modelo para anotar horas e outro para docente (hora-aula, planejamento, DSR e vale).
- Lançamento de um turno por vez ou de um período inteiro, com prévia dia a dia, feriados nacionais desmarcados e opção de
  excluir o período. Editar, excluir e "Repetir último turno".
- Validação de data, horários, sobreposição e turno repetido no dia, com aviso para turnos acima de 12 h.
- Mês em calendário, lista ou grade, com resumo, totais por semana e conferências.
- Consulta de qualquer intervalo de datas, com atalhos de semana, mês e quinzena e filtro por turma ou atividade.
- Cálculo de horas pagas, vale, planejamento, DSR, bruto aproximado e data de pagamento, respeitando a data de vigência de
  cada regra.
- Ajustes para atividades, parâmetros, tabela de conversão de aula, aparência (claro, escuro ou automático) e conta
  ("Sair" e "Remover acesso").
- Gestão da planilha: escolher entre as planilhas do Pontual, arquivar, restaurar, reparar e começar de novo sem apagar a
  anterior.
- Acessibilidade: uso por teclado, mensagens anunciadas ao leitor de tela, link "Pular para o conteúdo" e suporte ao alto
  contraste do sistema.
- Aviso de versão nova com o botão "Atualizar", e a versão no rodapé.
- Página de privacidade e publicação pelo GitHub Pages.

### Limitações conhecidas
- Veja a lista no [README](README.md#limitações-conhecidas). "Remover acesso" não foi testado com uma conta Google real.
