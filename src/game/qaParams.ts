export interface QaParams {
  readonly qa: boolean;
  readonly seed?: number;
  readonly skipMulligan: boolean;
}

export function getQaParams(search?: string): QaParams {
  const query =
    search !== undefined
      ? search
      : typeof window !== "undefined"
        ? window.location.search
        : "";
  const params = new URLSearchParams(query);
  const qa = params.get("qa") === "1";
  const rawSeed = params.get("seed");
  const parsedSeed = rawSeed !== null && rawSeed.trim() !== "" ? Number(rawSeed) : NaN;
  const seed = Number.isFinite(parsedSeed) ? Math.trunc(parsedSeed) : undefined;
  const skipMulligan = params.get("skipMulligan") === "1";
  return { qa, seed, skipMulligan };
}
