# Changelog

Todas as mudanças relevantes deste projeto são registradas aqui.

O formato segue o [Keep a Changelog](https://keepachangelog.com/pt-BR/1.1.0/) e o projeto usa
[versionamento semântico](https://semver.org/lang/pt-BR/).

## [Não lançado]

### Adicionado
- Mês > Relatórios: folha de frequência do mês, com um dia por linha, entradas e saídas, horas trabalhadas, hora extra (a
  partir de 9 h no dia, o que passa de 8 h) e total. Imprime ou salva em PDF e baixa em Excel (.xlsx), tudo no aparelho.
- Dados do cabeçalho (empresa, CNPJ, nome, matrícula) guardados na planilha.
- Dois modos para os horários da folha: "Horários reais" ou "Como fui orientado", em que cada período dura as horas
  pagas. Cada dia pode ser ajustado, inclusive para todos os dias com os mesmos horários lançados.
- Logo da folha (PNG ou JPG) escolhido no aparelho e guardado só no navegador.
- Nos campos de horário, ao terminar de digitar o foco passa sozinho para o campo seguinte, depois de uma pequena pausa.
- Ícone da página e cor do navegador no celular.
- Folha, "Horários reais": cada turno aparece com a sua entrada e saída; num mês com três turnos no mesmo dia, há uma
  terceira coluna. O ajuste manual de horários existe só em "Como fui orientado".
- A regra da hora extra aparece na tela dos relatórios.
- Tocar num turno preenche o horário padrão (manhã 08:00 a 12:00, tarde 13:00 a 17:00, noite 18:45 a 21:45), sem apagar um
  horário digitado. Em Um dia, o Turno passou para antes da Entrada.
- Ajustes > Parâmetros > Horários dos turnos: cada pessoa define o horário padrão de manhã, tarde e noite.

### Corrigido
- Folha: ajuste que sobrou de um dia sem turno não entra mais nas horas e vira aviso.
- Avisos de "salvo" não acompanham a pessoa para outra tela; os horários dos turnos digitados não se perdem quando há erro.
- Tela de erro com "Sair e entrar de novo"; "Reparar" recria as atividades do modelo certo; textos mais claros.
- PDF da folha de frequência: as linhas de assinatura voltaram, e a página sai sem a data, o endereço e o número que o
  navegador acrescentava.

### Alterado
- A planilha ganha as abas Relatórios, Folha e Turmas (schema 2). Planilhas já criadas recebem as abas na primeira
  abertura, sem alterar o que existe.
- A semana vai de domingo a sábado em todo o app.
- Mês > Calendário: ao tocar num dia com turnos, a tela desce até o painel do dia. Em tela larga, o painel fica ao lado.
- Mês > Grade: tocar numa linha abre os detalhes do dia, em vez de ir direto para o lançamento.
- Detalhes do dia na Grade e na Lista, em tela larga, com os turnos lado a lado.
- Saiu o link "Lançar um turno" do Mês: "+ Lançar neste dia" e a aba Hoje levam ao mesmo lugar.
- Links de ação e "Ver detalhes" têm a cara dos botões; setas do mês centralizadas.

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
