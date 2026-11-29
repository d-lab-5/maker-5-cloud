// Pictures of a part: what an article looks like, or this one unit (its
// rating plate, the scratch on its case). Taken with the phone on the card,
// carried over from the intake's photos at check-in, or attached by an edge
// (its AI, from a photo the person gave it). Kept privately for the
// organisation, under pictures/<tenant>/<article or unit>/<picture>.
//
// The rules are here, without the tables and the bucket, so they are tested
// on their own.

import { ARTICLE, Refused, UNIT } from "./stock";
import { MAX_PHOTO_BYTES, PHOTO_TYPES } from "./intake";

export const MAX_PICTURES = 6;             // on one article or unit
export const PICTURE_ID = /^[0-9a-f]{12}$/;

export interface Picture {
  id: string; type: string; size: number;
  /** Where it came from: "intake", "edge", or none (taken on the card). */
  source?: "intake" | "edge";
  at: string; by: string;
}

export const pictureKey = (tenantId: string, ownerId: string, pictureId: string) => `pictures/${tenantId}/${ownerId}/${pictureId}`;

/** A picture about to be uploaded: a JPEG, PNG or WebP of up to 8 MB. */
export function pictureFields(f: Record<string, unknown>): { type: string; size: number } {
  const size = Number(f.size);
  if (!Number.isInteger(size) || size < 1 || size > MAX_PHOTO_BYTES) throw new Refused("A picture is up to 8 MB.");
  const type = String(f.type ?? "").toLowerCase();
  if (!(PHOTO_TYPES as readonly string[]).includes(type)) throw new Refused("A picture is a JPEG, PNG or WebP.");
  return { type, size };
}

/** Room for n more pictures, or why not. */
export function roomFor(had: Picture[] | undefined, n = 1) {
  if ((had ?? []).length + n > MAX_PICTURES) throw new Refused(`A part keeps at most ${MAX_PICTURES} pictures; remove one first.`);
}

/** Who the picture is of: an article or a unit, by its id. */
export function ownerKind(id: string): "article" | "unit" {
  if (ARTICLE.test(id)) return "article";
  if (UNIT.test(id)) return "unit";
  throw new Refused("A picture belongs to an article or a unit.");
}
