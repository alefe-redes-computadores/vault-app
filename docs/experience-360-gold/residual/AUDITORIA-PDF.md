# Integridade do PDF original e da cópia autenticada

O manifesto anterior registra o PDF renderizado no laboratório, com 484035 bytes e SHA-256 `d53d0d52acc86b3d82b74794ee3414f5c9d413c94a0ea3dae37ba75932a39a66`.

A cópia materializada a partir do mesmo item entregue ao Guardian, com 509002 bytes, tem SHA-256 `76fc10576d715d05207e7beaee616bfc100856f74f26db4373e6933f4c1cb3eb`. Seus primeiros 484035 bytes são idênticos ao arquivo original inteiro. Após esse prefixo, a cópia contém uma atualização incremental com objeto `/Subtype /application#2Fc2pa`. O texto extraído pelo pdftotext é idêntico e as quatro páginas renderizadas pelo pdftoppm a 100 dpi são idênticas pixel a pixel. Esta verificação atribui a diferença aos bytes adicionados na cópia entregue. Ela não valida a assinatura criptográfica C2PA.

Preservar ambos os hashes e o manifesto anterior como evidências distintas. Nenhum arquivo anterior foi substituído.
