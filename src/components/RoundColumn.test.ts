import {describe, expect, it} from "vitest";
import {getPlayersWithoutGameInRound} from "./RoundColumn";
import Game from "../logic/Game";
import {MembershipType, Player} from "../logic/Player";
import {Round} from "../logic/Week";

describe("players available for adding a round game", () => {
    it("excludes players who already have a game in that round", () => {
        const players = [1, 2, 3].map(id =>
            new Player(id, `Player ${id}`, MembershipType.NONE, false, 0)
        );
        const round = new Round(1);
        round.addGame(new Game([players[0], players[1]], 1, 1));

        expect(getPlayersWithoutGameInRound(players, round)).toEqual([players[2]]);
    });
});
