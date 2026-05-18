/**
 * Structural checks for the simplified English SEO prototype.
 * Adapted from the full pipeline's eval/structural-checks.ts.
 * Validates schema compliance, keyword coverage, and graph integrity.
 */

export interface CheckResult {
  name: string;
  passed: boolean;
  message: string;
  severity: "error" | "warning";
}

// ── keyword-expand checks ──

export function checkKeywordExpand(
  input: { topic: string },
  output: {
    intent_matrix?: { entities?: string[]; actions?: string[]; problems?: string[] };
    keywords?: { keyword: string; intent_tag?: string; cluster_id?: string; strategic_layer?: string }[];
    clusters?: { cluster_id: string; label: string; layer: string; keywords: string[] }[];
    expansion_notes?: string;
  }
): CheckResult[] {
  const results: CheckResult[] = [];
  const kws = output.keywords ?? [];

  results.push({
    name: "ke-count-range",
    passed: kws.length >= 20 && kws.length <= 60,
    message: `Keyword count: ${kws.length} (expected 20-60)`,
    severity: "error",
  });

  results.push({
    name: "ke-intent-matrix-present",
    passed: !!output.intent_matrix?.entities?.length && !!output.intent_matrix?.actions?.length,
    message: output.intent_matrix
      ? `Matrix: ${output.intent_matrix.entities?.length ?? 0} entities × ${output.intent_matrix.actions?.length ?? 0} actions`
      : "Intent matrix missing",
    severity: "error",
  });

  const validIntents = new Set(["informational", "commercial", "transactional", "navigational"]);
  const badIntents = kws.filter((k) => k.intent_tag && !validIntents.has(k.intent_tag));
  results.push({
    name: "ke-valid-intents",
    passed: badIntents.length === 0,
    message: badIntents.length === 0
      ? "All intent tags valid"
      : `Invalid intents: ${badIntents.map((k) => `${k.keyword}=${k.intent_tag}`).join(", ")}`,
    severity: "error",
  });

  const dupes = kws.map((k) => k.keyword.toLowerCase()).filter((kw, i, arr) => arr.indexOf(kw) !== i);
  results.push({
    name: "ke-no-duplicates",
    passed: dupes.length === 0,
    message: dupes.length === 0 ? "No duplicate keywords" : `Duplicates: ${[...new Set(dupes)].join(", ")}`,
    severity: "error",
  });

  const clusters = output.clusters ?? [];
  results.push({
    name: "ke-has-clusters",
    passed: clusters.length >= 2 && clusters.length <= 8,
    message: `Cluster count: ${clusters.length} (expected 2-8)`,
    severity: "error",
  });

  results.push({
    name: "ke-has-expansion-notes",
    passed: !!output.expansion_notes && output.expansion_notes.length > 10,
    message: output.expansion_notes ? "Expansion notes present" : "Missing expansion_notes",
    severity: "warning",
  });

  return results;
}

// ── topic-graph checks ──

export function checkTopicGraph(
  output: {
    nodes?: {
      intent_id: string;
      strategic_layer: string;
      parent_pillar: string | null;
      sibling_intents?: string[];
      cross_cluster_links?: string[];
      priority_score: number;
      content_type?: string;
    }[];
  }
): CheckResult[] {
  const results: CheckResult[] = [];
  const nodes = output.nodes ?? [];

  results.push({
    name: "tg-has-nodes",
    passed: nodes.length >= 3,
    message: `Node count: ${nodes.length} (min 3)`,
    severity: "error",
  });

  const validLayers = new Set(["L1_Pillar", "L2_Support", "L3_Tool"]);
  const badLayers = nodes.filter((n) => !validLayers.has(n.strategic_layer));
  results.push({
    name: "tg-valid-layers",
    passed: badLayers.length === 0,
    message: badLayers.length === 0
      ? "All layers valid"
      : `Invalid layers: ${badLayers.map((n) => `${n.intent_id}=${n.strategic_layer}`).join(", ")}`,
    severity: "error",
  });

  const l1Nodes = nodes.filter((n) => n.strategic_layer === "L1_Pillar");
  const l1Ids = new Set(l1Nodes.map((n) => n.intent_id));

  results.push({
    name: "tg-has-l1-pillars",
    passed: l1Nodes.length >= 1,
    message: `L1 Pillar count: ${l1Nodes.length}`,
    severity: "error",
  });

  const missingParent = nodes.filter(
    (n) => n.strategic_layer !== "L1_Pillar" && (!n.parent_pillar || !l1Ids.has(n.parent_pillar))
  );
  results.push({
    name: "tg-parent-pillar-valid",
    passed: missingParent.length === 0,
    message: missingParent.length === 0
      ? "All non-L1 nodes have valid parent_pillar"
      : `Invalid parent_pillar: ${missingParent.map((n) => n.intent_id).join(", ")}`,
    severity: "error",
  });

  const noSiblings = nodes.filter((n) => (!n.sibling_intents || n.sibling_intents.length === 0) && nodes.length > 3);
  results.push({
    name: "tg-has-siblings",
    passed: noSiblings.length === 0,
    message: noSiblings.length === 0
      ? "All nodes have sibling_intents"
      : `Missing siblings: ${noSiblings.length} node(s)`,
    severity: "warning",
  });

  const noCrossLinks = nodes.filter(
    (n) => (!n.cross_cluster_links || n.cross_cluster_links.length === 0) && nodes.length > 3
  );
  results.push({
    name: "tg-has-cross-cluster-links",
    passed: noCrossLinks.length === 0,
    message: noCrossLinks.length === 0
      ? "All nodes have cross_cluster_links"
      : `Missing cross-links: ${noCrossLinks.length} node(s)`,
    severity: "warning",
  });

  const nodeIds = new Set(nodes.map((n) => n.intent_id));
  const danglingRefs: string[] = [];
  for (const node of nodes) {
    for (const ref of [...(node.sibling_intents ?? []), ...(node.cross_cluster_links ?? [])]) {
      if (!nodeIds.has(ref)) danglingRefs.push(`${node.intent_id} → ${ref}`);
    }
  }
  results.push({
    name: "tg-no-dangling-refs",
    passed: danglingRefs.length === 0,
    message: danglingRefs.length === 0
      ? "No dangling node references"
      : `Dangling: ${danglingRefs.slice(0, 5).join(", ")}`,
    severity: "warning",
  });

  return results;
}

// ── content-planner checks ──

export function checkContentPlanner(
  output: {
    articles?: {
      article_id: string;
      title: string;
      outline?: { h1?: string; sections?: { heading: string }[] };
      defensibility_score?: number;
    }[];
    priority_sequence?: string[];
    total_articles?: number;
  }
): CheckResult[] {
  const results: CheckResult[] = [];
  const articles = output.articles ?? [];

  results.push({
    name: "cp-has-articles",
    passed: articles.length >= 2,
    message: `Article count: ${articles.length} (min 2)`,
    severity: "error",
  });

  results.push({
    name: "cp-has-priority-sequence",
    passed: !!output.priority_sequence && output.priority_sequence.length > 0,
    message: output.priority_sequence
      ? `Priority sequence: ${output.priority_sequence.length} articles`
      : "Missing priority_sequence",
    severity: "error",
  });

  const articleIds = new Set(articles.map((a) => a.article_id));
  const missingInSeq = (output.priority_sequence ?? []).filter((id) => !articleIds.has(id));
  results.push({
    name: "cp-sequence-matches-articles",
    passed: missingInSeq.length === 0,
    message: missingInSeq.length === 0
      ? "All priority_sequence IDs match articles"
      : `Unknown IDs in sequence: ${missingInSeq.join(", ")}`,
    severity: "error",
  });

  const noOutline = articles.filter((a) => !a.outline?.h1 || !a.outline?.sections?.length);
  results.push({
    name: "cp-articles-have-outlines",
    passed: noOutline.length === 0,
    message: noOutline.length === 0
      ? "All articles have outlines with H1 and sections"
      : `Missing outlines: ${noOutline.map((a) => a.article_id).join(", ")}`,
    severity: "error",
  });

  return results;
}

// ── writer checks ──

export function checkWriter(
  output: { content?: string; word_count?: number; metadata?: { primary_keyword?: string } },
  brief: { primary_keyword?: string }
): CheckResult[] {
  const results: CheckResult[] = [];
  const content = output.content ?? "";

  const bannedOpeners = ["In today's fast-paced world", "In today's digital age", "With the rise of", "In the modern world"];
  const hasBanned = bannedOpeners.some((o) => content.trimStart().toLowerCase().startsWith(o.toLowerCase()));
  results.push({
    name: "wr-no-banned-opener",
    passed: !hasBanned,
    message: hasBanned ? "BANNED generic opener detected" : "No banned openers",
    severity: "error",
  });

  const primaryKw = brief.primary_keyword ?? output.metadata?.primary_keyword ?? "";
  if (primaryKw) {
    const first500 = content.slice(0, 500).toLowerCase();
    results.push({
      name: "wr-primary-kw-in-opening",
      passed: first500.includes(primaryKw.toLowerCase()),
      message: first500.includes(primaryKw.toLowerCase())
        ? `Primary keyword "${primaryKw}" in first 500 chars`
        : `Primary keyword "${primaryKw}" NOT in first 500 chars`,
      severity: "error",
    });
  }

  const hasH2 = /## /.test(content);
  results.push({
    name: "wr-has-h2-headings",
    passed: hasH2,
    message: hasH2 ? "H2 headings present" : "No H2 headings found",
    severity: "error",
  });

  const hasFaq = /FAQ|Frequently Asked/i.test(content);
  results.push({
    name: "wr-has-faq",
    passed: hasFaq,
    message: hasFaq ? "FAQ section present" : "No FAQ section found",
    severity: "error",
  });

  const wordCount = output.word_count ?? content.split(/\s+/).length;
  results.push({
    name: "wr-word-count",
    passed: wordCount >= 800,
    message: `Word count: ${wordCount} (min 800)`,
    severity: "error",
  });

  return results;
}

// ── Aggregate runner ──

export function runAllStructuralChecks(
  stage: string,
  input: unknown,
  output: unknown,
  brief?: unknown
): CheckResult[] {
  switch (stage) {
    case "keyword-expand":
      return checkKeywordExpand(
        input as Parameters<typeof checkKeywordExpand>[0],
        output as Parameters<typeof checkKeywordExpand>[1]
      );
    case "topic-graph":
      return checkTopicGraph(output as Parameters<typeof checkTopicGraph>[0]);
    case "content-planner":
      return checkContentPlanner(output as Parameters<typeof checkContentPlanner>[0]);
    case "writer":
      return checkWriter(
        output as Parameters<typeof checkWriter>[0],
        (brief ?? {}) as Parameters<typeof checkWriter>[1]
      );
    default:
      return [];
  }
}
