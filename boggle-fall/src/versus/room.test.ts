import { describe, expect, test } from "vitest";
import { CLASH_MS, createReferee, newRoom, type Room } from "./room";
import { MAX_PLAYERS, findAnyWord, makeDictionary, tilesFor } from "./rules";

const POINTS: Record<string, number> = {
  cat: 5, cats: 9, cast: 9, act: 5, dog: 6, dogs: 10, sat: 4,
};
const dictionary = makeDictionary(Object.keys(POINTS));
const referee = createReferee(dictionary, (word) => POINTS[word]);
const everyone = new Set(["a", "b", "c"]);
const at = (token: string, now: number, here = everyone) => ({ token, here, now });

/* A round in progress on this board, with tiles numbered 1 to 9:
     c a t
     x s x
     d o g */
const [CAT, CATS, CAST, DOG, SAT] = [[1, 2, 3], [1, 2, 3, 5], [1, 2, 5, 3], [7, 8, 9], [5, 2, 3]];
function playing(bag = "catsdogcatsdogcatsdog"): Room {
  return {
    ...newRoom(0),
    phase: "playing",
    minLength: 3,
    size: 3,
    nextId: 100,
    board: [..."catxsxdog"].map((letter, i) => ({ id: i + 1, letter })),
    bag: [...bag].map((letter, i) => ({ id: 50 + i, letter })),
    seats: ["a", "b", "c"].map((token) => ({
      token, name: token, score: 0, stuck: false, shuffle: false, waiting: false,
    })),
  };
}
const scores = (room: Room) => room.seats.map((s) => s.score);

describe("making a word", () => {
  test("it scores once the clash window closes, not before", () => {
    let room = playing();
    expect(referee.claim(room, at("a", 0), CAT)).toBeNull();
    expect(referee.tick(room, at("a", CLASH_MS - 1))).toBe("");
    expect(scores(room)).toEqual([0, 0, 0]);
    expect(room.board[0]?.id).toBe(1);
    expect(referee.tick(room, at("a", CLASH_MS))).toBeNull();
    expect(scores(room)).toEqual([5, 0, 0]);
    expect(room.board.some((t) => t && CAT.includes(t.id))).toBe(false);
  });
  test("anyone can settle it, and only once", () => {
    let room = playing();
    referee.claim(room, at("a", 0), CAT);
    referee.tick(room, at("b", CLASH_MS));
    expect(referee.tick(room, at("c", CLASH_MS))).toBe("");
    expect(scores(room)).toEqual([5, 0, 0]);
  });
  test("bad words are refused", () => {
    let room = playing();
    expect(referee.claim(room, at("a", 0), [1, 4, 7])).toMatch(/isn't a word/);
    expect(referee.claim(room, at("a", 0), [1, 9, 3])).toBe("Too late!"); // not touching
    room.minLength = 4;
    expect(referee.claim(room, at("a", 0), CAT)).toMatch(/4\+ letters/);
    expect(room.claims).toEqual([]);
  });
  test("words that share no letters don't clash", () => {
    let room = playing();
    referee.claim(room, at("a", 0), CAT);
    referee.claim(room, at("b", 300), DOG);
    referee.tick(room, at("a", CLASH_MS + 300));
    expect(scores(room)).toEqual([5, 6, 0]);
  });
});

describe("clashes", () => {
  test("a better word steals the letters without restarting the clock", () => {
    let room = playing();
    referee.claim(room, at("a", 0), CAT);
    referee.claim(room, at("b", 500), CATS);
    referee.tick(room, at("a", CLASH_MS));
    expect(scores(room)).toEqual([0, 9, 0]);
    expect(room.moves[0].beaten).toEqual([{ player: 0, word: "cat" }]);
  });
  test("a worse word loses", () => {
    let room = playing();
    referee.claim(room, at("a", 0), CATS);
    referee.claim(room, at("b", 100), SAT);
    referee.tick(room, at("a", CLASH_MS));
    expect(scores(room)).toEqual([9, 0, 0]);
    expect(room.moves[0].beaten).toEqual([{ player: 1, word: "sat" }]);
  });
  test("with equal scores, the first word keeps the letters", () => {
    let room = playing();
    referee.claim(room, at("a", 0), CATS);
    referee.claim(room, at("b", 100), CAST);
    referee.tick(room, at("a", CLASH_MS));
    expect(scores(room)).toEqual([9, 0, 0]);
  });
  test("the same word cancels out and clears the letters", () => {
    let room = playing();
    referee.claim(room, at("a", 0), CAT);
    referee.claim(room, at("b", 100), CAT);
    referee.tick(room, at("a", CLASH_MS));
    expect(scores(room)).toEqual([0, 0, 0]);
    expect(room.moves[0]).toMatchObject({ player: 0, tied: [1], points: 0 });
    expect(room.board.some((t) => t && CAT.includes(t.id))).toBe(false);
  });
  test("a third player can steal from a tie", () => {
    let room = playing();
    referee.claim(room, at("a", 0), CAT);
    referee.claim(room, at("b", 100), CAT);
    referee.claim(room, at("c", 200), CATS);
    referee.tick(room, at("a", CLASH_MS));
    expect(scores(room)).toEqual([0, 0, 9]);
  });
  test("you can't clash with yourself", () => {
    let room = playing();
    referee.claim(room, at("a", 0), CAT);
    expect(referee.claim(room, at("a", 100), CATS)).toMatch(/already/);
  });
  test("after the window it's too late", () => {
    let room = playing();
    referee.claim(room, at("a", 0), CAT);
    expect(referee.claim(room, at("b", CLASH_MS), CATS)).toBe("Too late!");
    expect(scores(room)).toEqual([5, 0, 0]);
  });
});

describe("votes and endings", () => {
  test("a small group shuffles only when everyone agrees", () => {
    let room = playing();
    referee.vote(room, at("a", 0), { shuffle: true });
    referee.vote(room, at("b", 0), { shuffle: true });
    expect(room.shuffles).toBe(0);
    referee.vote(room, at("c", 0), { shuffle: true });
    expect(room.shuffles).toBe(1);
    expect(findAnyWord(room.board, dictionary, 3)).not.toBeNull();
    expect(room.seats.some((s) => s.shuffle)).toBe(false);
  });
  test("someone who dropped out doesn't hold up a vote", () => {
    let room = playing();
    let here = new Set(["a", "b"]);
    referee.vote(room, at("a", 0, here), { shuffle: true });
    referee.vote(room, at("b", 0, here), { shuffle: true });
    expect(room.shuffles).toBe(1);
  });
  test("the round ends when everyone's stuck", () => {
    let room = playing();
    for (let t of everyone) referee.vote(room, at(t, 0), { stuck: true });
    expect(room).toMatchObject({ phase: "over", ended: "stuck" });
  });
  test("a word in progress is settled before the round can end", () => {
    let room = playing();
    referee.claim(room, at("a", 0), CAT);
    for (let t of everyone) referee.vote(room, at(t, 10), { stuck: true });
    expect(room.phase).toBe("playing");
    referee.tick(room, at("a", CLASH_MS));
    expect(scores(room)).toEqual([5, 0, 0]);
  });
  test("the round ends when no words are left, after every claim counts", () => {
    // Clearing "dog" drops the t away from "ca", so only the claim keeps "cat" alive
    let room = playing("");
    room.size = 4;
    room.board = [..."catxxxdxxxoxxxgx"].map((letter, i) => ({ id: i + 1, letter }));
    referee.claim(room, at("a", 0), [7, 11, 15]);
    referee.claim(room, at("b", 10), CAT);
    referee.tick(room, at("a", CLASH_MS));
    expect(room.phase).toBe("playing");
    referee.tick(room, at("b", CLASH_MS + 10));
    expect(room).toMatchObject({ phase: "over", ended: "words" });
    expect(scores(room)).toEqual([6, 5, 0]);
  });
});

test("letters come in whole boards, with more for more players", () => {
  expect([5, 6, 7, 8, 10].map((size) => tilesFor(2, size))).toEqual([75, 72, 98, 128, 200]);
  expect([2, 4, 8, 16].map((players) => tilesFor(players, 5))).toEqual([75, 100, 200, 350]);
});

describe("seats", () => {
  test("a full game turns people away, and latecomers wait", () => {
    let room = newRoom(0);
    let here = new Set(Array.from({ length: MAX_PLAYERS + 1 }, (_, i) => `p${i}`));
    expect(referee.join(room, at("p0", 0, here), "One")).toBeNull();
    expect(referee.start(room, at("p0", 0, new Set(["p0"])))).toMatch(/two players/);
    referee.join(room, at("p1", 0, here), "Two");
    expect(referee.start(room, at("p0", 0, here))).toBeNull();
    referee.join(room, at("p2", 10, here), "Late");
    expect(room.seats.map((s) => s.waiting)).toEqual([false, false, true]);
    for (let i = 3; i < MAX_PLAYERS; i++) referee.join(room, at(`p${i}`, 10, here), "X");
    expect(referee.join(room, at(`p${MAX_PLAYERS}`, 10, here), "Extra")).toMatch(/seats are taken/);
  });
});
