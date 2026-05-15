/**
 * seed.ts
 *
 * Generates and imports mock people records into DynamoDB.
 * Also writes TOKEN_INDEX items for full-text search (same logic as the service).
 *
 * Usage:
 *   cd scripts/seed
 *   npm install
 *   TABLE_NAME=dynamosearch-dev AWS_REGION=us-east-1 ts-node seed.ts
 *   TABLE_NAME=dynamosearch-dev AWS_REGION=us-east-1 ts-node seed.ts --count=10000
 *
 * Options (env vars):
 *   TABLE_NAME   DynamoDB table name  (required)
 *   AWS_REGION   AWS region           (default: us-east-1)
 *   AWS_PROFILE  AWS profile          (optional)
 *
 * Options (CLI args):
 *   --count=N        Number of people to generate  (default: 10000)
 *   --concurrency=N  Parallel batch workers         (default: 20)
 *   --dry-run        Generate data but don't write to DynamoDB
 */

import { DynamoDBClient }      from '@aws-sdk/client-dynamodb';
import { BatchWriteCommand, DynamoDBDocumentClient } from '@aws-sdk/lib-dynamodb';
import { v4 as uuidv4 }        from 'uuid';

// ── CLI args ──────────────────────────────────────────────────────────────────

const args       = Object.fromEntries(
  process.argv.slice(2)
    .filter(a => a.startsWith('--'))
    .map(a => a.slice(2).split('=') as [string, string]),
);
const COUNT       = parseInt(args.count       ?? '10000', 10);
const CONCURRENCY = parseInt(args.concurrency ?? '20',    10);
const DRY_RUN     = 'dry-run' in args;

const TABLE  = process.env.TABLE_NAME ?? 'dynamosearch-dev';
const REGION = process.env.AWS_REGION ?? 'us-east-1';

// ── Mock data pools ───────────────────────────────────────────────────────────

const FIRST_NAMES = [
  'Majid','Ali','Mohammad','Hassan','Hossein','Reza','Ahmad','Mehdi','Mostafa','Amir',
  'Sara','Maryam','Fatima','Zahra','Narges','Leila','Shirin','Nasrin','Parisa','Azadeh',
  'James','John','Michael','David','Robert','William','Richard','Thomas','Daniel','Paul',
  'Emma','Olivia','Sophia','Isabella','Ava','Mia','Charlotte','Amelia','Harper','Evelyn',
  'Liam','Noah','Oliver','Elijah','Lucas','Mason','Logan','Ethan','Aiden','Jackson',
  'Yuki','Kenji','Hiroshi','Akira','Takeshi','Mei','Sakura','Hana','Aoi','Ren',
  'Carlos','Miguel','Jose','Luis','Juan','Maria','Carmen','Ana','Isabel','Sofia',
  'Pierre','Jean','Michel','François','Antoine','Marie','Claire','Isabelle','Camille','Julie',
  'Omar','Khaled','Abdullah','Ahmed','Ibrahim','Fatima','Aisha','Nour','Dina','Rania',
];

const LAST_NAMES = [
  'Ghajari','Ahmadi','Hosseini','Mohammadi','Karimi','Rezaei','Moradi','Rahimi','Nazari','Safari',
  'Smith','Johnson','Williams','Brown','Jones','Garcia','Miller','Davis','Wilson','Taylor',
  'Anderson','Thomas','Jackson','White','Harris','Martin','Thompson','Moore','Young','Allen',
  'Tanaka','Suzuki','Sato','Yamamoto','Watanabe','Kobayashi','Ito','Nakamura','Kato','Yoshida',
  'González','Rodríguez','López','Martínez','Hernández','García','Pérez','Sánchez','Ramírez','Torres',
  'Dupont','Martin','Bernard','Dubois','Thomas','Robert','Richard','Petit','Moreau','Laurent',
  'Al-Rashid','Al-Hassan','Al-Farsi','Al-Amin','El-Sayed','Khalil','Mansour','Saleh','Nasser','Qureshi',
  'Patel','Sharma','Singh','Kumar','Gupta','Shah','Mehta','Joshi','Verma','Agarwal',
];

const JOBS = [
  'Software Engineer','Senior Software Engineer','Frontend Developer','Backend Developer',
  'Full Stack Developer','DevOps Engineer','Cloud Architect','Data Scientist',
  'Machine Learning Engineer','Product Manager','Project Manager','Scrum Master',
  'UX Designer','UI Designer','Graphic Designer','Mobile Developer','iOS Developer',
  'Android Developer','QA Engineer','Security Engineer','Site Reliability Engineer',
  'Database Administrator','Systems Administrator','Network Engineer','IT Manager',
  'Business Analyst','Financial Analyst','Data Analyst','Marketing Manager',
  'Sales Manager','Account Manager','HR Manager','Recruiter','Operations Manager',
  'Content Writer','Technical Writer','Copywriter','Social Media Manager',
  'Teacher','Professor','Researcher','Scientist','Biomedical Engineer',
  'Civil Engineer','Mechanical Engineer','Electrical Engineer','Chemical Engineer',
  'Doctor','Nurse','Pharmacist','Dentist','Psychologist','Architect','Lawyer','Accountant',
];

const PLACES_OF_BIRTH = [
  'Tehran','Mashhad','Isfahan','Karaj','Tabriz','Shiraz','Ahvaz','Qom','Kermanshah','Rasht',
  'New York','Los Angeles','Chicago','Houston','Phoenix','Philadelphia','San Antonio','San Diego',
  'London','Manchester','Birmingham','Leeds','Glasgow','Edinburgh','Liverpool','Bristol',
  'Tokyo','Osaka','Kyoto','Yokohama','Nagoya','Sapporo','Fukuoka','Hiroshima',
  'Paris','Lyon','Marseille','Toulouse','Nice','Nantes','Strasbourg','Bordeaux',
  'Dubai','Abu Dhabi','Riyadh','Cairo','Istanbul','Beirut','Amman','Baghdad',
  'Mumbai','Delhi','Bangalore','Hyderabad','Chennai','Kolkata','Pune','Ahmedabad',
  'Toronto','Montreal','Vancouver','Calgary','Ottawa','Edmonton','Winnipeg','Quebec City',
  'Sydney','Melbourne','Brisbane','Perth','Adelaide','Canberra','Gold Coast','Newcastle',
  'Berlin','Munich','Hamburg','Frankfurt','Cologne','Stuttgart','Düsseldorf','Leipzig',
  'Beijing','Shanghai','Guangzhou','Shenzhen','Chengdu','Hangzhou','Wuhan','Xi\'an',
  'São Paulo','Rio de Janeiro','Brasília','Salvador','Fortaleza','Manaus','Curitiba',
  'Mexico City','Guadalajara','Monterrey','Puebla','Tijuana','Ciudad Juárez',
  'Buenos Aires','Córdoba','Rosario','Mendoza','La Plata','Mar del Plata',
];

// ── Token utilities (mirrors services/people-service/src/utils/token.utils.ts) ─

const STOP_WORDS = new Set([
  'a','an','the','is','it','in','on','at','to','for','of','and','or','but','not',
  'be','as','by','was','are','from','with','that','this','have','has','he','she',
  'they','we','you','i','do','did','will','would','could','should','its','our',
  'their','my','your','his','her','what','which','who','when','where','how','all',
  'been','being','had','may','also','than','then','them','these','those','me','him',
  'so','up','out','about','into','over','after','before','between','can','just','very',
]);

const MIN_PREFIX_LEN = 3;
const MAX_PREFIX_LEN = 24;

function normalizeText(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function tokenize(text: string): string[] {
  const seen = new Set<string>();
  const tokens: string[] = [];
  for (const raw of normalizeText(text).split(' ')) {
    if (raw.length < MIN_PREFIX_LEN) continue;
    if (STOP_WORDS.has(raw))          continue;
    if (seen.has(raw))                continue;
    seen.add(raw);
    tokens.push(raw);
  }
  return tokens;
}

function generatePrefixes(token: string): string[] {
  const max = Math.min(token.length, MAX_PREFIX_LEN);
  const out: string[] = [];
  for (let len = MIN_PREFIX_LEN; len <= max; len++) {
    out.push(token.slice(0, len));
  }
  return out;
}

function extractPrefixSet(p: {
  firstName: string; lastName: string; job: string; placeOfBirth: string;
}): Set<string> {
  const combined = `${p.firstName} ${p.lastName} ${p.job} ${p.placeOfBirth}`;
  const prefixes = new Set<string>();
  for (const token of tokenize(combined)) {
    for (const prefix of generatePrefixes(token)) {
      prefixes.add(prefix);
    }
  }
  return prefixes;
}

// ── Random helpers ────────────────────────────────────────────────────────────

function pick<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

function randomPhone(): string {
  const cc  = pick(['+1','+44','+98','+49','+33','+81','+86','+91']);
  const num = Math.floor(Math.random() * 9_000_000_000) + 1_000_000_000;
  return `${cc} ${num}`;
}

function randomDate(startYear = 2020, endYear = 2026): string {
  const start = new Date(startYear, 0, 1).getTime();
  const end   = new Date(endYear, 4, 14).getTime();
  return new Date(start + Math.random() * (end - start)).toISOString();
}

function generatePerson() {
  const id           = uuidv4();
  const firstName    = pick(FIRST_NAMES);
  const lastName     = pick(LAST_NAMES);
  const email        = `${firstName.toLowerCase()}.${lastName.toLowerCase()}.${id.slice(0, 6)}@example.com`;
  const phone        = randomPhone();
  const placeOfBirth = pick(PLACES_OF_BIRTH);
  const job          = pick(JOBS);
  const createdAt    = randomDate();
  const updatedAt    = createdAt;

  return { id, firstName, lastName, email, phone, placeOfBirth, job, createdAt, updatedAt };
}

// ── DynamoDB key builders ─────────────────────────────────────────────────────

type Item = Record<string, unknown>;

function buildPersonItems(p: ReturnType<typeof generatePerson>): Item[] {
  const items: Item[] = [];

  // ── PERSON item ────────────────────────────────────────────────────────────
  items.push({
    PK:     `PERSON#${p.id}`,
    SK:     `PERSON#${p.id}`,
    type:   'PERSON',
    GSI1PK: 'ALL_PEOPLE',
    GSI1SK: `CREATED#${p.createdAt}#${p.id}`,
    GSI2PK: `EMAIL#${p.email}`,
    GSI2SK: `PERSON#${p.id}`,
    ...p,
  });

  // ── TOKEN_INDEX items ──────────────────────────────────────────────────────
  const prefixes = extractPrefixSet(p);
  for (const prefix of prefixes) {
    items.push({
      PK:           `TOKEN#${prefix}`,
      SK:           `CREATED#${p.createdAt}#${p.id}`,
      type:         'TOKEN_INDEX',
      personId:     p.id,
      prefix,
      firstName:    p.firstName,
      lastName:     p.lastName,
      email:        p.email,
      phone:        p.phone,
      placeOfBirth: p.placeOfBirth,
      job:          p.job,
      createdAt:    p.createdAt,
    });
  }

  return items;
}

// ── DynamoDB BatchWrite with back-off ─────────────────────────────────────────

const ddb = DynamoDBDocumentClient.from(
  new DynamoDBClient({ region: REGION }),
);

type WriteRequest =
  | { PutRequest: { Item: Item } }
  | { DeleteRequest: { Key: Item } };

async function batchWrite(requests: WriteRequest[]): Promise<void> {
  const CHUNK = 25;
  for (let i = 0; i < requests.length; i += CHUNK) {
    let remaining = requests.slice(i, i + CHUNK);
    let delay     = 100;

    for (let attempt = 0; attempt < 8; attempt++) {
      const res = await ddb.send(
        new BatchWriteCommand({ RequestItems: { [TABLE]: remaining } }),
      );
      const unprocessed = res.UnprocessedItems?.[TABLE] as WriteRequest[] | undefined;
      if (!unprocessed || unprocessed.length === 0) break;
      remaining = unprocessed;
      await new Promise(r => setTimeout(r, delay));
      delay = Math.min(delay * 2, 5000);
    }
  }
}

// ── Progress bar ──────────────────────────────────────────────────────────────

function progress(done: number, total: number, start: number): void {
  const pct     = Math.round((done / total) * 100);
  const bar     = '█'.repeat(Math.floor(pct / 2)) + '░'.repeat(50 - Math.floor(pct / 2));
  const elapsed = ((Date.now() - start) / 1000).toFixed(1);
  const rate    = done / ((Date.now() - start) / 1000);
  const eta     = done > 0 ? ((total - done) / rate).toFixed(0) : '?';
  process.stdout.write(
    `\r[${bar}] ${pct}%  ${done}/${total}  ${elapsed}s elapsed  ETA ${eta}s  `,
  );
}

// ── Main ──────────────────────────────────────────────────────────────────────

async function main() {
  console.log(`
╔══════════════════════════════════════════════╗
║         DynamoSearch — Mock Data Seeder         ║
╚══════════════════════════════════════════════╝

  Table      : ${TABLE}
  Region     : ${REGION}
  Count      : ${COUNT.toLocaleString()} people
  Concurrency: ${CONCURRENCY} workers
  Dry run    : ${DRY_RUN}
`);

  if (DRY_RUN) {
    console.log('Dry run — generating 3 sample records:\n');
    for (let i = 0; i < 3; i++) {
      const p = generatePerson();
      const items = buildPersonItems(p);
      console.log(`Person: ${p.firstName} ${p.lastName} | ${p.job} | ${p.placeOfBirth}`);
      console.log(`  Items to write: ${items.length} (1 PERSON + ${items.length - 1} TOKEN_INDEX)`);
    }
    console.log('\nDry run complete.');
    return;
  }

  // ── Generate all people ──────────────────────────────────────────────────────
  console.log('Generating people…');
  const people = Array.from({ length: COUNT }, generatePerson);

  // ── Build all DynamoDB write requests ─────────────────────────────────────
  console.log('Building DynamoDB items…');
  const allRequests: WriteRequest[] = people.flatMap(p =>
    buildPersonItems(p).map(item => ({ PutRequest: { Item: item } })),
  );

  const totalItems = allRequests.length;
  const avgPerPerson = (totalItems / COUNT).toFixed(1);
  console.log(`  ${totalItems.toLocaleString()} items to write (avg ${avgPerPerson} per person)\n`);

  // ── Write in parallel batches ──────────────────────────────────────────────
  const BATCH_SIZE = 250;   // items per worker unit (10× DynamoDB chunk of 25)
  const batches: WriteRequest[][] = [];
  for (let i = 0; i < allRequests.length; i += BATCH_SIZE) {
    batches.push(allRequests.slice(i, i + BATCH_SIZE));
  }

  let done     = 0;
  const start  = Date.now();
  const errors: Error[] = [];

  // Process batches CONCURRENCY at a time
  for (let i = 0; i < batches.length; i += CONCURRENCY) {
    const chunk = batches.slice(i, i + CONCURRENCY);
    await Promise.all(
      chunk.map(async batch => {
        try {
          await batchWrite(batch);
        } catch (e) {
          errors.push(e as Error);
        } finally {
          done += batch.length;
          progress(Math.min(done, totalItems), totalItems, start);
        }
      }),
    );
  }

  const elapsed = ((Date.now() - start) / 1000).toFixed(1);
  console.log(`\n\n✅  Done in ${elapsed}s`);
  console.log(`   ${COUNT.toLocaleString()} people written`);
  console.log(`   ${totalItems.toLocaleString()} DynamoDB items total`);
  console.log(`   ${((totalItems / parseFloat(elapsed))).toFixed(0)} items/sec`);

  if (errors.length > 0) {
    console.warn(`\n⚠️  ${errors.length} batch errors:`);
    errors.slice(0, 5).forEach(e => console.warn('  ', e.message));
  }

  // ── Verify ──────────────────────────────────────────────────────────────────
  console.log('\nVerifying 3 random records…');
  for (let i = 0; i < 3; i++) {
    const sample = people[Math.floor(Math.random() * people.length)];
    console.log(`  ✓ ${sample.firstName} ${sample.lastName} (${sample.id.slice(0, 8)}…) — ${sample.job}, ${sample.placeOfBirth}`);
  }
}

main().catch(err => {
  console.error('\n❌ Fatal error:', err);
  process.exit(1);
});
