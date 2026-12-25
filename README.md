# Pontual

Controle de horas na web, feito para usar no celular. Os registros ficam numa planilha Google na sua própria conta. O
Pontual não tem servidor nem banco de dados, e quem desenvolve o app não tem acesso aos seus dados.

Site: <https://pontual-app.github.io/pontual/>
Privacidade: <https://pontual-app.github.io/pontual/privacy.html>

## O que ele faz

- **Lançar:** um turno por vez (Hoje > Um dia) ou um período inteiro (Hoje > Vários dias), com prévia dia a dia e os
  feriados nacionais desmarcados. Nos campos de horário, o foco passa sozinho para o próximo. Tocar num turno
  preenche o horário padrão dele, que cada pessoa pode mudar em Ajustes > Parâmetros.
- **Ver o mês:** calendário, lista ou grade, com horas, vales, dias trabalhados e conferências. Tocar num dia mostra os
  turnos dele. A semana vai de domingo a sábado.
- **Consultar:** qualquer intervalo de datas (Mês > Consulta), com filtro por turma ou atividade.
- **Gerar a folha de frequência:** do mês, em PDF ou Excel (Mês > Relatórios).
- **Calcular:** horas pagas, vale, planejamento, DSR, valor bruto aproximado e data de pagamento. Cada regra tem data de
  vigência: cada turno usa os valores da data dele, então mudar um valor não altera o que veio antes.

Há um modelo simples, só para anotar horas, e um para docente (hora-aula, planejamento, DSR e vale). Os valores em
dinheiro são aproximados e brutos, antes de INSS e IR. Confira no seu holerite.

## Como usar

1. Abra o site e entre com a sua conta Google.
2. No primeiro acesso, escolha **Começar: anotar horas** ou **Começar: docente**.
3. O Pontual cria a planilha **Pontual — Registro de Horas** no seu Drive.
4. Se quiser ver valores em dinheiro, preencha o valor da hora em **Ajustes > Parâmetros**.

Para sair ou retirar a permissão do app, use **Ajustes > Conta**. Isso não apaga a planilha.

## Folha de frequência

Em **Mês > Relatórios**:

1. Preencha os **dados do cabeçalho** (empresa, CNPJ, nome e matrícula). Eles ficam na sua planilha.
2. Escolha **como preencher os horários**:
   - **Horários reais:** a folha repete o que foi lançado.
   - **Como fui orientado:** cada período dura as horas pagas. Serve para quando a gestão pede assim, porque a folha
     calcula as horas pela entrada e pela saída.
3. Em **Como fui orientado**, ajuste um dia se precisar. O ajuste pode valer para todos os dias com os mesmos horários
   lançados. Em **Horários reais**, para mudar um horário, edite o turno.
4. Escolha o **logo** (PNG ou JPG, até 400 KB), se quiser.
5. Use **Imprimir ou salvar em PDF** ou **Baixar Excel (.xlsx)**. Os dois são gerados no seu aparelho.

A hora extra conta nos dias com 9 h ou mais trabalhadas (horário real), e é o que passa de 8 h. O modelo tem duas entradas e
saídas por dia: com três turnos, "Horários reais" abre uma terceira coluna, e "Como fui orientado" junta os dois primeiros.

O logo não vem com o app porque o código é público e o logo pertence à instituição. A imagem fica só no navegador em que
foi escolhida.

## Privacidade

- O app pede apenas o escopo `https://www.googleapis.com/auth/drive.file`, que vale para os arquivos criados ou abertos
  por ele. Ele não lê o resto do seu Drive.
- O token de acesso fica só na memória da aba. Não há client secret nem refresh token.
- O navegador guarda o identificador da planilha, a escolha de tema e o logo da folha.
- Os dados do cabeçalho da folha (empresa, nome, matrícula) ficam na sua planilha.
- Não há analytics nem rastreadores. O único script de terceiros é o Google Identity Services, usado no login.

## Limitações conhecidas

- O acesso do Google dura cerca de uma hora. Depois disso o app pede para reconectar, e recarregar a página exige
  entrar de novo.
- O login e a reconexão abrem uma janela do Google. Se o navegador bloquear popups, libere para o site.
- Enquanto o app OAuth estiver em modo **Teste**, só entram os e-mails cadastrados como usuários de teste, no máximo
  100.
- Se dois aparelhos mexerem no mesmo turno, vale a última gravação (um turno excluído pode voltar se estava sendo
  editado no outro). O mesmo turno lançado nos dois ao mesmo tempo fica duplicado; as Conferências avisam.
- Excluir um turno deixa uma linha vazia na aba Lançamentos. O app localiza o registro pelo número da linha: não apague
  nem ordene linhas na planilha enquanto o app estiver gravando.
- Um turno começa e termina no mesmo dia. Turnos que viram a meia-noite não são aceitos.
- A data de pagamento antecipa fins de semana, mas não considera feriados.
- Em Vários dias, só os feriados nacionais vêm desmarcados. Carnaval, Corpus Christi e feriados estaduais e municipais
  precisam ser desmarcados à mão.
- O cálculo do líquido (INSS, IR, holerite e ajustes) ainda não existe.
- O botão **Remover acesso** não foi testado com uma conta Google real. Se ele falhar, retire a permissão em
  <https://myaccount.google.com/connections>.
- O app não foi testado com leitor de tela nem com o modo de alto contraste do Windows.
- Planilhas atualizadas para a estrutura nova não abrem em versões anteriores do app.

## Publicar a sua cópia

### 1. Google Cloud

1. Em <https://console.cloud.google.com>, crie um projeto chamado `Pontual`.
2. Em **APIs e serviços > Biblioteca**, ative a **Google Drive API** e a **Google Sheets API**.
3. Em **Google Auth Platform** (tela de consentimento), use o nome `Pontual`, público **Externo**, modo **Teste**, e
   adicione o seu e-mail em **Usuários de teste**.
4. Em **Acesso a dados**, adicione apenas o escopo `.../auth/drive.file`.
5. Em **Clientes**, crie um cliente do tipo **Aplicativo da Web** com as **origens JavaScript autorizadas**
   `http://localhost:5500` e `https://<usuario-ou-organizacao>.github.io`. Não há URI de redirecionamento, e o client secret não é
   usado.
6. Copie o ID do cliente para `CLIENT_ID` em `src/config.js`. Esse ID é público.

### 2. GitHub Pages

1. Faça um fork do repositório.
2. Em **Settings > Pages**, escolha **GitHub Actions** como origem.
3. Cada push na `main` roda os testes e publica somente `index.html`, `privacy.html`, `assets/` e `src/`.
4. Recomendado: proteja a `main` exigindo Pull Request e o check `test`.

Em `privacy.html` e neste README, troque os links para o seu endereço.

Páginas de um mesmo usuário ou organização em `github.io` dividem a mesma origem, e com ela o armazenamento do navegador e a origem
autorizada no Google. Publique na mesma conta ou organização apenas páginas em que você confia.

## Rodar no computador

Na pasta do projeto (requer Python), execute o comando abaixo e abra <http://localhost:5500>. Use exatamente esse
endereço, que é o autorizado no Google:

```bash
python -m http.server 5500 --bind 127.0.0.1
```

## Testes

Requer Node.js 22 ou mais recente. Não há dependências para instalar. Além dos testes de cálculo e de interface, há
"travas" que reprovam o que quebra as regras de privacidade (`tests/travas.test.js`).

```bash
npm test
```

## Como é feito

HTML, CSS e JavaScript em módulos ES, sem etapa de build. O cálculo fica no JavaScript (`src/`), a interface em `src/ui/`
e a planilha guarda só os dados brutos:

| Aba | O que guarda |
|---|---|
| Lançamentos | um turno por linha |
| Atividades | o catálogo de atividades |
| Parâmetros | regras de cálculo, com data de vigência |
| Conversão de aula | tabela de horas-aula, com data de vigência |
| Relatórios | cabeçalho e opções da folha de frequência |
| Folha | horários ajustados na folha |
| Turmas | curso, unidade curricular e ID de cada turma, usados no relatório de horas em sala |

A folha em Excel é montada no navegador (`src/xlsx.js`), sem biblioteca.

## Contribuindo e segurança

Veja [CONTRIBUTING.md](CONTRIBUTING.md). Para relatar uma falha de segurança, veja [SECURITY.md](SECURITY.md).

## Licença

[MIT](LICENSE)
