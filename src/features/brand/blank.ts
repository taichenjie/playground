/*
 * Which blank logos play (cj, December 2026): a logo with its lettering
 * erased plays only when a real design is left (a symbol, badge or shape,
 * not a plain box) and the name can no longer be read. Pure: the numbers
 * come from scripts/blank-logos.ts.
 */

export type BlankDesign = {
  /** Words the text reader found in the original logo. */
  words: number;
  /** Ink left after erasing, as a share of the whole image: tiny for a wordmark with a small dot or swoosh. */
  area: number;
  /** Share of the ink left that hugs where the words were: high when only a frame or underline around the name is left. */
  around: number;
  /** Whether what is left is one plain block of a single colour (a red square, an orange bar). */
  plain: boolean;
  /** Whether the name could still be read after erasing (lettering the reader missed). */
  readable: boolean;
};

export type BlankRules = { minArea: number; maxAround: number };

/** Set by eye on contact sheets of all 914 logos (December 2026). */
export const BLANK_RULES: BlankRules = { minArea: 0.03, maxAround: 0.9 };

/**
 * Blank logos a person looked at and turned down, by brand (Wikidata id),
 * with why: frames, plain blocks and photos the measurements miss, and
 * lettering the text reader can't read (Japanese kana). Checked by eye on
 * every kept logo, December 2026.
 */
export const BLANK_REJECTED: Record<string, string> = {
  Q1050690: "frame or plain shape",
  Q10860313: "frame or plain shape",
  Q1153754: "frame or plain shape",
  Q1194689: "frame or plain shape",
  Q1319404: "frame or plain shape",
  Q151954: "frame or plain shape",
  Q153417: "frame or plain shape",
  Q160532: "frame or plain shape",
  Q161833: "frame or plain shape",
  Q169661: "frame or plain shape",
  Q17034350: "frame or plain shape",
  Q185120: "frame or plain shape",
  Q2735242: "frame or plain shape",
  Q2641: "frame or plain shape",
  Q297410: "frame or plain shape",
  Q337408: "frame or plain shape",
  Q35907: "frame or plain shape",
  Q4217013: "frame or plain shape",
  Q54078: "frame or plain shape",
  Q526516: "frame or plain shape",
  Q5646230: "frame or plain shape",
  Q688424: "frame or plain shape",
  Q691508: "frame or plain shape",
  Q733482: "frame or plain shape",
  Q7561808: "frame or plain shape",
  Q776272: "frame or plain shape",
  Q812785: "frame or plain shape",
  Q841470: "frame or plain shape",
  Q874407: "frame or plain shape",
  Q910264: "frame or plain shape",
  Q920166: "frame or plain shape",
  Q936040: "frame or plain shape",
  Q949610: "frame or plain shape",
  Q659530: "frame or plain shape",
  Q73053: "frame or plain shape",
  Q7413176: "frame or plain shape",
  Q8749: "frame or plain shape",
  Q1252809: "a photo, not a logo",
  Q126334: "a photo, not a logo",
  Q128446: "a photo, not a logo",
  Q1358690: "a photo, not a logo",
  Q2001072: "a photo, not a logo",
  Q21451523: "a photo, not a logo",
  Q26921: "a photo, not a logo",
  Q27224: "a photo, not a logo",
  Q24904: "a photo, not a logo",
  Q27436: "a photo, not a logo",
  Q35886: "a photo, not a logo",
  Q35935: "a photo, not a logo",
  Q4928917: "a photo, not a logo",
  Q659096: "a photo, not a logo",
  Q6742: "a photo, not a logo",
  Q752515: "a photo, not a logo",
  Q1185381: "lettering left",
  Q1320541: "lettering left",
  Q15789: "lettering left",
  Q168467: "lettering left",
  Q13361030: "lettering left",
  Q217673: "lettering left",
  Q21404084: "lettering left",
  Q26070: "lettering left",
  Q2660418: "lettering left",
  Q270059: "lettering left",
  Q27423: "lettering left",
  Q335016: "lettering left",
  Q420822: "lettering left",
  Q483018: "lettering left",
  Q4903531: "lettering left",
  Q502935: "lettering left",
  Q534944: "lettering left",
  Q543750: "lettering left",
  Q552230: "lettering left",
  Q66642491: "lettering left",
  Q825838: "lettering left",
  Q864407: "lettering left",
  Q896: "lettering left",
};

/** Why a blank logo doesn't play (empty when it does). */
export function blankVerdict(d: BlankDesign, rules: BlankRules = BLANK_RULES, brand?: string): string[] {
  const out: string[] = [];
  if (brand && BLANK_REJECTED[brand]) out.push(`turned down by eye: ${BLANK_REJECTED[brand]}`);
  if (d.readable) out.push("name still readable");
  if (d.area < rules.minArea) out.push("wordmark only");
  else if (d.plain) out.push("plain block left");
  else if (d.words > 0 && d.around > rules.maxAround) out.push("only a frame left");
  return out;
}
