// Enumera todas as distribuições de ameaças compatíveis com um conjunto de
// restrições. É o motor lógico usado pelo caderno, pelo juiz de palpites e
// pelo gerador de casos.
//
// Restrição: { cells: [casas fechadas], need: quantas são ameaças }
//
// Casas que aparecem exatamente nas mesmas restrições são intercambiáveis,
// então viram um grupo só. Isso reduz muito a busca.

const NODE_LIMIT = 60000;

// Junta as casas em grupos e os grupos em componentes independentes.
export function splitComponents(constraints) {
  const membership = new Map();
  constraints.forEach((constraint, c) => {
    for (const cell of constraint.cells) {
      if (!membership.has(cell)) membership.set(cell, []);
      membership.get(cell).push(c);
    }
  });

  const groupsByKey = new Map();
  for (const [cell, list] of membership) {
    const key = list.join(',');
    if (!groupsByKey.has(key)) groupsByKey.set(key, { cells: [], constraints: list });
    groupsByKey.get(key).cells.push(cell);
  }

  const groups = [...groupsByKey.values()];
  const byConstraint = constraints.map(() => []);
  groups.forEach((group, g) => group.constraints.forEach((c) => byConstraint[c].push(g)));

  const seen = new Uint8Array(groups.length);
  const components = [];
  groups.forEach((_, start) => {
    if (seen[start]) return;
    components.push(collect(start, groups, byConstraint, constraints, seen));
  });
  return components;
}

// A ordem de visita já é a ordem da busca: grupos ligados ficam próximos, e as
// restrições se fecham cedo.
function collect(start, groups, byConstraint, constraints, seen) {
  const order = [start];
  const used = new Map();
  seen[start] = 1;
  for (let i = 0; i < order.length; i++) {
    for (const c of groups[order[i]].constraints) {
      if (!used.has(c)) used.set(c, used.size);
      for (const g of byConstraint[c]) {
        if (!seen[g]) {
          seen[g] = 1;
          order.push(g);
        }
      }
    }
  }
  return {
    groups: order.map((g) => ({
      cells: groups[g].cells,
      size: groups[g].cells.length,
      constraints: groups[g].constraints.map((c) => used.get(c)),
    })),
    needs: [...used.keys()].map((c) => constraints[c].need),
  };
}

const CHOOSE = buildChoose(8);
function buildChoose(max) {
  const table = [];
  for (let n = 0; n <= max; n++) {
    table.push([1]);
    for (let k = 1; k <= n; k++) table[n][k] = (table[n - 1][k - 1] || 0) + (table[n - 1][k] || 0);
  }
  return table;
}

// Percorre todas as soluções de um componente. Para cada total de ameaças m:
//   ways[m]      quantas distribuições existem
//   sum[g][m]    soma ponderada das ameaças no grupo g
//   low/high     mínimo e máximo do grupo g entre as soluções
export function solveComponent({ groups, needs }, limit = NODE_LIMIT) {
  const count = groups.length;
  const capacity = needs.map(() => 0);
  let maxTotal = 0;
  for (const g of groups) {
    maxTotal += g.size;
    for (const c of g.constraints) capacity[c] += g.size;
  }
  const left = needs.slice();
  const pick = new Int8Array(count);
  const ways = new Float64Array(maxTotal + 1);
  const sum = groups.map(() => new Float64Array(maxTotal + 1));
  const low = groups.map((g) => new Int8Array(maxTotal + 1).fill(g.size));
  const high = groups.map(() => new Int8Array(maxTotal + 1));
  let nodes = 0;

  const record = (total, weight) => {
    ways[total] += weight;
    for (let g = 0; g < count; g++) {
      const k = pick[g];
      sum[g][total] += weight * k;
      if (k < low[g][total]) low[g][total] = k;
      if (k > high[g][total]) high[g][total] = k;
    }
  };

  const visit = (g, total, weight) => {
    if (g === count) return record(total, weight);
    const group = groups[g];
    let min = 0;
    let max = group.size;
    for (const c of group.constraints) {
      capacity[c] -= group.size;
      if (left[c] < max) max = left[c];
      if (left[c] - capacity[c] > min) min = left[c] - capacity[c];
    }
    for (let k = min; k <= max && nodes <= limit; k++) {
      nodes++;
      pick[g] = k;
      for (const c of group.constraints) left[c] -= k;
      visit(g + 1, total + k, weight * CHOOSE[group.size][k]);
      for (const c of group.constraints) left[c] += k;
    }
    for (const c of group.constraints) capacity[c] += group.size;
    return undefined;
  };

  visit(0, 0, 1);
  return { groups, ways, sum, low, high, complete: nodes <= limit };
}

// Primeira distribuição que satisfaz todas as restrições e cujo total passa em
// "fits". Devolve a lista de casas com ameaça, ou null se não houver nenhuma.
export function findArrangement(constraints, fits = () => true) {
  const parts = splitComponents(constraints);
  const chosen = [];
  let nodes = 0;
  const visit = (p, g, left, total) => {
    if (++nodes > NODE_LIMIT) return false;
    if (p === parts.length) return fits(total);
    const { groups, needs } = parts[p];
    const now = left ?? needs.slice();
    if (g === groups.length) return now.every((n) => n === 0) && visit(p + 1, 0, null, total);
    const group = groups[g];
    const max = Math.min(group.size, ...group.constraints.map((c) => now[c]));
    for (let k = 0; k <= max; k++) {
      for (const c of group.constraints) now[c] -= k;
      chosen.push([group, k]);
      if (visit(p, g + 1, now, total + k)) return true;
      chosen.pop();
      for (const c of group.constraints) now[c] += k;
    }
    return false;
  };
  if (!visit(0, 0, null, 0)) return null;
  return chosen.flatMap(([group, k]) => group.cells.slice(0, k));
}
