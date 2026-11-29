// Every Cypher statement in the product lives here, so "Show query" can display exactly what ran.

export const IS_EMPTY = `MATCH (n) RETURN count(n) AS n`;

export const INDEXES = ['Variant', 'Collection', 'Discount', 'Tag', 'Class'].map(
  (label) => `CREATE INDEX ${label.toLowerCase()}_id IF NOT EXISTS FOR (n:${label}) ON (n.id)`,
);

export const CREATE_STORE = `CREATE (:Store {id: 'store', plus: $plus})`;
export const CREATE_CLASSES = `UNWIND ['product', 'order', 'shipping'] AS id CREATE (:Class {id: id})`;
export const CREATE_COLLECTIONS = `UNWIND $rows AS r CREATE (:Collection {id: r.id, title: r.title})`;
export const CREATE_VARIANTS = `UNWIND $rows AS r
CREATE (v:Variant {id: r.id, title: r.title, price: r.price})
SET v.cost = r.cost, v.image = r.image`;
export const CREATE_DISCOUNTS = `UNWIND $rows AS r
CREATE (d:Discount {id: r.id, title: r.title, class: r.class, method: r.method, bps: r.bps, off: r.off,
  all_variants: r.allVariants, min_subtotal: r.minSubtotal, supported: r.supported})
SET d.starts = r.starts, d.ends = r.ends`;
export const CREATE_TAGS = `UNWIND $rows AS id CREATE (:Tag {id: id})`;

const link = (from: string, type: string, to: string) => `UNWIND $rows AS r
MATCH (a:${from} {id: r.from}), (b:${to} {id: r.to})
CREATE (a)-[:${type}]->(b)`;

export const LINK_IN = link('Variant', 'IN', 'Collection');
export const LINK_VARIANT = link('Discount', 'APPLIES_TO', 'Variant');
export const LINK_COLLECTION = link('Discount', 'APPLIES_TO', 'Collection');
export const LINK_ALLOWS = link('Discount', 'ALLOWS', 'Class');
export const LINK_HAS_TAG = link('Discount', 'HAS_TAG', 'Tag');
export const LINK_ACCEPTS_TAG = link('Discount', 'ACCEPTS_TAG', 'Tag');

/** The combination rules. An edge exists only when both sides agree, and it records why. */
export const DERIVE_PAIRS = `MATCH (s:Store {id: 'store'})
MATCH (a:Discount {supported: true}), (b:Discount {supported: true})
WHERE a.id < b.id
  AND NOT (a.class = 'shipping' AND b.class = 'shipping')
  AND (a.starts IS NULL OR b.ends IS NULL OR a.starts < b.ends)
  AND (b.starts IS NULL OR a.ends IS NULL OR b.starts < a.ends)
  AND EXISTS { MATCH (a)-[:ALLOWS]->(k:Class) WHERE k.id = b.class }
  AND EXISTS { MATCH (b)-[:ALLOWS]->(k:Class) WHERE k.id = a.class }
  AND (NOT (a.class = 'product' AND b.class = 'product') OR (
    s.plus
    AND EXISTS { MATCH (a)-[:ACCEPTS_TAG]->(:Tag)<-[:HAS_TAG]-(b) }
    AND EXISTS { MATCH (b)-[:ACCEPTS_TAG]->(:Tag)<-[:HAS_TAG]-(a) }
  ))
CREATE (a)-[:COMBINES_WITH {
  key: a.id + '|' + b.id,
  rule: CASE WHEN a.class = 'product' AND b.class = 'product'
    THEN 'Each product discount accepts a tag on the other'
    ELSE 'Both discounts allow the other class: ' + a.class + ' and ' + b.class END
}]->(b)`;

export const VARIANTS = `MATCH (v:Variant)
RETURN v.id AS id, v.title AS title, v.price AS price, v.cost AS cost, v.image AS image
ORDER BY id`;

export const DISCOUNTS = `MATCH (d:Discount)
WHERE NOT d.id IN $disabled AND ($as_of IS NULL OR d.ends IS NULL OR d.ends > $as_of)
RETURN d.id AS id, d.class AS class, d.method AS method, d.bps AS bps, d.off AS off,
  d.all_variants AS allVariants, d.min_subtotal AS minSubtotal, d.supported AS supported
ORDER BY id`;

/** Which discounts reach a variant, directly or through a collection. */
export const SCOPE = `MATCH (v:Variant)-[:IN*0..1]->()<-[:APPLIES_TO]-(d:Discount)
RETURN DISTINCT v.id AS variant, d.id AS discount`;

/**
 * Grows fully connected groups by one discount, which must be a common neighbor of every member.
 * Edges run from lower to higher ID, so each group appears exactly once.
 * $profiles holds, for each distinct reach, the discounts that can be used there.
 */
export const EXTEND_GROUPS = `UNWIND $groups AS row
UNWIND row.members AS member
MATCH (:Discount {id: member})-[c:COMBINES_WITH]->(next:Discount)
WHERE NOT c.key IN $removed AND next.id IN $profiles[row.profile]
WITH row.profile AS profile, row.members AS members, next.id AS added, count(c) AS linked
WHERE linked = size(members)
RETURN profile, members + [added] AS members`;

/** Every pair of discounts that can be used together, as `lower|higher` IDs. */
export const PAIR_KEYS = `MATCH (:Discount)-[c:COMBINES_WITH]->(:Discount) RETURN c.key AS key`;

export const EXPLAIN_STACK = `MATCH (a:Discount)-[c:COMBINES_WITH]->(b:Discount)
WHERE a.id IN $stack AND b.id IN $stack
RETURN c.key AS key, a.id AS left, b.id AS right, c.rule AS rule
ORDER BY key`;

/** For fix ranking: each neighbor, and the tags that let a product pair stack. */
export const NEIGHBORS = `MATCH (d:Discount)-[c:COMBINES_WITH]-(other:Discount)
WHERE d.id IN $ids
RETURN d.id AS discount, other.class AS otherClass, c.key AS key,
  [(d)-[:ACCEPTS_TAG]->(t:Tag)<-[:HAS_TAG]-(other) | t.id] AS shared
ORDER BY discount, key`;

const readLinks = (from: string, type: string, to: string) => `MATCH (a:${from})-[:${type}]->(b:${to})
RETURN DISTINCT a.id AS from, b.id AS to`;

export const READ_IN = readLinks('Variant', 'IN', 'Collection');
export const READ_TO_VARIANT = readLinks('Discount', 'APPLIES_TO', 'Variant');
export const READ_TO_COLLECTION = readLinks('Discount', 'APPLIES_TO', 'Collection');
export const READ_ALLOWS = readLinks('Discount', 'ALLOWS', 'Class');
export const READ_HAS_TAG = readLinks('Discount', 'HAS_TAG', 'Tag');
export const READ_ACCEPTS_TAG = readLinks('Discount', 'ACCEPTS_TAG', 'Tag');
export const READ_PLUS = `MATCH (s:Store {id: 'store'}) RETURN s.plus AS plus`;
export const READ_COLLECTIONS = `MATCH (c:Collection) RETURN c.id AS id, c.title AS title ORDER BY id`;
export const READ_DISCOUNTS = `MATCH (d:Discount)
RETURN d.id AS id, d.title AS title, d.class AS class, d.method AS method, d.bps AS bps, d.off AS off,
  d.all_variants AS allVariants, d.min_subtotal AS minSubtotal, d.starts AS starts, d.ends AS ends,
  d.supported AS supported
ORDER BY id`;

export const WRITE_APP = `MERGE (a:App {id: 'app'}) SET a.json = $json`;
export const READ_APP = `MATCH (a:App {id: 'app'}) RETURN a.json AS json`;

/** The last write of a save. A slot without it is never opened. */
export const MARK_COMPLETE = `CREATE (:Save {id: 'save', generation: $generation})`;
export const READ_COMPLETE = `MATCH (s:Save {id: 'save'}) RETURN s.generation AS generation`;
export const UNMARK_COMPLETE = `MATCH (s:Save) DETACH DELETE s`;
export const CLEAR = `MATCH (n) DETACH DELETE n`;
