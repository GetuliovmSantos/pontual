# Segurança

O Pontual não tem servidor: os dados ficam na planilha Google de cada pessoa, e o app só pede a permissão `drive.file`.
Mesmo assim, se você achar uma falha, queremos saber antes de ela ser divulgada.

## Como relatar

Use o relato **privado** do GitHub: aba **Security** do repositório > **Report a vulnerability**
(<https://github.com/GetuliovmSantos/pontual/security/advisories/new>). Não abra uma issue pública com os detalhes.

Conte o que você viu, como reproduzir e o que isso permitiria fazer. Não inclua dados pessoais de verdade.

## O que vale como falha

- Um jeito de ler ou gravar dados fora da planilha da própria pessoa.
- Token de acesso, planilha ou dados saindo do navegador para outro endereço que não seja o Google.
- Script de terceiros ou conteúdo injetado na página (XSS), ou enfraquecimento do `Content-Security-Policy`.
- Segredo, chave ou arquivo pessoal publicado no repositório.

## O que o projeto garante hoje

Cada item abaixo tem um teste automático em `tests/travas.test.js`: só endereços do Google no código e no CSP, escopo OAuth
somente `drive.file`, token só em memória, nenhum `innerHTML` ou `eval`, nenhum arquivo de planilha ou chave versionado.

## Versões com correção

Corrigimos na versão mais recente. O site se atualiza sozinho e avisa quem está com uma versão antiga aberta.
