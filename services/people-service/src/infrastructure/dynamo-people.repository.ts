import { DynamoDBClient }           from '@aws-sdk/client-dynamodb';
import {
  BatchWriteCommand,
  DynamoDBDocumentClient,
  GetCommand,
  PutCommand,
  QueryCommand,
  DeleteCommand,
} from '@aws-sdk/lib-dynamodb';
import { PersonEntity } from '@dynamosearch/shared';
import { extractPrefixSet, diffPrefixes } from '../utils/token.utils';
import {
  IPeopleRepository,
  PaginatedResult,
  PersonSearchItem,
  TextSearchResult,
} from '../application/people.repository.interface';

// ─────────────────────────────────────────────────────────────────────────────
// Single-table schema — dynamosearch-<env>
//
// PERSON item
//   PK  = PERSON#<id>          SK  = PERSON#<id>
//   GSI1PK = ALL_PEOPLE        GSI1SK = CREATED#<iso>#<id>   ← paginated list
//   GSI2PK = EMAIL#<email>     GSI2SK = PERSON#<id>          ← email lookup
//
// TOKEN_INDEX item  (inverted index: token prefix → person)
//   PK  = TOKEN#<prefix>       SK  = CREATED#<iso>#<personId>
//   Stores denormalized fields so search renders without a second read.
//   Indexed fields: firstName, lastName, job, placeOfBirth
// ─────────────────────────────────────────────────────────────────────────────

const client = DynamoDBDocumentClient.from(new DynamoDBClient({}));
const TABLE  = process.env.PEOPLE_TABLE!;

// ── Key builders ──────────────────────────────────────────────────────────────

const K = {
  person: {
    pk:     (id: string)              => `PERSON#${id}`,
    sk:     (id: string)              => `PERSON#${id}`,
    gsi1pk: ()                        => 'ALL_PEOPLE',
    gsi1sk: (iso: string, id: string) => `CREATED#${iso}#${id}`,
    gsi2pk: (email: string)           => `EMAIL#${email}`,
    gsi2sk: (id: string)              => `PERSON#${id}`,
  },
  token: {
    pk: (prefix: string)                    => `TOKEN#${prefix}`,
    sk: (createdAt: string, id: string)     => `CREATED#${createdAt}#${id}`,
  },
} as const;

// ── BatchWrite helper with exponential back-off ───────────────────────────────

type WriteRequest =
  | { PutRequest:    { Item: Record<string, unknown> } }
  | { DeleteRequest: { Key:  Record<string, unknown> } };

async function batchWrite(items: WriteRequest[]): Promise<void> {
  const CHUNK = 25;
  for (let i = 0; i < items.length; i += CHUNK) {
    let remaining = items.slice(i, i + CHUNK);
    let delay     = 50;
    for (let attempt = 0; attempt < 6; attempt++) {
      const res = await client.send(
        new BatchWriteCommand({ RequestItems: { [TABLE]: remaining } }),
      );
      const unprocessed = res.UnprocessedItems?.[TABLE] as WriteRequest[] | undefined;
      if (!unprocessed || unprocessed.length === 0) break;
      remaining = unprocessed;
      await new Promise(r => setTimeout(r, delay));
      delay *= 2;
    }
  }
}

// ── Internal type for raw token query results ─────────────────────────────────

interface RawTokenItem {
  personId:     string;
  sk:           string;
  firstName:    string;
  lastName:     string;
  email:        string;
  phone:        string;
  placeOfBirth: string;
  job:          string;
  createdAt:    string;
}

// ── Repository ────────────────────────────────────────────────────────────────

export class DynamoPeopleRepository implements IPeopleRepository {

  // ── PERSON: create ────────────────────────────────────────────────────────

  async createPerson(p: PersonEntity): Promise<void> {
    await client.send(new PutCommand({
      TableName:           TABLE,
      ConditionExpression: 'attribute_not_exists(PK)',
      Item: {
        PK:     K.person.pk(p.id),
        SK:     K.person.sk(p.id),
        type:   'PERSON',
        GSI1PK: K.person.gsi1pk(),
        GSI1SK: K.person.gsi1sk(p.createdAt, p.id),
        // Sparse GSI2 — email lookup
        GSI2PK: K.person.gsi2pk(p.email),
        GSI2SK: K.person.gsi2sk(p.id),
        ...p,
      },
    }));
  }

  // ── PERSON: update ────────────────────────────────────────────────────────

  async updatePerson(p: PersonEntity): Promise<void> {
    await client.send(new PutCommand({
      TableName: TABLE,
      Item: {
        PK:     K.person.pk(p.id),
        SK:     K.person.sk(p.id),
        type:   'PERSON',
        GSI1PK: K.person.gsi1pk(),
        GSI1SK: K.person.gsi1sk(p.createdAt, p.id),
        GSI2PK: K.person.gsi2pk(p.email),
        GSI2SK: K.person.gsi2sk(p.id),
        ...p,
      },
    }));
  }

  // ── PERSON: delete ────────────────────────────────────────────────────────

  async deletePerson(id: string): Promise<void> {
    await client.send(new DeleteCommand({
      TableName: TABLE,
      Key: { PK: K.person.pk(id), SK: K.person.sk(id) },
    }));
  }

  // ── PERSON: get by ID ─────────────────────────────────────────────────────

  async getPersonById(id: string): Promise<PersonEntity | null> {
    const res = await client.send(new GetCommand({
      TableName: TABLE,
      Key: { PK: K.person.pk(id), SK: K.person.sk(id) },
    }));
    return res.Item ? this.mapPerson(res.Item) : null;
  }

  // ── PERSON: get by email (GSI2) ───────────────────────────────────────────

  async getPersonByEmail(email: string): Promise<PersonEntity | null> {
    const res = await client.send(new QueryCommand({
      TableName:                 TABLE,
      IndexName:                 'GSI2',
      KeyConditionExpression:    'GSI2PK = :pk',
      ExpressionAttributeValues: { ':pk': K.person.gsi2pk(email) },
      Limit:                     1,
    }));
    return res.Items?.[0] ? this.mapPerson(res.Items[0]) : null;
  }

  // ── PERSON: paginated list (GSI1, newest first) ───────────────────────────

  async listPeople(limit: number, lastKey?: string): Promise<PaginatedResult<PersonEntity>> {
    const exclusiveStartKey = lastKey
      ? (JSON.parse(Buffer.from(lastKey, 'base64').toString()) as Record<string, unknown>)
      : undefined;

    const res = await client.send(new QueryCommand({
      TableName:                 TABLE,
      IndexName:                 'GSI1',
      KeyConditionExpression:    'GSI1PK = :pk',
      ExpressionAttributeValues: { ':pk': K.person.gsi1pk() },
      ScanIndexForward:          false,
      Limit:                     limit,
      ExclusiveStartKey:         exclusiveStartKey,
    }));

    return {
      items:   (res.Items ?? []).map(this.mapPerson.bind(this)),
      lastKey: res.LastEvaluatedKey
        ? Buffer.from(JSON.stringify(res.LastEvaluatedKey)).toString('base64')
        : undefined,
    };
  }

  // ── TOKEN INDEX: write ────────────────────────────────────────────────────

  async writeTokenIndex(person: PersonEntity): Promise<void> {
    const prefixes = extractPrefixSet(person);
    if (prefixes.size === 0) return;

    const writes: WriteRequest[] = [...prefixes].map(prefix => ({
      PutRequest: {
        Item: {
          PK:           K.token.pk(prefix),
          SK:           K.token.sk(person.createdAt, person.id),
          type:         'TOKEN_INDEX',
          personId:     person.id,
          prefix,
          firstName:    person.firstName,
          lastName:     person.lastName,
          email:        person.email,
          phone:        person.phone,
          placeOfBirth: person.placeOfBirth,
          job:          person.job,
          createdAt:    person.createdAt,
        },
      },
    }));

    await batchWrite(writes);
  }

  // ── TOKEN INDEX: update (diff-based) ─────────────────────────────────────

  async updateTokenIndex(oldPerson: PersonEntity, newPerson: PersonEntity): Promise<void> {
    // Skip entirely when none of the four indexed fields changed
    if (!this.indexedFieldsChanged(oldPerson, newPerson)) return;

    const { toDelete, toWrite } = diffPrefixes(oldPerson, newPerson);

    const writes: WriteRequest[] = [
      ...toDelete.map(prefix => ({
        DeleteRequest: {
          Key: {
            PK: K.token.pk(prefix),
            SK: K.token.sk(oldPerson.createdAt, oldPerson.id),
          },
        },
      })),
      ...toWrite.map(prefix => ({
        PutRequest: {
          Item: {
            PK:           K.token.pk(prefix),
            SK:           K.token.sk(newPerson.createdAt, newPerson.id),
            type:         'TOKEN_INDEX',
            personId:     newPerson.id,
            prefix,
            firstName:    newPerson.firstName,
            lastName:     newPerson.lastName,
            email:        newPerson.email,
            phone:        newPerson.phone,
            placeOfBirth: newPerson.placeOfBirth,
            job:          newPerson.job,
            createdAt:    newPerson.createdAt,
          },
        },
      })),
    ];

    if (writes.length > 0) await batchWrite(writes);
  }

  // ── TOKEN INDEX: delete ───────────────────────────────────────────────────

  async deleteTokenIndex(person: PersonEntity): Promise<void> {
    const prefixes = extractPrefixSet(person);
    if (prefixes.size === 0) return;

    const deletes: WriteRequest[] = [...prefixes].map(prefix => ({
      DeleteRequest: {
        Key: {
          PK: K.token.pk(prefix),
          SK: K.token.sk(person.createdAt, person.id),
        },
      },
    }));

    await batchWrite(deletes);
  }

  // ── TOKEN INDEX: text search ──────────────────────────────────────────────

  async textSearch(
    tokens:    string[],
    pageSize:  number,
    cursorSk?: string,
  ): Promise<TextSearchResult> {
    const FETCH_LIMIT = Math.max(200, pageSize * 10);

    // Query all token partitions in parallel
    const tokenResults: RawTokenItem[][] = await Promise.all(
      tokens.map(token => this.queryTokenPrefix(token, FETCH_LIMIT, cursorSk)),
    );

    // Short-circuit: any token with zero matches → empty intersection
    if (tokenResults.some(r => r.length === 0)) {
      return { items: [], lastCursorSk: undefined };
    }

    // Sort ascending by size (rarest first) to minimise intersection work
    const sorted = [...tokenResults].sort((a, b) => a.length - b.length);

    let intersectionIds = new Set(sorted[0].map(item => item.personId));
    for (let i = 1; i < sorted.length; i++) {
      if (intersectionIds.size === 0) break;
      const otherIds = new Set(sorted[i].map(item => item.personId));
      intersectionIds = new Set([...intersectionIds].filter(id => otherIds.has(id)));
    }

    if (intersectionIds.size === 0) {
      return { items: [], lastCursorSk: undefined };
    }

    const intersected = sorted[0].filter(item => intersectionIds.has(item.personId));
    const page        = intersected.slice(0, pageSize);
    const lastItem    = page[page.length - 1];

    return {
      items: page.map(item => ({
        personId:     item.personId,
        sk:           item.sk,
        firstName:    item.firstName,
        lastName:     item.lastName,
        email:        item.email,
        phone:        item.phone,
        placeOfBirth: item.placeOfBirth,
        job:          item.job,
        createdAt:    item.createdAt,
      })),
      lastCursorSk: lastItem?.sk,
    };
  }

  // ── Private helpers ───────────────────────────────────────────────────────

  private async queryTokenPrefix(
    prefix:    string,
    limit:     number,
    cursorSk?: string,
  ): Promise<RawTokenItem[]> {
    const base = {
      TableName:            TABLE,
      ProjectionExpression: 'personId, SK, firstName, lastName, email, phone, placeOfBirth, job, createdAt',
      ScanIndexForward:     false,
      Limit:                limit,
    };

    const res = cursorSk
      ? await client.send(new QueryCommand({
          ...base,
          KeyConditionExpression:    'PK = :pk AND SK < :cursor',
          ExpressionAttributeValues: { ':pk': K.token.pk(prefix), ':cursor': cursorSk },
        }))
      : await client.send(new QueryCommand({
          ...base,
          KeyConditionExpression:    'PK = :pk AND begins_with(SK, :pfx)',
          ExpressionAttributeValues: { ':pk': K.token.pk(prefix), ':pfx': 'CREATED#' },
        }));

    return (res.Items ?? []).map(item => ({
      personId:     item.personId     as string,
      sk:           item.SK           as string,
      firstName:    item.firstName    as string,
      lastName:     item.lastName     as string,
      email:        item.email        as string,
      phone:        item.phone        as string,
      placeOfBirth: item.placeOfBirth as string,
      job:          item.job          as string,
      createdAt:    item.createdAt    as string,
    }));
  }

  private indexedFieldsChanged(prev: PersonEntity, next: PersonEntity): boolean {
    return (
      prev.firstName    !== next.firstName    ||
      prev.lastName     !== next.lastName     ||
      prev.job          !== next.job          ||
      prev.placeOfBirth !== next.placeOfBirth
    );
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  private mapPerson(item: Record<string, any>): PersonEntity {
    return {
      id:           item.id,
      firstName:    item.firstName,
      lastName:     item.lastName,
      email:        item.email,
      phone:        item.phone,
      placeOfBirth: item.placeOfBirth,
      job:          item.job,
      createdAt:    item.createdAt,
      updatedAt:    item.updatedAt,
    };
  }
}
