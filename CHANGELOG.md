# Changelog

Todas as mudanças relevantes deste projeto são registradas aqui.

O formato segue o [Keep a Changelog](https://keepachangelog.com/pt-BR/1.1.0/) e o projeto usa
[versionamento semântico](https://semver.org/lang/pt-BR/).

## [Não lançado]

### Adicionado
- Mês > Relatórios: "Baixar Excel (.xlsx)" gera a folha de frequência do mês no aparelho, com o cabeçalho, o logo, as
  fórmulas de horas e de hora extra e o espaço das assinaturas. O arquivo não passa por nenhum servidor.
- Nos campos de horário, ao terminar de digitar (por exemplo, 07:10) o foco passa sozinho para o campo seguinte, depois
  de uma pequena pausa.
- Mês > Relatórios: folha de frequência do mês, com um dia por linha, entradas e saídas, horas trabalhadas, hora extra
  (a partir de 9 h no dia, o que passa de 8 h) e total. Imprime ou salva em PDF pela janela de impressão do navegador.
- Dados do cabeçalho (empresa, CNPJ, nome, matrícula) guardados na aba Relatórios da planilha.
- Dois modos para os horários da folha: "Horários reais" ou "Como fui orientado", em que cada período dura as horas
  pagas. Cada dia pode ser ajustado, inclusive para todos os dias com os mesmos horários lançados.
- Logo da folha (PNG ou JPG) escolhido no aparelho e guardado só no navegador (o código é público e o logo é da instituição).

### Alterado
- Mês > Grade: tocar numa linha abre os detalhes do dia logo abaixo (turnos, "Editar" e "+ Lançar neste dia"), em vez de
  ir direto para o lançamento. Tocar de novo fecha.
- Detalhes do dia na Grade e na Lista, em tela larga: os turnos ficam lado a lado e ocupam a linha toda.
- A semana passa a ir de domingo a sábado em todo o app: calendário, Lista, total da semana em Hoje, atalho "Esta semana"
  da Consulta e a ordem dos dias em Vários dias.

### Corrigido
- Mês > Relatórios no celular: a página inteira rolava para o lado por causa de um texto invisível da tabela; o dia aparece
  abreviado ("ter, 01/12"), e o formulário de ajuste abre acima da tabela, na largura da tela, em vez de dentro dela.

### Alterado
- Mês > Calendário: ao tocar num dia com turnos, a tela desce até o painel do dia; dia sem turno só fica marcado. Em tela
  larga, o painel fica ao lado do calendário. Saiu o link "Lançar um turno" (o "+ Lançar neste dia" e a aba Hoje já levam lá).
- "Ver detalhes" do resumo do mês tem cara de botão, com seta. As setas do mês estão centralizadas.
- Ícone da página (favicon) e cor do navegador no celular.
- O calendário do mês começa no domingo (domingo a sábado), e o total de cada linha segue essa semana.
- Links que levam a outra tela ou página (por exemplo, "Lançar um turno" e "Ver o mês") têm a cara dos botões.
- Espaçamento dentro das seções recolhidas dos Relatórios.
- A planilha ganha as abas Relatórios, Folha e Turmas, para os relatórios do fim do mês. Planilhas já criadas recebem as
  abas na primeira abertura, sem alterar o que já existe (schema 2).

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
