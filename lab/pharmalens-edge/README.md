# WAVE-PHARMALENS-CF-01 · laboratório

Este diretório é isolado. Contém Worker e transporte experimental, uma autoridade SQL exclusiva de banco sintético e testes. As telas, os anexos legados, o design H01, Realtime, Auth, PharmaLens e Brain continuam nos contratos existentes. A escolha do provider ocorre uma vez por intenção, na autoridade. O fallback exige escolha deliberada para novas intenções na configuração transacional. Falha de uma gravação nunca dispara escrita automática em outro provider.

## Executar

- `node --test lab/pharmalens-edge/edge.test.mjs` prova a política e os fluxos do Worker e do cliente com dependências de fixture.
- `bash lab/pharmalens-edge/run-isolated.sh` exige binários PostgreSQL/PostgREST e Miniflare 4.20260730.0. Cria cluster novo no loopback e descarta-o no encerramento. O teste chama Workers via Miniflare/workerd, PostgREST real com JWT sintético, PostgreSQL real e bucket R2 emulado. A workflow de laboratório reproduz essa execução somente na branch dedicada.
- O esquema SQL fica fora da árvore de migrações e exige nome de banco e marcador de laboratório. Flags SQL e Worker devem estar desligadas por padrão. O fixture ativa as flags apenas no cluster descartável.

## Fluxo privado

O cliente usa a sessão Supabase que o chamador já possui e um identificador estável da fila offline existente. O Worker é gateway de bytes com tamanho máximo real 256 KiB. Só aceita PNG sintético em escala de cinza, até 512×512, com CRC, ordem estrutural, tamanho descomprimido, filtros, digest e ausência de chunks acessórios. O piloto reserva o digest antes da gravação. PDFs, PNG de outros perfis, documentos reais e OCR ficam fora do piloto.

A authority RPC usa JWT verificado pelo PostgREST, conta derivada da sessão, vínculo atual de pessoa e presença e janela de validade de `auth.sessions`. Exige segredo do gateway armazenado como digest na autoridade. O serviço de Storage, quando configurado, deve usar uma credencial dedicada restrita ao bucket de laboratório, emitida administrativamente. Nunca provisionar service_role para este caminho. Nenhuma chave é retornada ao cliente. A assinatura está no tráfego da sessão, e o gateway revalida após ler o conteúdo.

A primeira escrita para uma chave opaca usa criação condicional. Upload e conclusão validam SHA-256 dos bytes e reuso seguro. ACK perdido é reconciliado pela mesma intenção. Falha de leitura é negada ou produz retry. O cliente experimental se integra à fila existente por chamada de `resume`, com o mesmo ID e bytes, e não cria storage local próprio. Só o harness sintético chama esse transporte. A inclusão em Android/Web do aplicativo, incluindo Capacitor, codecs e políticas reais de CORS, depende do canário próprio.

## Catálogo e cache

A rota pública é allowlist de uma release sintética fixa com licença/proveniência declaradas. O pin DATA-ONLY é documental. Não é insumo publicável. O Worker rejeita parâmetros e cabeçalhos que tornariam a rota dependente de sessão. A chave de cache contém origem e caminho fixo por release. A publicação é consultada antes da leitura e os bytes vêm sempre do fixture pinado. Cache-Control de 30 s admite essa janela em caches já preenchidos. Ativação real exige procedimento de purge, teste CDN e aprovação da redistribuição.

## Cotas, descarte e restore

A autoridade serializa a reserva por transação e registra bytes por conta e globalmente, por mês UTC. A reserva conservadora também limita duas cópias por item no acumulado. As chamadas normais e as chamadas de reconciliação têm limites separados. O limiter do Worker complementa, sem substituir, a cota exata. O teto local não cobre consumo de outros projetos na conta. Medir baseline de uso, definir margem e manter alertas antes do canário.

Apagar o item primeiro cria tombstone e fence transacional. A reconciliação verifica e remove staging/final conforme o estado. O recibo é observação, e o fence persiste. A projeção reservada ao dono do banco permite inventariar pendências e expirados. O piloto oferece reconciliação pontual autorizada por conta/pessoa. Automação de varredura, cópias, réplicas, exportações e descarte depois da perda de vínculo exigem um executor administrativo de escopo próprio. Fazer nova varredura após atrasos do objeto para detectar gravações que acabaram depois do primeiro recibo. Ao restaurar, fechar leitura e escrita, verificar e reaplicar o fence externo atual com head antirrollback e reconferir ausência antes de liberar. O teste simula o retorno de metadados e objetos antigos e a reaplicação do fence, sem abrir o ingresso produtivo.

## Reconciliar com a publicação

1. Fixar nova main publicada e fazer diff de storage, ACL e metadados com o pin deste laboratório. Preservar a escolha de provider de todo anexo legado. Nenhuma migração em massa.
2. Validar contratos reais de Auth, RLS e perfil em banco sanitizado aprovado. Instalar a autoridade apenas após aprovação do papel definer restrito, dos grants de sessão e da estratégia de expiração. O teste atual usa uma forma sintética de auth.sessions e não replica política de inatividade/refresh do provedor.
3. Provisionar Worker e R2 em conta autorizada, bucket privado, sem DNS/rotas produtivas, com origins reais e credenciais isoladas. Verificar operações reais, rate limits, autenticação, purga e custos do piloto. Não ativar cobrança por este runbook.
4. Testar Android físico e Web em conta sintética com CORS, Wi-Fi/5G/NextDNS, troca de sessão/pessoa, revogação, modo avião, ACK perdido e reabertura. Confirmar regressão dos anexos legados e do design H01.
5. Rollback desativa novas gravações Edge na autoridade e no Worker, preserva leitura autorizada pelo provider persistido, mantém a fila atual e reconcilia staging/tombstones. Voltar a uma árvore de código não implica apagar objetos nem retirar metadados materializados. Nunca restaurar um banco sem o fence vigente.

## Reconciliação agendada após perda de vínculo

O evento scheduled do Worker possui o controle `EDGE_ADMIN_SWEEP`, desligado por padrão. O adaptador exige credenciais exclusivas da role `edge_lab_sweeper` e um segundo segredo do reconciliador. O gateway de usuário não recebe esse JWT. A role só pode chamar `vault_edge_lab_sweep`. Ela não consulta anexos diretamente, não vê usuário/pessoa e não aceita chaves de objeto fornecidas pelo cliente.

A autoridade serializa a emissão de leases com o orçamento já existente e limita a validade dos leases a 90 s. Reserva expirada é tombstonada antes da exclusão. Permissões da entidade podem desaparecer sem impedir o descarte. Item ativo só perde staging depois da expiração original da reserva, e seu objeto final é preservado. Tombstones voltam a ser verificáveis após um dia para detectar gravações tardias. Falha de provedor mantém lease para retry. Confirmação exige lease vigente, estado correspondente e ausência de cada objeto alvo. O tombstone fica retido.

Teste incremental: `bash lab/pharmalens-edge/run-isolated.sh lab/pharmalens-edge/sweeper.test.mjs`. O teste usa PostgreSQL/PostgREST reais e R2 emulado e injeta indisponibilidade no adapter. A execução no Sandbox exercita a função de reconciliação, e não um agendamento real Cloudflare. A binding e o agendamento do canário exigem aprovação própria. Nenhum executor de deleção de backups, versões externas ou réplicas está ligado a este job.

## Restauração com quarentena

O clone descartável deve começar sem ingresso e sem cron. Use conexão de dono
do banco exclusivamente no loopback com `PGDATABASE=vault_edge_synthetic_lab`
e `PGOPTIONS='-c vault.edge_synthetic_lab=on'`. Execute `node
lab/pharmalens-edge/restore.mjs close` imediatamente após a importação e antes
de disponibilizar qualquer rota. A quarentena nega operações privadas e fecha as
flags SQL. O sweeper só recebe tombstones expirados durante a quarentena.

Consulte o head vigente no controle externo ao backup e copie para o operador
`head.json` contendo dataset, generation e sha256. O manifesto cumulativo JSON
v1 contém `dataset`, `generation`, `deletions: [{owner,id}]` e
`revokedSessions: [id]`. A assinatura Ed25519 é binária sobre os bytes exatos.
Use chave pública pinada fora do backup e mantenha a chave privada no cofre do
signatário. Nunca obtenha do backup o head, a chave ou o manifesto.

Execute `node lab/pharmalens-edge/restore.mjs apply manifest.json signature.bin
public.pem head.json`. A transação restaura os fences, revoga sessões e invalida
recibos antigos inclusive para tombstones já existentes. Execute o reconciliador
com credencial restrita, após o prazo de reserva, para verificar ausência de
staging e final. Antes de liberar, consulte novamente o head externo e rode
`node lab/pharmalens-edge/restore.mjs release manifest.json signature.bin
public.pem head.json`. Head divergente ou descarte sem ACK mantém fechado.
A liberação deixa leitura e escrita desligadas para futura decisão explícita.
Perda de vínculo deve ser conciliada pela autoridade atual de pessoas e contas
antes de religar as flags. Este utilitário não administra backups, chaves ou a
infraestrutura que serializa publicação do head com a decisão de abertura.

O perfil Wrangler auditável inicia fechado e sem associação a recursos
remotos. O canário deve provisionar bindings R2 privados e rate limit
`EDGE_RATE_LIMIT`, origens autorizadas, segredos do RPC e do Storage e
configuração de cron por ambiente. Acionar a reconciliação em emulação e medir
convergência antes de propor agendamento remoto. O transporte existente oferece
`erase` e suspende a retomada se a credencial mudar entre passos. A fila
canônica continua dona dos bytes e do identificador da intenção.

## Canário pela fila real do aplicativo

Em build exclusivamente de laboratório, configure
`NEXT_PUBLIC_VAULT_EDGE_SYNTHETIC_LAB=1` e
`NEXT_PUBLIC_VAULT_EDGE_SYNTHETIC_ENDPOINT` com a origem HTTPS do gateway
sintético. Use exclusivamente Auth e perfis de teste. Abra
`/lab/edge-attachment`, selecione um perfil e enfileire o PNG fixo. A fila
Dexie existente guarda somente a intenção, conta e pessoa. O processador
revalida o escopo e remove a operação só após receber o ACK correspondente
e conferir que a operação segue idêntica. A página fica inativa sem a flag.

A suíte incremental `node --test lab/pharmalens-edge/queue.test.mjs` usa
Dexie sobre IndexedDB emulado, o handler real do Worker, autoridade e storage
de fixture. Ela perde o ACK após finalizar, reabre a base, troca de conta e
retoma a intenção original sem duplicar o objeto. A janela física e o plano
de Storage/Worker reais ainda dependem do ambiente sintético delegado.

## B2368 — escopo fechado do canário

Além da flag e do endpoint, o build isolado exige `NEXT_PUBLIC_VAULT_EDGE_SYNTHETIC_AUTH_ORIGIN` igual à origem HTTPS de `NEXT_PUBLIC_SUPABASE_URL`, e os UUIDs sintéticos exatos `NEXT_PUBLIC_VAULT_EDGE_SYNTHETIC_USER_ID` e `NEXT_PUBLIC_VAULT_EDGE_SYNTHETIC_PERSON_ID`. O gateway deve ser outra origem HTTPS. Sem todos os pins válidos, o canário permanece fechado. A confirmação do caráter sintético e isolamento da conta/projeto é responsabilidade do preflight real, não substituída por esses pins públicos. O cliente não envia tokens para outros endpoints nem enfileira em perfil diferente. A inserção do canário verifica a persistência antes de solicitar processamento. Não configure esses valores com contas ou pessoas reais. Não altera Auth, storage, pull, realtime ou escritores clínicos do produto.
