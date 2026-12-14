import {
  CROSSOVER_PAIR_TOPICS,
  GENERAL_TOPICS_POOL,
  GOAL_TOPIC_POOLS,
  INTEREST_LABELS,
  INTEREST_TOPIC_POOLS,
  ROLEPLAY_SCENARIOS,
  WORD_SPRINT_PACKS,
  type RoleplayScenario,
  type TopicItem,
} from './topics-data';

export type { RoleplayScenario, TopicItem };
export { ROLEPLAY_SCENARIOS, WORD_SPRINT_PACKS };

export function getRelevantRandomPool(goal: string, interests: string[]): TopicItem[] {
  const pool: TopicItem[] = [];
  const seen = new Set<string>();
  const add = (t: TopicItem) => {
    const key = t.en.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      pool.push(t);
    }
  };

  interests.forEach((interest) => {
    const matched = INTEREST_TOPIC_POOLS[interest];
    if (matched) matched.forEach(add);
  });

  // Topik gabungan (crossover) saat user punya >= 2 minat
  for (let i = 0; i < interests.length; i++) {
    for (let j = i + 1; j < interests.length; j++) {
      const a = interests[i];
      const b = interests[j];
      const pairKey = [a.toLowerCase(), b.toLowerCase()].sort().join('|');
      const curated = CROSSOVER_PAIR_TOPICS[pairKey];
      if (curated) {
        curated.forEach(add);
      } else {
        const labelA = INTEREST_LABELS[a] ?? { id: a, en: a };
        const labelB = INTEREST_LABELS[b] ?? { id: b, en: b };
        add({
          id: `Gimana caranya ${labelA.id} dan ${labelB.id} sering ketemu di keseharianmu?`,
          en: `How do ${labelA.en} and ${labelB.en} show up together in your week?`,
        });
        add({
          id: `Kalau bikin rencana akhir pekan yang menggabungkan ${labelA.id} dan ${labelB.id}, ngapain aja?`,
          en: `If you planned a weekend mixing ${labelA.en} with ${labelB.en}, what would you do?`,
        });
      }
    }
  }

  const goalMatched = GOAL_TOPIC_POOLS[goal];
  if (goalMatched) goalMatched.forEach(add);

  if (pool.length < 6) {
    GENERAL_TOPICS_POOL.forEach(add);
  }
  return pool;
}

export function pickRandomTopic(
  pool: TopicItem[],
  recentEn: Set<string>,
  currentEn?: string
): TopicItem {
  let candidates = pool.filter((t) => t.en !== currentEn && !recentEn.has(t.en));
  if (candidates.length === 0) {
    recentEn.clear();
    candidates = pool.filter((t) => t.en !== currentEn);
  }
  const source = candidates.length > 0 ? candidates : pool;
  const chosen = source[Math.floor(Math.random() * source.length)];
  if (chosen) recentEn.add(chosen.en);
  return chosen;
}
