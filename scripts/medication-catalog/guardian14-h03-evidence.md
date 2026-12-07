# H03 — Cimegripe: evidência e escopo de reparo

Registro exato **143810272**, CIMED INDUSTRIA S.A. A consulta de catálogo confirmou que o produto ativo está sem apresentações e sem vínculos de substâncias. O registro antigo 143810057 não é fundido nem desativado.

- [Rotulagem Anvisa, documento 35309456](https://consultas.anvisa.gov.br/api/consulta/medicamento/1/25351828440202027/rotulo/P/35309456?Authorization=Guest): páginas 6 e 9, conferidas visualmente, sustentam 1438102720019 (10 cápsulas duras) e 1438102720035 (20 cápsulas duras), com paracetamol 400 mg, maleato de clorfeniramina 4 mg e cloridrato de fenilefrina 4 mg por cápsula.
- [Bula CIMED 102004-B](https://bula.cimedremedios.com.br/009/001/006/006/102004/102004-B.pdf), p.2: composição confirmada. Menciona também embalagem de 100 cápsulas; o identificador completo desta apresentação não foi confirmado visualmente, portanto não inserido.
- [FDA UNII V1Q0O9OJ9Z](https://precision.fda.gov/uniisearch/srs/unii/V1Q0O9OJ9Z): sinonímia do maleato de clorfenamina/clorfeniramina. Usar a substância canônica existente, não criar outra.
- [CIMED cápsulas](https://cimedremedios.com.br/remedio/cimegripe-2/): registro 143810272, informado como isento de prescrição. Esta informação é do fabricante e não autoriza regra regulatória global por substância. O modelo atual de catálogo não possui campo específico para isenção comprovada da apresentação. Não registrar como receita comum ou reclassificar apresentações não verificadas. A integração regulatória permanece bloqueada até representação explícita, fonte regulatória e testes.

SQL preparado para aplicação controlada e idempotente depois da homologação; não é uma migração automática. Exige identidade única, substâncias ativas e ausência de conflito. Não modifica registros clínicos nem receita pessoal. A apresentação efetivamente adquirida continua dependendo de confirmação documental do usuário; não se deduz pelo nome ou pela concentração isolada.
