// Runs the Code steps and key expressions inside workflow.json on sample data with mocked API answers. Run: npm test
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { DateTime } = require('luxon');

const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;
const load = () => JSON.parse(fs.readFileSync(path.join(__dirname, 'workflow.json'), 'utf8'));
const $now = DateTime.fromISO('2026-12-23T12:00:00', { zone: 'Africa/Lagos' }); // 05:00 Wednesday in Chicago
const answer = (data, stop = 'end_turn') => ({ json: { type: 'message', stop_reason: stop, content: [{ type: 'thinking', thinking: '' }, { type: 'text', text: JSON.stringify(data) }] } });
const apiError = { json: { error: { message: 'overloaded' } } };

function checkWiring(wf) {
  const names = new Set(wf.nodes.map((n) => n.name));
  assert.equal(names.size, wf.nodes.length, wf.name + ': duplicate node names');
  for (const [from, c] of Object.entries(wf.connections)) {
    assert.ok(names.has(from), wf.name + ': unknown source ' + from);
    c.main.flat().forEach((t) => assert.ok(names.has(t.node), wf.name + ': unknown target ' + t.node));
  }
  wf.nodes.filter((n) => n.type.endsWith('.code')).forEach((n) => new AsyncFunction('$', '$input', '$json', '$now', n.parameters.jsCode));
  const ids = new Set(wf.nodes.map((n) => n.id));
  assert.equal(ids.size, wf.nodes.length, wf.name + ': duplicate node ids');
  wf.nodes.filter((n) => n.type.endsWith('.httpRequest') && n.parameters.authentication).forEach((n) => assert.ok(n.credentials, n.name + ' has no credential'));
}

async function run(wf, name, input, ctx, pairs = {}) {
  const n = wf.nodes.find((x) => x.name === name);
  assert.ok(n, 'no node ' + name);
  const fn = new AsyncFunction('$', '$input', '$json', '$now', n.parameters.jsCode);
  const self = { helpers: { getBinaryDataBuffer: async (i, key) => Buffer.from(input[i].binary[key].data, 'base64') } };
  const accessor = (i) => (node) => {
    const out = ctx[node];
    const pick = (k) => (pairs[node] ? pairs[node][k] : (out || [])[k]);
    return { all: () => out || [], first: () => (out || [])[0], isExecuted: !!out, item: pick(i), itemMatching: pick };
  };
  const $input = { all: () => input, first: () => input[0] };
  let out;
  if (n.parameters.mode === 'runOnceForEachItem') {
    out = [];
    for (let i = 0; i < input.length; i++) out.push(await fn.call(self, accessor(i), $input, input[i].json, $now));
  } else {
    out = await fn.call(self, accessor(0), $input, undefined, $now);
  }
  ctx[name] = out;
  return out;
}

function expr(wf, name, key, item, ctx, i = 0) {
  const n = wf.nodes.find((x) => x.name === name);
  const raw = key.split('.').reduce((o, k) => o[k], n.parameters);
  assert.ok(raw.startsWith('='), name + '.' + key + ' is not an expression');
  const $ = (node) => ({ first: () => ctx[node][0], all: () => ctx[node], item: ctx[node][i] });
  return raw.slice(1).replace(/\{\{([\s\S]+?)\}\}/g, (_, js) => {
    const v = new Function('$', '$json', '$now', 'return (' + js + ');')($, item.json, $now);
    return typeof v === 'string' ? v : JSON.stringify(v);
  });
}

let passed = 0;
const test = async (title, fn) => { await fn(); passed++; console.log('ok  ' + title); };

(async () => {
  const wf = load();
  checkWiring(wf);
  const ctx = {};
  const listing = {
    name: 'Creek Vista Residences', developer: 'Azure Bay Developments', country: 'United Arab Emirates', city: 'Dubai', community: 'Dubai Creek Harbour',
    property_type: 'apartment', listing_category: 'off_plan', starting_price: 1650000, currency: 'AED', price_note: 'Starting price for a 1 bedroom',
    bedrooms_min: 1, bedrooms_max: 3, size_min: 742, size_max: 1680, size_unit: 'sqft', completion_date: '2029-06', handover_date: '2029-09',
    payment_plan: [{ milestone: 'On booking', percent: 10 }, { milestone: 'During construction', percent: 50 }, { milestone: 'On handover', percent: 40 }],
    unit_types: [{ type: '1 bedroom', bedrooms: 1, size_min: 742, size_max: 810, price_from: 1650000 }, { type: '3 bedroom', bedrooms: 3, size_min: 1540, size_max: 1680, price_from: 3420000 }],
    amenities: ['infinity pool', 'gym', 'kids play area', 'retail podium'],
    description: 'Creek Vista Residences is a new tower in Dubai Creek Harbour with 1 to 3 bedroom apartments.\n\nResidents get a pool, gym and play area, with shops on the podium level.',
    short_summary: '1 to 3 bedroom off-plan apartments in Dubai Creek Harbour by Azure Bay, from AED 1.65M.',
    seo_title: 'Creek Vista Residences, Dubai Creek Harbour | 1-3 Bed Apartments', meta_description: 'Off-plan 1 to 3 bedroom apartments by Azure Bay in Dubai Creek Harbour from AED 1,650,000. 10/50/40 payment plan, handover 2029.',
    unclear_fields: [] };
  await test('listings: new, ready folders are picked and sorted into documents and media', async () => {
    await run(wf, 'Settings', [], ctx);
    ctx['WordPress: developers'] = [{ json: { body: [{ id: 11, name: 'Azure Bay Developments', slug: 'azure-bay-developments' }] } }];
    ctx['WordPress: communities'] = [{ json: { body: [{ id: 21, name: 'Dubai Creek Harbour', slug: 'dubai-creek-harbour' }] } }];
    ctx['WordPress: property types'] = [{ json: { body: [{ id: 31, name: 'Apartment', slug: 'apartment' }, { id: 32, name: 'Villa', slug: 'villa' }] } }];
    ctx['Drive: listing folders'] = [{ json: { files: [{ id: 'f0', name: 'Old project' }, { id: 'f1', name: 'Creek Vista Residences' }, { id: 'f2', name: 'Palm Shore Villas' }, { id: 'f3', name: '_templates' }] } }];
    ctx['Imported folders'] = [{ json: { folder_id: 'f0' } }];
    const picked = await run(wf, 'Pick new folders', [], ctx);
    assert.deepEqual(picked.map((p) => p.json.id), ['f1', 'f2']);
    assert.match(expr(wf, 'Drive: folder files', 'queryParameters.parameters.0.value', picked[0], ctx), /^'f1' in parents/);
    const f = (id, name, mimeType, size) => ({ id, name, mimeType, size: String(size || 1000) });
    const sorted = await run(wf, 'Sort files', [
      { json: { files: [f('a1', 'Creek Vista brochure.pdf', 'application/pdf'), f('a2', 'Price list Dec.pdf', 'application/pdf'), f('a3', 'Floor plans.pdf', 'application/pdf'),
        f('a4', 'pool.jpg', 'image/jpeg'), f('a5', 'lobby.jpg', 'image/jpeg'), f('a6', 'view.png', 'image/png'), f('a7', 'READY', 'text/plain')] } },
      { json: { files: [f('b1', 'villa.jpg', 'image/jpeg')] } }], ctx);
    assert.equal(sorted[0].json.ready, true);
    assert.deepEqual(sorted[0].json.docs.map((d) => d.kind), ['brochure', 'price_sheet', 'floor_plan']);
    assert.equal(sorted[0].json.photos.length, 3);
    assert.equal(sorted[1].json.ready, false, 'folder without READY waits');
    ctx['Has documents?'] = [sorted[0]];
    const docs = await run(wf, 'Documents to read', [sorted[0]], ctx);
    assert.equal(docs.length, 3);
    assert.equal(docs[0].json.url, 'https://www.googleapis.com/drive/v3/files/a1?alt=media');
  });
  await test('listings: documents go to Claude together as PDF blocks', async () => {
    const pdf = Buffer.from('%PDF-1.7 sample').toString('base64');
    const downloads = ctx['Documents to read'].map(() => ({ json: {}, binary: { data: { data: pdf, mimeType: 'application/pdf' } } }));
    downloads[2] = { json: { error: { message: 'timeout' } } };
    const reqs = await run(wf, 'Read documents', downloads, ctx);
    assert.equal(reqs.length, 1);
    const blocks = reqs[0].json.request.messages[0].content;
    assert.deepEqual(blocks.map((b) => b.type), ['document', 'document', 'text']);
    assert.equal(blocks[0].source.media_type, 'application/pdf');
    assert.match(reqs[0].json.plan.problems.join(), /Floor plans\.pdf could not be downloaded/);
    assert.equal(JSON.parse(expr(wf, 'Claude: read listing documents', 'jsonBody', reqs[0], ctx)).model, 'claude-opus-5-6');
  });
  await test('listings: checks pass, taxonomies match, post is a draft with JetEngine meta', async () => {
    const checked = await run(wf, 'Check listing', [answer(listing)], ctx);
    const c = checked[0].json;
    assert.equal(c.ok, true);
    assert.equal(c.post.status, 'draft');
    assert.deepEqual([c.post['property-developer'], c.post['property-community'], c.post['property-type']], [[11], [21], [31]]);
    assert.equal(c.post.meta.starting_price, '1650000');
    assert.equal(c.post.meta.completion_date, '2029-06');
    assert.ok(c.post.meta.seo_title.length <= 60 && c.post.meta.seo_description.length <= 155);
    assert.equal(c.post.slug, 'creek-vista-residences-dubai-creek-harbour');
    assert.match(c.flags.join(), /could not be downloaded/);
    const bad = Object.assign({}, listing, { developer: 'Nakheel', payment_plan: [{ milestone: 'Booking', percent: 20 }, { milestone: 'Handover', percent: 70 }], handover_date: 'Q3 2029' });
    const flagged = (await run(wf, 'Check listing', [answer(bad)], ctx))[0].json;
    assert.match(flagged.flags.join('|'), /Payment plan adds up to 90%/);
    assert.match(flagged.flags.join('|'), /developer "Nakheel" is not in WordPress yet/);
    assert.match(flagged.flags.join('|'), /handover date "Q3 2029" is not YYYY-MM/);
    ctx['Check listing'] = checked;
  });
  await test('listings: media upload, draft with gallery, reviewer email and import row', async () => {
    ctx['Listing complete?'] = ctx['Check listing'];
    const ups = await run(wf, 'Files to upload', ctx['Check listing'], ctx);
    assert.deepEqual(ups.map((u) => u.json.role), ['photo', 'photo', 'photo', 'floor_plan', 'brochure']);
    assert.equal(expr(wf, 'WordPress: upload media', 'headerParameters.parameters.0.value', { json: {} }, ctx, 0), 'attachment; filename="lobby.jpg"');
    const media = [{ json: { id: 501 } }, { json: { id: 502 } }, { json: { error: { message: 'upload failed' } } }, { json: { id: 504 } }, { json: { id: 505 } }];
    const drafts = await run(wf, 'Build drafts', media, ctx);
    const d = drafts[0].json;
    assert.equal(d.post.featured_media, 501);
    assert.equal(d.post.meta.gallery, '501,502');
    assert.equal(d.post.meta.floor_plans, '504');
    assert.equal(d.post.meta.brochure, '505');
    assert.match(d.flags.join(), /1 of 5 files did not upload/);
    assert.equal(expr(wf, 'WordPress: create draft', 'url', drafts[0], ctx), 'https://properties.example.com/wp-json/wp/v2/properties');
    assert.equal(JSON.parse(expr(wf, 'WordPress: create draft', 'jsonBody', drafts[0], ctx)).status, 'draft');
    const res = await run(wf, 'Import result', [{ json: { id: 9001, status: 'draft' } }], ctx, { 'Build drafts': drafts });
    assert.equal(res[0].json.row.status, 'draft_created');
    assert.equal(res[0].json.row.edit_link, 'https://properties.example.com/wp-admin/post.php?post=9001&action=edit');
    assert.match(res[0].json.email.subject, /^Listing draft ready: Creek Vista Residences/);
    const failed = await run(wf, 'Import result', [{ json: { error: { message: 'rest_forbidden' } } }], ctx, { 'Build drafts': drafts });
    assert.equal(failed[0].json.row.status, 'failed');
    const row = await run(wf, 'Import row', res, ctx);
    assert.deepEqual(Object.keys(row[0].json), ['folder_id', 'folder_name', 'status', 'wp_post_id', 'edit_link', 'flags', 'imported_at']);
  });
  await test('listings: incomplete listings and folders without documents email the reviewer', async () => {
    const p = await run(wf, 'Listing problem', [{ json: { folder_id: 'f9', name: 'Hills Park', flags: ['No starting price in the documents'], ok: false } }], ctx);
    assert.match(p[0].json.email.body, /No starting price/);
    const fp = await run(wf, 'Folder problem', [{ json: { folder_id: 'f8', folder_name: 'Bay Lofts', problems: ['No brochure or price sheet found'] } }], ctx);
    assert.equal(fp[0].json.row.status, 'failed');
    assert.equal(expr(wf, 'Gmail: email reviewer', 'sendTo', fp[0], ctx), 'listings@example.com');
  });

  await test('the workflow file is wired correctly, switched off and holds no saved credential', () => {
    const wf = require('./workflow.json');
    const names = new Set(wf.nodes.map((n) => n.name));
    assert.equal(names.size, wf.nodes.length, 'step names are unique');
    assert.equal(wf.active, false);
    for (const [from, outputs] of Object.entries(wf.connections)) {
      assert.ok(names.has(from), 'unknown step ' + from);
      for (const target of outputs.main.flat()) assert.ok(names.has(target.node), 'unknown step ' + target.node);
    }
    for (const n of wf.nodes) for (const c of Object.values(n.credentials || {})) assert.equal(c.id, null, n.name + ' carries a saved credential');
  });

  console.log('\n' + passed + ' tests passed');
})().catch((e) => { console.error(e); process.exit(1); });
