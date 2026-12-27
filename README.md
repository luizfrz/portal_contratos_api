<p align="center">
  <img alt="" src="https://raw.githubusercontent.com/luizfrz/portal_contratos/main/public/logo.png" width="120" />
</p>

<h1 align="center">API do portal de contratos</h1>

<p align="center">
  As regras, a segurança e os dados do portal da prefeitura.
</p>

<p align="center">
  <a href="https://portal-contratos-prefeitura.vercel.app"><strong>Abrir o portal</strong></a> ·
  <a href="https://github.com/luizfrz/portal_contratos">Repositório da interface</a>
</p>

<p align="center">
  <img alt="Node.js" src="https://img.shields.io/badge/Node.js-22-5FA04E?logo=nodedotjs&logoColor=white" />
  <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white" />
  <img alt="Fastify" src="https://img.shields.io/badge/Fastify-5-000000?logo=fastify&logoColor=white" />
  <img alt="PostgreSQL" src="https://img.shields.io/badge/PostgreSQL-14%20ou%20mais-4169E1?logo=postgresql&logoColor=white" />
  <img alt="Zod" src="https://img.shields.io/badge/Zod-4-3E67B1?logo=zod&logoColor=white" />
  <img alt="ESLint" src="https://img.shields.io/badge/ESLint-10-4B32C3?logo=eslint&logoColor=white" />
  <img alt="Neon" src="https://img.shields.io/badge/Neon-Banco-00A67D?logo=neon&logoColor=white" />
  <img alt="Podman" src="https://img.shields.io/badge/Podman-Banco%20local-892CA0?logo=podman&logoColor=white" />
  <img alt="Vercel" src="https://img.shields.io/badge/Vercel-Hospedagem-000000?logo=vercel&logoColor=white" />
</p>

API e banco de dados do portal da Prefeitura de Serra Clara (fictícia), que acompanha contratos públicos do cadastro ao encerramento. A interface fica em outro repositório, [`portal_contratos`](https://github.com/luizfrz/portal_contratos).

## O que a API faz

- **Controle de acesso:** confere a sessão e o perfil em cada pedido. O fiscal só recebe os contratos dele.
- **Cadastro de contratos:** valida os campos, reconhece o PDF pelo conteúdo e guarda o arquivo no banco.
- **Aditivos e reajustes:** grava o contrato, o aditivo e o histórico juntos, ou não grava nada.
- **Alertas de vencimento:** calcula os prazos de até 30, 60 e 90 dias pela data de Brasília.
- **Painel e busca:** soma os contratos ativos e procura sem diferenciar acento nem maiúscula.
- **Também:** ocorrências, encerramento, assinatura do PDF, empresas e usuários.

## Como funciona

```mermaid
flowchart LR
  gestor([Gestor]) --> portal
  fiscal([Fiscal]) --> portal
  subgraph vercel [Vercel]
    portal["Portal<br/>Next.js e React"] -->|"/api"| api["API<br/>Fastify"]
  end
  api --> banco[("PostgreSQL<br/>Neon")]
```

O navegador nunca chama a API direto: o portal repassa os pedidos que começam com `/api`. Só a API acessa o banco.

### O caminho de um pedido

```mermaid
flowchart LR
  portal([Portal]) --> origem{"Gravação veio<br/>do portal?"}
  origem -->|Não| recusa[Recusa]
  origem -->|Sim| sessao{"Sessão e perfil<br/>permitem?"}
  sessao -->|Não| recusa
  sessao -->|Sim| formato{"Dados<br/>válidos?"}
  formato -->|Não| recusa
  formato -->|Sim| regra["Regra de negócio<br/>em uma transação"]
  regra --> banco[(PostgreSQL)]
```

Se algo falhar no meio da transação, nada é gravado.

## Como instalar

Precisa do Node.js 22.18 ou mais novo e do PostgreSQL 14 ou mais novo, com suporte a ICU. Os testes rodaram no PostgreSQL 17.

**1. Crie o banco.** Se já tem um PostgreSQL, pule para o passo 2. Com Podman, ou trocando `podman` por `docker`:

```bash
podman run -d --name portal-db \
  -e POSTGRES_USER=portal -e POSTGRES_PASSWORD=troque-esta-senha -e POSTGRES_DB=portal \
  -p 127.0.0.1:5432:5432 -v portal-db-data:/var/lib/postgresql/data \
  docker.io/library/postgres:17
```

**2. Instale as dependências e crie o arquivo de configuração.**

```bash
npm install
cp .env.example .env
```

**3. Ajuste o `.env`.** Ele fica fora do Git.

| Variável | O que é |
| --- | --- |
| `DATABASE_URL` | Usuário, senha e nome do seu banco |
| `PORTAL_ORIGIN` | Endereço que a pessoa abre no navegador, como `http://localhost:3000`. Gravações vindas de outro são recusadas |
| `SEED_PASSWORD` | Senha de todos os usuários de exemplo. Escolha uma |

**4. Crie as tabelas, grave os exemplos e ligue a API.**

```bash
npm run db:migrate
npm run db:seed
npm start
```

Já tinha a API instalada? Rode `npm run db:migrate` de novo a cada atualização, antes de ligá-la.

A API fica em <http://127.0.0.1:3333>. Confira com `curl http://127.0.0.1:3333/health`, que responde `{"status":"ok"}`.

**5. Ligue a interface**, na pasta `portal-virgente`. O README dela explica como. Entre com:

| Perfil | E-mail | Senha |
| --- | --- | --- |
| Gestor | `gestor@serraclara.test` | A de `SEED_PASSWORD` |
| Fiscal | `fiscal@serraclara.test` | A de `SEED_PASSWORD` |

Depois de reiniciar o computador, ligue o banco de novo com `podman start portal-db`.

## Publicar na Vercel

A API e a interface são dois projetos na Vercel, um para cada repositório. O banco fica no [Neon](https://neon.com).

**1. Prepare o banco.** Crie um projeto no Neon com PostgreSQL 17, na região São Paulo, a mesma das funções. Em **Connect**, copie o endereço de conexão. Ele pode vir com `-pooler`: a API usa a conexão direta de qualquer forma.

Na pasta da API, crie o arquivo `.env.neon`, que fica fora do Git:

```bash
DATABASE_URL='postgresql://...'
SEED_PASSWORD='uma-senha-só-para-a-demonstração'
```

Depois crie as tabelas e grave os exemplos:

```bash
npm run neon:migrate
npm run neon:seed
```

O `.env` continua apontando para o seu banco local.

**2. Importe este repositório na Vercel** e cadastre as variáveis antes de publicar:

| Variável | Valor |
| --- | --- |
| `DATABASE_URL` | O mesmo endereço do passo 1 |
| `PORTAL_ORIGIN` | O endereço de produção da interface, como `https://seu-portal.vercel.app` |
| `PORTAL_SECRET` | Um texto aleatório, gerado com `openssl rand -hex 32`. Use o mesmo na interface |

Não cadastre `SEED_PASSWORD`, `HOST` nem `PORT`. Confira em `https://sua-api.vercel.app/health`.

**3. Importe a interface**, com `API_URL` igual ao endereço de produção da API e o mesmo `PORTAL_SECRET`. Se o endereço dela ficar diferente do que está em `PORTAL_ORIGIN`, corrija a variável e publique a API de novo, senão a entrada é recusada.

A cada migração nova, rode `npm run neon:migrate` antes de publicar a API.

**4. Teste o bloqueio de senha.** Erre a senha do fiscal cinco vezes em uma rede e entre com a senha certa por outra, como a do celular. Se a segunda também for bloqueada, o IP real não está chegando: confira o `PORTAL_SECRET` nos dois projetos. Sem ele, todos podem contar como um IP só, e cinco erros de qualquer pessoa bloqueiam aquele e-mail para todos por 15 minutos.

**Tenha um segundo gestor** com um e-mail que não apareça na tela de entrada. Cinquenta erros vindos de endereços diferentes ainda bloqueiam um e-mail, e o de demonstração é público.

## Comandos

| Comando | O que faz |
| --- | --- |
| `npm start` | Liga a API |
| `npm run dev` | Liga a API e reinicia a cada mudança no código |
| `npm run db:migrate` | Aplica as migrações que faltam. Pode ser repetido |
| `npm run db:seed` | Grava os dados de exemplo. Só aceita um banco vazio |
| `npm run neon:migrate` e `npm run neon:seed` | Fazem o mesmo no banco do Neon, com o `.env.neon` |
| `npm test` | Roda todos os testes, por HTTP e em um PostgreSQL real |
| `npm run test:requests` | Roda só a validação das requisições e a segurança |
| `npm run test:server` | Liga a API de teste usada pelos testes de tela da interface |
| `npm run lint` | Confere o estilo e os limites de tamanho e complexidade |
| `npm run typecheck` | Confere os tipos |

O `npm test` cria um banco temporário no mesmo servidor e o apaga no fim, sem tocar nos seus dados. O usuário de `DATABASE_URL` precisa poder criar bancos.

## Dados de exemplo

São 5 usuários, 15 fornecedores e 34 contratos fictícios, cada contrato com um PDF. Os prazos são calculados a partir do dia em que você roda o `db:seed`, para haver contratos vencidos e perto do vencimento.

## As tabelas

```mermaid
erDiagram
  suppliers ||--o{ contracts : "fornece"
  users ||--o{ contracts : "fiscaliza"
  users ||--o{ sessions : "entra com"
  contracts ||--o| documents : "tem o PDF"
  contracts ||--o{ amendments : "muda por"
  contracts ||--o{ occurrences : "recebe"
  contracts ||--o{ history_entries : "registra"
  contracts ||--o{ document_signatures : "é assinado em"
  users {
    text email
    text role "gestor ou fiscal"
    text password_hash
  }
  suppliers {
    text cnpj
    text name
  }
  contracts {
    text number
    bigint value_in_cents
    date start_date
    date end_date
    integer version
  }
  amendments {
    text type "prazo, valor ou reajuste"
    text justification
  }
  document_signatures {
    bytea document_sha256
  }
```

O desenho mostra só os campos principais. Aditivos, ocorrências, histórico e assinaturas também guardam quem os registrou. À parte, `sign_in_attempts` conta as senhas erradas.

## O que o banco garante

Estas regras valem mesmo que o código da API tenha um erro:

- Número de contrato, e-mail e CNPJ não se repetem. O número não diferencia maiúscula de minúscula.
- O término é depois do início, e o valor é maior que zero.
- Perfil, tipo de aditivo e gravidade só aceitam os valores previstos.
- Aditivos, ocorrências, histórico e assinaturas só aceitam inclusão. Alterar ou apagar é recusado.
- Uma empresa com contrato não pode ser apagada.
- O SHA-256 de cada PDF é calculado pelo próprio banco, e cada pessoa assina o mesmo PDF uma vez só.

A pessoa apagada recebe uma data em `deleted_at` e perde o acesso, mas a linha fica no banco. Os aditivos, as ocorrências e o histórico precisam continuar mostrando quem os registrou.

A situação do contrato (ativo, vencido ou encerrado) não é gravada. Ela depende da data de hoje em Brasília e é calculada em cada consulta.

As tabelas estão em [server/migrations](server/migrations).

## Segurança

- A senha é guardada com `scrypt` e sal próprio. A sessão dura 8 horas, em um cookie que o código da página não consegue ler, e o banco guarda só o hash dela.
- Cinco senhas erradas seguidas bloqueiam a entrada daquele e-mail, naquele endereço IP, por 15 minutos. Com `SIGN_IN_LIMIT=off`, esse limite fica desligado. Use só em testes: sem ele, dá para tentar senhas sem parar.
- O perfil é conferido no servidor, dentro da consulta. O fiscal recebe "não encontrado" para o contrato de outro, inclusive no PDF.
- Só um gestor cria nova senha para quem esqueceu, e nunca para si mesmo. A pessoa sai de todos os aparelhos na hora.
- Assinar o PDF pede a senha de novo, e os erros contam no mesmo bloqueio da entrada. É uma assinatura interna, sem certificado ICP-Brasil.
- A senha dada por quem cadastra só serve para a pessoa criar a dela. Até lá, a API recusa todo o resto, e a troca encerra as outras sessões.
- A assinatura digitada precisa ter o nome do cadastro, sem diferenciar acento nem maiúscula.
- O IP que o portal informa só vale com o `PORTAL_SECRET`.
- O PDF é reconhecido pelo conteúdo, não pelo nome, e vai até 4 MB, porque a Vercel recusa pedidos acima de 4,5 MB.

## Velocidade medida

Mediana de 9 repetições de cada consulta, uma por vez, com 50 mil contratos, em um computador de 4 núcleos com o banco na mesma máquina:

| Consulta | Tempo |
| --- | ---: |
| Lista do gestor, primeira página | 9,5 ms |
| Lista do fiscal | 3,7 ms |
| Busca por texto | 10 a 16 ms |
| Painel do gestor | 5,1 ms |
| Lista do gestor, página 2.000 | 126 ms |

**Ainda não medido:** 200 conexões ao mesmo tempo.

## Onde fica cada coisa

| Pasta | Responsabilidade |
| --- | --- |
| `server/routes` | Lê o pedido, confere o formato e responde |
| `server/services` | Permissão, transação e regra de negócio |
| `server/queries` | SQL |
| `server/security` | Hash da senha |
| `server/migrations` | Tabelas, restrições e índices |
| `server/database` | Conexão, migração e dados de exemplo |
| `server/commands` | O que os comandos `npm` executam |
| `src` | Cópia das regras, dos dados de exemplo e do cliente HTTP da interface |
| `tests` | Validação das requisições, segurança, concorrência, banco e contrato da interface |
| `docs` | O prompt que orienta a construção |

**Não edite `src` nem `tests/service` aqui.** Mude na interface e copie o arquivo para cá. Com as duas pastas lado a lado, o `npm test` acusa qualquer diferença. Sem a interface ao lado, esse teste é pulado.

## Ferramentas

- Node.js, que executa o TypeScript direto, sem compilar
- Fastify, com os complementos de cookie e de envio de arquivos
- PostgreSQL, com o driver `pg` e SQL escrito à mão
- Zod, para validar os dados
- `@cantoo/pdf-lib`, para criar a cópia do PDF com a folha de assinaturas
- ESLint e `node:test`
- **Inteligência artificial:** o Claude Code foi usado para escrever código, testes e documentação

## O que falta

- [ ] Teste de carga com 200 conexões
- [ ] Conferir, no site publicado, o bloqueio de senha a partir de duas redes
- [ ] Recuperar a senha esquecida por e-mail. Hoje, um gestor cria uma provisória
