import pll from "../../data/formulas/pll.json" with { type: "json" };

type RouteNode = {
  id: string;
  label: string;
  facelets: string;
  highlight: number[];
  cameraLatitude: number;
  cameraLongitude: number;
  move?: string;
  next?: string;
};

export type RouteCell = RouteNode & {
  moves: string;
  column: number;
  row: number;
  span: number;
  incoming: Array<{ id: string; move: string; offset: number }>;
};

export type CubeRoutes = {
  title: string;
  caption?: string;
  groups: Array<{ cells: RouteCell[]; columns: number }>;
};

function invalid(message: string): never {
  throw new Error(`cube-routes: ${message}`);
}

function record(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

function text(value: unknown, name: string) {
  if (typeof value !== "string" || !value.trim()) invalid(`expected non-empty ${name}`);
  return value.trim();
}

function readMove(value: unknown, id: string) {
  if (!record(value)) return text(value, `${id}.move`);
  const variantId = text(value.pll, `${id}.move.pll`);
  for (const item of pll.items) {
    const variant = item.algos.find(entry => entry.id === variantId);
    if (variant) return variant.algo;
  }
  return invalid(`${id}: unknown PLL variant "${variantId}"`);
}

function sticker(value: unknown, id: string) {
  if (typeof value !== "string" || !/^[URFDLB][1-9]$/.test(value)) {
    invalid(`${id}: invalid sticker "${value}", expected U1 … B9`);
  }
  return "URFDLB".indexOf(value[0]) * 9 + Number(value[1]) - 1;
}

function readFacelets(value: unknown, base: string, id: string) {
  if (typeof value === "string" && /^[URFDLBX]{54}$/.test(value)) return value;
  if (!record(value)) invalid(`${id}: expected 54 facelets or a sticker map`);
  const result = [...base];
  for (const [key, color] of Object.entries(value)) {
    if (typeof color !== "string" || !/^[URFDLBX]$/.test(color)) invalid(`${id}: invalid color for ${key}`);
    result[sticker(key, id)] = color;
  }
  return result.join("");
}

function angle(value: unknown, fallback: number, id: string) {
  if (value === undefined) return fallback;
  if (typeof value !== "number" || !Number.isFinite(value)) invalid(`${id}: expected a camera angle in degrees`);
  return value;
}

export function parseCubeRoutes(config: Record<string, unknown>): CubeRoutes {
  const title = text(config.title, "title");
  if (!Array.isArray(config.nodes) || !config.nodes.length) invalid("expected non-empty nodes");
  const blank = "X".repeat(54);
  const base = config.base === undefined ? blank : readFacelets(config.base, blank, "base");
  const latitude = angle(config.cameraLatitude, 25, title);
  const longitude = angle(config.cameraLongitude, 35, title);
  const nodes = new Map<string, RouteNode>();
  const incoming = new Map<string, RouteNode[]>();

  for (const entry of config.nodes) {
    if (!record(entry)) invalid("expected a node object");
    const id = text(entry.id, "node id");
    if (nodes.has(id)) invalid(`duplicate node "${id}"`);
    if ((entry.move === undefined) !== (entry.next === undefined)) invalid(`${id}: specify move and next together`);
    const marks = entry.highlight === undefined ? [] : entry.highlight;
    const node = {
      id,
      label: text(entry.label, `${id}.label`),
      facelets: readFacelets(entry.facelets, base, id),
      highlight: [...new Set((Array.isArray(marks) ? marks : [marks]).map(mark => sticker(mark, id)))],
      cameraLatitude: angle(entry.cameraLatitude, latitude, id),
      cameraLongitude: angle(entry.cameraLongitude, longitude, id),
      move: entry.move === undefined ? undefined : readMove(entry.move, id),
      next: entry.next === undefined ? undefined : text(entry.next, `${id}.next`),
    };
    nodes.set(id, node);
    if (node.next) {
      const sources = incoming.get(node.next) ?? [];
      sources.push(node);
      incoming.set(node.next, sources);
    }
  }
  for (const node of nodes.values()) {
    if (node.next && !nodes.has(node.next)) invalid(`${node.id}: unknown next node "${node.next}"`);
  }

  // Walk backwards from each finish. Each leaf gets a row, and a merge
  // spans all its incoming rows. A node has at most one successor.
  const groups: CubeRoutes["groups"] = [];
  const visited = new Set<string>();
  for (const end of nodes.values()) {
    if (end.next) continue;
    if (!incoming.has(end.id)) invalid(`isolated node "${end.id}"`);
    const cells: RouteCell[] = [];
    let columns = 0;
    function place(node: RouteNode, row: number, depth: number, moves: string): number {
      visited.add(node.id);
      columns = Math.max(columns, depth + 1);
      let span = 0;
      const edges = (incoming.get(node.id) ?? []).map(source => {
        const height = place(source, row + span, depth + 1, `${source.move} ${moves}`.trim());
        const offset = span + height / 2;
        span += height;
        return { id: source.id, move: source.move!, offset };
      });
      span ||= 1;
      cells.push({ ...node, moves, row, column: -depth, span, incoming: edges });
      return span;
    }
    place(end, 1, 0, "");
    for (const cell of cells) cell.column += columns;
    groups.push({ columns, cells });
  }
  for (const id of nodes.keys()) {
    if (!visited.has(id)) invalid(`route from "${id}" leads to a cycle`);
  }
  const caption = config.caption === undefined ? undefined : text(config.caption, "caption");
  return { title, caption, groups };
}
