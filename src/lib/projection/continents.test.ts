import { describe, expect, it } from "vitest";
import { DESTINATIONS, HOME_BASE } from "@/lib/site/home";
import { isLand } from "./continents";

describe("the land of the globe", () => {
  it("has Goiânia and every destination on land", () => {
    expect(isLand(HOME_BASE.lat, HOME_BASE.lon)).toBe(true);
    for (const [name, { lat, lon }] of Object.entries(DESTINATIONS)) expect(isLand(lat, lon), name).toBe(true);
  });

  it.each([
    ["São Paulo", -23.55, -46.63],
    ["Manaus", -3.1, -60],
    ["Buenos Aires", -34.6, -58.4],
    ["Cairo", 30, 31.2],
    ["Lagos", 6.5, 3.4],
    ["Nairobi", -1.3, 36.8],
    ["Paris", 48.85, 2.35],
    ["London", 51.5, -0.1],
    ["Dublin", 53.35, -6.26],
    ["Reykjavík", 64.1, -21.9],
    ["New York", 40.7, -74],
    ["Mexico City", 19.4, -99.1],
    ["the middle of Greenland", 72, -40],
    ["Moscow", 55.75, 37.6],
    ["Delhi", 28.6, 77.2],
  ])("finds %s on land", (_, lat, lon) => {
    expect(isLand(lat, lon)).toBe(true);
  });

  it.each([
    ["the middle of the Atlantic", 0, -30],
    ["the North Atlantic", 45, -40],
    ["the South Atlantic", -30, -15],
    ["the Mediterranean", 35, 18],
    ["the Black Sea", 43, 34],
    ["Hudson Bay", 60, -86],
    ["the Gulf of Mexico", 25, -90],
    ["the Caribbean", 15, -75],
    ["the Indian Ocean", -20, 70],
    ["the Pacific", 0, -120],
  ])("finds %s at sea", (_, lat, lon) => {
    expect(isLand(lat, lon)).toBe(false);
  });
});
