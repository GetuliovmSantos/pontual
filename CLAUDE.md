# Pontual

Controle de horas web, 100% estático (GitHub Pages), em HTML + CSS + JavaScript (ES modules).
Cada usuário guarda os dados numa planilha Google na própria conta; o desenvolvedor não tem acesso.
A lógica de cálculo vive em JavaScript; a planilha guarda dados brutos.

## Restrições não negociáveis
- Sem backend, banco de dados ou serviço pago.
- Escopo OAuth apenas `https://www.googleapis.com/auth/drive.file`.
- Sem client secret e sem refresh token; access token só em memória.
- Nunca commitar direto na `main`.

Antes de qualquer tarefa, leia `_local/jason.md` e `_local/claude.md`.
Ao terminar uma tarefa, atualize `_local/claude.md`.
