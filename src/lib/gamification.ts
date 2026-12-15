import type { LocalSpeakingSession, LocalVocabItem } from './db';

export interface DailyQuest {
  id: string;
  title: string;
  progress: number;
  target: number;
  xpReward: number;
  done: boolean;
}

export interface GamificationSummary {
  totalXp: number;
  level: number;
  rankTitle: string;
  xpInLevel: number;
  xpPerLevel: number;
  quests: DailyQuest[];
  allQuestsDone: boolean;
  streakFreezes: number;
  nextRewardText: string;
}

function getLocalDateStr(d = new Date()): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function getRankTitle(level: number): string {
  if (level >= 15) return 'Master Ngoceh';
  if (level >= 10) return 'Fasihan';
  if (level >= 6) return 'Pembicara';
  if (level >= 3) return 'Penjelajah';
  return 'Pemula';
}

export function computeGamification(
  sessions: LocalSpeakingSession[],
  vocabItems: LocalVocabItem[],
  lessonXpBonus = 0
): GamificationSummary {
  const today = getLocalDateStr();
  let totalXp = Math.max(0, Math.round(lessonXpBonus));
  let todayChatCount = 0;
  let todayArcadeCount = 0;

  for (const s of sessions) {
    if (s.mode === 'classic_chat') {
      totalXp += s.eval_status === 'completed' ? 25 : 15;
      if (s.local_date === today) todayChatCount += 1;
    } else {
      totalXp += 20;
      if (s.local_date === today) todayArcadeCount += 1;
    }
  }

  let todayVocabCount = 0;
  for (const v of vocabItems) {
    totalXp += v.mastery_pct >= 80 ? 15 : 5;
    if (v.created_at && v.created_at.slice(0, 10) === today) {
      todayVocabCount += 1;
    } else if (v.interval_step > 0 && v.next_review_at && v.next_review_at > new Date().toISOString()) {
      todayVocabCount += 1;
    }
  }

  const quests: DailyQuest[] = [
    {
      id: 'quest-chat',
      title: 'Ngobrol 1 sesi hari ini',
      progress: Math.min(1, todayChatCount),
      target: 1,
      xpReward: 25,
      done: todayChatCount >= 1,
    },
    {
      id: 'quest-arcade',
      title: 'Main 1 game Arcade',
      progress: Math.min(1, todayArcadeCount),
      target: 1,
      xpReward: 20,
      done: todayArcadeCount >= 1,
    },
    {
      id: 'quest-vocab',
      title: 'Latih 3 kosakata hari ini',
      progress: Math.min(3, todayVocabCount),
      target: 3,
      xpReward: 15,
      done: todayVocabCount >= 3,
    },
  ];

  for (const q of quests) {
    if (q.done) totalXp += q.xpReward;
  }

  const xpPerLevel = 100;
  const level = Math.floor(totalXp / xpPerLevel) + 1;
  const xpInLevel = totalXp % xpPerLevel;
  const allQuestsDone = quests.every((q) => q.done);
  const streakFreezes = Math.floor(totalXp / 200);
  const xpToNextFreeze = 200 - (totalXp % 200);

  return {
    totalXp,
    level,
    rankTitle: getRankTitle(level),
    xpInLevel,
    xpPerLevel,
    quests,
    allQuestsDone,
    streakFreezes,
    nextRewardText: `${xpToNextFreeze} XP lagi untuk +1 Pelindung Streak`,
  };
}
