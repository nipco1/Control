import { afterEach, describe, expect, it, vi } from "vitest";
import {
  J_MONTHS,
  J_WEEK_FULL,
  addDays,
  dateTitle,
  fa,
  fmtNum,
  isLeapJalaali,
  jKey,
  keyToDate,
  monthLen,
  nowHM,
  nowHMS,
  parseKey,
  shiftOfTime,
  toGregorian,
  toJalaali,
  todayJ,
  todayKey,
  weekIndex,
  weekdayFull,
} from "./jalali";

describe("toJalaali / toGregorian", () => {
  const cases: Array<[[number, number, number], [number, number, number]]> = [
    [[2024, 3, 20], [1403, 1, 1]], // نوروز ۱۴۰۳
    [[2024, 3, 19], [1402, 12, 29]], // آخرین روز سال غیرکبیسه ۱۴۰۲
    [[2025, 3, 21], [1404, 1, 1]],
    [[2026, 8, 24], [1405, 6, 2]],
    [[2000, 1, 1], [1378, 10, 11]],
    [[1979, 2, 11], [1357, 11, 22]],
  ];

  it.each(cases)("converts %j to %j", (g, j) => {
    expect(toJalaali(g[0], g[1], g[2])).toEqual({ jy: j[0], jm: j[1], jd: j[2] });
  });

  it.each(cases)("round-trips %j back from %j", (g, j) => {
    expect(toGregorian(j[0], j[1], j[2])).toEqual({ gy: g[0], gm: g[1], gd: g[2] });
  });

  it("round-trips every day of a leap Jalali year", () => {
    for (let jm = 1; jm <= 12; jm += 1) {
      for (let jd = 1; jd <= monthLen(1403, jm); jd += 1) {
        const g = toGregorian(1403, jm, jd);
        expect(toJalaali(g.gy, g.gm, g.gd)).toEqual({ jy: 1403, jm, jd });
      }
    }
  });
});

describe("isLeapJalaali / monthLen", () => {
  it("marks 1403 as leap and 1402 as common", () => {
    expect(isLeapJalaali(1403)).toBe(true);
    expect(isLeapJalaali(1402)).toBe(false);
  });

  it("gives 31 days to the first six months and 30 to the next five", () => {
    for (let jm = 1; jm <= 6; jm += 1) expect(monthLen(1403, jm)).toBe(31);
    for (let jm = 7; jm <= 11; jm += 1) expect(monthLen(1403, jm)).toBe(30);
  });

  it("gives Esfand 30 days only in a leap year", () => {
    expect(monthLen(1403, 12)).toBe(30);
    expect(monthLen(1402, 12)).toBe(29);
  });

  it("counts 366 days in a leap year and 365 otherwise", () => {
    const total = (jy: number) =>
      Array.from({ length: 12 }, (_, i) => monthLen(jy, i + 1)).reduce((a, b) => a + b, 0);
    expect(total(1403)).toBe(366);
    expect(total(1402)).toBe(365);
  });
});

describe("jKey / parseKey", () => {
  it("zero-pads month and day", () => {
    expect(jKey(1403, 1, 5)).toBe("1403/01/05");
    expect(jKey(1403, 12, 30)).toBe("1403/12/30");
  });

  it("produces lexicographically sortable keys", () => {
    const keys = [jKey(1403, 12, 1), jKey(1403, 2, 9), jKey(1402, 7, 30)];
    expect([...keys].sort()).toEqual(["1402/07/30", "1403/02/09", "1403/12/01"]);
  });

  it("parses a key back into its parts", () => {
    expect(parseKey("1403/01/05")).toEqual({ jy: 1403, jm: 1, jd: 5 });
  });

  it("round-trips through jKey", () => {
    const { jy, jm, jd } = parseKey("1399/06/31");
    expect(jKey(jy, jm, jd)).toBe("1399/06/31");
  });
});

describe("keyToDate", () => {
  it("returns the matching local Gregorian date", () => {
    const d = keyToDate("1403/01/01");
    expect([d.getFullYear(), d.getMonth() + 1, d.getDate()]).toEqual([2024, 3, 20]);
  });
});

describe("weekIndex / weekdayFull / dateTitle", () => {
  it("indexes Saturday as 0", () => {
    expect(weekIndex("1403/01/04")).toBe(0); // 2024-03-23, شنبه
    expect(J_WEEK_FULL[weekIndex("1403/01/04")]).toBe("شنبه");
  });

  it("indexes the rest of the week in order", () => {
    const start = "1403/01/04";
    for (let i = 0; i < 7; i += 1) {
      expect(weekIndex(addDays(start, i))).toBe(i);
    }
  });

  it("names the weekday of a key", () => {
    expect(weekdayFull("1403/01/01")).toBe("چهارشنبه"); // 2024-03-20
  });

  it("builds a full Persian title", () => {
    expect(dateTitle("1403/01/01")).toBe(`چهارشنبه، 1 ${J_MONTHS[0]} 1403`);
  });
});

describe("addDays", () => {
  it("adds days inside a month", () => {
    expect(addDays("1403/01/01", 5)).toBe("1403/01/06");
  });

  it("rolls over a 31-day month", () => {
    expect(addDays("1403/06/31", 1)).toBe("1403/07/01");
  });

  it("crosses the new year", () => {
    expect(addDays("1403/12/30", 1)).toBe("1404/01/01");
    expect(addDays("1402/12/29", 1)).toBe("1403/01/01");
  });

  it("subtracts days across a year boundary", () => {
    expect(addDays("1403/01/01", -1)).toBe("1402/12/29");
    expect(addDays("1404/01/01", -1)).toBe("1403/12/30");
  });

  it("is reversible", () => {
    expect(addDays(addDays("1403/05/12", 400), -400)).toBe("1403/05/12");
  });

  it("returns the same key when adding zero", () => {
    expect(addDays("1403/05/12", 0)).toBe("1403/05/12");
  });
});

describe("today helpers", () => {
  afterEach(() => { vi.useRealTimers(); });

  it("derives todayJ and todayKey from the system clock", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2024, 2, 20, 10, 0, 0));
    expect(todayJ()).toEqual({ jy: 1403, jm: 1, jd: 1 });
    expect(todayKey()).toBe("1403/01/01");
  });

  it("formats the current time with padded parts", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2024, 2, 20, 7, 5, 9));
    expect(nowHM()).toBe("07:05");
    expect(nowHMS()).toBe("07:05:09");
  });
});

describe("shiftOfTime", () => {
  it.each([
    ["06:00", "s1"],
    ["13:59", "s1"],
    ["14:00", "s2"],
    ["21:59", "s2"],
    ["22:00", "s3"],
    ["23:30", "s3"],
    ["00:10", "s3"],
    ["05:59", "s3"],
  ])("maps %s to %s", (hm, shift) => {
    expect(shiftOfTime(hm)).toBe(shift);
  });
});

describe("fa", () => {
  it("converts digits to Persian ones", () => {
    expect(fa(1403)).toBe("۱۴۰۳");
    expect(fa("07:30")).toBe("۰۷:۳۰");
  });

  it("leaves non-digit characters untouched", () => {
    expect(fa("سوله 2")).toBe("سوله ۲");
  });
});

describe("fmtNum", () => {
  it("rounds to the requested precision", () => {
    expect(fmtNum(3.14159)).toBe("3.1");
    expect(fmtNum(3.14159, 3)).toBe("3.142");
    expect(fmtNum(3.14159, 0)).toBe("3");
  });

  it("drops trailing zeros and groups thousands", () => {
    expect(fmtNum(2.0)).toBe("2");
    expect(fmtNum(12345.67)).toBe("12,345.7");
  });

  it("renders a dash for non-finite values", () => {
    expect(fmtNum(Infinity)).toBe("—");
    expect(fmtNum(NaN)).toBe("—");
  });
});
