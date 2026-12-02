# Pontual

Controle de horas na web. Os seus registros ficam numa planilha Google, na sua própria conta:
não há servidor nem banco de dados, e o desenvolvedor não tem acesso a eles.

> Em desenvolvimento. O passo a passo de configuração (Google Cloud, OAuth, GitHub Pages) e as
> limitações conhecidas entram na etapa `docs/readme-e-deploy`, antes da versão `0.1.0`.

## Configurar o Google Cloud

1. Em <https://console.cloud.google.com>, crie um projeto chamado `Pontual`.
2. Em **APIs e serviços > Biblioteca**, ative a **Google Drive API** e a **Google Sheets API**.
3. Em **Google Auth Platform** (tela de consentimento), use o nome `Pontual`, público
   **Externo**, modo **Teste**, e adicione o seu e-mail em **Usuários de teste**.
4. Em **Acesso a dados**, adicione apenas o escopo `.../auth/drive.file`.
5. Em **Clientes**, crie um cliente do tipo **Aplicativo da Web** com as **origens JavaScript
   autorizadas** `http://localhost:5500` e `https://<seu-usuario>.github.io`. Não há URI de
   redirecionamento, e o client secret não é usado.
6. Copie o ID do cliente para `CLIENT_ID` em `src/config.js`.

## Testar localmente

Na pasta do projeto (requer Python), execute o comando abaixo e abra <http://localhost:5500>:

```bash
python -m http.server 5500 --bind 127.0.0.1
```

## Testes

Requer Node.js 22 ou mais recente. Não há dependências para instalar.

```bash
npm test
```

## Contribuindo

Veja [CONTRIBUTING.md](CONTRIBUTING.md).

## Licença

[MIT](LICENSE)
