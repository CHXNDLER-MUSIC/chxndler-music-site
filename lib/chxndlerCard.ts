export const CARD_ELEMENTS = ["HEART", "WATER", "LIGHTNING", "DARKNESS"] as const;
/** The "Create 1 liner + 2 powers" step under each song's card task. */
export const CARD_COPY_TASK_KEY = "card_step_copy";
export const CARD_COLUMNS = "id,card_name,element,description,power_1_name,power_1_description,power_2_name,power_2_description";

export type CardPower = { name: string; description: string };
export type ChxndlerCard = { name: string; element: string; oneLiner: string; powers: CardPower[] };
export type CardCopyTask = { id: string; status: string };
export type CardRow = {
  id: string; card_name: string; element: string | null; description: string | null;
  power_1_name: string | null; power_1_description: string | null; power_2_name: string | null; power_2_description: string | null;
};

/** Card names and song titles can differ in case, accents and apostrophe style. */
const cardNameKey = (value: string) => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[‘’ʼ`]/g, "'").trim().toUpperCase();

export function findCardRow(rows: CardRow[] | null | undefined, title: string): CardRow | undefined {
  return (rows || []).find(row => cardNameKey(row.card_name || "") === cardNameKey(title));
}

export function toChxndlerCard(row: CardRow | null | undefined): ChxndlerCard | null {
  return row ? {
    name: row.card_name, element: row.element || "", oneLiner: row.description || "",
    powers: [{ name: row.power_1_name || "", description: row.power_1_description || "" }, { name: row.power_2_name || "", description: row.power_2_description || "" }],
  } : null;
}

/** True once the 1 liner and both powers, with their descriptions, are written. */
export function isCardCopyComplete(card: Pick<ChxndlerCard, "oneLiner" | "powers"> | null): boolean {
  return !!card && !!card.oneLiner.trim() && card.powers.length === 2 && card.powers.every(power => !!power.name.trim() && !!power.description.trim());
}

/** The copy task's new status after a save, or null to leave it alone. Only
 * removing finished copy reopens it, so a step checked off by hand stays done. */
export function nextCopyTaskStatus(current: string, wasComplete: boolean, isComplete: boolean): "done" | "todo" | null {
  if (isComplete) return current === "done" ? null : "done";
  return wasComplete && current === "done" ? "todo" : null;
}
