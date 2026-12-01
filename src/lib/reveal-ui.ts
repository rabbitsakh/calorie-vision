/**
 * Постепенное раскрытие после онбординга.
 * Человек с историей видит всё. Новичку прячем зал, квесты и коллекцию,
 * пока не случится первый шаг или он сам не нажмёт «показать».
 */

export type RevealFacts = {
  /** Дни, в которых есть запись еды. */
  daysWithEntries: number;
  completedWorkouts: number;
  collectionItems: number;
  openedChests: number;
  /** Хотя бы один листок. */
  hasLeaf?: boolean;
  /** Дни, которые уже считаются активными. Если не переданы — берём дни с едой. */
  activeDays?: number;
  revealAll?: boolean;
  revealedGym?: boolean;
  revealedQuests?: boolean;
  revealedWardrobe?: boolean;
};

export type RevealSections = {
  gym: boolean;
  quests: boolean;
  wardrobe: boolean;
};

export function isRevealVeteran(facts: RevealFacts): boolean {
  return (
    facts.daysWithEntries >= 3 ||
    facts.completedWorkouts >= 1 ||
    facts.collectionItems >= 1 ||
    facts.openedChests >= 1
  );
}

/** Что можно показать. Уже открытое не прячется обратно. */
export function shouldReveal(facts: RevealFacts): RevealSections {
  if (facts.revealAll || isRevealVeteran(facts)) {
    return { gym: true, quests: true, wardrobe: true };
  }
  const activeDays = facts.activeDays ?? facts.daysWithEntries;
  return {
    gym: facts.revealedGym === true || facts.daysWithEntries >= 1,
    quests: facts.revealedQuests === true || activeDays >= 2 || facts.hasLeaf === true,
    wardrobe:
      facts.revealedWardrobe === true || facts.hasLeaf === true || facts.openedChests >= 1,
  };
}
