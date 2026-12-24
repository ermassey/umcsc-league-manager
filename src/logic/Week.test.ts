import {describe, expect, it, vi} from "vitest";
import Game from "./Game";
import {MembershipType, PlayingState} from "./Player";
import PlayerList from "./PlayerList";
import {Round, Week} from "./Week";

describe("Week.getLiveRankings", () => {
    it("calculates standings from scores without mutating the week", () => {
        const players = new PlayerList([
            {
                id: 1,
                name: "Lower Rated",
                startingelo: 90,
                member: MembershipType.MEMBER,
                ap3: false,
                played: 2,
                wins: 1,
                gamessincebye: 0
            },
            {
                id: 2,
                name: "Higher Rated",
                startingelo: 100,
                member: MembershipType.MEMBER,
                ap3: false,
                played: 3,
                wins: 2,
                gamessincebye: 0
            }
        ]);
        const lowerRated = players.getPlayerFromID(1);
        const higherRated = players.getPlayerFromID(2);
        const game = new Game([lowerRated, higherRated], 1, 1, [3, 0]);
        const round = new Round(1);
        round.addGame(game);
        const week = new Week(players);
        week.rounds.push(round);

        const rankings = week.getLiveRankings();

        expect(rankings.map(player => [player.id, player.currentelo])).toEqual([
            [2, 101],
            [1, 94]
        ]);
        expect(rankings.find(player => player.id === 1)).toMatchObject({played: 3, wins: 2});
        expect(game.scores).toEqual([3, 0]);
        expect(lowerRated).toMatchObject({startingelo: 90, currentelo: 90, elochange: 0, played: 2, wins: 1});
        expect(higherRated).toMatchObject({startingelo: 100, currentelo: 100, elochange: 0, played: 3, wins: 2});

        vi.stubGlobal("window", {filesys: {savePlayerFile: vi.fn()}});
        try {
            week.calculateRankings(true, false);
        } finally {
            vi.unstubAllGlobals();
        }
        week.finalized = true;

        expect(week.getLiveRankings().map(player => [player.id, player.currentelo])).toEqual([
            [2, 101],
            [1, 94]
        ]);
    });
});

describe("dynamic match pairing", () => {
    it("turns the current bye into a game for a late active player and rolls history back on cancellation", () => {
        const players = new PlayerList([
            {id: 1, name: "One", startingelo: 100, member: MembershipType.MEMBER, ap3: false, played: 0, wins: 0, gamessincebye: 2},
            {id: 2, name: "Two", startingelo: 100, member: MembershipType.MEMBER, ap3: false, played: 0, wins: 0, gamessincebye: 4},
            {id: 3, name: "Three", startingelo: 100, member: MembershipType.MEMBER, ap3: false, played: 0, wins: 0, gamessincebye: 9},
            {id: 4, name: "Four", startingelo: 100, member: MembershipType.MEMBER, ap3: false, played: 0, wins: 0, gamessincebye: 6}
        ]);
        players.getPlayers().slice(0, 3).forEach(player => {
            player.playingState = PlayingState.PLAYING;
        });
        const week = new Week(players);
        const round = week.generateInitialRound();
        week.rounds.push(round);
        const byePlayer = round.bye;
        const originalGame = round.games[0];
        originalGame.scores = [3, 1];

        expect(byePlayer).not.toBeNull();
        week.setPlayerPlayingState(4, PlayingState.PLAYING, true);

        expect(round.bye).toBeNull();
        expect(round.games).toHaveLength(2);
        const addedGame = round.games[1];
        expect(addedGame.players.map(player => player.id)).toEqual([byePlayer?.id, 4]);
        expect(addedGame.isPlaying).toBe(false);
        expect(addedGame.assignedTableId).toBeNull();
        expect(players.getPlayerFromID(byePlayer!.id).gamessincebye).toBe(10);
        expect(players.getPlayerFromID(4).gamessincebye).toBe(7);
        expect(players.getPlayerFromID(byePlayer!.id).byes[0]).toBe(false);
        expect(players.getPlayerFromID(4)).toMatchObject({
            inrounds: [true],
            byes: [false]
        });

        addedGame.scores = [4, 2];
        week.setPlayerPlayingState(4, PlayingState.AWAY, true);
        week.setPlayerPlayingState(4, PlayingState.PLAYING, true);
        expect(round.games).toHaveLength(2);
        expect(addedGame.scores).toEqual([4, 2]);
        expect(week.getLiveRankings().find(player => player.id === 4)?.currentelo).toBe(101);

        const secondRound = week.generateNextRound();
        week.rounds.push(secondRound);
        secondRound.games.forEach(game => {
            game.scores = [2, 1];
        });

        expect(week.cancelCurrentRound()).toBe(secondRound);
        expect(week.rounds).toEqual([round]);
        expect(originalGame.scores).toEqual([3, 1]);
        expect(addedGame.scores).toEqual([4, 2]);
        expect(players.getPlayers().map(player => [player.inrounds, player.byes])).toEqual([
            [[true], [false]],
            [[true], [false]],
            [[true], [false]],
            [[true], [false]]
        ]);

        expect(week.cancelCurrentRound()).toBe(round);
        expect(week.rounds).toHaveLength(0);
        expect(players.getPlayers().map(player => player.gamessincebye)).toEqual([2, 4, 9, 6]);
        expect(players.getPlayers().map(player => [player.inrounds, player.byes])).toEqual([
            [[], []],
            [[], []],
            [[], []],
            [[], []]
        ]);
    });

    it("assigns a late active player the bye when the round has none and restores it on cancellation", () => {
        const players = new PlayerList([
            ...Array.from({length: 4}, (_, index) => ({
                id: index + 1,
                name: `Player ${index + 1}`,
                startingelo: 100,
                member: MembershipType.MEMBER,
                ap3: false,
                played: 0,
                wins: 0,
                gamessincebye: index + 2
            })),
            {id: 5, name: "Late", startingelo: 100, member: MembershipType.MEMBER, ap3: false, played: 0, wins: 0, gamessincebye: 8}
        ]);
        players.getPlayers().slice(0, 4).forEach(player => {
            player.playingState = PlayingState.PLAYING;
        });
        const week = new Week(players);
        const round = week.generateInitialRound();
        week.rounds.push(round);

        expect(round.bye).toBeNull();
        week.setPlayerPlayingState(5, PlayingState.PLAYING, true);

        expect(round.bye?.id).toBe(5);
        expect(players.getPlayerFromID(5)).toMatchObject({
            gamessincebye: 0,
            inrounds: [true],
            byes: [true]
        });
        for (const game of round.games) {
            for (const player of game.players) {
                expect(player.byes[0]).toBe(false);
            }
        }
        expect(week.getLiveRankings().find(player => player.id === 5)?.currentelo).toBe(102);

        week.cancelCurrentRound();

        expect(players.getPlayerFromID(5)).toMatchObject({
            gamessincebye: 8,
            inrounds: [],
            byes: []
        });
    });

    it("removes an unstarted game and gives the opponent the bye", () => {
        const players = new PlayerList([
            ...Array.from({length: 4}, (_, index) => ({
                id: index + 1,
                name: `Player ${index + 1}`,
                startingelo: 100,
                member: MembershipType.MEMBER,
                ap3: false,
                played: 0,
                wins: 0,
                gamessincebye: index + 3
            }))
        ]);
        players.getPlayers().forEach(player => {
            player.playingState = PlayingState.PLAYING;
        });
        const week = new Week(players);
        const round = week.generateInitialRound();
        week.rounds.push(round);
        const removedGame = round.games[0];
        const [leavingPlayer, opponent] = removedGame.players;
        const leavingBaseline = round.playerStateBefore?.[leavingPlayer.id]?.gamessincebye;

        expect(week.setPlayerPlayingState(leavingPlayer.id, PlayingState.AWAY, true)).toBe(true);

        expect(round.games).toHaveLength(1);
        expect(round.games).not.toContain(removedGame);
        expect(round.bye?.id).toBe(opponent.id);
        expect(removedGame.isPlaying).toBe(false);
        expect(removedGame.assignedTableId).toBeNull();
        expect(players.getPlayerFromID(leavingPlayer.id).inrounds[0]).toBe(false);
        expect(players.getPlayerFromID(leavingPlayer.id).byes[0]).toBeNull();
        expect(players.getPlayerFromID(leavingPlayer.id).gamessincebye).toBe(leavingBaseline);
        expect(players.getPlayerFromID(opponent.id).byes[0]).toBe(true);
        expect(players.getPlayerFromID(opponent.id).gamessincebye).toBe(0);

        week.cancelCurrentRound();

        expect(players.getPlayers().map(player => player.gamessincebye)).toEqual([3, 4, 5, 6]);
        expect(players.getPlayers().map(player => [player.inrounds, player.byes])).toEqual([
            [[], []],
            [[], []],
            [[], []],
            [[], []]
        ]);
    });

    it("matches the opponent with the existing bye when removing an unstarted game", () => {
        const players = new PlayerList([
            ...Array.from({length: 5}, (_, index) => ({
                id: index + 1,
                name: `Player ${index + 1}`,
                startingelo: 100,
                member: MembershipType.MEMBER,
                ap3: false,
                played: 0,
                wins: 0,
                gamessincebye: index + 2
            }))
        ]);
        players.getPlayers().forEach(player => {
            player.playingState = PlayingState.PLAYING;
        });
        const week = new Week(players);
        const round = week.generateInitialRound();
        week.rounds.push(round);
        const removedGame = round.games[0];
        const [leavingPlayer, opponent] = removedGame.players;
        const formerBye = round.bye;
        if (!formerBye) {
            throw new Error("Expected an initial-round bye.");
        }
        const formerByeCounterBefore = round.playerStateBefore?.[formerBye.id]?.gamessincebye;
        if (formerByeCounterBefore === undefined) {
            throw new Error("Expected player rollback state for the bye player.");
        }

        week.setPlayerPlayingState(leavingPlayer.id, PlayingState.NOTPLAYING, true);

        expect(round.bye).toBeNull();
        expect(round.games).toHaveLength(2);
        const replacementGame = round.games[round.games.length - 1];
        expect(new Set(replacementGame.players.map(player => player.id))).toEqual(
            new Set([formerBye.id, opponent.id])
        );
        expect(replacementGame.isPlaying).toBe(false);
        expect(replacementGame.assignedTableId).toBeNull();
        expect(players.getPlayerFromID(formerBye.id).gamessincebye).toBe(formerByeCounterBefore + 1);
        expect(players.getPlayerFromID(opponent.id).byes[0]).toBeNull();
        expect(players.getPlayerFromID(leavingPlayer.id).inrounds[0]).toBe(false);

        week.cancelCurrentRound();

        expect(players.getPlayers().map(player => player.gamessincebye)).toEqual([2, 3, 4, 5, 6]);
    });

    it("clears a bye and restores its counter when the bye player leaves Active", () => {
        const players = new PlayerList([
            {id: 1, name: "One", startingelo: 100, member: MembershipType.MEMBER, ap3: false, played: 0, wins: 0, gamessincebye: 2},
            {id: 2, name: "Two", startingelo: 100, member: MembershipType.MEMBER, ap3: false, played: 0, wins: 0, gamessincebye: 4},
            {id: 3, name: "Three", startingelo: 100, member: MembershipType.MEMBER, ap3: false, played: 0, wins: 0, gamessincebye: 9}
        ]);
        players.getPlayers().forEach(player => {
            player.playingState = PlayingState.PLAYING;
        });
        const week = new Week(players);
        const round = week.generateInitialRound();
        week.rounds.push(round);
        const byePlayer = round.bye;
        expect(byePlayer).not.toBeNull();

        week.setPlayerPlayingState(byePlayer!.id, PlayingState.AWAY, true);

        expect(round.bye).toBeNull();
        expect(round.games).toHaveLength(1);
        expect(byePlayer!.gamessincebye).toBe(9);
        expect(byePlayer!.inrounds[0]).toBe(false);
        expect(byePlayer!.byes[0]).toBeNull();
        expect(round.games.flatMap(game => game.players).every(player => player.byes[0] === null)).toBe(true);

        week.cancelCurrentRound();

        expect(byePlayer!.gamessincebye).toBe(9);
        expect(byePlayer!.inrounds).toEqual([]);
        expect(byePlayer!.byes).toEqual([]);
    });

    it("requires confirmation to remove an in-progress game, then frees its table and updates the bye", () => {
        const players = new PlayerList([
            ...Array.from({length: 4}, (_, index) => ({
                id: index + 1,
                name: `Player ${index + 1}`,
                startingelo: 100,
                member: MembershipType.MEMBER,
                ap3: false,
                played: 0,
                wins: 0,
                gamessincebye: index + 1
            }))
        ]);
        players.getPlayers().forEach(player => {
            player.playingState = PlayingState.PLAYING;
        });
        const week = new Week(players);
        const round = week.generateInitialRound();
        week.rounds.push(round);
        const inProgressGame = round.games[0];
        const [leavingPlayer, opponent] = inProgressGame.players;
        inProgressGame.isPlaying = true;
        inProgressGame.assignedTableId = "table-4";

        expect(week.setPlayerPlayingState(leavingPlayer.id, PlayingState.AWAY, true)).toBe(false);
        expect(leavingPlayer.playingState).toBe(PlayingState.PLAYING);
        expect(round.games).toContain(inProgressGame);
        expect(inProgressGame.isPlaying).toBe(true);

        expect(week.setPlayerPlayingState(leavingPlayer.id, PlayingState.AWAY, true, true)).toBe(true);
        expect(round.games).not.toContain(inProgressGame);
        expect(inProgressGame.isPlaying).toBe(false);
        expect(inProgressGame.assignedTableId).toBeNull();
        expect(round.bye?.id).toBe(opponent.id);
        expect(leavingPlayer.playingState).toBe(PlayingState.AWAY);
    });

    it("keeps a completed game and its result when a player leaves Active", () => {
        const players = new PlayerList([
            {id: 1, name: "One", startingelo: 100, member: MembershipType.MEMBER, ap3: false, played: 0, wins: 0, gamessincebye: 2},
            {id: 2, name: "Two", startingelo: 100, member: MembershipType.MEMBER, ap3: false, played: 0, wins: 0, gamessincebye: 3}
        ]);
        players.getPlayers().forEach(player => {
            player.playingState = PlayingState.PLAYING;
        });
        const week = new Week(players);
        const round = week.generateInitialRound();
        week.rounds.push(round);
        const completedGame = round.games[0];
        completedGame.scores = [3, 1];

        expect(week.setPlayerPlayingState(1, PlayingState.AWAY, true)).toBe(true);

        expect(round.games).toContain(completedGame);
        expect(completedGame.scores).toEqual([3, 1]);
        expect(players.getPlayerFromID(1).inrounds[0]).toBe(true);
        expect(players.getPlayerFromID(1).playingState).toBe(PlayingState.AWAY);
    });

    it("increments games-since-bye for greedy and enumerated generated matches", () => {
        const players = new PlayerList(Array.from({length: 10}, (_, index) => ({
            id: index + 1,
            name: `Player ${index + 1}`,
            startingelo: 100,
            member: MembershipType.MEMBER,
            ap3: false,
            played: 0,
            wins: 0,
            gamessincebye: 0
        })));
        players.getPlayers().forEach(player => {
            player.playingState = PlayingState.PLAYING;
        });
        const week = new Week(players);
        const firstRound = week.generateInitialRound();
        week.rounds.push(firstRound);

        const secondRound = week.generateNextRound();

        expect(secondRound.games).toHaveLength(5);
        expect(players.getPlayers().map(player => player.gamessincebye)).toEqual(
            Array(10).fill(2)
        );
    });
});

describe("Week.cancelCurrentRound", () => {
    it("restores initial state after cancelling scored rounds two and one in sequence", () => {
        const players = new PlayerList([
            {id: 1, name: "One", startingelo: 100, member: MembershipType.MEMBER, ap3: false, played: 0, wins: 0, gamessincebye: 2},
            {id: 2, name: "Two", startingelo: 110, member: MembershipType.MEMBER, ap3: false, played: 0, wins: 0, gamessincebye: 3},
            {id: 3, name: "Three", startingelo: 120, member: MembershipType.MEMBER, ap3: false, played: 0, wins: 0, gamessincebye: 4},
            {id: 4, name: "Four", startingelo: 130, member: MembershipType.MEMBER, ap3: false, played: 0, wins: 0, gamessincebye: 5}
        ]);
        players.getPlayers().forEach(player => {
            player.playingState = PlayingState.PLAYING;
        });
        const week = new Week(players);
        const capturePlayerState = () => players.getPlayers().map(player => ({
            startingelo: player.startingelo,
            currentelo: player.currentelo,
            elochange: player.elochange,
            played: player.played,
            wins: player.wins,
            gamessincebye: player.gamessincebye,
            inrounds: [...player.inrounds],
            byes: [...player.byes],
            playingState: player.playingState
        }));
        const initialPlayerState = capturePlayerState();

        const firstRound = week.generateInitialRound();
        expect(firstRound.games).toHaveLength(2);
        expect(firstRound.bye).toBeNull();
        week.rounds.push(firstRound);
        firstRound.games.forEach(game => {
            game.scores = [3, 1];
        });
        const stateAfterFirstRound = capturePlayerState();

        const secondRound = week.generateNextRound();
        expect(secondRound.games).toHaveLength(2);
        expect(secondRound.bye).toBeNull();
        week.rounds.push(secondRound);
        secondRound.games.forEach(game => {
            game.scores = [2, 1];
        });

        expect(week.cancelCurrentRound()).toBe(secondRound);
        expect(week.rounds).toEqual([firstRound]);
        expect(week.nextround).toBe(2);
        expect(capturePlayerState()).toEqual(stateAfterFirstRound);
        expect(firstRound.games.every(game => game.scores[0] === 3 && game.scores[1] === 1)).toBe(true);

        expect(week.cancelCurrentRound()).toBe(firstRound);
        expect(week.rounds).toEqual([]);
        expect(week.nextround).toBe(1);
        expect(capturePlayerState()).toEqual(initialPlayerState);
    });

    it("restores games-since-bye values and player round history for a generated bye round", () => {
        const players = new PlayerList([
            {id: 1, name: "One", startingelo: 100, member: MembershipType.MEMBER, ap3: false, played: 0, wins: 0, gamessincebye: 2},
            {id: 2, name: "Two", startingelo: 100, member: MembershipType.MEMBER, ap3: false, played: 0, wins: 0, gamessincebye: 4},
            {id: 3, name: "Three", startingelo: 100, member: MembershipType.MEMBER, ap3: false, played: 0, wins: 0, gamessincebye: 9}
        ]);
        players.getPlayers().forEach(player => {
            player.playingState = PlayingState.PLAYING;
        });
        const week = new Week(players);

        const round = week.generateInitialRound();
        week.rounds.push(round);
        round.games[0].scores = [3, 1];

        expect(round.bye?.id).toBe(3);
        expect(round.playerStateBefore).not.toBeNull();
        expect(week.canCancelCurrentRound()).toBe(true);

        week.cancelCurrentRound();

        expect(week.rounds).toEqual([]);
        expect(week.nextround).toBe(1);
        expect(players.getPlayers().map(player => player.gamessincebye)).toEqual([2, 4, 9]);
        expect(players.getPlayers().map(player => [player.inrounds, player.byes])).toEqual([
            [[], []],
            [[], []],
            [[], []]
        ]);
    });

    it("removes the latest round, clears its scores, and restores round-generation state", () => {
        const players = new PlayerList([
            {
                id: 1,
                name: "Player One",
                startingelo: 100,
                member: MembershipType.MEMBER,
                ap3: false,
                played: 0,
                wins: 0,
                gamessincebye: 4
            },
            {
                id: 2,
                name: "Player Two",
                startingelo: 100,
                member: MembershipType.MEMBER,
                ap3: false,
                played: 0,
                wins: 0,
                gamessincebye: 7
            },
            {
                id: 3,
                name: "Player Three",
                startingelo: 100,
                member: MembershipType.MEMBER,
                ap3: false,
                played: 0,
                wins: 0,
                gamessincebye: 9
            }
        ]);
        const [playerOne, playerTwo, playerThree] = players.getPlayers();
        const week = new Week(players);
        const round = new Round(2);
        round.addGame(new Game([playerOne, playerThree], 2, 1, [3, 1]));
        round.bye = playerTwo;
        round.playerStateBefore = {
            1: {gamessincebye: 4, inrounds: [], byes: []},
            2: {gamessincebye: 7, inrounds: [], byes: []},
            3: {gamessincebye: 9, inrounds: [], byes: []}
        };
        round.playerGameSinceByeAfter = {1: 5, 2: 0, 3: 10};
        playerOne.gamessincebye = 5;
        playerTwo.gamessincebye = 0;
        playerThree.gamessincebye = 12;
        for (const player of players.getPlayers()) {
            player.inrounds = [true];
            player.byes = [false];
        }
        week.rounds.push(round);
        week.nextround = 3;
        week.finished = true;

        expect(week.cancelCurrentRound()).toBe(round);

        expect(week.rounds).toEqual([]);
        expect(week.nextround).toBe(2);
        expect(week.finished).toBe(false);
        expect(playerOne.gamessincebye).toBe(4);
        expect(playerTwo.gamessincebye).toBe(7);
        expect(playerThree.gamessincebye).toBe(12);
        expect(players.getPlayers().map(player => [player.inrounds, player.byes])).toEqual([
            [[], []],
            [[], []],
            [[], []]
        ]);
        expect(round.games[0].scores).toEqual([3, 1]);
    });

    it("does not cancel rounds without rollback data or after finalization", () => {
        const week = new Week();
        const legacyRound = new Round(1);
        week.rounds.push(legacyRound);

        expect(week.canCancelCurrentRound()).toBe(false);
        expect(week.cancelCurrentRound()).toBeNull();
        expect(week.rounds).toEqual([legacyRound]);

        legacyRound.playerStateBefore = {};
        legacyRound.playerGameSinceByeAfter = {};
        week.finalized = true;

        expect(week.canCancelCurrentRound()).toBe(false);
        expect(week.cancelCurrentRound()).toBeNull();
        expect(week.rounds).toEqual([legacyRound]);
    });
});
