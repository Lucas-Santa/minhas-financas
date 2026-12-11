# Minhas Finanças

Painel de finanças pessoais 100% no navegador: dashboard do mês, saídas por dia, gastos por tag, histórico, transações, orçamento, contas, faturas de cartão, metas, importação de extratos (CSV do Nubank, OFX de qualquer banco) e backup.

**Privacidade:** os dados ficam em `data.enc` no branch `dados`, criptografados com AES-256-GCM (chave derivada da senha por PBKDF2-SHA256, 600 mil iterações). Sem a senha o arquivo é ilegível. A descriptografia acontece só no navegador.

Publicado com GitHub Pages (arquivos estáticos, sem build).

**Sincronização:** o site lê e grava o `data.enc` pela API do GitHub com um token (também criptografado, em `token.enc`). Cada item guarda a hora da última edição, então alterações feitas em aparelhos diferentes são mescladas sem perda. `tools/cofre.py` abre e fecha o arquivo no mesmo formato.
