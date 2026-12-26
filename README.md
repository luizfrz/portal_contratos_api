# API do portal de contratos

API e banco de dados do portal da Prefeitura de Serra Clara (fictícia), que acompanha contratos públicos do cadastro ao encerramento. A interface fica em outro repositório, `portal-virgente`.

A API responde a tudo o que a interface usa: login, painel, busca, cadastro com PDF, aditivos, ocorrências, encerramento, empresas e usuários.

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

## Comandos

| Comando | O que faz |
| --- | --- |
| `npm start` | Liga a API |
| `npm run dev` | Liga a API e reinicia a cada mudança no código |
| `npm run db:migrate` | Aplica as migrações que faltam. Pode ser repetido |
| `npm run db:seed` | Grava os dados de exemplo. Só aceita um banco vazio |
| `npm test` | Roda todos os testes, por HTTP e em um PostgreSQL real |
| `npm run test:requests` | Roda só a validação das requisições e a segurança |
| `npm run test:server` | Liga a API de teste usada pelos testes de tela da interface |
| `npm run lint` | Confere o estilo e os limites de tamanho e complexidade |
| `npm run typecheck` | Confere os tipos |

O `npm test` cria um banco temporário no mesmo servidor e o apaga no fim, sem tocar nos seus dados. O usuário de `DATABASE_URL` precisa poder criar bancos.

## Dados de exemplo

São 5 usuários, 15 fornecedores e 34 contratos fictícios, cada contrato com um PDF. Os prazos são calculados a partir do dia em que você roda o `db:seed`, para haver contratos vencidos e perto do vencimento.

## O que o banco garante

Estas regras valem mesmo que o código da API tenha um erro:

- Número de contrato, e-mail e CNPJ não se repetem. O número não diferencia maiúscula de minúscula.
- O término é depois do início, e o valor é maior que zero.
- Perfil, tipo de aditivo e gravidade só aceitam os valores previstos.
- Aditivos, ocorrências e histórico só aceitam inclusão. Alterar ou apagar é recusado.
- Uma empresa com contrato não pode ser apagada.

A pessoa apagada recebe uma data em `deleted_at` e perde o acesso, mas a linha fica no banco. Os aditivos, as ocorrências e o histórico precisam continuar mostrando quem os registrou.

A situação do contrato (ativo, vencido ou encerrado) não é gravada. Ela depende da data de hoje em Brasília e é calculada em cada consulta.

As tabelas estão em [server/migrations](server/migrations).

## Segurança

- A senha é guardada com `scrypt` e sal próprio. A sessão dura 8 horas, em um cookie que o código da página não consegue ler, e o banco guarda só o hash dela.
- Cinco senhas erradas seguidas bloqueiam a entrada daquele e-mail, naquele endereço IP, por 15 minutos.
- O perfil é conferido no servidor, dentro da consulta. O fiscal recebe "não encontrado" para o contrato de outro, inclusive no PDF.
- O PDF é reconhecido pelo conteúdo, não pelo nome, e vai até 15 MB.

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
- ESLint e `node:test`
- **Inteligência artificial:** o Claude Code foi usado para escrever código, testes e documentação

## O que falta

- [ ] Publicação. O endereço IP de quem entra só é confiável quando o encaminhamento vem da mesma máquina: ajuste `trustProxy` em `server/app.ts` conforme a hospedagem
- [ ] Teste de carga com 200 conexões
- [ ] Trocar e recuperar a senha. O gestor que cadastra uma pessoa conhece a senha dela
