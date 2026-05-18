<div align="center">

# DynamoDB-Full-Text-Search

**Serverless people directory — AWS Lambda microservice + React MVVM frontend + DynamoDB full-text search**

![TypeScript](https://img.shields.io/badge/TypeScript-5.0-blue?logo=typescript)
![AWS SAM](https://img.shields.io/badge/AWS-SAM-orange?logo=amazon-aws)
![React](https://img.shields.io/badge/React-18-61dafb?logo=react)
![DynamoDB](https://img.shields.io/badge/DynamoDB-Single--Table-blue?logo=amazon-dynamodb)
![License](https://img.shields.io/badge/license-MIT-green)

A reference implementation of **full-text search on DynamoDB** using an inverted token-prefix index — no OpenSearch, no Elasticsearch, no extra infrastructure. Built as a production-grade serverless monorepo.

</div>

---

## Features

- 👤 **Person records** — firstName, lastName, email, phone, placeOfBirth, job
- 🔎 **Full-text search** — DynamoDB inverted token-prefix index; searches firstName, lastName, job, placeOfBirth; multi-word AND; prefix/partial matching; newest-first pagination; zero table scans
- 📋 **Paginated list** — cursor-based, newest first, 20/page
- 🔐 **Auth** — Amazon Cognito; sign up / sign in / confirm
- 👥 **Role-based access** — `admin`: full CRUD; public: read + search
- 📧 **Email uniqueness** — sparse GSI2 enforces one person per email
- ⚡ **Serverless** — Lambda per endpoint, pay-per-request DynamoDB
- 🧱 **Clean Architecture** — Domain → Application → Infrastructure → Handler
- 📦 **Monorepo** — shared Zod schemas between backend and frontend
- 🌱 **Mock data seeder** — generates and imports 10 000 realistic people with full token index in ~30 seconds
- 🔄 **CI/CD** — GitHub Actions, 3 environments (dev / staging / prod)

---

## Architecture

```
dynamosearch/
├── packages/
│   └── shared/              # PersonEntity, Zod schemas
├── services/
│   └── people-service/      # 6 Lambdas
│       src/
│       ├── domain/          # PersonDomain — create, update, searchFieldsChanged
│       ├── application/     # PeopleUseCases + IPeopleRepository
│       ├── infrastructure/  # DynamoPeopleRepository
│       ├── utils/           # token.utils.ts — tokenise, prefix, diff
│       └── handlers/        # create · update · delete · get · list · search
├── infrastructure/
│   └── template.yaml        # DynamoDB + Cognito + CloudWatch
├── scripts/
│   └── seed/                # Mock data generator + DynamoDB importer
│       ├── seed.ts
│       ├── package.json
│       └── tsconfig.json
├── frontend/                # React 18 + TypeScript MVVM
└── .github/workflows/       # ci.yml + cd.yml
```

---

## DynamoDB — Single Table `dynamosearch-<env>`

| Item | PK | SK | Role |
|---|---|---|---|
| `PERSON` | `PERSON#<id>` | `PERSON#<id>` | Full person record |
| `TOKEN_INDEX` | `TOKEN#<prefix>` | `CREATED#<iso>#<id>` | Full-text inverted index |

| GSI | PK | SK | Purpose |
|---|---|---|---|
| GSI1 | `ALL_PEOPLE` | `CREATED#<iso>#<id>` | Paginated list, newest first |
| GSI2 | `EMAIL#<email>` | `PERSON#<id>` | Email uniqueness check + lookup (sparse) |

No GSI is needed for full-text search — it queries base table `TOKEN#<prefix>` partitions directly.

---

## Full-Text Search Design

**Indexed fields:** firstName, lastName, job, placeOfBirth
**Not indexed:** email (exact GSI2 lookup), phone (exact match)

**Write** — when a person is created or updated:
```
extractPrefixSet({ firstName:"Majid", lastName:"Ghajari", job:"Engineer", placeOfBirth:"Tehran" })
→ tokens:  ["majid", "ghajari", "engineer", "tehran"]
→ prefixes: ["maj","maji","majid","gha","ghaj",...,"eng",...,"teh",...]   (~28 items)
→ BatchWrite 28 TOKEN_INDEX items
   PK=TOKEN#maj   SK=CREATED#2026-05-14T...#<id>  { firstName, lastName, job, … }
   PK=TOKEN#maji  SK=CREATED#2026-05-14T...#<id>
   ...
```

**Search** for `GET /people/search?q=maj+eng`:
```
tokenizeQuery("maj eng") → ["maj", "eng"]

Promise.all:
  Query PK=TOKEN#maj, ScanIndexForward=false, Limit=200  → results A
  Query PK=TOKEN#eng, ScanIndexForward=false, Limit=200  → results B

Sort by size ascending (rarest token first)
Intersect: keep only personIds present in ALL result sets
Return newest-first (DynamoDB SK sort preserves order)
```

---

## API Endpoints

| Method | Path | Auth | Description |
|---|---|---|---|
| `GET` | `/people` | Public | Paginated list |
| `GET` | `/people/{id}` | Public | Get by ID |
| `GET` | `/people/search?q=...` | Public | Full-text search |
| `POST` | `/people` | Admin | Create person |
| `PUT` | `/people/{id}` | Admin | Update person |
| `DELETE` | `/people/{id}` | Admin | Delete person |

---

## Getting Started

### Prerequisites
- Node.js ≥ 20, Yarn ≥ 1.22
- [AWS SAM CLI](https://docs.aws.amazon.com/serverless-application-model/latest/developerguide/install-sam-cli.html)
- AWS CLI configured (`aws configure`)

---

### Step 1 — Clone & install

```bash
git clone https://github.com/<your-username>/DynamoDBFullTextSearch.git
cd DynamoDBFullTextSearch
yarn install
yarn workspace @dynamosearch/shared build
```

---

### Step 2 — Deploy infrastructure

```bash
cd infrastructure

aws cloudformation deploy \
  --stack-name dynamosearch-infra-dev \
  --template-file template.yaml \
  --parameter-overrides Environment=dev \
  --capabilities CAPABILITY_IAM \
  --no-fail-on-empty-changeset
```

Confirm success and note the output values:

```bash
aws cloudformation describe-stacks \
  --stack-name dynamosearch-infra-dev \
  --query 'Stacks[0].Outputs' \
  --output table
```

You will need: `CognitoUserPoolArn`, `CognitoUserPoolId`, `CognitoClientId`, `PeopleTableName`.

---

### Step 3 — Create an admin user

```bash
# Replace placeholders with your actual values from Step 2

aws cognito-idp sign-up \
  --client-id <CognitoClientId> \
  --username you@example.com \
  --password 'YourPassword123' \
  --user-attributes Name=email,Value=you@example.com

aws cognito-idp admin-confirm-sign-up \
  --user-pool-id <CognitoUserPoolId> \
  --username you@example.com

chmod +x ../infrastructure/add-admin.sh
../infrastructure/add-admin.sh you@example.com <CognitoUserPoolId>
```

> The user must **sign out and sign back in** after being added to the admin group for the `cognito:groups` claim to appear in their JWT token.

---

### Step 4 — Deploy the service

> **Important:** Run from the **project root**. If you are still inside `infrastructure/`, run `cd ..` first.

```bash
# Return to project root
cd ..

# Rebuild shared package
yarn workspace @dynamosearch/shared build

# Read infrastructure outputs into shell variables
PEOPLE_TABLE=$(aws cloudformation describe-stacks \
  --stack-name dynamosearch-infra-dev \
  --query 'Stacks[0].Outputs[?OutputKey==`PeopleTableName`].OutputValue' \
  --output text)

COGNITO_ARN=$(aws cloudformation describe-stacks \
  --stack-name dynamosearch-infra-dev \
  --query 'Stacks[0].Outputs[?OutputKey==`CognitoUserPoolArn`].OutputValue' \
  --output text)

# Verify — both lines must show real values before continuing
echo "TABLE:   $PEOPLE_TABLE"
echo "COGNITO: $COGNITO_ARN"
```

Expected output:
```
TABLE:   dynamosearch-dev
COGNITO: arn:aws:cognito-idp:us-east-1:XXXXXXXXXXXX:userpool/us-east-1_XXXXXXXXX
```

If either line is blank, stop and re-run the `describe-stacks` commands above.

```bash
cd services/people-service

sam build && sam deploy \
  --stack-name dynamosearch-people-service-dev \
  --resolve-s3 \
  --region us-east-1 \
  --capabilities CAPABILITY_IAM CAPABILITY_AUTO_EXPAND \
  --parameter-overrides \
    Environment=dev \
    CognitoUserPoolArn=$COGNITO_ARN \
    PeopleTableName=$PEOPLE_TABLE \
  --no-fail-on-empty-changeset
```

Note the `PeopleApiUrl` printed in the Outputs at the end of the deploy.

> If `sam deploy` reports "No changes to deploy" after editing shared package code, clear the SAM cache: `rm -rf .aws-sam && sam build && sam deploy`.

---

### Step 5 — Configure and run the frontend

```bash
# From project root
cd frontend
cp .env.example .env.local
```

Edit `.env.local` with your actual values:

```env
VITE_API_PEOPLE_URL=https://<id>.execute-api.us-east-1.amazonaws.com/dev
VITE_COGNITO_USER_POOL_ID=us-east-1_XXXXXXXXX
VITE_COGNITO_CLIENT_ID=XXXXXXXXXXXXXXXXXXXXXXXXXX
VITE_AWS_REGION=us-east-1
```

```bash
yarn dev
# → http://localhost:5173
```

---

## Mock Data — Seeder

The `scripts/seed/` directory contains a standalone TypeScript script that generates realistic mock people and imports them directly into DynamoDB — including all `TOKEN_INDEX` items so full-text search works immediately without any re-indexing step.

### Data pools

| Pool | Count | Examples |
|---|---|---|
| First names | 90 | Majid, Ali, James, Emma, Yuki, Carlos, Pierre, Omar |
| Last names | 88 | Ghajari, Smith, Tanaka, González, Dupont, Al-Rashid |
| Jobs | 58 | Software Engineer, Data Scientist, Doctor, Architect, Lawyer |
| Cities | 130 | Tehran, New York, Tokyo, Paris, Dubai, Mumbai, Sydney, Berlin |

Names and cities span Persian, English, Japanese, Spanish, French, and Arabic origins so searches like `?q=teh+soft` or `?q=ali+eng` return realistic, culturally diverse results.

### Setup & usage

```bash
cd scripts/seed
npm install

# Dry run — preview 3 sample records without writing to DynamoDB
TABLE_NAME=dynamosearch-dev AWS_REGION=us-east-1 npx ts-node seed.ts --dry-run

# Import 10 000 people
TABLE_NAME=dynamosearch-dev AWS_REGION=us-east-1 npx ts-node seed.ts

# Faster with more parallel workers
TABLE_NAME=dynamosearch-dev AWS_REGION=us-east-1 npx ts-node seed.ts --count=10000 --concurrency=25
```

### Options

| Option | Default | Description |
|---|---|---|
| `--count=N` | `10000` | Number of people to generate |
| `--concurrency=N` | `20` | Parallel batch workers |
| `--dry-run` | off | Generate without writing to DynamoDB |

### What it writes

```
1   PERSON item        (with GSI1 + GSI2 attributes)
~28 TOKEN_INDEX items  (one per unique prefix of each indexed token)
──────────────────────────────────────────────────────────────────
~29 items × 10 000 people ≈ 290 000 DynamoDB items total
```

The seeder uses the exact same token normalisation pipeline as the service so search results are consistent whether records are inserted via the API or the seeder.

### Cost

| Item | Cost |
|---|---|
| One-time import of 10 000 people | ~$0.36 |
| 1 000 search queries | ~$0.10 |
| Storage per month (~145 MB) | ~$0.04 |

> Check item count before re-running to avoid duplicate writes:
> ```bash
> aws dynamodb describe-table --table-name dynamosearch-dev \
>   --query 'Table.ItemCount' --output text
> # Expected after full seed: ~290000
> ```

### Example searches after seeding

```bash
API=https://<id>.execute-api.us-east-1.amazonaws.com/dev

curl "$API/people/search?q=maj"             # prefix — finds "Majid"
curl "$API/people/search?q=majid+engineer"  # multi-word AND
curl "$API/people/search?q=teh+eng"         # city + job: Tehran engineers
curl "$API/people/search?q=software"        # job keyword
curl "$API/people/search?q=sci"             # partial — matches "Data Scientist"
```

---

## CI/CD

```
feature/* → develop → main
               ↓          ↓
           staging     production
```

### Deploy order
1. Infrastructure stack (DynamoDB + Cognito + CloudWatch)
2. Read `PeopleTableName` from infra outputs
3. Build + deploy people-service
4. Build + deploy frontend → S3 + CloudFront invalidation
5. QA smoke tests gate on staging before production

### GitHub Secrets

| Secret | Description |
|---|---|
| `AWS_ACCESS_KEY_ID` | IAM access key |
| `AWS_SECRET_ACCESS_KEY` | IAM secret key |
| `SAM_S3_BUCKET` | S3 bucket for SAM artifacts |
| `COGNITO_USER_POOL_ARN` | Cognito User Pool ARN |
| `FRONTEND_S3_BUCKET` | S3 bucket for frontend static files |
| `CLOUDFRONT_DISTRIBUTION_ID` | CloudFront distribution ID |
| `TEST_USER_EMAIL` / `TEST_USER_PASSWORD` | QA test credentials |
| `COGNITO_CLIENT_ID` | Cognito App Client ID |

### GitHub Variables (per environment)

| Variable | Description |
|---|---|
| `AWS_REGION` | e.g. `us-east-1` |
| `VITE_API_PEOPLE_URL` | API Gateway URL |
| `VITE_COGNITO_USER_POOL_ID` | Cognito pool ID |
| `VITE_COGNITO_CLIENT_ID` | Cognito client ID |

---

## Testing

```bash
# Unit tests
yarn workspace @dynamosearch/people-service test:unit

# Integration tests (requires deployed dev stack)
export PEOPLE_API_URL=https://<id>.execute-api.us-east-1.amazonaws.com/dev
export TEST_ID_TOKEN=<cognito-id-token>
yarn workspace @dynamosearch/people-service test:integration
```

---

## Teardown

```bash
# 1. Delete service stack first
aws cloudformation delete-stack --stack-name dynamosearch-people-service-dev
aws cloudformation wait stack-delete-complete --stack-name dynamosearch-people-service-dev

# 2. Delete infrastructure stack
aws cloudformation delete-stack --stack-name dynamosearch-infra-dev
aws cloudformation wait stack-delete-complete --stack-name dynamosearch-infra-dev

# 3. Delete DynamoDB table (DeletionPolicy: Retain means CF intentionally leaves it behind)
aws dynamodb delete-table --table-name dynamosearch-dev
```

---

## License

MIT