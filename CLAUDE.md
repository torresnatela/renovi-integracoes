# CLAUDE.md

## Custo de Neon e Vercel
O Neon cobra por hora de banco acordado: ele só dorme após 5 min sem nenhuma consulta, e uma consulta periódica basta para pagar o mês inteiro (~US$ 19/mês por banco no tamanho mínimo). Ao criar ou mudar código, sem sacrificar funcionalidade:
- **Não consulte o banco só para ver se há trabalho.** Processe a fila no momento em que o item entra (`after()`/`waitUntil`, sinal em memória) e deixe a varredura periódica só como rede de segurança, de preferência a cada 30 min ou mais. Se um prazo de negócio exigir varredura frequente, diga o custo ao usuário antes.
- **Checagem de saúde (Docker, monitor externo, load balancer) não consulta o banco a cada batida.** Confirme o banco na subida e depois responda sem ele.
- **Telas que se atualizam sozinhas** param com a aba escondida e atualizam ao voltar.
- **Cron novo:** use a menor frequência que atende à regra e junte horários; cada cron de 1 min são ~43 mil execuções/mês na Vercel e um banco que nunca dorme.
- **Banco novo:** comece em 0,25 CU, com máximo baixo e suspensão automática ligada. Prefira um database num projeto Neon existente a um projeto novo sempre ligado.
- **Cópias (branches) do Neon:** apague a do preview quando o PR fechar; acima de 10 por projeto cada uma custa US$ 1,50/mês. Apagar exige o ok do usuário.
- **Tabelas de log** nascem com prazo de retenção.
