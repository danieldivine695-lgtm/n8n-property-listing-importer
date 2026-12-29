# Property Listing Importer

Turns property brochures and price sheets in Google Drive into WordPress listing drafts.

Built by Divine Iweajunwa with **Claude Code** and **n8n**.

## How it works

The team drops a project folder into **Incoming listings** on Drive (brochure, price sheet, floor plans, photos) and adds a file named **READY**.
- Claude reads the PDFs and price sheet together and returns strict fields: developer, community, type, starting price, beds, sizes, completion, handover, payment plan, unit types, amenities, description, SEO title and meta
- checks: payment plan adds up to 100%, dates are YYYY-MM, ranges in order, currency allowed, developer, community and type match existing WordPress terms
- photos, floor plans and the brochure upload to the media library; the listing is created as a **draft** with JetEngine meta fields, gallery and terms
- the reviewer gets the edit link and every flag; nothing is published automatically
- each Drive folder is imported once (data table **Listing imports**); delete its row to run it again

## Flow

Pink steps start the workflow. Orange steps use AI.

```mermaid
flowchart TD
  n1(["Every 30 minutes"]):::trigger
  n2(["Run by hand"]):::trigger
  n3["Settings"]
  n4["Create imports table"]
  n5["WordPress: developers"]
  n6["WordPress: communities"]
  n7["WordPress: property types"]
  n8["Drive: listing folders"]
  n9["Imported folders"]
  n10["Pick new folders"]
  n11["Drive: folder files"]
  n12["Sort files"]
  n13{"Folder ready?"}
  n14{"Has documents?"}
  n15["Documents to read"]
  n16["Drive: download document"]
  n17["Read documents"]
  n18["Claude: read listing documents"]:::ai
  n19["Check listing"]
  n20{"Listing complete?"}
  n21["Files to upload"]
  n22["Drive: download media"]
  n23["WordPress: upload media"]
  n24["Build drafts"]
  n25["WordPress: create draft"]
  n26["Import result"]
  n27["Listing problem"]
  n28["Folder problem"]
  n29["Gmail: email reviewer"]
  n30["Import row"]
  n31["Save import"]
  n1 --> n3
  n2 --> n3
  n3 --> n4
  n4 --> n5
  n5 --> n6
  n6 --> n7
  n7 --> n8
  n8 --> n9
  n9 --> n10
  n10 --> n11
  n11 --> n12
  n12 --> n13
  n13 -->|yes| n14
  n14 -->|yes| n15
  n14 -->|no| n28
  n15 --> n16
  n16 --> n17
  n17 --> n18
  n18 --> n19
  n19 --> n20
  n20 -->|yes| n21
  n20 -->|no| n27
  n21 --> n22
  n22 --> n23
  n23 --> n24
  n24 --> n25
  n25 --> n26
  n26 --> n29
  n26 --> n30
  n27 --> n29
  n27 --> n30
  n28 --> n29
  n28 --> n30
  n30 --> n31
  classDef trigger fill:#fde8e4,stroke:#ea4b71,color:#1f1f1f
  classDef ai fill:#f6e7d8,stroke:#d97757,color:#1f1f1f
```

## Connections it needs

| Credential | n8n type | Used by |
| --- | --- | --- |
| WordPress application password | Basic Auth | WordPress: developers, WordPress: communities, WordPress: property types, WordPress: upload media, WordPress: create draft |
| Google Drive (client account) | Google Drive OAuth2 | Drive: listing folders, Drive: folder files, Drive: download document, Drive: download media |
| Claude API key (x-api-key) | Header Auth | Claude: read listing documents |
| Gmail (client account) | Gmail OAuth2 | Gmail: email reviewer |

## Setup

1. Download [`workflow.json`](workflow.json).
2. In n8n, create a new workflow, open the **⋯** menu and choose **Import from file**.
3. Open each step that is missing a credential and choose your own.
4. Open the **Settings** step and replace the sample company details, ids and limits.
5. Use the **Run by hand** trigger to start it once without waiting for the schedule.
6. Check the results, then switch the workflow on.

**What to prepare:** WordPress application password (Basic Auth), Google Drive OAuth2, Claude key. JetEngine post type and meta fields need *Show in REST API* on. Field and taxonomy names are in **Settings**.

The workflow was built on n8n 2.50. It comes switched off, with sample company details and no saved credentials.

## Code and tests

| File | What is in it |
| --- | --- |
| [`workflow.json`](workflow.json) | The importable workflow (31 steps) |
| [`logic.js`](logic.js) | The functions inside the Code steps |
| [`test.js`](test.js) | 6 tests on fictional sample data, with mocked API answers |

```bash
npm install
npm test
```
