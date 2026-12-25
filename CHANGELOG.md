# Changelog

Todas as mudanças relevantes deste projeto são registradas aqui.

O formato segue o [Keep a Changelog](https://keepachangelog.com/pt-BR/1.1.0/) e o projeto usa
[versionamento semântico](https://semver.org/lang/pt-BR/).

## [Não lançado]

### Corrigido
- Turma com o mesmo curso, unidade curricular e ID de outra já cadastrada é recusada, mesmo que a outra tenha um nome antigo digitado à mão.
- Relatório de horas em sala e Consulta: o mesmo nome escrito com maiúsculas diferentes vira uma linha só.
- Linha do turno em edição estragada na planilha: o app pergunta e conserta a mesma linha, em vez de criar um turno novo e deixar a estragada lá.

## [0.4.5] - 2026-12-25

### Corrigido
- Editar um turno que já foi excluído em outro aparelho: o app sai da edição, mantém o que foi digitado e permite salvar como turno novo, em vez de pedir "Tentar de novo" sem efeito.

## [0.4.4] - 2026-12-25

Correções de gravação, carregamento, relatórios e acessibilidade, e turmas mais organizadas. A planilha não muda (continua no formato 3).

### Corrigido
- Parâmetro ou dado da folha com linha repetida na planilha: salvar de novo vale de fato, em vez de o app continuar usando o valor antigo.
- Dois aparelhos (ou duas abas) gravando ao mesmo tempo: excluir, editar ou renomear já não atinge o turno errado, e uma turma nova já não some. Excluir agora deixa a linha vazia na aba Lançamentos em vez de apagá-la.
- Se a planilha não carregar ao abrir, Mês, Período e Ajustes mostram o erro e o botão "Tentar de novo", em vez de ficar em "Carregando…" para sempre.
- Aba apagada ou renomeada na planilha, ao abrir ou ao gravar: o app diz o que aconteceu e como resolver, no lugar de "erro 400".
- Pedido ao Google sem resposta: depois de 30 segundos o app avisa e deixa tentar de novo, em vez de ficar em "Carregando…" ou "Salvando…" por minutos.
- Excel da folha e do relatório de sala: o total recalculado agora é o mesmo da tela e do PDF (três aulas de 1 h 20 min davam 3,99 em vez de 4,00). No relatório de sala, as horas aparecem com duas casas (72,00).
- O dia 20/11 só vem como feriado nacional a partir de 2024.
- Parâmetros: "0.125" é recusado, em vez de ser lido como 125.
- Folha: a hora extra não fica negativa se o limite dela for posto abaixo da jornada direto na planilha.
- Folha de frequência: o título e o rótulo "Horas no Mês" passam a ser pretos, na tela, no PDF e no Excel. Em branco, mal dava para ler.
- Botões "Editar" da folha, caixas e opções com área de toque de pelo menos 44 px.
- Leitor de tela: os links que abrem outra aba avisam isso, e o erro do nome da atividade fica ligado ao campo.
- Lista e Grade de um mês sem turnos não repetem a frase "Nenhum turno neste mês".
- Privacidade: a página passa a listar tudo o que a planilha guarda hoje.
- Meses: o título "Bruto aprox." fica alinhado com os valores, e o nome do mês na mesma linha das horas.

### Alterado
- Ajustes > Turmas: botão "Nova turma" no topo, lista compacta (recentes primeiro) e "Remover do cadastro" dentro de Editar.
- Aula em sala precisa de turma para ser salva, em Um dia e em Vários dias. Um turno antigo sem turma pede uma ao ser editado.
- Lista de turma: a unidade curricular vem primeiro, as recentes ficam no topo e as demais em "Outras turmas".
- Ajustes > Turmas: antes de remover ou de trocar o nome só no cadastro, o app diz o efeito no relatório de sala.
- O aviso de "Repetir último turno" agora começa com "Aviso: Copiado de dd/mm/aaaa".

## [0.4.3] - 2026-12-21

### Alterado
- Novo logo: um "P" com um ponto verde (o ponto batido), no lugar do relógio genérico. Escolhido por um júri de propostas; legível em 16 px e nos temas claro e escuro.
- O projeto agora mora na organização `Pontual-app` do GitHub (`Pontual-app/pontual`). O site passou para <https://pontual-app.github.io/pontual/>; o endereço antigo deixou de abrir. Seus dados não mudam: a planilha continua no seu Drive.

## [0.4.1] - 2026-12-21

Layout do dia a dia: abas do Mês mais enxutas, Hoje mais rápido e calendário mais legível. A planilha não muda (continua no formato 3).

### Alterado
- Abas do Mês mais enxutas: Dias (com Calendário, Lista e Grade), Meses e Relatórios; Conferências e Consulta ficam no menu "Mais" (que mostra quantas conferências há).
- Hoje abre no primeiro turno livre do dia, já com o horário padrão dele (o de Ajustes). O total de hoje e da semana fica acima do formulário, Salvar ganha destaque e "Cadastrar turma" fica discreto.
- Calendário: horas e somas da semana em letra maior, e todos os dias com borda, para não depender só do tom do fundo.

## [0.4.0] - 2026-12-21

Comparar meses e conferir o que foi lançado em outro aparelho. A planilha não muda (continua no formato 3).

### Adicionado
- Mês > Meses: uma linha por mês com as horas (e uma barra para comparar) e o valor bruto aproximado. Tocar no mês abre o calendário dele.

### Alterado
- Ao voltar para o app (por exemplo, do celular para o computador), ele relê a planilha sozinho e mostra o que foi lançado no outro aparelho. Não relê se houver algo digitado, uma edição em curso ou o login vencido, e no máximo uma vez por minuto.

## [0.3.3] - 2026-12-20

Ajuste pequeno em Hoje. A planilha não muda (continua no formato 3).

### Alterado
- O aviso de "Repetir último turno" deixou de parecer "Pronto": agora é um aviso azul de informação ("ℹ Copiado"), que diz de que dia veio o turno e que ainda não foi salvo.

## [0.3.2] - 2026-12-18

Atalhos para lançar mais rápido em Hoje. A planilha não muda (continua no formato 3).

### Adicionado
- "Repetir último turno" agora diz o que copiou (dia, turno, horário, atividade e turma).
- Em Hoje, "Voltar para hoje" leva o formulário de volta ao dia de hoje quando outro dia está aberto.
- Aviso antes de salvar quando o intervalo entre dois turnos do mesmo dia é de 15 min ou menos. Só pergunta: o segundo
  toque em Salvar grava.

## [0.3.1] - 2026-12-16

Turmas e relatório de horas em sala, folha no desenho do modelo em papel e correções de um mutirão de testes. Inclui o
que estava em teste desde a 0.2.1.

### Adicionado
- Turmas: cadastro com curso, unidade curricular e ID (opcional), em Ajustes > Turmas ou direto no lançamento. Na aula em
  sala a turma é escolhida numa lista; Ajustes mostra as já lançadas sem cadastro e, ao mudar uma turma, o app pergunta
  se troca também nos turnos.
- Mês > Relatórios > Horas em sala: horas por curso e unidade curricular, só aulas em sala, em horas pagas, de qualquer
  período. PDF e Excel, no desenho do modelo em papel.
- Folha de frequência por período livre: "De" e "Até" (por exemplo, 21/10 a 15/11, até 62 dias), com atalhos de mês
  inteiro e quinzenas.
- Avisos mais claros: os dias sem turma no relatório de sala e a regra da noite na tabela de conversão.
- Aviso antes de fechar, recarregar ou sair com um turno digitado e não salvo.

### Alterado
- Folha de frequência no desenho do modelo em papel: cores, "Horas no Mês" no topo (sem linha de total no rodapé), data
  por extenso e zeros visíveis.
- Atividade extra não pede turma nem local.
- Nas listas, o turno mostra a unidade curricular em destaque e o curso embaixo.
- Abrir ou recarregar o app começa sempre no Mês.
- Folha "Como fui orientado": os períodos sugeridos não se sobrepõem nem passam de 23:59, e o ajuste de um dia deixa de
  valer quando os turnos dele mudam.
- Um turno alterado ou excluído em outro aparelho não é mais sobrescrito: o app avisa. IDs repetidos ou um título de
  coluna diferente na aba Lançamentos param a operação, com a indicação do que conferir.
- Reparar planilha usa o modelo de docente só se a própria planilha mostrar isso.
- Desativar uma atividade pede confirmação. "Períodos lançados" mostra os horários e a turma de cada um.
- Planilha (schema 3): a aba Turmas ganha a coluna "ID da turma". Planilhas anteriores são atualizadas sozinhas na
  primeira abertura; só o cabeçalho muda.

### Corrigido
- Valor da hora, planejamento, DSR e vale passam a valer pela data de cada turno. Antes, o mês inteiro usava o que
  valia no dia 1: um reajuste no meio do mês era ignorado. **Se algum valor foi salvo com data no meio de um mês, o
  total daquele mês muda.** Turnos anteriores ao primeiro valor da hora ficam fora do total em reais, com aviso.
- Salvar depois de uma falha de conexão não sobrescreve o turno anterior nem cria repetidos; lançar um período insere
  linhas novas, sem escrever por cima das que já existem.
- Sair e entrar em outra conta com um pedido pendente não leva mais dados de uma para a outra.
- Linhas digitadas à mão na planilha que o app não entende não travam a abertura nem são adivinhadas: aparecem nas
  Conferências.
- Reparar planilha, migração interrompida e abas criadas pela própria pessoa.
- Vários dias: prévia antiga não é gravada, e o toque duplo não exclui um período.
- Folha: um mês inteiro escolhido em "De/Até" mostrava o mês errado no cabeçalho; no PDF de várias páginas, o total se
  repetia.
- Ajustes mantém o que foi digitado depois de um erro; textos longos e espaçamentos das telas.

### Problemas conhecidos
- Dois aparelhos gravando no mesmo instante ainda podem atingir o turno errado. Contorno: atualize da planilha antes de
  editar num segundo aparelho.
- "Desfazer" é recusado se a atividade do turno excluído foi desativada.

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
