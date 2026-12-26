# Prompt de desenvolvimento: API do portal de contratos

Este arquivo inteiro é o prompt. Ele pede a API que substitui os dados simulados do portal. A interface já existe neste repositório e define o que a API precisa responder.

## 1. Seu papel e o objetivo

Você é um engenheiro de software sênior e trabalha em par comigo. Construa a API, ligue a interface a ela e deixe tudo pronto para publicar.

Hoje o portal grava só no navegador e aceita qualquer senha. O edital exige funcionamento real, e a entrega é em **28/12/2026, até as 19h**. Prefira o simples que eu consigo explicar à banca ao sofisticado que impressiona.

## 2. Leia antes de escrever

| Arquivo | O que tirar dele |
| --- | --- |
| `docs/sobre.md` | Critérios de aceite, stack, regras e o jeito de trabalhar por etapas (seção 10) |
| `docs/CONTRATO-DA-API.md` | Cada endereço, dado enviado, resposta, erro e regra |
| `src/services/types.ts` e `src/domain/types.ts` | A interface `PortalService` e os tipos exatos |
| `src/domain/` | Regras puras, já testadas, que o servidor vai reutilizar |
| `src/services/mock/` | O comportamento de referência, incluindo mensagens e textos do histórico |
| `tests/service/portal-contract.ts` | Os testes que a API precisa passar |

Se dois arquivos discordarem, vale esta ordem: `docs/sobre.md`, este prompt, o contrato da API, a simulação. Me avise da divergência em vez de escolher calado.

## 3. Decida comigo primeiro

Estas escolhas mudam o trabalho. Antes de escrever código, mostre as tabelas do banco e me pergunte sobre as quatro, de uma vez, com a sua recomendação.

1. **Senha do usuário novo.** A tela "Usuários" cadastra nome, e-mail e perfil, sem senha, e ainda não existe tela para criá-la. Recomendo um link de ativação de uso único, com prazo de 48 horas, que o gestor copia e entrega. Ele dispensa serviço de e-mail, mas exige uma tela nova e muda a resposta de `createUser`.
2. **Onde guardar o PDF.** Recomendo uma tabela própria no PostgreSQL: entra na mesma transação do contrato e no mesmo backup. O limite é o tamanho do banco. Se a hospedagem oferecer pouco espaço, use armazenamento de objetos.
3. **Pastas.** O `docs/sobre.md` prevê `shared/`, `server/` e `web/`, mas a interface está na raiz. Recomendo criar só `server/`, importando as regras de `src/domain/`. Mover tudo a dois dias da entrega traz risco sem ganho para quem usa.
4. **Hospedagem.** Preciso saber onde o portal, a API e o banco vão ficar para publicar já na etapa de login.

## 4. Stack

- Node.js 22.18 ou mais novo, que executa TypeScript direto, sem etapa de compilação. Use apenas sintaxe que o Node remove sozinho: sem `enum` e sem propriedade no construtor.
- Fastify 5, com `@fastify/cookie` e `@fastify/multipart`.
- PostgreSQL 14 ou mais novo, driver `pg`, SQL parametrizado e migrações em arquivos `.sql`. Sem ORM.
- Zod 4, já instalado.
- `node:test` contra um PostgreSQL real, e `autocannon` para carga.

Confira na documentação da versão instalada o que não tiver certeza. Outra dependência só com justificativa. Se não houver PostgreSQL na máquina, pare e me diga. Não troque por banco em memória.

## 5. Organização

| Parte | Responsabilidade |
| --- | --- |
| Rotas | Ler o pedido, conferir o formato, chamar o serviço e responder |
| Serviços | Permissão, transação e regra de negócio |
| Consultas | SQL, e só SQL |
| `src/domain/` | Cálculo e validação, sem saber que existe servidor |

- **Não reescreva regra que já existe.** Reajuste, CNPJ, datas, limites e mensagens vêm de `src/domain/`.
- As funções puras de `src/services/mock/contract-changes.ts` montam o contrato alterado e os textos do histórico. Mova para `src/domain/` e use nos dois lados. O serviço trava o contrato, aplica a função e grava só o que mudou.
- Siga os limites do ESLint que valem para `src/` também em `server/`: complexidade 8, 3 parâmetros, 200 linhas por arquivo e 40 por função.
- Siga Clean Code e SOLID: cada arquivo com uma responsabilidade, regra escrita em um só lugar e rota que não chama consulta de contrato direto. Se um nome melhor dispensa o comentário, troque o nome. Não crie interface nem camada que só repassa a chamada.
- Código e colunas do banco em inglês. Mensagens e documentação em português. Comentário só para o motivo que o código não mostra, em uma linha.

## 6. Banco de dados

Tabelas esperadas: usuários, sessões, tentativas de entrada, fornecedores, contratos, documentos, aditivos, ocorrências e histórico.

**O banco também garante as regras**

- Número do contrato único sem diferenciar maiúscula. E-mail e CNPJ únicos.
- Término depois do início, valor maior que zero, perfil e gravidade só com os valores previstos.
- Aditivos, ocorrências e histórico só aceitam inclusão. Um gatilho recusa `UPDATE`, `DELETE` e `TRUNCATE`.
- A situação do contrato não é coluna. Ela é calculada com a data de hoje em Brasília, enviada como parâmetro da consulta.

**Tipos que costumam dar erro com o `pg`**

- `bigint` e `sum()` chegam como texto. Converta em um só lugar e falhe se passar do inteiro seguro.
- `date` chega como `Date` no fuso da máquina e pode voltar um dia. Configure o driver para devolver o texto `AAAA-MM-DD`.
- O percentual é `numeric` com 4 casas e também chega como texto.

**Índices para as telas**

- Contratos abertos por término, no geral e por fiscal.
- Busca sem acento: grave um texto já normalizado com `normalizeText` e use `pg_trgm`. Trate `%` e `_` como caracteres comuns. O resultado precisa ser igual ao de `matchesQuery`.
- Confirme cada índice com `EXPLAIN ANALYZE` sobre 50 mil contratos.

## 7. Regras de cada gravação

**Ordem das conferências:** sessão, perfil, existência do contrato, encerrado, versão e, por último, os campos.

**Concorrência**

- Contrato, aditivo e histórico entram na mesma transação.
- Leia o contrato com `SELECT ... FOR UPDATE` e só então confira a versão. Dois envios iguais aplicam o aditivo uma vez, e o segundo recebe `conflict`.
- A ocorrência não envia versão, mas também trava o contrato. Sem isso ela poderia entrar em um contrato que está sendo encerrado.
- Duas pessoas podem cadastrar o mesmo número, e-mail ou CNPJ ao mesmo tempo. A violação de unicidade de número ou e-mail vira `validation` no campo certo, nunca erro 500. Para o CNPJ, use o fornecedor que já entrou.

**Formato do pedido.** As funções de `src/domain/schemas.ts` confiam nos tipos do TypeScript, e um pedido direto à API não tem essa garantia. Testei estes casos: todos passam pela validação atual ou derrubam a função.

| Pedido | O que acontece hoje |
| --- | --- |
| Gravidade ou perfil que não existe | É aceito |
| Tipo de aditivo desconhecido | A função quebra |
| Percentual com mais de 4 casas | Calcula com 4 e guarda o número inteiro enviado |
| Texto com o caractere nulo (`\u0000`) | É aceito, e o PostgreSQL recusa depois |

Confira o formato com Zod na rota, antes das regras. Um `id` que não é número válido responde `notFound`.

**Erros.** Sempre no formato `{ kind, message, fields }` do contrato, inclusive os gerados pelo Fastify, como arquivo grande demais ou JSON quebrado. Falha interna vai para o log com o número do pedido, e a pessoa recebe um texto sem detalhe técnico.

## 8. Segurança

- **Senha:** `scrypt` assíncrono, com sal próprio por usuário e os parâmetros guardados junto do hash. Use `N=2^14, r=8, p=5`, que ocupa cerca de 16 MB por entrada. Compare em tempo constante e calcule um hash também quando o e-mail não existe.
- **Sessão:** 32 bytes aleatórios em cookie `HttpOnly`, `Secure`, `SameSite=Strict` e `Path=/`. O banco guarda só o SHA-256 do valor e o vencimento, de 8 horas. Entrar cria sempre uma sessão nova.
- **Tentativas de entrada:** limite por e-mail e endereço IP, contado no banco para valer em qualquer cópia do servidor. O limite só por IP precisa ser folgado, porque a prefeitura inteira pode sair por um único IP.
- **Origem:** toda gravação confere o cabeçalho `Origin` com o endereço do portal. Não habilite CORS.
- **Permissão dentro do SQL.** O fiscal só encontra contratos em que é o responsável, também nos totais, no PDF e na busca. O que ele não pode ver ou fazer responde `notFound`.
- **PDF:** até 15 MB, com o conteúdo começando por `%PDF-`. Ignore o tipo informado e trate o nome do arquivo antes de devolvê-lo em um cabeçalho.
- **Segredos** só em variáveis de ambiente, com um `.env.example` sem valores reais. O log nunca registra senha, cookie nem conteúdo do PDF.

## 9. Ligar a interface

1. Crie `src/services/http/`, que implementa `PortalService` com `fetch` e transforma respostas em `ServiceError`. Falha de rede, resposta 5xx ou resposta que não é JSON vira `connection`.
2. Troque a implementação em `src/services/portal.ts`. Nenhuma tela deve mudar por causa disso.
3. Em `next.config.ts`, encaminhe `/api/*` para a API com `rewrites`. Assim o cookie fica no mesmo endereço e não há CORS. Teste o envio de um PDF de 15 MB por esse caminho.
4. `GET /api/session` sem ninguém conectado responde 200 com o JSON `null`. Confira que o corpo não sai vazio.
5. Retire da interface o que deixa de ser verdade: "use qualquer senha" na entrada, a frase "Nada do que for digitado sai deste navegador" no rodapé e os avisos do README.
6. Corrija dois defeitos que passam a importar com rede e sessão reais:
   - Quando a sessão termina, o formulário de contrato perde o que foi digitado, embora a mensagem prometa continuar.
   - Se a busca de fornecedor falha, as opções antigas ficam na lista, e Enter pode escolher o fornecedor errado.

## 10. Testes

- Rode `describePortalService` contra a API, com as mesmas verificações da simulação. A sessão fica no cookie, então o cliente de teste precisa guardá-lo e enviar `Origin`. Cada `createPortal()` espera dados recém-criados.
- Popule o banco com `buildSeed(today)`, que já cobre as bordas de prazo. Os contratos de exemplo têm só o nome do arquivo, então gere um PDF pequeno para cada um.
- O teste de usuário novo entra logo após o cadastro. Ajuste esse teste ao que decidirmos sobre a senha.
- Os testes de tela mexem no `sessionStorage` em `tests/e2e/support.ts`. Adapte para o banco de teste.

Acrescente o que a simulação não consegue provar:

- Dois aditivos com a mesma versão, enviados ao mesmo tempo, geram um só.
- Ocorrência e encerramento simultâneos nunca deixam registro depois do encerramento.
- Falha no meio da transação não deixa contrato sem histórico.
- O banco recusa alterar ou apagar o histórico.
- O fiscal não acessa contrato alheio nem pelo endereço do PDF.
- Arquivo de texto renomeado para `.pdf` é recusado.
- "Hoje" é a data de Brasília com o servidor em UTC, às 23h30 de Brasília.
- Cada linha da tabela da seção 7 responde `validation`.

## 11. Escala

- Servidor sem estado: sessão, tentativas e arquivos ficam fora da memória do processo.
- Conexões com limite, tempo máximo por consulta e encerramento que termina os pedidos em andamento.
- `GET /health` confere o banco.
- Meça a lista, a busca, o painel e um aditivo com 50 mil contratos e 200 conexões. Informe a máquina, a mediana, o p99, os erros e o que não foi medido. Não invente número.

## 12. Ordem do trabalho

| Etapa | Resultado |
| --- | --- |
| 1 | Decisões da seção 3, migrações, dados de exemplo e testes das restrições |
| 2 | Entrada, sessão e permissões, com a interface ligada e **publicada** |
| 3 | Consulta: painel, lista, busca, contrato, fornecedores e fiscais |
| 4 | Cadastro e alteração com PDF |
| 5 | Aditivos, encerramento e ocorrências |
| 6 | Usuários e senha |
| 7 | Carga, README, `docs/CONTRATO-DA-API.md` atualizado e revisão final |

Trabalhe como a seção 10 do `docs/sobre.md` descreve: rode os testes, mostre o resultado real, explique o caminho do pedido e pare até eu confirmar. **Não faça commit nem push.** Sugira a mensagem, e eu faço.

Se o tempo apertar, corte do fim: o que não pode faltar são as cinco funcionalidades do edital, funcionando e publicadas.

## 13. Pronto significa

- `npm run lint`, `npm run typecheck`, `npm test` e `npm run test:e2e` passam com a API real.
- Os critérios de aceite da seção 4 do `docs/sobre.md` foram conferidos um a um.
- Alguém instala do zero seguindo só o README, incluindo banco, migrações e dados de exemplo.
- Existe um usuário de teste para cada perfil. As senhas não estão no repositório.
- O que ficou incompleto ou não foi testado está escrito no README.

## Comece assim

Leia os arquivos da seção 2. Depois me mostre as tabelas, as quatro decisões da seção 3 com a sua recomendação e as divergências que encontrou. Só escreva código depois da minha resposta.
