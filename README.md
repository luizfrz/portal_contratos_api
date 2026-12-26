# API do portal de contratos

API e banco de dados do portal da Prefeitura de Serra Clara (fictícia), que acompanha contratos públicos do cadastro ao encerramento. A interface fica em outro repositório, `portal-virgente`.

> **Em construção.** Hoje existem o banco, os dados de exemplo e os testes das restrições. Ainda não há servidor nem login, e a interface continua usando dados simulados.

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

**3. Ajuste o `.env`** com o usuário, a senha e o nome do seu banco. O arquivo fica fora do Git.

```
DATABASE_URL=postgres://portal:troque-esta-senha@127.0.0.1:5432/portal
```

**4. Crie as tabelas e grave os exemplos.**

```bash
npm run db:migrate
npm run db:seed
```

Depois de reiniciar o computador, ligue o banco de novo com `podman start portal-db`.

## Comandos

| Comando | O que faz |
| --- | --- |
| `npm run db:migrate` | Aplica as migrações que faltam. Pode ser repetido |
| `npm run db:seed` | Grava os dados de exemplo. Só aceita um banco vazio |
| `npm test` | Testa o banco em um PostgreSQL real |
| `npm run lint` | Confere o estilo e os limites de tamanho e complexidade |
| `npm run typecheck` | Confere os tipos |

O `npm test` cria um banco temporário no mesmo servidor e o apaga no fim, sem tocar nos seus dados. O usuário de `DATABASE_URL` precisa poder criar bancos.

## Dados de exemplo

São 5 usuários, 15 fornecedores e 34 contratos fictícios, cada contrato com um PDF. Os prazos são calculados a partir do dia em que você roda o `db:seed`, para haver contratos vencidos e perto do vencimento.

Os usuários ainda não têm senha. Ela entra na etapa de login.

## O que o banco garante

Estas regras valem mesmo que o código da API tenha um erro:

- Número de contrato, e-mail e CNPJ não se repetem. O número não diferencia maiúscula de minúscula.
- O término é depois do início, e o valor é maior que zero.
- Perfil, tipo de aditivo e gravidade só aceitam os valores previstos.
- Aditivos, ocorrências e histórico só aceitam inclusão. Alterar ou apagar é recusado.

A situação do contrato (ativo, vencido ou encerrado) não é gravada. Ela depende da data de hoje, então será calculada em cada consulta.

As tabelas estão em [server/migrations/001_tables.sql](server/migrations/001_tables.sql).

## Onde fica cada coisa

| Pasta | Responsabilidade |
| --- | --- |
| `server/migrations` | Tabelas e restrições, em SQL |
| `server/database` | Conexão, migração e dados de exemplo |
| `server/commands` | O que os comandos `db:` executam |
| `src` | Cópia das regras e dos dados de exemplo da interface |
| `tests` | Testes do banco e da cópia das regras |
| `docs` | O prompt que orienta a construção |

**Não edite `src` aqui.** Mude na interface e copie o arquivo para cá. Com as duas pastas lado a lado, o `npm test` acusa qualquer diferença. Sem a interface ao lado, esse teste é pulado.

## Ferramentas

- Node.js, que executa o TypeScript direto, sem compilar
- PostgreSQL, com o driver `pg` e SQL escrito à mão
- Zod, para validar os dados
- ESLint e `node:test`
- **Inteligência artificial:** o Claude Code foi usado para escrever código, testes e documentação

## O que falta

- [ ] Servidor, login, sessão e permissões
- [ ] Consulta: painel, lista, busca e contrato
- [ ] Cadastro e alteração com PDF
- [ ] Aditivos, encerramento e ocorrências
- [ ] Cadastro de usuários e criação de senha
- [ ] Ligação com a interface e publicação
- [ ] Teste de carga com 50 mil contratos
