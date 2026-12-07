# Pontual

Controle de horas na web, feito para usar no celular. Os registros ficam numa planilha Google na sua própria conta. O
Pontual não tem servidor nem banco de dados, e quem desenvolve o app não tem acesso aos seus dados.

Site: <https://getuliovmsantos.github.io/pontual/>
Privacidade: <https://getuliovmsantos.github.io/pontual/privacy.html>

## O que ele faz

- Lança turnos um a um (Hoje > Um dia) ou um período inteiro de uma vez (Hoje > Vários dias), com prévia dia a dia e os
  feriados nacionais desmarcados.
- Mostra o mês em calendário, lista ou grade, com horas, vales, dias trabalhados e conferências.
- Monta a folha de frequência do mês (Mês > Relatórios), com o cabeçalho, o logo e as horas e a hora extra de cada dia, para
  imprimir ou salvar em PDF e para baixar em Excel (.xlsx). O logo é escolhido no aparelho e fica só no navegador: o código é
  público e o logo pertence à instituição.
- Consulta qualquer intervalo de datas (Mês > Consulta), com filtro por turma ou atividade.
- Calcula horas pagas, vale, planejamento, DSR, valor bruto aproximado e data de pagamento. Cada regra tem data de
  vigência, então mudar um valor não altera os meses anteriores.
- Tem um modelo simples, só para anotar horas, e um modelo para docente (hora-aula, planejamento, DSR e vale).

Os valores em dinheiro são aproximados e brutos, antes de INSS e IR. Confira no seu holerite.

## Como usar

1. Abra o site e entre com a sua conta Google.
2. No primeiro acesso, toque em **Começar a anotar minhas horas**. Quem é docente marca **Sou docente**.
3. O Pontual cria a planilha **Pontual — Registro de Horas** no seu Drive.
4. Se quiser ver valores em dinheiro, preencha o valor da hora em **Ajustes > Parâmetros**.

Para sair ou retirar a permissão do app, use **Ajustes > Conta**. Isso não apaga a planilha.

## Privacidade

- O app pede apenas o escopo `https://www.googleapis.com/auth/drive.file`, que vale para os arquivos criados ou abertos
  por ele. Ele não lê o resto do seu Drive.
- O token de acesso fica só na memória da aba. Não há client secret nem refresh token.
- O navegador guarda o identificador da planilha e a escolha de tema.
- Não há analytics nem rastreadores. O único script de terceiros é o Google Identity Services, usado no login.

## Limitações conhecidas

- O acesso do Google dura cerca de uma hora. Depois disso o app pede para reconectar, e recarregar a página exige
  entrar de novo.
- O login e a reconexão abrem uma janela do Google. Se o navegador bloquear popups, libere para o site.
- Enquanto o app OAuth estiver em modo **Teste**, só entram os e-mails cadastrados como usuários de teste, no máximo
  100.
- Se dois aparelhos editarem o mesmo registro, vale a última gravação. Dois lançamentos feitos ao mesmo tempo podem
  passar na validação de sobreposição.
- Evite editar ou excluir registros em dois aparelhos ao mesmo tempo. O app localiza o registro pelo número da linha:
  se outro aparelho apagar uma linha nesse intervalo, a alteração pode atingir o registro errado.
- Um turno começa e termina no mesmo dia. Turnos que viram a meia-noite não são aceitos.
- A data de pagamento antecipa fins de semana, mas não considera feriados.
- Em Vários dias, só os feriados nacionais vêm desmarcados. Carnaval, Corpus Christi e feriados estaduais e municipais
  precisam ser desmarcados à mão.
- O cálculo do líquido (INSS, IR, holerite e ajustes) ainda não existe.
- O botão **Remover acesso** não foi testado com uma conta Google real. Se ele falhar, retire a permissão em
  <https://myaccount.google.com/connections>.
- O app não foi testado com leitor de tela nem com o modo de alto contraste do Windows.

## Publicar a sua cópia

### 1. Google Cloud

1. Em <https://console.cloud.google.com>, crie um projeto chamado `Pontual`.
2. Em **APIs e serviços > Biblioteca**, ative a **Google Drive API** e a **Google Sheets API**.
3. Em **Google Auth Platform** (tela de consentimento), use o nome `Pontual`, público **Externo**, modo **Teste**, e
   adicione o seu e-mail em **Usuários de teste**.
4. Em **Acesso a dados**, adicione apenas o escopo `.../auth/drive.file`.
5. Em **Clientes**, crie um cliente do tipo **Aplicativo da Web** com as **origens JavaScript autorizadas**
   `http://localhost:5500` e `https://<seu-usuario>.github.io`. Não há URI de redirecionamento, e o client secret não é
   usado.
6. Copie o ID do cliente para `CLIENT_ID` em `src/config.js`. Esse ID é público.

### 2. GitHub Pages

1. Faça um fork do repositório.
2. Em **Settings > Pages**, escolha **GitHub Actions** como origem.
3. Cada push na `main` roda os testes e publica somente `index.html`, `privacy.html`, `assets/` e `src/`.
4. Recomendado: proteja a `main` exigindo Pull Request e o check `test`.

Em `privacy.html` e neste README, troque os links para o seu endereço.

Páginas de um mesmo usuário em `github.io` dividem a mesma origem, e com ela o armazenamento do navegador e a origem
autorizada no Google. Publique na mesma conta apenas páginas em que você confia.

## Rodar no computador

Na pasta do projeto (requer Python), execute o comando abaixo e abra <http://localhost:5500>. Use exatamente esse
endereço, que é o autorizado no Google:

```bash
python -m http.server 5500 --bind 127.0.0.1
```

## Testes

Requer Node.js 22 ou mais recente. Não há dependências para instalar.

```bash
npm test
```

## Como é feito

HTML, CSS e JavaScript em módulos ES, sem etapa de build. O cálculo fica no JavaScript (`src/`), a interface em `src/ui/`
e a planilha guarda só os dados brutos, nas abas Lançamentos, Atividades, Parâmetros, Conversão de aula, Relatórios,
Folha e Turmas.

## Contribuindo

Veja [CONTRIBUTING.md](CONTRIBUTING.md).

## Licença

[MIT](LICENSE)
