import { describe, expect, test } from "vitest";
import { ABANDONED_MS, CLASH_MS, MAX_STOPS, createReferee, newRoom, pickPublic, readRoom, view, type Room } from "./room";
import { CUT, CUT_LENGTH, MAX_PLAYERS, PUBLIC_PLAYERS, findAnyWord, hasWords, makeDictionary, tilesFor } from "./rules";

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
      token, name: token, score: 0, stuck: false, shuffle: false, lower: false, waiting: false, votes: {},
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
  test("each one remembers the board it was found on, for the review", () => {
    let room = playing();
    referee.claim(room, at("a", 0), CAT);
    referee.claim(room, at("b", 100), DOG); // before the first has fallen away
    referee.tick(room, at("a", CLASH_MS + 100));
    expect(room.moves.map(({ board, path }) => ({ board, path }))).toEqual([
      { board: "catxsxdog", path: [0, 1, 2] },
      { board: "catxsxdog", path: [6, 7, 8] },
    ]);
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

describe("the endgame, with an empty bag", () => {
  const board = (letters: string) =>
    [...letters].map((l, i) => (l == "." ? null : { id: i + 1, letter: l }));
  const show = (room: Room) => room.board.map((t) => t?.letter ?? ".").join("");

  test("islands slide together", () => {
    let room = { ...playing(""), size: 5 };
    // Clearing "dog" from the middle column leaves two islands
    room.board = board(".....".repeat(2) + "..d.." + "c.o.t" + "axg.s");
    referee.claim(room, at("a", 0), [13, 18, 23]);
    referee.tick(room, at("a", CLASH_MS));
    expect(room.phase).toBe("playing");
    let cols = [0, 1, 2, 3, 4].map((c) => !!room.board[20 + c]);
    expect(cols).toEqual([true, true, true, false, false]);
  });
  test("a board with no words shuffles into a choice of two", () => {
    let room = { ...playing(""), size: 4 };
    room.board = board("...." + "d..." + "o..." + "gcta"); // c-t-a isn't a word, but cat and act are
    referee.claim(room, at("a", 0), [5, 9, 13]);
    referee.tick(room, at("a", CLASH_MS));
    // Three in a row can only spell one of them at a time
    expect(room).toMatchObject({ phase: "over", ended: "words" });

    room = { ...playing(""), size: 4 };
    room.board = board("d..." + "o..." + "gx.." + "scta");
    referee.claim(room, at("a", 0), [1, 5, 9]);
    referee.tick(room, at("a", CLASH_MS));
    expect([room.phase, room.shuffles, room.agreed]).toEqual(["playing", 1, false]);
    expect(hasWords(room.board, dictionary, 3, 2)).toBe(true);
    expect([...show(room).replaceAll(".", "")].sort().join("")).toBe("acstx");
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
  test("the boards people gave up on are kept for the review", () => {
    let room = playing();
    const all = (ballot: { stuck?: boolean; shuffle?: boolean }) => {
      for (let t of everyone) referee.vote(room, at(t, CLASH_MS), ballot);
    };
    all({ shuffle: true });
    expect(room.stops).toEqual([{ why: "shuffle", after: 0, board: "catxsxdog" }]);

    room = playing();
    referee.claim(room, at("a", 0), DOG);
    referee.tick(room, at("a", CLASH_MS));
    let left = room.board.map((t) => t?.letter).join("");
    all({ stuck: true });
    expect(room.stops).toEqual([{ why: "stuck", after: 1, board: left }]);
    expect(view(room, at("a", CLASH_MS)).state.stops).toEqual(room.stops);

    referee.start(room, at("a", CLASH_MS));
    expect(room.stops).toEqual([]);
  });
  test("only so many are kept, so the game still fits in the database", () => {
    let room = playing();
    for (let i = 0; i < MAX_STOPS + 5; i++) {
      for (let t of everyone) referee.vote(room, at(t, 0), { shuffle: true });
    }
    expect([room.shuffles, room.stops.length]).toEqual([MAX_STOPS + 5, MAX_STOPS]);
  });
  test("a shuffle nobody chose isn't kept, since there was nothing to miss", () => {
    let room = { ...playing(""), size: 4 };
    room.board = [..."d...o...gx..scta"].map((l, i) => (l == "." ? null : { id: i + 1, letter: l }));
    referee.claim(room, at("a", 0), [1, 5, 9]);
    referee.tick(room, at("a", CLASH_MS));
    expect([room.shuffles, room.stops]).toEqual([1, []]);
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
  test("a full game turns people away, and latecomers play at once", () => {
    let room = newRoom(0);
    let here = new Set(Array.from({ length: MAX_PLAYERS + 1 }, (_, i) => `p${i}`));
    expect(referee.join(room, at("p0", 0, here), "One")).toBeNull();
    expect(referee.start(room, at("p0", 0, new Set(["p0"])))).toMatch(/two players/);
    referee.join(room, at("p1", 0, here), "Two");
    expect(referee.start(room, at("p0", 0, here))).toBeNull();
    referee.join(room, at("p2", 10, here), "Late");
    expect(room.seats.map((s) => s.waiting)).toEqual([false, false, false]);
    for (let i = 3; i < MAX_PLAYERS; i++) referee.join(room, at(`p${i}`, 10, here), "X");
    expect(referee.join(room, at(`p${MAX_PLAYERS}`, 10, here), "Extra")).toMatch(/seats are taken/);
  });
});

describe("coming and going", () => {
  const only = (...tokens: string[]) => new Set(tokens);

  test("a latecomer can score, and brings letters with them", () => {
    let room = playing();
    let letters = room.board.length + room.bag.length;
    let here = only("a", "b", "c", "d");
    expect(referee.join(room, at("d", 10, here), "Dee")).toBeNull();
    expect(room.board.length + room.bag.length).toBe(letters + tilesFor(4, 3) - tilesFor(3, 3));
    expect(new Set(room.bag.map((t) => t.id)).size).toBe(room.bag.length);
    expect(referee.claim(room, at("d", 20, here), DOG)).toBeNull();
    referee.tick(room, at("d", 20 + CLASH_MS, here));
    expect(scores(room)).toEqual([0, 0, 0, 6]);
  });

  test("someone back under the same name gets their seat and score", () => {
    let room = playing();
    room.seats[1].score = 7;
    referee.join(room, at("new", 10, only("a", "c", "new")), " B ");
    expect(room.seats.map((s) => [s.token, s.score])).toEqual([["a", 0], ["new", 7], ["c", 0]]);
  });

  test("but nobody can take the seat of someone who's here", () => {
    let room = playing();
    referee.join(room, at("new", 10, only("a", "b", "c", "new")), "b");
    expect(room.seats.map((s) => s.token)).toEqual(["a", "b", "c", "new"]);
  });

  test("newcomers to a deserted round get a lobby and can start", () => {
    let room = playing();
    let here = only("d", "e");
    referee.join(room, at("d", 10, here), "Dee");
    referee.join(room, at("e", 10, here), "Eve");
    expect(view(room, at("d", 10, here)).state.phase).toBe("lobby");
    expect(referee.start(room, at("d", 20, here))).toBeNull();
    expect(room.seats.map((s) => [s.token, s.waiting])).toEqual([["d", false], ["e", false]]);
  });

  test("a deserted round picks up when a player returns, with the newcomers in it", () => {
    let room = playing();
    referee.join(room, at("d", 10, only("d")), "Dee");
    let here = only("a", "d");
    referee.join(room, at("a", 20, here), "a");
    expect(view(room, at("a", 20, here)).state.phase).toBe("playing");
    expect(room.seats.map((s) => s.waiting)).toEqual([false, false, false, false]);
  });

  test("changing the rules of a deserted round clears it away", () => {
    let room = playing();
    let here = only("d");
    referee.join(room, at("d", 10, here), "Dee");
    referee.voteRules(room, at("d", 20, here), { size: 6 });
    let { size } = view(room, at("d", 20, here)).state;
    expect([room.phase, size, room.seats.length]).toEqual(["lobby", 6, 1]);
  });

  test("a game left for long enough starts afresh, even for its own players", () => {
    let room = playing();
    referee.join(room, at("a", ABANDONED_MS, only("a")), "a");
    expect(room.phase).toBe("playing");
    referee.join(room, at("a", 2 * ABANDONED_MS + 1, only("a", "b")), "a");
    expect(room.phase).toBe("playing");
    referee.join(room, at("a", 4 * ABANDONED_MS, only("a")), "a");
    expect([room.phase, room.seats.length]).toEqual(["lobby", 1]);
  });

  test("games saved by older versions still open", () => {
    let { claims, minLength, size, ...old } = playing();
    let saved = { ...old, moves: [{ player: 0, word: "cat", points: 5 }] };
    let room = readRoom(JSON.stringify(saved), 0);
    expect(room.moves[0]).toEqual({
      player: 0, word: "cat", points: 5, best: 5, tied: [], beaten: [], board: "", path: [],
    });
    expect([room.claims, room.minLength, room.size]).toEqual([[], 4, 5]);
    expect(readRoom("nonsense", 0).phase).toBe("lobby");
  });
});

describe("voting on the settings", () => {
  const lobby = (): Room => ({ ...playing(), phase: "lobby", minLength: 4, size: 5, board: [], bag: [] });
  const vote = (room: Room, who: string, size: number) =>
    referee.voteRules(room, at(who, 0), { size });
  const size = (room: Room, here = everyone) => view(room, at("a", 0, here)).state.size;

  test("the most votes wins, and with none it stays as it was", () => {
    let room = lobby();
    expect(size(room)).toBe(5);
    vote(room, "a", 6);
    vote(room, "b", 6);
    vote(room, "c", 8);
    expect(size(room)).toBe(6);
  });
  test("a tie goes to the last vote", () => {
    let room = lobby();
    vote(room, "a", 6);
    vote(room, "b", 8);
    expect(size(room)).toBe(8);
    vote(room, "c", 7);
    expect(size(room)).toBe(7);
  });
  test("switching away and back doesn't win a tie", () => {
    let room = lobby();
    vote(room, "a", 6);
    vote(room, "b", 8);
    vote(room, "a", 8);
    vote(room, "a", 6);
    expect(size(room)).toBe(8);
  });
  test("people who've left don't count", () => {
    let room = lobby();
    vote(room, "a", 6);
    vote(room, "b", 8);
    expect(size(room, new Set(["a", "c"]))).toBe(6);
  });
  test("each setting is voted on separately", () => {
    let room = lobby();
    vote(room, "a", 6);
    referee.voteRules(room, at("b", 0), { minLength: 3 });
    let { size, minLength } = view(room, at("a", 0)).state;
    expect([size, minLength]).toEqual([6, 3]);
  });
  test("the round is played with the winners, and votes carry over", () => {
    let room = lobby();
    room.minLength = 3;
    vote(room, "a", 6);
    vote(room, "b", 6);
    referee.start(room, at("a", 0));
    expect([room.size, room.board.length]).toEqual([6, 36]);
    vote(room, "a", 8); // too late for this one
    expect(room.seats.map((s) => s.votes.size?.choice)).toEqual([6, 6, undefined]);
  });
});

describe("public games", () => {
  const open = (): Room => ({ ...newRoom(0, true) });
  test("people go to the busiest game with space, or the first empty one", () => {
    let game = (people: number, room: Room | null = open()) => ({ people, room });
    expect(pickPublic([game(0, null), game(0, null)])).toBe(0);
    expect(pickPublic([game(0), game(2), game(1)])).toBe(1);
    expect(pickPublic([game(PUBLIC_PLAYERS), game(0)])).toBe(1);
    expect(pickPublic([game(PUBLIC_PLAYERS)])).toBe(-1);
  });
  test("nobody is sent into someone's own game", () => {
    expect(pickPublic([{ people: 2, room: newRoom(0) }, { people: 0, room: null }])).toBe(1);
  });
  test("nobody is sent to a round with no seats left", () => {
    let full = { ...playing(), open: true };
    full.seats = Array.from({ length: MAX_PLAYERS }, (_, i) => ({ ...full.seats[0], token: `t${i}` }));
    expect(pickPublic([{ people: 2, room: full }, { people: 0, room: null }])).toBe(1);
  });
  test("someone arriving after everyone has left starts afresh", () => {
    let room: Room = { ...playing(), open: true, phase: "over", ended: "words", minLength: 5 };
    referee.join(room, at("new", 1, new Set(["new"])), "Tom");
    expect(room.phase).toBe("lobby");
    expect(room.seats.map((s) => s.name)).toEqual(["Tom"]);
    expect(room.minLength).toBe(4);
  });
  test("reloading alone keeps your round", () => {
    let room = { ...playing(), open: true };
    room.seats[0].score = 7;
    referee.join(room, at("a", 1, new Set(["a"])), "a");
    expect(room.phase).toBe("playing");
    expect(room.seats[0].score).toBe(7);
  });
  test("a stranger with the same name gets their own seat", () => {
    let room = { ...playing(), open: true };
    referee.join(room, at("new", 1, new Set(["b", "c", "new"])), "a");
    expect(room.seats.length).toBe(4);
    expect(room.seats[0].token).toBe("a");
  });
  test("games saved before public ones existed are private", () => {
    let { open, ...old } = newRoom(0);
    expect(readRoom(JSON.stringify(old), 0).open).toBe(false);
  });
});

describe("rare words", () => {
  // Everything counts, but only "dog" is familiar
  const strict = createReferee(dictionary, (w) => POINTS[w], makeDictionary(["dog"]));
  test("they score in full, and can be the best word there was", () => {
    let room = playing();
    strict.claim(room, at("a", 0), CATS);
    strict.tick(room, at("a", CLASH_MS));
    expect(room.moves[0]).toMatchObject({ word: "cats", points: 9, best: 9 });
  });
  test("the best word is a familiar one unless someone beats it", () => {
    let room = playing();
    strict.claim(room, at("a", 0), CAT);
    expect(room.claims[0].best).toBe(6); // dog
  });
  test("the round ends when only rare words are left", () => {
    let room = { ...playing(""), bag: [] };
    strict.claim(room, at("a", 0), DOG);
    strict.tick(room, at("a", CLASH_MS));
    expect(findAnyWord(room.board, dictionary, 3)).not.toBeNull();
    expect(room.phase).toBe("over");
  });
});

describe("The Cut", () => {
  /* On this board: dogs 10, cats 9, cast 9, dog 6, cat 5, sat 4. Only the top half
     make it, so dog and below miss. */
  const cutting = (bag?: string): Room => ({ ...playing(bag), cutting: true });
  const all = (room: Room, ballot: object, who = [...everyone]) => {
    for (let t of who) referee.vote(room, at(t, 0), ballot);
  };

  test("words below it are refused, and don't clash", () => {
    let room = cutting();
    expect(referee.claim(room, at("a", 0), DOG)).toBe("DOG is 6. The cut is 9");
    expect(room.claims).toEqual([]);
    expect(referee.claim(room, at("a", 0), CATS)).toBeNull();
  });

  test("a small group lowers it only when everyone agrees, and stuck counts as a yes", () => {
    let room = cutting();
    all(room, { lower: true }, ["a", "b"]);
    expect(room.lowered).toBe(0);
    referee.vote(room, at("c", 0), { stuck: true });
    expect([room.lowered, room.phase]).toEqual([1, "playing"]);
    expect(room.seats.some((s) => s.lower || s.stuck)).toBe(false);
    expect(referee.claim(room, at("a", 0), DOG)).toBeNull();
  });

  test("being stuck alone doesn't lower it until someone asks", () => {
    let room = cutting();
    all(room, { stuck: true }, ["a", "b"]);
    expect(room.lowered).toBe(0);
    referee.vote(room, at("c", 0), { lower: true });
    expect(room.lowered).toBe(1);
  });

  test("a crowd needs a majority", () => {
    let room = cutting();
    let here = new Set(["a", "b", "c", "d", "e"]);
    for (let t of ["d", "e"]) room.seats.push({ ...room.seats[0], token: t });
    for (let t of ["a", "b"]) referee.vote(room, at(t, 0, here), { lower: true });
    expect(room.lowered).toBe(0);
    referee.vote(room, at("c", 0, here), { lower: true });
    expect(room.lowered).toBe(1);
  });

  test("everyone being stuck lowers it, and ends the round only when there's no cut left", () => {
    let room = cutting();
    all(room, { stuck: true });
    expect([room.lowered, room.phase]).toEqual([1, "playing"]);
    all(room, { stuck: true });
    expect(room).toMatchObject({ phase: "over", ended: "stuck" });
    expect(room.stops).toEqual([{ why: "stuck", after: 0, board: "catxsxdog", lowered: 1 }]);
  });

  test("with no cut left, asking to lower it does nothing", () => {
    let room = cutting();
    all(room, { lower: true });
    all(room, { lower: true });
    expect(room.lowered).toBe(1);
    room = playing(); // or when there never was one
    all(room, { lower: true });
    expect([room.lowered, room.phase]).toEqual([0, "playing"]);
  });

  test("it goes back up with the next word or shuffle, and the review knows how low it was", () => {
    let room = cutting();
    all(room, { lower: true });
    referee.claim(room, at("a", 0), DOG);
    referee.tick(room, at("a", CLASH_MS));
    expect([room.moves[0].lowered, room.lowered]).toEqual([1, 0]);

    room = cutting();
    all(room, { lower: true });
    all(room, { shuffle: true });
    expect([room.shuffles, room.lowered, room.stops[0].lowered]).toEqual([1, 0, 1]);
  });

  test("it's voted on along with the lengths, and carries over to the next round", () => {
    let room: Room = { ...playing(), phase: "lobby", minLength: 4, size: 5 };
    referee.voteRules(room, at("a", 0), { minLength: CUT });
    expect(view(room, at("a", 0)).state.minLength).toBe(CUT);
    referee.start(room, at("a", 0));
    expect([room.cutting, room.minLength]).toEqual([true, CUT_LENGTH]);
    expect(view(room, at("a", 0)).state).toMatchObject({ cutting: true, minLength: CUT_LENGTH });
    room.phase = "over";
    for (let s of room.seats) s.votes = {};
    expect(view(room, at("a", 0)).state.minLength).toBe(CUT);
    referee.voteRules(room, at("a", 0), { minLength: 3 });
    referee.start(room, at("a", 0));
    expect([room.cutting, room.minLength]).toEqual([false, 3]);
  });

  test("games saved before it existed still open, without it", () => {
    let { cutting, lowered, ...old } = playing();
    for (let s of old.seats) delete (s as Partial<typeof s>).lower;
    let room = readRoom(JSON.stringify(old), 0);
    expect([room.cutting, room.lowered, room.seats[0].lower]).toEqual([false, 0, false]);
  });

  test("strangers don't inherit it", () => {
    let room: Room = { ...cutting(), open: true, phase: "over" };
    referee.join(room, at("new", 1, new Set(["new"])), "Tom");
    expect([room.cutting, room.minLength]).toEqual([false, 4]);
  });
});
